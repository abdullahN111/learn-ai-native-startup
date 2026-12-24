/**
 * Step 25: Tenant-Isolated Durable Object SQLite Usage Adapter (`DoSqliteUsageAdapter`).
 *
 * Lives inside each company's own `OrgProcessStoreDO` (`company:<orgId>:process-store`),
 * mirroring `006_step25_usage.sql` so Workers runtime tests and local dev enforce exact
 * Option A schema, correlation ID linkage, and strict per-org scoping.
 */

import {
  computeUsageCost,
  RecordUsageInputSchema,
  UsageRowSchema,
  type AcceptedOrCorrected,
  type ListUsageFilter,
  type RecordUsageInput,
  type UsageRow,
  type UsageStore,
} from '../types.js';

function randomUsageId(): string {
  return `usg_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export class DoSqliteUsageAdapter implements UsageStore {
  readonly #sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.#sql = sql;
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _step25_usage (
        usage_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        job_id TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        call_kind TEXT NOT NULL,
        work_kind TEXT NOT NULL,
        model TEXT NOT NULL,
        tokens_in INTEGER NOT NULL DEFAULT 0,
        tokens_out INTEGER NOT NULL DEFAULT 0,
        cost_usd REAL NOT NULL DEFAULT 0,
        cost_pkr REAL NOT NULL DEFAULT 0,
        review_minutes REAL,
        accepted_or_corrected TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_step25_usage_org_corr
        ON _step25_usage(org_id, correlation_id);
      CREATE INDEX IF NOT EXISTS idx_step25_usage_org_job
        ON _step25_usage(org_id, job_id);
    `);
  }

  async recordUsage(rawInput: RecordUsageInput): Promise<UsageRow> {
    const input = RecordUsageInputSchema.parse(rawInput);
    const usageId = input.usageId ?? randomUsageId();
    const createdAt = input.createdAt ?? new Date().toISOString();
    const computed =
      input.costUsd !== undefined && input.costPkr !== undefined
        ? { costUsd: input.costUsd, costPkr: input.costPkr }
        : computeUsageCost({
            model: input.model,
            tokensIn: input.tokensIn,
            tokensOut: input.tokensOut,
            runtimeUsd: input.callKind === 'deterministic_step' ? 0.0004 : 0.0005,
          });
    const costUsd = input.costUsd ?? computed.costUsd;
    const costPkr = input.costPkr ?? computed.costPkr;
    const reviewMinutes = input.reviewMinutes ?? null;

    this.#sql.exec(
      `INSERT OR REPLACE INTO _step25_usage (
         usage_id, org_id, job_id, correlation_id, channel, call_kind,
         work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
         review_minutes, accepted_or_corrected, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      usageId,
      input.orgId,
      input.jobId,
      input.correlationId,
      input.channel,
      input.callKind,
      input.workKind,
      input.model,
      input.tokensIn,
      input.tokensOut,
      costUsd,
      costPkr,
      reviewMinutes,
      input.acceptedOrCorrected,
      createdAt,
    );

    return UsageRowSchema.parse({
      usageId,
      orgId: input.orgId,
      jobId: input.jobId,
      correlationId: input.correlationId,
      channel: input.channel,
      callKind: input.callKind,
      workKind: input.workKind,
      model: input.model,
      tokensIn: input.tokensIn,
      tokensOut: input.tokensOut,
      costUsd,
      costPkr,
      reviewMinutes,
      acceptedOrCorrected: input.acceptedOrCorrected,
      createdAt,
    });
  }

  async listUsage(
    orgId: string,
    filter: ListUsageFilter = {},
  ): Promise<UsageRow[]> {
    const limit = Math.max(1, Math.min(filter.limit ?? 200, 500));
    let query = `
      SELECT usage_id, org_id, job_id, correlation_id, channel, call_kind,
             work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
             review_minutes, accepted_or_corrected, created_at
      FROM _step25_usage
      WHERE org_id = ?`;
    const bindings: unknown[] = [orgId];

    if (filter.correlationId) {
      query += ' AND correlation_id = ?';
      bindings.push(filter.correlationId);
    }
    if (filter.jobId) {
      query += ' AND job_id = ?';
      bindings.push(filter.jobId);
    }
    query += ' ORDER BY created_at DESC LIMIT ?';
    bindings.push(limit);

    const rows = this.#sql
      .exec<{
        usage_id: string;
        org_id: string;
        job_id: string;
        correlation_id: string;
        channel: string;
        call_kind: string;
        work_kind: string;
        model: string;
        tokens_in: number;
        tokens_out: number;
        cost_usd: number;
        cost_pkr: number;
        review_minutes: number | null;
        accepted_or_corrected: string;
        created_at: string;
      }>(query, ...bindings)
      .toArray();

    return rows.map((r) =>
      UsageRowSchema.parse({
        usageId: r.usage_id,
        orgId: r.org_id,
        jobId: r.job_id,
        correlationId: r.correlation_id,
        channel: r.channel,
        callKind: r.call_kind,
        workKind: r.work_kind,
        model: r.model,
        tokensIn: Number(r.tokens_in),
        tokensOut: Number(r.tokens_out),
        costUsd: Number(r.cost_usd),
        costPkr: Number(r.cost_pkr),
        reviewMinutes:
          r.review_minutes === null || r.review_minutes === undefined
            ? null
            : Number(r.review_minutes),
        acceptedOrCorrected: r.accepted_or_corrected,
        createdAt: r.created_at,
      }),
    );
  }

  async updateJobOutcome(
    orgId: string,
    jobId: string,
    update: {
      readonly acceptedOrCorrected: AcceptedOrCorrected;
      readonly reviewMinutes?: number | null;
    },
  ): Promise<number> {
    if (update.reviewMinutes !== undefined) {
      this.#sql.exec(
        `UPDATE _step25_usage
         SET accepted_or_corrected = ?, review_minutes = ?
         WHERE org_id = ? AND job_id = ?`,
        update.acceptedOrCorrected,
        update.reviewMinutes,
        orgId,
        jobId,
      );
    } else {
      this.#sql.exec(
        `UPDATE _step25_usage
         SET accepted_or_corrected = ?
         WHERE org_id = ? AND job_id = ?`,
        update.acceptedOrCorrected,
        orgId,
        jobId,
      );
    }
    const countRow = this.#sql
      .exec<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM _step25_usage WHERE org_id = ? AND job_id = ?`,
        orgId,
        jobId,
      )
      .toArray()[0];
    return Number(countRow?.cnt ?? 0);
  }
}
