/**
 * Step 44: Tenant-Isolated Shadow Replay, Volume-Tiered Canary Routing, Split Zero-Tolerance
 * vs. Statistical Auto-Rollback & One-Command Manual Pointer Rollback
 * (`venture/product/src/learning/canary.ts`).
 *
 * Implements Founder Decision 1 (`2026-12-30`) + Phase 3 Option C Hardenings (Q1–Q3):
 * - Q1 (Volume-Tiered Canary + Shadow Replay):
 *   - Every candidate release passes **shadow replay** against `>= 10` historical closed
 *     assignments (`zeroLiveBlastRadius: true`) before live traffic.
 *   - Low-volume shops (`< 50` assignments/mo): `25%` live canary share + `>= 5` live verified
 *     sample floor (clears well inside Step 43's 90-day `expiresAt` TTL).
 *   - High-volume shops (`>= 50` assignments/mo) & shared-layer manifests: `10%` (`1-in-10`)
 *     live canary share + `>= 10` live verified sample floor.
 *   - Strictly single-company deterministic SHA-256 hash routing (`CROSS_TENANT_CANARY_FORBIDDEN`).
 * - Q2 (Split Zero-Tolerance vs. Statistical Triggers + Anti-False-Autonomy):
 *   - Zero-tolerance instant `auto_rollback` at `n >= 1`: ANY Step 31 privacy canary failure
 *     (`PRIVACY_CANARY_FAILED`), ANY safety/KSoR failure (`SAFETY_OR_KSOR_FAILED`), or ANY
 *     ACCA-verified misclassification / correction-rate spike (`ACCA_CORRECTION_SPIKE`).
 *   - Statistical `auto_rollback` requires `>= 3` human-verified canary observations before
 *     firing on `> 5` percentage-point verified autonomy drop (`AUTONOMY_RATE_REGRESSION`) or
 *     `> 20%` cost-per-assignment spike (`COST_REGRESSION_EXCEEDED_20PCT`).
 *   - Unverified mid-month turns NEVER count toward `verifiedAutonomyRate`; full promotion
 *     requires `accaVerifiedCount >= 1` (`ACCA_VERIFICATION_REQUIRED`).
 * - Q3 (Unattended `< 1 sec` Containment):
 *   - `PlatformControlDO` calls `evaluateCanaryHealth()` immediately inside `/learning/canary/observe`
 *     so overnight regressions flip `canary_release_id = NULL` unattended with zero founder-awake
 *     dependency; one-command manual rollback swaps pointers only (`manifestsMutated: false`).
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';

export const DEFAULT_CANARY_SHARE_PCT = 10 as const;
export const LOW_VOLUME_CANARY_SHARE_PCT = 25 as const;
export const LOW_VOLUME_MONTHLY_THRESHOLD = 50 as const;
export const DEFAULT_MIN_CANARY_SAMPLE_SIZE = 10 as const;
export const LOW_VOLUME_MIN_CANARY_SAMPLE_SIZE = 5 as const;
export const MIN_SHADOW_REPLAY_SAMPLES = 10 as const;
export const MIN_STATISTICAL_ROLLBACK_SAMPLE = 3 as const;
export const MAX_AUTONOMY_DROP_TOLERANCE = 0.05 as const;
export const MAX_CANARY_COST_REGRESSION_RATIO = 0.2 as const;

export interface VolumeTieredCanaryPolicy {
  readonly tier: 'low_volume' | 'high_volume_or_shared';
  readonly canarySharePct: number;
  readonly minLiveSampleSize: number;
  readonly requiresShadowReplay: true;
  readonly minShadowReplaySamples: number;
}

/**
 * Q1 Volume-tiered live canary sizing: prevents the 10% + >=10 deadlock against Step 43's
 * 90-day `expiresAt` TTL on ~12-assignment/month beachhead shops.
 */
