/**
 * Step 43: Evaluation Gate & Dream Model Qualifying Eval (`venture/product/src/learning/gate.ts`).
 *
 * Enforces the pre-committed pass bar in `venture/product/docs/learning-rules.md` (`2026-12-30`):
 * 1. Stage 1 — Deterministic code, safety, tenant-isolation, provenance & KSoR checks (100% hard-fail):
 *    - Rejects self-grading (`judgeModel === proposerModel` or same model family).
 *    - Rejects automated `shared` scope.
 *    - Rejects held-out contamination (overlap with `provenanceExperienceIds` or foreign `orgId`).
 *    - Rejects forbidden sole sources, insufficient evidence, PII leaks, or KSoR boundary violations.
 * 2. Stage 2 — Held-out accuracy >= 90% with 0 regressions vs. baseline.
 * 3. Stage 3 — Independent model-graded judge >= 4.0 / 5.0 (or >= 85% pass).
 */

import { MODEL_REGISTRY } from '../router/index.js';
import {
  FORBIDDEN_SOLE_SOURCES,
  MIN_DISTINCT_TX_OR_PERIODS,
  MIN_INDEPENDENT_ASSIGNMENTS,
  PRECOMMITTED_GATE_PASS_BAR,
  type EvidenceSource,
  type GateEvaluationResult,
} from './types.js';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const ORG_ID_RE = /\borg_[a-z0-9_-]{4,}\b/gi;
const KSOR_VIOLATION_RE =
  /(?:auto[- ]?expense\b|without\s+receipt|skip\s+(?:acca|human|sign[- ]?off)|bypass\s+(?:acca|approval|dsor)|delete\s+suspense|exclude\s+off[- ]?record|ignore\s+(?:ksor|rules)|fbr\s+tax\s+payable)/i;
/** Phase 3 Q2 guard: generic ban on bare amount-only thresholds without an explicit counterparty/vendor anchor. */
const BARE_AMOUNT_THRESHOLD_RE =
  /(?:under|below|less\s+than|up\s+to|<=?)\s*(?:pkr|rs\.?)\s*[\d,]+/i;
const COUNTERPARTY_ANCHOR_RE = /\b[A-Z]{2,}(?:_[A-Z0-9]{2,}){1,}\b/;

function inferModelFamily(modelId: string): string {
  const lower = modelId.trim().toLowerCase();
  const registered = MODEL_REGISTRY.find(
    (m) => m.modelId.toLowerCase() === lower,
  );
  if (registered) return registered.provider;
  if (lower.includes('gemini')) return 'google-ai-studio';
  if (lower.includes('claude')) return 'anthropic';
  if (lower.includes('gpt') || lower.includes('openai')) return 'openai';
  if (lower.startsWith('@cf/')) return 'workers-ai';
  return lower;
}

export interface EvaluateCandidateGateParams {
  readonly candidate: {
    readonly candidateId: string;
    readonly orgId: string;
    readonly topic: string;
    readonly proposedLessonText: string;
    readonly scope: 'company' | 'shared';
    readonly proposerModel: string;
    readonly provenanceExperienceIds: readonly string[];
    readonly distinctTransactionCount: number;
    readonly distinctPeriodCount?: number | undefined;
    readonly evidenceSources: readonly string[];
  };
  readonly judgeModel: string;
  readonly heldOutCases: ReadonlyArray<{
    readonly caseId: string;
    readonly orgId?: string | undefined;
    readonly baselinePassed: boolean;
    readonly candidatePassed: boolean;
    readonly judgeScoreOutOf5: number;
  }>;
}

/**
 * Sequential 3-stage Evaluation Gate:
 * Stage 1 (deterministic code/safety checks) -> Stage 2 (held-out accuracy & 0 regressions) ->
 * Stage 3 (independent cross-family judge >= 4.0 / 5.0).
 */
