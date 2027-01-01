/**
 * Step 49 Phase 1 — Failing-First Financial Model, Fleet Pricing (37.6), Build-vs-Rent (37.7),
 * 3-Round Cap-Table Dilution & First Reference Worker (37.9) Contract Suite.
 *
 * Written BEFORE any Step 49 `reports/financial-model.ts`, `scripts/run-financial-model-report.mjs`,
 * `venture/docs/finance/*.md`, `package.json`, or `.github/workflows/ci.yml` edits exist.
 * Zero new SQL migrations (`019` remains latest).
 *
 * Proves at $0.00 cost on Node 24:
 * - FIN-CONTRACT-01: All 4 `venture/docs/finance/{fleet-and-price,plan,raising,reference-worker}.md`
 *   docs exist with zero PII/real personal bank details, explicit `measured`/`assumed` labels,
 *   honest `$0.00` freeze disclosure, and qualified legal/tax adviser disclaimers.
 * - FIN-CONTRACT-02: `reports/financial-model.ts` runs all 3 locked 12-month scenarios
 *   (`slow`, `expected`, `fast`) from labelled assumptions starting at honest `0` cleared paying
 *   shops and `PKR 250,000` assumed reserve, splits revenue across all 3 earning routes
 *   (Services, Recurring, Training & enablement), locks Segment C to `0` in `slow`/`expected`
 *   and `fast` Months 1–8, applies Backup ACCA `PKR 25,000/mo` reserve from Month 4 (or `>= 10`
 *   active closes) and conditional Month 7+ `PKR 40,000/mo` founder draw + separate `PKR 1,500/hr`
 *   opportunity-cost memo, and computes exact break-even volume and runway (zero `NaN`/`Infinity`).
 * - FIN-CONTRACT-03: `reports/financial-model.ts` models Ledger Desk's worker fleet (customer +
 *   internal ops/GTM workers) per 37.6, proves fixed costs spread monotonically as active shops
 *   grow (`1 -> 4 -> 10 -> 25 -> 50 -> 100`), and computes exact `50%` and `70%` target-margin
 *   fleet price floors.
 * - FIN-CONTRACT-04: `reports/financial-model.ts` models 37.7 Build (CF Workers + Pi Durable +
 *   Neon + `6 hrs/mo @ PKR 1,500/hr` solo maintenance) vs. Rent (Claude Managed Agents / hosted
 *   runtime) using `venture/docs/foundation-memo.md` rates and proves honest maintenance-included
 *   crossover math.
 * - FIN-CONTRACT-05: `reports/financial-model.ts` simulates the locked 3-round cap table
 *   (Pre-Seed `$1.5M` pre / `$250k` raise / `10%` pre-money option pool -> Seed `$6M` pre / `$1M`
 *   raise -> Series A `$20M` pre / `$4M` raise), conserves `100.00%` ownership after every round,
 *   and explicitly flags where Round 1 dilution exceeds the founder's `15%–20%` NOTES.md ceiling.
 * - FIN-CONTRACT-06: Zero new SQL migrations (`019_step47_enterprise_sso_and_sandbox.sql` remains
 *   latest) and `reports/financial-model.ts` + `tsconfig.json` `reports/` coverage exist.
 * - FIN-CONTRACT-07: One-shot runner (`report:financial-model` +
 *   `scripts/run-financial-model-report.mjs`) and blocking CI wiring in `.github/workflows/ci.yml`
 *   exist for Step 49.
 *
 * PRIVACY RAIL: 100% synthetic/assumed planning inputs, zero PII, zero real personal bank data,
 * zero real company names, zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const repoRoot = path.resolve(ventureRoot, '..');
const financeDocsDir = path.join(ventureRoot, 'docs', 'finance');
const modelReportPath = path.join(productRoot, 'reports', 'financial-model.ts');
const runnerScriptPath = path.join(
  productRoot,
  'scripts',
  'run-financial-model-report.mjs',
);
const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');

const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const IBAN_RE = /\bPK\d{2}[A-Z]{4}\d{16}\b/;
const REAL_EMAIL_RE =
  /[A-Z0-9._%+-]+@(?!synth\.ledgerdesk\.test\b|sandbox\.ledgerdesk\.test\b|example\.com\b)[A-Z0-9.-]+\.[A-Z]{2,}/i;

type ProvenanceLabel = 'measured' | 'assumed' | 'guessed' | 'synthetic';

interface LabelledAssumption {
  readonly key: string;
  readonly value: number | string;
  readonly unit: string;
  readonly label: ProvenanceLabel;
  readonly source: string;
}

interface MonthlyCashRow {
  readonly month: number;
  readonly activeStarterShops: number;
  readonly activeGrowthShops: number;
  readonly activePracticeWholesaleCloses: number;
  readonly activeLivePractices: number;
  readonly activeSegmentCSmes: number;
  readonly totalActiveCloses: number;
  readonly servicesRevenuePkr: number;
  readonly recurringRevenuePkr: number;
  readonly trainingEnablementRevenuePkr: number;
  readonly totalRevenuePkr: number;
  readonly totalDirectCostPkr: number;
  readonly contributionPkr: number;
  readonly fixedPlatformPkr: number;
  readonly fixedComplianceToolsPkr: number;
  readonly fixedBackupAccaReservePkr: number;
  readonly founderCashDrawPkr: number;
  readonly totalFixedCostPkr: number;
  readonly founderOpportunityCostMemoPkr: number;
  readonly netCashFlowPkr: number;
  readonly startingCashPkr: number;
  readonly endingCashPkr: number;
  readonly breakEvenClosesAtMix: number | null;
  readonly runwayMonths: number | null;
  readonly runwayStatus: 'self_sustaining' | 'finite' | 'exhausted';
}

interface ScenarioSummary {
  readonly scenario: 'slow' | 'expected' | 'fast';
  readonly startingCashPkr: number;
  readonly months: ReadonlyArray<MonthlyCashRow>;
  readonly totalRevenue12mPkr: number;
  readonly totalServicesRevenue12mPkr: number;
  readonly totalRecurringRevenue12mPkr: number;
  readonly totalTrainingRevenue12mPkr: number;
  readonly totalContribution12mPkr: number;
  readonly totalFixedCost12mPkr: number;
  readonly endingCashMonth12Pkr: number;
  readonly lowestCashPkr: number;
  readonly lowestCashMonth: number;
  readonly firstBreakEvenMonth: number | null;
  readonly month12RunwayMonths: number | null;
  readonly month12RunwayStatus: 'self_sustaining' | 'finite' | 'exhausted';
  readonly reachesBreakEvenWithinRunway: boolean;
}

interface FleetVolumePoint {
  readonly activeShops: number;
  readonly directCostPerShopPkr: number;
  readonly allocatedFixedCostPerShopPkr: number;
  readonly totalCostPerShopPkr: number;
  readonly priceFloor50PctPkr: number;
  readonly priceFloor70PctPkr: number;
}

interface BuildVsRentPoint {
  readonly activeShops: number;
  readonly buildMonthlyCostPkr: number;
  readonly rentMonthlyCostPkr: number;
  readonly buildMaintenanceCostPkr: number;
  readonly rentMaintenanceCostPkr: number;
  readonly buildMinusRentPkr: number;
  readonly cheaperOption: 'build' | 'rent' | 'tie';
}

interface BuildVsRentAnalysis {
  readonly maintenanceHoursBuildPerMonth: number;
  readonly maintenanceHoursRentPerMonth: number;
  readonly founderHourlyRatePkr: number;
  readonly points: ReadonlyArray<BuildVsRentPoint>;
  readonly crossoverShops: number | null;
  readonly verdict: 'build' | 'rent';
}

interface CapTableOwnerRow {
  readonly holder: string;
  readonly shares: number;
  readonly ownershipPct: number;
}

interface RoundSnapshot {
  readonly roundName: string;
  readonly preMoneyUsd: number;
  readonly amountRaisedUsd: number;
  readonly postMoneyUsd: number;
  readonly optionPoolTargetPct: number;
  readonly sharePriceUsd: number;
  readonly totalSharesPost: number;
  readonly founderOwnershipPct: number;
  readonly founderDilutionThisRoundPct: number;
  readonly cumulativeFounderDilutionPct: number;
  readonly holders: ReadonlyArray<CapTableOwnerRow>;
}

interface DilutionSimulationResult {
  readonly optionPoolBasis:
    | 'post_money_target_from_pre_money'
    | 'percent_of_pre_money';
  readonly preRound1: ReadonlyArray<CapTableOwnerRow>;
  readonly rounds: ReadonlyArray<RoundSnapshot>;
  readonly maxAcceptableRound1DilutionPct: number;
  readonly round1DilutionPct: number;
  readonly exceedsFounderMaxRound1Dilution: boolean;
}

interface FinancialModelModule {
  readonly LEDGER_DESK_ASSUMPTIONS: ReadonlyArray<LabelledAssumption>;
  readonly LEDGER_DESK_WORKER_FLEET: ReadonlyArray<{
    readonly workerId: string;
    readonly surface: 'customer_facing' | 'internal_ops' | 'internal_gtm';
    readonly runtime: string;
  }>;
  readonly computeBreakEvenVolume: (
    fixedCostsPkr: number,
    contributionPerUnitPkr: number,
  ) => number | null;
  readonly computeRunwayMonths: (
    cashPkr: number,
    monthlyNetCashFlowPkr: number,
  ) => {
    readonly months: number | null;
    readonly status: 'self_sustaining' | 'finite' | 'exhausted';
  };
  readonly runAllScenarios: () => {
    readonly slow: ScenarioSummary;
    readonly expected: ScenarioSummary;
    readonly fast: ScenarioSummary;
  };
  readonly runPhase3StressTests: () => {
    readonly expectedZeroRoute2And3: ScenarioSummary;
    readonly slowWithBurnCut: ScenarioSummary;
    readonly zeroSegmentBWithBurnCut: ScenarioSummary;
  };
  readonly computeFleetUnitEconomics: (
    volumes: ReadonlyArray<number>,
  ) => ReadonlyArray<FleetVolumePoint>;
  readonly computeBuildVsRentComparison: (
    volumes: ReadonlyArray<number>,
  ) => BuildVsRentAnalysis;
  readonly simulateDefaultLedgerDeskRounds: (params?: {
    readonly optionPoolBasis?:
      | 'post_money_target_from_pre_money'
      | 'percent_of_pre_money';
    readonly maxAcceptableRound1DilutionPct?: number;
  }) => DilutionSimulationResult;
  readonly simulateStage2ProofValuedRounds: () => DilutionSimulationResult;
}

describe('Step 49: The Financial Model — 12-Month Model, Fleet Price, Build-vs-Rent, Dilution & Reference Worker Contract Suite', () => {
  it('FIN-CONTRACT-01: all 4 venture/docs/finance/*.md docs exist with zero PII, labelled assumptions, honest freeze disclosure, and adviser boundaries', () => {
    const requiredDocs = [
      path.join(financeDocsDir, 'fleet-and-price.md'),
      path.join(financeDocsDir, 'plan.md'),
      path.join(financeDocsDir, 'raising.md'),
      path.join(financeDocsDir, 'reference-worker.md'),
    ];

    for (const docPath of requiredDocs) {
      expect(fs.existsSync(docPath), `Missing finance doc: ${docPath}`).toBe(
        true,
      );
      const body = fs.readFileSync(docPath, 'utf8');
      expect(body.length).toBeGreaterThan(600);
      expect(PHONE_RE.test(body), `Phone PII in ${docPath}`).toBe(false);
      expect(CNIC_RE.test(body), `CNIC PII in ${docPath}`).toBe(false);
      expect(IBAN_RE.test(body), `IBAN PII in ${docPath}`).toBe(false);
      expect(REAL_EMAIL_RE.test(body), `Real email PII in ${docPath}`).toBe(
        false,
      );
    }

    const fleetMd = fs.readFileSync(requiredDocs[0]!, 'utf8');
    expect(fleetMd).toMatch(/37\.6/);
    expect(fleetMd).toMatch(/37\.7/);
    expect(fleetMd).toMatch(/Pi Durable/);
    expect(fleetMd).toMatch(/Claude Managed Agents/);
    expect(fleetMd).toMatch(/6\s*hrs\/mo/i);
    expect(fleetMd).toMatch(/PKR 1,500/);
    expect(fleetMd).toMatch(/measured/i);
    expect(fleetMd).toMatch(/assumed/i);

    const planMd = fs.readFileSync(requiredDocs[1]!, 'utf8');
    expect(planMd).toMatch(/slow/i);
    expect(planMd).toMatch(/expected/i);
    expect(planMd).toMatch(/fast/i);
    expect(planMd).toMatch(/Services/);
    expect(planMd).toMatch(/Recurring/);
    expect(planMd).toMatch(/Training/);
    expect(planMd).toMatch(/Bootstrap/i);
    expect(planMd).toMatch(/PKR 250,000/);
    expect(planMd).toMatch(/PKR 7,176/);
    expect(planMd).toMatch(/PKR 15,000/);
    expect(planMd).toMatch(/PKR 25,000/);
    expect(planMd).toMatch(/PKR 40,000/);
    expect(planMd).toMatch(/PKR 0/);

    const raisingMd = fs.readFileSync(requiredDocs[2]!, 'utf8');
    expect(raisingMd).toMatch(/Stage 2/);
    expect(raisingMd).toMatch(/18\s*months/i);
    expect(raisingMd).toMatch(/15%.*20%|15–20%|15%-20%/);
    expect(raisingMd).toMatch(/1\.5M|1,500,000/);
    expect(raisingMd).toMatch(/250k|250,000/i);
    expect(raisingMd).toMatch(/10%/);
    expect(raisingMd).toMatch(/6M|6,000,000/);
    expect(raisingMd).toMatch(/20M|20,000,000/);
    expect(raisingMd).toMatch(/4M|4,000,000/);
    expect(raisingMd).toMatch(/qualified/i);
    expect(raisingMd).toMatch(/lawyer|adviser/i);
    expect(raisingMd).toMatch(/NOTES\.md/);

    const refWorkerMd = fs.readFileSync(requiredDocs[3]!, 'utf8');
    expect(refWorkerMd).toMatch(/First Reference Worker/);
    expect(refWorkerMd).toMatch(/37\.9/);
    expect(refWorkerMd).toMatch(/Pi Durable/);
    expect(refWorkerMd).toMatch(/MCP/);
    expect(refWorkerMd).toMatch(/KSoR/);
    expect(refWorkerMd).toMatch(/SSoR/);
    expect(refWorkerMd).toMatch(/DSoR/);
    expect(refWorkerMd).toMatch(/REM-01/);
    expect(refWorkerMd).toMatch(/REM-03/);
    expect(refWorkerMd).toMatch(/REM-04/);
    expect(refWorkerMd).toMatch(/ops_backup_delegate/);
  });

  it('FIN-CONTRACT-02: 12-month slow/expected/fast model enforces labelled assumptions, 3 earning routes, Segment C lock, conditional draw, Backup ACCA reserve, break-even and runway math', async () => {
    expect(
      fs.existsSync(modelReportPath),
      'Missing reports/financial-model.ts',
    ).toBe(true);

    const mod = (await import(
      pathToFileURL(modelReportPath).href
    )) as FinancialModelModule;

    // Every assumption is explicitly labelled
    expect(mod.LEDGER_DESK_ASSUMPTIONS.length).toBeGreaterThanOrEqual(12);
    for (const a of mod.LEDGER_DESK_ASSUMPTIONS) {
      expect(['measured', 'assumed', 'guessed', 'synthetic']).toContain(
        a.label,
      );
      expect(a.source.trim().length).toBeGreaterThan(3);
    }

    // Pure break-even & runway edge-case math
    expect(mod.computeBreakEvenVolume(9000, 6)).toBe(1500);
    expect(mod.computeBreakEvenVolume(47176, 2290.71)).toBe(21);
    expect(mod.computeBreakEvenVolume(47176, 0)).toBeNull();
    expect(mod.computeBreakEvenVolume(47176, -100)).toBeNull();

    expect(mod.computeRunwayMonths(120000, -15000)).toEqual({
      months: 8,
      status: 'finite',
    });
    expect(mod.computeRunwayMonths(250000, 5000)).toEqual({
      months: null,
      status: 'self_sustaining',
    });
    expect(mod.computeRunwayMonths(0, -10000)).toEqual({
      months: 0,
      status: 'exhausted',
    });

    const all = mod.runAllScenarios();
    for (const key of ['slow', 'expected', 'fast'] as const) {
      const s = all[key];
      expect(s.startingCashPkr).toBe(250_000);
      expect(s.months).toHaveLength(12);

      let runningCash = s.startingCashPkr;
      let prevTotalCloses = 0;
      for (const m of s.months) {
        expect(m.startingCashPkr).toBeCloseTo(runningCash, 2);
        expect(m.totalRevenuePkr).toBeCloseTo(
          m.servicesRevenuePkr +
            m.recurringRevenuePkr +
            m.trainingEnablementRevenuePkr,
          2,
        );
        expect(m.contributionPkr).toBeCloseTo(
          m.totalRevenuePkr - m.totalDirectCostPkr,
          2,
        );
        expect(m.fixedPlatformPkr).toBeCloseTo(7_176, 2);
        expect(m.fixedComplianceToolsPkr).toBeCloseTo(15_000, 2);
        expect(m.totalFixedCostPkr).toBeCloseTo(
          m.fixedPlatformPkr +
            m.fixedComplianceToolsPkr +
            m.fixedBackupAccaReservePkr +
            m.founderCashDrawPkr,
          2,
        );
        expect(m.netCashFlowPkr).toBeCloseTo(
          m.contributionPkr - m.totalFixedCostPkr,
          2,
        );
        expect(m.endingCashPkr).toBeCloseTo(
          m.startingCashPkr + m.netCashFlowPkr,
          2,
        );
        expect(Number.isFinite(m.endingCashPkr)).toBe(true);
        expect(m.founderOpportunityCostMemoPkr).toBeGreaterThan(0);

        // Phase 3 Q1–Q2 strictly volume-gated Backup ACCA Stage B rule (zero calendar trigger)
        const directCloses = m.activeStarterShops + m.activeGrowthShops;
        const meetsStageB =
          m.totalActiveCloses >= 10 ||
          directCloses >= 6 ||
          (prevTotalCloses >= 8 && m.totalActiveCloses >= 8);
        if (meetsStageB) {
          expect(m.fixedBackupAccaReservePkr).toBe(25_000);
        } else {
          expect(m.fixedBackupAccaReservePkr).toBe(0);
        }

        // Founder cash draw rule: PKR 0 in Months 1–6; conditional PKR 40,000 in Months 7–12
        if (m.month <= 6) {
          expect(m.founderCashDrawPkr).toBe(0);
        } else {
          const nonDrawFixed =
            m.fixedPlatformPkr +
            m.fixedComplianceToolsPkr +
            m.fixedBackupAccaReservePkr;
          if (m.contributionPkr - nonDrawFixed >= 40_000) {
            expect(m.founderCashDrawPkr).toBe(40_000);
          } else {
            expect(m.founderCashDrawPkr).toBe(0);
          }
        }

        runningCash = m.endingCashPkr;
        prevTotalCloses = m.totalActiveCloses;
      }
    }

    // Segment C lock: 0 in slow and expected; 0 in fast Months 1–8; 1..3 in fast Months 9–12
    expect(all.slow.months.every((m) => m.activeSegmentCSmes === 0)).toBe(true);
    expect(all.expected.months.every((m) => m.activeSegmentCSmes === 0)).toBe(
      true,
    );
    expect(
      all.fast.months.slice(0, 8).every((m) => m.activeSegmentCSmes === 0),
    ).toBe(true);
    expect(
      all.fast.months
        .slice(8)
        .some((m) => m.activeSegmentCSmes >= 1 && m.activeSegmentCSmes <= 3),
    ).toBe(true);

    // Three earning routes timing locks
    expect(all.slow.totalTrainingRevenue12mPkr).toBe(0);
    expect(
      all.slow.months.slice(0, 6).every((m) => m.recurringRevenuePkr === 0),
    ).toBe(true);
    expect(all.slow.totalRecurringRevenue12mPkr).toBeGreaterThan(0);

    expect(
      all.expected.months.slice(0, 3).every((m) => m.recurringRevenuePkr === 0),
    ).toBe(true);
    expect(all.expected.totalRecurringRevenue12mPkr).toBeGreaterThan(0);
    expect(
      all.expected.months
        .slice(0, 6)
        .every((m) => m.trainingEnablementRevenuePkr === 0),
    ).toBe(true);
    expect(all.expected.totalTrainingRevenue12mPkr).toBeGreaterThan(0);
    for (const m of [...all.expected.months, ...all.fast.months]) {
      if (m.trainingEnablementRevenuePkr > 0) {
        expect(m.activeLivePractices).toBeGreaterThanOrEqual(3);
      }
    }

    // Scenario monotonicity
    expect(all.slow.totalRevenue12mPkr).toBeLessThan(
      all.expected.totalRevenue12mPkr,
    );
    expect(all.expected.totalRevenue12mPkr).toBeLessThan(
      all.fast.totalRevenue12mPkr,
    );
    expect(all.slow.endingCashMonth12Pkr).toBeLessThanOrEqual(
      all.expected.endingCashMonth12Pkr,
    );
    expect(all.expected.endingCashMonth12Pkr).toBeLessThanOrEqual(
      all.fast.endingCashMonth12Pkr,
    );
  });

  it('FIN-CONTRACT-03: 37.6 fleet pricing models customer + internal workers and proves fixed-cost spreading & 50%/70% price floors', async () => {
    expect(
      fs.existsSync(modelReportPath),
      'Missing reports/financial-model.ts',
    ).toBe(true);

    const mod = (await import(
      pathToFileURL(modelReportPath).href
    )) as FinancialModelModule;

    expect(mod.LEDGER_DESK_WORKER_FLEET.length).toBeGreaterThanOrEqual(6);
    const surfaces = new Set(mod.LEDGER_DESK_WORKER_FLEET.map((w) => w.surface));
    expect(surfaces.has('customer_facing')).toBe(true);
    expect(surfaces.has('internal_ops')).toBe(true);
    expect(surfaces.has('internal_gtm')).toBe(true);

    const curve = mod.computeFleetUnitEconomics([1, 4, 10, 25, 50, 100]);
    expect(curve).toHaveLength(6);

    for (let i = 0; i < curve.length; i++) {
      const pt = curve[i]!;
      expect(pt.totalCostPerShopPkr).toBeCloseTo(
        pt.directCostPerShopPkr + pt.allocatedFixedCostPerShopPkr,
        2,
      );
      expect(pt.priceFloor50PctPkr).toBeCloseTo(pt.totalCostPerShopPkr / 0.5, 1);
      expect(pt.priceFloor70PctPkr).toBeCloseTo(pt.totalCostPerShopPkr / 0.3, 1);
      if (i > 0) {
        expect(pt.allocatedFixedCostPerShopPkr).toBeLessThan(
          curve[i - 1]!.allocatedFixedCostPerShopPkr,
        );
        expect(pt.totalCostPerShopPkr).toBeLessThan(
          curve[i - 1]!.totalCostPerShopPkr,
        );
      }
    }
  });

  it('FIN-CONTRACT-04: 37.7 build-vs-rent analysis explicitly includes 6 hrs/mo solo maintenance @ PKR 1,500/hr and calculates crossover honestly', async () => {
    expect(
      fs.existsSync(modelReportPath),
      'Missing reports/financial-model.ts',
    ).toBe(true);

    const mod = (await import(
      pathToFileURL(modelReportPath).href
    )) as FinancialModelModule;

    const bvr = mod.computeBuildVsRentComparison([1, 4, 10, 25, 50, 100, 250]);
    expect(bvr.maintenanceHoursBuildPerMonth).toBe(6);
    expect(bvr.founderHourlyRatePkr).toBe(1_500);
    expect(bvr.points).toHaveLength(7);

    for (const pt of bvr.points) {
      expect(pt.buildMaintenanceCostPkr).toBeCloseTo(9_000, 2);
      expect(pt.buildMonthlyCostPkr).toBeGreaterThan(pt.buildMaintenanceCostPkr);
      expect(pt.buildMinusRentPkr).toBeCloseTo(
        pt.buildMonthlyCostPkr - pt.rentMonthlyCostPkr,
        2,
      );
    }

    expect(['build', 'rent']).toContain(bvr.verdict);
    if (bvr.crossoverShops !== null) {
      expect(bvr.crossoverShops).toBeGreaterThan(0);
    }
  });

  it('FIN-CONTRACT-05: 3-round cap-table dilution engine conserves 100% ownership across Pre-Seed, Seed and Series A and detects disagreement with founder 15%–20% Round 1 cap', async () => {
    expect(
      fs.existsSync(modelReportPath),
      'Missing reports/financial-model.ts',
    ).toBe(true);

    const mod = (await import(
      pathToFileURL(modelReportPath).href
    )) as FinancialModelModule;

    // Default standard VC term-sheet pre-money option pool (10% post-money target carved from pre-money)
    const simPostTarget = mod.simulateDefaultLedgerDeskRounds({
      optionPoolBasis: 'post_money_target_from_pre_money',
      maxAcceptableRound1DilutionPct: 20,
    });

    expect(simPostTarget.preRound1.find((h) => h.holder === 'Founder')?.ownershipPct).toBeCloseTo(100, 4);
    expect(simPostTarget.rounds).toHaveLength(3);

    const [r1, r2, r3] = simPostTarget.rounds;
    expect(r1!.postMoneyUsd).toBe(1_750_000);
    expect(r2!.postMoneyUsd).toBe(7_000_000);
    expect(r3!.postMoneyUsd).toBe(24_000_000);

    // Exact ownership checks under standard option-pool shuffle:
    // Round 1: Investor = 250k/1750k = 14.2857%, Pool = 10.00%, Founder = 75.7143% (24.2857% dilution > 20%)
    expect(r1!.founderOwnershipPct).toBeCloseTo(75.71, 2);
    expect(r1!.founderDilutionThisRoundPct).toBeCloseTo(24.29, 2);
    expect(simPostTarget.exceedsFounderMaxRound1Dilution).toBe(true);

    // Round 2 ($6M pre / $1M raise -> 6/7 retention): Founder = 64.90%
    expect(r2!.founderOwnershipPct).toBeCloseTo(64.9, 2);
    // Round 3 ($20M pre / $4M raise -> 20/24 retention): Founder = 54.08%
    expect(r3!.founderOwnershipPct).toBeCloseTo(54.08, 2);

    // Conservation of 100.00% ownership in every round
    for (const round of simPostTarget.rounds) {
      const totalPct = round.holders.reduce((acc, h) => acc + h.ownershipPct, 0);
      expect(totalPct).toBeCloseTo(100, 2);
      const totalShares = round.holders.reduce((acc, h) => acc + h.shares, 0);
      expect(totalShares).toBe(round.totalSharesPost);
    }

    // Sensitivity check: 10% of pre-money before new money also dilutes founder > 20% (22.86%)
    const simPrePct = mod.simulateDefaultLedgerDeskRounds({
      optionPoolBasis: 'percent_of_pre_money',
      maxAcceptableRound1DilutionPct: 20,
    });
    expect(simPrePct.rounds[0]!.founderOwnershipPct).toBeCloseTo(77.14, 2);
    expect(simPrePct.round1DilutionPct).toBeCloseTo(22.86, 2);
    expect(simPrePct.exceedsFounderMaxRound1Dilution).toBe(true);
  });

  it('FIN-CONTRACT-06: additive REM-04 migration 020_step49_rem04_owner_mfa.sql exists cleanly after 019 and financial-model.ts lives under reports/', () => {
    const migrations = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    expect(migrations).toContain('019_step47_enterprise_sso_and_sandbox.sql');
    expect(migrations[migrations.length - 1]).toBe(
      '020_step49_rem04_owner_mfa.sql',
    );
    expect(
      fs.existsSync(modelReportPath),
      'Missing venture/product/reports/financial-model.ts',
    ).toBe(true);

    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(productRoot, 'tsconfig.json'), 'utf8'),
    ) as { include?: string[] };
    expect(
      (tsconfig.include ?? []).some((inc) => inc.includes('reports')),
      'tsconfig.json must include reports/',
    ).toBe(true);
  });

  it('FIN-CONTRACT-07: one-shot report:financial-model runner and blocking CI wiring exist for Step 49', () => {
    expect(
      fs.existsSync(runnerScriptPath),
      'Missing venture/product/scripts/run-financial-model-report.mjs',
    ).toBe(true);

    const pkg = JSON.parse(
      fs.readFileSync(path.join(productRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.['report:financial-model']).toBeTruthy();

    const ciYml = fs.readFileSync(
      path.join(repoRoot, '.github', 'workflows', 'ci.yml'),
      'utf8',
    );
    expect(ciYml).toMatch(/report:financial-model/);
  });

  it('FIN-CONTRACT-08 (Phase 3 Option C & Readiness): enforces volume-gated Stage A/B Backup ACCA, PKR 100k burn-cut stress tests, $2.5M proof-valued Round 1 dilution <= 20%, PILOT-01 PKR 3,500 baseline, and decoupled static status page', async () => {
    const mod = (await import(
      pathToFileURL(modelReportPath).href
    )) as FinancialModelModule;

    // Q1: Volume-gated Backup ACCA lifts slow Month-12 cash from -641.18 to +74,358.82
    const all = mod.runAllScenarios();
    expect(all.slow.months[3]!.fixedBackupAccaReservePkr).toBe(0);
    expect(all.slow.months[4]!.fixedBackupAccaReservePkr).toBe(0);
    expect(all.slow.months[5]!.fixedBackupAccaReservePkr).toBe(0);
    expect(all.slow.months[6]!.fixedBackupAccaReservePkr).toBe(25_000);
    expect(all.slow.endingCashMonth12Pkr).toBeCloseTo(74_358.82, 2);

    // Q2: Stress tests prove Services-only expected survival and Zero-Segment-B burn-cut solvency
    const stress = mod.runPhase3StressTests();
    expect(stress.expectedZeroRoute2And3.reachesBreakEvenWithinRunway).toBe(true);
    expect(stress.expectedZeroRoute2And3.firstBreakEvenMonth).toBe(7);
    expect(stress.expectedZeroRoute2And3.endingCashMonth12Pkr).toBeGreaterThan(250_000);

    expect(stress.slowWithBurnCut.endingCashMonth12Pkr).toBeGreaterThan(100_000);
    expect(stress.zeroSegmentBWithBurnCut.endingCashMonth12Pkr).toBeGreaterThan(200_000);
    expect(stress.zeroSegmentBWithBurnCut.months[11]!.netCashFlowPkr).toBeGreaterThan(0);

    // Q3: Proof-valued $2.5M pre-money Round 1 resolves 24.29% > 20% contradiction cleanly
    const proofValued = mod.simulateStage2ProofValuedRounds();
    expect(proofValued.round1DilutionPct).toBeCloseTo(19.09, 2);
    expect(proofValued.exceedsFounderMaxRound1Dilution).toBe(false);

    // Readiness checks: founders.md Stage A/B split, PILOT-01 PKR 3,500 cleared, decoupled status page
    const foundersMd = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'founders.md'),
      'utf8',
    );
    expect(foundersMd).toMatch(/Stage A/);
    expect(foundersMd).toMatch(/Stage B/);

    const pilotMd = fs.readFileSync(
      path.join(ventureRoot, 'evidence', 'pilot-commitments.md'),
      'utf8',
    );
    expect(pilotMd).toMatch(/1` cleared paying shop|1 cleared paying shop/);
    expect(pilotMd).toMatch(/PKR 3,500/);

    const statusHtmlPath = path.join(ventureRoot, 'status-page', 'index.html');
    expect(fs.existsSync(statusHtmlPath)).toBe(true);
    const statusHtml = fs.readFileSync(statusHtmlPath, 'utf8');
    expect(statusHtml).toMatch(/Ledger Desk — Service Status/);
    expect(statusHtml).toMatch(/zero fate-sharing/i);
  });
});
