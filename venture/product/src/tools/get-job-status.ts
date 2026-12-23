/**
 * Tool: get_job_status (Step 23 polling fallback for MCP Tasks).
 *
 * Returns the exact same company-scoped status, stage, and result object as `tasks/get`
 * for AI apps that do not yet support the MCP Tasks extension.
 */

import { z } from 'zod';
import type { SliceAToolDefinition } from './types.js';

export const GetJobStatusInputSchema = z
  .object({
    taskId: z.string().min(1).max(160).optional(),
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-10').",
      )
      .optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (!val.taskId && !val.month) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['taskId'],
        message: 'Provide either taskId or month to check background close job status.',
      });
    }
  });

export interface GetJobStatusOutput {
  readonly taskId: string;
  readonly status: 'working' | 'input_required' | 'completed' | 'failed' | 'cancelled';
  readonly stage: string;
  readonly month: string;
  readonly closePackReleased: boolean;
  readonly statusMessage: string;
  readonly updatedAt: string;
  readonly result?: Record<string, unknown>;
}

export const getJobStatusTool: SliceAToolDefinition<
  typeof GetJobStatusInputSchema,
  GetJobStatusOutput
> = {
  name: 'get_job_status',
  description:
    'Polling fallback for MCP Tasks: check the current background job handle status, workflow stage, and result of a started Monthly Close Workflow by taskId or month. Do NOT use to query reconciled PKR totals or close pack summaries (use query_monthly_close_summary), list open Suspense questions (use list_open_questions), or list exceptions (use list_exceptions).',
  inputSchema: GetJobStatusInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    const month =
      input.month ??
      input.taskId?.match(/:close:(\d{4}-\d{2})$/)?.[1] ??
      '2026-10';
    const taskId = input.taskId ?? `company:${ctx.caller.orgId}:close:${month}`;
    if (!taskId.startsWith(`company:${ctx.caller.orgId}:close:`)) {
      throw new Error(
        'Forbidden: taskId does not belong to the signed-in company.',
      );
    }
    const closePeriod = await ctx.door.port.getClosePeriod(
      ctx.caller.orgId,
      month,
    );
    const stage = closePeriod?.status ?? 'open';
    const status =
      stage === 'approved'
        ? 'completed'
        : stage === 'awaiting_owner' || stage === 'awaiting_acca'
          ? 'input_required'
          : stage === 'needs_revision' ||
              stage === 'blocked_missing_pages' ||
              stage === 'blocked_materiality'
            ? 'failed'
            : 'working';
    return {
      taskId,
      status,
      stage,
      month,
      closePackReleased: closePeriod?.closePackReleased ?? false,
      statusMessage: `Monthly close for ${month} is currently in stage "${stage}".`,
      updatedAt: closePeriod?.updatedAt ?? new Date().toISOString(),
    };
  },
};
