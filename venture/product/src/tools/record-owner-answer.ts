/**
 * Tool: record_owner_answer (Logs owner confirmation for a Suspense item through DSoR).
 */

import { z } from 'zod';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import type { SliceAToolDefinition } from './types.js';

export const RecordOwnerAnswerInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  itemId: z.string().min(1),
  answer: z.string().min(1),
});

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
    'Log an owner answer clarifying a Pending Suspense item without deleting or hiding the original record.',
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
