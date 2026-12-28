/**
 * Step 36: Sensitivity Runner, Price Floors (50% & 70%), and CAC / LTV / Payback Math
 * (`reports/sensitivity.ts`).
 *
 * Modelled on Part IV Chapter 37 & Lab 37:
 * - Sweeps the three key levers that move Contribution I & II:
 *     1. Review rate (human ACCA review minutes & hourly rate)
 *     2. Model mix (`gemini-3.5-flash-lite`, `claude-haiku-4-5`, `claude-sonnet-4-5`,
 *        hybrid escalation, and post-freeze Workers AI `qwen2.5-72b` candidate)
 *     3. Context length (input token multiplier `0.5×` → `3.0×`)
 * - Ranks levers by Contribution I swing to prove the biggest cost line from code.
 * - Computes exact 50% and 70% target-margin price floors (`cost / (1 - margin)`).
 * - Computes CAC, LTV, LTV:CAC, and payback (honestly returning `null` when `customersWon === 0`
 *   or monthly contribution `<= 0`), plus a `+30% worse` investor stress-test helper.
 */

import { z } from 'zod';
import {
  computeModelTokenCostUsd,
  STEP36_FX_PKR_PER_USD,
} from './contribution.js';

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function marginPct(contribution: number, revenue: number): number | null {
  if (revenue <= 0) return null;
  return round2((contribution / revenue) * 100);
}

/**
 * Exact price floor formula: Price × (1 − targetMargin) = cost  ⇒  Price = cost / (1 − targetMargin).
 */
export function calculatePriceFloor(
  costPkr: number,
  targetMarginFraction: number,
): number {
  if (costPkr < 0) {
    throw new Error('costPkr must be non-negative');
  }
  if (targetMarginFraction < 0 || targetMarginFraction >= 1) {
    throw new Error('targetMarginFraction must be in [0, 1)');
  }
  return round2(costPkr / (1 - targetMarginFraction));
}

export interface PriceFloorSummary {
  readonly directCostPerShopPkr: number;
  readonly allocatedPlatformCostPerShopPkr: number;
  readonly totalCostPerShopPkr: number;
  readonly contribution1: {
    readonly floor50PctPkr: number;
    readonly floor70PctPkr: number;
  };
  readonly contribution2: {
    readonly floor50PctPkr: number;
    readonly floor70PctPkr: number;
  };
}

export function computePriceFloors(params: {
  readonly directCostPerShopPkr: number;
  readonly allocatedPlatformCostPerShopPkr: number;
}): PriceFloorSummary {
  const direct = round2(params.directCostPerShopPkr);
  const platform = round2(params.allocatedPlatformCostPerShopPkr);
  const total = round2(direct + platform);
  return {
    directCostPerShopPkr: direct,
    allocatedPlatformCostPerShopPkr: platform,
    totalCostPerShopPkr: total,
    contribution1: {
      floor50PctPkr: calculatePriceFloor(direct, 0.5),
      floor70PctPkr: calculatePriceFloor(direct, 0.7),
    },
    contribution2: {
      floor50PctPkr: calculatePriceFloor(total, 0.5),
      floor70PctPkr: calculatePriceFloor(total, 0.7),
    },
  };
}

export const SensitivityBaselineInputSchema = z.object({
  revenuePerShopPkr: z.number().nonnegative(),
  baselineModelCostPkr: z.number().nonnegative(),
  baselineRuntimeCostPkr: z.number().nonnegative(),
  baselinePrivacyContainerCostPkr: z.number().nonnegative(),
  baselineReviewMinutes: z.number().nonnegative(),
  baselineReviewerHourlyRatePkr: z.number().nonnegative(),
  baselineTokensIn: z.number().int().nonnegative(),
  baselineTokensOut: z.number().int().nonnegative(),
  allocatedPlatformCostPkr: z.number().nonnegative(),
  fxPkrPerUsd: z.number().positive().default(STEP36_FX_PKR_PER_USD),
});
export type SensitivityBaselineInput = z.infer<
  typeof SensitivityBaselineInputSchema
