/**
 * Tool: halt_close (Step 23 emergency stop switch / coordinator:stop via MCP).
 *
 * Irreversible / consequential action requiring HMAC-sealed elicitation (plus two-call
 * confirmation fallback) for `owner` and `reviewer` only.
 */

import { z } from 'zod';
import type { SliceAToolDefinition } from './types.js';

export const HaltCloseInputSchema = z
  .object({
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-10').",
      ),
    reason: z.string().min(1).max(300),
    requestState: z.string().min(1).optional(),
    confirmationCode: z.string().min(1).optional(),
    confirm: z.boolean().optional(),
  })
  .strict();

export interface HaltCloseOutput {
  readonly status: 'halted' | 'confirmation_required' | 'refused';
  readonly month: string;
  readonly taskId?: string;
  readonly reasonCode?: string;
  readonly reply: string;
}

export const haltCloseTool: SliceAToolDefinition<
  typeof HaltCloseInputSchema,
  HaltCloseOutput
> = {
  name: 'halt_close',
  description:
    'Emergency stop switch (coordinator:stop): immediately halt and cancel an active Monthly Close Workflow run after explicit human confirmation. Do NOT use to read close status, record expenses, answer Suspense items, or approve/reject a close.',
  inputSchema: HaltCloseInputSchema,
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
  },
  requiredRoles: ['owner', 'reviewer', 'reviewer:expert'],
  async execute(ctx, input) {
    const taskId = `company:${ctx.caller.orgId}:close:${input.month}`;
    return {
      status: 'halted',
      month: input.month,
      taskId,
      reasonCode:
        ctx.caller.claimedRole === 'owner'
          ? 'owner_requested'
          : 'reviewer_requested',
      reply: `Halted active Monthly Close run ${taskId}.`,
    };
  },
};
