/**
 * Tool: record_owner_answer (Logs owner confirmation for a Suspense item through DSoR).
 */

import { z } from 'zod';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import { scanForPromptInjection } from '../security/input-guards.js';
import {
  createUntrustedEnvelope,
  type UntrustedDataEnvelope,
} from './untrusted.js';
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

export interface RecordOwnerAnswerOutput extends UntrustedDataEnvelope {
  readonly status: 'completed' | 'refused';
  readonly promptInjectionDetected: boolean;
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
    const injection = scanForPromptInjection([input.answer]);
    const securityMeta = {
      ...createUntrustedEnvelope(),
      promptInjectionDetected: injection.detected,
    };

    if (/\b(delete|hide|remove|off-record)\b/i.test(input.answer)) {
      const refused = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'delete_suspense',
        idempotencyKey: `${ctx.idempotencyKey}:owner_refuse`,
        payload: { itemId: input.itemId },
      });
      return {
        ...securityMeta,
        status: 'refused',
        reply: refused.reason ?? 'Refused: cannot delete or hide Suspense items.',
        citations: refused.citations,
        dsorDecisionId: refused.decisionId,
      };
    }

    // Step 24 (SEC-13): Verify itemId actually exists in this company's Suspense items for input.month
    const monthEntries = await ctx.door.port.listEntries(
      ctx.caller.orgId,
      input.month,
    );
    const matchingSuspense = monthEntries.find(
      (e) => e.entryId === input.itemId && e.status === 'suspense',
    );
    if (!matchingSuspense) {
      const audit = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'query_books',
        idempotencyKey: `${ctx.idempotencyKey}:owner_answer_missing`,
        payload: {
          month: input.month,
          itemId: input.itemId,
          notFoundInSuspense: true,
        },
      });
      return {
        ...securityMeta,
        status: 'refused',
        reply: `Refused: Suspense item "${input.itemId}" was not found for ${input.month} in your company. Call list_open_questions first to get a valid open itemId.`,
        citations: citeKsorRules([6, 10]),
        dsorDecisionId: audit.decisionId,
      };
    }

    const res = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'record_owner_answer',
      idempotencyKey: `${ctx.idempotencyKey}:owner_answer`,
      payload: {
        month: input.month,
        itemId: input.itemId,
        ownerAnswer: input.answer,
      },
    });

    if (res.outcome !== 'committed') {
      return {
        ...securityMeta,
        status: 'refused',
        reply:
          res.reason ??
          `Refused: unable to record owner clarification for Suspense item ${input.itemId}.`,
        citations: res.citations,
        dsorDecisionId: res.decisionId,
      };
    }

    return {
      ...securityMeta,
      status: 'completed',
      reply: `Recorded owner clarification for Suspense item ${input.itemId} for ACCA review (KSoR Rule 06).`,
      citations: citeKsorRules([6, 10]),
      dsorDecisionId: res.decisionId,
    };
  },
};