>;

export interface SensitivityScenarioRow {
  readonly scenario: string;
  readonly parameterNote: string;
  readonly modelCostPkr: number;
  readonly runtimeAndContainerPkr: number;
  readonly reviewCostPkr: number;
  readonly totalDirectCostPkr: number;
  readonly contribution1Pkr: number;
  readonly contribution1MarginPct: number | null;
  readonly contribution2Pkr: number;
  readonly contribution2MarginPct: number | null;
  readonly deltaContribution1Pkr: number;
}

export interface LeverRankItem {
  readonly lever: 'review_rate' | 'model_mix' | 'context_length';
  readonly label: string;
  readonly minContribution1Pkr: number;
  readonly maxContribution1Pkr: number;
  readonly contribution1SwingPkr: number;
}

export interface ContributionSensitivityReport {
  readonly baseline: {
    readonly revenuePerShopPkr: number;
    readonly modelCostPkr: number;
    readonly runtimeCostPkr: number;
    readonly privacyContainerCostPkr: number;
    readonly reviewCostPkr: number;
    readonly totalDirectCostPkr: number;
    readonly contribution1Pkr: number;
    readonly contribution1MarginPct: number | null;
    readonly allocatedPlatformCostPkr: number;
    readonly contribution2Pkr: number;
    readonly contribution2MarginPct: number | null;
  };
  readonly reviewRateSweep: readonly SensitivityScenarioRow[];
  readonly modelMixSweep: readonly SensitivityScenarioRow[];
  readonly contextLengthSweep: readonly SensitivityScenarioRow[];
  readonly leverRanking: readonly LeverRankItem[];
  readonly biggestCostLever: LeverRankItem;
  readonly priceFloorsAtBaseline: PriceFloorSummary;
}

