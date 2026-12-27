import { z } from 'zod';

/**
 * The 8 official OpenAI Privacy Filter personal-data labels.
 */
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

/**
 * Operating point controls the precision/recall trade-off:
 * - `precise`: higher score threshold / stricter span entry (fewer false positives on shop names)
 * - `balanced`: default operating point
 * - `broad`: lower score threshold / recall-biased decoding (fewer missed PII spans on irreversible egress)
 */
export const OperatingPointSchema = z.enum(['precise', 'balanced', 'broad']);
export type OperatingPoint = z.infer<typeof OperatingPointSchema>;

export const DetectRequestSchema = z
  .object({
    text: z.string().max(100_000),
    operatingPoint: OperatingPointSchema.default('balanced'),
    minScore: z.number().min(0).max(1).optional(),
  })
  .strict();
export type DetectRequest = z.infer<typeof DetectRequestSchema>;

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

export const DetectResponseSchema = z
  .object({
    modelId: z.string().min(1),
    dtype: z.string().min(1),
    operatingPoint: OperatingPointSchema,
    spans: z.array(DetectedSpanSchema),
    durationMs: z.number().nonnegative(),
    charCount: z.number().int().nonnegative(),
  })
  .strict();
export type DetectResponse = z.infer<typeof DetectResponseSchema>;
