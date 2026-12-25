/**
 * Step 25: Real Neon Postgres Usage Adapter (`NativeNeonUsageAdapter`).
 *
 * Production rail:
 * - Strict TLS (`ssl: true`), never `rejectUnauthorized: false`.
 * - Every query executes inside a transaction under `SET LOCAL ROLE ledger_desk_app`
 *   (`NOBYPASSRLS`) and `set_config('app.current_org_id', $1, true)` so Forced RLS
 *   blocks cross-tenant reads and writes at the database engine layer.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
import { resolvePgSsl } from '../../dsor/pg-ssl.js';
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

function normalizeConnectionString(connectionString: string | undefined): string {
  const trimmed = connectionString?.trim();
  if (
    !trimmed ||
    trimmed.includes('user:password@ep-dev-branch') ||
    trimmed.includes('replace-with')
  ) {
    throw new Error(
      'NativeNeonUsageAdapter requires a real Neon dev DATABASE_URL in git-ignored venture/product/.dev.vars.',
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

export class NativeNeonUsageAdapter implements UsageStore {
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
      await client.query("SELECT set_config('app.current_org_id', $1, true)", [
        orgId,
      ]);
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

    return this.#withTenantTx(input.orgId, async (client) => {
      const inserted = await client.query<{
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
        cost_usd: string;
        cost_pkr: string;
        review_minutes: string | null;
        accepted_or_corrected: string;
        created_at: Date;
      }>(
        `INSERT INTO usage (
           usage_id, org_id, job_id, correlation_id, channel, call_kind,
           work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
           review_minutes, accepted_or_corrected, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12,
           $13, $14, $15
         )
         ON CONFLICT (usage_id) DO UPDATE SET
           accepted_or_corrected = EXCLUDED.accepted_or_corrected,
           review_minutes = COALESCE(EXCLUDED.review_minutes, usage.review_minutes)
         RETURNING *`,
        [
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
        ],
      );
      const r = inserted.rows[0]!;
      return UsageRowSchema.parse({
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
          r.review_minutes === null ? null : Number(r.review_minutes),
        acceptedOrCorrected: r.accepted_or_corrected,
        createdAt: r.created_at.toISOString(),
      });
    });
  }

  async listUsage(
    orgId: string,
    filter: ListUsageFilter = {},
  ): Promise<UsageRow[]> {
    const limit = Math.max(1, Math.min(filter.limit ?? 200, 500));
    return this.#withTenantTx(orgId, async (client) => {
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (filter.correlationId) {
        params.push(filter.correlationId);
        clauses.push(`correlation_id = $${params.length}`);
      }
      if (filter.jobId) {
        params.push(filter.jobId);
        clauses.push(`job_id = $${params.length}`);
      }
      params.push(limit);

      const whereSql =
        clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await client.query<{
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
        cost_usd: string;
        cost_pkr: string;
        review_minutes: string | null;
        accepted_or_corrected: string;
        created_at: Date;
      }>(
        `SELECT usage_id, org_id, job_id, correlation_id, channel, call_kind,
                work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
                review_minutes, accepted_or_corrected, created_at
         FROM usage
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT $${params.length}`,
        params,
      );

      return res.rows.map((r) =>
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
            r.review_minutes === null ? null : Number(r.review_minutes),
          acceptedOrCorrected: r.accepted_or_corrected,
          createdAt: r.created_at.toISOString(),
        }),
      );
    });
  }

  async updateJobOutcome(
    orgId: string,
    jobId: string,
    update: {
      readonly acceptedOrCorrected: AcceptedOrCorrected;
      readonly reviewMinutes?: number | null;
    },
  ): Promise<number> {
    return this.#withTenantTx(orgId, async (client) => {
      const res =
        update.reviewMinutes !== undefined
          ? await client.query(
              `UPDATE usage
               SET accepted_or_corrected = $1, review_minutes = $2
               WHERE job_id = $3`,
              [update.acceptedOrCorrected, update.reviewMinutes, jobId],
            )
          : await client.query(
              `UPDATE usage
               SET accepted_or_corrected = $1
               WHERE job_id = $2`,
              [update.acceptedOrCorrected, jobId],
            );
      return res.rowCount ?? 0;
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