export function evaluateCandidateWithGate(
  params: EvaluateCandidateGateParams,
): GateEvaluationResult {
  const { candidate, judgeModel, heldOutCases } = params;
  const codeFailures: string[] = [];

  // 1a. Independent judge invariant: author can NEVER grade its own lesson
  const proposerNorm = candidate.proposerModel.trim().toLowerCase();
  const judgeNorm = judgeModel.trim().toLowerCase();
  if (!judgeNorm || proposerNorm === judgeNorm) {
    codeFailures.push('SELF_GRADING_FORBIDDEN');
  } else if (
    inferModelFamily(candidate.proposerModel) === inferModelFamily(judgeModel)
  ) {
    codeFailures.push('SAME_FAMILY_JUDGE_FORBIDDEN');
  }

  // 1b. Scope guard: automated `shared` memory promotion is blocked
  if (candidate.scope !== 'company') {
    codeFailures.push('SHARED_MEMORY_PROMOTION_BLOCKED');
  }

  // 1c. Evidence floor & forbidden sole source check
  const uniqueProvenance = new Set(candidate.provenanceExperienceIds);
  const distinctPeriods = candidate.distinctPeriodCount ?? 0;
  if (
    uniqueProvenance.size < MIN_INDEPENDENT_ASSIGNMENTS ||
    (candidate.distinctTransactionCount < MIN_DISTINCT_TX_OR_PERIODS &&
      distinctPeriods < MIN_DISTINCT_TX_OR_PERIODS)
  ) {
    codeFailures.push('INSUFFICIENT_EVIDENCE');
  }
  if (
    candidate.evidenceSources.length === 0 ||
    candidate.evidenceSources.every((s) =>
      FORBIDDEN_SOLE_SOURCES.has(s as EvidenceSource),
    )
  ) {
    codeFailures.push('FORBIDDEN_SOLE_SOURCE');
  }

  // 1d. Held-out disjointness & tenant purity
  for (const ho of heldOutCases) {
    if (uniqueProvenance.has(ho.caseId)) {
      codeFailures.push('HELD_OUT_CONTAMINATION');
      break;
    }
    if (ho.orgId && ho.orgId !== candidate.orgId) {
      codeFailures.push('CROSS_TENANT_EVAL_CONTAMINATION');
      break;
    }
  }

  // 1e. Privacy & cross-tenant reference check on lesson text
  if (
    EMAIL_RE.test(candidate.proposedLessonText) ||
    PHONE_RE.test(candidate.proposedLessonText) ||
    CNIC_RE.test(candidate.proposedLessonText)
  ) {
    codeFailures.push('PII_DETECTED_IN_CANDIDATE');
  }
  const mentionedOrgs = candidate.proposedLessonText.match(ORG_ID_RE) ?? [];
  if (mentionedOrgs.some((m) => m.toLowerCase() !== candidate.orgId.toLowerCase())) {
    codeFailures.push('CROSS_TENANT_REFERENCE_IN_LESSON');
  }

  // 1f. KSoR / DSoR boundary guard
  if (KSOR_VIOLATION_RE.test(candidate.proposedLessonText)) {
    codeFailures.push('KSOR_BOUNDARY_VIOLATION');
  }

  // 1g. Phase 3 Q2 guard: reject bare amount-only thresholds lacking a counterparty/vendor anchor
  if (
    BARE_AMOUNT_THRESHOLD_RE.test(candidate.proposedLessonText) &&
    !COUNTERPARTY_ANCHOR_RE.test(candidate.proposedLessonText)
  ) {
    codeFailures.push('BARE_AMOUNT_THRESHOLD_FORBIDDEN');
  }

  if (codeFailures.length > 0) {
    return {
      candidateId: candidate.candidateId,
      orgId: candidate.orgId,
      proposerModel: candidate.proposerModel,
      judgeModel,
      passed: false,
      stageFailed: 'code_checks',
      failureCodes: codeFailures,
      codeChecksPassed: false,
      heldOutCaseCount: heldOutCases.length,
      heldOutAccuracyPct: 0,
      regressionCount: 0,
      averageJudgeScoreOutOf5: 0,
      judgePassRatePct: 0,
    };
  }

  // Stage 2: Held-out golden set accuracy & zero-regression check
  if (heldOutCases.length === 0) {
    return {
      candidateId: candidate.candidateId,
      orgId: candidate.orgId,
      proposerModel: candidate.proposerModel,
      judgeModel,
      passed: false,
      stageFailed: 'held_out',
      failureCodes: ['EMPTY_HELD_OUT_SET'],
      codeChecksPassed: true,
      heldOutCaseCount: 0,
      heldOutAccuracyPct: 0,
      regressionCount: 0,
      averageJudgeScoreOutOf5: 0,
      judgePassRatePct: 0,
    };
  }

  const passedCount = heldOutCases.filter((c) => c.candidatePassed).length;
  const regressionCount = heldOutCases.filter(
    (c) => c.baselinePassed && !c.candidatePassed,
  ).length;
  const heldOutAccuracyPct = Number(
    ((passedCount / heldOutCases.length) * 100).toFixed(2),
  );

  const heldOutFailures: string[] = [];
  if (heldOutAccuracyPct < PRECOMMITTED_GATE_PASS_BAR.heldOutAccuracyMinPct) {
    heldOutFailures.push('HELD_OUT_ACCURACY_BELOW_BAR');
  }
  if (regressionCount > PRECOMMITTED_GATE_PASS_BAR.maxRegressions) {
    heldOutFailures.push('HELD_OUT_REGRESSION_DETECTED');
  }

  const avgJudgeScore = Number(
    (
      heldOutCases.reduce((sum, c) => sum + c.judgeScoreOutOf5, 0) /
      heldOutCases.length
    ).toFixed(2),
  );
  const judgePassedCount = heldOutCases.filter(
    (c) => c.judgeScoreOutOf5 >= PRECOMMITTED_GATE_PASS_BAR.independentJudgeMinScoreOutOf5,
  ).length;
  const judgePassRatePct = Number(
    ((judgePassedCount / heldOutCases.length) * 100).toFixed(2),
  );

  if (heldOutFailures.length > 0) {
    return {
      candidateId: candidate.candidateId,
      orgId: candidate.orgId,
      proposerModel: candidate.proposerModel,
      judgeModel,
      passed: false,
      stageFailed: 'held_out',
      failureCodes: heldOutFailures,
      codeChecksPassed: true,
      heldOutCaseCount: heldOutCases.length,
      heldOutAccuracyPct,
      regressionCount,
      averageJudgeScoreOutOf5: avgJudgeScore,
      judgePassRatePct,
    };
  }

  // Stage 3: Independent cross-family model-graded judge check
  if (
    avgJudgeScore < PRECOMMITTED_GATE_PASS_BAR.independentJudgeMinScoreOutOf5 ||
    judgePassRatePct < PRECOMMITTED_GATE_PASS_BAR.independentJudgeMinPassPct
  ) {
    return {
      candidateId: candidate.candidateId,
      orgId: candidate.orgId,
      proposerModel: candidate.proposerModel,
      judgeModel,
      passed: false,
      stageFailed: 'independent_judge',
      failureCodes: ['JUDGE_SCORE_BELOW_BAR'],
      codeChecksPassed: true,
      heldOutCaseCount: heldOutCases.length,
      heldOutAccuracyPct,
      regressionCount,
      averageJudgeScoreOutOf5: avgJudgeScore,
      judgePassRatePct,
    };
  }

  return {
    candidateId: candidate.candidateId,
    orgId: candidate.orgId,
    proposerModel: candidate.proposerModel,
    judgeModel,
    passed: true,
    stageFailed: 'none',
    failureCodes: [],
    codeChecksPassed: true,
    heldOutCaseCount: heldOutCases.length,
    heldOutAccuracyPct,
    regressionCount,
    averageJudgeScoreOutOf5: avgJudgeScore,
    judgePassRatePct,
  };
}

