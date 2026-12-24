/**
 * Step 25: Shared Usage Telemetry Types, Zod 4 Schemas & Deterministic Cost Math.
 *
 * Locked Decisions:
 * - Option A granularity: 1 row per `model_call` + 1 row per `deterministic_step`
 *   (`model = 'deterministic-code'`, `tokensIn = 0`, `tokensOut = 0`), sharing
 *   `(orgId, jobId, correlationId)`.
 * - `acceptedOrCorrected` states: `'accepted' | 'corrected' | 'pending' | 'not_applicable'`.
 * - ZERO PII, ZERO receipt contents, ZERO customer ledger amounts.
 */

import { z } from 'zod';
import { CORRELATION_ID_REGEX } from './correlation.js';

export const UsageChannelSchema = z.enum([
  'worker',
  'workflow',
  'mcp',
  'http',
  'whatsapp',
]);
export type UsageChannel = z.infer<typeof UsageChannelSchema>;

export const UsageCallKindSchema = z.enum(['model_call', 'deterministic_step']);
export type UsageCallKind = z.infer<typeof UsageCallKindSchema>;

export const AcceptedOrCorrectedSchema = z.enum([
  'accepted',
  'corrected',
  'pending',
  'not_applicable',
]);
export type AcceptedOrCorrected = z.infer<typeof AcceptedOrCorrectedSchema>;

export const UsageRowSchema = z.object({
  usageId: z.string().min(1),
  orgId: z.string().min(1),
  jobId: z.string().min(1),
  correlationId: z.string().regex(CORRELATION_ID_REGEX),
  channel: UsageChannelSchema,
  callKind: UsageCallKindSchema,
  workKind: z.string().min(1),
  model: z.string().min(1),
  tokensIn: z.number().int().nonnegative(),
  tokensOut: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(),
  costPkr: z.number().nonnegative(),
  reviewMinutes: z.number().nonnegative().nullable(),
  acceptedOrCorrected: AcceptedOrCorrectedSchema,
  createdAt: z.string().min(1),
});
export type UsageRow = z.infer<typeof UsageRowSchema>;

export const RecordUsageInputSchema = z.object({
  usageId: z.string().min(1).optional(),
  orgId: z.string().min(1),
  jobId: z.string().min(1),
  correlationId: z.string().regex(CORRELATION_ID_REGEX),
  channel: UsageChannelSchema,
  callKind: UsageCallKindSchema,
  workKind: z.string().min(1),
  model: z.string().min(1),
  tokensIn: z.number().int().nonnegative().default(0),
  tokensOut: z.number().int().nonnegative().default(0),
  costUsd: z.number().nonnegative().optional(),
  costPkr: z.number().nonnegative().optional(),
  reviewMinutes: z.number().nonnegative().nullable().optional(),
  acceptedOrCorrected: AcceptedOrCorrectedSchema,
  createdAt: z.string().min(1).optional(),
});
export type RecordUsageInput = z.infer<typeof RecordUsageInputSchema>;

export interface ListUsageFilter {
  readonly correlationId?: string;
  readonly jobId?: string;
  readonly limit?: number;
}

export interface UsageStore {
  recordUsage(input: RecordUsageInput): Promise<UsageRow>;
  listUsage(orgId: string, filter?: ListUsageFilter): Promise<UsageRow[]>;
  updateJobOutcome(
    orgId: string,
    jobId: string,
    update: {
      readonly acceptedOrCorrected: AcceptedOrCorrected;
      readonly reviewMinutes?: number | null;
    },
  ): Promise<number>;
}

// Published Paid-Tier rates & dated FX rate (Step 16 / Step 18 baseline: 2026-12-22)
export const USD_TO_PKR = 276;

const MODEL_RATES_PER_1M_USD: Record<string, { inUsd: number; outUsd: number }> =
  {
    'gemini-3.5-flash-lite': { inUsd: 0.3, outUsd: 2.5 },
    'recorded-primary': { inUsd: 0.3, outUsd: 2.5 },
    'gemini-3-flash-preview': { inUsd: 0.5, outUsd: 3.0 },
    'claude-haiku-4-5': { inUsd: 1.0, outUsd: 5.0 },
    'claude-sonnet-4-5': { inUsd: 3.0, outUsd: 15.0 },
    'deterministic-code': { inUsd: 0, outUsd: 0 },
  };

/**
 * Computes deterministic USD and PKR cost from model token counts + optional marginal runtime USD.
 */
export function computeUsageCost(params: {
  readonly model: string;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly runtimeUsd?: number;
}): { readonly costUsd: number; readonly costPkr: number } {
  const rate = MODEL_RATES_PER_1M_USD[params.model] ?? {
    inUsd: 0.3,
    outUsd: 2.5,
  };
  const aiUsd =
    (params.tokensIn / 1_000_000) * rate.inUsd +
    (params.tokensOut / 1_000_000) * rate.outUsd;
  const totalUsd = Number((aiUsd + (params.runtimeUsd ?? 0)).toFixed(6));
  const totalPkr = Number((totalUsd * USD_TO_PKR).toFixed(4));
  return { costUsd: totalUsd, costPkr: totalPkr };
}
