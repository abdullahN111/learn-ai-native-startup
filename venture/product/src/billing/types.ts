/**
 * Step 37: Get Paid — Billing Domain Types & Zod 4 Schemas.
 *
 * Pure Metered Per-Accepted-Result from Close #1 (Founder-locked 2026-12-28):
 * - PKR 0 fixed monthly base fee
 * - PKR 3,500 per accepted ACCA-approved Starter Clean-Close (<=150 txns, 1 account, 1 entity)
 * - PKR 5,000 per accepted ACCA-approved Growth / Multi-Account Close (<=400 txns, <=2 accounts)
 * - Rejected closes fire 0 meter events (PKR 0 billed mechanically)
 * - Upheld disputes issue append-only credits without deleting underlying `usage` rows
 */

import { z } from 'zod';

export const BillingPlanCodeSchema = z.enum([
  'founding_pilot_m1',
  'starter_clean_close',
  'growth_multi_account',
  'custom_multi_branch',
  'practice_wholesale',
]);
export type BillingPlanCode = z.infer<typeof BillingPlanCodeSchema>;

export const BillingStatusSchema = z.enum([
  'active',
  'past_due',
  'suspended',
  'unpaid',
]);
export type BillingStatus = z.infer<typeof BillingStatusSchema>;

export const PaymentRailSchema = z.enum([
  'stripe_card',
  'manual_bank_raast',
  'manual_easypaisa',
]);
export type PaymentRail = z.infer<typeof PaymentRailSchema>;

export const PdfReleaseStateSchema = z.enum([
  'released',
  'held_pending_payment',
]);
export type PdfReleaseState = z.infer<typeof PdfReleaseStateSchema>;

export const MeterEventStatusSchema = z.enum([
  'metered',
  'invoiced',
  'paid',
  'disputed',
  'credited',
]);
export type MeterEventStatus = z.infer<typeof MeterEventStatusSchema>;

export const DisputeStatusSchema = z.enum(['open', 'upheld', 'denied']);
export type DisputeStatus = z.infer<typeof DisputeStatusSchema>;

export interface BillingPlanSpec {
  readonly code: BillingPlanCode;
  readonly displayName: string;
  readonly baseMonthlyFeePkr: number;
  readonly pricePerAcceptedClosePkr: number | null; // null for custom quote
  readonly maxMonthlyTransactions: number | null;
  readonly maxAccounts: number | null;
  readonly maxEntities: number | null;
  readonly handoverDeadlineWorkingDay: number;
  readonly status: 'active' | 'founding_pilot' | 'post_pilot_step41';
  readonly notes: string;
}

export interface BillingAccountState {
  readonly orgId: string;
  readonly planCode: BillingPlanCode;
  readonly billingStatus: BillingStatus;
  readonly paymentRail: PaymentRail;
  readonly stripeCustomerId?: string | null;
  readonly stripeSubscriptionId?: string | null;
  readonly hasPaymentMethodOnFile: boolean;
  readonly repeatNet7ReleaseEnabled: boolean;
  readonly clearedInvoicesOnTime: number;
  readonly openInvoiceId: string | null;
  readonly openInvoiceIssuedAt: string | null;
  readonly openInvoiceDueAt: string | null;
  readonly openInvoiceAmountPkr: number;
  readonly maxMonthlyTransactions: number;
  readonly maxAccounts: number;
  readonly unpaidInteractiveCalls30d: number;
  readonly openUnclosedMonths: number;
  readonly openDisputeOpenedAt?: string | null;
  readonly disputePauseUsedInvoiceId?: string | null;
  readonly updatedAt?: string;
}

