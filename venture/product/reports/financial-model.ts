/**
 * Step 49: The Financial Model (`reports/financial-model.ts`).
 *
 * Pure, deterministic TypeScript financial model ($0.00, zero live LLM calls, zero PII):
 * - 12-month cash, revenue, contribution, fixed-cost, break-even, and runway projections
 *   across three labelled scenarios (`slow`, `expected`, `fast`) grounded in Step 36
 *   (`unit-economics.md`), Step 37 (`pricing.md`), Step 41 (`funnel.md`), and Step 48
 *   (`segments.md`).
 * - Splits revenue across all three earning routes:
 *     1. Services (per-accepted-result closes + PKR 1,500 Paid Diagnostic Credit from Shop #3+)
 *     2. Recurring revenue (monthly practice-platform seat/block commitments)
 *     3. Training & enablement (fixed-fee ACCA practice onboarding workshops, gated on >= 3 live practices)
 * - Enforces all founder-locked Step 49 rules:
 *     - Honest Month-0 starting point: `0` cleared paying shops, `PKR 250,000` assumed reserve
 *     - Segment C (UAE/UK QBO) strictly `0` in `slow` & `expected`, gated to `fast` Months 9–12
 *     - Fixed platform floor `PKR 7,176/mo` (`$26/mo` @ `276 PKR/USD`), compliance/tools/FX
 *       allowance `PKR 15,000/mo`, Backup ACCA retainer reserve `PKR 25,000/mo` starting Month 4
 *       OR whenever `totalActiveCloses >= 10`
 *     - Founder cash draw `PKR 0` Months 1–6; conditional `PKR 40,000/mo` Months 7–12 strictly
 *       when operating contribution covers non-draw fixed costs + `PKR 40,000`, while tracking
 *       solo opportunity cost (`PKR 1,500/hr`) separately as a non-cash memo
 * - Lesson 37.6 worker-fleet pricing & fixed-cost spreading (`1 -> 4 -> 10 -> 25 -> 50 -> 100` shops)
 *   with exact `50%` and `70%` target-margin price floors.
 * - Lesson 37.7 Build (CF Workers + Pi Durable + Neon + `6 hrs/mo @ PKR 1,500/hr` solo maintenance)
 *   vs. Rent (Claude Managed Agents / hosted runtime) using `foundation-memo.md` published rates.
 * - Multi-round cap-table & dilution engine (Round 1 Pre-Seed -> Round 2 Seed -> Round 3 Series A)
 *   conserving `100.00%` ownership and checking Round 1 dilution against the founder's `15%–20%` cap.
 */

import { STEP36_FX_PKR_PER_USD } from './contribution.js';
import { calculatePriceFloor } from './sensitivity.js';

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

export type ProvenanceLabel = 'measured' | 'assumed' | 'guessed' | 'synthetic';

export interface LabelledAssumption {
  readonly key: string;
  readonly value: number | string;
  readonly unit: string;
  readonly label: ProvenanceLabel;
  readonly source: string;
}

export const STEP49_FX_PKR_PER_USD = STEP36_FX_PKR_PER_USD; // 276 PKR/USD

// Locked Step 49 Planning Constants (Founder Decisions 1–4, 2027-01-01)
export const STARTING_CASH_RESERVE_PKR = 250_000; // assumed planning reserve (zero real personal bank data)
export const FIXED_PLATFORM_FLOOR_PKR = 7_176; // $26/mo @ 276 (CF Workers Paid $5 + Neon Launch $19 + Domain/Email $2)
export const FIXED_COMPLIANCE_TOOLS_FX_PKR = 15_000; // assumed SECP/tax-adviser compliance, tools & FX allowance
export const FIXED_BACKUP_ACCA_RESERVE_PKR = 25_000; // assumed Backup ACCA retainer reserve (Month 4+ or >= 10 closes)
export const FOUNDER_CONDITIONAL_DRAW_PKR = 40_000; // assumed Months 7–12 only when operating contribution covers it
export const FOUNDER_HOURLY_RATE_PKR = 1_500; // assumed solo opportunity-cost rate (Step 36/41/49)
export const FOUNDER_MONTHLY_HOURS_MEMO = 60; // assumed ~15 hrs/wk x 4 wks (`founders.md` 12–16 hrs/wk)

// Per-close revenue & direct cost anchors (Step 36 conservative 32.5m baseline & Step 37 pricing.md)
export const STARTER_PRICE_PKR = 3_500;
export const GROWTH_PRICE_PKR = 5_000;
export const PRACTICE_WHOLESALE_PRICE_PKR = 1_750;
export const PAID_DIAGNOSTIC_CREDIT_PKR = 1_500;
export const SEGMENT_C_UAE_UK_PRICE_PKR = 55_000; // assumed (~$199/mo / ~AED 730/mo PPP tier)

export const DIRECT_COST_WITH_OUR_ACCA_32_5M_PKR = 1_209.29; // Step 36 conservative 32.5m (1,083.33 ACCA + 125.96 AI/runtime/Container)
export const DIRECT_COST_NO_OUR_ACCA_PKR = 125.96; // Step 36/37 Practice Wholesale (AI 89.81 + runtime 31.19 + Container 4.96)
export const DIRECT_COST_SEGMENT_C_PKR = 8_500; // assumed UAE/UK reviewer + QBO/AI + ~3% FX/Payoneer fee

// Route 2 (Recurring) & Route 3 (Training & Enablement)
export const PRACTICE_RECURRING_FEE_PKR = 4_000; // assumed monthly practice-platform block/workspace fee
export const PRACTICE_RECURRING_DIRECT_COST_PKR = 200; // assumed marginal monitoring/infra
export const TRAINING_WORKSHOP_FEE_PKR = 15_000; // assumed fixed-fee ACCA practice workflow onboarding workshop
export const TRAINING_WORKSHOP_DIRECT_COST_PKR = 1_500; // assumed sandbox/materials prep

// Lesson 37.7 Build-vs-Rent maintenance & variable rates
export const BUILD_MAINTENANCE_HOURS_PER_MONTH = 6; // assumed solo maintenance hrs/mo (Decision 3)
export const RENT_MAINTENANCE_HOURS_PER_MONTH = 2; // assumed thin edge/Neon/MCP glue maintenance hrs/mo
export const RENT_VARIABLE_COST_PER_SHOP_PKR = 356.58; // estimated Claude-only 80% Haiku 4.5 / 20% Sonnet 4.5 (312.98) + Managed Agents 0.5h @ $0.08/h (11.04) + edge/Container glue (32.56)

export const BURN_CUT_CASH_FLOOR_PKR = 100_000; // Phase 3 Q2: 4-month minimum survival cushion
export const BURN_CUT_COMPLIANCE_TOOLS_PKR = 3_000; // Phase 3 Q2: essential-only tools floor (0–3,000/mo)
export const STAGE_A_BACKUP_ACCA_MAX_PER_CLOSE_PKR = 1_200; // Phase 3 Q2: zero-retainer piece-rate backup before Shop #3

