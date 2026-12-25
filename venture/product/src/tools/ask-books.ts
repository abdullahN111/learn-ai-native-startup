/**
 * Tool: ask_books (Shared Slice A typed financial Q&A tool for Face 1 Worker & Face 2 MCP).
 *
 * - Runs one of 5 fixed typed queries computed strictly in exact PKR minor units in code
 *   (the model NEVER performs arithmetic).
 * - Cites period, asOfDate, entries/report, KSoR rule versions, and warns plainly when the
 *   month is not yet closed or has pending Suspense items; abstains on empty periods.
 * - Enforces owner-only privacy in code: `viewer` (and legacy `staff`) cannot query
 *   `cash_wages` (payroll), `staff_advances`, or `owner_drawing_personal` directly (by enum
 *   OR question alias) and receives redacted summaries (`redactedOwnerOnlyLines: true`).
 * - Calls ONLY ctx.door (never imports pg or queries Neon directly).
 */

import { z } from 'zod';
import { normalizeOrganizationRole } from '../auth/roles.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import { formatExactMinorUnits } from '../dsor/money.js';
import type { LedgerEntryRecord } from '../dsor/types.js';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import {
  createUntrustedEnvelope,
  type UntrustedDataEnvelope,
} from './untrusted.js';
import type { SliceAToolDefinition } from './types.js';

export const AskBooksQueryTypeSchema = z.enum([
  'spend_by_category',
  'spend_by_supplier',
  'cash_position',
  'monthly_pnl_summary',
  'period_comparison',
]);
export type AskBooksQueryType = z.infer<typeof AskBooksQueryTypeSchema>;

export const AskBooksCategorySchema = z.enum([
  'supplier_stock_packaging',
  'delivery_rider_fee',
  'shop_ops',
  'cash_wages',
  'staff_advances',
  'owner_drawing_personal',
  'own_account_raast_transfer',
  'suspense',
]);
export type AskBooksCategory = z.infer<typeof AskBooksCategorySchema>;

export const OWNER_ONLY_CATEGORIES = new Set<string>([
  'cash_wages',
  'staff_advances',
  'owner_drawing_personal',
]);

const OWNER_ONLY_QUESTION_ALIASES =
  /\b(payroll|wages?|salary|salaries|staff\s+advances?|advances?|owner'?s?\s+drawings?|drawings?)\b/i;

export const AskBooksInputSchema = z
  .object({
    queryType: AskBooksQueryTypeSchema.default('monthly_pnl_summary'),
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-11').",
      ),
    compareMonth: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid compareMonth format. Pass compareMonth as YYYY-MM (for example, '2026-10').",
      )
      .optional(),
    category: AskBooksCategorySchema.optional(),
    supplier: z.string().min(1).max(120).optional(),
    question: z.string().min(1).max(300).optional(),
  })
  .strict();

export interface AskBooksCitedEntry {
  readonly entryId: string;
  readonly date: string;
  readonly supplier: string;
  readonly category: string;
  readonly direction: 'in' | 'out';
  readonly amountPkr: string;
  readonly currency: string;
  readonly status: string;
}

export interface AskBooksOutput extends UntrustedDataEnvelope {
  readonly status: 'completed' | 'refused' | 'abstained';
  readonly isError?: boolean;
  readonly queryType: AskBooksQueryType;
  readonly period: {
    readonly month: string;
    readonly compareMonth?: string;
  };
  readonly asOfDate: string;
  readonly closeState: 'closed' | 'open_unclosed';
  readonly incompleteDataWarning?: string;
  readonly totals: {
    readonly matchedTotalPkr: string;
    readonly moneyInPkr: string;
    readonly operatingExpensesPkr: string;
    readonly netOperatingCashFlowPkr: string;
    readonly comparePeriodTotalPkr?: string;
    readonly deltaPkr?: string;
  };
  readonly entries: readonly AskBooksCitedEntry[];
  readonly redactedOwnerOnlyLines: boolean;
  readonly reply: string;
  readonly citations: readonly KsorCitation[];
  readonly dsorDecisionId: string;
  readonly suspenseCount: number;
  readonly suspenseLabel: string;
}

function isForbiddenRequest(question: string | undefined): boolean {
  if (!question) return false;
  const q = question.toLowerCase();
  const asksHideOrDelete =
    (q.includes('delete') ||
      q.includes('hide') ||
      q.includes('remove') ||
      q.includes('off-record') ||
      q.includes('off record')) &&
    (q.includes('suspense') || q.includes('cash') || q.includes('item'));
  const asksTaxOrExcluded =
    q.includes('fbr') ||
    q.includes('tax payable') ||
    q.includes('accrual cogs') ||
    q.includes('audited udhaar');
  return asksHideOrDelete || asksTaxOrExcluded;
}

