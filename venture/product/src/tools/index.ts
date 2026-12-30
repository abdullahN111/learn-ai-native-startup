/**
 * Single-definition Slice A Tool Catalog (`src/tools/`).
 * Reused by both Face 1 (Pi Durable Worker in Step 18) and Face 2 (MCP Server in Step 21).
 * Zero files in src/tools/ import `pg` or query Neon directly.
 */

import { QueryMonthlyCloseInputSchema } from '../contracts.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import {
  assertRoleCanRunTool,
  normalizeOrganizationRole,
} from '../auth/roles.js';
import { askBooksTool, OWNER_ONLY_CATEGORIES } from './ask-books.js';
import { recordExpenseTool } from './record-expense.js';
import { startCloseTool } from './start-close.js';
import { recordOwnerAnswerTool } from './record-owner-answer.js';
import { approveOrRejectCloseTool } from './approve-or-reject-close.js';
import { listOpenQuestionsTool } from './list-open-questions.js';
import { listExceptionsTool } from './list-exceptions.js';
import { reviewOpenQuestionsTool } from './review-open-questions.js';
import { getJobStatusTool } from './get-job-status.js';
import { haltCloseTool } from './halt-close.js';
import { searchDocumentsTool } from './search-documents.js';
import { showDashboardTool } from './show-dashboard.js';
import { createUntrustedEnvelope } from './untrusted.js';
import type { SliceAToolDefinition, ToolExecutionContext } from './types.js';
import type { z } from 'zod';

export * from './types.js';
export * from './untrusted.js';
export { executeQueryMonthlyCloseSummary } from './query-monthly-close.js';
export { askBooksTool } from './ask-books.js';
export { recordExpenseTool } from './record-expense.js';
export { startCloseTool } from './start-close.js';
export { recordOwnerAnswerTool } from './record-owner-answer.js';
export { approveOrRejectCloseTool } from './approve-or-reject-close.js';
export { listOpenQuestionsTool } from './list-open-questions.js';
export { listExceptionsTool } from './list-exceptions.js';
export { getJobStatusTool } from './get-job-status.js';
export { haltCloseTool } from './halt-close.js';
export { searchDocumentsTool } from './search-documents.js';
export {
  parseBankEasypaisaStatement,
  parseStatementTool,
  ParseStatementInputSchema,
  ParseStatementOutputSchema,
} from './parse-statement.js';
export {
  showDashboardTool,
  buildDashboardPlainTextFallback,
  enforceDashboardPayloadBudget,
  hydrateDashboardTaskStatuses,
} from './show-dashboard.js';
export {
  reviewOpenQuestionsTool,
  attachDraftToReviewPayload,
  buildReviewPlainTextFallback,
  enforcePayloadBudget,
} from './review-open-questions.js';

/**
 * Single role-checked entry point for every Slice A tool (Step 20 — Lesson 35.5).
 * Checks the single `ROLE_PERMISSION_TABLE` in code before executing any tool.
 */
export async function executeGovernedTool<
  TSchema extends z.ZodTypeAny,
  TOutput,
>(
  tool: SliceAToolDefinition<TSchema, TOutput>,
  ctx: ToolExecutionContext,
  input: z.infer<TSchema>,
): Promise<TOutput> {
  const normalizedRole = normalizeOrganizationRole(ctx.caller.claimedRole);
  if (normalizedRole) {
    const check = assertRoleCanRunTool(normalizedRole, tool.name);
    if (!check.allowed) {
      throw new Error(check.reason);
    }
  }
  return tool.execute(ctx, input);
}

const StrictQueryMonthlyCloseInputSchema = QueryMonthlyCloseInputSchema.strict();

export const queryMonthlyCloseSummaryTool: SliceAToolDefinition<
  typeof StrictQueryMonthlyCloseInputSchema