export interface BillingMeterEvent {
  readonly meterEventId: string;
  readonly orgId: string;
  readonly idempotencyKey: string;
  readonly closeMonth: string;
  readonly usageJobId: string;
  readonly approvalId: string;
  readonly planCode: BillingPlanCode;
  readonly eventName: string;
  readonly quantity: number;
  readonly unitAmountPkr: number;
  readonly currency: 'PKR' | 'USD' | 'AED' | 'GBP';
  readonly status: MeterEventStatus;
  readonly providerEventId: string | null;
  readonly providerInvoiceId: string | null;
  readonly pdfReleaseState: PdfReleaseState;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BillingDispute {
  readonly disputeId: string;
  readonly orgId: string;
  readonly meterEventId: string;
  readonly openedByUserId: string;
  readonly reason: string;
  readonly status: DisputeStatus;
  readonly resolutionNote: string | null;
  readonly resolvedByUserId: string | null;
  readonly openedAt: string;
  readonly resolvedAt: string | null;
}

export interface BillingCredit {
  readonly creditId: string;
  readonly orgId: string;
  readonly disputeId: string;
  readonly meterEventId: string;
  readonly idempotencyKey: string;
  readonly amountPkr: number;
  readonly currency: 'PKR' | 'USD' | 'AED' | 'GBP';
  readonly providerCreditNoteId: string | null;
  readonly reason: string;
  readonly issuedByUserId: string;
  readonly issuedAt: string;
}

export type BillingReadAction =
  | 'books:read'
  | 'billing:read'
  | 'billing:pay_page'
  | 'search:read'
  | 'export:read';

export type BillingWriteAction =
  | 'expense:record'
  | 'close:start'
  | 'close:owner_answer'
  | 'close:approve'
  | 'close:halt'
  | 'records:import'
  | 'documents:ingest'
  | 'cron:start_close'
  | 'workflow:start_close';

export type BillingAction = BillingReadAction | BillingWriteAction;

export type BillingBlockReasonCode =
  | 'allowed'
  | 'account_unpaid'
  | 'account_past_due'
  | 'account_suspended'
  | 'open_invoice_blocks_new_close'
  | 'interactive_quota_exceeded'
  | 'open_unclosed_month_limit';

export interface BillingAccessDecision {
  readonly allowed: boolean;
  readonly action: BillingAction;
  readonly isReadAction: boolean;
  readonly effectiveStatus: BillingStatus;
  readonly reasonCode: BillingBlockReasonCode;
  readonly reason: string;
  readonly openInvoiceId: string | null;
  readonly openInvoiceAmountPkr: number;
}

export interface CloseTierGateResult {
  readonly allowed: boolean;
  readonly effectivePlan: BillingPlanCode;
  readonly quotedPricePkr: number | null;
  readonly requiredAction: 'proceed' | 'confirm_growth_tier' | 'request_custom_quote';
  readonly message: string;
  readonly options?: readonly string[];
}

export interface McpPaymentElicitationPayload {
  readonly paymentRequired: true;
  readonly elicitation: {
    readonly mode: 'url';
    readonly elicitationId: string;
    readonly url: string;
    readonly message: string;
  };
  readonly plainTextFallback: string;
  readonly paymentUrl: string;
  readonly invoiceId: string | null;
  readonly amountPkr: number;
}

export const MeterCloseOutcomeInputSchema = z
  .object({
    closeMonth: z.string().regex(/^\d{4}-\d{2}$/),
    usageJobId: z.string().min(1).max(160),
    approvalId: z.string().min(1).max(160),
    outcome: z.enum(['approved', 'rejected']),
    idempotencyKey: z.string().min(4).max(160).optional(),
    planCode: BillingPlanCodeSchema.optional(),
  })
  .strict();

export const UpdateBillingStatusInputSchema = z
  .object({
    planCode: BillingPlanCodeSchema.optional(),
    billingStatus: BillingStatusSchema.optional(),
    paymentRail: PaymentRailSchema.optional(),
    hasPaymentMethodOnFile: z.boolean().optional(),
    repeatNet7ReleaseEnabled: z.boolean().optional(),
    clearedInvoicesOnTime: z.number().int().nonnegative().optional(),
    openInvoiceId: z.string().min(1).max(128).nullable().optional(),
    openInvoiceIssuedAt: z.string().min(10).max(64).nullable().optional(),
    openInvoiceDueAt: z.string().min(10).max(64).nullable().optional(),
    openInvoiceAmountPkr: z.number().int().nonnegative().optional(),
    unpaidInteractiveCalls30d: z.number().int().nonnegative().optional(),
    openUnclosedMonths: z.number().int().nonnegative().optional(),
  })
  .strict();

export const CompletePaymentInputSchema = z
  .object({
    invoiceId: z.string().min(1).max(128),
    paymentRail: PaymentRailSchema.optional(),
    markOnTime: z.boolean().default(true),
  })
  .strict();

export const OpenDisputeInputSchema = z
  .object({
    meterEventId: z.string().min(1).max(128),
    reason: z.string().trim().min(3).max(1000),
  })
  .strict();

export const ResolveDisputeInputSchema = z
  .object({
    decision: z.enum(['upheld', 'denied']),
    resolutionNote: z.string().trim().min(3).max(500),
  })
  .strict();
