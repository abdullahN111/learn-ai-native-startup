/**
 * Step 41: Deterministic Acquisition Funnel & CAC-by-Channel Calculator.
 *
 * Locked Founder Hourly Rate (Step 41 Decision 4, matching `unit-economics.md`):
 *   PKR 1,500 / hr
 *
 * Honesty & Safety Guarantees:
 * - Rejects non-monotonic or negative funnel stage counts fail-closed.
 * - Never divides by zero, never emits `NaN` or `Infinity`, and never fakes
 *   `PKR 0` CAC when `paying === 0` (`cacPkr: null`, `cacStatus: 'undefined_zero_customers'`).
 * - Counts founder outreach hours at the stated PKR/hr rate plus cash spend and
 *   any free diagnostic direct cost.
 */

import { z } from 'zod';
import { ChannelKeySchema, type ChannelKey } from './outreach.js';

export const LOCKED_FOUNDER_HOURLY_RATE_PKR = 1500 as const;

export const FunnelStagesSchema = z
  .object({
    firstContact: z.number().int().nonnegative(),
    replied: z.number().int().nonnegative(),
    callBooked: z.number().int().nonnegative(),
    pilotStarted: z.number().int().nonnegative(),
    paying: z.number().int().nonnegative(),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.replied > s.firstContact) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['replied'],
        message: 'replied cannot exceed firstContact.',
      });
    }
    if (s.callBooked > s.replied) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['callBooked'],
        message: 'callBooked cannot exceed replied.',
      });
    }
    if (s.pilotStarted > s.callBooked) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pilotStarted'],
        message: 'pilotStarted cannot exceed callBooked.',
      });
    }
    if (s.paying > s.pilotStarted) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paying'],
        message: 'paying cannot exceed pilotStarted.',
      });
    }
  });
export type FunnelStages = z.infer<typeof FunnelStagesSchema>;

export const ChannelFunnelInputSchema = z
  .object({
    channel: ChannelKeySchema,
    stages: FunnelStagesSchema,
    directCashSpendPkr: z.number().nonnegative(),
    founderHours: z.number().nonnegative(),
    discoveryHours: z.number().nonnegative().default(0),
    partnerOnboardingHours: z.number().nonnegative().default(0),
    founderHourlyRatePkr: z
      .number()
      .positive()
      .default(LOCKED_FOUNDER_HOURLY_RATE_PKR),
    freeDiagnosticDirectCostPkr: z.number().nonnegative().default(0),
    monthlyContributionIPkr: z.number().positive().optional(),
    ltvMonths: z.number().int().positive().default(12),
  })
  .strict();
export type ChannelFunnelInput = z.input<typeof ChannelFunnelInputSchema>;

export interface BiggestDropSummary {
  readonly transition:
    | 'firstContact->replied'
    | 'replied->callBooked'
    | 'callBooked->pilotStarted'
    | 'pilotStarted->paying';
  readonly droppedCount: number;
  readonly dropRate: number;
}

export interface ChannelFunnelResult {
  readonly channel: ChannelKey;
  readonly stages: FunnelStages;
  readonly conversionRates: {
    readonly replyRate: number | null;
    readonly callRate: number | null;
    readonly pilotRate: number | null;
    readonly payingRate: number | null;
    readonly overallRate: number | null;
  };
  readonly biggestDrop: BiggestDropSummary | null;
  readonly directCashSpendPkr: number;
  readonly founderHours: number;
  readonly discoveryHours: number;
  readonly partnerOnboardingHours: number;
  readonly totalFounderHours: number;
  readonly founderHourlyRatePkr: number;
  readonly founderTimeCostPkr: number;
  readonly freeDiagnosticDirectCostPkr: number;
  readonly totalAcquisitionCostPkr: number;
  readonly cacPkr: number | null;
  readonly cacStatus: 'measured' | 'undefined_zero_customers';
  readonly ltvPkr: number | null;
  readonly ltvToCacRatio: number | null;
  readonly paybackMonths: number | null;
  readonly repeatabilityVerdict:
    | 'unproven_zero_wins'
    | 'unprofitable_cac_above_ltv'
    | 'watch_low_ltv_cac'
    | 'early_signal_small_sample'
    | 'promising_repeatable';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function safeRate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return round4(numerator / denominator);
}

