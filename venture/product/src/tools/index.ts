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
import type { SliceAToolDefinition, ToolExecutionContext } from './types.js';
import type { z } from 'zod';

export * from './types.js';
export { executeQueryMonthlyCloseSummary } from './query-monthly-close.js';
export { askBooksTool } from './ask-books.js';
export { recordExpenseTool } from './record-expense.js';
export { startCloseTool } from './start-close.js';
export { recordOwnerAnswerTool } from './record-owner-answer.js';
export { approveOrRejectCloseTool } from './approve-or-reject-close.js';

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

export const queryMonthlyCloseSummaryTool: SliceAToolDefinition<
  typeof QueryMonthlyCloseInputSchema
> = {
  name: 'query_monthly_close_summary',
  description:
    'Read-only deterministic summary of reconciled Monthly Close Pack PKR totals, excluded duplicates, operating vs. non-operating outflows, and Suspense status.',
  inputSchema: QueryMonthlyCloseInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:summary`,
      payload: { month: input.month, category: input.category },
    });
    return executeQueryMonthlyCloseSummary(input);
  },
};

export const SLICE_A_TOOL_DEFINITIONS = [
  queryMonthlyCloseSummaryTool,
  askBooksTool,
  recordExpenseTool,
  startCloseTool,
  recordOwnerAnswerTool,
  approveOrRejectCloseTool,
] as const;
