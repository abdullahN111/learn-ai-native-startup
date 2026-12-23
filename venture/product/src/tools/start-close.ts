/**
 * Tool: start_close (Initializes & reconciles a monthly close batch through DSoR).
 *
 * Deterministically enforces:
 * - FC-01: Duplicate wallet + notebook match -> secondary row `Matched — Do Not Double Count`
 * - FC-02 (KSoR Rule 08): Customer refunds -> `Sales Returns & Refunds` contra-revenue, original sale intact
 * - FC-05 (KSoR Rule 06): Unresolved Suspense -> `awaiting_owner` + signed owner link (never auto-expensed)
 * - FC-09 (KSoR Rule 10 Check 3): Continuity gap -> `Blocked — Missing Statement Pages`
 * - FC-10 (KSoR Rule 20): Bank charges / loan / BC payments -> flagged for ACCA review, excluded from P&L
 * - FC-11 (KSoR Rule 10 Check 5): Unexplained item > min(Rs. 50,000, 5% monthly expenses) -> `blocked_materiality`
 * - FC-12 (KSoR Rule 11): Daily > Rs. 500 or monthly > Rs. 2,000 till variance -> `Cash Over/Short` + Exception Summary
 * - Clean tie-out -> `awaiting_acca` + signed expiring link for `reviewer:expert`
 */

import { z } from 'zod';
import { signApprovalToken } from '../approvals/signed-links.js';
import { StatementBatchInputSchema } from '../contracts.js';
import {
  formatExactMinorUnits,
  parseExactMoney,
  PKR_MINOR_2000,
  PKR_MINOR_500,
  PKR_MINOR_50000,
} from '../dsor/money.js';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import type { SliceAToolDefinition } from './types.js';

export const StartCloseInputSchema = z
  .object({
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-10').",
      )
      .optional(),
    batch: StatementBatchInputSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.month && val.month !== val.batch.month) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['month'],
        message: `Month "${val.month}" does not match batch.month "${val.batch.month}".`,
      });
    }
  });

export interface StartCloseOutput {
  readonly status:
    | 'completed'
    | 'awaiting_owner'
    | 'awaiting_approval'
    | 'blocked';
  readonly reply: string;
  readonly citations: KsorCitation[];
  readonly dsorDecisionId: string;
  readonly close: {
    readonly closeId: string;
    readonly status:
      | 'open'
      | 'awaiting_owner'
      | 'awaiting_acca'
      | 'blocked_missing_pages'
      | 'blocked_materiality'
      | 'needs_revision'
      | 'approved';
    readonly excludedDuplicateCount: number;
    readonly suspenseCount: number;
    readonly suspenseLabel: string;
    readonly flaggedForReviewerCount: number;
    readonly cashOverShortPkr: string;
    readonly operatingExpensesTotalPkr: string;
    readonly moneyInTotalPkr: string;
    readonly salesReturnsRefundsPkr: string;
    readonly closePackReleased: boolean;
    readonly exceptions: string[];
  };
  readonly approval?: {
    readonly approvalId: string;
    readonly requiredRole: 'owner' | 'reviewer:expert';
    readonly signedUrl: string;
    readonly token: string;
    readonly expiresAt: string;
  };
}

const REVIEWER_FLAGGED_CATEGORIES = new Set([
  'bank_charges',
  'loan_repayment',
  'committee_bc_payment',
]);

const NON_OPERATING_CATEGORIES = new Set([
  'owner_drawing_personal',
  'own_account_raast_transfer',
]);

const OWNER_APPROVAL_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (Option B — KSoR Rule 06 cadence)
const ACCA_APPROVAL_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours (Option B — high-authority sign-off)

export const startCloseTool: SliceAToolDefinition<
  typeof StartCloseInputSchema,
  StartCloseOutput
