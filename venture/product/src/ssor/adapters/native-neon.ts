/**
 * Real Neon Postgres SSoR + Transactional Outbox Store (`native-neon`).
 *
 * Production rail:
 * - Every query executes inside a Postgres transaction with `SET LOCAL ROLE ledger_desk_app`
 *   (`NOBYPASSRLS`) and `SET LOCAL app.current_org_id = $1` so Forced RLS blocks cross-tenant access.
 * - `case_records` enforces append-only triggers + `REVOKE UPDATE, DELETE` at the DB layer.
 * - `writeMatterAndOutboxAtomically` runs inside a real Postgres ACID transaction so rollback writes neither row.
 * - `consumeEventOnce` uses `INSERT INTO processed_events ... ON CONFLICT DO NOTHING` inside a transaction.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
import { resolvePgSsl } from '../../dsor/pg-ssl.js';
import type { AdapterKind } from '../../dsor/types.js';
import {
  assignServerOrigin,
  type AppendCaseRecordInput,
  type CaseRecord,
  type MatterRecord,
  type OutboxEventRecord,
  type SsorStore,
  type WriteMatterAndOutboxInput,
} from '../types.js';

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function normalizeConnectionString(connectionString: string | undefined): string {
  const trimmed = connectionString?.trim();
  if (
    !trimmed ||
    trimmed.includes('user:password@ep-dev-branch') ||
    trimmed.includes('replace-with')
  ) {
    throw new Error(
      'NativeNeonSsorStore requires a real Neon dev DATABASE_URL in git-ignored venture/product/.dev.vars.',
    );
  }
  try {
    const parsed = new URL(trimmed);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export class NativeNeonSsorStore implements SsorStore {
  readonly adapterKind: AdapterKind = 'native-neon';
  readonly #connectionString: string;
  #pool: PgPool | undefined;

  constructor(connectionString: string | undefined) {
    this.#connectionString = normalizeConnectionString(connectionString);
  }

  async #getPool(): Promise<PgPool> {
    if (!this.#pool) {
      const pgMod = await import('pg');
      const PoolCtor = pgMod.Pool ?? pgMod.default?.Pool;
      this.#pool = new PoolCtor({
        connectionString: this.#connectionString,
        max: 5,
        ssl: resolvePgSsl(this.#connectionString),
      });
    }
    return this.#pool;
  }

  async #withTenantTx<T>(
    orgId: string,
    fn: (client: PgPoolClient) => Promise<T>,
  ): Promise<T> {
    const pool = await this.#getPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await client.query(
        `SELECT set_config('app.current_org_id', $1, true)`,
        [orgId],
      );
      const res = await fn(client);
      await client.query('COMMIT');
      return res;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback error on closed connection
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async ensureMatter(input: {
    orgId: string;
    month: string;
    workflowId: string;
  }): Promise<MatterRecord> {
    return this.#withTenantTx(input.orgId, async (client) => {
      const existing = await client.query<{
        matter_id: string;
        org_id: string;
        month: string;
        workflow_id: string;
        stage: string;
        ledger_snapshot_hash: string | null;
        close_pack_released: boolean;
        created_at: Date;
        updated_at: Date;
      }>(`SELECT * FROM matters WHERE workflow_id = $1`, [input.workflowId]);

      if (existing.rows[0]) {
        const r = existing.rows[0];
        return {
          matterId: r.matter_id,
          orgId: r.org_id,
          month: r.month,
          workflowId: r.workflow_id,
          stage: r.stage,
          ...(r.ledger_snapshot_hash
            ? { ledgerSnapshotHash: r.ledger_snapshot_hash }
            : {}),
          closePackReleased: r.close_pack_released,
          createdAt: r.created_at.toISOString(),
          updatedAt: r.updated_at.toISOString(),
        };
      }

      const matterId = randomId('mat');
      const inserted = await client.query<{
        matter_id: string;
        org_id: string;
        month: string;
        workflow_id: string;
        stage: string;
        ledger_snapshot_hash: string | null;
        close_pack_released: boolean;
        created_at: Date;
        updated_at: Date;
      }>(
        `INSERT INTO matters (matter_id, org_id, month, workflow_id, stage, close_pack_released)
         VALUES ($1, $2, $3, $4, 'initialized', false)
         ON CONFLICT (org_id, workflow_id) DO UPDATE SET updated_at = now()
         RETURNING *`,
        [matterId, input.orgId, input.month, input.workflowId],
      );
      const r = inserted.rows[0]!;
      return {
        matterId: r.matter_id,
        orgId: r.org_id,
        month: r.month,
        workflowId: r.workflow_id,
        stage: r.stage,
        ...(r.ledger_snapshot_hash
          ? { ledgerSnapshotHash: r.ledger_snapshot_hash }
          : {}),
        closePackReleased: r.close_pack_released,
        createdAt: r.created_at.toISOString(),
        updatedAt: r.updated_at.toISOString(),
      };
    });
  }

  async appendCaseRecord(input: AppendCaseRecordInput): Promise<CaseRecord> {
    const origin = assignServerOrigin(input.sourceType);
    const recordId = randomId('rec');

    return this.#withTenantTx(input.orgId, async (client) => {
      const inserted = await client.query<{
        record_id: string;
        matter_id: string;
        org_id: string;
        kind: CaseRecord['kind'];
        origin: CaseRecord['origin'];
        effective_at: Date;
        recorded_at: Date;
        supersedes_record_id: string | null;
        summary: string;
        ksor_citations: Array<{ ruleId: string; version: string }>;
        dsor_evidence_ids: string[];
      }>(
        `INSERT INTO case_records
          (record_id, matter_id, org_id, kind, origin, effective_at, supersedes_record_id, summary, ksor_citations, dsor_evidence_ids)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
         RETURNING *`,
        [
          recordId,
          input.matterId,
          input.orgId,
          input.kind,
          origin,
          input.effectiveAt,
          input.supersedesRecordId ?? null,
          input.summary,
          JSON.stringify(input.ksorCitations ?? []),
          JSON.stringify(input.dsorEvidenceIds ?? []),
        ],
      );
      const r = inserted.rows[0]!;
      return {
        recordId: r.record_id,
        matterId: r.matter_id,
        orgId: r.org_id,
        kind: r.kind,
        origin: r.origin,
        effectiveAt: r.effective_at.toISOString(),
        recordedAt: r.recorded_at.toISOString(),
        supersedesRecordId: r.supersedes_record_id,
        summary: r.summary,
        ksorCitations: r.ksor_citations ?? [],
        dsorEvidenceIds: r.dsor_evidence_ids ?? [],
      };
    });
  }

  async listCaseRecords(
    orgId: string,
    matterId: string,
  ): Promise<CaseRecord[]> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        record_id: string;
        matter_id: string;
        org_id: string;
        kind: CaseRecord['kind'];
        origin: CaseRecord['origin'];
        effective_at: Date;
        recorded_at: Date;
        supersedes_record_id: string | null;
        summary: string;
        ksor_citations: Array<{ ruleId: string; version: string }>;
        dsor_evidence_ids: string[];
      }>(
        `SELECT * FROM case_records WHERE matter_id = $1 ORDER BY recorded_at ASC`,
        [matterId],
      );
      return res.rows.map((r) => ({
        recordId: r.record_id,
        matterId: r.matter_id,
        orgId: r.org_id,
        kind: r.kind,
        origin: r.origin,
        effectiveAt: r.effective_at.toISOString(),
        recordedAt: r.recorded_at.toISOString(),
        supersedesRecordId: r.supersedes_record_id,
        summary: r.summary,
        ksorCitations: r.ksor_citations ?? [],
        dsorEvidenceIds: r.dsor_evidence_ids ?? [],
      }));
    });
  }

  async listActiveCaseRecords(
    orgId: string,
    matterId: string,
  ): Promise<CaseRecord[]> {
    const all = await this.listCaseRecords(orgId, matterId);
    const superseded = new Set(
      all
        .map((r) => r.supersedesRecordId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    );
    return all.filter((r) => !superseded.has(r.recordId));
  }

  async attemptTamperCaseRecord(
    orgId: string,
    recordId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }> {
    try {
      await this.#withTenantTx(orgId, async (client) => {
        if (mode === 'update') {
          await client.query(
            `UPDATE case_records SET summary = 'TAMPERED' WHERE record_id = $1`,
            [recordId],
          );
        } else {
          await client.query(`DELETE FROM case_records WHERE record_id = $1`, [
            recordId,
          ]);
        }
      });
      return { blocked: false };
    } catch (err) {
      return {
        blocked: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async writeMatterAndOutboxAtomically(
    input: WriteMatterAndOutboxInput,
  ): Promise<{ matterId: string; outboxId: string }> {
    return this.#withTenantTx(input.orgId, async (client) => {
      const matterId = randomId('mat');
      const mRes = await client.query<{ matter_id: string }>(
        `INSERT INTO matters (matter_id, org_id, month, workflow_id, stage, close_pack_released)
         VALUES ($1, $2, $3, $4, 'initialized', false)
         ON CONFLICT (org_id, workflow_id) DO UPDATE SET updated_at = now()
         RETURNING matter_id`,
        [matterId, input.orgId, input.month, input.workflowId],
      );
      const actualMatterId = mRes.rows[0]!.matter_id;

      if (input.simulateFailureAfterMatterWrite) {
        throw new Error(
          'Simulated transaction failure between matter write and outbox insert',
        );
      }

      const outboxId = randomId('obx');
      await client.query(
        `INSERT INTO outbox_events (outbox_id, org_id, event_id, event_type, payload, status)
         VALUES ($1, $2, $3, $4, $5::jsonb, 'pending')
         ON CONFLICT (org_id, event_id) DO NOTHING`,
        [
          outboxId,
          input.orgId,
          input.eventId,
          input.eventType,
          JSON.stringify(input.payload),
        ],
      );

      return { matterId: actualMatterId, outboxId };
    });
  }

  async listOutboxEvents(orgId: string): Promise<OutboxEventRecord[]> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        outbox_id: string;
        org_id: string;
        event_id: string;
        event_type: string;
        payload: Record<string, unknown>;
        status: OutboxEventRecord['status'];
        created_at: Date;
      }>(`SELECT * FROM outbox_events ORDER BY created_at ASC`);
      return res.rows.map((r) => ({
        outboxId: r.outbox_id,
        orgId: r.org_id,
        eventId: r.event_id,
        eventType: r.event_type,
        payload: r.payload ?? {},
        status: r.status,
        createdAt: r.created_at.toISOString(),
      }));
    });
  }

  async consumeEventOnce(
    orgId: string,
    eventId: string,
    handler: () => Promise<void>,
  ): Promise<{ accepted: boolean; duplicate: boolean }> {
    return this.#withTenantTx(orgId, async (client) => {
      const claimed = await client.query<{ event_id: string }>(
        `INSERT INTO processed_events (org_id, event_id)
         VALUES ($1, $2)
         ON CONFLICT (org_id, event_id) DO NOTHING
         RETURNING event_id`,
        [orgId, eventId],
      );
      if (claimed.rows.length === 0) {
        return { accepted: false, duplicate: true };
      }
      await handler();
      await client.query(
        `UPDATE outbox_events SET status = 'processed', processed_at = now() WHERE event_id = $1`,
        [eventId],
      );
      return { accepted: true, duplicate: false };
    });
  }

  async dispose(): Promise<void> {
    if (this.#pool) {
      const p = this.#pool;
      this.#pool = undefined;
      await p.end();
    }
  }
}
