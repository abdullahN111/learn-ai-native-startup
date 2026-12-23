/**
 * Tool: record_owner_answer (Logs owner confirmation for a Suspense item through DSoR).
 */

import { z } from 'zod';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import type { SliceAToolDefinition } from './types.js';

export const RecordOwnerAnswerInputSchema = z
  .object({
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-11').",
      ),
    itemId: z
      .string()
      .min(1, 'Call list_open_questions first to get a valid itemId.')
      .max(64),
    answer: z.string().min(1).max(500),
  })
  .strict();

export interface RecordOwnerAnswerOutput {
  readonly status: 'completed' | 'refused';
  readonly reply: string;
  readonly citations: KsorCitation[];
  readonly dsorDecisionId: string;
}

export const recordOwnerAnswerTool: SliceAToolDefinition<
  typeof RecordOwnerAnswerInputSchema,
  RecordOwnerAnswerOutput
> = {
  name: 'record_owner_answer',
  description:
    "Record the shop owner's answer or business-purpose clarification (including Owner's Drawings confirmation) for a specific open Suspense question itemId returned by list_open_questions, without deleting or hiding the original record. Use when the owner is answering an existing open question — NOT to list open questions (use list_open_questions), record a brand-new expense (use record_expense), or approve a close (use approve_or_reject_close).",
  inputSchema: RecordOwnerAnswerInputSchema,
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer:expert'],
  async execute(ctx, input) {
    if (/\b(delete|hide|remove|off-record)\b/i.test(input.answer)) {
      const refused = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'delete_suspense',
        idempotencyKey: `${ctx.idempotencyKey}:owner_refuse`,
        payload: { itemId: input.itemId },
      });
      return {
        status: 'refused',
        reply: refused.reason ?? 'Refused: cannot delete or hide Suspense items.',
        citations: refused.citations,
        dsorDecisionId: refused.decisionId,
      };
    }

    const res = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:owner_answer`,
      payload: {
        month: input.month,
        itemId: input.itemId,
        ownerAnswer: input.answer,
      },
    });

    return {
      status: 'completed',
      reply: `Recorded owner clarification for Suspense item ${input.itemId} for ACCA review (KSoR Rule 06).`,
      citations: citeKsorRules([6, 10]),
      dsorDecisionId: res.decisionId,
    };
  },
};
