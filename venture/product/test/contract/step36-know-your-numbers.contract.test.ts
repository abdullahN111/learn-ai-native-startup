/**
 * Step 36 Phase 1 — Failing-First Unit Economics Contract Tests (`test/contract/`).
 *
 * Proves at $0.00 cost against Node 24 + live Neon `dev` branch (zero new migrations: 001–012):
 * - ECON-CONTRIB-01: Contribution I & II per customer (anonymized orgId) and per worker from
 *   Option A `usage` rows, including deduplicated review_minutes across paired rows and an
 *   explicit Step 31 privacy-filter Container (`standard-1`) line item separated from general
 *   runtime.
 * - ECON-RLS-02: Real Neon Postgres `usage` seed + per-company Forced-RLS read
 *   (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', ...)`) proves zero
 *   cross-tenant leakage, aggregated output with zero customer names/PII, and exact math on a
 *   deterministic 4-shop synthetic monthly cohort (`org_synth_s36_shop01`..`04`).
 * - ECON-RECON-03: Provider-bill reconciliation reconciles `$0.00` dev-account actuals cleanly
 *   (`0%` variance) AND flags every `> 5%` variance on a realistic paid-pilot bill fixture,
 *   failing `overallOk` when a `> 5%` variance lacks an explanation and passing once explained.
 * - ECON-SENS-04: Sensitivity runner (`reports/sensitivity.ts`) sweeps review rate, model mix,
 *   and context length, proves human review time is the largest cost lever, computes exact
 *   50% (`cost / 0.5`) and 70% (`cost / 0.3`) price floors, and handles 0-customer actual CAC
 *   honestly (`null` / undefined) alongside pro-forma 6/12-month LTV & payback calculations.
 * - ECON-DOCS-05: Zero new SQL migrations beyond `012_step33_security_compliance.sql`,
 *   `tsconfig.json` includes `reports/` TypeScript sources, and `venture/docs/unit-economics.md` contains
 *   required provenance-labeled tables, biggest line, 50%/70% price floors, CAC/LTV/payback,
 *   and updated Business-Value Sheet with zero real customer names.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import {
  buildMonthlyContributionFromNeon,
  buildMonthlyContributionStatement,
  DEV_FREEZE_PLATFORM_COSTS,
  DEV_FREEZE_ZERO_BILLS,
  PAID_PILOT_PLATFORM_COSTS,
  reconcileProviderBills,
  seedStep36SyntheticCohort,
  STEP36_FX_PKR_PER_USD,
  STEP36_SYNTHETIC_ORG_IDS,
  STEP36_SYNTHETIC_REVENUE_PKR,
  SYNTHETIC_PAID_PILOT_BILL_FIXTURE,
  type ProviderBillInput,
} from '../../reports/contribution.js';
import {
  calculatePriceFloor,
  computeAcquisitionMetrics,
  computePriceFloors,
  runContributionSensitivity,
} from '../../reports/sensitivity.js';
import type { UsageRow } from '../../src/usage/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(productRoot, '../..');

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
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
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
}

function normalizeConnectionUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 36 Know Your Numbers — Unit Economics Contract & Neon Forced-RLS Suite', () => {
  it('ECON-CONTRIB-01: computes Contribution I & II with explicit Step 31 Container line and no review-minute double counting', () => {
    const sampleRows: UsageRow[] = [
      // Option A paired job: both model_call & deterministic_step share job_id & reviewMinutes = 25
      {
        usageId: 'usg_unit_01',
        orgId: 'org_synth_unit_a',
        jobId: 'job_close_01',
        correlationId: 'corr_step36unit0001',
        channel: 'workflow',
        callKind: 'model_call',
        workKind: 'start_close_tieout',
        model: 'gemini-3.5-flash-lite',
        tokensIn: 100_000,
        tokensOut: 20_000,
        // AI tokens: 0.1 * 0.30 + 0.02 * 2.50 = $0.080000; + $0.020000 runtime = $0.100000
        costUsd: 0.1,
        costPkr: 27.6,
        reviewMinutes: 25,
        acceptedOrCorrected: 'accepted',
        createdAt: '2026-11-28T10:00:00.000Z',
      },
      {
        usageId: 'usg_unit_02',
        orgId: 'org_synth_unit_a',
        jobId: 'job_close_01',
        correlationId: 'corr_step36unit0001',
        channel: 'workflow',
        callKind: 'deterministic_step',
        workKind: 'start_close_tieout',
        model: 'deterministic-code',
        tokensIn: 0,
        tokensOut: 0,
        costUsd: 0.01,
        costPkr: 2.76,
        reviewMinutes: 25, // Must NOT be double-counted for the same (orgId, jobId)
        acceptedOrCorrected: 'accepted',
        createdAt: '2026-11-28T10:00:01.000Z',
      },
      // Explicit Step 31 Privacy Filter Container invocation
      {
        usageId: 'usg_unit_03',
        orgId: 'org_synth_unit_a',
        jobId: 'job_privacy_01',
        correlationId: 'corr_step36unit0002',
        channel: 'worker',
        callKind: 'deterministic_step',
        workKind: 'privacy_filter_container',
        model: 'openai/privacy-filter-q4',
        tokensIn: 0,
        tokensOut: 0,
        costUsd: 0.012,
        costPkr: 3.312,
        reviewMinutes: null,
        acceptedOrCorrected: 'not_applicable',
        createdAt: '2026-11-28T10:05:00.000Z',
      },
    ];

    const statement = buildMonthlyContributionStatement({
      month: '2026-11',
      datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
      usageRows: sampleRows,
      revenueByOrgPkr: { org_synth_unit_a: 3500 },
      reviewerHourlyRatePkr: 2000,
      fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
      platformCosts: PAID_PILOT_PLATFORM_COSTS,
    });

    expect(statement.customers).toHaveLength(1);
    const c = statement.customers[0]!;
    expect(c.orgId).toBe('org_synth_unit_a');
    expect(c.distinctJobs).toBe(2);
    expect(c.reviewMinutes).toBe(25); // Deduplicated across Option A paired rows
    expect(c.reviewCostPkr).toBeCloseTo(833.33, 2);
    expect(c.modelCostPkr).toBeCloseTo(0.08 * 276, 2); // 22.08
    expect(c.runtimeCostPkr).toBeCloseTo(0.03 * 276, 2); // 8.28 (0.02 residual + 0.01 det)
    expect(c.privacyContainerCostPkr).toBeCloseTo(3.31, 2);
    expect(c.privacyFilterCalls).toBe(1);

    const expectedDirect = 22.08 + 8.28 + 3.312 + 833.3333;
    expect(c.totalDirectCostPkr).toBeCloseTo(expectedDirect, 1);
    expect(c.contribution1Pkr).toBeCloseTo(3500 - expectedDirect, 1);

    // Contribution II deducts full Paid-Pilot fixed platform bundle ($26 * 276 = PKR 7,176) across 1 shop
    expect(statement.platformCostsPkr.totalPkr).toBeCloseTo(26 * 276, 2);
    expect(c.allocatedPlatformCostPkr).toBeCloseTo(7176, 2);
    expect(c.contribution2Pkr).toBeCloseTo(c.contribution1Pkr - 7176, 1);

    // Worker breakdown includes explicit privacy_filter_container worker line
    const containerWorker = statement.workers.find(
      (w) => w.workerName === 'privacy_filter_container',
    );
    expect(containerWorker).toBeDefined();
    expect(containerWorker?.privacyContainerCostPkr).toBeCloseTo(3.31, 2);
  });

  it('ECON-RLS-02: queries real Neon usage rows per company under Forced RLS with zero cross-tenant leakage or customer names', async () => {
    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      max: 5,
      ssl: resolvePgSsl(dbUrl),
    });

    try {
      const seeded = await seedStep36SyntheticCohort(pool, '2026-11');
      expect(seeded.orgIds).toEqual(STEP36_SYNTHETIC_ORG_IDS);
      expect(seeded.rowsWritten).toBeGreaterThanOrEqual(40);

      // Query single tenant under Forced RLS — must NEVER return other synthetic shops
      const singleTenantStmt = await buildMonthlyContributionFromNeon(pool, {
        month: '2026-11',
        orgIds: ['org_synth_s36_shop01'],
        revenueByOrgPkr: { org_synth_s36_shop01: 3500 },
        reviewerHourlyRatePkr: 2000,
        fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
        platformCosts: DEV_FREEZE_PLATFORM_COSTS,
        datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
      });
      expect(singleTenantStmt.customers.map((c) => c.orgId)).toEqual([
        'org_synth_s36_shop01',
      ]);

      // Query all 4 synthetic shops under per-company Forced RLS
      const fullStmt = await buildMonthlyContributionFromNeon(pool, {
        month: '2026-11',
        orgIds: [...STEP36_SYNTHETIC_ORG_IDS],
        revenueByOrgPkr: STEP36_SYNTHETIC_REVENUE_PKR,
        reviewerHourlyRatePkr: 2000,
        fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
        platformCosts: PAID_PILOT_PLATFORM_COSTS,
        datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
      });

      expect(fullStmt.customers).toHaveLength(4);
      expect(fullStmt.totals.privacyContainerCostPkr).toBeGreaterThan(0);
      expect(fullStmt.totals.modelCostPkr).toBeGreaterThan(0);
      expect(fullStmt.totals.reviewCostPkr).toBeGreaterThan(0);

      // Shop 04 is Free Month-1 Diagnostic (PKR 0 revenue) → negative Contribution I clearly exposed
      const shop04 = fullStmt.customers.find(
        (c) => c.orgId === 'org_synth_s36_shop04',
      );
      expect(shop04?.revenuePkr).toBe(0);
      expect(shop04?.contribution1Pkr).toBeLessThan(0);

      // Shop 03 is messy high-review shop (52 min) → lower Contribution I than clean Shop 01
      const shop01 = fullStmt.customers.find(
        (c) => c.orgId === 'org_synth_s36_shop01',
      );
      const shop03 = fullStmt.customers.find(
        (c) => c.orgId === 'org_synth_s36_shop03',
      );
      expect(shop01!.contribution1Pkr).toBeGreaterThan(shop03!.contribution1Pkr);

      // Verify zero PII or real customer names in serialized aggregated statement
      const serialized = JSON.stringify(fullStmt);
      expect(serialized).not.toMatch(/@[a-z0-9.-]+\.[a-z]{2,}/i);
      expect(serialized).not.toMatch(/\+92\d{10}|03\d{9}/);
      expect(serialized).not.toMatch(/\d{5}-\d{7}-\d/);
    } finally {
      await pool.end();
    }
  });

  it('ECON-RECON-03: reconciles $0.00 dev-freeze bills cleanly and flags >5% variances unless explained', () => {
    // 1. Actual $0.00 dev-freeze bills vs $0.00 live spend
    const zeroRecon = reconcileProviderBills({
      statementByProviderUsd: {
        google_ai_studio: 0,
        anthropic: 0,
        cloudflare_workers_runtime: 0,
        cloudflare_containers_privacy_filter: 0,
        neon_postgres: 0,
      },
      bills: DEV_FREEZE_ZERO_BILLS,
      thresholdPct: 5,
    });
    expect(zeroRecon.overallOk).toBe(true);
    expect(zeroRecon.unexplainedCount).toBe(0);
    expect(zeroRecon.lines.every((l) => l.status === 'reconciled')).toBe(true);

    // 2. Unexplained >5% variance MUST fail overallOk
    const unexplainedBills: ProviderBillInput[] = [
      {
        provider: 'google_ai_studio',
        service: 'Gemini 3.5 Flash-Lite API',
        billUsd: 1.5,
      },
    ];
    const failRecon = reconcileProviderBills({
      statementByProviderUsd: { google_ai_studio: 1.0 },
      bills: unexplainedBills,
      thresholdPct: 5,
    });
    expect(failRecon.overallOk).toBe(false);
    expect(failRecon.unexplainedCount).toBe(1);
    expect(failRecon.lines[0]?.exceedsThreshold).toBe(true);
    expect(failRecon.lines[0]?.status).toBe('unexplained_variance');

    // 3. Synthetic paid-pilot bill fixture with explanations for every >5% difference passes
    const paidRecon = reconcileProviderBills({
      statementByProviderUsd: {
        google_ai_studio: 1.265807,
        anthropic: 0.216,
        cloudflare_workers_runtime: 0.3003,
        cloudflare_containers_privacy_filter: 0.071916,
        neon_postgres: 0.1617,
      },
      bills: SYNTHETIC_PAID_PILOT_BILL_FIXTURE,
      thresholdPct: 5,
    });
    expect(paidRecon.overallOk).toBe(true);
    expect(paidRecon.reconciledCount).toBe(1); // Anthropic +1.85% within 5%
    expect(paidRecon.explainedVarianceCount).toBe(4);
    expect(paidRecon.unexplainedCount).toBe(0);
  });

  it('ECON-SENS-04: runs sensitivity across review rate, model mix & context length, computes 50%/70% price floors, and handles 0-customer CAC honestly', () => {
    // Exact price floor math: cost / (1 - margin)
    expect(calculatePriceFloor(1000, 0.5)).toBeCloseTo(2000, 2);
    expect(calculatePriceFloor(1000, 0.7)).toBeCloseTo(3333.33, 2);
    expect(calculatePriceFloor(4, 0.6)).toBeCloseTo(10, 2);

    const sens = runContributionSensitivity({
      revenuePerShopPkr: 3500,
      baselineModelCostPkr: 90.36,
      baselineRuntimeCostPkr: 31.4,
      baselinePrivacyContainerCostPkr: 10.0,
      baselineReviewMinutes: 25,
      baselineReviewerHourlyRatePkr: 2000,
      baselineTokensIn: 450_000,
      baselineTokensOut: 90_000,
      allocatedPlatformCostPkr: 7176 / 4, // 4-shop Paid-Pilot allocation
      fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
    });

    expect(sens.reviewRateSweep.length).toBeGreaterThanOrEqual(4);
    expect(sens.modelMixSweep.length).toBeGreaterThanOrEqual(4);
    expect(sens.contextLengthSweep.length).toBeGreaterThanOrEqual(4);
    // Human review time must be the single biggest cost lever
    expect(sens.biggestCostLever.lever).toBe('review_rate');
    expect(sens.biggestCostLever.contribution1SwingPkr).toBeGreaterThan(
      sens.leverRanking.find((r) => r.lever === 'context_length')!
        .contribution1SwingPkr,
    );

    const floors = computePriceFloors({
      directCostPerShopPkr: 965.09,
      allocatedPlatformCostPerShopPkr: 7176 / 4,
    });
    expect(floors.contribution1.floor50PctPkr).toBeCloseTo(965.09 / 0.5, 2);
    expect(floors.contribution1.floor70PctPkr).toBeCloseTo(965.09 / 0.3, 2);
    expect(floors.contribution2.floor50PctPkr).toBeCloseTo(
      (965.09 + 1794) / 0.5,
      2,
    );
    expect(floors.contribution2.floor70PctPkr).toBeCloseTo(
      (965.09 + 1794) / 0.3,
      2,
    );

    // Strict actuals with 0 cleared paying customers → CAC & payback honestly null/undefined
    const actualZero = computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 0,
      customersWon: 0,
      monthlyContributionPerCustomerPkr: 2534.91,
      assumedLifetimeMonths: 12,
    });
    expect(actualZero.cacPkr).toBeNull();
    expect(actualZero.paybackMonths).toBeNull();
    expect(actualZero.status).toBe('undefined_zero_customers');

    // Pro-forma n = 1 scenario with founder time valued explicitly
    const proForma = computeAcquisitionMetrics({
      outreachCashSpendPkr: 0,
      founderOutreachHours: 14,
      founderHourlyOpportunityCostPkr: 1500,
      customersWon: 1,
      monthlyContributionPerCustomerPkr: 2534.91,
      assumedLifetimeMonths: 12,
    });
    expect(proForma.cacPkr).toBeCloseTo(21_000, 2);
    expect(proForma.ltvPkr).toBeCloseTo(2534.91 * 12, 1);
    expect(proForma.paybackMonths).toBeCloseTo(21_000 / 2534.91, 2);
  });

  it('ECON-DOCS-05: enforces zero new migrations beyond 012, strict tsconfig coverage, and complete unit-economics.md', () => {
    const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');
    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    expect(migrationFiles).toHaveLength(12);
    expect(migrationFiles[migrationFiles.length - 1]).toBe(
      '012_step33_security_compliance.sql',
    );

    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(productRoot, 'tsconfig.json'), 'utf8'),
    ) as { include?: string[] };
    expect(tsconfig.include).toContain('reports/**/*.ts');

    const docPath = path.join(repoRoot, 'venture', 'docs', 'unit-economics.md');
    expect(fs.existsSync(docPath)).toBe(true);
    const doc = fs.readFileSync(docPath, 'utf8');
    expect(doc).toContain('Synthetic Dev Statement');
    expect(doc).toContain('Contribution I');
    expect(doc).toContain('Contribution II');
    expect(doc).toContain('50%');
    expect(doc).toContain('70%');
    expect(doc).toContain('CAC');
    expect(doc).toContain('LTV');
    expect(doc).toContain('Payback');
    expect(doc).toContain('Business-Value Sheet');
    expect(doc).toContain('standard-1');
  });
});