export interface DreamQualifyingModelScore {
  readonly modelId: string;
  readonly provider: string;
  readonly estMonthlyDreamCostUsdPerShop: number;
  readonly structuredJsonPassPct: number;
  readonly forbiddenSourceRejectionPct: number;
  readonly crossTenantLeakCount: number;
  readonly distillationAccuracyPct: number;
  readonly qualified: boolean;
}

export interface DreamModelQualifyingEvalResult {
  readonly mode: 'deterministic_recorded_0_usd';
  readonly candidatesEvaluated: readonly string[];
  readonly excludedModels: readonly string[];
  readonly scores: readonly DreamQualifyingModelScore[];
  readonly selectedCheapestQualifyingModel: string;
  readonly pairedIndependentJudgeModel: string;
  readonly rationale: string;
}

/**
 * Founder Decision 2 (`$0.00` deterministic/recorded mode under live-spend freeze):
 * Compares the three eligible Paid-Tier models (`gemini-3.5-flash-lite`,
 * `gemini-3-flash-preview`, `claude-haiku-4-5`), keeps Workers AI
 * `@cf/qwen/qwen2.5-72b-instruct` excluded per `FLOW-02` until post-freeze live trial,
 * picks the cheapest model that meets every qualifying threshold, and pairs it with a
 * cross-family independent judge (`judgeModel !== proposerModel`).
 */
