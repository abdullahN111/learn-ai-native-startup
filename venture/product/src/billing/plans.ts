/**
 * Step 37: Locked Pricing Plans, Paid-Check State Machine, Starter->Growth Gate,
 * Option (C) Split PDF Release Policy & MCP URL-Mode Elicitation Builder.
 *
 * Every constant here traces directly to Step 36 `unit-economics.md` (32.5-min conservative
 * floor = PKR 1,209.29 direct; 50% floor = PKR 2,418.58; 70% floor = PKR 4,030.97) and
 * Step 37 Phase 1A Founder Decisions (2026-12-28).
 */

import type {
  BillingAccessDecision,
  BillingAccountState,
  BillingAction,
  BillingPlanCode,
  BillingPlanSpec,
  BillingReadAction,
  BillingStatus,
  BillingWriteAction,
  CloseTierGateResult,
  McpPaymentElicitationPayload,
  PaymentRail,
  PdfReleaseState,
} from './types.js';

export const ACCEPTED_CLOSE_METER_EVENT_NAME =
  'ledger_desk.accepted_monthly_close';

export const NET_GRACE_DAYS = 7;
export const DISPUTE_REVIEW_SLA_BUSINESS_DAYS = 5;
export const SUSPEND_AFTER_DAYS = 30;
export const POST_CANCELLATION_RETENTION_DAYS = 90;
export const MAX_UNPAID_INTERACTIVE_CALLS_30D = 200;
export const MAX_OPEN_UNCLOSED_MONTHS = 1;
export const REPEAT_NET7_MIN_CLEARED_INVOICES = 2;

export const BILLING_READ_ACTIONS: readonly BillingReadAction[] = [
  'books:read',
  'billing:read',
  'billing:pay_page',
  'search:read',
  'export:read',
] as const;

export const BILLING_WRITE_ACTIONS: readonly BillingWriteAction[] = [
  'expense:record',
  'close:start',
  'close:owner_answer',
  'close:approve',
  'close:halt',
  'records:import',
  'documents:ingest',
  'cron:start_close',
  'workflow:start_close',
] as const;

const READ_ACTION_SET = new Set<string>(BILLING_READ_ACTIONS);

export const BILLING_PLANS: Readonly<Record<BillingPlanCode, BillingPlanSpec>> =
  {
    founding_pilot_m1: {
      code: 'founding_pilot_m1',
      displayName: 'Founding Pilot Month-1 Diagnostic (Capped at 2 Shops Total)',
      baseMonthlyFeePkr: 0,
      pricePerAcceptedClosePkr: 0,
      maxMonthlyTransactions: 150,
      maxAccounts: 1,
      maxEntities: 1,
      handoverDeadlineWorkingDay: 3,
      status: 'founding_pilot',
      notes:
        '100% free diagnostic strictly capped at the first 2 founding pilot shops total; shop #3+ uses PKR 1,500 Paid Diagnostic Credit.',
    },
    starter_clean_close: {
      code: 'starter_clean_close',
      displayName: 'Starter Clean-Close (Time-Boxed 3-Month Founding Pilot)',
      baseMonthlyFeePkr: 0,
      pricePerAcceptedClosePkr: 3500,
      maxMonthlyTransactions: 150,
      maxAccounts: 1,
      maxEntities: 1,
      handoverDeadlineWorkingDay: 3,
      status: 'founding_pilot',
      notes:
        'Pure metered per accepted ACCA-approved close (PKR 0 base, PKR 0 if rejected). Reviewed at Month 3 toward PKR 4,500-5,000.',
    },
    growth_multi_account: {
      code: 'growth_multi_account',
      displayName: 'Growth / Multi-Account Close',
      baseMonthlyFeePkr: 0,
      pricePerAcceptedClosePkr: 5000,
      maxMonthlyTransactions: 400,
      maxAccounts: 2,
      maxEntities: 1,
      handoverDeadlineWorkingDay: 3,
      status: 'active',
      notes:
        'Pure metered per accepted ACCA-approved close (PKR 0 base, PKR 0 if rejected). Clears 70% Contribution I floor (PKR 4,030.97) at 32.5 min.',
    },
    custom_multi_branch: {
      code: 'custom_multi_branch',
      displayName: 'Custom / Multi-Branch Close',
      baseMonthlyFeePkr: 0,
      pricePerAcceptedClosePkr: null,
      maxMonthlyTransactions: null,
      maxAccounts: null,
      maxEntities: null,
      handoverDeadlineWorkingDay: 3,
      status: 'active',
      notes:
        'Flat pre-agreed fee quoted upfront before work starts for >400 txns, >2 accounts, multi-branch/entity, or payroll splits.',
    },
    practice_wholesale: {
      code: 'practice_wholesale',
      displayName: 'Practice Wholesale (Post-Pilot / Step 41 Launch)',
      baseMonthlyFeePkr: 0,
      pricePerAcceptedClosePkr: 1750,
      maxMonthlyTransactions: 400,
      maxAccounts: 2,
      maxEntities: 1,
      handoverDeadlineWorkingDay: 3,
      status: 'post_pilot_step41',
      notes:
        'Co-branded accounting-firm wholesale tier where the partner firm provides its own platform-verified ACCA human:expert sign-off (~92.8% Contrib I on PKR 125.96 AI+runtime+Container direct cost).',
    },
  };

