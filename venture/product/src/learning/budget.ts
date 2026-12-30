/**
 * Step 44: Per-Company Learning Budget & Dry-Streak Stop Rules
 * (`venture/product/src/learning/budget.ts`).
 *
 * Implements Founder Decision 3 (`2026-12-30`):
 * - Monthly learning budget cap: `$1.00 / month` (`100` USD cents, ~`PKR 280/mo`) per company
 *   covering dreaming + gating spend combined; hard-stops dreaming when reached.
 * - Dry-streak stop rule: pauses dreaming after `3` consecutive dreams with `0` passing
 *   candidates; resumes ONLY via explicit founder manual reset OR `>= 3` fresh human-verified
 *   corrections from a strictly newer period (aligned with Step 43's `RETRY_REQUIRES_FRESH_PERIOD`).
 */

import { z } from 'zod';

/** Founder-locked default monthly learning cap: $1.00 / month = 100 USD cents. */
export const DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS = 100 as const;

/** Founder-locked dry-streak limit: pause after 3 consecutive 0-pass dreams. */
export const DEFAULT_DRY_STREAK_LIMIT = 3 as const;

/** Minimum fresh human-verified corrections from a newer period required to auto-resume. */
export const MIN_FRESH_CORRECTIONS_TO_RESUME = 3 as const;

export const LearningBudgetStateSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
    monthlyCapUsdCents: z
      .number()
      .int()
      .nonnegative()
      .default(DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS),
    spentUsdCents: z.number().int().nonnegative().default(0),
    consecutiveZeroPassDreams: z.number().int().nonnegative().default(0),
    pausedReason: z.string().nullable().default(null),
    pausedAtPeriod: z
      .string()
      .regex(/^\d{4}-\d{2}$/)
      .nullable()
      .default(null),
  })
  .strict();
export type LearningBudgetState = z.infer<typeof LearningBudgetStateSchema>;

export interface DreamBudgetGateResult {
  readonly allowed: boolean;
  readonly stopCode:
    | 'NONE'
    | 'LEARNING_BUDGET_EXHAUSTED'
    | 'DRY_STREAK_STOP_TRIGGERED';
  readonly remainingUsdCents: number;
  readonly reason: string;
}

export function evaluateDreamBudgetGate(params: {
  readonly orgId: string;
  readonly periodMonth: string;
  readonly monthlyCapUsdCents: number;
  readonly spentUsdCents: number;
  readonly estimatedNextRunUsdCents: number;
  readonly consecutiveZeroPassDreams: number;
  readonly pausedReason: string | null;
}): DreamBudgetGateResult {
  const remainingUsdCents = Math.max(
    0,
    params.monthlyCapUsdCents - params.spentUsdCents,
  );

  if (
    params.pausedReason === 'DRY_STREAK_STOP_TRIGGERED' ||
    params.consecutiveZeroPassDreams >= DEFAULT_DRY_STREAK_LIMIT
  ) {
    return {
      allowed: false,
      stopCode: 'DRY_STREAK_STOP_TRIGGERED',
      remainingUsdCents,
      reason: `Dreaming paused for ${params.orgId}: ${params.consecutiveZeroPassDreams} consecutive dreams produced 0 passing candidates (limit ${DEFAULT_DRY_STREAK_LIMIT}). Resume via founder manual reset or >= ${MIN_FRESH_CORRECTIONS_TO_RESUME} fresh human corrections in a newer period.`,
    };
  }

  if (
    params.spentUsdCents >= params.monthlyCapUsdCents ||
    params.spentUsdCents + params.estimatedNextRunUsdCents >
      params.monthlyCapUsdCents
  ) {
    return {
      allowed: false,
      stopCode: 'LEARNING_BUDGET_EXHAUSTED',
      remainingUsdCents,
      reason: `Dreaming stopped for ${params.orgId} (${params.periodMonth}): spent ${params.spentUsdCents}c + next ${params.estimatedNextRunUsdCents}c exceeds monthly cap ${params.monthlyCapUsdCents}c ($${(params.monthlyCapUsdCents / 100).toFixed(2)}).`,
    };
  }

  return {
    allowed: true,
    stopCode: 'NONE',
    remainingUsdCents,
    reason: 'Within monthly learning budget and dry-streak threshold.',
  };
}