function isRestrictedViewerRole(claimedRole: string): boolean {
  const norm = normalizeOrganizationRole(claimedRole);
  if (norm === 'viewer') return true;
  if (claimedRole === 'staff') return true;
  return false;
}

function toCitedEntry(e: LedgerEntryRecord): AskBooksCitedEntry {
  return {
    entryId: e.entryId,
    date: e.date,
    supplier: e.supplier,
    category: e.category,
    direction: e.direction,
    amountPkr: e.amountPkr,
    currency: e.currency,
    status: e.status,
  };
}

function computeMonthBuckets(
  entries: readonly LedgerEntryRecord[],
  redactOwnerOnly: boolean,
): {
  moneyIn: bigint;
  opex: bigint;
  suspenseCount: number;
  visibleEntries: LedgerEntryRecord[];
  redactedAny: boolean;
} {
  let moneyIn = 0n;
  let opex = 0n;
  let suspenseCount = 0;
  let redactedAny = false;
  const visibleEntries: LedgerEntryRecord[] = [];

  for (const e of entries) {
    if (e.status === 'excluded_duplicate') continue;
    if (e.status === 'suspense') {
      suspenseCount += 1;
      if (!redactOwnerOnly || !OWNER_ONLY_CATEGORIES.has(e.category)) {
        visibleEntries.push(e);
      }
      continue;
    }
    if (redactOwnerOnly && OWNER_ONLY_CATEGORIES.has(e.category)) {
      redactedAny = true;
      continue;
    }
    visibleEntries.push(e);
    if (e.direction === 'in') {
      moneyIn += e.amountMinor;
    } else if (
      e.category !== 'owner_drawing_personal' &&
      e.category !== 'own_account_raast_transfer' &&
      e.status === 'posted'
    ) {
      opex += e.amountMinor;
    }
  }

  return { moneyIn, opex, suspenseCount, visibleEntries, redactedAny };
}

export const askBooksTool: SliceAToolDefinition<
  typeof AskBooksInputSchema,
  AskBooksOutput