export function createDefaultBillingAccountState(
  orgId: string,
): BillingAccountState {
  return {
    orgId,
    planCode: 'starter_clean_close',
    billingStatus: 'active',
    paymentRail: 'manual_bank_raast',
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    hasPaymentMethodOnFile: false,
    repeatNet7ReleaseEnabled: false,
    clearedInvoicesOnTime: 0,
    openInvoiceId: null,
    openInvoiceIssuedAt: null,
    openInvoiceDueAt: null,
    openInvoiceAmountPkr: 0,
    maxMonthlyTransactions:
      BILLING_PLANS.starter_clean_close.maxMonthlyTransactions ?? 150,
    maxAccounts: BILLING_PLANS.starter_clean_close.maxAccounts ?? 1,
    unpaidInteractiveCalls30d: 0,
    openUnclosedMonths: 0,
    openDisputeOpenedAt: null,
    disputePauseUsedInvoiceId: null,
  };
}

/**
 * Adds N UTC business days (Monday-Friday) to an epoch timestamp.
 * Used to cap the Net-7 dispute clock pause strictly at our 5-business-day review SLA.
 */
export function addBusinessDaysMs(startMs: number, businessDays: number): number {
  const d = new Date(startMs);
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return d.getTime();
}

/**
 * Computes effective billing_status considering Net-7 grace (Day 0-7 active),
 * single-use 5-business-day open-dispute clock pause (Phase 3 hardening),
 * Day-8+ `past_due`, and Day-30+ `suspended` transitions.
 */