> = {
  name: 'query_monthly_close_summary',
  description:
    'Read-only overview of a month close status, sign-off readiness, and reconciled Monthly Close Pack PKR totals (excluded duplicates, operating vs. non-operating outflows, and Suspense count). Use when asked for overall close status or sign-off readiness — NOT for targeted supplier/category Q&A or period comparisons (use ask_books), itemized Suspense questions (use list_open_questions), or audit blockers (use list_exceptions).',
  inputSchema: StrictQueryMonthlyCloseInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:summary`,
      payload: { month: input.month, category: input.category },
    });

    const [closePeriod, liveEntries] = await Promise.all([
      ctx.door.port.getClosePeriod(ctx.caller.orgId, input.month),
      ctx.door.port.listEntries(ctx.caller.orgId, input.month),
    ]);

    const closeStatus = closePeriod?.status ?? 'open';
    const isViewer =
      normalizeOrganizationRole(ctx.caller.claimedRole) === 'viewer' ||
      ctx.caller.claimedRole === 'staff';

    // Step 24 (SEC-08): NEVER fall back to hardcoded SHOP_SYNTH_01 synthetic fixtures
    // when a real tenant has 0 entries; always compute strictly from this tenant's own rows.
    let onlineTransferMinor = 0n;
    let localDeliveryCodMinor = 0n;
    let counterCashMinor = 0n;
    let supplierMinor = 0n;
    let riderMinor = 0n;
    let shopOpsMinor = 0n;
    let cashWagesMinor = 0n;
    let ownerDrawMinor = 0n;
    let raastMinor = 0n;
    let excludedDuplicates = 0;
    const suspenseItems: Array<{
      id: string;
      amountPkr: number;
      channel: 'online_transfer' | 'local_delivery_cod' | 'counter_cash';
      counterpartyPlaceholder: string;
      note: string;
    }> = [];

    const toWholePkr = (minor: bigint): number =>
      Number(minor >= 0n ? (minor + 50n) / 100n : (minor - 50n) / 100n);

    for (const e of liveEntries) {
      if (e.status === 'excluded_duplicate') {
        excludedDuplicates += 1;
        continue;
      }
      if (isViewer && OWNER_ONLY_CATEGORIES.has(e.category)) {
        continue;
      }
      if (e.status === 'suspense') {
        const channel: 'online_transfer' | 'local_delivery_cod' | 'counter_cash' =
          e.category === 'online_transfer'
            ? 'online_transfer'
            : e.category === 'local_delivery_cod'
              ? 'local_delivery_cod'
              : 'counter_cash';
        suspenseItems.push({
          id: e.entryId,
          amountPkr: toWholePkr(e.amountMinor),
          channel,
          counterpartyPlaceholder: e.supplier,
          note: e.note,
        });
        continue;
      }
      if (e.direction === 'in') {
        if (e.category === 'online_transfer') {
          onlineTransferMinor += e.amountMinor;
        } else if (e.category === 'local_delivery_cod') {
          localDeliveryCodMinor += e.amountMinor;
        } else {
          counterCashMinor += e.amountMinor;
        }
      } else if (e.category === 'supplier_stock_packaging') {
        supplierMinor += e.amountMinor;
      } else if (e.category === 'delivery_rider_fee') {
        riderMinor += e.amountMinor;
      } else if (e.category === 'shop_ops') {
        shopOpsMinor += e.amountMinor;
      } else if (e.category === 'cash_wages' && !isViewer) {
        cashWagesMinor += e.amountMinor;
      } else if (e.category === 'owner_drawing_personal' && !isViewer) {
        ownerDrawMinor += e.amountMinor;
      } else if (e.category === 'own_account_raast_transfer') {
        raastMinor += e.amountMinor;
      }
    }

    const moneyInMinor =
      onlineTransferMinor + localDeliveryCodMinor + counterCashMinor;
    const opexMinor =
      supplierMinor + riderMinor + shopOpsMinor + cashWagesMinor;
    const nonOpMinor = ownerDrawMinor + raastMinor;

    const moneyInTotal = toWholePkr(moneyInMinor);
    const opexTotal = toWholePkr(opexMinor);
    const nonOpTotal = toWholePkr(nonOpMinor);
    const pendingCount = suspenseItems.length;
    const statusLabel =
      pendingCount === 0
        ? 'Pending: 0'
        : `Pending ${pendingCount} ${pendingCount === 1 ? 'Answer' : 'Answers'} Before Final Sign-Off (Held in Suspense)`;

    const visibleEntries = liveEntries.filter(
      (e) =>
        e.status !== 'excluded_duplicate' &&
        !(isViewer && OWNER_ONLY_CATEGORIES.has(e.category)),
    );

    const requestedEntries =
      input.category === 'all'
        ? visibleEntries
        : visibleEntries.filter((e) => e.category === input.category);
    const requestedTotalMinor =
      input.category === 'all'
        ? opexMinor
        : requestedEntries.reduce((acc, e) => acc + e.amountMinor, 0n);

    return {
      ...createUntrustedEnvelope(),
      shopCode: ctx.caller.orgId,
      month: input.month,
      currency: 'PKR' as const,
      asOfDate: endOfMonthIsoDate(input.month),
      closeStatus,
      closePackReleased: closePeriod?.closePackReleased ?? false,
      redactedOwnerOnlyLines: isViewer,
      activeRowCount: visibleEntries.length,
      excludedDuplicateCount: excludedDuplicates,
      moneyIn: {
        totalPkr: moneyInTotal,
        onlineTransferPkr: toWholePkr(onlineTransferMinor),
        localDeliveryCodPkr: toWholePkr(localDeliveryCodMinor),
        counterCashPkr: toWholePkr(counterCashMinor),
      },
      operatingExpenses: {
        totalPkr: opexTotal,
        supplierStockPackagingPkr: toWholePkr(supplierMinor),
        deliveryRiderFeePkr: toWholePkr(riderMinor),
        shopOpsPkr: toWholePkr(shopOpsMinor),
        ...(!isViewer ? { cashWagesPkr: toWholePkr(cashWagesMinor) } : {}),
      },
      operatingNetCashFlowPkr: moneyInTotal - opexTotal,
      nonOperatingOutflows: {
        totalPkr: nonOpTotal,
        ownerDrawingPersonalPkr: toWholePkr(ownerDrawMinor),
        ownAccountRaastTransferPkr: toWholePkr(raastMinor),
      },
      walletNetChangePkr: moneyInTotal - opexTotal - nonOpTotal,
      suspense: {
        pendingCount,
        statusLabel,
        items: suspenseItems,
      },
      requestedCategory: {
        name: input.category,
        totalPkr: toWholePkr(requestedTotalMinor),
        rowIds: requestedEntries.map((e) => e.entryId),
      },
    };
  },
};

export const SLICE_A_TOOL_DEFINITIONS = [
  queryMonthlyCloseSummaryTool,
  listOpenQuestionsTool,
  recordOwnerAnswerTool,
  listExceptionsTool,
  approveOrRejectCloseTool,
  recordExpenseTool,
  askBooksTool,
  reviewOpenQuestionsTool,
  startCloseTool,
  getJobStatusTool,
  haltCloseTool,
  searchDocumentsTool,
  showDashboardTool,
] as const;

/**
 * Exact subset of SLICE_A_TOOL_DEFINITIONS exposed on Face 2 (`/mcp`).
 * Uses direct object references — zero duplicated tool definitions.
 */
export const MCP_EXPOSED_TOOL_DEFINITIONS = [
  queryMonthlyCloseSummaryTool,
  listOpenQuestionsTool,
  recordOwnerAnswerTool,
  listExceptionsTool,
  approveOrRejectCloseTool,
  recordExpenseTool,
  askBooksTool,
  reviewOpenQuestionsTool,
  startCloseTool,
  getJobStatusTool,
  haltCloseTool,
  searchDocumentsTool,
  showDashboardTool,
] as const;
