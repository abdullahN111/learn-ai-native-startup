/**
 * Step 26: Zero-PII Structured Feedback Intake Types, Validation & Port.
 *
 * Privacy rail (docs/privacy-and-evidence.md & step-26-first-users/README.md):
 * - Stores ONLY `(feedbackId, orgId, kind, correlationId, description, createdAt)`.
 * - Zero personal details, contact names, emails, phone numbers, or CNICs allowed.
 * - `.strict()` schema rejects any unexpected contact fields fail-closed.
 */

import { z } from 'zod';

export const FeedbackKindSchema = z.enum([
  'bug',
  'request',
  'praise',
  'confusion',
]);
export type FeedbackKind = z.infer<typeof FeedbackKindSchema>;

export const FeedbackCorrelationIdSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{8,64}$/, 'correlationId must match [a-zA-Z0-9_-]{8,64}.');

export const PublicCreateFeedbackRequestSchema = z
  .object({
    kind: FeedbackKindSchema,
    correlationId: FeedbackCorrelationIdSchema.optional(),
    description: z.string().trim().min(3).max(1000),
  })
  .strict();
export type PublicCreateFeedbackRequest = z.infer<
  typeof PublicCreateFeedbackRequestSchema
>;

export const RecordFeedbackInputSchema = z.object({
  feedbackId: z.string().min(1).optional(),
  orgId: z.string().min(1),
  kind: FeedbackKindSchema,
  correlationId: FeedbackCorrelationIdSchema.nullable().optional(),
  description: z.string().trim().min(3).max(1000),
  createdAt: z.string().min(1).optional(),
});
export type RecordFeedbackInput = z.infer<typeof RecordFeedbackInputSchema>;

export const FeedbackItemSchema = z.object({
  feedbackId: z.string().min(1),
  orgId: z.string().min(1),
  kind: FeedbackKindSchema,
  correlationId: z.string().nullable(),
  description: z.string().min(3),
  createdAt: z.string().min(1),
});
export type FeedbackItem = z.infer<typeof FeedbackItemSchema>;

export interface ListFeedbackFilter {
  readonly kind?: FeedbackKind;
  readonly correlationId?: string;
  readonly limit?: number;
}

export interface FeedbackStore {
  recordFeedback(input: RecordFeedbackInput): Promise<FeedbackItem>;
  listFeedback(orgId: string, filter?: ListFeedbackFilter): Promise<FeedbackItem[]>;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE =
  /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7}|\+\d{1,3}[\s.-]?\d{3}[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const PERSONAL_CONTACT_DISCLOSURE_RE =
  /\b(?:my name is|call me at|whatsapp me at|email me at|reach me at|contact\s+name\s*:)\b/i;

/**
 * Fail-closed PII guard for structured feedback intake descriptions.
 */
export function detectContactPii(description: string): {
  readonly hasPii: boolean;
  readonly reason?: string;
} {
  if (EMAIL_RE.test(description)) {
    return {
      hasPii: true,
      reason:
        'Feedback description must not include email addresses (zero-PII intake rail).',
    };
  }
  if (PHONE_RE.test(description)) {
    return {
      hasPii: true,
      reason:
        'Feedback description must not include phone or WhatsApp numbers (zero-PII intake rail).',
    };
  }
  if (CNIC_RE.test(description)) {
    return {
      hasPii: true,
      reason:
        'Feedback description must not include CNIC / national ID numbers (zero-PII intake rail).',
    };
  }
  if (PERSONAL_CONTACT_DISCLOSURE_RE.test(description)) {
    return {
      hasPii: true,
      reason:
        'Feedback description must not include personal names or contact instructions (zero-PII intake rail).',
    };
  }
  return { hasPii: false };
}