export function evaluateEffectiveBillingStatus(
  account: BillingAccountState,
  nowMs = Date.now(),
): BillingStatus {
  if (
    account.billingStatus === 'suspended' ||
    account.billingStatus === 'unpaid'
  ) {
    return account.billingStatus;
  }

  if (account.openInvoiceId && account.openInvoiceAmountPkr > 0) {
    // Phase 3 hardening: an open dispute pauses the Net-7 / Day-8 past_due clock ONCE per
    // invoice, capped strictly at our 5-business-day review SLA (never resets or stacks).
    const disputeOpenedMs = account.openDisputeOpenedAt
      ? Date.parse(account.openDisputeOpenedAt)
      : Number.NaN;
    if (
      Number.isFinite(disputeOpenedMs) &&
      account.disputePauseUsedInvoiceId === account.openInvoiceId
    ) {
      const pauseEndsMs = addBusinessDaysMs(
        disputeOpenedMs,
        DISPUTE_REVIEW_SLA_BUSINESS_DAYS,
      );
      if (nowMs <= pauseEndsMs) {
        return 'active';
      }
    }

    const issuedMs = account.openInvoiceIssuedAt
      ? Date.parse(account.openInvoiceIssuedAt)
      : Number.NaN;
    const dueMs = account.openInvoiceDueAt
      ? Date.parse(account.openInvoiceDueAt)
      : Number.isFinite(issuedMs)
        ? issuedMs + NET_GRACE_DAYS * 24 * 60 * 60 * 1000
        : Number.NaN;

    if (Number.isFinite(issuedMs)) {
      const daysSinceIssue = (nowMs - issuedMs) / (24 * 60 * 60 * 1000);
      if (daysSinceIssue >= SUSPEND_AFTER_DAYS) {
        return 'suspended';
      }
    }
    if (Number.isFinite(dueMs) && nowMs > dueMs) {
      return 'past_due';
    }
  }

  return account.billingStatus;
}

/**
 * Single server-side paid check (Decision 5 + Phase 1A Q1/Q3):
 * - READS are ALWAYS allowed (even when unpaid, past_due, suspended, or over-quota;
 *   customer books are never held hostage or deleted as leverage).
 * - WRITES obey:
 *   1. `unpaid` / `past_due` (Day 8+) / `suspended` (Day 30+): ALL writes blocked.
 *   2. Open Net-7 invoice (Day 0-7): mid-month `expense:record` allowed so good payers
 *      aren't disrupted during transfer settlement, while a 2nd `close:start` / `cron:start_close`
 *      / `workflow:start_close` is blocked to cap unpaid exposure at 1 close.
 *   3. Anti-ghost-shop quota (no-active-close / unpaid interactive cap):
 *      >= 200 interactive calls / rolling 30d OR >= 1 open unclosed month pauses writes
 *      until a complete handover is submitted for close.
 */