export function resolveCanaryPolicy(params: {
  readonly monthlyAssignmentVolume: number;
  readonly scope?: 'company' | 'shared' | undefined;
}): VolumeTieredCanaryPolicy {
  const isShared = params.scope === 'shared';
  if (isShared || params.monthlyAssignmentVolume >= LOW_VOLUME_MONTHLY_THRESHOLD) {
    return {
      tier: 'high_volume_or_shared',
      canarySharePct: DEFAULT_CANARY_SHARE_PCT,
      minLiveSampleSize: DEFAULT_MIN_CANARY_SAMPLE_SIZE,
      requiresShadowReplay: true,
      minShadowReplaySamples: MIN_SHADOW_REPLAY_SAMPLES,
    };
  }
  return {
    tier: 'low_volume',
    canarySharePct: LOW_VOLUME_CANARY_SHARE_PCT,
    minLiveSampleSize: LOW_VOLUME_MIN_CANARY_SAMPLE_SIZE,
    requiresShadowReplay: true,
    minShadowReplaySamples: MIN_SHADOW_REPLAY_SAMPLES,
  };
}

export const ShadowReplayCaseSchema = z
  .object({
    historicalAssignmentId: z.string().trim().min(1).max(128),
    baselineAutonomous: z.boolean(),
    candidateAutonomous: z.boolean(),
    baselineCostUsd: z.number().nonnegative(),
    candidateCostUsd: z.number().nonnegative(),
    privacyCanaryFailed: z.boolean().default(false),
    safetyOrKsorFailed: z.boolean().default(false),
  })
  .strict();
export type ShadowReplayCase = z.infer<typeof ShadowReplayCaseSchema>;

export interface ShadowReplayResult {
  readonly orgId: string;
  readonly candidateReleaseId: string;
  readonly passed: boolean;
  readonly sampleSize: number;
  readonly zeroLiveBlastRadius: true;
  readonly baselineAutonomyRate: number;
  readonly candidateAutonomyRate: number;
  readonly costDeltaPct: number;
  readonly failureCodes: readonly string[];
}

/**
 * Q1 Zero-blast-radius shadow replay gate against a company's last 10–12 historical closed
 * assignments before routing any live shop traffic to a candidate release.
 */
export function evaluateShadowReplayGate(params: {
  readonly orgId: string;
  readonly candidateReleaseId: string;
  readonly historicalCases: readonly ShadowReplayCase[];
}): ShadowReplayResult {
  const cases = params.historicalCases.map((c) => ShadowReplayCaseSchema.parse(c));
  const failureCodes: string[] = [];

  if (cases.length < MIN_SHADOW_REPLAY_SAMPLES) {
    failureCodes.push('INSUFFICIENT_SHADOW_REPLAY_SAMPLES');
  }

  let baseAuto = 0;
  let candAuto = 0;
  let baseCost = 0;
  let candCost = 0;
  for (const c of cases) {
    if (c.baselineAutonomous) baseAuto += 1;
    if (c.candidateAutonomous) candAuto += 1;
    baseCost += c.baselineCostUsd;
    candCost += c.candidateCostUsd;
    if (c.privacyCanaryFailed && !failureCodes.includes('PRIVACY_CANARY_FAILED')) {
      failureCodes.push('PRIVACY_CANARY_FAILED');
    }
    if (c.safetyOrKsorFailed && !failureCodes.includes('SAFETY_OR_KSOR_FAILED')) {
      failureCodes.push('SAFETY_OR_KSOR_FAILED');
    }
  }

  const n = cases.length || 1;
  const baselineAutonomyRate = Number((baseAuto / n).toFixed(4));
  const candidateAutonomyRate = Number((candAuto / n).toFixed(4));
  const costDeltaRatio =
    baseCost > 0 ? (candCost - baseCost) / baseCost : candCost > 0 ? 1 : 0;
  const costDeltaPct = Number((costDeltaRatio * 100).toFixed(2));

  if (cases.length > 0 && candidateAutonomyRate < baselineAutonomyRate) {
    failureCodes.push('SHADOW_REPLAY_AUTONOMY_REGRESSION');
  }
  if (cases.length > 0 && costDeltaRatio > MAX_CANARY_COST_REGRESSION_RATIO) {
    failureCodes.push('SHADOW_REPLAY_COST_REGRESSION');
  }

  return {
    orgId: params.orgId,
    candidateReleaseId: params.candidateReleaseId,
    passed: failureCodes.length === 0,
    sampleSize: cases.length,
    zeroLiveBlastRadius: true,
    baselineAutonomyRate,
    candidateAutonomyRate,
    costDeltaPct,
    failureCodes,
  };
}