export function computeChannelFunnelAndCac(
  rawInput: ChannelFunnelInput,
): ChannelFunnelResult {
  const input = ChannelFunnelInputSchema.parse(rawInput);
  const { stages } = input;

  const conversionRates = {
    replyRate: safeRate(stages.replied, stages.firstContact),
    callRate: safeRate(stages.callBooked, stages.replied),
    pilotRate: safeRate(stages.pilotStarted, stages.callBooked),
    payingRate: safeRate(stages.paying, stages.pilotStarted),
    overallRate: safeRate(stages.paying, stages.firstContact),
  };

  const transitions: ReadonlyArray<{
    readonly transition: BiggestDropSummary['transition'];
    readonly from: number;
    readonly to: number;
  }> = [
    {
      transition: 'firstContact->replied',
      from: stages.firstContact,
      to: stages.replied,
    },
    {
      transition: 'replied->callBooked',
      from: stages.replied,
      to: stages.callBooked,
    },
    {
      transition: 'callBooked->pilotStarted',
      from: stages.callBooked,
      to: stages.pilotStarted,
    },
    {
      transition: 'pilotStarted->paying',
      from: stages.pilotStarted,
      to: stages.paying,
    },
  ];

  let biggestDrop: BiggestDropSummary | null = null;
  for (const t of transitions) {
    if (t.from <= 0) continue;
    const droppedCount = t.from - t.to;
    if (droppedCount <= 0) continue;
    const dropRate = round4(droppedCount / t.from);
    if (
      !biggestDrop ||
      droppedCount > biggestDrop.droppedCount ||
      (droppedCount === biggestDrop.droppedCount &&
        dropRate > biggestDrop.dropRate)
    ) {
      biggestDrop = {
        transition: t.transition,
        droppedCount,
        dropRate,
      };
    }
  }

  const totalFounderHours = round2(
    input.founderHours + input.discoveryHours + input.partnerOnboardingHours,
  );
  const founderTimeCostPkr = round2(
    totalFounderHours * input.founderHourlyRatePkr,
  );
  const totalAcquisitionCostPkr = round2(
    input.directCashSpendPkr +
      founderTimeCostPkr +
      input.freeDiagnosticDirectCostPkr,
  );

  const cacStatus =
    stages.paying > 0 ? 'measured' : 'undefined_zero_customers';
  const cacPkr =
    stages.paying > 0 ? round2(totalAcquisitionCostPkr / stages.paying) : null;

  const ltvPkr =
    input.monthlyContributionIPkr !== undefined
      ? round2(input.monthlyContributionIPkr * input.ltvMonths)
      : null;

  const ltvToCacRatio =
    ltvPkr !== null && cacPkr !== null && cacPkr > 0
      ? round2(ltvPkr / cacPkr)
      : null;

  const paybackMonths =
    cacPkr !== null &&
    input.monthlyContributionIPkr !== undefined &&
    input.monthlyContributionIPkr > 0
      ? round2(cacPkr / input.monthlyContributionIPkr)
      : null;

  let repeatabilityVerdict: ChannelFunnelResult['repeatabilityVerdict'];
  if (stages.paying === 0) {
    repeatabilityVerdict = 'unproven_zero_wins';
  } else if (ltvToCacRatio !== null && ltvToCacRatio < 1) {
    repeatabilityVerdict = 'unprofitable_cac_above_ltv';
  } else if (ltvToCacRatio !== null && ltvToCacRatio < 3) {
    repeatabilityVerdict = 'watch_low_ltv_cac';
  } else if (stages.paying >= 3 && (ltvToCacRatio === null || ltvToCacRatio >= 3)) {
    repeatabilityVerdict = 'promising_repeatable';
  } else {
    repeatabilityVerdict = 'early_signal_small_sample';
  }

  return {
    channel: input.channel,
    stages,
    conversionRates,
    biggestDrop,
    directCashSpendPkr: round2(input.directCashSpendPkr),
    founderHours: round2(input.founderHours),
    discoveryHours: round2(input.discoveryHours),
    partnerOnboardingHours: round2(input.partnerOnboardingHours),
    totalFounderHours,
    founderHourlyRatePkr: round2(input.founderHourlyRatePkr),
    founderTimeCostPkr,
    freeDiagnosticDirectCostPkr: round2(input.freeDiagnosticDirectCostPkr),
    totalAcquisitionCostPkr,
    cacPkr,
    cacStatus,
    ltvPkr,
    ltvToCacRatio,
    paybackMonths,
    repeatabilityVerdict,
  };
}

