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
  month: z
    .string()
    .regex(
      /^\d{4}-\d{2}$/,
      "Invalid month format. Pass month as YYYY-MM (for example, '2026-11').",
    ),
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
  AUTH_DOOR?: DurableObjectNamespace;
  COMPANY_COORDINATOR?: DurableObjectNamespace;
  GLOBAL_COORDINATOR?: DurableObjectNamespace;
  ORG_PROCESS_STORE?: DurableObjectNamespace;
  REVIEW_DRAFT?: DurableObjectNamespace;
  PLATFORM_CONTROL?: DurableObjectNamespace;
  API_KEY_DIRECTORY?: DurableObjectNamespace;
  MONTHLY_CLOSE_WORKFLOW?: Workflow;
  DOCUMENT_INGEST_WORKFLOW?: Workflow;
  DREAM_WORKFLOW?: Workflow;
  AI?: {
    run(model: string, input: { text: string[] }): Promise<{ data?: number[][] }>;
  };
  EVENTS_QUEUE?: Queue;
  RECEIPTS_BUCKET?: R2Bucket;
  HYPERDRIVE?: { connectionString: string };
  APP_ENV?: string;
  BETTER_AUTH_BASE_URL?: string;
  TRUSTED_ORIGINS?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_AI_GATEWAY_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  /** Base URL for the Step 31 OpenAI Privacy Filter service (local or Cloudflare Container `standard-1`). */
  PRIVACY_FILTER_URL?: string;
  DATABASE_URL?: string;
  BETTER_AUTH_SECRET?: string;
  APPROVAL_SIGNING_SECRET?: string;
  WEBHOOK_SIGNING_SECRET?: string;
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  PLATFORM_ADMIN_SECRET?: string;
  PI_MODEL_PROVIDER?: string;
  PI_MODEL_ID?: string;
  GEMINI_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  /** Step 37 Stripe Test Mode secrets (kept strictly in git-ignored .dev.vars or Wrangler secrets). */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_API_BASE_URL?: string;
  /** Explicit test/CI-only opt-in flags (NEVER set in wrangler.jsonc or production). */
  ENABLE_LEGACY_TEST_ROUTES?: string;
  ALLOW_TEST_CLOCK_HEADER?: string;
  ALLOW_DEV_FALLBACK_SECRETS?: string;
  ALLOW_LOCAL_DEV_OAUTH?: string;
  ALLOW_SYNTHETIC_RECEIPT_BYTES?: string;
  /** Comma-separated verified ACCA reviewer emails (optional env mirror alongside verified_reviewers table). */
  VERIFIED_REVIEWER_EMAILS?: string;
}

/**
 * Step 18 Conversation HTTP Schemas (zero crash-injection flags on public HTTP API!).
 */
export const AttachmentInputSchema = z.object({
  fileName: z.string().min(1),
  contentType: z.string().min(1),
  contentBase64: z.string().min(1),
  extractedText: z.string().optional(),
});
export type AttachmentInput = z.infer<typeof AttachmentInputSchema>;

export const ExpenseInputSchema = z.object({
  date: z.string().optional(),
  amountPkr: z.union([z.string(), z.number()]).optional(),
  currency: z.string().optional(),
  supplier: z.string().optional(),
  category: z.string().optional(),
  note: z.string().optional(),
  receiptMissing: z.boolean().optional(),
});
export type ExpenseInput = z.infer<typeof ExpenseInputSchema>;

export const StatementRowInputSchema = z.object({
  externalId: z.string().min(1),
  source: z.enum(['wallet_statement', 'notebook']),
  date: z.string().min(1),
  direction: z.enum(['in', 'out']),
  amountPkr: z.union([z.string(), z.number()]),
  currency: z.string().default('PKR'),
  counterparty: z.string().min(1),
  category: z.string().min(1),
  linkedOriginalRef: z.string().optional(),
});
export type StatementRowInput = z.infer<typeof StatementRowInputSchema>;

export const StatementBatchInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  openingBalancePkr: z.number(),
  closingBalancePkr: z.number(),
  reportedClosingBalancePkr: z.number(),
  hasContinuityGap: z.boolean().default(false),
  dailyTillVariancePkr: z.number().optional(),
  monthlyTillVariancePkr: z.number().optional(),
  rows: z.array(StatementRowInputSchema),
});
export type StatementBatchInput = z.infer<typeof StatementBatchInputSchema>;

export const ConversationMessageRequestSchema = z.object({
  requestId: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/).default('2026-11'),
  message: z.string().min(1),
  attachment: AttachmentInputSchema.optional(),
  expenseInput: ExpenseInputSchema.optional(),
  statementBatch: StatementBatchInputSchema.optional(),
});
export type ConversationMessageRequest = z.infer<
  typeof ConversationMessageRequestSchema
>;

export const ApprovalRespondRequestSchema = z
  .object({
    token: z.string().min(1),
    decision: z.enum(['approve', 'reject']),
    note: z.string().optional(),
  })
  .strict();
export type ApprovalRespondRequest = z.infer<
  typeof ApprovalRespondRequestSchema
>;

/**
 * Step 20 Strict Public /api/v1/* Schemas.
 * Every public schema uses `.strict()` so:
 * - Zero client-supplied orgId/companyId/organizationId fields are accepted
 * - Zero Step 18/19 test-only HTTP simulation flags (simulateCrashAfterTool,
 *   simulateCrashBeforeStartRecorded, simulateDropQueueSend) are accepted on public routes
 */
export const PublicRecordExpenseRequestSchema = z
  .object({
    requestId: z.string().min(1),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    date: z.string().min(1),
    amountPkr: z.union([z.string(), z.number()]),
    currency: z.string().default('PKR'),
    supplier: z.string().min(1),
    category: z.string().default('shop_ops'),
    note: z.string().default(''),
    receiptMissing: z.boolean().optional(),
    attachment: AttachmentInputSchema.optional(),
  })
  .strict();

export const PublicAskBooksRequestSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    question: z.string().min(1),
  })
  .strict();

export const PublicStartCloseRequestSchema = z
  .object({
    requestId: z.string().min(1),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    statementBatch: StatementBatchInputSchema,
    designatedReviewerUserId: z.string().min(1).optional(),
    confirmGrowthTier: z.boolean().optional(),
    accountCount: z.number().int().positive().optional(),
  })
  .strict();

export const PublicWorkerMessageRequestSchema = z
  .object({
    requestId: z.string().min(1),
    conversationId: z.string().min(1).default('default'),
    month: z.string().regex(/^\d{4}-\d{2}$/).default('2026-11'),
    message: z.string().min(1),
    attachment: AttachmentInputSchema.optional(),
    expenseInput: ExpenseInputSchema.optional(),
    statementBatch: StatementBatchInputSchema.optional(),
  })
  .strict();

export const PublicCoordinatorStopRequestSchema = z
  .object({
    stopped: z.boolean(),
    reason: z.string().optional(),
  })
  .strict();

export const PublicWhatsappLinkConfirmSchema = z
  .object({
    phoneNumber: z.string().min(6),
    code: z.string().min(6),
    optedIn: z.boolean().default(true),
  })
  .strict();

export const PublicWhatsappOutboundPolicySchema = z
  .object({
    phoneNumber: z.string().min(6),
    nowMs: z.number().int().positive().optional(),
  })
  .strict();

export const PublicWhatsappUnlinkSchema = z
  .object({
    phoneNumber: z.string().min(6),
  })
  .strict();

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
