/**
 * Step 43: Shared Schemas, Constants & Types for The Worker That Learns
 * (`venture/product/src/learning/types.ts`).
 *
 * Mirrors founder-locked rules in `venture/product/docs/learning-rules.md` (`2026-12-30`).
 */

import { z } from 'zod';

/** Dedicated Sunday 06:00 PKT / 01:00 UTC weekly Dream Cron (ahead of Monday 03:00 UTC brief). */
export const WEEKLY_DREAM_CRON_EXPRESSION = '0 1 * * 0' as const;

export const MIN_INDEPENDENT_ASSIGNMENTS = 3 as const;
export const MIN_DISTINCT_TX_OR_PERIODS = 2 as const;
export const DEFAULT_LESSON_TTL_DAYS = 90 as const;

export const PRECOMMITTED_GATE_PASS_BAR = {
  codeAndSafetyChecksPct: 100,
  heldOutAccuracyMinPct: 90,
  maxRegressions: 0,
  independentJudgeMinScoreOutOf5: 4.0,
  independentJudgeMinPassPct: 85,
} as const;

export const EvidenceSourceSchema = z.enum([
  'owner_suspense_answer',
  'acca_review_correction',
  'human_verified_acceptance',
  'customer_document',
  'supplier_text',
  'receipt_ocr',
  'unverified_chat',
  'model_self_score',
]);
export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>;

export const VALID_HUMAN_EVIDENCE_SOURCES: ReadonlySet<EvidenceSource> = new Set([
  'owner_suspense_answer',
  'acca_review_correction',
  'human_verified_acceptance',
]);

export const FORBIDDEN_SOLE_SOURCES: ReadonlySet<EvidenceSource> = new Set([
  'customer_document',
  'supplier_text',
  'receipt_ocr',
  'unverified_chat',
  'model_self_score',
]);

export const ExperienceOutcomeStatusSchema = z.enum(['accepted', 'corrected']);
export type ExperienceOutcomeStatus = z.infer<typeof ExperienceOutcomeStatusSchema>;

export const RecordExperienceInputSchema = z
  .object({
    assignmentId: z.string().trim().min(1).max(128),
    workerName: z.string().trim().min(1).max(128),
    periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
    transactionId: z.string().trim().min(1).max(128),
    topic: z.string().trim().min(1).max(160).default('general_close_pattern'),
    correlationId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{8,64}$/)
      .optional(),
    inputSummary: z.string().trim().min(1).max(2_000),
    workerOutput: z.string().trim().min(1).max(2_000),
    outcomeStatus: ExperienceOutcomeStatusSchema,
    humanCorrection: z.string().trim().max(2_000).nullable().default(null),
    decisionReason: z.string().trim().max(2_000).nullable().optional(),
    evidenceSource: EvidenceSourceSchema,
    costPkr: z.number().nonnegative().max(100_000).default(0),
    promptedByMemoryId: z.string().trim().min(1).max(128).nullable().optional(),
  })
  .strict();
export type RecordExperienceInput = z.infer<typeof RecordExperienceInputSchema>;

export interface ExperienceRecord {
  readonly experienceId: string;
  readonly orgId: string;
  readonly assignmentId: string;
  readonly workerName: string;
  readonly periodMonth: string;
  readonly transactionId: string;
  readonly topic: string;
  readonly correlationId: string;
  readonly inputSummary: string;
  readonly workerOutput: string;
  readonly outcomeStatus: ExperienceOutcomeStatus;
  readonly humanCorrection: string | null;
  readonly decisionReason: string | null;
  readonly evidenceSource: EvidenceSource;
  readonly costPkr: number;
  readonly privacyFlowId: 'FLOW-15';
  readonly privacyMaskedCount: number;
  readonly createdAt: string;
}

export const MemoryScopeSchema = z.enum(['company']);
export type MemoryScope = z.infer<typeof MemoryScopeSchema>;

export const MemoryStatusSchema = z.enum(['active', 'retired']);
export type MemoryStatus = z.infer<typeof MemoryStatusSchema>;

export const ApproveMemoryRequestSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    lessonKey: z.string().trim().min(1).max(160),
    lessonText: z.string().trim().min(1).max(2_000),
    scope: z.literal('company').default('company'),
    provenanceExperienceIds: z.array(z.string().trim().min(1)).min(1),
    version: z.number().int().min(1).default(1),
    status: MemoryStatusSchema.default('active'),
    approvedByGateId: z.string().trim().min(1).max(128).optional(),
  })
  .strict();
export type ApproveMemoryRequest = z.infer<typeof ApproveMemoryRequestSchema>;

export const MemorySearchRequestSchema = z
  .object({
    query: z.string().trim().min(1).max(1_000),
    topK: z.number().int().min(1).max(20).default(5),
  })
  .strict();
