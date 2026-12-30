/**
 * Step 42 Phase 3 (Q3 Option C): Deterministic Launch Stage Gate Evaluator (`src/operations/launch-gate.ts`).
 *
 * Mechanically evaluates all three parts of the Launch Stage Gate from typed evidence inputs ($0.00):
 * - Part 1: Repeatable growth with known unit economics (`>= 3` paying shops, `>= 1` live outreach
 *   experiment completed, measured `>= 3.0x` 12m LTV:CAC, Trigger 4 ACCA minutes & written quote).
 * - Part 2: A product that holds production load (live staging 10x load, live prod Neon PITR
 *   restore, external live incident drill).
 * - Part 3: Operations that run without the founder (`>= 2` consecutive live unattended Monday
 *   briefs, `>= 1` vetted backup ACCA active, independent Second-AI review, Defence 6 recorded).
 *
 * Guarantees today's real Ledger Desk inputs (`LEDGER_DESK_LAUNCH_GATE_TODAY_INPUT`) mechanically
 * return `'stay_in_launch'` and cannot be hand-waved into `'ready_for_scale'` without real proof.
 */

import { z } from 'zod';

export const LaunchGateEvidenceInputSchema = z
  .object({
    // Part 1: Repeatable growth & unit economics (Steps 36 & 41)
    clearedPayingCustomers: z.number().int().nonnegative(),
    liveOutreachExperimentsCompleted: z.number().int().nonnegative(),
    measuredLtvToCacRatio: z.number().nonnegative().nullable(),
    trigger4AccaQuoteAndTimingLogged: z.boolean(),
    // Part 2: Production load & resilience (Step 35)
    liveStaging10xLoadPassed: z.boolean(),
    liveProdPitrRestoreVerified: z.boolean(),
    externalIncidentDrillCompleted: z.boolean(),
    // Part 3: Operations that run without the founder (Step 42)
    liveUnattendedMondayBriefsCount: z.number().int().nonnegative(),
    backupAccaReviewersActive: z.number().int().nonnegative(),
    secondAiReviewCompleted: z.boolean(),
    defence6Recorded: z.boolean(),
  })
  .strict();

export type LaunchGateEvidenceInput = z.infer<
  typeof LaunchGateEvidenceInputSchema
>;

export type LaunchGateBlockingCode =
  | 'PART1_INSUFFICIENT_PAYING_CUSTOMERS'
  | 'PART1_LIVE_OUTREACH_UNRUN'
  | 'PART1_LTV_CAC_BELOW_3X'
  | 'PART1_TRIGGER4_ACCA_UNMEASURED'
  | 'PART2_LIVE_STAGING_LOAD_MISSING'
  | 'PART2_LIVE_PROD_PITR_MISSING'
  | 'PART2_EXTERNAL_DRILL_MISSING'
  | 'PART3_LIVE_MONDAY_BRIEFS_INSUFFICIENT'
  | 'PART3_ZERO_BACKUP_ACCA'
  | 'PART3_SECOND_AI_REVIEW_MISSING'
  | 'PART3_DEFENCE6_MISSING';

export interface LaunchGateEvaluation {
  readonly decision: 'stay_in_launch' | 'ready_for_scale';
  readonly part1Passed: boolean;
  readonly part2Passed: boolean;
  readonly part3Passed: boolean;
  readonly blockingReasons: readonly LaunchGateBlockingCode[];
}

/**
 * Ledger Desk's honest verified real-world evidence as of `2026-12-30` (under active `$0.00` freeze).
 */
export const LEDGER_DESK_LAUNCH_GATE_TODAY_INPUT: LaunchGateEvidenceInput = {
  clearedPayingCustomers: 0,
  liveOutreachExperimentsCompleted: 0,
  measuredLtvToCacRatio: null,
  trigger4AccaQuoteAndTimingLogged: false,
  liveStaging10xLoadPassed: false,
  liveProdPitrRestoreVerified: false,
  externalIncidentDrillCompleted: false,
  liveUnattendedMondayBriefsCount: 0,
  backupAccaReviewersActive: 0,
  secondAiReviewCompleted: false,
  defence6Recorded: false,
};

export function evaluateLaunchGateReadiness(
  rawInput: unknown,
): LaunchGateEvaluation {
  const input = LaunchGateEvidenceInputSchema.parse(rawInput);
  const blockingReasons: LaunchGateBlockingCode[] = [];

  // Part 1: Repeatable growth with known unit economics
  if (input.clearedPayingCustomers < 3) {
    blockingReasons.push('PART1_INSUFFICIENT_PAYING_CUSTOMERS');
  }
  if (input.liveOutreachExperimentsCompleted < 1) {
    blockingReasons.push('PART1_LIVE_OUTREACH_UNRUN');
  }
  if (
    input.measuredLtvToCacRatio === null ||
    input.measuredLtvToCacRatio < 3.0
  ) {
    blockingReasons.push('PART1_LTV_CAC_BELOW_3X');
  }
  if (!input.trigger4AccaQuoteAndTimingLogged) {
    blockingReasons.push('PART1_TRIGGER4_ACCA_UNMEASURED');
  }
  const part1Passed =
    input.clearedPayingCustomers >= 3 &&
    input.liveOutreachExperimentsCompleted >= 1 &&
    input.measuredLtvToCacRatio !== null &&
    input.measuredLtvToCacRatio >= 3.0 &&
    input.trigger4AccaQuoteAndTimingLogged;

  // Part 2: Product that holds production load
  if (!input.liveStaging10xLoadPassed) {
    blockingReasons.push('PART2_LIVE_STAGING_LOAD_MISSING');
  }
  if (!input.liveProdPitrRestoreVerified) {
    blockingReasons.push('PART2_LIVE_PROD_PITR_MISSING');
  }
  if (!input.externalIncidentDrillCompleted) {
    blockingReasons.push('PART2_EXTERNAL_DRILL_MISSING');
  }
  const part2Passed =
    input.liveStaging10xLoadPassed &&
    input.liveProdPitrRestoreVerified &&
    input.externalIncidentDrillCompleted;

  // Part 3: Operations that run without the founder
  if (input.liveUnattendedMondayBriefsCount < 2) {
    blockingReasons.push('PART3_LIVE_MONDAY_BRIEFS_INSUFFICIENT');
  }
  if (input.backupAccaReviewersActive < 1) {
    blockingReasons.push('PART3_ZERO_BACKUP_ACCA');
  }
  if (!input.secondAiReviewCompleted) {
    blockingReasons.push('PART3_SECOND_AI_REVIEW_MISSING');
  }
  if (!input.defence6Recorded) {
    blockingReasons.push('PART3_DEFENCE6_MISSING');
  }
  const part3Passed =
    input.liveUnattendedMondayBriefsCount >= 2 &&
    input.backupAccaReviewersActive >= 1 &&
    input.secondAiReviewCompleted &&
    input.defence6Recorded;

  return {
    decision:
      part1Passed && part2Passed && part3Passed
        ? 'ready_for_scale'
        : 'stay_in_launch',
    part1Passed,
    part2Passed,
    part3Passed,
    blockingReasons,
  };
}