export function recordDreamOutcomeOnBudget(
  state: LearningBudgetState,
  outcome: {
    readonly spendUsdCents: number;
    readonly passedCandidateCount: number;
  },
): LearningBudgetState {
  const nextSpent = state.spentUsdCents + Math.max(0, Math.round(outcome.spendUsdCents));
  const nextStreak =
    outcome.passedCandidateCount > 0 ? 0 : state.consecutiveZeroPassDreams + 1;

  let pausedReason = state.pausedReason;
  let pausedAtPeriod = state.pausedAtPeriod;

  if (nextStreak >= DEFAULT_DRY_STREAK_LIMIT) {
    pausedReason = 'DRY_STREAK_STOP_TRIGGERED';
    pausedAtPeriod = state.periodMonth;
  } else if (outcome.passedCandidateCount > 0 && pausedReason === 'DRY_STREAK_STOP_TRIGGERED') {
    pausedReason = null;
    pausedAtPeriod = null;
  }

  return {
    orgId: state.orgId,
    periodMonth: state.periodMonth,
    monthlyCapUsdCents: state.monthlyCapUsdCents,
    spentUsdCents: nextSpent,
    consecutiveZeroPassDreams: nextStreak,
    pausedReason,
    pausedAtPeriod,
  };
}

export type ResumeBudgetTrigger =
  | { readonly kind: 'founder_manual_reset'; readonly resetBy: string }
  | {
      readonly kind: 'fresh_human_corrections';
      readonly freshCorrectionCount: number;
      readonly correctionPeriodMonth: string;
    };

export interface ResumeBudgetResult {
  readonly resumed: boolean;
  readonly reason: string;
  readonly consecutiveZeroPassDreams: number;
  readonly pausedReason: string | null;
  readonly pausedAtPeriod: string | null;
}

export function tryResumePausedLearningBudget(
  state: {
    readonly orgId: string;
    readonly pausedReason: string | null;
    readonly pausedAtPeriod: string | null;
    readonly consecutiveZeroPassDreams: number;
  },
  trigger: ResumeBudgetTrigger,
): ResumeBudgetResult {
  if (trigger.kind === 'founder_manual_reset') {
    if (!trigger.resetBy.trim()) {
      return {
        resumed: false,
        reason: 'Founder reset requires non-empty resetBy identity.',
        consecutiveZeroPassDreams: state.consecutiveZeroPassDreams,
        pausedReason: state.pausedReason,
        pausedAtPeriod: state.pausedAtPeriod,
      };
    }
    return {
      resumed: true,
      reason: `Learning budget dry-streak pause reset manually by ${trigger.resetBy}.`,
      consecutiveZeroPassDreams: 0,
      pausedReason: null,
      pausedAtPeriod: null,
    };
  }

  if (trigger.freshCorrectionCount < MIN_FRESH_CORRECTIONS_TO_RESUME) {
    return {
      resumed: false,
      reason: `Cannot resume: received ${trigger.freshCorrectionCount} fresh corrections; requires >= ${MIN_FRESH_CORRECTIONS_TO_RESUME}.`,
      consecutiveZeroPassDreams: state.consecutiveZeroPassDreams,
      pausedReason: state.pausedReason,
      pausedAtPeriod: state.pausedAtPeriod,
    };
  }

  if (state.pausedAtPeriod && trigger.correctionPeriodMonth <= state.pausedAtPeriod) {
    return {
      resumed: false,
      reason: `Cannot resume: corrections from ${trigger.correctionPeriodMonth} are not strictly newer than paused period ${state.pausedAtPeriod} (RETRY_REQUIRES_FRESH_PERIOD).`,
      consecutiveZeroPassDreams: state.consecutiveZeroPassDreams,
      pausedReason: state.pausedReason,
      pausedAtPeriod: state.pausedAtPeriod,
    };
  }

  return {
    resumed: true,
    reason: `Resumed on ${trigger.freshCorrectionCount} fresh human-verified corrections from newer period ${trigger.correctionPeriodMonth}.`,
    consecutiveZeroPassDreams: 0,
    pausedReason: null,
    pausedAtPeriod: null,
  };
}