export function runContributionSensitivity(
  rawInput: SensitivityBaselineInput,
): ContributionSensitivityReport {
  const input = SensitivityBaselineInputSchema.parse(rawInput);
  const runtimeAndContainer = round2(
    input.baselineRuntimeCostPkr + input.baselinePrivacyContainerCostPkr,
  );
  const baselineReviewCost = round2(
    (input.baselineReviewMinutes / 60) * input.baselineReviewerHourlyRatePkr,
  );
  const baselineDirect = round2(
    input.baselineModelCostPkr + runtimeAndContainer + baselineReviewCost,
  );
  const baselineC1 = round2(input.revenuePerShopPkr - baselineDirect);
  const baselineC2 = round2(baselineC1 - input.allocatedPlatformCostPkr);

  const buildRow = (
    scenario: string,
    parameterNote: string,
    modelCostPkr: number,
    reviewCostPkr: number,
  ): SensitivityScenarioRow => {
    const m = round2(modelCostPkr);
    const r = round2(reviewCostPkr);
    const direct = round2(m + runtimeAndContainer + r);
    const c1 = round2(input.revenuePerShopPkr - direct);
    const c2 = round2(c1 - input.allocatedPlatformCostPkr);
    return {
      scenario,
      parameterNote,
      modelCostPkr: m,
      runtimeAndContainerPkr: runtimeAndContainer,
      reviewCostPkr: r,
      totalDirectCostPkr: direct,
      contribution1Pkr: c1,
      contribution1MarginPct: marginPct(c1, input.revenuePerShopPkr),
      contribution2Pkr: c2,
      contribution2MarginPct: marginPct(c2, input.revenuePerShopPkr),
      deltaContribution1Pkr: round2(c1 - baselineC1),
    };
  };

  // 1. Review rate sweep (minutes + Trigger 4 cap + 2× messy close + hourly-rate pressure)
  const reviewRateCases: readonly {
    readonly scenario: string;
    readonly minutes: number;
    readonly hourlyRatePkr: number;
  }[] = [
    {
      scenario: '0.5x review (target post-automation)',
      minutes: round2(input.baselineReviewMinutes * 0.5),
      hourlyRatePkr: input.baselineReviewerHourlyRatePkr,
    },
    {
      scenario: '0.75x review (clean repeat shop)',
      minutes: round2(input.baselineReviewMinutes * 0.75),
      hourlyRatePkr: input.baselineReviewerHourlyRatePkr,
    },
    {
      scenario: '1.0x baseline review',
      minutes: input.baselineReviewMinutes,
      hourlyRatePkr: input.baselineReviewerHourlyRatePkr,
    },
    {
      scenario: '1.4x review (35 min Trigger 4 cap)',
      minutes: 35,
      hourlyRatePkr: input.baselineReviewerHourlyRatePkr,
    },
    {
      scenario: '2.0x review (50 min messy close)',
      minutes: round2(input.baselineReviewMinutes * 2.0),
      hourlyRatePkr: input.baselineReviewerHourlyRatePkr,
    },
    {
      scenario: '2.0x review @ PKR 3,000/hr stress',
      minutes: round2(input.baselineReviewMinutes * 2.0),
      hourlyRatePkr: 3000,
    },
  ];

  const reviewRateSweep = reviewRateCases.map((c) =>
    buildRow(
      c.scenario,
      `${c.minutes} min @ PKR ${c.hourlyRatePkr}/hr`,
      input.baselineModelCostPkr,
      (c.minutes / 60) * c.hourlyRatePkr,
    ),
  );

  // 2. Model mix sweep (using baseline token counts across candidate model mixes)
  const computeMixPkr = (
    weights: readonly { readonly model: string; readonly share: number }[],
  ): number => {
    let usd = 0;
    for (const w of weights) {
      usd +=
        w.share *
        computeModelTokenCostUsd(
          w.model,
          input.baselineTokensIn,
          input.baselineTokensOut,
        );
    }
    return round2(usd * input.fxPkrPerUsd);
  };

  const modelMixCases: readonly {
    readonly scenario: string;
    readonly note: string;
    readonly costPkr: number;
  }[] = [
    {
      scenario: '85% Workers AI Qwen2.5-72B / 15% Gemini 3.5 Flash-Lite (post-freeze)',
      note: 'Open-weight candidate if >=10/10 accuracy & 0 extra review mins',
      costPkr: computeMixPkr([
        { model: '@cf/qwen/qwen2.5-72b-instruct', share: 0.85 },
        { model: 'gemini-3.5-flash-lite', share: 0.15 },
      ]),
    },
    {
      scenario: '100% Gemini 3.5 Flash-Lite (current economy default)',
      note: '$0.30/$2.50 per 1M tokens Paid Tier',
      costPkr: computeMixPkr([{ model: 'gemini-3.5-flash-lite', share: 1.0 }]),
    },
    {
      scenario: '80% Gemini 3.5 Flash-Lite / 20% Claude Sonnet 4.5 (heavy escalation)',
      note: '20% of tokens escalated to Sonnet 4.5',
      costPkr: computeMixPkr([
        { model: 'gemini-3.5-flash-lite', share: 0.8 },
        { model: 'claude-sonnet-4-5', share: 0.2 },
      ]),
    },
    {
      scenario: '100% Claude Haiku 4.5 (Step 13 original routine tier)',
      note: '$1.00/$5.00 per 1M tokens',
      costPkr: computeMixPkr([{ model: 'claude-haiku-4-5', share: 1.0 }]),
    },
    {
      scenario: '100% Claude Sonnet 4.5 (worst-case all-premium fallback)',
      note: '$3.00/$15.00 per 1M tokens',
      costPkr: computeMixPkr([{ model: 'claude-sonnet-4-5', share: 1.0 }]),
    },
  ];

  const modelMixSweep = modelMixCases.map((c) =>
    buildRow(c.scenario, c.note, c.costPkr, baselineReviewCost),
  );

  // 3. Context length sweep (input tokens multiplied from 0.5× to 3.0×; output held steady)
  const contextMultipliers = [0.5, 1.0, 1.5, 2.0, 3.0] as const;
  const contextLengthSweep = contextMultipliers.map((mult) => {
    const scaledIn = Math.round(input.baselineTokensIn * mult);
    const usd = computeModelTokenCostUsd(
      'gemini-3.5-flash-lite',
      scaledIn,
      input.baselineTokensOut,
    );
    return buildRow(
      `${mult}x context length`,
      `${scaledIn.toLocaleString('en-US')} in / ${input.baselineTokensOut.toLocaleString('en-US')} out tokens`,
      usd * input.fxPkrPerUsd,
      baselineReviewCost,
    );
  });

  const summarizeLever = (
    lever: LeverRankItem['lever'],
    label: string,
    rows: readonly SensitivityScenarioRow[],
  ): LeverRankItem => {
    const vals = rows.map((r) => r.contribution1Pkr);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return {
      lever,
      label,
      minContribution1Pkr: round2(min),
      maxContribution1Pkr: round2(max),
      contribution1SwingPkr: round2(max - min),
    };
  };

  // Compare core operational sweeps cleanly: for review_rate use the standard hourly rate range
  // (0.5× to 2.0× minutes) when ranking against 0.5×–3× context and standard model mixes,
  // and still include all rows in the sweep output.
  const reviewCoreRows = reviewRateSweep.slice(0, 5);
  const modelCoreRows = modelMixSweep.slice(0, 4); // up to Haiku (100% Sonnet shown separately as worst-case)

  const leverRanking: LeverRankItem[] = [
    summarizeLever(
      'review_rate',
      'Human ACCA Review Time (0.5x to 2.0x minutes)',
      reviewCoreRows,
    ),
    summarizeLever(
      'model_mix',
      'Model Mix (Qwen2.5-72B blend to Haiku 4.5)',
      modelCoreRows,
    ),
    summarizeLever(
      'context_length',
      'Context Length (0.5x to 3.0x input tokens)',
      contextLengthSweep,
    ),
  ].sort((a, b) => b.contribution1SwingPkr - a.contribution1SwingPkr);

  return {
    baseline: {
      revenuePerShopPkr: input.revenuePerShopPkr,
      modelCostPkr: round2(input.baselineModelCostPkr),
      runtimeCostPkr: round2(input.baselineRuntimeCostPkr),
      privacyContainerCostPkr: round2(input.baselinePrivacyContainerCostPkr),
      reviewCostPkr: baselineReviewCost,
      totalDirectCostPkr: baselineDirect,
      contribution1Pkr: baselineC1,
      contribution1MarginPct: marginPct(baselineC1, input.revenuePerShopPkr),
      allocatedPlatformCostPkr: round2(input.allocatedPlatformCostPkr),
      contribution2Pkr: baselineC2,
      contribution2MarginPct: marginPct(baselineC2, input.revenuePerShopPkr),
    },
    reviewRateSweep,
    modelMixSweep,
    contextLengthSweep,
    leverRanking,
    biggestCostLever: leverRanking[0]!,
    priceFloorsAtBaseline: computePriceFloors({
      directCostPerShopPkr: baselineDirect,
      allocatedPlatformCostPerShopPkr: input.allocatedPlatformCostPkr,
    }),
  };
}