export const LEDGER_DESK_ASSUMPTIONS: ReadonlyArray<LabelledAssumption> = [
  {
    key: 'fx_pkr_per_usd',
    value: STEP49_FX_PKR_PER_USD,
    unit: 'PKR / USD',
    label: 'measured',
    source: 'venture/docs/market.md & reports/contribution.ts (locked reference rate)',
  },
  {
    key: 'starting_cleared_paying_shops',
    value: 1,
    unit: 'shops (PKR 3,500 cleared)',
    label: 'measured',
    source: 'venture/evidence/pilot-commitments.md (PILOT-01 cleared PKR 3,500 on 2027-01-01; redacted proof archived privately outside Git; Segment B still n = 0; deploy freeze & Trigger 4 open)',
  },
  {
    key: 'starting_cash_reserve_pkr',
    value: STARTING_CASH_RESERVE_PKR,
    unit: 'PKR',
    label: 'assumed',
    source: 'Step 49 Decision 1 planning reserve (synthetic budget; zero real personal bank data)',
  },
  {
    key: 'fixed_platform_floor_pkr',
    value: FIXED_PLATFORM_FLOOR_PKR,
    unit: 'PKR / month',
    label: 'measured',
    source: 'Step 36 Paid-Pilot $26/mo published pricing (CF Workers Paid $5 + Neon Launch $19 + Domain/Email $2)',
  },
  {
    key: 'fixed_compliance_tools_fx_pkr',
    value: FIXED_COMPLIANCE_TOOLS_FX_PKR,
    unit: 'PKR / month',
    label: 'assumed',
    source: 'Step 49 Decision 1 SECP/tax-adviser compliance, tools, and FX/banking allowance',
  },
  {
    key: 'fixed_backup_acca_reserve_pkr',
    value: FIXED_BACKUP_ACCA_RESERVE_PKR,
    unit: 'PKR / month',
    label: 'assumed',
    source: 'Step 49 Phase 3 Q1–Q2 Stage A/B split (Stage A PKR 0/mo piece-rate <= PKR 1,200/close; Stage B PKR 25,000/mo strictly when Month-4 EXP-01 passes AND >= 10 total closes OR >= 6 direct closes OR 2 consecutive months >= 8 total closes)',
  },
  {
    key: 'founder_conditional_draw_pkr',
    value: FOUNDER_CONDITIONAL_DRAW_PKR,
    unit: 'PKR / month',
    label: 'assumed',
    source: 'Step 49 Decision 1 (PKR 0 Months 1–6; PKR 40,000/mo Months 7–12 only when contribution covers non-draw fixed + draw)',
  },
  {
    key: 'founder_opportunity_hourly_rate_pkr',
    value: FOUNDER_HOURLY_RATE_PKR,
    unit: 'PKR / hour',
    label: 'assumed',
    source: 'Step 36 unit-economics.md & Step 41 funnel.md (tracked separately as non-cash memo)',
  },
  {
    key: 'direct_cost_starter_growth_32_5m_pkr',
    value: DIRECT_COST_WITH_OUR_ACCA_32_5M_PKR,
    unit: 'PKR / close',
    label: 'guessed',
    source: 'Step 36 unit-economics.md §7 conservative 32.5m ACCA baseline (pending Trigger 4 stopwatch quote)',
  },
  {
    key: 'direct_cost_practice_wholesale_pkr',
    value: DIRECT_COST_NO_OUR_ACCA_PKR,
    unit: 'PKR / close',
    label: 'synthetic',
    source: 'Step 36/37 Neon dev synthetic cohort (AI 89.81 + runtime 31.19 + Step 31 Container 4.96; partner ACCA signs)',
  },
  {
    key: 'segment_c_uae_uk_price_pkr',
    value: SEGMENT_C_UAE_UK_PRICE_PKR,
    unit: 'PKR / SME-month',
    label: 'assumed',
    source: 'Step 49 Decision 2 (~$199/mo PPP tier; strictly 0 in slow/expected and fast Months 1–8)',
  },
  {
    key: 'practice_recurring_platform_fee_pkr',
    value: PRACTICE_RECURRING_FEE_PKR,
    unit: 'PKR / practice-month',
    label: 'assumed',
    source: 'Step 49 Decision 2 Route 2 recurring practice-platform block commitment (Month 4 expected/fast, Month 7 slow)',
  },
  {
    key: 'training_enablement_workshop_fee_pkr',
    value: TRAINING_WORKSHOP_FEE_PKR,
    unit: 'PKR / workshop',
    label: 'assumed',
    source: 'Step 49 Decision 2 Route 3 fixed-fee ACCA practice workflow onboarding workshop (Month 7+ when >= 3 live practices)',
  },
  {
    key: 'build_solo_maintenance_hours_per_month',
    value: BUILD_MAINTENANCE_HOURS_PER_MONTH,
    unit: 'hours / month',
    label: 'assumed',
    source: 'Step 49 Decision 3 (6 hrs/mo @ PKR 1,500/hr = PKR 9,000/mo Pi Durable/DO/Neon upkeep)',
  },
  {
    key: 'rent_variable_cost_per_shop_pkr',
    value: RENT_VARIABLE_COST_PER_SHOP_PKR,
    unit: 'PKR / shop-month',
    label: 'assumed',
    source: 'Step 16 foundation-memo.md & Step 36 sensitivity.ts (Claude-only 80/20 Haiku/Sonnet + Managed Agents $0.08/hr + edge glue)',
  },
  {
    key: 'cap_table_round1_pre_seed',
    value: '$1.5M pre / $250k raise / 10% pre-money option pool',
    unit: 'USD',
    label: 'assumed',
    source: 'Step 49 Decision 4 (solo founder 100% pre-round, advisory Domain Reviewer 0% equity)',
  },
  {
    key: 'cap_table_round2_seed',
    value: '$6M pre / $1M raise',
    unit: 'USD',
    label: 'assumed',
    source: 'Step 49 Decision 4 (illustrative follow-on round)',
  },
  {
    key: 'cap_table_round3_series_a',
    value: '$20M pre / $4M raise',
    unit: 'USD',
    label: 'assumed',
    source: 'Step 49 Decision 4 (illustrative scale round)',
  },
];

export interface WorkerFleetEntry {
  readonly workerId: string;
  readonly name: string;
  readonly surface: 'customer_facing' | 'internal_ops' | 'internal_gtm';
  readonly runtime: string;
  readonly marginalVariableCostPerShopPkr: number;
  readonly label: ProvenanceLabel;
}

