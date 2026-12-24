/**
 * Step 26: Tenant-Isolated Durable Object SQLite Feedback Adapter (`DoSqliteFeedbackAdapter`).
 *
 * Lives inside each company's own `OrgProcessStoreDO` (`company:<orgId>:process-store`),
 * mirroring `007_step26_feedback_and_import.sql` (append-only, zero PII, strict org scoping).
 */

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

export class DoSqliteFeedbackAdapter implements FeedbackStore {
  readonly #sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.#sql = sql;
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _step26_feedback_items (
        feedback_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        correlation_id TEXT,
        description TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_step26_feedback_org_created
        ON _step26_feedback_items(org_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_step26_feedback_org_corr
        ON _step26_feedback_items(org_id, correlation_id);
    `);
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

    this.#sql.exec(
      `INSERT INTO _step26_feedback_items (
         feedback_id, org_id, kind, correlation_id, description, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      feedbackId,
      input.orgId,
      input.kind,
      correlationId,
      input.description,
      createdAt,
    );

    return FeedbackItemSchema.parse({
      feedbackId,
      orgId: input.orgId,
      kind: input.kind,
      correlationId,
      description: input.description,
      createdAt,
    });
  }

  async listFeedback(
    orgId: string,
    filter: ListFeedbackFilter = {},
  ): Promise<FeedbackItem[]> {
    const limit = Math.max(1, Math.min(filter.limit ?? 100, 500));
    let query = `
      SELECT feedback_id, org_id, kind, correlation_id, description, created_at
      FROM _step26_feedback_items
      WHERE org_id = ?`;
    const bindings: unknown[] = [orgId];

    if (filter.kind) {
      query += ' AND kind = ?';
      bindings.push(filter.kind);
    }
    if (filter.correlationId) {
      query += ' AND correlation_id = ?';
      bindings.push(filter.correlationId);
    }
    query += ' ORDER BY created_at DESC LIMIT ?';
    bindings.push(limit);

    const rows = this.#sql
      .exec<{
        feedback_id: string;
        org_id: string;
        kind: string;
        correlation_id: string | null;
        description: string;
        created_at: string;
      }>(query, ...bindings)
      .toArray();

    return rows.map((r) =>
      FeedbackItemSchema.parse({
        feedbackId: r.feedback_id,
        orgId: r.org_id,
        kind: r.kind,
        correlationId: r.correlation_id,
        description: r.description,
        createdAt: r.created_at,
      }),
    );
  }
}
