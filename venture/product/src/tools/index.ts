/**
 * Single-definition Slice A Tool Catalog (`src/tools/`).
 * Reused by both Face 1 (Pi Durable Worker in Step 18) and Face 2 (MCP Server in Step 21).
 * Zero files in src/tools/ import `pg` or query Neon directly.
 */

import { QueryMonthlyCloseInputSchema } from '../contracts.js';
import {
  assertRoleCanRunTool,
  normalizeOrganizationRole,
} from '../auth/roles.js';
import { executeQueryMonthlyCloseSummary } from './query-monthly-close.js';
import { askBooksTool } from './ask-books.js';
import { recordExpenseTool } from './record-expense.js';
import { startCloseTool } from './start-close.js';
import { recordOwnerAnswerTool } from './record-owner-answer.js';
import { approveOrRejectCloseTool } from './approve-or-reject-close.js';
import { listOpenQuestionsTool } from './list-open-questions.js';
import { listExceptionsTool } from './list-exceptions.js';
import { reviewOpenQuestionsTool } from './review-open-questions.js';
import { getJobStatusTool } from './get-job-status.js';
import { haltCloseTool } from './halt-close.js';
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
    const baseSummary = executeQueryMonthlyCloseSummary(input);

    // If this tenant has live DSoR entries for the month, compute tenant-isolated live counts/status
    if (liveEntries.length > 0) {
      let moneyInMinor = 0n;
      let supplierMinor = 0n;
      let riderMinor = 0n;
      let shopOpsMinor = 0n;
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

      const isViewer =
        normalizeOrganizationRole(ctx.caller.claimedRole) === 'viewer' ||
        ctx.caller.claimedRole === 'staff';

      for (const e of liveEntries) {
        if (e.status === 'excluded_duplicate') {
          excludedDuplicates += 1;
          continue;
        }
        if (e.status === 'suspense') {
          suspenseItems.push({
            id: e.entryId,
            amountPkr: Math.round(Number(e.amountMinor) / 100),
            channel: 'counter_cash',
            counterpartyPlaceholder: e.supplier,
            note: e.note,
          });
          continue;
        }
        if (e.direction === 'in') {
          moneyInMinor += e.amountMinor;
        } else if (e.category === 'supplier_stock_packaging') {
          supplierMinor += e.amountMinor;
        } else if (e.category === 'delivery_rider_fee') {
          riderMinor += e.amountMinor;
        } else if (e.category === 'shop_ops') {
          shopOpsMinor += e.amountMinor;
        } else if (e.category === 'owner_drawing_personal' && !isViewer) {
          ownerDrawMinor += e.amountMinor;
        } else if (e.category === 'own_account_raast_transfer') {
          raastMinor += e.amountMinor;
        }
      }

      const toWholePkr = (minor: bigint): number =>
        Math.round(Number(minor) / 100);
      const moneyInTotal = toWholePkr(moneyInMinor);
      const opexTotal = toWholePkr(supplierMinor + riderMinor + shopOpsMinor);
      const nonOpTotal = toWholePkr(ownerDrawMinor + raastMinor);
      const pendingCount = suspenseItems.length;
      const statusLabel =
        pendingCount === 0
          ? 'Pending: 0'
          : `Pending ${pendingCount} ${pendingCount === 1 ? 'Answer' : 'Answers'} Before Final Sign-Off (Held in Suspense)`;

      return {
        ...createUntrustedEnvelope(),
        shopCode: ctx.caller.orgId,
        month: input.month,
        currency: 'PKR' as const,
        asOfDate: `${input.month}-30`,
        closeStatus,
        closePackReleased: closePeriod?.closePackReleased ?? false,
        activeRowCount: liveEntries.length - excludedDuplicates,
        excludedDuplicateCount: excludedDuplicates,
        moneyIn: {
          totalPkr: moneyInTotal,
          onlineTransferPkr: 0,
          localDeliveryCodPkr: 0,
          counterCashPkr: moneyInTotal,
        },
        operatingExpenses: {
          totalPkr: opexTotal,
          supplierStockPackagingPkr: toWholePkr(supplierMinor),
          deliveryRiderFeePkr: toWholePkr(riderMinor),
          shopOpsPkr: toWholePkr(shopOpsMinor),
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
          totalPkr: opexTotal,
          rowIds: liveEntries.map((e) => e.entryId),
        },
      };
    }

    return {
      ...createUntrustedEnvelope(),
      ...baseSummary,
      closeStatus,
      closePackReleased: closePeriod?.closePackReleased ?? false,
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
] as const;