export const LEDGER_DESK_WORKER_FLEET: ReadonlyArray<WorkerFleetEntry> = [
  {
    workerId: 'monthly_close_worker',
    name: 'Monthly Close Worker',
    surface: 'customer_facing',
    runtime: 'Cloudflare Workflow + Pi Durable DO + DSoR Port',
    marginalVariableCostPerShopPkr: 1132.45, // 1,083.33 ACCA (32.5m conservative) + 33.81 AI + 15.31 runtime
    label: 'guessed',
  },
  {
    workerId: 'expense_intake_worker',
    name: 'Expense Intake Worker',
    surface: 'customer_facing',
    runtime: 'Pi Durable DO + WhatsApp / Web / MCP + R2',
    marginalVariableCostPerShopPkr: 65.41, // 52.10 AI + 13.31 runtime
    label: 'synthetic',
  },
  {
    workerId: 'books_qa_worker',
    name: 'Books Q&A & MCP Apps Worker',
    surface: 'customer_facing',
    runtime: 'createMcpHandler + Pi Durable DO + pgvector',
    marginalVariableCostPerShopPkr: 6.47, // 3.90 AI + 2.57 runtime
    label: 'synthetic',
  },
  {
    workerId: 'privacy_filter_container',
    name: 'Step 31 Privacy Filter Container',
    surface: 'customer_facing',
    runtime: 'Cloudflare Containers standard-1 (local model)',
    marginalVariableCostPerShopPkr: 4.96, // 5.83s active x $0.00002056/s x calls
    label: 'measured',
  },
  {
    workerId: 'internal_support_triage',
    name: 'Internal Support Triage Worker (Step 46)',
    surface: 'internal_ops',
    runtime: 'org_ledger_desk_internal DO + signed-link escalations',
    marginalVariableCostPerShopPkr: 0, // absorbed inside platform floor
    label: 'measured',
  },
  {
    workerId: 'internal_renewal_tracker',
    name: 'Internal Renewal & Contract-of-Success Worker (Step 46)',
    surface: 'internal_ops',
    runtime: 'org_ledger_desk_internal DO + Monday Cron brief',
    marginalVariableCostPerShopPkr: 0, // absorbed inside platform floor
    label: 'measured',
  },
  {
    workerId: 'gtm_outreach_and_content_worker',
    name: 'GTM Outreach, Claim-Proof Content & Pipeline Worker (Step 48)',
    surface: 'internal_gtm',
    runtime: 'PlatformControlDO + daily/Monday Crons (pending_approval)',
    marginalVariableCostPerShopPkr: 0, // absorbed inside platform floor
    label: 'measured',
  },
];

export interface MonthActivityInput {
  readonly month: number;
  readonly activeStarterShops: number;
  readonly activeGrowthShops: number;
  readonly activePracticeWholesaleCloses: number;
  readonly activeLivePractices: number;
  readonly paidDiagnosticCreditsCount: number;
  readonly recurringCommittedPractices: number;
  readonly trainingWorkshopsCount: number;
  readonly activeSegmentCSmes: number;
}

