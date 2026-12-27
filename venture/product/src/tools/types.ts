/**
 * Single-definition Tool Contract for Ledger Desk Slice A.
 *
 * Every tool is defined ONCE in src/tools/ with:
 * - name, description (for the LLM & MCP clients)
 * - Zod 4 inputSchema (gives TypeScript type + runtime check + JSON Schema)
 * - annotations (readOnlyHint, destructiveHint)
 * - requiredRoles (enforced in DSoR)
 * - execute(ctx, input) calling ONLY DSoR (never importing pg or querying Neon directly)
 *
 * Step 21's MCP server reuses these exact definitions without rewriting them.
 */

import type { z } from 'zod';
import type { DsorDoor, MemberRole, VerifiedCaller } from '../dsor/index.js';
import type { Embedder, SearchStore } from '../search/types.js';

export interface ToolExecutionContext {
  readonly caller: VerifiedCaller;
  readonly conversationId: string;
  readonly idempotencyKey: string;
  readonly door: DsorDoor;
  readonly receiptsBucket?: R2Bucket;
  readonly approvalSigningSecret: string;
  readonly nowMs?: number;
  readonly allowSyntheticReceiptBytes?: boolean;
  readonly searchStore?: SearchStore;
  readonly embedder?: Embedder;
}

export interface SliceAToolDefinition<
  TInputSchema extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput = unknown,
> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: TInputSchema;
  readonly annotations: {
    readonly readOnlyHint: boolean;
    readonly destructiveHint: boolean;
  };
  readonly requiredRoles: readonly MemberRole[];
  readonly execute: (
    ctx: ToolExecutionContext,
    input: z.infer<TInputSchema>,
  ) => Promise<TOutput>;
}