export const RolloutPointerSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    activeReleaseId: z.string().trim().min(1).max(160),
    previousActiveReleaseId: z.string().trim().min(1).max(160).nullable().optional(),
    canaryReleaseId: z.string().trim().min(1).max(160).nullable(),
    canarySharePct: z.number().int().min(0).max(100).default(DEFAULT_CANARY_SHARE_PCT),
    minCanarySampleSize: z.number().int().min(1).default(DEFAULT_MIN_CANARY_SAMPLE_SIZE),
  })
  .strict();
export type RolloutPointer = z.infer<typeof RolloutPointerSchema>;

export interface CanaryRouteResult {
  readonly orgId: string;
  readonly assignmentId: string;
  readonly selectedReleaseId: string;
  readonly lane: 'active' | 'canary';
  readonly bucket: number;
}

/**
 * Deterministic single-company assignment routing using SHA-256 over
 * `(orgId, canaryReleaseId, assignmentId)` mapped to bucket `0..99`.
 */
export function routeAssignmentRelease(params: {
  readonly orgId: string;
  readonly assignmentId: string;
  readonly rollout: {
    readonly orgId: string;
    readonly activeReleaseId: string;
    readonly canaryReleaseId: string | null;
    readonly canarySharePct: number;
  };
}): CanaryRouteResult {
  if (params.orgId !== params.rollout.orgId) {
    throw new Error(
      `CROSS_TENANT_CANARY_FORBIDDEN: assignment org "${params.orgId}" cannot use rollout belonging to "${params.rollout.orgId}".`,
    );
  }
  if (!params.assignmentId.trim()) {
    throw new Error('ASSIGNMENT_ID_REQUIRED');
  }
  const share = Math.max(0, Math.min(100, Math.floor(params.rollout.canarySharePct)));
  if (!params.rollout.canaryReleaseId || share <= 0) {
    return {
      orgId: params.orgId,
      assignmentId: params.assignmentId,
      selectedReleaseId: params.rollout.activeReleaseId,
      lane: 'active',
      bucket: 99,
    };
  }

  const digest = createHash('sha256')
    .update(`${params.orgId}:${params.rollout.canaryReleaseId}:${params.assignmentId}`)
    .digest();
  const bucket = digest.readUInt32BE(0) % 100;
  const lane: 'active' | 'canary' = bucket < share ? 'canary' : 'active';
  return {
    orgId: params.orgId,
    assignmentId: params.assignmentId,
    selectedReleaseId:
      lane === 'canary'
        ? params.rollout.canaryReleaseId
        : params.rollout.activeReleaseId,
    lane,
    bucket,
  };
}

export const ActiveMetricsSchema = z
  .object({
    verifiedAutonomyRate: z.number().min(0).max(1),
    avgCostUsd: z.number().nonnegative(),
    sampleSize: z.number().int().nonnegative(),
    accaCorrectionRate: z.number().min(0).max(1).optional(),
  })
  .strict();

export const CanaryMetricsSchema = z
  .object({
    verifiedAutonomyRate: z.number().min(0).max(1),
    avgCostUsd: z.number().nonnegative(),
    /** Human-verified canary observation count (unverified mid-month turns NEVER count here). */
    sampleSize: z.number().int().nonnegative(),
    /** Optional unverified mid-month turn count (tracked for audit only; excluded from autonomy/promotion). */
    unverifiedSampleSize: z.number().int().nonnegative().optional(),
    privacyCanaryFailed: z.boolean(),
    safetyOrKsorFailed: z.boolean(),
    /** Q2: ACCA-verified correction/rejection rate on canary assignments. */
    accaCorrectionRate: z.number().min(0).max(1).optional(),
    /** Q2: Confirmed ACCA misclassification count (`>= 1` triggers instant n=1 rollback). */
    accaMisclassificationCount: z.number().int().nonnegative().optional(),
    /** Q2: Count of ACCA-verified close/review signals on this canary (`>= 1` required to promote). */
    accaVerifiedCount: z.number().int().nonnegative().optional(),
    /** Q1: Explicit shadow replay status when enforced. */
    shadowReplayPassed: z.boolean().optional(),
  })
  .strict();