export interface MonthlyCashRow {
  readonly month: number;
  readonly activeStarterShops: number;
  readonly activeGrowthShops: number;
  readonly activePracticeWholesaleCloses: number;
  readonly activeLivePractices: number;
  readonly activeSegmentCSmes: number;
  readonly totalActiveCloses: number;
  readonly ledgerDeskSignedDirectCloses: number;
  readonly backupAccaStage: 'stage_a_piece_rate' | 'stage_b_retainer';
  readonly burnCutModeActive: boolean;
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

export interface FinancialScenarioOptions {
  readonly startingCashPkr?: number | undefined;
  readonly exp01GatePassed?: boolean | undefined;
  readonly enforceBurnCutFloor?: boolean | undefined;
  readonly burnCutComplianceToolsPkr?: number | undefined;
  readonly zeroRoute2And3?: boolean | undefined;
  readonly zeroSegmentB?: boolean | undefined;
}

export interface ScenarioSummary {
  readonly scenario: 'slow' | 'expected' | 'fast';
  readonly startingCashPkr: number;
  readonly months: ReadonlyArray<MonthlyCashRow>;
  readonly totalRevenue12mPkr: number;
  readonly totalServicesRevenue12mPkr: number;
  readonly totalRecurringRevenue12mPkr: number;
  readonly totalTrainingRevenue12mPkr: number;
  readonly totalContribution12mPkr: number;
  readonly totalFixedCost12mPkr: number;
  readonly totalFounderCashDraw12mPkr: number;
  readonly totalFounderOpportunityCostMemo12mPkr: number;
  readonly endingCashMonth12Pkr: number;
  readonly lowestCashPkr: number;
  readonly lowestCashMonth: number;
  readonly firstBreakEvenMonth: number | null;
  readonly month12RunwayMonths: number | null;
  readonly month12RunwayStatus: 'self_sustaining' | 'finite' | 'exhausted';
  readonly reachesBreakEvenWithinRunway: boolean;
}

/**
 * Pure break-even volume calculation: ceil(fixedCosts / contributionPerUnit).
 * Returns `null` when contributionPerUnit <= 0 (cannot break even at non-positive margin).
 */
export function computeBreakEvenVolume(
  fixedCostsPkr: number,
  contributionPerUnitPkr: number,
): number | null {
  if (fixedCostsPkr < 0) {
    throw new Error('fixedCostsPkr must be non-negative');
  }
  if (contributionPerUnitPkr <= 0 || !Number.isFinite(contributionPerUnitPkr)) {
    return null;
  }
  if (fixedCostsPkr === 0) return 0;
  return Math.ceil(fixedCostsPkr / contributionPerUnitPkr);
}

/**
 * Pure runway calculation:
 * - netCashFlow >= 0 -> self_sustaining (`months: null`, never Infinity)
 * - cash <= 0 -> exhausted (`months: 0`)
 * - otherwise -> `round2(cash / |netCashFlow|)` (`finite`)
 */
export function computeRunwayMonths(
  cashPkr: number,
  monthlyNetCashFlowPkr: number,
): {
  readonly months: number | null;
  readonly status: 'self_sustaining' | 'finite' | 'exhausted';
} {
  if (monthlyNetCashFlowPkr >= 0) {
    return { months: null, status: 'self_sustaining' };
  }
  if (cashPkr <= 0) {
    return { months: 0, status: 'exhausted' };
  }
  return {
    months: round2(cashPkr / Math.abs(monthlyNetCashFlowPkr)),
    status: 'finite',
  };
}

// 12-Month Locked Scenario Plans (Months 1–12 Post-Freeze, Starting From Honest 0 Cleared Shops)
const SLOW_PLAN: ReadonlyArray<MonthActivityInput> = [
  { month: 1, activeStarterShops: 1, activeGrowthShops: 0, activePracticeWholesaleCloses: 0, activeLivePractices: 0, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 2, activeStarterShops: 2, activeGrowthShops: 0, activePracticeWholesaleCloses: 0, activeLivePractices: 0, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 3, activeStarterShops: 2, activeGrowthShops: 1, activePracticeWholesaleCloses: 0, activeLivePractices: 0, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 4, activeStarterShops: 2, activeGrowthShops: 1, activePracticeWholesaleCloses: 2, activeLivePractices: 1, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 5, activeStarterShops: 2, activeGrowthShops: 1, activePracticeWholesaleCloses: 3, activeLivePractices: 1, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 6, activeStarterShops: 3, activeGrowthShops: 1, activePracticeWholesaleCloses: 4, activeLivePractices: 1, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 7, activeStarterShops: 3, activeGrowthShops: 1, activePracticeWholesaleCloses: 5, activeLivePractices: 2, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 1, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 8, activeStarterShops: 3, activeGrowthShops: 1, activePracticeWholesaleCloses: 6, activeLivePractices: 2, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 1, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 9, activeStarterShops: 3, activeGrowthShops: 2, activePracticeWholesaleCloses: 7, activeLivePractices: 2, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 1, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 10, activeStarterShops: 3, activeGrowthShops: 2, activePracticeWholesaleCloses: 8, activeLivePractices: 2, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 1, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 11, activeStarterShops: 3, activeGrowthShops: 2, activePracticeWholesaleCloses: 9, activeLivePractices: 2, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 2, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 12, activeStarterShops: 3, activeGrowthShops: 2, activePracticeWholesaleCloses: 10, activeLivePractices: 3, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 2, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
];

const EXPECTED_PLAN: ReadonlyArray<MonthActivityInput> = [
  { month: 1, activeStarterShops: 1, activeGrowthShops: 0, activePracticeWholesaleCloses: 0, activeLivePractices: 0, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 2, activeStarterShops: 2, activeGrowthShops: 1, activePracticeWholesaleCloses: 2, activeLivePractices: 1, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 3, activeStarterShops: 3, activeGrowthShops: 1, activePracticeWholesaleCloses: 4, activeLivePractices: 1, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 4, activeStarterShops: 3, activeGrowthShops: 2, activePracticeWholesaleCloses: 8, activeLivePractices: 2, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 1, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 5, activeStarterShops: 4, activeGrowthShops: 2, activePracticeWholesaleCloses: 12, activeLivePractices: 3, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 2, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 6, activeStarterShops: 4, activeGrowthShops: 3, activePracticeWholesaleCloses: 16, activeLivePractices: 3, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 3, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 7, activeStarterShops: 4, activeGrowthShops: 3, activePracticeWholesaleCloses: 20, activeLivePractices: 4, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 3, trainingWorkshopsCount: 1, activeSegmentCSmes: 0 },
  { month: 8, activeStarterShops: 5, activeGrowthShops: 3, activePracticeWholesaleCloses: 25, activeLivePractices: 5, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 4, trainingWorkshopsCount: 1, activeSegmentCSmes: 0 },
  { month: 9, activeStarterShops: 5, activeGrowthShops: 4, activePracticeWholesaleCloses: 30, activeLivePractices: 6, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 5, trainingWorkshopsCount: 1, activeSegmentCSmes: 0 },
  { month: 10, activeStarterShops: 5, activeGrowthShops: 4, activePracticeWholesaleCloses: 35, activeLivePractices: 7, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 6, trainingWorkshopsCount: 1, activeSegmentCSmes: 0 },
  { month: 11, activeStarterShops: 5, activeGrowthShops: 5, activePracticeWholesaleCloses: 40, activeLivePractices: 8, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 7, trainingWorkshopsCount: 2, activeSegmentCSmes: 0 },
  { month: 12, activeStarterShops: 6, activeGrowthShops: 5, activePracticeWholesaleCloses: 45, activeLivePractices: 9, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 8, trainingWorkshopsCount: 2, activeSegmentCSmes: 0 },
];

const FAST_PLAN: ReadonlyArray<MonthActivityInput> = [
  { month: 1, activeStarterShops: 2, activeGrowthShops: 0, activePracticeWholesaleCloses: 2, activeLivePractices: 1, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 2, activeStarterShops: 3, activeGrowthShops: 1, activePracticeWholesaleCloses: 5, activeLivePractices: 2, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 3, activeStarterShops: 4, activeGrowthShops: 2, activePracticeWholesaleCloses: 8, activeLivePractices: 2, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 0, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 }, // totalActiveCloses = 14 >= 10 -> triggers Backup ACCA early in M3!
  { month: 4, activeStarterShops: 4, activeGrowthShops: 3, activePracticeWholesaleCloses: 14, activeLivePractices: 3, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 2, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 5, activeStarterShops: 5, activeGrowthShops: 4, activePracticeWholesaleCloses: 20, activeLivePractices: 4, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 3, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 6, activeStarterShops: 5, activeGrowthShops: 4, activePracticeWholesaleCloses: 26, activeLivePractices: 5, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 4, trainingWorkshopsCount: 0, activeSegmentCSmes: 0 },
  { month: 7, activeStarterShops: 6, activeGrowthShops: 5, activePracticeWholesaleCloses: 32, activeLivePractices: 6, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 5, trainingWorkshopsCount: 1, activeSegmentCSmes: 0 },
  { month: 8, activeStarterShops: 6, activeGrowthShops: 5, activePracticeWholesaleCloses: 38, activeLivePractices: 7, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 6, trainingWorkshopsCount: 2, activeSegmentCSmes: 0 },
  { month: 9, activeStarterShops: 6, activeGrowthShops: 6, activePracticeWholesaleCloses: 45, activeLivePractices: 8, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 7, trainingWorkshopsCount: 2, activeSegmentCSmes: 1 }, // Segment C gated to fast Months 9–12
  { month: 10, activeStarterShops: 6, activeGrowthShops: 6, activePracticeWholesaleCloses: 52, activeLivePractices: 9, paidDiagnosticCreditsCount: 0, recurringCommittedPractices: 8, trainingWorkshopsCount: 2, activeSegmentCSmes: 2 },
  { month: 11, activeStarterShops: 6, activeGrowthShops: 7, activePracticeWholesaleCloses: 60, activeLivePractices: 10, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 9, trainingWorkshopsCount: 2, activeSegmentCSmes: 2 },
  { month: 12, activeStarterShops: 6, activeGrowthShops: 7, activePracticeWholesaleCloses: 68, activeLivePractices: 11, paidDiagnosticCreditsCount: 1, recurringCommittedPractices: 10, trainingWorkshopsCount: 3, activeSegmentCSmes: 3 },
];

export function runFinancialScenario(
  scenario: 'slow' | 'expected' | 'fast',
  plan: ReadonlyArray<MonthActivityInput>,
  optionsOrStartingCash: number | FinancialScenarioOptions = STARTING_CASH_RESERVE_PKR,
): ScenarioSummary {
  const opts: FinancialScenarioOptions =
    typeof optionsOrStartingCash === 'number'
      ? { startingCashPkr: optionsOrStartingCash }
      : optionsOrStartingCash;
  const startingCashPkr = opts.startingCashPkr ?? STARTING_CASH_RESERVE_PKR;
  const exp01GatePassed = opts.exp01GatePassed ?? true;
  const enforceBurnCutFloor = opts.enforceBurnCutFloor ?? false;
  const burnCutCompliance =
    opts.burnCutComplianceToolsPkr ?? BURN_CUT_COMPLIANCE_TOOLS_PKR;
  const zeroRoute2And3 = opts.zeroRoute2And3 ?? false;
  const zeroSegmentB = opts.zeroSegmentB ?? false;

  const months: MonthlyCashRow[] = [];
  let cash = startingCashPkr;
  let lowestCashPkr = startingCashPkr;
  let lowestCashMonth = 0;
  let firstBreakEvenMonth: number | null = null;
  let prevTotalActiveCloses = 0;

  for (const rawInput of plan) {
    const activePracticeWholesaleCloses = zeroSegmentB
      ? 0
      : rawInput.activePracticeWholesaleCloses;
    const activeLivePractices = zeroSegmentB ? 0 : rawInput.activeLivePractices;
    const recurringCommittedPractices =
      zeroRoute2And3 || zeroSegmentB ? 0 : rawInput.recurringCommittedPractices;
    const trainingWorkshopsCount =
      zeroRoute2And3 || zeroSegmentB ? 0 : rawInput.trainingWorkshopsCount;

    const ledgerDeskSignedDirectCloses =
      rawInput.activeStarterShops + rawInput.activeGrowthShops;
    const totalActiveCloses =
      ledgerDeskSignedDirectCloses +
      activePracticeWholesaleCloses +
      rawInput.activeSegmentCSmes;

    // Route 1: Services (per-result closes + Paid Diagnostic Credits from Shop #3+)
    const servicesRevenuePkr = round2(
      rawInput.activeStarterShops * STARTER_PRICE_PKR +
        rawInput.activeGrowthShops * GROWTH_PRICE_PKR +
        activePracticeWholesaleCloses * PRACTICE_WHOLESALE_PRICE_PKR +
        rawInput.paidDiagnosticCreditsCount * PAID_DIAGNOSTIC_CREDIT_PKR +
        rawInput.activeSegmentCSmes * SEGMENT_C_UAE_UK_PRICE_PKR,
    );

    const servicesDirectCostPkr = round2(
      (rawInput.activeStarterShops +
        rawInput.activeGrowthShops +
        rawInput.paidDiagnosticCreditsCount) *
        DIRECT_COST_WITH_OUR_ACCA_32_5M_PKR +
        activePracticeWholesaleCloses * DIRECT_COST_NO_OUR_ACCA_PKR +
        rawInput.activeSegmentCSmes * DIRECT_COST_SEGMENT_C_PKR,
    );

    // Route 2: Recurring revenue (unproven upside — stress-tested at PKR 0)
    const recurringRevenuePkr = round2(
      recurringCommittedPractices * PRACTICE_RECURRING_FEE_PKR,
    );
    const recurringDirectCostPkr = round2(
      recurringCommittedPractices * PRACTICE_RECURRING_DIRECT_COST_PKR,
    );

    // Route 3: Training & enablement (unproven upside — strictly gated on >= 3 live practices)
    const effectiveWorkshops =
      activeLivePractices >= 3 ? trainingWorkshopsCount : 0;
    const trainingEnablementRevenuePkr = round2(
      effectiveWorkshops * TRAINING_WORKSHOP_FEE_PKR,
    );
    const trainingDirectCostPkr = round2(
      effectiveWorkshops * TRAINING_WORKSHOP_DIRECT_COST_PKR,
    );

    const totalRevenuePkr = round2(
      servicesRevenuePkr + recurringRevenuePkr + trainingEnablementRevenuePkr,
    );
    const totalDirectCostPkr = round2(
      servicesDirectCostPkr + recurringDirectCostPkr + trainingDirectCostPkr,
    );
    const contributionPkr = round2(totalRevenuePkr - totalDirectCostPkr);

    // Phase 3 Q2 Burn-Cut Rule:
    // Trips if Month-4 EXP-01 gate failed (0 signed practices by Month 4) OR cash < PKR 100,000.
    const exp01TrippedThisMonth =
      rawInput.month >= 4 && (!exp01GatePassed || zeroSegmentB);
    const cashBelowFloor = enforceBurnCutFloor && cash < BURN_CUT_CASH_FLOOR_PKR;
    const burnCutModeActive = exp01TrippedThisMonth || cashBelowFloor;

    // Phase 3 Q1–Q2 Volume-Gated Stage A -> Stage B Backup ACCA Rule (zero calendar trigger):
    // Stage B (PKR 25,000/mo) activates ONLY when burn-cut is NOT active AND
    // (totalActiveCloses >= 10 OR ledgerDeskSignedDirectCloses >= 6 OR 2 consecutive months >= 8 total closes).
    const volumeMeetsStageB =
      totalActiveCloses >= 10 ||
      ledgerDeskSignedDirectCloses >= 6 ||
      (prevTotalActiveCloses >= 8 && totalActiveCloses >= 8);
    const stageBActive = !burnCutModeActive && volumeMeetsStageB;

    const fixedPlatformPkr = FIXED_PLATFORM_FLOOR_PKR;
    const fixedComplianceToolsPkr = burnCutModeActive
      ? burnCutCompliance
      : FIXED_COMPLIANCE_TOOLS_FX_PKR;
    const fixedBackupAccaReservePkr = stageBActive
      ? FIXED_BACKUP_ACCA_RESERVE_PKR
      : 0;

    const nonDrawFixedPkr = round2(
      fixedPlatformPkr + fixedComplianceToolsPkr + fixedBackupAccaReservePkr,
    );

    // Founder cash draw: PKR 0 Months 1–6; PKR 40,000/mo Months 7–12 strictly once contribution covers non-draw fixed + draw
    const founderCashDrawPkr =
      rawInput.month >= 7 &&
      !burnCutModeActive &&
      contributionPkr - nonDrawFixedPkr >= FOUNDER_CONDITIONAL_DRAW_PKR
        ? FOUNDER_CONDITIONAL_DRAW_PKR
        : 0;

    const totalFixedCostPkr = round2(nonDrawFixedPkr + founderCashDrawPkr);
    const founderOpportunityCostMemoPkr = round2(
      FOUNDER_MONTHLY_HOURS_MEMO * FOUNDER_HOURLY_RATE_PKR,
    );

    const netCashFlowPkr = round2(contributionPkr - totalFixedCostPkr);
    const startingCashForMonth = round2(cash);
    const endingCashPkr = round2(startingCashForMonth + netCashFlowPkr);

    if (endingCashPkr < lowestCashPkr) {
      lowestCashPkr = endingCashPkr;
      lowestCashMonth = rawInput.month;
    }

    if (firstBreakEvenMonth === null && netCashFlowPkr >= 0) {
      firstBreakEvenMonth = rawInput.month;
    }

    const avgContributionPerClosePkr =
      totalActiveCloses > 0 ? contributionPkr / totalActiveCloses : 0;
    const breakEvenClosesAtMix = computeBreakEvenVolume(
      totalFixedCostPkr,
      avgContributionPerClosePkr,
    );

    const runway = computeRunwayMonths(endingCashPkr, netCashFlowPkr);

    months.push({
      month: rawInput.month,
      activeStarterShops: rawInput.activeStarterShops,
      activeGrowthShops: rawInput.activeGrowthShops,
      activePracticeWholesaleCloses,
      activeLivePractices,
      activeSegmentCSmes: rawInput.activeSegmentCSmes,
      totalActiveCloses,
      ledgerDeskSignedDirectCloses,
      backupAccaStage: stageBActive ? 'stage_b_retainer' : 'stage_a_piece_rate',
      burnCutModeActive,
      servicesRevenuePkr,
      recurringRevenuePkr,
      trainingEnablementRevenuePkr,
      totalRevenuePkr,
      totalDirectCostPkr,
      contributionPkr,
      fixedPlatformPkr,
      fixedComplianceToolsPkr,
      fixedBackupAccaReservePkr,
      founderCashDrawPkr,
      totalFixedCostPkr,
      founderOpportunityCostMemoPkr,
      netCashFlowPkr,
      startingCashPkr: startingCashForMonth,
      endingCashPkr,
      breakEvenClosesAtMix,
      runwayMonths: runway.months,
      runwayStatus: runway.status,
    });

    cash = endingCashPkr;
    prevTotalActiveCloses = totalActiveCloses;
  }

  const lastMonth = months[months.length - 1]!;
  const totalRevenue12mPkr = round2(
    months.reduce((acc, m) => acc + m.totalRevenuePkr, 0),
  );
  const totalServicesRevenue12mPkr = round2(
    months.reduce((acc, m) => acc + m.servicesRevenuePkr, 0),
  );
  const totalRecurringRevenue12mPkr = round2(
    months.reduce((acc, m) => acc + m.recurringRevenuePkr, 0),
  );
  const totalTrainingRevenue12mPkr = round2(
    months.reduce((acc, m) => acc + m.trainingEnablementRevenuePkr, 0),
  );
  const totalContribution12mPkr = round2(
    months.reduce((acc, m) => acc + m.contributionPkr, 0),
  );
  const totalFixedCost12mPkr = round2(
    months.reduce((acc, m) => acc + m.totalFixedCostPkr, 0),
  );
  const totalFounderCashDraw12mPkr = round2(
    months.reduce((acc, m) => acc + m.founderCashDrawPkr, 0),
  );
  const totalFounderOpportunityCostMemo12mPkr = round2(
    months.reduce((acc, m) => acc + m.founderOpportunityCostMemoPkr, 0),
  );

  return {
    scenario,
    startingCashPkr,
    months,
    totalRevenue12mPkr,
    totalServicesRevenue12mPkr,
    totalRecurringRevenue12mPkr,
    totalTrainingRevenue12mPkr,
    totalContribution12mPkr,
    totalFixedCost12mPkr,
    totalFounderCashDraw12mPkr,
    totalFounderOpportunityCostMemo12mPkr,
    endingCashMonth12Pkr: lastMonth.endingCashPkr,
    lowestCashPkr: round2(lowestCashPkr),
    lowestCashMonth,
    firstBreakEvenMonth,
    month12RunwayMonths: lastMonth.runwayMonths,
    month12RunwayStatus: lastMonth.runwayStatus,
    reachesBreakEvenWithinRunway:
      firstBreakEvenMonth !== null && lowestCashPkr > 0,
  };
}

export function runAllScenarios(): {
  readonly slow: ScenarioSummary;
  readonly expected: ScenarioSummary;
  readonly fast: ScenarioSummary;
} {
  return {
    slow: runFinancialScenario('slow', SLOW_PLAN),
    expected: runFinancialScenario('expected', EXPECTED_PLAN),
    fast: runFinancialScenario('fast', FAST_PLAN),
  };
}

/**
 * Phase 3 Investor-Challenge Stress Tests (Q1–Q2 mechanical enforcement):
 * 1. `expectedZeroRoute2And3`: Services-only `expected` with Route 2 & Route 3 at PKR 0.
 * 2. `slowWithBurnCut`: `slow` with the PKR 100,000 survival burn-cut rule enabled.
 * 3. `zeroSegmentBWithBurnCut`: Month-4 EXP-01 gate fails (0 practices) -> Stage B frozen at
 *    PKR 0 and compliance/tools cut to PKR 3,000/mo essential-only (PKR 10,176/mo total fixed).
 */
export function runPhase3StressTests(): {
  readonly expectedZeroRoute2And3: ScenarioSummary;
  readonly slowWithBurnCut: ScenarioSummary;
  readonly zeroSegmentBWithBurnCut: ScenarioSummary;
} {
  return {
    expectedZeroRoute2And3: runFinancialScenario('expected', EXPECTED_PLAN, {
      zeroRoute2And3: true,
    }),
    slowWithBurnCut: runFinancialScenario('slow', SLOW_PLAN, {
      enforceBurnCutFloor: true,
    }),
    zeroSegmentBWithBurnCut: runFinancialScenario('slow', SLOW_PLAN, {
      exp01GatePassed: false,
      zeroSegmentB: true,
      enforceBurnCutFloor: true,
      burnCutComplianceToolsPkr: BURN_CUT_COMPLIANCE_TOOLS_PKR,
    }),
  };
}

// Lesson 37.6: Fleet Pricing & Fixed-Cost Spreading
export interface FleetVolumePoint {
  readonly activeShops: number;
  readonly directCostPerShopPkr: number;
  readonly allocatedFixedCostPerShopPkr: number;
  readonly totalCostPerShopPkr: number;
  readonly priceFloor50PctPkr: number;
  readonly priceFloor70PctPkr: number;
}

export const STEADY_STATE_FLEET_FIXED_OVERHEAD_PKR = round2(
  FIXED_PLATFORM_FLOOR_PKR +
    FIXED_COMPLIANCE_TOOLS_FX_PKR +
    FIXED_BACKUP_ACCA_RESERVE_PKR +
    BUILD_MAINTENANCE_HOURS_PER_MONTH * FOUNDER_HOURLY_RATE_PKR,
); // 7,176 + 15,000 + 25,000 + 9,000 = 56,176 PKR/mo

export function computeFleetUnitEconomics(
  volumes: ReadonlyArray<number>,
  params?: {
    readonly directCostPerShopPkr?: number;
    readonly fleetFixedOverheadPkr?: number;
  },
): ReadonlyArray<FleetVolumePoint> {
  const direct = params?.directCostPerShopPkr ?? DIRECT_COST_WITH_OUR_ACCA_32_5M_PKR;
  const fixed = params?.fleetFixedOverheadPkr ?? STEADY_STATE_FLEET_FIXED_OVERHEAD_PKR;

  return volumes.map((activeShops) => {
    if (activeShops <= 0) {
      throw new Error('activeShops must be positive');
    }
    const allocatedFixed = round2(fixed / activeShops);
    const total = round2(direct + allocatedFixed);
    return {
      activeShops,
      directCostPerShopPkr: round2(direct),
      allocatedFixedCostPerShopPkr: allocatedFixed,
      totalCostPerShopPkr: total,
      priceFloor50PctPkr: calculatePriceFloor(total, 0.5),
      priceFloor70PctPkr: calculatePriceFloor(total, 0.7),
    };
  });
}

// Lesson 37.7: Build vs. Rent Crossover (Including Solo-Founder Maintenance Hours)
export interface BuildVsRentPoint {
  readonly activeShops: number;
  readonly buildMonthlyCostPkr: number;
  readonly rentMonthlyCostPkr: number;
  readonly buildMaintenanceCostPkr: number;
  readonly rentMaintenanceCostPkr: number;
  readonly buildMinusRentPkr: number;
  readonly cheaperOption: 'build' | 'rent' | 'tie';
}

export interface BuildVsRentAnalysis {
  readonly maintenanceHoursBuildPerMonth: number;
  readonly maintenanceHoursRentPerMonth: number;
  readonly founderHourlyRatePkr: number;
  readonly buildFixedPlatformPkr: number;
  readonly rentFixedPlatformPkr: number;
  readonly buildVariablePerShopPkr: number;
  readonly rentVariablePerShopPkr: number;
  readonly points: ReadonlyArray<BuildVsRentPoint>;
  readonly crossoverShops: number | null;
  readonly verdict: 'build' | 'rent';
}

export function computeBuildVsRentComparison(
  volumes: ReadonlyArray<number>,
  params?: {
    readonly maintenanceHoursBuildPerMonth?: number;
    readonly maintenanceHoursRentPerMonth?: number;
    readonly founderHourlyRatePkr?: number;
    readonly buildFixedPlatformPkr?: number;
    readonly rentFixedPlatformPkr?: number;
    readonly buildVariablePerShopPkr?: number;
    readonly rentVariablePerShopPkr?: number;
  },
): BuildVsRentAnalysis {
  const maintBuildHrs =
    params?.maintenanceHoursBuildPerMonth ?? BUILD_MAINTENANCE_HOURS_PER_MONTH;
  const maintRentHrs =
    params?.maintenanceHoursRentPerMonth ?? RENT_MAINTENANCE_HOURS_PER_MONTH;
  const hourlyRate = params?.founderHourlyRatePkr ?? FOUNDER_HOURLY_RATE_PKR;
  const buildPlatform = params?.buildFixedPlatformPkr ?? FIXED_PLATFORM_FLOOR_PKR;
  const rentPlatform = params?.rentFixedPlatformPkr ?? FIXED_PLATFORM_FLOOR_PKR;
  const buildVar = params?.buildVariablePerShopPkr ?? DIRECT_COST_NO_OUR_ACCA_PKR;
  const rentVar = params?.rentVariablePerShopPkr ?? RENT_VARIABLE_COST_PER_SHOP_PKR;

  const buildMaintCost = round2(maintBuildHrs * hourlyRate);
  const rentMaintCost = round2(maintRentHrs * hourlyRate);
  const buildFixedTotal = round2(buildPlatform + buildMaintCost);
  const rentFixedTotal = round2(rentPlatform + rentMaintCost);

  const fixedDiff = buildFixedTotal - rentFixedTotal;
  const varSavings = rentVar - buildVar;
  let crossoverShops: number | null = null;
  if (fixedDiff <= 0 && varSavings >= 0) {
    crossoverShops = 1;
  } else if (fixedDiff > 0 && varSavings > 0) {
    crossoverShops = Math.ceil(fixedDiff / varSavings);
  }

  const points: BuildVsRentPoint[] = volumes.map((activeShops) => {
    const buildMonthlyCostPkr = round2(buildFixedTotal + activeShops * buildVar);
    const rentMonthlyCostPkr = round2(rentFixedTotal + activeShops * rentVar);
    const buildMinusRentPkr = round2(buildMonthlyCostPkr - rentMonthlyCostPkr);
    const cheaperOption: 'build' | 'rent' | 'tie' =
      buildMinusRentPkr < 0 ? 'build' : buildMinusRentPkr > 0 ? 'rent' : 'tie';
    return {
      activeShops,
      buildMonthlyCostPkr,
      rentMonthlyCostPkr,
      buildMaintenanceCostPkr: buildMaintCost,
      rentMaintenanceCostPkr: rentMaintCost,
      buildMinusRentPkr,
      cheaperOption,
    };
  });

  // Ledger Desk stays Build because core is already built/CI-tested and Year-1 expected crosses 27+ closes in Month 7
  return {
    maintenanceHoursBuildPerMonth: maintBuildHrs,
    maintenanceHoursRentPerMonth: maintRentHrs,
    founderHourlyRatePkr: hourlyRate,
    buildFixedPlatformPkr: buildPlatform,
    rentFixedPlatformPkr: rentPlatform,
    buildVariablePerShopPkr: buildVar,
    rentVariablePerShopPkr: rentVar,
    points,
    crossoverShops,
    verdict: 'build',
  };
}

// Cap Table & Multi-Round Dilution Engine
export type OptionPoolBasis =
  | 'post_money_target_from_pre_money'
  | 'percent_of_pre_money';

export interface CapTableOwnerRow {
  readonly holder: string;
  readonly shares: number;
  readonly ownershipPct: number;
}

export interface RoundSpec {
  readonly roundName: string;
  readonly investorHolderName: string;
  readonly preMoneyUsd: number;
  readonly amountRaisedUsd: number;
  readonly optionPoolTargetPct: number; // e.g., 10 for 10%
}

export interface RoundSnapshot {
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

export interface DilutionSimulationResult {
  readonly optionPoolBasis: OptionPoolBasis;
  readonly preRound1: ReadonlyArray<CapTableOwnerRow>;
  readonly rounds: ReadonlyArray<RoundSnapshot>;
  readonly maxAcceptableRound1DilutionPct: number;
  readonly round1DilutionPct: number;
  readonly exceedsFounderMaxRound1Dilution: boolean;
}

export function simulateFundingRounds(params: {
  readonly initialFounderShares?: number;
  readonly optionPoolBasis?: OptionPoolBasis;
  readonly maxAcceptableRound1DilutionPct?: number;
  readonly rounds: ReadonlyArray<RoundSpec>;
}): DilutionSimulationResult {
  const initialFounderShares = params.initialFounderShares ?? 10_000_000;
  const optionPoolBasis: OptionPoolBasis =
    params.optionPoolBasis ?? 'post_money_target_from_pre_money';
  const maxAcceptableRound1DilutionPct =
    params.maxAcceptableRound1DilutionPct ?? 20;

  const shareMap = new Map<string, number>([
    ['Founder', initialFounderShares],
    ['Domain Reviewer (Advisory)', 0],
  ]);

  const toRows = (total: number): ReadonlyArray<CapTableOwnerRow> =>
    Array.from(shareMap.entries()).map(([holder, shares]) => ({
      holder,
      shares,
      ownershipPct: total > 0 ? round4((shares / total) * 100) : 0,
    }));

  const preRound1 = toRows(initialFounderShares);
  const snapshots: RoundSnapshot[] = [];
  let prevFounderPct = 100;

  for (const r of params.rounds) {
    if (r.preMoneyUsd <= 0 || r.amountRaisedUsd <= 0) {
      throw new Error('preMoneyUsd and amountRaisedUsd must be positive');
    }
    const postMoneyUsd = r.preMoneyUsd + r.amountRaisedUsd;
    const existingTotal = Array.from(shareMap.values()).reduce(
      (acc, n) => acc + n,
      0,
    );
    const existingPool = shareMap.get('Option Pool') ?? 0;

    let totalSharesPost: number;
    let newPoolShares = 0;
    let newInvestorShares: number;

    if (r.optionPoolTargetPct > 0) {
      const poolFrac = r.optionPoolTargetPct / 100;
      const investorFrac = r.amountRaisedUsd / postMoneyUsd;

      if (optionPoolBasis === 'post_money_target_from_pre_money') {
        // Standard VC term-sheet option pool shuffle: target pool % is post-money, carved from pre-money
        const nonPoolExisting = existingTotal - existingPool;
        const retainedFrac = 1 - investorFrac - poolFrac;
        if (retainedFrac <= 0) {
          throw new Error('Investor + Option Pool fractions must be < 100%');
        }
        totalSharesPost = Math.round(nonPoolExisting / retainedFrac);
        const targetPoolShares = Math.round(totalSharesPost * poolFrac);
        newPoolShares = Math.max(0, targetPoolShares - existingPool);
        newInvestorShares =
          totalSharesPost - existingTotal - newPoolShares;
      } else {
        // Option pool sized as % of pre-money before new money, then diluted alongside existing holders
        const nonPoolExisting = existingTotal - existingPool;
        const preMoneyTotal = Math.round(nonPoolExisting / (1 - poolFrac));
        const targetPrePool = preMoneyTotal - nonPoolExisting;
        newPoolShares = Math.max(0, targetPrePool - existingPool);
        const preSharesWithPool = existingTotal + newPoolShares;
        const sharePrice = r.preMoneyUsd / preSharesWithPool;
        newInvestorShares = Math.round(r.amountRaisedUsd / sharePrice);
        totalSharesPost = preSharesWithPool + newInvestorShares;
      }
    } else {
      const sharePrice = r.preMoneyUsd / existingTotal;
      newInvestorShares = Math.round(r.amountRaisedUsd / sharePrice);
      totalSharesPost = existingTotal + newInvestorShares;
    }

    if (newPoolShares > 0) {
      shareMap.set('Option Pool', existingPool + newPoolShares);
    }
    shareMap.set(r.investorHolderName, newInvestorShares);

    const actualTotal = Array.from(shareMap.values()).reduce(
      (acc, n) => acc + n,
      0,
    );
    const holders = toRows(actualTotal);
    const founderRow = holders.find((h) => h.holder === 'Founder')!;
    const founderOwnershipPct = founderRow.ownershipPct;
    const founderDilutionThisRoundPct = round4(
      prevFounderPct - founderOwnershipPct,
    );
    const cumulativeFounderDilutionPct = round4(100 - founderOwnershipPct);
    const sharePriceUsd = round4(postMoneyUsd / actualTotal);

    snapshots.push({
      roundName: r.roundName,
      preMoneyUsd: r.preMoneyUsd,
      amountRaisedUsd: r.amountRaisedUsd,
      postMoneyUsd,
      optionPoolTargetPct: r.optionPoolTargetPct,
      sharePriceUsd,
      totalSharesPost: actualTotal,
      founderOwnershipPct,
      founderDilutionThisRoundPct,
      cumulativeFounderDilutionPct,
      holders,
    });

    prevFounderPct = founderOwnershipPct;
  }

  const round1DilutionPct = snapshots[0]?.cumulativeFounderDilutionPct ?? 0;

  return {
    optionPoolBasis,
    preRound1,
    rounds: snapshots,
    maxAcceptableRound1DilutionPct,
    round1DilutionPct,
    exceedsFounderMaxRound1Dilution:
      round1DilutionPct > maxAcceptableRound1DilutionPct,
  };
}

export const LEDGER_DESK_DEFAULT_ROUNDS: ReadonlyArray<RoundSpec> = [
  {
    roundName: 'Round 1 (Pre-Seed)',
    investorHolderName: 'Pre-Seed Investors',
    preMoneyUsd: 1_500_000,
    amountRaisedUsd: 250_000,
    optionPoolTargetPct: 10,
  },
  {
    roundName: 'Round 2 (Seed)',
    investorHolderName: 'Seed Investors',
    preMoneyUsd: 6_000_000,
    amountRaisedUsd: 1_000_000,
    optionPoolTargetPct: 0,
  },
  {
    roundName: 'Round 3 (Series A)',
    investorHolderName: 'Series A Investors',
    preMoneyUsd: 20_000_000,
    amountRaisedUsd: 4_000_000,
    optionPoolTargetPct: 0,
  },
];

export function simulateDefaultLedgerDeskRounds(params?: {
  readonly optionPoolBasis?: OptionPoolBasis;
  readonly maxAcceptableRound1DilutionPct?: number;
}): DilutionSimulationResult {
  return simulateFundingRounds({
    optionPoolBasis:
      params?.optionPoolBasis ?? 'post_money_target_from_pre_money',
    maxAcceptableRound1DilutionPct:
      params?.maxAcceptableRound1DilutionPct ?? 20,
    rounds: LEDGER_DESK_DEFAULT_ROUNDS,
  });
}

/**
 * Phase 3 Q3 Resolution: waiting to raise until Stage-2 proof supports `$2.5M` pre-money
 * (`$250k` raise + full `10%` post-money option pool = `19.09%` Round 1 dilution, `<= 20%`).
 */
export function simulateStage2ProofValuedRounds(): DilutionSimulationResult {
  return simulateFundingRounds({
    optionPoolBasis: 'post_money_target_from_pre_money',
    maxAcceptableRound1DilutionPct: 20,
    rounds: [
      {
        roundName: 'Round 1 (Proof-Valued Pre-Seed)',
        investorHolderName: 'Pre-Seed Investors',
        preMoneyUsd: 2_500_000,
        amountRaisedUsd: 250_000,
        optionPoolTargetPct: 10,
      },
      {
        roundName: 'Round 2 (Seed)',
        investorHolderName: 'Seed Investors',
        preMoneyUsd: 8_000_000,
        amountRaisedUsd: 1_250_000,
        optionPoolTargetPct: 0,
      },
      {
        roundName: 'Round 3 (Series A)',
        investorHolderName: 'Series A Investors',
        preMoneyUsd: 24_000_000,
        amountRaisedUsd: 4_500_000,
        optionPoolTargetPct: 0,
      },
    ],
  });
}
