/**
 * Per-User Resumable Review Draft Durable Object (`ReviewDraftDO`) — Step 22.
 *
 * Named STRICTLY `org:<orgId>:user:<userId>` from verified auth (NEVER tool input or headers).
 * Persists half-finished accept/correct edits per `month` so a user can close Claude and
 * resume in ChatGPT (or vice versa), while isolating every other user and company.
 *
 * Lifecycle (Founder-decided 2026-12-23):
 * - Auto-clears on `submit_review_answers`
 * - Auto-expires after a 14-day TTL (`14 * 24 * 60 * 60 * 1000` ms) if abandoned
 */

import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import type { Env } from '../contracts.js';
import {
  DRAFT_TTL_DAYS,
  DRAFT_TTL_MS,
  type DraftItemEdit,
  type MonthlyReviewDraft,
} from './types.js';

export { DRAFT_TTL_DAYS, DRAFT_TTL_MS, type DraftItemEdit, type MonthlyReviewDraft };

const SaveDraftBodySchema = z
  .object({
    orgId: z.string().min(1),
    userId: z.string().min(1),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    itemId: z.string().min(1).max(64),
    mode: z.enum(['accept', 'correct']),
    answer: z.string().min(1).max(500),
    nowMs: z.number().int().positive().optional(),
  })
  .strict();

const GetOrClearDraftBodySchema = z
  .object({
    orgId: z.string().min(1),
    userId: z.string().min(1),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    nowMs: z.number().int().positive().optional(),
  })
  .strict();

export class ReviewDraftDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _review_drafts (
          org_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          month TEXT NOT NULL,
          item_id TEXT NOT NULL,
          mode TEXT NOT NULL,
          answer TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          expires_at_ms INTEGER NOT NULL,
          PRIMARY KEY (org_id, user_id, month, item_id)
        );
      `);
    });
  }

  #purgeExpired(nowMs: number): void {
    this.ctx.storage.sql.exec(
      `DELETE FROM _review_drafts WHERE expires_at_ms <= ?`,
      nowMs,
    );
  }

  #readMonthlyDraft(
    orgId: string,
    userId: string,
    month: string,
    nowMs: number,
  ): MonthlyReviewDraft {
    this.#purgeExpired(nowMs);
    const rows = this.ctx.storage.sql
      .exec<{
        item_id: string;
        mode: string;
        answer: string;
        updated_at: string;
        expires_at_ms: number;
      }>(
        `SELECT item_id, mode, answer, updated_at, expires_at_ms
         FROM _review_drafts
         WHERE org_id = ? AND user_id = ? AND month = ? AND expires_at_ms > ?`,
        orgId,
        userId,
        month,
        nowMs,
      )
      .toArray();

    const items: Record<string, DraftItemEdit> = {};
    let maxExpiresMs = 0;
    for (const r of rows) {
      items[r.item_id] = {
        mode: r.mode === 'correct' ? 'correct' : 'accept',
        answer: r.answer,
        updatedAt: r.updated_at,
      };
      if (r.expires_at_ms > maxExpiresMs) maxExpiresMs = r.expires_at_ms;
    }

    return {
      month,
      ttlDays: DRAFT_TTL_DAYS,
      ...(maxExpiresMs > 0
        ? { expiresAt: new Date(maxExpiresMs).toISOString() }
        : {}),
      items,
    };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/internal/draft/get' && request.method === 'POST') {
      const body = GetOrClearDraftBodySchema.parse(await request.json());
      const nowMs = body.nowMs ?? Date.now();
      return Response.json(
        this.#readMonthlyDraft(body.orgId, body.userId, body.month, nowMs),
      );
    }

    if (url.pathname === '/internal/draft/save' && request.method === 'POST') {
      const body = SaveDraftBodySchema.parse(await request.json());
      const nowMs = body.nowMs ?? Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const expiresAtMs = nowMs + DRAFT_TTL_MS;

      this.#purgeExpired(nowMs);
      this.ctx.storage.sql.exec(
        `INSERT INTO _review_drafts
          (org_id, user_id, month, item_id, mode, answer, updated_at, expires_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id, user_id, month, item_id) DO UPDATE SET
           mode = excluded.mode,
           answer = excluded.answer,
           updated_at = excluded.updated_at,
           expires_at_ms = excluded.expires_at_ms`,
        body.orgId,
        body.userId,
        body.month,
        body.itemId,
        body.mode,
        body.answer,
        nowIso,
        expiresAtMs,
      );

      return Response.json({
        saved: true,
        draft: this.#readMonthlyDraft(body.orgId, body.userId, body.month, nowMs),
      });
    }

    if (url.pathname === '/internal/draft/clear' && request.method === 'POST') {
      const body = GetOrClearDraftBodySchema.parse(await request.json());
      this.ctx.storage.sql.exec(
        `DELETE FROM _review_drafts WHERE org_id = ? AND user_id = ? AND month = ?`,
        body.orgId,
        body.userId,
        body.month,
      );
      return Response.json({
        cleared: true,
        draft: {
          month: body.month,
          ttlDays: DRAFT_TTL_DAYS,
          items: {},
        } satisfies MonthlyReviewDraft,
      });
    }

    if (url.pathname === '/internal/draft/purge-org' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1).optional(),
        })
        .parse(await request.json());
      const countRows = (): number =>
        Number(
          this.ctx.storage.sql
            .exec<{ c: number }>(
              `SELECT COUNT(*) AS c FROM _review_drafts WHERE org_id = ?`,
              body.orgId,
            )
            .toArray()[0]?.c ?? 0,
        );
      const beforeCount = countRows();
      this.ctx.storage.sql.exec(
        `DELETE FROM _review_drafts WHERE org_id = ?`,
        body.orgId,
      );
      const afterCount = countRows();
      return Response.json({
        orgId: body.orgId,
        beforeCount,
        deletedCount: beforeCount - afterCount,
        afterCount,
      });
    }

    if (url.pathname === '/internal/draft/purge-expired' && request.method === 'POST') {
      const body = z
        .object({
          nowMs: z.number().int().positive().optional(),
        })
        .parse(await request.json());
      const nowMs = body.nowMs ?? Date.now();
      const before = Number(
        this.ctx.storage.sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _review_drafts WHERE expires_at_ms <= ?`,
            nowMs,
          )
          .toArray()[0]?.c ?? 0,
      );
      this.#purgeExpired(nowMs);
      return Response.json({ deletedCount: before });
    }

    return new Response('Not Found', { status: 404 });
  }
}

export function getReviewDraftDO(
  env: Env,
  orgId: string,
  userId: string,
): DurableObjectStub {
  if (!env.REVIEW_DRAFT) {
    throw new Error('REVIEW_DRAFT Durable Object binding is missing.');
  }
  return env.REVIEW_DRAFT.get(
    env.REVIEW_DRAFT.idFromName(`org:${orgId}:user:${userId}`),
  );
}