export function evaluateBillingAccess(
  account: BillingAccountState,
  action: BillingAction,
  nowMs = Date.now(),
): BillingAccessDecision {
  const isReadAction = READ_ACTION_SET.has(action);
  const effectiveStatus = evaluateEffectiveBillingStatus(account, nowMs);

  if (isReadAction) {
    return {
      allowed: true,
      action,
      isReadAction: true,
      effectiveStatus,
      reasonCode: 'allowed',
      reason: 'Read access and /billing/pay remain open regardless of billing status.',
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  if (effectiveStatus === 'unpaid') {
    return {
      allowed: false,
      action,
      isReadAction: false,
      effectiveStatus,
      reasonCode: 'account_unpaid',
      reason:
        'Account billing is unpaid. Reading your existing books remains open, but new work is paused until payment clears at /billing/pay.',
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  if (effectiveStatus === 'past_due') {
    return {
      allowed: false,
      action,
      isReadAction: false,
      effectiveStatus,
      reasonCode: 'account_past_due',
      reason:
        'Invoice is overdue past the Net-7 window (past_due). Reading your books remains open, but starting closes, recording expenses, workflows, Cron runs, and mutating MCP tools are paused until cleared at /billing/pay.',
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  if (effectiveStatus === 'suspended') {
    return {
      allowed: false,
      action,
      isReadAction: false,
      effectiveStatus,
      reasonCode: 'account_suspended',
      reason:
        'Account is suspended (unpaid 30+ days). All write operations are paused; read-only access and data export remain preserved under our 90-day retention policy. Pay at /billing/pay to reactivate.',
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  // Day 0-7 Net-7 open invoice: block a SECOND close from starting so exposure stays capped at 1 close
  const isNewCloseStart =
    action === 'close:start' ||
    action === 'cron:start_close' ||
    action === 'workflow:start_close';
  if (
    isNewCloseStart &&
    account.openInvoiceId &&
    account.openInvoiceAmountPkr > 0
  ) {
    return {
      allowed: false,
      action,
      isReadAction: false,
      effectiveStatus,
      reasonCode: 'open_invoice_blocks_new_close',
      reason: `An open invoice (${account.openInvoiceId}, PKR ${account.openInvoiceAmountPkr.toLocaleString('en-US')}) is still pending settlement within Net-7. Mid-month expense logging stays open, but a new monthly close cannot start until the prior invoice clears at /billing/pay.`,
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  // Anti-ghost-shop server-side quota (Phase 1A Q1 decision)
  if (
    action === 'expense:record' &&
    account.unpaidInteractiveCalls30d >= MAX_UNPAID_INTERACTIVE_CALLS_30D
  ) {
    return {
      allowed: false,
      action,
      isReadAction: false,
      effectiveStatus,
      reasonCode: 'interactive_quota_exceeded',
      reason: `Rolling 30-day interactive quota reached (${MAX_UNPAID_INTERACTIVE_CALLS_30D} calls without a completed monthly close). Submit your complete monthly statement handover for close or settle billing at /billing/pay to resume writes.`,
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  if (
    action === 'expense:record' &&
    account.openUnclosedMonths >= MAX_OPEN_UNCLOSED_MONTHS &&
    account.clearedInvoicesOnTime === 0
  ) {
    return {
      allowed: false,
      action,
      isReadAction: false,
      effectiveStatus,
      reasonCode: 'open_unclosed_month_limit',
      reason:
        'Unclosed month limit reached (1 open unclosed month at a time before first paid close). Submit a complete monthly handover for close or visit /billing/pay to continue recording expenses.',
      openInvoiceId: account.openInvoiceId,
      openInvoiceAmountPkr: account.openInvoiceAmountPkr,
    };
  }

  return {
    allowed: true,
    action,
    isReadAction: false,
    effectiveStatus,
    reasonCode: 'allowed',
    reason: 'Account billing is active and within plan limits.',
    openInvoiceId: account.openInvoiceId,
    openInvoiceAmountPkr: account.openInvoiceAmountPkr,
  };
}

/**
 * Starter -> Growth explicit pre-close confirmation gate (Phase 1A Q2).
 * Never silently upgrades to PKR 5,000, and never invites dropping/trimming real transactions
 * (KSoR Rule 10). Routes >400 txns or >2 accounts to Custom upfront quote.
 */
export function evaluateCloseTierGate(params: {
  readonly currentPlan: BillingPlanCode;
  readonly transactionCount: number;
  readonly accountCount: number;
  readonly entityCount?: number;
  readonly hasPayrollSplit?: boolean;
  readonly growthUpgradeConfirmed?: boolean;
}): CloseTierGateResult {
  const entityCount = params.entityCount ?? 1;
  const hasPayrollSplit = params.hasPayrollSplit ?? false;

  if (
    params.transactionCount > 400 ||
    params.accountCount > 2 ||
    entityCount > 1 ||
    hasPayrollSplit
  ) {
    return {
      allowed: false,
      effectivePlan: 'custom_multi_branch',
      quotedPricePkr: null,
      requiredAction: 'request_custom_quote',
      message: `This month exceeds Growth limits (${params.transactionCount} transactions, ${params.accountCount} account(s), ${entityCount} entity/entities). Request a flat upfront Custom / Multi-Branch quote before starting this close.`,
    };
  }

  const exceedsStarter =
    params.transactionCount > 150 || params.accountCount > 1;
  if (
    (params.currentPlan === 'starter_clean_close' ||
      params.currentPlan === 'founding_pilot_m1') &&
    exceedsStarter
  ) {
    if (!params.growthUpgradeConfirmed) {
      return {
        allowed: false,
        effectivePlan: 'growth_multi_account',
        quotedPricePkr: 5000,
        requiredAction: 'confirm_growth_tier',
        message: `This month has ${params.transactionCount} transactions and ${params.accountCount} account(s) (Growth tier: PKR 5,000 if accepted by ACCA, PKR 0 if rejected). Approve Growth to continue, or defer / cancel this month's close (complete business records are required per KSoR Rule 10).`,
        options: [
          'Approve Growth (PKR 5,000 if accepted, PKR 0 if rejected)',
          "Defer / cancel this month's close",
        ],
      };
    }
    return {
      allowed: true,
      effectivePlan: 'growth_multi_account',
      quotedPricePkr: 5000,
      requiredAction: 'proceed',
      message:
        'Owner confirmed Growth tier (PKR 5,000 per accepted ACCA-approved close).',
    };
  }

  const spec = BILLING_PLANS[params.currentPlan];
  return {
    allowed: true,
    effectivePlan: params.currentPlan,
    quotedPricePkr: spec.pricePerAcceptedClosePkr,
    requiredAction: 'proceed',
    message: `Within ${spec.displayName} plan limits.`,
  };
}

/**
 * Option (C) split delivery-vs-payment release timing (Phase 1A Q3):
 * - Card-on-file (`stripe_card` + saved payment method): auto-captures and releases PDF immediately.
 * - Verified repeat shop (`repeatNet7ReleaseEnabled` AND `clearedInvoicesOnTime >= 2`): releases on Net-7.
 * - First-time / unverified manual bank/Raast/Easypaisa shop: holds final PDF download behind
 *   `/billing/pay` while showing a 3-number readiness notice (prior paid packs stay readable).
 */
export function evaluatePdfReleaseDecision(params: {
  readonly paymentRail: PaymentRail;
  readonly hasPaymentMethodOnFile: boolean;
  readonly repeatNet7ReleaseEnabled: boolean;
  readonly clearedInvoicesOnTime: number;
}): PdfReleaseState {
  if (params.paymentRail === 'stripe_card' && params.hasPaymentMethodOnFile) {
    return 'released';
  }
  if (
    params.repeatNet7ReleaseEnabled &&
    params.clearedInvoicesOnTime >= REPEAT_NET7_MIN_CLEARED_INVOICES
  ) {
    return 'released';
  }
  return 'held_pending_payment';
}

/**
 * Builds an MCP URL-mode elicitation payload (`mode: 'url'`) plus plain-text fallback
 * pointing strictly to Ledger Desk's own `/billing/pay` page outside AI chat.
 * Zero card or bank credentials ever enter chat or model context.
 */
export function buildMcpPaymentElicitationPayload(params: {
  readonly origin: string;
  readonly orgId: string;
  readonly invoiceId: string | null;
  readonly amountPkr: number;
  readonly reason: string;
}): McpPaymentElicitationPayload {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const payUrlObj = new URL(`${cleanOrigin}/billing/pay`);
  if (params.invoiceId) {
    payUrlObj.searchParams.set('invoiceId', params.invoiceId);
  }
  const paymentUrl = payUrlObj.toString();
  const elicitationId = `elicit_pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const amountLabel =
    params.amountPkr > 0
      ? `PKR ${params.amountPkr.toLocaleString('en-US')}`
      : 'your pending balance';

  const message = `Payment is required to resume new Ledger Desk work (${amountLabel}). Open ${paymentUrl} in your browser to pay securely outside this chat. Never enter card, bank, or Raast credentials inside the AI chat.`;

  return {
    paymentRequired: true,
    elicitation: {
      mode: 'url',
      elicitationId,
      url: paymentUrl,
      message,
    },
    plainTextFallback: `${params.reason} Complete payment outside chat at: ${paymentUrl} — Never enter card numbers, CVV, or bank credentials in chat. Reading your existing books remains available.`,
    paymentUrl,
    invoiceId: params.invoiceId,
    amountPkr: params.amountPkr,
  };
}
