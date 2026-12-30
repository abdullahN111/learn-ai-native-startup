import { z } from 'zod';

export const PrivacyLabelSchema = z.enum([
  'private_person',
  'private_address',
  'private_email',
  'private_phone',
  'private_url',
  'private_date',
  'account_number',
  'secret',
]);
export type PrivacyLabel = z.infer<typeof PrivacyLabelSchema>;

export const OperatingPointSchema = z.enum(['precise', 'balanced', 'broad']);
export type OperatingPoint = z.infer<typeof OperatingPointSchema>;

export const FlowIdSchema = z.enum([
  'FLOW-01',
  'FLOW-02',
  'FLOW-03',
  'FLOW-04',
  'FLOW-05',
  'FLOW-06',
  'FLOW-07',
  'FLOW-08',
  'FLOW-09',
  'FLOW-10',
  'FLOW-11',
  'FLOW-12',
  'FLOW-13',
  'FLOW-14',
  'FLOW-15',
]);
export type FlowId = z.infer<typeof FlowIdSchema>;

export const FlowActionSchema = z.enum([
  'pass',
  'mask',
  'mask_and_restore',
  'route',
  'refuse',
]);
export type FlowAction = z.infer<typeof FlowActionSchema>;

export const FailClosedActionSchema = z.enum([
  'hold_in_suspense',
  'route_to_paid_masked_or_hold',
  'hold_close_draft',
  'return_unavailable',
  'drop_body_metadata_only',
  'refuse_unmasked_prompt',
  'reject_payload',
  'enforce_intake_guards',
  'redact_and_drop_sensitive',
  'block_commit_ci',
  'refuse_indexing',
  'refuse_memory_write',
  'refuse_experience_write',
]);
export type FailClosedAction = z.infer<typeof FailClosedActionSchema>;

export const DetectedSpanSchema = z
  .object({
    label: PrivacyLabelSchema,
    text: z.string().min(1),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    score: z.number().min(0).max(1),
    source: z.enum(['model', 'regex', 'hybrid']).default('model'),
  })
  .strict();
export type DetectedSpan = z.infer<typeof DetectedSpanSchema>;

export const FilterDetectResponseSchema = z
  .object({
    modelId: z.string().min(1),
    dtype: z.string().min(1),
    operatingPoint: OperatingPointSchema,
    spans: z.array(DetectedSpanSchema),
    durationMs: z.number().nonnegative(),
    charCount: z.number().int().nonnegative(),
  })
  .strict();
export type FilterDetectResponse = z.infer<typeof FilterDetectResponseSchema>;

export interface FlowPolicy {
  readonly flowId: FlowId;
  readonly name: string;
  readonly action: FlowAction;
  readonly operatingPoint: OperatingPoint;
  readonly useFixedFormatRules: boolean;
  readonly failClosedAction: FailClosedAction;
  readonly reason: string;
}

export interface PrivacyPlaceholderRecord {
  readonly mappingId: string;
  readonly orgId: string;
  readonly conversationId: string;
  readonly flowId: FlowId;
  readonly placeholder: string;
  readonly label: PrivacyLabel;
  readonly originalValue: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface PrivacyFilterClient {
  detect(params: {
    readonly text: string;
    readonly operatingPoint: OperatingPoint;
    readonly minScore?: number | undefined;
  }): Promise<FilterDetectResponse>;
}

export interface PrivacyPlaceholderStore {
  saveMappings(
    orgId: string,
    records: readonly PrivacyPlaceholderRecord[],
  ): Promise<void>;
  listMappings(
    orgId: string,
    conversationId: string,
    nowIso?: string,
  ): Promise<readonly PrivacyPlaceholderRecord[]>;
  deleteByConversation(orgId: string, conversationId: string): Promise<number>;
  deleteByOrg(orgId: string): Promise<number>;
  purgeExpired(nowIso?: string): Promise<number>;
}