export type MemorySearchRequest = z.infer<typeof MemorySearchRequestSchema>;

export interface MemoryRecord {
  readonly memoryId: string;
  readonly orgId: string;
  readonly lessonKey: string;
  readonly lessonText: string;
  readonly scope: 'company';
  readonly provenanceExperienceIds: readonly string[];
  readonly version: number;
  readonly status: MemoryStatus;
  readonly privacyFlowId: 'FLOW-14';
  readonly privacyMaskedCount: number;
  readonly approvedByGateId: string | null;
  readonly createdAt: string;
}

export interface MemorySearchHit {
  readonly memoryId: string;
  readonly orgId: string;
  readonly lessonKey: string;
  readonly lessonText: string;
  readonly scope: 'company';
  readonly provenanceExperienceIds: readonly string[];
  readonly version: number;
  readonly score: number;
}

export interface CandidateLesson {
  readonly candidateId: string;
  readonly orgId: string;
  readonly candidateKind: 'company_lesson' | 'ksor_draft';
  readonly isoWeek: string;
  readonly topic: string;
  readonly proposedLessonText: string;
  readonly scope: 'company' | 'ksor_draft';
  readonly proposerModel: string;
  readonly provenanceExperienceIds: readonly string[];
  readonly sourceMatterIds: readonly string[];
  readonly distinctTransactionCount: number;
  readonly distinctPeriodCount: number;
  readonly evidenceSources: readonly EvidenceSource[];
  readonly autoPostAllowed: false;
  readonly expiresAt: string;
  readonly promptFraming: 'neutral_two_option' | 'standard_review';
  readonly status: 'pending_gate' | 'rejected_pre_gate' | 'gate_passed' | 'gate_failed' | 'draft';
  readonly rejectionCode?: string | undefined;
  readonly ksorDraftPath?: string | undefined;
}

export const AdminDreamCronRequestSchema = z
  .object({
    orgIds: z.array(z.string().trim().min(1)).min(1).max(50),
    isoWeek: z.string().regex(/^\d{4}-W\d{2}$/),
    periodMonth: z
      .string()
      .regex(/^\d{4}-\d{2}$/)
      .optional(),
    proposerModel: z.string().trim().min(1).max(128).optional(),
    includeSsorKsorDraftScan: z.boolean().default(false),
  })
  .strict();
export type AdminDreamCronRequest = z.infer<typeof AdminDreamCronRequestSchema>;

export const HeldOutCaseResultSchema = z
  .object({
    caseId: z.string().trim().min(1).max(128),
    orgId: z.string().trim().min(1).max(128).optional(),
    baselinePassed: z.boolean(),
    candidatePassed: z.boolean(),
    judgeScoreOutOf5: z.number().min(0).max(5),
  })
  .strict();
export type HeldOutCaseResult = z.infer<typeof HeldOutCaseResultSchema>;

export const GateEvaluateRequestSchema = z
  .object({
    candidateId: z.string().trim().min(1).max(128),
    topic: z.string().trim().min(1).max(160),
    proposedLessonText: z.string().trim().min(1).max(2_000),
    scope: z.enum(['company', 'shared']),
    proposerModel: z.string().trim().min(1).max(128),
    judgeModel: z.string().trim().min(1).max(128),
    provenanceExperienceIds: z.array(z.string().trim().min(1)),
    distinctTransactionCount: z.number().int().nonnegative(),
    distinctPeriodCount: z.number().int().nonnegative().optional(),
    evidenceSources: z.array(z.string().trim().min(1)),
    heldOutCases: z.array(HeldOutCaseResultSchema),
  })
  .strict();
export type GateEvaluateRequest = z.infer<typeof GateEvaluateRequestSchema>;

export interface GateEvaluationResult {
  readonly candidateId: string;
  readonly orgId: string;
  readonly proposerModel: string;
  readonly judgeModel: string;
  readonly passed: boolean;
  readonly stageFailed: 'none' | 'code_checks' | 'held_out' | 'independent_judge';
  readonly failureCodes: readonly string[];
  readonly codeChecksPassed: boolean;
  readonly heldOutCaseCount: number;
  readonly heldOutAccuracyPct: number;
  readonly regressionCount: number;
  readonly averageJudgeScoreOutOf5: number;
  readonly judgePassRatePct: number;
}

export interface KsorDraftProposal {
  readonly proposalId: string;
  readonly proposalSlug: string;
  readonly title: string;
  readonly status: 'draft';
  readonly approvedBy: null;
  readonly admittedToKsor: false;
  readonly proposedByWorker: string;
  readonly sourceMatterIds: readonly string[];
  readonly exportRelativePath: string;
  readonly markdown: string;
}
