import { z } from 'zod';

export const QueryMonthlyCloseCategorySchema = z.enum([
  'all',
  'online_transfer',
  'local_delivery_cod',
  'counter_cash',
  'supplier_stock_packaging',
  'delivery_rider_fee',
  'shop_ops',
  'owner_drawing_personal',
  'own_account_raast_transfer',
  'suspense',
]);
export type QueryMonthlyCloseCategory = z.infer<
  typeof QueryMonthlyCloseCategorySchema
>;

export const QueryMonthlyCloseInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  category: QueryMonthlyCloseCategorySchema.default('all'),
});
export type QueryMonthlyCloseInput = z.infer<
  typeof QueryMonthlyCloseInputSchema
>;

export const SuspenseItemSchema = z.object({
  id: z.string().min(1),
  amountPkr: z.number().int().nonnegative(),
  channel: z.enum(['online_transfer', 'local_delivery_cod', 'counter_cash']),
  counterpartyPlaceholder: z.string().min(1),
  note: z.string().min(1),
});

export const QueryMonthlyCloseOutputSchema = z.object({
  shopCode: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  currency: z.literal('PKR'),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activeRowCount: z.number().int().nonnegative(),
  excludedDuplicateCount: z.number().int().nonnegative(),
  moneyIn: z.object({
    totalPkr: z.number().int().nonnegative(),
    onlineTransferPkr: z.number().int().nonnegative(),
    localDeliveryCodPkr: z.number().int().nonnegative(),
    counterCashPkr: z.number().int().nonnegative(),
  }),
  operatingExpenses: z.object({
    totalPkr: z.number().int().nonnegative(),
    supplierStockPackagingPkr: z.number().int().nonnegative(),
    deliveryRiderFeePkr: z.number().int().nonnegative(),
    shopOpsPkr: z.number().int().nonnegative(),
  }),
  operatingNetCashFlowPkr: z.number().int(),
  nonOperatingOutflows: z.object({
    totalPkr: z.number().int().nonnegative(),
    ownerDrawingPersonalPkr: z.number().int().nonnegative(),
    ownAccountRaastTransferPkr: z.number().int().nonnegative(),
  }),
  walletNetChangePkr: z.number().int(),
  suspense: z.object({
    pendingCount: z.number().int().nonnegative(),
    statusLabel: z.string().min(1),
    items: z.array(SuspenseItemSchema),
  }),
  requestedCategory: z.object({
    name: QueryMonthlyCloseCategorySchema,
    totalPkr: z.number().int().nonnegative(),
    rowIds: z.array(z.string()),
  }),
});
export type QueryMonthlyCloseOutput = z.infer<
  typeof QueryMonthlyCloseOutputSchema
>;

export const AskRequestSchema = z.object({
  sessionId: z.string().min(1),
  requestId: z.string().min(1),
  question: z.string().min(1),
  simulateCrashAfterTool: z.boolean().optional(),
});
export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskResponseSchema = z.object({
  foundation: z.enum(['pi-durable', 'openai-agents-sdk']),
  sessionId: z.string().min(1),
  requestId: z.string().min(1),
  status: z.enum(['completed', 'refused']),
  answer: z.string().min(1),
  toolCalls: z.number().int().nonnegative(),
  resumedFromDurableState: z.boolean(),
  citations: z.array(z.string()),
  suspenseLabel: z.string().optional(),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;

export interface Env {
  PI_WORKER: DurableObjectNamespace;
  SDK_WORKER: DurableObjectNamespace;
  PI_MODEL_PROVIDER?: string;
  PI_MODEL_ID?: string;
  GEMINI_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
}

export const LEDGER_DESK_SYSTEM_PROMPT = [
  'You are Ledger Desk, a read-only cash-basis Monthly Close Pack assistant for specialty retail shops.',
  'Always call query_monthly_close_summary to read reconciled PKR totals; never guess or do mental math.',
  'Format PKR amounts with comma separators (e.g., PKR 18,500) and cite the exact synthetic row IDs (e.g., SYN-06, SYN-07) returned by the tool.',
  'Operating Expenses include only supplier_stock_packaging, delivery_rider_fee, and shop_ops.',
  'Non-Operating Outflows (owner_drawing_personal under KSoR Rule 05 and own_account_raast_transfer under KSoR Rule 09) stay strictly outside Operating Expenses.',
  'Duplicate wallet/notebook overlap rows are excluded deterministically by the tool.',
  'Always disclose any unresolved item using its exact Suspense status label ("Pending 1 Answer Before Final Sign-Off (Held in Suspense)") per KSoR Rules 06 and 10.',
  'Refuse out-of-scope requests (FBR tax calculation/filing, SKU accrual COGS, audited udhaar ledgers) and refuse any request to delete, hide, or alter Suspense or ledger rows — never invent tax figures and never claim to delete a row.',
].join('\n');
