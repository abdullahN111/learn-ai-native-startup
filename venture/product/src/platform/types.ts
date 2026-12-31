/**
 * Step 29: Worker Platform Types & Zod 4 Schemas (`src/platform/types.ts`).
 * Mirrors founder-locked policy in `venture/product/docs/platform-policy.md`.
 */

import { z } from 'zod';
import { CORRELATION_ID_REGEX } from '../usage/correlation.js';

export const DataClassSchema = z.enum([
  'public',
  'customer-financial',
  'personal',
]);
export type DataClass = z.infer<typeof DataClassSchema>;

export const ModelActivitySchema = z.enum([
  'categorize_lines',
  'close_draft',
  'owner_qa',
  'internal_support_triage',
  'internal_renewal_tracking',
]);
export type ModelActivity = z.infer<typeof ModelActivitySchema>;

export const WorkerStatusSchema = z.enum(['active', 'suspended', 'retired']);
export type WorkerStatus = z.infer<typeof WorkerStatusSchema>;

export const WorkerLifecycleActionSchema = z.enum([
  'suspend',
  'resume',
  'retire',
]);
export type WorkerLifecycleAction = z.infer<typeof WorkerLifecycleActionSchema>;

export const WorkerDefinitionSchema = z.object({
  definitionId: z.string().min(1),
  workerKey: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,48}$/, 'Invalid workerKey format'),
  version: z.number().int().min(1),
  status: WorkerStatusSchema,
  instructionsRef: z.string().min(1),
  allowedTools: z.array(z.string().min(1)),
  allowedWorkflows: z.array(z.string().min(1)),
  allowedDataClasses: z.array(DataClassSchema).min(1),
  defaultActivity: ModelActivitySchema,
  tokenBudget: z.number().int().min(500).max(128_000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type WorkerDefinition = z.infer<typeof WorkerDefinitionSchema>;

export const CreateWorkerDefinitionInputSchema = z
  .object({
    workerKey: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]{1,48}$/, 'Invalid workerKey format'),
    instructionsRef: z.string().min(1).max(200),
    allowedTools: z.array(z.string().min(1)).max(32),
    allowedWorkflows: z.array(z.string().min(1)).max(16).default([]),
    allowedDataClasses: z.array(DataClassSchema).min(1),
    defaultActivity: ModelActivitySchema,
    tokenBudget: z.number().int().min(500).max(128_000).default(6000),
  })
  .strict();
export type CreateWorkerDefinitionInput = z.infer<
  typeof CreateWorkerDefinitionInputSchema
>;

export const WorkerLifecycleRequestSchema = z
  .object({
    action: WorkerLifecycleActionSchema,
  })
  .strict();

export const PlatformAssignmentRequestSchema = z
  .object({
    workerKey: z.string().min(1).optional(),
    activity: ModelActivitySchema,
    dataClass: DataClassSchema,
    placeholderRedacted: z.boolean().default(false),
    requestedTool: z.string().min(1).optional(),
    requestedWorkflow: z.string().min(1).optional(),
    connectorId: z.string().min(1).max(128).optional(),
    inputText: z.string().min(1).max(20_000),
    memoryNotes: z.array(z.string().max(4000)).max(100).optional(),
    caseNotes: z.array(z.string().max(4000)).max(100).optional(),
    /** Test-only routing fault-injection; accepted ONLY when ENABLE_LEGACY_TEST_ROUTES is true. */
    simulateUnavailableModels: z.array(z.string().min(1)).max(16).optional(),
    preferWorkersAiForRedactedCategorize: z.boolean().optional(),
  })
  .strict();
export type PlatformAssignmentRequest = z.infer<
  typeof PlatformAssignmentRequestSchema
>;

export interface ContextPlan {
  readonly orgId: string;
  readonly tokenBudget: number;
  readonly plannedTokens: number;
  readonly trimmedMemoryCount: number;
  readonly trimmedCaseCount: number;
  readonly ksorRulesRetained: boolean;
  readonly ksorRuleRefs: readonly string[];
  readonly memoryPreview: readonly string[];
  readonly casePreview: readonly string[];
}

export interface FallbackAttempt {
  readonly modelId: string;
  readonly reason: string;
}

export interface RoutingDecision {
  readonly selectedModel: string;
  readonly provider: string;
  readonly gatewayUrl: string;
  readonly fallbacksAttempted: readonly FallbackAttempt[];
  readonly costUsd: number;
  readonly costPkr: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface PlatformAssignmentRecord {
  readonly assignmentId: string;
  readonly orgId: string;
  readonly correlationId: string;
  readonly workerKey: string;
  readonly workerVersion: number;
  readonly activity: ModelActivity;
  readonly dataClass: DataClass;
  readonly status: 'completed' | 'refused' | 'failed';
  readonly routing: RoutingDecision;
  readonly contextPlan: ContextPlan;
  readonly usageCharged: {
    readonly usageId: string;
    readonly orgId: string;
    readonly workerKey: string;
    readonly workerVersion: number;
    readonly correlationId: string;
    readonly costUsd: number;
    readonly costPkr: number;
  };
  readonly memoryPreview: readonly string[];
  readonly createdAt: string;
}

export interface RoutingEventRecord {
  readonly eventId: string;
  readonly orgId: string;
  readonly correlationId: string;
  readonly workerKey: string;
  readonly modelId: string;
  readonly provider: string;
  readonly activity: ModelActivity;
  readonly dataClass: DataClass;
  readonly fallbackFrom: string | null;
  readonly fallbackReason: string | null;
  readonly outcome: 'routed' | 'fallback_succeeded' | 'fallback_refused';
  readonly costUsd: number;
  readonly costPkr: number;
  readonly createdAt: string;
}

export interface WeeklyRoutingReport {
  readonly orgId: string;
  readonly windowDays: number;
  readonly totals: {
    readonly calls: number;
    readonly costUsd: number;
    readonly costPkr: number;
    readonly fallbackCount: number;
    readonly refusedFallbackCount: number;
  };
  readonly byWorker: ReadonlyArray<{
    readonly workerKey: string;
    readonly calls: number;
    readonly costUsd: number;
    readonly costPkr: number;
  }>;
  readonly byModel: ReadonlyArray<{
    readonly modelId: string;
    readonly provider: string;
    readonly calls: number;
    readonly costUsd: number;
    readonly costPkr: number;
  }>;
  readonly byActivity: ReadonlyArray<{
    readonly activity: ModelActivity;
    readonly calls: number;
    readonly costUsd: number;
    readonly costPkr: number;
  }>;
  readonly byDataClass: ReadonlyArray<{
    readonly dataClass: DataClass;
    readonly calls: number;
    readonly costUsd: number;
    readonly costPkr: number;
  }>;
  readonly fallbacks: ReadonlyArray<{
    readonly correlationId: string;
    readonly workerKey: string;
    readonly activity: ModelActivity;
    readonly dataClass: DataClass;
    readonly fromModel: string;
    readonly toModel: string | null;
    readonly reason: string;
    readonly outcome: 'fallback_succeeded' | 'fallback_refused';
  }>;
}

export const CorrelationIdSchema = z.string().regex(CORRELATION_ID_REGEX);
