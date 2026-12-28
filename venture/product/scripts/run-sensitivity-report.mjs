/**
 * Step 36 CLI: Sensitivity Runner, 50%/70% Price Floors & CAC/LTV/Payback (`npm run report:sensitivity`).
 *
 * Runs at $0.00 against Neon `dev` (or ephemeral Postgres 16 in CI), reading the baseline paying
 * synthetic shop (`org_synth_s36_shop02`) under Forced RLS, then sweeping review rate, model mix,
 * and context length, computing 50%/70% price floors across shop counts, and printing strict actuals
 * alongside pro-forma CAC/LTV/payback scenarios. Zero PII, zero customer names.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import {
  buildMonthlyContributionFromNeon,
  PAID_PILOT_PLATFORM_COSTS,
  seedStep36SyntheticCohort,
  STEP36_FX_PKR_PER_USD,
  STEP36_SYNTHETIC_ORG_IDS,
  STEP36_SYNTHETIC_REVENUE_PKR,
} from '../.wrangler/step36-contribution.mjs';
import {
  computeAcquisitionMetrics,
  computePriceFloors,
  runContributionSensitivity,
} from '../.wrangler/step36-sensitivity.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL not found in env or venture/product/.dev.vars');
}

function normalizeUrlAndSsl(raw) {
  let normalized = raw;
  let ssl = true;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    normalized = parsed.toString();
    const isLoopback =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1';
    if (isLoopback && parsed.searchParams.get('sslmode')?.toLowerCase() === 'disable') {
      ssl = false;
    }
  } catch {
    // keep strict TLS default
  }
  return { normalized, ssl };
}

const month = '2026-11';
const { normalized, ssl } = normalizeUrlAndSsl(loadDatabaseUrl());
const pool = new Pool({ connectionString: normalized, max: 5, ssl });

try {
  await seedStep36SyntheticCohort(pool, month);
  const stmt = await buildMonthlyContributionFromNeon(pool, {
    month,
    orgIds: [...STEP36_SYNTHETIC_ORG_IDS],
    revenueByOrgPkr: STEP36_SYNTHETIC_REVENUE_PKR,
    reviewerHourlyRatePkr: 2000,
    fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
    platformCosts: PAID_PILOT_PLATFORM_COSTS,
    datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
  });

  const baselineShop = stmt.customers.find((c) => c.orgId === 'org_synth_s36_shop02');
  if (!baselineShop) {
    throw new Error('Baseline synthetic shop org_synth_s36_shop02 missing');
  }

  const sensitivity = runContributionSensitivity({
    revenuePerShopPkr: baselineShop.revenuePkr,
    baselineModelCostPkr: baselineShop.modelCostPkr,
    baselineRuntimeCostPkr: baselineShop.runtimeCostPkr,
    baselinePrivacyContainerCostPkr: baselineShop.privacyContainerCostPkr,
    baselineReviewMinutes: baselineShop.reviewMinutes,
    baselineReviewerHourlyRatePkr: 2000,
    baselineTokensIn: baselineShop.tokensIn,
    baselineTokensOut: baselineShop.tokensOut,
    allocatedPlatformCostPkr: stmt.platformCostsPkr.totalPkr / 4,
    fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
  });

  // Price floors across shop counts (Contribution I + Contribution II under Paid-Pilot $26/mo = PKR 7,176/mo)
  const paidPilotMonthlyPkr = stmt.platformCostsPkr.totalPkr;
  const priceFloorsByScale = [1, 2, 4, 10, 25].map((shopCount) => ({
    shopCount,
    allocatedPlatformPkr: Number((paidPilotMonthlyPkr / shopCount).toFixed(2)),
    ...computePriceFloors({
      directCostPerShopPkr: baselineShop.totalDirectCostPkr,
      allocatedPlatformCostPerShopPkr: paidPilotMonthlyPkr / shopCount,
    }),
  }));

  const trigger4CapDirectPkr = Number(
    (
      baselineShop.modelCostPkr +
      baselineShop.runtimeCostPkr +
      baselineShop.privacyContainerCostPkr +
      1200
    ).toFixed(2),
  );
  const priceFloorsTrigger4Cap = computePriceFloors({
    directCostPerShopPkr: trigger4CapDirectPkr,
    allocatedPlatformCostPerShopPkr: paidPilotMonthlyPkr / 10,
  });

  // Strict actuals (0 cleared paying customers) vs Pro-Forma n=1 PILOT-01 scenarios (6 & 12 mo)
  const monthlyContrib1 = baselineShop.contribution1Pkr;
  const acquisition = {
    strictActualZeroClearedPaying: computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 0,
      customersWon: 0,
      monthlyContributionPerCustomerPkr: monthlyContrib1,
      assumedLifetimeMonths: 12,
    }),
    proFormaCashOnly6Mo: computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 0,
      customersWon: 1,
      monthlyContributionPerCustomerPkr: monthlyContrib1,
      assumedLifetimeMonths: 6,
    }),
    proFormaCashOnly12Mo: computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 0,
      customersWon: 1,
      monthlyContributionPerCustomerPkr: monthlyContrib1,
      assumedLifetimeMonths: 12,
    }),
    proFormaWithFounderTime6Mo: computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 1500,
      customersWon: 1,
      monthlyContributionPerCustomerPkr: monthlyContrib1,
      assumedLifetimeMonths: 6,
    }),
    proFormaWithFounderTime12Mo: computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 1500,
      customersWon: 1,
      monthlyContributionPerCustomerPkr: monthlyContrib1,
      assumedLifetimeMonths: 12,
    }),
    proFormaWithFreeMonth1Diagnostic12Mo: computeAcquisitionMetrics({
      // Includes ~PKR 959 free Month-1 Diagnostic direct cost + 14h founder outreach @ PKR 1,500/h
      outreachCashSpendPkr: baselineShop.totalDirectCostPkr,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 1500,
      customersWon: 1,
      monthlyContributionPerCustomerPkr: monthlyContrib1,
      assumedLifetimeMonths: 12,
    }),
  };

  console.log(
    JSON.stringify(
      {
        datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
        baselineOrgId: baselineShop.orgId,
        sensitivity,
        priceFloorsByScale,
        priceFloorsTrigger4Cap,
        acquisition,
      },
      null,
      2,
    ),
  );
} finally {
  await pool.end();
}
