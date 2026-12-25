/**
 * Tool: list_exceptions (Shared Slice A read tool for Face 1 Worker & Face 2 MCP).
 *
 * Lists close blockers & audit flags for a month's close: excluded duplicates,
 * materiality > Rs. 50,000 / awaiting_approval items, reviewer-flagged non-P&L Rule 20 items,
 * and blocked close period statuses (missing statement pages / materiality cap).
 * Calls ONLY ctx.door (never imports pg or queries Neon directly).
 */

import { z } from 'zod';
import { normalizeOrganizationRole } from '../auth/roles.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import { PKR_MINOR_50000 } from '../dsor/money.js';
import { OWNER_ONLY_CATEGORIES } from './ask-books.js';
import {
  createUntrustedEnvelope,
  type UntrustedDataEnvelope,
} from './untrusted.js';
import type { SliceAToolDefinition } from './types.js';

export const ListExceptionsInputSchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, "Invalid month format. Pass month as YYYY-MM (for example, '2026-11')."),
    severity: z
      .enum(['all', 'blocking', 'warning'])
      .default('all'),
  })
  .strict();

export interface CloseExceptionItem {
  readonly exceptionId: string;
  readonly kind:
    | 'excluded_duplicate'
    | 'materiality_approval_required'
    | 'reviewer_flagged_non_pnl'
    | 'blocked_missing_pages'
    | 'blocked_materiality'
    | 'needs_revision';
  readonly severity: 'blocking' | 'warning';
  readonly amountPkr?: string;
  readonly entryId?: string;
  readonly summary: string;
  readonly ruleId: string;
}

export interface ListExceptionsOutput extends UntrustedDataEnvelope {
  readonly month: string;
  readonly asOfDate: string;
  readonly exceptionCount: number;
  readonly hasBlockingExceptions: boolean;
  readonly exceptions: readonly CloseExceptionItem[];
  readonly citations: readonly KsorCitation[];
  readonly dsorDecisionId: string;
}

export const listExceptionsTool: SliceAToolDefinition<
  typeof ListExceptionsInputSchema,
  ListExceptionsOutput
> = {
  name: 'list_exceptions',
  description:
    'List close blockers and audit flags for a month (YYYY-MM), including excluded duplicates, continuity gaps, materiality > Rs. 50,000 items awaiting ACCA approval, and KSoR Rule 20 non-P&L flags. Do NOT use for Suspense items waiting on owner answers (use list_open_questions) or general spending Q&A (use ask_books).',
  inputSchema: ListExceptionsInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    const queryCmd = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:list_exceptions`,
      payload: { month: input.month, kind: 'list_exceptions' },
    });

    const [entries, closePeriod] = await Promise.all([
      ctx.door.port.listEntries(ctx.caller.orgId, input.month),
      ctx.door.port.getClosePeriod(ctx.caller.orgId, input.month),
    ]);

    const allExceptions: CloseExceptionItem[] = [];

    if (closePeriod?.status === 'blocked_missing_pages') {
      allExceptions.push({
        exceptionId: `exc_period_${closePeriod.closeId}_pages`,
        kind: 'blocked_missing_pages',
        severity: 'blocking',
        summary: `Monthly close ${input.month} is blocked due to missing statement pages or broken running-balance continuity (KSoR Rule 10 Check 3).`,
        ruleId: 'ksor-rule-10',
      });
    } else if (closePeriod?.status === 'blocked_materiality') {
      allExceptions.push({
        exceptionId: `exc_period_${closePeriod.closeId}_mat`,
        kind: 'blocked_materiality',
        severity: 'blocking',
        summary: `Monthly close ${input.month} is blocked by an unexplained item exceeding the materiality cap (min Rs. 50,000 or 5% of monthly expenses).`,
        ruleId: 'ksor-rule-10',
      });
    } else if (closePeriod?.status === 'needs_revision') {
      allExceptions.push({
        exceptionId: `exc_period_${closePeriod.closeId}_rev`,
        kind: 'needs_revision',
        severity: 'blocking',
        summary: `ACCA reviewer rejected ${input.month} close for revision: ${closePeriod.reviewerNote ?? 'See reviewer note.'}`,
        ruleId: 'ksor-rule-10',
      });
    }

    const isViewer =
      normalizeOrganizationRole(ctx.caller.claimedRole) === 'viewer' ||
      ctx.caller.claimedRole === 'staff';

    for (const e of entries) {
      if (isViewer && OWNER_ONLY_CATEGORIES.has(e.category)) {
        continue;
      }
      if (e.status === 'excluded_duplicate') {
        allExceptions.push({
          exceptionId: `exc_dup_${e.entryId}`,
          kind: 'excluded_duplicate',
          severity: 'warning',
          amountPkr: e.amountPkr,
          entryId: e.entryId,
          summary: `Matched duplicate entry excluded from totals (${e.supplier}, PKR ${e.amountPkr} on ${e.date}).`,
          ruleId: 'ksor-rule-10',
        });
      } else if (
        e.status === 'awaiting_approval' ||
        (e.status !== 'suspense' && e.amountMinor > PKR_MINOR_50000)
      ) {
        allExceptions.push({
          exceptionId: `exc_mat_${e.entryId}`,
          kind: 'materiality_approval_required',
          severity: 'blocking',
          amountPkr: e.amountPkr,
          entryId: e.entryId,
          summary: `Expense PKR ${e.amountPkr} to ${e.supplier} exceeds Rs. 50,000 materiality threshold and awaits ACCA reviewer approval.`,
          ruleId: 'ksor-rule-10',
        });
      } else if (e.status === 'flagged_reviewer') {
        allExceptions.push({
          exceptionId: `exc_r20_${e.entryId}`,
          kind: 'reviewer_flagged_non_pnl',
          severity: 'blocking',
          amountPkr: e.amountPkr,
          entryId: e.entryId,
          summary: `Flagged for ACCA human review (${e.category}, PKR ${e.amountPkr}, ${e.supplier}): ${e.note}`,
          ruleId: 'ksor-rule-20',
        });
      }
    }

    const filtered =
      input.severity === 'all'
        ? allExceptions
        : allExceptions.filter((ex) => ex.severity === input.severity);

    return {
      ...createUntrustedEnvelope(),
      month: input.month,
      asOfDate: endOfMonthIsoDate(input.month),
      exceptionCount: filtered.length,
      hasBlockingExceptions: filtered.some((ex) => ex.severity === 'blocking'),
      exceptions: filtered,
      citations: citeKsorRules([6, 7, 10, 11, 20]),
      dsorDecisionId: queryCmd.decisionId,
    };
  },
};
