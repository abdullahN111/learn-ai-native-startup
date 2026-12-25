/**
 * Step 26: Real Neon Postgres Feedback Adapter (`NativeNeonFeedbackAdapter`).
 *
 * Production rail:
 * - Strict TLS (`ssl: true`).
 * - Every query executes inside a transaction under `SET LOCAL ROLE ledger_desk_app`
 *   (`NOBYPASSRLS`) and `set_config('app.current_org_id', $1, true)` so Forced RLS
 *   blocks cross-tenant reads and writes at the Postgres engine layer.
 * - Append-only: `feedback_items` grants only `SELECT, INSERT` to `ledger_desk_app`.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
import { resolvePgSsl } from '../../dsor/pg-ssl.js';
import {
  detectContactPii,
  FeedbackItemSchema,
  RecordFeedbackInputSchema,
  type FeedbackItem,
  type FeedbackStore,
  type ListFeedbackFilter,
  type RecordFeedbackInput,
} from '../types.js';

function randomFeedbackId(): string {
  return `fbk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function normalizeConnectionString(connectionString: string | undefined): string {
  const trimmed = connectionString?.trim();
  if (
    !trimmed ||
    trimmed.includes('user:password@ep-dev-branch') ||
    trimmed.includes('replace-with')
  ) {
    throw new Error(
      'NativeNeonFeedbackAdapter requires a valid Neon Postgres connection string.',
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

export class NativeNeonFeedbackAdapter implements FeedbackStore {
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

  async recordFeedback(rawInput: RecordFeedbackInput): Promise<FeedbackItem> {
    const input = RecordFeedbackInputSchema.parse(rawInput);
    const pii = detectContactPii(input.description);
    if (pii.hasPii) {
      throw new Error(pii.reason ?? 'Personal contact details are forbidden in feedback intake.');
    }

    const feedbackId = input.feedbackId ?? randomFeedbackId();
    const correlationId = input.correlationId ?? null;
    const createdAt = input.createdAt ?? new Date().toISOString();

    return this.#withTenantTx(input.orgId, async (client) => {
      const inserted = await client.query<{
        feedback_id: string;
        org_id: string;
        kind: string;
        correlation_id: string | null;
        description: string;
        created_at: Date;
      }>(
        `INSERT INTO feedback_items (
           feedback_id, org_id, kind, correlation_id, description, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING feedback_id, org_id, kind, correlation_id, description, created_at`,
        [
          feedbackId,
          input.orgId,
          input.kind,
          correlationId,
          input.description,
          createdAt,
        ],
      );
      const r = inserted.rows[0]!;
      return FeedbackItemSchema.parse({
        feedbackId: r.feedback_id,
        orgId: r.org_id,
        kind: r.kind,
        correlationId: r.correlation_id,
        description: r.description,
        createdAt: r.created_at.toISOString(),
      });
    });
  }

  async listFeedback(
    orgId: string,
    filter: ListFeedbackFilter = {},
  ): Promise<FeedbackItem[]> {
    const limit = Math.max(1, Math.min(filter.limit ?? 100, 500));
    return this.#withTenantTx(orgId, async (client) => {
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (filter.kind) {
        params.push(filter.kind);
        clauses.push(`kind = $${params.length}`);
      }
      if (filter.correlationId) {
        params.push(filter.correlationId);
        clauses.push(`correlation_id = $${params.length}`);
      }
      params.push(limit);

      const whereSql =
        clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await client.query<{
        feedback_id: string;
        org_id: string;
        kind: string;
        correlation_id: string | null;
        description: string;
        created_at: Date;
      }>(
        `SELECT feedback_id, org_id, kind, correlation_id, description, created_at
         FROM feedback_items
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT $${params.length}`,
        params,
      );

      return res.rows.map((r) =>
        FeedbackItemSchema.parse({
          feedbackId: r.feedback_id,
          orgId: r.org_id,
          kind: r.kind,
          correlationId: r.correlation_id,
          description: r.description,
          createdAt: r.created_at.toISOString(),
        }),
      );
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
