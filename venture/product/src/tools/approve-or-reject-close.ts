/**
 * Tool: approve_or_reject_close (ACCA human:expert sign-off gate via DSoR).
 */

import { z } from 'zod';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import type { SliceAToolDefinition } from './types.js';

export const ApproveOrRejectCloseInputSchema = z
  .object({
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-11').",
      ),
    decision: z.enum(['approve', 'reject']),
    note: z.string().max(500).optional(),
    requestState: z.string().min(1).optional(),
    confirmationCode: z.string().min(1).optional(),
    confirm: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.decision === 'reject' && !(val.note ?? '').trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message:
          'Provide a non-empty reviewer note explaining what must be revised before rejecting a close.',
      });
    }
  });

export interface ApproveOrRejectCloseOutput {
  readonly outcome: 'committed' | 'refused';
  readonly closeStatus: 'approved' | 'needs_revision' | 'unchanged';
  readonly closePackReleased: boolean;
  readonly reviewerNote?: string;
  readonly citations: KsorCitation[];
  readonly dsorDecisionId: string;
}

export const approveOrRejectCloseTool: SliceAToolDefinition<
  typeof ApproveOrRejectCloseInputSchema,
  ApproveOrRejectCloseOutput
> = {
  name: 'approve_or_reject_close',
  description:
    'Mandatory ACCA human:expert sign-off gate: approve releases the Monthly Close Pack PDF; reject reverts status to needs_revision with reviewer note and zero ledger mutation.',
  inputSchema: ApproveOrRejectCloseInputSchema,
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
  },
  requiredRoles: ['reviewer:expert'],
  async execute(ctx, input) {
    const res = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'approve_close',
      idempotencyKey: ctx.idempotencyKey,
      payload: {
        month: input.month,
        decision: input.decision,
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
    });

    if (res.outcome !== 'committed') {
      return {
        outcome: 'refused',
        closeStatus: 'unchanged',
        closePackReleased: false,
        citations: res.citations,
        dsorDecisionId: res.decisionId,
      };
    }

    return {
      outcome: 'committed',
      closeStatus: input.decision === 'approve' ? 'approved' : 'needs_revision',
      closePackReleased: input.decision === 'approve',
      ...(input.note !== undefined ? { reviewerNote: input.note } : {}),
      citations: citeKsorRules([10]),
      dsorDecisionId: res.decisionId,
    };
  },
};