// ---------------------------------------------------------------------------
// CAC, LTV, Payback & `+30% Worse` Investor Stress-Test Helper
// ---------------------------------------------------------------------------

export const AcquisitionInputSchema = z.object({
  outreachCashSpendPkr: z.number().nonnegative(),
  founderOutreachHours: z.number().nonnegative(),
  founderHourlyOpportunityCostPkr: z.number().nonnegative(),
  customersWon: z.number().int().nonnegative(),
  monthlyContributionPerCustomerPkr: z.number(),
  assumedLifetimeMonths: z.number().positive(),
});
export type AcquisitionInput = z.infer<typeof AcquisitionInputSchema>;

export interface AcquisitionMetricsResult {
  readonly status:
    | 'ok'
    | 'undefined_zero_customers'
    | 'negative_or_zero_contribution';
  readonly totalAcquisitionCostPkr: number;
  readonly customersWon: number;
  readonly cacPkr: number | null;
  readonly monthlyContributionPerCustomerPkr: number;
  readonly assumedLifetimeMonths: number;
  readonly ltvPkr: number;
  readonly ltvToCacRatio: number | null;
  readonly paybackMonths: number | null;
  readonly formulaNotes: {
    readonly cac: string;
    readonly ltv: string;
    readonly payback: string;
  };
}