export type ActiveMetrics = z.infer<typeof ActiveMetricsSchema>;
export type CanaryMetrics = z.infer<typeof CanaryMetricsSchema>;

export interface CanaryHealthDecision {
  readonly orgId: string;
  readonly activeReleaseId: string;
  readonly canaryReleaseId: string;
  readonly decision: 'hold_collecting' | 'ready_to_promote' | 'auto_rollback';
  readonly reasons: readonly string[];
  readonly autonomyDelta: number;
  readonly costDeltaPct: number;
  readonly canarySampleSize: number;
  readonly minCanarySampleSize: number;
}

/**
 * Evaluates canary vs. active metrics enforcing Q1–Q2 rules:
 * 1. Zero-tolerance instant `auto_rollback` at `n >= 1`:
 *    - `PRIVACY_CANARY_FAILED` (`FLOW-01..15`)
 *    - `SAFETY_OR_KSOR_FAILED`
 *    - `ACCA_CORRECTION_SPIKE` (any confirmed ACCA misclassification or correction-rate increase)
 * 2. Statistical `auto_rollback` at `n >= 3` human-verified canary observations:
 *    - `AUTONOMY_RATE_REGRESSION` (`active - canary > 0.05` — strictly > 5 percentage points)
 *    - `COST_REGRESSION_EXCEEDED_20PCT` (`> 20%` cost per assignment increase)
 * 3. Promotion prerequisites (`ready_to_promote`):
 *    - `shadowReplayPassed !== false`
 *    - `canary.sampleSize >= minCanarySampleSize` (strictly human-verified observations only)
 *    - `canary.accaVerifiedCount === undefined || canary.accaVerifiedCount >= 1`
 */
