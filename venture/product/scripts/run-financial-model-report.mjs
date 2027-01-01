/**
 * Step 49 One-Shot Runner: 12-Month Financial Model, Fleet Price (37.6),
 * Build-vs-Rent Crossover (37.7) & 3-Round Cap-Table Dilution (`npm run report:financial-model`).
 *
 * Runs deterministically at $0.00 cost (zero live LLM calls, zero PII):
 * - Computes `slow`, `expected`, and `fast` 12-month cash & runway scenarios from locked
 *   labelled assumptions (`reports/financial-model.ts`).
 * - Computes 37.6 worker-fleet fixed-cost spreading (`1 -> 4 -> 10 -> 25 -> 50 -> 100` shops)
 *   and 37.7 Build-vs-Rent crossover including `6 hrs/mo @ PKR 1,500/hr` solo maintenance.
 * - Simulates 3-round cap-table dilution under both VC option-pool conventions and verifies
 *   whether Round 1 dilution exceeds the founder's `15%–20%` NOTES.md ceiling.
 */

import {
  computeBuildVsRentComparison,
  computeFleetUnitEconomics,
  LEDGER_DESK_ASSUMPTIONS,
  LEDGER_DESK_WORKER_FLEET,
  runAllScenarios,
  runPhase3StressTests,
  simulateDefaultLedgerDeskRounds,
  simulateStage2ProofValuedRounds,
} from '../.wrangler/step49-financial-model.mjs';

const scenarios = runAllScenarios();
const phase3Stress = runPhase3StressTests();
const fleetCurve = computeFleetUnitEconomics([1, 4, 10, 25, 50, 100]);
const fleetWholesaleCurve = computeFleetUnitEconomics([1, 4, 10, 25, 50, 100], {
  directCostPerShopPkr: 125.96,
});
const buildVsRent = computeBuildVsRentComparison([1, 4, 10, 25, 50, 100, 250]);
const dilutionStandard = simulateDefaultLedgerDeskRounds({
  optionPoolBasis: 'post_money_target_from_pre_money',
  maxAcceptableRound1DilutionPct: 20,
});
const dilutionPrePct = simulateDefaultLedgerDeskRounds({
  optionPoolBasis: 'percent_of_pre_money',
  maxAcceptableRound1DilutionPct: 20,
});
const dilutionProofValued = simulateStage2ProofValuedRounds();