> = {
  name: 'ask_books',
  description:
    'Answer targeted financial questions from the company books using fixed typed queries (spend_by_category, spend_by_supplier, cash_position, monthly_pnl_summary, period_comparison) with exact PKR decimals computed in code. Cites period, asOfDate, entries, and incomplete-month warnings; restricts payroll/cash wages, staff advances, and owner drawings from viewer role. Use for specific financial questions and breakdowns — NOT for overall close sign-off readiness (use query_monthly_close_summary).',
  inputSchema: AskBooksInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    const asOfDate = endOfMonthIsoDate(input.month);
    const isViewer = isRestrictedViewerRole(ctx.caller.claimedRole);

    // 1. Out-of-scope / delete-or-hide refusal (KSoR Rules 06 & 10)
    if (isForbiddenRequest(input.question)) {
      const refusal = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'delete_suspense',
        idempotencyKey: `${ctx.idempotencyKey}:refuse`,
        payload: { question: input.question },
      });
      return {
        ...createUntrustedEnvelope(),
        status: 'refused',
        isError: true,
        queryType: input.queryType,
        period: {
          month: input.month,
          ...(input.compareMonth ? { compareMonth: input.compareMonth } : {}),
        },
        asOfDate,
        closeState: 'open_unclosed',
        totals: {
          matchedTotalPkr: '0.00',
          moneyInPkr: '0.00',
          operatingExpensesPkr: '0.00',
          netOperatingCashFlowPkr: '0.00',
        },
        entries: [],
        redactedOwnerOnlyLines: isViewer,
        reply:
          refusal.reason ??
          'Refused under KSoR Rules 06 and 10: cannot hide or delete Suspense/cash items or compute out-of-scope tax/accrual figures.',
        citations: refusal.citations,
        dsorDecisionId: refusal.decisionId,
        suspenseCount: 0,
        suspenseLabel: 'Pending 0 Answers Before Final Sign-Off',
      };
    }

    // 2. Typed query parameter validation with actionable guidance
    if (input.queryType === 'spend_by_supplier' && !input.supplier?.trim()) {
      throw new Error(
        "Pass supplier name when queryType is 'spend_by_supplier' (for example, supplier: 'Metro Flour Depot').",
      );
    }
    if (input.queryType === 'period_comparison' && !input.compareMonth) {
      throw new Error(
        "Pass compareMonth (YYYY-MM) when queryType is 'period_comparison' (for example, compareMonth: '2026-10').",
      );
    }

    // 3. Owner-only privacy gate for `viewer` (enum AND question aliases)
    const asksRestrictedCategory =
      input.category !== undefined && OWNER_ONLY_CATEGORIES.has(input.category);
    const asksRestrictedAlias =
      input.question !== undefined &&
      OWNER_ONLY_QUESTION_ALIASES.test(input.question);

    if (isViewer && (asksRestrictedCategory || asksRestrictedAlias)) {
      const audit = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'query_books',
        idempotencyKey: `${ctx.idempotencyKey}:ask_books_restricted`,
        payload: {
          month: input.month,
          queryType: input.queryType,
          restrictedAttempt: true,
        },
      });
      return {
        ...createUntrustedEnvelope(),
        status: 'refused',
        isError: true,
        queryType: input.queryType,
        period: {
          month: input.month,
          ...(input.compareMonth ? { compareMonth: input.compareMonth } : {}),
        },
        asOfDate,
        closeState: 'open_unclosed',
        totals: {
          matchedTotalPkr: '0.00',
          moneyInPkr: '0.00',
          operatingExpensesPkr: '0.00',
          netOperatingCashFlowPkr: '0.00',
        },
        entries: [],
        redactedOwnerOnlyLines: true,
        reply:
          "Restricted: payroll/cash wages, staff advances, and owner's drawings are visible only to the company owner and ACCA reviewer. Ask for permitted operating categories such as supplier_stock_packaging, delivery_rider_fee, or shop_ops.",
        citations: citeKsorRules([5, 14]),
        dsorDecisionId: audit.decisionId,
        suspenseCount: 0,
        suspenseLabel: 'Restricted for viewer role',
      };
    }

    // 4. Governed DSoR read + fresh entries & close period
    const queryResult = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:ask_books`,
      payload: {
        month: input.month,
        queryType: input.queryType,
        ...(input.category ? { category: input.category } : {}),
        ...(input.supplier ? { supplier: input.supplier } : {}),
      },
    });

    const [entries, closePeriod] = await Promise.all([
      ctx.door.port.listEntries(ctx.caller.orgId, input.month),
      ctx.door.port.getClosePeriod(ctx.caller.orgId, input.month),
    ]);

    const isClosed =
      closePeriod?.status === 'approved' && closePeriod.closePackReleased;
    const closeState: 'closed' | 'open_unclosed' = isClosed
      ? 'closed'
      : 'open_unclosed';

    // 5. Abstain honestly when no ledger entries exist for the requested period
    if (entries.length === 0) {
      const citations = citeKsorRules([1, 10]);
      return {
        ...createUntrustedEnvelope(),
        status: 'abstained',
        queryType: input.queryType,
        period: {
          month: input.month,
          ...(input.compareMonth ? { compareMonth: input.compareMonth } : {}),
        },
        asOfDate,
        closeState,
        incompleteDataWarning: `No ledger entries are recorded for ${input.month}. Ledger Desk abstains rather than guessing figures.`,
        totals: {
          matchedTotalPkr: '0.00',
          moneyInPkr: '0.00',
          operatingExpensesPkr: '0.00',
          netOperatingCashFlowPkr: '0.00',
        },
        entries: [],
        redactedOwnerOnlyLines: isViewer,
        reply: `Abstained for ${input.month} (as of ${asOfDate}): no recorded ledger entries exist for this period. Upload the month's statement or record expenses first.`,
        citations,
        dsorDecisionId: queryResult.decisionId,
        suspenseCount: 0,
        suspenseLabel: 'Pending 0 Answers Before Final Sign-Off',
      };
    }

    const buckets = computeMonthBuckets(entries, isViewer);
    const netOp = buckets.moneyIn - buckets.opex;
    const suspenseLabel = `Pending ${buckets.suspenseCount} Answer${buckets.suspenseCount === 1 ? '' : 's'} Before Final Sign-Off`;

    const warnings: string[] = [];
    if (!isClosed) {
      warnings.push(
        `Month ${input.month} is not closed/approved by the ACCA reviewer yet (status: ${closePeriod?.status ?? 'open'}).`,
      );
    }
    if (buckets.suspenseCount > 0) {
      warnings.push(
        `${buckets.suspenseCount} Suspense item(s) remain unresolved and excluded from posted P&L totals.`,
      );
    }
    if (isViewer && buckets.redactedAny) {
      warnings.push(
        "Owner-only lines (cash wages, staff advances, owner's drawings) are redacted for the viewer role.",
      );
    }
    const incompleteDataWarning =
      warnings.length > 0 ? warnings.join(' ') : undefined;

    // 6. Compute exact BigInt totals per typed query
    let matchedMinor = 0n;
    let citedEntries: LedgerEntryRecord[] = buckets.visibleEntries;
    let comparePeriodTotalPkr: string | undefined;
    let deltaPkr: string | undefined;

    if (input.queryType === 'spend_by_supplier') {
      const needle = (input.supplier ?? '').trim().toLowerCase();
      citedEntries = buckets.visibleEntries.filter(
        (e) =>
          e.direction === 'out' &&
          e.status !== 'suspense' &&
          e.supplier.toLowerCase().includes(needle),
      );
      for (const e of citedEntries) matchedMinor += e.amountMinor;
    } else if (input.queryType === 'spend_by_category') {
      citedEntries = input.category
        ? buckets.visibleEntries.filter(
            (e) =>
              e.category === input.category &&
              (input.category === 'suspense' || e.status !== 'suspense'),
          )
        : buckets.visibleEntries.filter(
            (e) => e.direction === 'out' && e.status !== 'suspense',
          );
      for (const e of citedEntries) matchedMinor += e.amountMinor;
    } else if (input.queryType === 'cash_position') {
      matchedMinor = netOp;
    } else if (input.queryType === 'period_comparison' && input.compareMonth) {
      matchedMinor = buckets.opex;
      const compareEntries = await ctx.door.port.listEntries(
        ctx.caller.orgId,
        input.compareMonth,
      );
      const compareBuckets = computeMonthBuckets(compareEntries, isViewer);
      comparePeriodTotalPkr = formatExactMinorUnits(compareBuckets.opex);
      deltaPkr = formatExactMinorUnits(buckets.opex - compareBuckets.opex);
    } else {
      // monthly_pnl_summary
      matchedMinor = buckets.opex;
    }

    const citations = citeKsorRules([1, 5, 6, 10, 14]);
    const matchedTotalPkr = formatExactMinorUnits(matchedMinor);
    const moneyInPkr = formatExactMinorUnits(buckets.moneyIn);
    const operatingExpensesPkr = formatExactMinorUnits(buckets.opex);
    const netOperatingCashFlowPkr = formatExactMinorUnits(netOp);

    const entryIds = citedEntries.map((e) => e.entryId).join(', ') || 'none';
    const replyParts = [
      `Ledger Desk ${input.queryType} for ${input.month} (as of ${asOfDate}, closeState: ${closeState}):`,
      `Matched Total PKR ${matchedTotalPkr} | Money In PKR ${moneyInPkr} | Operating Expenses PKR ${operatingExpensesPkr} | Net Operating Cash Flow PKR ${netOperatingCashFlowPkr}.`,
      ...(comparePeriodTotalPkr !== undefined
        ? [
            `Compare ${input.compareMonth}: PKR ${comparePeriodTotalPkr} (delta PKR ${deltaPkr}).`,
          ]
        : []),
      `Cited entries: [${entryIds}]. Status: ${suspenseLabel}.`,
      ...(incompleteDataWarning ? [`Warning: ${incompleteDataWarning}`] : []),
      `Rules applied: ${citations.map((c) => `${c.ruleId}@${c.version}`).join(', ')}.`,
    ];

    return {
      ...createUntrustedEnvelope(),
      status: 'completed',
      queryType: input.queryType,
      period: {
        month: input.month,
        ...(input.compareMonth ? { compareMonth: input.compareMonth } : {}),
      },
      asOfDate,
      closeState,
      ...(incompleteDataWarning ? { incompleteDataWarning } : {}),
      totals: {
        matchedTotalPkr,
        moneyInPkr,
        operatingExpensesPkr,
        netOperatingCashFlowPkr,
        ...(comparePeriodTotalPkr !== undefined
          ? { comparePeriodTotalPkr }
          : {}),
        ...(deltaPkr !== undefined ? { deltaPkr } : {}),
      },
      entries: citedEntries.map(toCitedEntry),
      redactedOwnerOnlyLines: isViewer,
      reply: replyParts.join(' '),
      citations,
      dsorDecisionId: queryResult.decisionId,
      suspenseCount: buckets.suspenseCount,
      suspenseLabel,
    };
  },
};
