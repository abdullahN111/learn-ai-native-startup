/**
 * Real Neon Postgres LedgerPort Adapter (`native-neon`).
 *
 * Production rail (venture/CLAUDE.md Rule 4):
 * - Uses `pg` (works via Hyperdrive in production and direct Neon dev URL in dev/test).
 * - Every query executes inside a transaction setting `SET LOCAL ROLE ledger_desk_app`
 *   (NOBYPASSRLS) and `SET LOCAL app.current_org_id = $1` so Postgres Forced RLS blocks
 *   cross-tenant reads/writes at the database layer.
 * - NEVER silently falls back to fake in-memory data when DATABASE_URL is missing.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
import { resolvePgSsl } from '../pg-ssl.js';
import type {
  AdapterKind,
  ApprovalRecord,
  AuditDecisionRecord,
  ClosePeriodRecord,
  IdempotencyClaimResult,
  IntentRecord,
  LedgerEntryRecord,
  LedgerPort,
  MemberRole,
} from '../types.js';
import type { KsorCitation } from '../../ksor/admitted-rules.js';

function assertRealConnectionString(connectionString: string | undefined): string {
  const trimmed = connectionString?.trim();
  if (
    !trimmed ||
    trimmed.includes('user:password@ep-dev-branch') ||
    trimmed.includes('replace-with')
  ) {
    throw new Error(
      'native-neon adapter requires a real Neon dev DATABASE_URL in git-ignored venture/product/.dev.vars (never falls back to fake in-memory data).',
    );
  }
  // Neon's default copy-paste URL may include channel_binding=require, which pg in workerd
  // does not support over cloudflare:sockets; keep TLS (sslmode=require) while stripping channel_binding.
  try {
    const parsed = new URL(trimmed);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

interface ScopedNeonTx {
  readonly client: PgPoolClient;
  readonly orgId: string;
}

export interface NativeNeonPoolOptions {
  readonly poolMax?: number | undefined;
  readonly connectionTimeoutMillis?: number | undefined;
  readonly idleTimeoutMillis?: number | undefined;
}

export interface NativeNeonPoolTelemetry {
  readonly poolMax: number;
  readonly transactionsExecuted: number;
  readonly totalPoolWaitMs: number;
  readonly maxPoolWaitMs: number;
  readonly avgPoolWaitMs: number;
}

export class NativeNeonLedgerAdapter implements LedgerPort {
  readonly adapterKind: AdapterKind = 'native-neon';
  readonly #connectionString: string;
  readonly #scoped: ScopedNeonTx | undefined;
  readonly #poolMax: number;
  readonly #connectionTimeoutMillis: number;
  readonly #idleTimeoutMillis: number;
  #pool: PgPool | undefined;
  #transactionCount = 0;
  #totalPoolWaitMs = 0;
  #maxPoolWaitMs = 0;
  #hasBetterAuthMemberTable: boolean | undefined;

  constructor(
    connectionString: string | undefined,
    scoped?: ScopedNeonTx,
    options?: NativeNeonPoolOptions,
  ) {
    this.#connectionString = scoped
      ? (connectionString ?? '')
      : assertRealConnectionString(connectionString);
    this.#scoped = scoped;
    this.#poolMax = Math.max(1, Math.min(50, options?.poolMax ?? 20));
    this.#connectionTimeoutMillis = options?.connectionTimeoutMillis ?? 10_000;
    this.#idleTimeoutMillis = options?.idleTimeoutMillis ?? 30_000;
  }

  getTransactionCount(): number {
    return this.#transactionCount;
  }

  getPoolTelemetry(): NativeNeonPoolTelemetry {
    return {
      poolMax: this.#poolMax,
      transactionsExecuted: this.#transactionCount,
      totalPoolWaitMs: this.#totalPoolWaitMs,
      maxPoolWaitMs: this.#maxPoolWaitMs,
      avgPoolWaitMs:
        this.#transactionCount > 0
          ? Number((this.#totalPoolWaitMs / this.#transactionCount).toFixed(1))
          : 0,
    };
  }

  async runInTransaction<T>(
    orgId: string,
    fn: (txPort: LedgerPort) => Promise<T>,
  ): Promise<T> {
    if (this.#scoped && this.#scoped.orgId === orgId) {
      return fn(this);
    }
    return this.#withTenantTx(orgId, async (client) => {
      const scopedAdapter = new NativeNeonLedgerAdapter(
        this.#connectionString,
        { client, orgId },
        {
          poolMax: this.#poolMax,
          connectionTimeoutMillis: this.#connectionTimeoutMillis,
          idleTimeoutMillis: this.#idleTimeoutMillis,
        },
      );
      scopedAdapter.#hasBetterAuthMemberTable = this.#hasBetterAuthMemberTable;
      const result = await fn(scopedAdapter);
      if (this.#hasBetterAuthMemberTable === undefined) {
        this.#hasBetterAuthMemberTable = scopedAdapter.#hasBetterAuthMemberTable;
      }
      return result;
    });
  }

  async #getPool(): Promise<PgPool> {
    if (!this.#pool) {
      const pgMod = await import('pg');
      const PoolCtor = pgMod.Pool ?? pgMod.default?.Pool;
      this.#pool = new PoolCtor({
        connectionString: this.#connectionString,
        max: this.#poolMax,
        connectionTimeoutMillis: this.#connectionTimeoutMillis,
        idleTimeoutMillis: this.#idleTimeoutMillis,
        ssl: resolvePgSsl(this.#connectionString),
      });
    }
    return this.#pool;
  }

  async #withTenantTx<T>(
    orgId: string,
    fn: (client: PgPoolClient) => Promise<T>,
  ): Promise<T> {
    if (this.#scoped) {
      if (this.#scoped.orgId !== orgId) {
        throw new Error(
          `Cross-tenant query blocked inside active transaction: scoped=${this.#scoped.orgId}, requested=${orgId}`,
        );
      }
      return fn(this.#scoped.client);
    }
    const pool = await this.#getPool();
    const waitStart = Date.now();
    const client = await pool.connect();
    const waitMs = Date.now() - waitStart;
    this.#totalPoolWaitMs += waitMs;
    if (waitMs > this.#maxPoolWaitMs) {
      this.#maxPoolWaitMs = waitMs;
    }
    this.#transactionCount += 1;
    try {
      // Combine BEGIN + SET LOCAL ROLE in one network round-trip (Step 35 load-test fix)
      await client.query('BEGIN; SET LOCAL ROLE ledger_desk_app;');
      await client.query(
        `SELECT set_config('app.current_org_id', $1, true)`,
        [orgId],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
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

  async getCompanyAdapterKind(orgId: string): Promise<AdapterKind> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{ adapter_kind: AdapterKind }>(
        `SELECT adapter_kind FROM companies WHERE org_id = $1`,
        [orgId],
      );
      return res.rows[0]?.adapter_kind ?? 'native-neon';
    });
  }

  async verifyMemberRole(
    orgId: string,
    userId: string,
  ): Promise<MemberRole | null> {
    return this.#withTenantTx(orgId, async (client) => {
      // Step 20 + Step 35 load-test fix: cache `public.member` existence check once per adapter
      if (this.#hasBetterAuthMemberTable === undefined) {
        const reg = await client.query<{ tbl: string | null }>(
          `SELECT to_regclass('public.member')::text AS tbl`,
        );
        this.#hasBetterAuthMemberTable = Boolean(reg.rows[0]?.tbl);
      }
      if (this.#hasBetterAuthMemberTable) {
        const baRes = await client.query<{ role: string }>(
          `SELECT role FROM "member" WHERE "organizationId" = $1 AND "userId" = $2`,
          [orgId, userId],
        );
        const baRole = baRes.rows[0]?.role?.trim().toLowerCase();
        if (
          baRole === 'owner' ||
          baRole === 'reviewer' ||
          baRole === 'viewer' ||
          baRole === 'staff' ||
          baRole === 'reviewer:expert'
        ) {
          return baRole;
        }
      }

      const res = await client.query<{ role: MemberRole }>(
        `SELECT role FROM company_members WHERE org_id = $1 AND user_id = $2`,
        [orgId, userId],
      );
      return res.rows[0]?.role ?? null;
    });
  }

  async claimIdempotency(
    orgId: string,
    idempotencyKey: string,
  ): Promise<IdempotencyClaimResult> {
    return this.#withTenantTx(orgId, async (client) => {
      const intentRes = await client.query<{
        intent_id: string;
        org_id: string;
        decision_id: string;
        operation: IntentRecord['operation'];
        idempotency_key: string;
        status: IntentRecord['status'];
        entry_id: string | null;
        created_at: Date;
        updated_at: Date;
      }>(
        `SELECT intent_id, org_id, decision_id, operation, idempotency_key, status, entry_id, created_at, updated_at
         FROM dsor_intents
         WHERE idempotency_key = $1`,
        [idempotencyKey],
      );

      const row = intentRes.rows[0];
      if (!row) {
        return { isDuplicate: false };
      }

      const existingIntent: IntentRecord = {
        intentId: row.intent_id,
        orgId: row.org_id,
        decisionId: row.decision_id,
        operation: row.operation,
        idempotencyKey: row.idempotency_key,
        status: row.status,
        ...(row.entry_id ? { entryId: row.entry_id } : {}),
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      };

      const entryRes = await client.query<{
        entry_id: string;
        org_id: string;
        month: string;
        entry_date: string;
        direction: 'in' | 'out';
        amount_minor: string;
        amount_pkr: string;
        currency: string;
        category: string;
        supplier: string;
        status: LedgerEntryRecord['status'];
        suspense_flag: string | null;
        receipt_key: string | null;
        receipt_sha256: string | null;
        linked_original_ref: string | null;
        note: string;
        idempotency_key: string;
        created_at: Date;
      }>(
        `SELECT * FROM ledger_entries WHERE idempotency_key = $1`,
        [idempotencyKey],
      );

      const e = entryRes.rows[0];
      const existingEntry: LedgerEntryRecord | undefined = e
        ? {
            entryId: e.entry_id,
            orgId: e.org_id,
            month: e.month,
            date: e.entry_date,
            direction: e.direction,
            amountMinor: BigInt(e.amount_minor),
            amountPkr: e.amount_pkr,
            currency: e.currency,
            category: e.category,
            supplier: e.supplier,
            status: e.status,
            ...(e.suspense_flag ? { suspenseFlag: e.suspense_flag } : {}),
            ...(e.receipt_key ? { receiptKey: e.receipt_key } : {}),
            ...(e.receipt_sha256 ? { receiptSha256: e.receipt_sha256 } : {}),
            ...(e.linked_original_ref
              ? { linkedOriginalRef: e.linked_original_ref }
              : {}),
            note: e.note,
            idempotencyKey: e.idempotency_key,
            createdAt: e.created_at.toISOString(),
          }
        : undefined;

      return {
        isDuplicate: true,
        existingIntent,
        ...(existingEntry ? { existingEntry } : {}),
      };
    });
  }

  async recordAuditDecision(
    orgId: string,
    decision: AuditDecisionRecord,
  ): Promise<void> {
    await this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `INSERT INTO dsor_audit_decisions
          (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason, citations, recorded_before_answer, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)`,
        [
          decision.decisionId,
          orgId,
          decision.userId,
          decision.resolvedRole,
          decision.operation,
          decision.idempotencyKey,
          decision.outcome,
          decision.reason,
          JSON.stringify(decision.citations),
          decision.recordedBeforeAnswer,
          decision.createdAt,
        ],
      );
    });
  }

  async recordIntent(orgId: string, intent: IntentRecord): Promise<void> {
    await this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `INSERT INTO dsor_intents
          (intent_id, org_id, decision_id, operation, idempotency_key, status, entry_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          intent.intentId,
          orgId,
          intent.decisionId,
          intent.operation,
          intent.idempotencyKey,
          intent.status,
          intent.entryId ?? null,
          intent.createdAt,
          intent.updatedAt,
        ],
      );
    });
  }

  async updateIntentStatus(
    orgId: string,
    intentId: string,
    status: IntentRecord['status'],
    entryId?: string,
  ): Promise<void> {
    await this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `UPDATE dsor_intents
         SET status = $1, entry_id = COALESCE($2, entry_id), updated_at = now()
         WHERE intent_id = $3`,
        [status, entryId ?? null, intentId],
      );
    });
  }

  async insertLedgerEntry(
    orgId: string,
    entry: LedgerEntryRecord,
  ): Promise<void> {
    await this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `INSERT INTO ledger_entries
          (entry_id, org_id, month, entry_date, direction, amount_minor, amount_pkr, currency, category, supplier, status, suspense_flag, receipt_key, receipt_sha256, linked_original_ref, note, idempotency_key, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (org_id, idempotency_key) DO NOTHING`,
        [
          entry.entryId,
          orgId,
          entry.month,
          entry.date,
          entry.direction,
          entry.amountMinor.toString(),
          entry.amountPkr,
          entry.currency,
          entry.category,
          entry.supplier,
          entry.status,
          entry.suspenseFlag ?? null,
          entry.receiptKey ?? null,
          entry.receiptSha256 ?? null,
          entry.linkedOriginalRef ?? null,
          entry.note,
          entry.idempotencyKey,
          entry.createdAt,
        ],
      );
    });
  }

  async recordOwnerClarification(
    orgId: string,
    month: string,
    entryId: string,
    answer: string,
  ): Promise<boolean> {
    const annotation = `[Owner clarification: ${answer.trim()}]`;
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{ entry_id: string }>(
        `UPDATE ledger_entries
         SET suspense_flag = 'owner_answered',
             note = CASE WHEN note = '' THEN $1 ELSE note || ' | ' || $1 END
         WHERE month = $2 AND entry_id = $3 AND status = 'suspense'
         RETURNING entry_id`,
        [annotation, month, entryId],
      );
      return res.rows.length > 0;
    });
  }

  async listEntries(
    orgId: string,
    month?: string,
  ): Promise<LedgerEntryRecord[]> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        entry_id: string;
        org_id: string;
        month: string;
        entry_date: string;
        direction: 'in' | 'out';
        amount_minor: string;
        amount_pkr: string;
        currency: string;
        category: string;
        supplier: string;
        status: LedgerEntryRecord['status'];
        suspense_flag: string | null;
        receipt_key: string | null;
        receipt_sha256: string | null;
        linked_original_ref: string | null;
        note: string;
        idempotency_key: string;
        created_at: Date;
      }>(
        month
          ? `SELECT * FROM ledger_entries WHERE month = $1 ORDER BY created_at ASC`
          : `SELECT * FROM ledger_entries ORDER BY created_at ASC`,
        month ? [month] : [],
      );
      return res.rows.map((e) => ({
        entryId: e.entry_id,
        orgId: e.org_id,
        month: e.month,
        date: e.entry_date,
        direction: e.direction,
        amountMinor: BigInt(e.amount_minor),
        amountPkr: e.amount_pkr,
        currency: e.currency,
        category: e.category,
        supplier: e.supplier,
        status: e.status,
        ...(e.suspense_flag ? { suspenseFlag: e.suspense_flag } : {}),
        ...(e.receipt_key ? { receiptKey: e.receipt_key } : {}),
        ...(e.receipt_sha256 ? { receiptSha256: e.receipt_sha256 } : {}),
        ...(e.linked_original_ref
          ? { linkedOriginalRef: e.linked_original_ref }
          : {}),
        note: e.note,
        idempotencyKey: e.idempotency_key,
        createdAt: e.created_at.toISOString(),
      }));
    });
  }

  async listAuditDecisions(orgId: string): Promise<AuditDecisionRecord[]> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        decision_id: string;
        org_id: string;
        user_id: string;
        resolved_role: string;
        operation: AuditDecisionRecord['operation'];
        idempotency_key: string;
        outcome: AuditDecisionRecord['outcome'];
        reason: string;
        citations: KsorCitation[];
        recorded_before_answer: boolean;
        created_at: Date;
      }>(`SELECT * FROM dsor_audit_decisions ORDER BY created_at ASC`);
      return res.rows.map((r) => ({
        decisionId: r.decision_id,
        orgId: r.org_id,
        userId: r.user_id,
        resolvedRole: r.resolved_role,
        operation: r.operation,
        idempotencyKey: r.idempotency_key,
        outcome: r.outcome,
        reason: r.reason,
        citations: r.citations ?? [],
        recordedBeforeAnswer: r.recorded_before_answer,
        createdAt: r.created_at.toISOString(),
      }));
    });
  }

  async listIntents(orgId: string): Promise<IntentRecord[]> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        intent_id: string;
        org_id: string;
        decision_id: string;
        operation: IntentRecord['operation'];
        idempotency_key: string;
        status: IntentRecord['status'];
        entry_id: string | null;
        created_at: Date;
        updated_at: Date;
      }>(`SELECT * FROM dsor_intents ORDER BY created_at ASC`);
      return res.rows.map((r) => ({
        intentId: r.intent_id,
        orgId: r.org_id,
        decisionId: r.decision_id,
        operation: r.operation,
        idempotencyKey: r.idempotency_key,
        status: r.status,
        ...(r.entry_id ? { entryId: r.entry_id } : {}),
        createdAt: r.created_at.toISOString(),
        updatedAt: r.updated_at.toISOString(),
      }));
    });
  }

  async upsertClosePeriod(
    orgId: string,
    period: ClosePeriodRecord,
  ): Promise<void> {
    await this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `INSERT INTO close_periods (close_id, org_id, month, status, close_pack_released, reviewer_note, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (org_id, month) DO UPDATE
         SET status = EXCLUDED.status,
             close_pack_released = EXCLUDED.close_pack_released,
             reviewer_note = COALESCE(EXCLUDED.reviewer_note, close_periods.reviewer_note),
             updated_at = EXCLUDED.updated_at`,
        [
          period.closeId,
          orgId,
          period.month,
          period.status,
          period.closePackReleased,
          period.reviewerNote ?? null,
          period.updatedAt,
        ],
      );
    });
  }

  async getClosePeriod(
    orgId: string,
    month: string,
  ): Promise<ClosePeriodRecord | null> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        close_id: string;
        org_id: string;
        month: string;
        status: ClosePeriodRecord['status'];
        close_pack_released: boolean;
        reviewer_note: string | null;
        updated_at: Date;
      }>(`SELECT * FROM close_periods WHERE month = $1`, [month]);
      const r = res.rows[0];
      if (!r) return null;
      return {
        closeId: r.close_id,
        orgId: r.org_id,
        month: r.month,
        status: r.status,
        closePackReleased: r.close_pack_released,
        ...(r.reviewer_note ? { reviewerNote: r.reviewer_note } : {}),
        updatedAt: r.updated_at.toISOString(),
      };
    });
  }

  async saveApproval(orgId: string, approval: ApprovalRecord): Promise<void> {
    await this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `INSERT INTO worker_approvals
          (approval_id, org_id, conversation_id, month, required_role, subject, status, expires_at, decided_by, reviewer_note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (approval_id) DO UPDATE
         SET status = EXCLUDED.status,
             decided_by = COALESCE(EXCLUDED.decided_by, worker_approvals.decided_by),
             reviewer_note = COALESCE(EXCLUDED.reviewer_note, worker_approvals.reviewer_note)`,
        [
          approval.approvalId,
          orgId,
          approval.conversationId,
          approval.month,
          approval.requiredRole,
          approval.subject,
          approval.status,
          approval.expiresAt,
          approval.decidedBy ?? null,
          approval.reviewerNote ?? null,
        ],
      );
    });
  }

  async getApproval(
    orgId: string,
    approvalId: string,
  ): Promise<ApprovalRecord | null> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        approval_id: string;
        org_id: string;
        conversation_id: string;
        month: string;
        required_role: ApprovalRecord['requiredRole'];
        subject: string;
        status: ApprovalRecord['status'];
        expires_at: Date;
        decided_by: string | null;
        reviewer_note: string | null;
      }>(`SELECT * FROM worker_approvals WHERE approval_id = $1`, [approvalId]);
      const r = res.rows[0];
      if (!r) return null;
      return {
        approvalId: r.approval_id,
        orgId: r.org_id,
        conversationId: r.conversation_id,
        month: r.month,
        requiredRole: r.required_role,
        subject: r.subject,
        status: r.status,
        expiresAt: r.expires_at.toISOString(),
        ...(r.decided_by ? { decidedBy: r.decided_by } : {}),
        ...(r.reviewer_note ? { reviewerNote: r.reviewer_note } : {}),
      };
    });
  }

  async findDuplicateReceipt(
    orgId: string,
    params: {
      receiptSha256?: string;
      supplier: string;
      date: string;
      amountMinor: bigint;
    },
  ): Promise<LedgerEntryRecord | null> {
    const entries = await this.listEntries(orgId);
    const match = entries.find((e) => {
      if (e.status === 'excluded_duplicate') return false;
      if (
        params.receiptSha256 &&
        e.receiptSha256 &&
        e.receiptSha256 === params.receiptSha256
      ) {
        return true;
      }
      return (
        e.supplier.toLowerCase() === params.supplier.toLowerCase() &&
        e.date === params.date &&
        e.amountMinor === params.amountMinor
      );
    });
    return match ?? null;
  }

  async getMonthlyMissingReceiptMinorTotal(
    orgId: string,
    month: string,
  ): Promise<bigint> {
    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{ total: string | null }>(
        `SELECT COALESCE(SUM(amount_minor), 0)::text AS total
         FROM ledger_entries
         WHERE month = $1 AND status = 'posted' AND receipt_key IS NULL`,
        [month],
      );
      return BigInt(res.rows[0]?.total ?? '0');
    });
  }

  async attemptTamperAuditRow(
    orgId: string,
    decisionId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }> {
    try {
      await this.#withTenantTx(orgId, async (client) => {
        if (mode === 'update') {
          await client.query(
            `UPDATE dsor_audit_decisions SET reason = 'TAMPERED' WHERE decision_id = $1`,
            [decisionId],
          );
        } else {
          await client.query(
            `DELETE FROM dsor_audit_decisions WHERE decision_id = $1`,
            [decisionId],
          );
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

  async dispose(): Promise<void> {
    if (this.#pool) {
      const p = this.#pool;
      this.#pool = undefined;
      await p.end();
    }
  }
}