const summary = {
  status: 'ok',
  provenanceNote:
    'Honest $0.00 freeze baseline updated 2027-01-01: 1 cleared paying shop / PKR 3,500 (PILOT-01 Trigger 3 cleared; redacted proof archived privately outside Git; Segment B n = 0; Trigger 4 & deploy freeze open); 12-month projections use explicitly labelled assumed inputs.',
  assumptionsCount: LEDGER_DESK_ASSUMPTIONS.length,
  workerFleetCount: LEDGER_DESK_WORKER_FLEET.length,
  scenarios: {
    slow: {
      totalRevenue12mPkr: scenarios.slow.totalRevenue12mPkr,
      totalServices12mPkr: scenarios.slow.totalServicesRevenue12mPkr,
      totalRecurring12mPkr: scenarios.slow.totalRecurringRevenue12mPkr,
      totalTraining12mPkr: scenarios.slow.totalTrainingRevenue12mPkr,
      totalContribution12mPkr: scenarios.slow.totalContribution12mPkr,
      totalFixedCost12mPkr: scenarios.slow.totalFixedCost12mPkr,
      totalFounderDraw12mPkr: scenarios.slow.totalFounderCashDraw12mPkr,
      lowestCashPkr: scenarios.slow.lowestCashPkr,
      lowestCashMonth: scenarios.slow.lowestCashMonth,
      endingCashMonth12Pkr: scenarios.slow.endingCashMonth12Pkr,
      firstBreakEvenMonth: scenarios.slow.firstBreakEvenMonth,
      month12RunwayMonths: scenarios.slow.month12RunwayMonths,
      month12RunwayStatus: scenarios.slow.month12RunwayStatus,
      reachesBreakEvenWithinRunway: scenarios.slow.reachesBreakEvenWithinRunway,
    },
    expected: {
      totalRevenue12mPkr: scenarios.expected.totalRevenue12mPkr,
      totalServices12mPkr: scenarios.expected.totalServicesRevenue12mPkr,
      totalRecurring12mPkr: scenarios.expected.totalRecurringRevenue12mPkr,
      totalTraining12mPkr: scenarios.expected.totalTrainingRevenue12mPkr,
      totalContribution12mPkr: scenarios.expected.totalContribution12mPkr,
      totalFixedCost12mPkr: scenarios.expected.totalFixedCost12mPkr,
      totalFounderDraw12mPkr: scenarios.expected.totalFounderCashDraw12mPkr,
      lowestCashPkr: scenarios.expected.lowestCashPkr,
      lowestCashMonth: scenarios.expected.lowestCashMonth,
      endingCashMonth12Pkr: scenarios.expected.endingCashMonth12Pkr,
      firstBreakEvenMonth: scenarios.expected.firstBreakEvenMonth,
      month12RunwayMonths: scenarios.expected.month12RunwayMonths,
      month12RunwayStatus: scenarios.expected.month12RunwayStatus,
      reachesBreakEvenWithinRunway:
        scenarios.expected.reachesBreakEvenWithinRunway,
    },
    fast: {
      totalRevenue12mPkr: scenarios.fast.totalRevenue12mPkr,
      totalServices12mPkr: scenarios.fast.totalServicesRevenue12mPkr,
      totalRecurring12mPkr: scenarios.fast.totalRecurringRevenue12mPkr,
      totalTraining12mPkr: scenarios.fast.totalTrainingRevenue12mPkr,
      totalContribution12mPkr: scenarios.fast.totalContribution12mPkr,
      totalFixedCost12mPkr: scenarios.fast.totalFixedCost12mPkr,
      totalFounderDraw12mPkr: scenarios.fast.totalFounderCashDraw12mPkr,
      lowestCashPkr: scenarios.fast.lowestCashPkr,
      lowestCashMonth: scenarios.fast.lowestCashMonth,
      endingCashMonth12Pkr: scenarios.fast.endingCashMonth12Pkr,
      firstBreakEvenMonth: scenarios.fast.firstBreakEvenMonth,
      month12RunwayMonths: scenarios.fast.month12RunwayMonths,
      month12RunwayStatus: scenarios.fast.month12RunwayStatus,
      reachesBreakEvenWithinRunway: scenarios.fast.reachesBreakEvenWithinRunway,
    },
  },
  monthlyTables: {
    slow: scenarios.slow.months,
    expected: scenarios.expected.months,
    fast: scenarios.fast.months,
  },
  fleetCurve,
  fleetWholesaleCurve,
  buildVsRent,
  dilution: {
    standardPostTarget: dilutionStandard,
    sensitivityPreMoneyPct: dilutionPrePct,
    stage2ProofValuedResolution: dilutionProofValued,
  },
  phase3Stress: {
    expectedZeroRoute2And3: {
      endingCashMonth12Pkr: phase3Stress.expectedZeroRoute2And3.endingCashMonth12Pkr,
      firstBreakEvenMonth: phase3Stress.expectedZeroRoute2And3.firstBreakEvenMonth,
      reachesBreakEvenWithinRunway:
        phase3Stress.expectedZeroRoute2And3.reachesBreakEvenWithinRunway,
    },
    slowWithBurnCut: {
      endingCashMonth12Pkr: phase3Stress.slowWithBurnCut.endingCashMonth12Pkr,
      lowestCashPkr: phase3Stress.slowWithBurnCut.lowestCashPkr,
      month12RunwayStatus: phase3Stress.slowWithBurnCut.month12RunwayStatus,
    },
    zeroSegmentBWithBurnCut: {
      endingCashMonth12Pkr: phase3Stress.zeroSegmentBWithBurnCut.endingCashMonth12Pkr,
      lowestCashPkr: phase3Stress.zeroSegmentBWithBurnCut.lowestCashPkr,
      month12NetCashFlowPkr:
        phase3Stress.zeroSegmentBWithBurnCut.months[11].netCashFlowPkr,
      month12RunwayStatus:
        phase3Stress.zeroSegmentBWithBurnCut.month12RunwayStatus,
    },
  },
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(
    JSON.stringify(
      {
        status: summary.status,
        assumptionsCount: summary.assumptionsCount,
        workerFleetCount: summary.workerFleetCount,
        scenarios: summary.scenarios,
        phase3Stress: summary.phase3Stress,
        buildVsRentVerdict: summary.buildVsRent.verdict,
        buildVsRentCrossoverShops: summary.buildVsRent.crossoverShops,
        round1DilutionStandardPct: summary.dilution.standardPostTarget.round1DilutionPct,
        round1DilutionPrePct: summary.dilution.sensitivityPreMoneyPct.round1DilutionPct,
        round1DilutionProofValuedPct:
          summary.dilution.stage2ProofValuedResolution.round1DilutionPct,
        exceedsFounderMaxRound1Dilution:
          summary.dilution.standardPostTarget.exceedsFounderMaxRound1Dilution,
        proofValuedFits20PctCap:
          !summary.dilution.stage2ProofValuedResolution
            .exceedsFounderMaxRound1Dilution,
      },
      null,
      2,
    ),
  );
}