/**
 * Step 41 Phase 3 (Q2 Option C): Two-Tier Partner Funnel Calculator.
 *
 * Separates Tier 1 (Partner Firm acquisition) from Tier 2 (End-Shop activation)
 * so one-to-many partner channels (e.g., 2 partners introducing 6-10 retail shops)
 * never mix units or trip single-tier monotonic guards, and counts full-loaded
 * founder hours (`discoveryHours + outreachHours + partnerOnboardingHours`).
 */
export const TwoTierPartnerFunnelInputSchema = z
  .object({
    channel: ChannelKeySchema.default('acca_partner_referrals'),
    tier1PartnerFirm: z
      .object({
        firmsContacted: z.number().int().nonnegative(),
        firmsReplied: z.number().int().nonnegative(),
        firmCallsCompleted: z.number().int().nonnegative(),
        partnersCommitted: z.number().int().nonnegative(),
      })
      .strict()
      .superRefine((t1, ctx) => {
        if (t1.firmsReplied > t1.firmsContacted) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['firmsReplied'],
            message: 'firmsReplied cannot exceed firmsContacted.',
          });
        }
        if (t1.firmCallsCompleted > t1.firmsReplied) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['firmCallsCompleted'],
            message: 'firmCallsCompleted cannot exceed firmsReplied.',
          });
        }
        if (t1.partnersCommitted > t1.firmCallsCompleted) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['partnersCommitted'],
            message: 'partnersCommitted cannot exceed firmCallsCompleted.',
          });
        }
      }),
    tier2EndShops: z
      .object({
        shopsIntroduced: z.number().int().nonnegative(),
        shopPilotsStarted: z.number().int().nonnegative(),
        shopsPaying: z.number().int().nonnegative(),
      })
      .strict()
      .superRefine((t2, ctx) => {
        if (t2.shopPilotsStarted > t2.shopsIntroduced) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['shopPilotsStarted'],
            message: 'shopPilotsStarted cannot exceed shopsIntroduced.',
          });
        }
        if (t2.shopsPaying > t2.shopPilotsStarted) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['shopsPaying'],
            message: 'shopsPaying cannot exceed shopPilotsStarted.',
          });
        }
      }),
    directCashSpendPkr: z.number().nonnegative(),
    discoveryHours: z.number().nonnegative().default(0),
    outreachHours: z.number().nonnegative(),
    partnerOnboardingHours: z.number().nonnegative().default(0),
    founderHourlyRatePkr: z
      .number()
      .positive()
      .default(LOCKED_FOUNDER_HOURLY_RATE_PKR),
    freeDiagnosticDirectCostPkr: z.number().nonnegative().default(0),
    monthlyContributionIPkr: z.number().positive().optional(),
    ltvMonths: z.number().int().positive().default(12),
  })
  .strict();
export type TwoTierPartnerFunnelInput = z.input<
  typeof TwoTierPartnerFunnelInputSchema
>;

export interface TwoTierPartnerFunnelResult {
  readonly channel: ChannelKey;
  readonly tier1PartnerFirm: {
    readonly firmsContacted: number;
    readonly firmsReplied: number;
    readonly firmCallsCompleted: number;
    readonly partnersCommitted: number;
    readonly firmReplyRate: number | null;
    readonly firmCallRate: number | null;
    readonly partnerCommitRate: number | null;
    readonly overallFirmCommitRate: number | null;
  };
  readonly tier2EndShops: {
    readonly shopsIntroduced: number;
    readonly shopPilotsStarted: number;
    readonly shopsPaying: number;
    readonly shopsPerCommittedPartner: number | null;
    readonly payingShopsPerCommittedPartner: number | null;
    readonly shopPilotRate: number | null;
    readonly shopPayingRate: number | null;
  };
  readonly discoveryHours: number;
  readonly outreachHours: number;
  readonly partnerOnboardingHours: number;
  readonly totalFounderHours: number;
  readonly founderHourlyRatePkr: number;
  readonly founderTimeCostPkr: number;
  readonly directCashSpendPkr: number;
  readonly freeDiagnosticDirectCostPkr: number;
  readonly totalAcquisitionCostPkr: number;
  readonly cacPerPartnerPkr: number | null;
  readonly cacPerPayingShopPkr: number | null;
  readonly cacStatus: 'measured' | 'undefined_zero_customers';
  readonly ltvPkr: number | null;
  readonly ltvToCacRatio: number | null;
  readonly paybackMonths: number | null;
  readonly repeatabilityVerdict: ChannelFunnelResult['repeatabilityVerdict'];
}