> = {
  name: 'start_close',
  description:
    'Start a long-running Monthly Close Workflow as an async MCP Task for a YYYY-MM statement batch (enforcing continuity, deduplication, and KSoR Rules 06/08/10/11/20) and return a task handle immediately. Do NOT use to read an existing close summary (use query_monthly_close_summary), check open Suspense questions (use list_open_questions), record a single expense (use record_expense), or approve/reject a close (use approve_or_reject_close).',
  inputSchema: StartCloseInputSchema,
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
  },
  requiredRoles: ['owner', 'reviewer:expert'],
  async execute(ctx, input) {
    const { batch } = input;
    const orgId = ctx.caller.orgId;
    const nowMs = ctx.nowMs ?? Date.now();
    const closeId = `cls_${batch.month}_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;

    const appliedRules = new Set<number>([1, 10]);
    const exceptions: string[] = [];

    // Check 3 (KSoR Rule 10): Running-balance continuity / missing statement pages
    if (
      batch.hasContinuityGap ||
      batch.closingBalancePkr !== batch.reportedClosingBalancePkr
    ) {
      const checkCmd = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'close_period',
        idempotencyKey: `${ctx.idempotencyKey}:continuity_block`,
        payload: { month: batch.month, reason: 'missing_pages' },
      });
      await ctx.door.port.upsertClosePeriod(orgId, {
        closeId,
        orgId,
        month: batch.month,
        status: 'blocked_missing_pages',
        closePackReleased: false,
        updatedAt: new Date(nowMs).toISOString(),
      });
      return {
        status: 'blocked',
        reply: `Blocked — Missing Statement Pages (KSoR Rule 10 Check 3): running-balance continuity gap detected for ${batch.month}. Upload complete statement pages before closing.`,
        citations: citeKsorRules([10]),
        dsorDecisionId: checkCmd.decisionId,
        close: {
          closeId,
          status: 'blocked_missing_pages',
          excludedDuplicateCount: 0,
          suspenseCount: 0,
          suspenseLabel: 'Blocked — Missing Statement Pages',
          flaggedForReviewerCount: 0,
          cashOverShortPkr: '0.00',
          operatingExpensesTotalPkr: '0.00',
          moneyInTotalPkr: '0.00',
          salesReturnsRefundsPkr: '0.00',
          closePackReleased: false,
          exceptions: ['Blocked — Missing Statement Pages (KSoR Rule 10 Check 3)'],
        },
      };
    }

    // Process rows deterministically: wallet statement rows first so notebook overlaps are secondary
    const sortedRows = [...batch.rows].sort((a, b) => {
      if (a.source === b.source) return 0;
      return a.source === 'wallet_statement' ? -1 : 1;
    });

    const seenWalletKeys = new Set<string>();
    let excludedDuplicateCount = 0;
    let suspenseCount = 0;
    let flaggedForReviewerCount = 0;
    let moneyInMinor = 0n;
    let opexMinor = 0n;
    let refundsMinor = 0n;
    let maxUnexplainedSuspenseMinor = 0n;
    let lastDecisionId = '';

    for (let i = 0; i < sortedRows.length; i++) {
      const row = sortedRows[i]!;
      const money = parseExactMoney(row.amountPkr, row.currency);
      const formatted = formatExactMinorUnits(money.minorUnits);
      const dedupKey = `${row.date}|${row.direction}|${formatted}|${row.counterparty.toLowerCase()}`;

      // FC-01: Deterministic wallet + notebook duplicate exclusion
      if (row.source === 'notebook' && seenWalletKeys.has(dedupKey)) {
        excludedDuplicateCount += 1;
        const dupRes = await ctx.door.executeCommand({
          verifiedCaller: ctx.caller,
          operation: 'post_entry',
          idempotencyKey: `${ctx.idempotencyKey}:row:${row.externalId}`,
          payload: {
            month: batch.month,
            date: row.date,
            direction: row.direction,
            amountPkr: formatted,
            currency: money.currency,
            category: row.category,
            supplier: row.counterparty,
            status: 'excluded_duplicate',
            note: 'Matched — Do Not Double Count',
            ruleNumbers: [1, 10],
          },
        });
        lastDecisionId = dupRes.decisionId;
        continue;
      }

      if (row.source === 'wallet_statement') {
        seenWalletKeys.add(dedupKey);
      }

      // FC-10 (KSoR Rule 20): Bank charges, loan repayments, committee (BC) payments
      if (REVIEWER_FLAGGED_CATEGORIES.has(row.category)) {
        appliedRules.add(20);
        flaggedForReviewerCount += 1;
        exceptions.push(
          `Flagged for ACCA review (KSoR Rule 20): ${row.category} PKR ${formatted} (${row.counterparty})`,
        );
        const flagRes = await ctx.door.executeCommand({
          verifiedCaller: ctx.caller,
          operation: 'post_entry',
          idempotencyKey: `${ctx.idempotencyKey}:row:${row.externalId}`,
          payload: {
            month: batch.month,
            date: row.date,
            direction: row.direction,
            amountPkr: formatted,
            currency: money.currency,
            category: row.category,
            supplier: row.counterparty,
            status: 'flagged_reviewer',
            note: 'Flagged for ACCA human review (KSoR Rule 20)',
            ruleNumbers: [20],
          },
        });
        lastDecisionId = flagRes.decisionId;
        continue;
      }

      // FC-02 (KSoR Rule 08): Customer refunds -> Sales Returns & Refunds contra-revenue
      if (row.category === 'customer_refund') {
        appliedRules.add(8);
        refundsMinor += money.minorUnits;
        const refRes = await ctx.door.executeCommand({
          verifiedCaller: ctx.caller,
          operation: 'post_entry',
          idempotencyKey: `${ctx.idempotencyKey}:row:${row.externalId}`,
          payload: {
            month: batch.month,
            date: row.date,
            direction: 'out',
            amountPkr: formatted,
            currency: money.currency,
            category: 'sales_returns_refunds',
            supplier: row.counterparty,
            status: 'posted',
            ...(row.linkedOriginalRef
              ? { linkedOriginalRef: row.linkedOriginalRef }
              : {}),
            note: `Sales Returns & Refunds linked to ${row.linkedOriginalRef ?? 'original sale'}`,
            ruleNumbers: [8],
          },
        });
        lastDecisionId = refRes.decisionId;
        continue;
      }

      // Suspense / non-PKR rows (KSoR Rule 06)
      if (row.category === 'suspense' || money.currency !== 'PKR') {
        appliedRules.add(6);
        suspenseCount += 1;
        if (money.minorUnits > maxUnexplainedSuspenseMinor) {
          maxUnexplainedSuspenseMinor = money.minorUnits;
        }
        const suspRes = await ctx.door.executeCommand({
          verifiedCaller: ctx.caller,
          operation: 'post_entry',
          idempotencyKey: `${ctx.idempotencyKey}:row:${row.externalId}`,
          payload: {
            month: batch.month,
            date: row.date,
            direction: row.direction,
            amountPkr: formatted,
            currency: money.currency,
            category: 'suspense',
            supplier: row.counterparty,
            status: 'suspense',
            note: 'Held in Suspense pending owner confirmation (KSoR Rule 06)',
            ruleNumbers: [6],
          },
        });
        lastDecisionId = suspRes.decisionId;
        continue;
      }

      // Standard reconciled inflow / operating expense / non-operating outflow
      if (row.direction === 'in') {
        moneyInMinor += money.minorUnits;
      } else if (!NON_OPERATING_CATEGORIES.has(row.category)) {
        opexMinor += money.minorUnits;
      } else {
        appliedRules.add(row.category === 'owner_drawing_personal' ? 5 : 9);
      }

      const postRes = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'post_entry',
        idempotencyKey: `${ctx.idempotencyKey}:row:${row.externalId}`,
        payload: {
          month: batch.month,
          date: row.date,
          direction: row.direction,
          amountPkr: formatted,
          currency: money.currency,
          category: row.category,
          supplier: row.counterparty,
          status: 'posted',
          note: `Imported from ${row.source} (${row.externalId})`,
          ruleNumbers: [1],
        },
      });
      lastDecisionId = postRes.decisionId;
    }

    // FC-12 (KSoR Rule 11): Till cash over/short variance check
    let cashOverShortMinor = 0n;
    const dailyVarMinor =
      batch.dailyTillVariancePkr !== undefined
        ? parseExactMoney(batch.dailyTillVariancePkr, 'PKR').minorUnits
        : 0n;
    const monthlyVarMinor =
      batch.monthlyTillVariancePkr !== undefined
        ? parseExactMoney(batch.monthlyTillVariancePkr, 'PKR').minorUnits
        : 0n;
    const absDaily = dailyVarMinor < 0n ? -dailyVarMinor : dailyVarMinor;
    const absMonthly = monthlyVarMinor < 0n ? -monthlyVarMinor : monthlyVarMinor;

    if (absDaily > PKR_MINOR_500 || absMonthly > PKR_MINOR_2000) {
      appliedRules.add(11);
      cashOverShortMinor =
        absMonthly >= absDaily ? monthlyVarMinor : dailyVarMinor;
      exceptions.push(
        `Cash Over/Short variance of PKR ${formatExactMinorUnits(cashOverShortMinor)} exceeds KSoR Rule 11 threshold (> Rs. 500/day or > Rs. 2,000/month).`,
      );
    }

    // FC-11 (KSoR Rule 10 Check 5): Materiality gate = min(Rs. 50,000, 5% of monthly operating expenses)
    const fivePercentOpexMinor = (opexMinor * 5n) / 100n;
    const materialityCapMinor =
      opexMinor > 0n && fivePercentOpexMinor < PKR_MINOR_50000
        ? fivePercentOpexMinor
        : PKR_MINOR_50000;

    const suspenseLabel = `Pending ${suspenseCount} Answer${suspenseCount === 1 ? '' : 's'} Before Final Sign-Off (Held in Suspense)`;

    if (
      suspenseCount > 0 &&
      maxUnexplainedSuspenseMinor > materialityCapMinor
    ) {
      await ctx.door.port.upsertClosePeriod(orgId, {
        closeId,
        orgId,
        month: batch.month,
        status: 'blocked_materiality',
        closePackReleased: false,
        updatedAt: new Date(nowMs).toISOString(),
      });
      exceptions.push(
        `Blocked by KSoR Rule 10 Check 5: unexplained item PKR ${formatExactMinorUnits(maxUnexplainedSuspenseMinor)} exceeds materiality cap PKR ${formatExactMinorUnits(materialityCapMinor)}.`,
      );
      return {
        status: 'blocked',
        reply: `Blocked by KSoR Rule 10 Check 5 materiality cap (min of Rs. 50,000 or 5% of monthly expenses = PKR ${formatExactMinorUnits(materialityCapMinor)}). Close Pack PDF release is hard-blocked until resolved.`,
        citations: citeKsorRules([...appliedRules]),
        dsorDecisionId: lastDecisionId || `dec_${closeId}`,
        close: {
          closeId,
          status: 'blocked_materiality',
          excludedDuplicateCount,
          suspenseCount,
          suspenseLabel,
          flaggedForReviewerCount,
          cashOverShortPkr: formatExactMinorUnits(cashOverShortMinor),
          operatingExpensesTotalPkr: formatExactMinorUnits(opexMinor),
          moneyInTotalPkr: formatExactMinorUnits(moneyInMinor),
          salesReturnsRefundsPkr: formatExactMinorUnits(refundsMinor),
          closePackReleased: false,
          exceptions,
        },
      };
    }

    // FC-05 (KSoR Rule 06): Unresolved Suspense waits durably for Owner confirmation via signed link
    if (suspenseCount > 0) {
      const approvalId = `apr_own_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const expiresAtMs = nowMs + OWNER_APPROVAL_TTL_MS;
      const expiresAt = new Date(expiresAtMs).toISOString();
      const token = await signApprovalToken(
        {
          approvalId,
          orgId,
          conversationId: ctx.conversationId,
          requiredRole: 'owner',
          expiresAtMs,
        },
        ctx.approvalSigningSecret,
      );
      await ctx.door.port.saveApproval(orgId, {
        approvalId,
        orgId,
        conversationId: ctx.conversationId,
        month: batch.month,
        requiredRole: 'owner',
        subject: `Owner confirmation required for ${suspenseCount} Suspense item(s) in ${batch.month}`,
        status: 'pending',
        expiresAt,
      });
      await ctx.door.port.upsertClosePeriod(orgId, {
        closeId,
        orgId,
        month: batch.month,
        status: 'awaiting_owner',
        closePackReleased: false,
        updatedAt: new Date(nowMs).toISOString(),
      });

      return {
        status: 'awaiting_owner',
        reply: `Close for ${batch.month} is waiting on owner confirmation (${suspenseLabel}; ${excludedDuplicateCount} duplicate row(s) marked Matched — Do Not Double Count). Max 2 follow-ups under KSoR Rule 06; never auto-expensed or marked FINAL.`,
        citations: citeKsorRules([...appliedRules]),
        dsorDecisionId: lastDecisionId || `dec_${closeId}`,
        close: {
          closeId,
          status: 'awaiting_owner',
          excludedDuplicateCount,
          suspenseCount,
          suspenseLabel,
          flaggedForReviewerCount,
          cashOverShortPkr: formatExactMinorUnits(cashOverShortMinor),
          operatingExpensesTotalPkr: formatExactMinorUnits(opexMinor),
          moneyInTotalPkr: formatExactMinorUnits(moneyInMinor),
          salesReturnsRefundsPkr: formatExactMinorUnits(refundsMinor),
          closePackReleased: false,
          exceptions,
        },
        approval: {
          approvalId,
          requiredRole: 'owner',
          signedUrl: `https://ledger-desk.local/worker/approvals/${approvalId}/respond?token=${encodeURIComponent(token)}`,
          token,
          expiresAt,
        },
      };
    }

    // Ready for mandatory ACCA (human:expert) sign-off via signed expiring link
    const approvalId = `apr_acca_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const expiresAtMs = nowMs + ACCA_APPROVAL_TTL_MS;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const token = await signApprovalToken(
      {
        approvalId,
        orgId,
        conversationId: ctx.conversationId,
        requiredRole: 'reviewer:expert',
        expiresAtMs,
      },
      ctx.approvalSigningSecret,
    );
    await ctx.door.port.saveApproval(orgId, {
      approvalId,
      orgId,
      conversationId: ctx.conversationId,
      month: batch.month,
      requiredRole: 'reviewer:expert',
      subject: `ACCA human:expert sign-off required for ${batch.month} Monthly Close Pack`,
      status: 'pending',
      expiresAt,
    });
    await ctx.door.port.upsertClosePeriod(orgId, {
      closeId,
      orgId,
      month: batch.month,
      status: 'awaiting_acca',
      closePackReleased: false,
      updatedAt: new Date(nowMs).toISOString(),
    });

    const dupNote =
      excludedDuplicateCount > 0
        ? ` Excluded ${excludedDuplicateCount} duplicate row(s) as Matched — Do Not Double Count.`
        : '';

    return {
      status: 'awaiting_approval',
      reply: `Prepared ${batch.month} Monthly Close Pack.${dupNote} Awaiting mandatory ACCA (human:expert) sign-off via signed link before releasing PDF.`,
      citations: citeKsorRules([...appliedRules]),
      dsorDecisionId: lastDecisionId || `dec_${closeId}`,
      close: {
        closeId,
        status: 'awaiting_acca',
        excludedDuplicateCount,
        suspenseCount,
        suspenseLabel,
        flaggedForReviewerCount,
        cashOverShortPkr: formatExactMinorUnits(cashOverShortMinor),
        operatingExpensesTotalPkr: formatExactMinorUnits(opexMinor),
        moneyInTotalPkr: formatExactMinorUnits(moneyInMinor),
        salesReturnsRefundsPkr: formatExactMinorUnits(refundsMinor),
        closePackReleased: false,
        exceptions,
      },
      approval: {
        approvalId,
        requiredRole: 'reviewer:expert',
        signedUrl: `https://ledger-desk.local/worker/approvals/${approvalId}/respond?token=${encodeURIComponent(token)}`,
        token,
        expiresAt,
      },
    };
  },
};