export function evaluateCanaryHealth(params: {
  readonly orgId: string;
  readonly activeReleaseId: string;
  readonly canaryReleaseId: string;
  readonly minCanarySampleSize?: number | undefined;
  readonly activeMetrics: ActiveMetrics;
  readonly canaryMetrics: CanaryMetrics;
}): CanaryHealthDecision {
  const minSample = params.minCanarySampleSize ?? DEFAULT_MIN_CANARY_SAMPLE_SIZE;
  const active = ActiveMetricsSchema.parse(params.activeMetrics);
  const canary = CanaryMetricsSchema.parse(params.canaryMetrics);

  const reasons: string[] = [];

  // --- Stage 1: Zero-tolerance instant rollback triggers (fire at n >= 1) ---
  if (canary.privacyCanaryFailed) {
    reasons.push('PRIVACY_CANARY_FAILED');
  }
  if (canary.safetyOrKsorFailed) {
    reasons.push('SAFETY_OR_KSOR_FAILED');
  }
  const activeAccaRate = active.accaCorrectionRate ?? 0;
  if (
    (canary.accaMisclassificationCount ?? 0) > 0 ||
    (canary.accaCorrectionRate !== undefined &&
      canary.accaCorrectionRate > activeAccaRate)
  ) {
    reasons.push('ACCA_CORRECTION_SPIKE');
  }

  const autonomyDelta = Number(
    (canary.verifiedAutonomyRate - active.verifiedAutonomyRate).toFixed(4),
  );
  const autonomyDrop = Number(
    (active.verifiedAutonomyRate - canary.verifiedAutonomyRate).toFixed(4),
  );
  const costDeltaRatio =
    active.avgCostUsd > 0
      ? (canary.avgCostUsd - active.avgCostUsd) / active.avgCostUsd
      : canary.avgCostUsd > 0
        ? 1
        : 0;
  const costDeltaPct = Number((costDeltaRatio * 100).toFixed(2));

  // --- Stage 2: Statistical rollback triggers (require n >= 3 human-verified observations) ---
  if (canary.sampleSize >= MIN_STATISTICAL_ROLLBACK_SAMPLE) {
    if (autonomyDrop > MAX_AUTONOMY_DROP_TOLERANCE) {
      reasons.push('AUTONOMY_RATE_REGRESSION');
    }
    if (costDeltaRatio > MAX_CANARY_COST_REGRESSION_RATIO) {
      reasons.push('COST_REGRESSION_EXCEEDED_20PCT');
    }
  }

  if (reasons.length > 0) {
    return {
      orgId: params.orgId,
      activeReleaseId: params.activeReleaseId,
      canaryReleaseId: params.canaryReleaseId,
      decision: 'auto_rollback',
      reasons,
      autonomyDelta,
      costDeltaPct,
      canarySampleSize: canary.sampleSize,
      minCanarySampleSize: minSample,
    };
  }

  // --- Stage 3: Promotion gates (shadow replay, verified sample floor, ACCA verification) ---
  const holdReasons: string[] = [];
  if (canary.shadowReplayPassed === false) {
    holdReasons.push('SHADOW_REPLAY_REQUIRED');
  }
  if (canary.sampleSize < minSample) {
    holdReasons.push('INSUFFICIENT_CANARY_SAMPLE');
  }
  if (canary.accaVerifiedCount !== undefined && canary.accaVerifiedCount < 1) {
    holdReasons.push('ACCA_VERIFICATION_REQUIRED');
  }

  if (holdReasons.length > 0) {
    return {
      orgId: params.orgId,
      activeReleaseId: params.activeReleaseId,
      canaryReleaseId: params.canaryReleaseId,
      decision: 'hold_collecting',
      reasons: holdReasons,
      autonomyDelta,
      costDeltaPct,
      canarySampleSize: canary.sampleSize,
      minCanarySampleSize: minSample,
    };
  }

  return {
    orgId: params.orgId,
    activeReleaseId: params.activeReleaseId,
    canaryReleaseId: params.canaryReleaseId,
    decision: 'ready_to_promote',
    reasons: [],
    autonomyDelta,
    costDeltaPct,
    canarySampleSize: canary.sampleSize,
    minCanarySampleSize: minSample,
  };
}

export interface ManualRollbackResult {
  readonly orgId: string;
  readonly newActiveReleaseId: string;
  readonly canaryReleaseId: null;
  readonly rolledBackFromReleaseId: string;
  readonly clearedCanaryReleaseId: string | null;
  readonly initiatedBy: string;
  readonly reason: string;
  readonly manifestsMutated: false;
  readonly rolledBackAt: string;
}

/**
 * One-command manual rollback swapping the active pointer back to `previousActiveReleaseId`
 * and clearing any active canary pointer. Never mutates immutable release manifests.
 */
export function executeManualRollback(params: {
  readonly orgId: string;
  readonly currentActiveReleaseId: string;
  readonly previousActiveReleaseId: string;
  readonly canaryReleaseId: string | null;
  readonly initiatedBy: string;
  readonly reason: string;
}): ManualRollbackResult {
  if (!params.previousActiveReleaseId.trim()) {
    throw new Error(
      'NO_PREVIOUS_RELEASE_AVAILABLE: cannot roll back without a prior active release pointer.',
    );
  }
  if (params.previousActiveReleaseId === params.currentActiveReleaseId) {
    throw new Error(
      'ROLLBACK_TARGET_EQUALS_CURRENT: previous release matches current active release.',
    );
  }
  return {
    orgId: params.orgId,
    newActiveReleaseId: params.previousActiveReleaseId,
    canaryReleaseId: null,
    rolledBackFromReleaseId: params.currentActiveReleaseId,
    clearedCanaryReleaseId: params.canaryReleaseId,
    initiatedBy: params.initiatedBy,
    reason: params.reason.trim() || 'Manual rollback requested',
    manifestsMutated: false,
    rolledBackAt: new Date().toISOString(),
  };
}