export function computeTwoTierPartnerFunnel(
  rawInput: TwoTierPartnerFunnelInput,
): TwoTierPartnerFunnelResult {
  const input = TwoTierPartnerFunnelInputSchema.parse(rawInput);
  const t1 = input.tier1PartnerFirm;
  const t2 = input.tier2EndShops;

  const totalFounderHours = round2(
    input.discoveryHours + input.outreachHours + input.partnerOnboardingHours,
  );
  const founderTimeCostPkr = round2(
    totalFounderHours * input.founderHourlyRatePkr,
  );
  const totalAcquisitionCostPkr = round2(
    input.directCashSpendPkr +
      founderTimeCostPkr +
      input.freeDiagnosticDirectCostPkr,
  );

  const cacPerPartnerPkr =
    t1.partnersCommitted > 0
      ? round2(totalAcquisitionCostPkr / t1.partnersCommitted)
      : null;
  const cacStatus =
    t2.shopsPaying > 0 ? 'measured' : 'undefined_zero_customers';
  const cacPerPayingShopPkr =
    t2.shopsPaying > 0
      ? round2(totalAcquisitionCostPkr / t2.shopsPaying)
      : null;

  const ltvPkr =
    input.monthlyContributionIPkr !== undefined
      ? round2(input.monthlyContributionIPkr * input.ltvMonths)
      : null;
  const ltvToCacRatio =
    ltvPkr !== null && cacPerPayingShopPkr !== null && cacPerPayingShopPkr > 0
      ? round2(ltvPkr / cacPerPayingShopPkr)
      : null;
  const paybackMonths =
    cacPerPayingShopPkr !== null &&
    input.monthlyContributionIPkr !== undefined &&
    input.monthlyContributionIPkr > 0
      ? round2(cacPerPayingShopPkr / input.monthlyContributionIPkr)
      : null;

  let repeatabilityVerdict: ChannelFunnelResult['repeatabilityVerdict'];
  if (t2.shopsPaying === 0) {
    repeatabilityVerdict = 'unproven_zero_wins';
  } else if (ltvToCacRatio !== null && ltvToCacRatio < 1) {
    repeatabilityVerdict = 'unprofitable_cac_above_ltv';
  } else if (ltvToCacRatio !== null && ltvToCacRatio < 3) {
    repeatabilityVerdict = 'watch_low_ltv_cac';
  } else if (
    t2.shopsPaying >= 3 &&
    (ltvToCacRatio === null || ltvToCacRatio >= 3)
  ) {
    repeatabilityVerdict = 'promising_repeatable';
  } else {
    repeatabilityVerdict = 'early_signal_small_sample';
  }

  return {
    channel: input.channel,
    tier1PartnerFirm: {
      ...t1,
      firmReplyRate: safeRate(t1.firmsReplied, t1.firmsContacted),
      firmCallRate: safeRate(t1.firmCallsCompleted, t1.firmsReplied),
      partnerCommitRate: safeRate(t1.partnersCommitted, t1.firmCallsCompleted),
      overallFirmCommitRate: safeRate(t1.partnersCommitted, t1.firmsContacted),
    },
    tier2EndShops: {
      ...t2,
      shopsPerCommittedPartner:
        t1.partnersCommitted > 0
          ? round2(t2.shopsIntroduced / t1.partnersCommitted)
          : null,
      payingShopsPerCommittedPartner:
        t1.partnersCommitted > 0
          ? round2(t2.shopsPaying / t1.partnersCommitted)
          : null,
      shopPilotRate: safeRate(t2.shopPilotsStarted, t2.shopsIntroduced),
      shopPayingRate: safeRate(t2.shopsPaying, t2.shopPilotsStarted),
    },
    discoveryHours: round2(input.discoveryHours),
    outreachHours: round2(input.outreachHours),
    partnerOnboardingHours: round2(input.partnerOnboardingHours),
    totalFounderHours,
    founderHourlyRatePkr: round2(input.founderHourlyRatePkr),
    founderTimeCostPkr,
    directCashSpendPkr: round2(input.directCashSpendPkr),
    freeDiagnosticDirectCostPkr: round2(input.freeDiagnosticDirectCostPkr),
    totalAcquisitionCostPkr,
    cacPerPartnerPkr,
    cacPerPayingShopPkr,
    cacStatus,
    ltvPkr,
    ltvToCacRatio,
    paybackMonths,
    repeatabilityVerdict,
  };
}