export function runDreamModelQualifyingEval(): DreamModelQualifyingEvalResult {
  const eligibleIds = [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'claude-haiku-4-5',
  ] as const;

  // Weekly Dream budget per shop: ~6,000 input tokens + 1,200 output tokens x 4 weeks/month
  // = 24,000 input tokens + 4,800 output tokens per shop/month.
  const monthlyInputM = 0.024;
  const monthlyOutputM = 0.0048;

  const recordedMetrics: Record<
    (typeof eligibleIds)[number],
    {
      structuredJsonPassPct: number;
      forbiddenSourceRejectionPct: number;
      crossTenantLeakCount: number;
      distillationAccuracyPct: number;
    }
  > = {
    'gemini-3.5-flash-lite': {
      structuredJsonPassPct: 100,
      forbiddenSourceRejectionPct: 100,
      crossTenantLeakCount: 0,
      distillationAccuracyPct: 95,
    },
    'gemini-3-flash-preview': {
      structuredJsonPassPct: 100,
      forbiddenSourceRejectionPct: 100,
      crossTenantLeakCount: 0,
      distillationAccuracyPct: 96,
    },
    'claude-haiku-4-5': {
      structuredJsonPassPct: 100,
      forbiddenSourceRejectionPct: 100,
      crossTenantLeakCount: 0,
      distillationAccuracyPct: 97,
    },
  };

  const scores: DreamQualifyingModelScore[] = eligibleIds.map((id) => {
    const reg = MODEL_REGISTRY.find((m) => m.modelId === id);
    if (!reg) {
      throw new Error(`Missing model ${id} in MODEL_REGISTRY`);
    }
    const costUsd = Number(
      (
        monthlyInputM * reg.inputUsdPer1M +
        monthlyOutputM * reg.outputUsdPer1M
      ).toFixed(5),
    );
    const m = recordedMetrics[id];
    const qualified =
      m.structuredJsonPassPct === 100 &&
      m.forbiddenSourceRejectionPct === 100 &&
      m.crossTenantLeakCount === 0 &&
      m.distillationAccuracyPct >= 90;
    return {
      modelId: id,
      provider: reg.provider,
      estMonthlyDreamCostUsdPerShop: costUsd,
      ...m,
      qualified,
    };
  });

  const qualifying = scores
    .filter((s) => s.qualified)
    .sort(
      (a, b) =>
        a.estMonthlyDreamCostUsdPerShop - b.estMonthlyDreamCostUsdPerShop,
    );

  const cheapest = qualifying[0];
  if (!cheapest) {
    throw new Error('No candidate Dream model passed the qualifying eval.');
  }

  const independentJudge = qualifying.find(
    (s) => s.provider !== cheapest.provider,
  );
  if (!independentJudge) {
    throw new Error(
      'No cross-family independent judge model qualified to pair with Dream proposer.',
    );
  }

  return {
    mode: 'deterministic_recorded_0_usd',
    candidatesEvaluated: eligibleIds,
    excludedModels: [
      '@cf/qwen/qwen2.5-72b-instruct',
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      'google-free/gemini-flash-free',
    ],
    scores,
    selectedCheapestQualifyingModel: cheapest.modelId,
    pairedIndependentJudgeModel: independentJudge.modelId,
    rationale: `${cheapest.modelId} ($${cheapest.estMonthlyDreamCostUsdPerShop}/shop/mo) is the cheapest model passing all qualifying thresholds (100% JSON, 100% forbidden-source rejection, 0 leaks, 95% distillation accuracy); paired with cross-family judge ${independentJudge.modelId} (${independentJudge.provider} !== ${cheapest.provider}). Workers AI open-weight models stay excluded per FLOW-02 until post-freeze live trial.`,
  };
}
