import type { Pool, PoolClient } from 'pg';
import type {
  FlowId,
  PrivacyLabel,
  PrivacyPlaceholderRecord,
  PrivacyPlaceholderStore,
} from './types.js';

/**
 * In-memory tenant-scoped placeholder store for Workers runtime unit/canary tests
 * (strictly partitioned by `orgId` — never leaks across companies).
 */
export class InMemoryPrivacyPlaceholderStore implements PrivacyPlaceholderStore {
  readonly #rows = new Map<string, PrivacyPlaceholderRecord>();

  #key(orgId: string, conversationId: string, placeholder: string): string {
    return `${orgId}::${conversationId}::${placeholder}`;
  }

  async saveMappings(
    orgId: string,
    records: readonly PrivacyPlaceholderRecord[],
  ): Promise<void> {
    for (const r of records) {
      if (r.orgId !== orgId) {
        throw new Error(
          `Cross-tenant placeholder write refused: record orgId "${r.orgId}" !== "${orgId}".`,
        );
      }
      this.#rows.set(this.#key(orgId, r.conversationId, r.placeholder), r);
    }
  }

  async listMappings(
    orgId: string,
    conversationId: string,
    nowIso = new Date().toISOString(),
  ): Promise<readonly PrivacyPlaceholderRecord[]> {
    const nowMs = Date.parse(nowIso);
    const out: PrivacyPlaceholderRecord[] = [];
    for (const r of this.#rows.values()) {
      if (r.orgId !== orgId || r.conversationId !== conversationId) continue;
      if (Date.parse(r.expiresAt) <= nowMs) continue;
      out.push(r);
    }
    return out;
  }

  async deleteByConversation(
    orgId: string,
    conversationId: string,
  ): Promise<number> {
    let deleted = 0;
    for (const [k, r] of this.#rows.entries()) {
      if (r.orgId === orgId && r.conversationId === conversationId) {
        this.#rows.delete(k);
        deleted += 1;
      }
    }
    return deleted;
  }

  async deleteByOrg(orgId: string): Promise<number> {
    let deleted = 0;
    for (const [k, r] of this.#rows.entries()) {
      if (r.orgId === orgId) {
        this.#rows.delete(k);
        deleted += 1;
      }
    }
    return deleted;
  }

  async purgeExpired(nowIso = new Date().toISOString()): Promise<number> {
    const nowMs = Date.parse(nowIso);
    let deleted = 0;
    for (const [k, r] of this.#rows.entries()) {
      if (Date.parse(r.expiresAt) <= nowMs) {
        this.#rows.delete(k);
        deleted += 1;
      }
    }
    return deleted;
  }
}

/**
 * Neon Postgres Forced-RLS implementation (`010_step31_privacy_placeholders.sql`).
 * Every tenant query executes inside a transaction with `SET LOCAL ROLE ledger_desk_app`
 * and `set_config('app.current_org_id', orgId, true)`.
 */
export class NeonPrivacyPlaceholderStore implements PrivacyPlaceholderStore {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async #withTenantTx<T>(
    orgId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await client.query(
        `SELECT set_config('app.current_org_id', $1, true)`,
        [orgId],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async saveMappings(
    orgId: string,
    records: readonly PrivacyPlaceholderRecord[],
  ): Promise<void> {
    if (records.length === 0) return;
    await this.#withTenantTx(orgId, async (client) => {
      for (const r of records) {
        if (r.orgId !== orgId) {
          throw new Error(
            `Cross-tenant placeholder write refused: record orgId "${r.orgId}" !== "${orgId}".`,
          );
        }
        await client.query(
          `INSERT INTO privacy_placeholder_mappings (
             mapping_id, org_id, conversation_id, flow_id,
             placeholder, label, original_value, created_at, expires_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz)
           ON CONFLICT (org_id, conversation_id, placeholder)
           DO UPDATE SET
             original_value = excluded.original_value,
             expires_at = excluded.expires_at`,
          [
            r.mappingId,
            r.orgId,
            r.conversationId,
            r.flowId,
            r.placeholder,
            r.label,
            r.originalValue,
            r.createdAt,
            r.expiresAt,
          ],
        );
      }
    });
  }

  async listMappings(
    orgId: string,
    conversationId: string,
    nowIso = new Date().toISOString(),
  ): Promise<readonly PrivacyPlaceholderRecord[]> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        mapping_id: string;
        org_id: string;
        conversation_id: string;
        flow_id: FlowId;
        placeholder: string;
        label: PrivacyLabel;
        original_value: string;
        created_at: Date | string;
        expires_at: Date | string;
      }>(
        `SELECT mapping_id, org_id, conversation_id, flow_id,
                placeholder, label, original_value, created_at, expires_at
         FROM privacy_placeholder_mappings
         WHERE org_id = $1 AND conversation_id = $2 AND expires_at > $3::timestamptz
         ORDER BY created_at ASC`,
        [orgId, conversationId, nowIso],
      );
      return res.rows.map((row) => ({
        mappingId: row.mapping_id,
        orgId: row.org_id,
        conversationId: row.conversation_id,
        flowId: row.flow_id,
        placeholder: row.placeholder,
        label: row.label,
        originalValue: row.original_value,
        createdAt:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
        expiresAt:
          row.expires_at instanceof Date
            ? row.expires_at.toISOString()
            : String(row.expires_at),
      }));
    });
  }

  async deleteByConversation(
    orgId: string,
    conversationId: string,
  ): Promise<number> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query(
        `DELETE FROM privacy_placeholder_mappings
         WHERE org_id = $1 AND conversation_id = $2`,
        [orgId, conversationId],
      );
      return res.rowCount ?? 0;
    });
  }

  async deleteByOrg(orgId: string): Promise<number> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query(
        `DELETE FROM privacy_placeholder_mappings WHERE org_id = $1`,
        [orgId],
      );
      return res.rowCount ?? 0;
    });
  }

  /**
   * Privileged scheduled retention cleanup across all orgs (deletes rows past `expires_at`).
   * Runs as table owner / scheduled maintenance connection, never exposing rows to tenants.
   */
  async purgeExpired(nowIso = new Date().toISOString()): Promise<number> {
    const res = await this.#pool.query(
      `DELETE FROM privacy_placeholder_mappings WHERE expires_at <= $1::timestamptz`,
      [nowIso],
    );
    return res.rowCount ?? 0;
  }

  /**
   * Tenant-scoped retention purge (for per-org Cron / DO cleanup under Forced RLS).
   */
  async purgeExpiredForOrg(
    orgId: string,
    nowIso = new Date().toISOString(),
  ): Promise<number> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query(
        `DELETE FROM privacy_placeholder_mappings
         WHERE org_id = $1 AND expires_at <= $2::timestamptz`,
        [orgId, nowIso],
      );
      return res.rowCount ?? 0;
    });
  }
}