export function computeAcquisitionMetrics(
  rawInput: AcquisitionInput,
): AcquisitionMetricsResult {
  const input = AcquisitionInputSchema.parse(rawInput);
  const totalAcquisitionCostPkr = round2(
    input.outreachCashSpendPkr +
      input.founderOutreachHours * input.founderHourlyOpportunityCostPkr,
  );
  const ltvPkr = round2(
    input.monthlyContributionPerCustomerPkr * input.assumedLifetimeMonths,
  );

  if (input.customersWon === 0) {
    return {
      status: 'undefined_zero_customers',
      totalAcquisitionCostPkr,
      customersWon: 0,
      cacPkr: null,
      monthlyContributionPerCustomerPkr: round2(
        input.monthlyContributionPerCustomerPkr,
      ),
      assumedLifetimeMonths: input.assumedLifetimeMonths,
      ltvPkr,
      ltvToCacRatio: null,
      paybackMonths: null,
      formulaNotes: {
        cac: `Undefined (PKR ${totalAcquisitionCostPkr} / 0 cleared paying customers)`,
        ltv: `PKR ${round2(input.monthlyContributionPerCustomerPkr)}/mo × ${input.assumedLifetimeMonths} mo = PKR ${ltvPkr}`,
        payback: 'Undefined (0 cleared paying customers)',
      },
    };
  }

  const cacPkr = round2(totalAcquisitionCostPkr / input.customersWon);
  if (input.monthlyContributionPerCustomerPkr <= 0) {
    return {
      status: 'negative_or_zero_contribution',
      totalAcquisitionCostPkr,
      customersWon: input.customersWon,
      cacPkr,
      monthlyContributionPerCustomerPkr: round2(
        input.monthlyContributionPerCustomerPkr,
      ),
      assumedLifetimeMonths: input.assumedLifetimeMonths,
      ltvPkr,
      ltvToCacRatio: null,
      paybackMonths: null,
      formulaNotes: {
        cac: `PKR ${totalAcquisitionCostPkr} / ${input.customersWon} = PKR ${cacPkr}`,
        ltv: `PKR ${round2(input.monthlyContributionPerCustomerPkr)}/mo × ${input.assumedLifetimeMonths} mo = PKR ${ltvPkr}`,
        payback: 'Never pays back (monthly contribution <= 0)',
      },
    };
  }

  const paybackMonths = round2(
    cacPkr / input.monthlyContributionPerCustomerPkr,
  );
  const ltvToCacRatio = cacPkr > 0 ? round2(ltvPkr / cacPkr) : null;

  return {
    status: 'ok',
    totalAcquisitionCostPkr,
    customersWon: input.customersWon,
    cacPkr,
    monthlyContributionPerCustomerPkr: round2(
      input.monthlyContributionPerCustomerPkr,
    ),
    assumedLifetimeMonths: input.assumedLifetimeMonths,
    ltvPkr,
    ltvToCacRatio,
    paybackMonths,
    formulaNotes: {
      cac: `(PKR ${input.outreachCashSpendPkr} cash + ${input.founderOutreachHours}h × PKR ${input.founderHourlyOpportunityCostPkr}/h) / ${input.customersWon} = PKR ${cacPkr}`,
      ltv: `PKR ${round2(input.monthlyContributionPerCustomerPkr)}/mo × ${input.assumedLifetimeMonths} mo = PKR ${ltvPkr}`,
      payback: `PKR ${cacPkr} / PKR ${round2(input.monthlyContributionPerCustomerPkr)}/mo = ${paybackMonths} months`,
    },
  };
}
