/**
 * Tool: list_open_questions (Shared Slice A read tool for Face 1 Worker & Face 2 MCP).
 *
 * Lists Suspense items waiting on an owner clarification/answer for a month's close.
 * Calls ONLY ctx.door (never imports pg or queries Neon directly).
 * Wraps all customer-authored text with untrustedData + dataBoundaryNotice (Lesson 17.7).
 */

import { z } from 'zod';
import { normalizeOrganizationRole } from '../auth/roles.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import { OWNER_ONLY_CATEGORIES } from './ask-books.js';
import {
  createUntrustedEnvelope,
  type UntrustedDataEnvelope,
} from './untrusted.js';
import type { SliceAToolDefinition } from './types.js';

export const ListOpenQuestionsInputSchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, "Invalid month format. Pass month as YYYY-MM (for example, '2026-11')."),
    limit: z
      .number()
      .int()
      .min(1, 'Pass limit between 1 and 50.')
      .max(50, 'Pass limit between 1 and 50.')
      .default(20),
  })
  .strict();

export interface OpenQuestionItem {
  readonly itemId: string;
  readonly date: string;
  readonly amountPkr: string;
  readonly currency: string;
  readonly supplier: string;
  readonly suspenseFlag: string;
  readonly note: string;
  readonly suggestedQuestion: string;
}

export interface ListOpenQuestionsOutput extends UntrustedDataEnvelope {
  readonly month: string;
  readonly asOfDate: string;
  readonly openCount: number;
  readonly statusLabel: string;
  readonly items: readonly OpenQuestionItem[];
  readonly citations: readonly KsorCitation[];
  readonly dsorDecisionId: string;
}

function buildSuggestedQuestion(flag: string, supplier: string, amountPkr: string, currency: string): string {
  if (flag === 'receipt_missing') {
    return `Please upload the receipt or confirm the business purpose for ${currency} ${amountPkr} paid to ${supplier} (KSoR Rule 07).`;
  }
  if (flag === 'non_pkr_currency') {
    return `Please confirm the settled PKR amount and business purpose for non-PKR item ${currency} ${amountPkr} (${supplier}).`;
  }
  return `Please clarify the business purpose (or confirm Owner's Drawings) for ${currency} ${amountPkr} (${supplier}) per KSoR Rule 06.`;
}

export const listOpenQuestionsTool: SliceAToolDefinition<
  typeof ListOpenQuestionsInputSchema,
  ListOpenQuestionsOutput
> = {
  name: 'list_open_questions',
  description:
    'List Pending Suspense items waiting on an owner clarification/answer for a given month (YYYY-MM). Use when asked what is still open or which Suspense items need owner answers. Do NOT use to submit an answer (use record_owner_answer) or to list close blockers like duplicates/materiality flags (use list_exceptions).',
  inputSchema: ListOpenQuestionsInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    const queryCmd = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:list_open_questions`,
      payload: { month: input.month, kind: 'list_open_questions' },
    });

    const isViewer =
      normalizeOrganizationRole(ctx.caller.claimedRole) === 'viewer' ||
      ctx.caller.claimedRole === 'staff';
    const entries = await ctx.door.port.listEntries(ctx.caller.orgId, input.month);
    const suspenseEntries = entries.filter(
      (e) =>
        e.status === 'suspense' &&
        e.suspenseFlag !== 'owner_answered' &&
        !(isViewer && OWNER_ONLY_CATEGORIES.has(e.category)),
    );
    const items: OpenQuestionItem[] = suspenseEntries
      .slice(0, input.limit)
      .map((e) => {
        const flag = e.suspenseFlag ?? 'unclassified_suspense';
        return {
          itemId: e.entryId,
          date: e.date,
          amountPkr: e.amountPkr,
          currency: e.currency,
          supplier: e.supplier,
          suspenseFlag: flag,
          note: e.note,
          suggestedQuestion: buildSuggestedQuestion(
            flag,
            e.supplier,
            e.amountPkr,
            e.currency,
          ),
        };
      });

    const openCount = suspenseEntries.length;
    const statusLabel =
      openCount === 0
        ? 'Pending 0 Answers Before Final Sign-Off'
        : `Pending ${openCount} Answer${openCount === 1 ? '' : 's'} Before Final Sign-Off (Held in Suspense)`;

    return {
      ...createUntrustedEnvelope(),
      month: input.month,
      asOfDate: endOfMonthIsoDate(input.month),
      openCount,
      statusLabel,
      items,
      citations: citeKsorRules([6, 7, 10]),
      dsorDecisionId: queryCmd.decisionId,
    };
  },
};
