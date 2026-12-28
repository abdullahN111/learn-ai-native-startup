/**
 * Step 36: Monthly Contribution Statement & Provider-Bill Reconciliation (`reports/contribution.ts`).
 *
 * Modelled on Part IV Chapter 37 (37.1–37.4 & 37.8) and Lab 37:
 * - Reads per-job `usage` rows (`006_step25_usage.sql`) per company under Forced Row-Level
 *   Security (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', ...)`).
 * - Separates direct job costs into:
 *     1. AI model calls (computed from exact token counts & published Paid-Tier rates)
 *     2. General Worker / Workflow / DO / R2 / Neon marginal runtime
 *     3. Step 31 Privacy Filter Cloudflare Container (`standard-1`) as its own explicit line
 *     4. Human ACCA reviewer minutes × reviewer hourly cost (deduplicated per `(orgId, jobId)`
 *        so Option A paired `model_call` + `deterministic_step` rows are never double-counted)
 * - Computes **Contribution I** (Revenue − Direct Costs) and **Contribution II**
 *   (Contribution I − Worker & Platform Costs) per customer (anonymized `orgId`, zero customer
 *   names/PII) and per worker capability.
 * - Reconciles statement costs against provider bill totals (Cloudflare, Neon, model providers),
 *   flagging every variance `> 5%` and failing `overallOk` unless explained.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
import { z } from 'zod';
import { UsageRowSchema, type UsageRow } from '../src/usage/types.js';

// Locked FX & Step 31 / Step 13–18 reference constants
export const STEP36_FX_PKR_PER_USD = 276;
export const DEFAULT_REVIEWER_HOURLY_RATE_PKR = 2000; // guessed (Step 13/18 pending Trigger 4)
export const TRIGGER4_MAX_REVIEW_MINUTES = 35;
export const TRIGGER4_MAX_REVIEW_FEE_PKR = 1200;

// Step 31 Cloudflare Containers `standard-1` published rates (`privacy-filter-eval.md` §7)
export const STEP31_CONTAINER_STANDARD_1_RATE_USD_PER_SEC = 0.00002056;
export const STEP31_CONTAINER_AVG_ACTIVE_SECS = 5.83;
export const STEP31_CONTAINER_COST_USD_PER_CALL = Number(
  (
    STEP31_CONTAINER_STANDARD_1_RATE_USD_PER_SEC *
    STEP31_CONTAINER_AVG_ACTIVE_SECS
  ).toFixed(8),
);

export const MODEL_TOKEN_RATES_PER_1M_USD: Readonly<
  Record<string, { readonly inUsd: number; readonly outUsd: number; readonly provider: ProviderKey }>
> = {
  'gemini-3.5-flash-lite': {
    inUsd: 0.3,
    outUsd: 2.5,
    provider: 'google_ai_studio',
  },
  'recorded-primary': {
    inUsd: 0.3,
    outUsd: 2.5,
    provider: 'google_ai_studio',
  },
  'gemini-3-flash-preview': {
    inUsd: 0.5,
    outUsd: 3.0,
    provider: 'google_ai_studio',
  },
  'claude-haiku-4-5': {
    inUsd: 1.0,
    outUsd: 5.0,
    provider: 'anthropic',
  },
  'claude-sonnet-4-5': {
    inUsd: 3.0,
    outUsd: 15.0,
    provider: 'anthropic',
  },
  '@cf/qwen/qwen2.5-72b-instruct': {
    inUsd: 0.051,
    outUsd: 0.34,
    provider: 'workers_ai',
  },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': {
    inUsd: 0.293,
    outUsd: 2.253,
    provider: 'workers_ai',
  },
  'deterministic-code': {
    inUsd: 0,
    outUsd: 0,
    provider: 'cloudflare_workers_runtime',
  },
  'openai/privacy-filter-q4': {
    inUsd: 0,
    outUsd: 0,
    provider: 'cloudflare_containers_privacy_filter',
  },
};

export const ProviderKeySchema = z.enum([
  'google_ai_studio',
  'anthropic',
  'workers_ai',
  'cloudflare_workers_runtime',
  'cloudflare_containers_privacy_filter',
  'neon_postgres',
  'domain_and_misc',
]);
export type ProviderKey = z.infer<typeof ProviderKeySchema>;

export const PlatformCostsInputSchema = z.object({
  label: z.string().min(1),
  cloudflareWorkersPaidUsd: z.number().nonnegative(),
  neonPlanUsd: z.number().nonnegative(),
  domainAndMiscUsd: z.number().nonnegative(),
  workerOpsUsd: z.number().nonnegative().default(0),
});
export type PlatformCostsInput = z.infer<typeof PlatformCostsInputSchema>;

/** Option B Preset 1: Current `$0.00` local dev / deploy-freeze actuals. */
export const DEV_FREEZE_PLATFORM_COSTS: PlatformCostsInput = {
  label: 'Dev Freeze Actual ($0.00/mo)',
  cloudflareWorkersPaidUsd: 0,
  neonPlanUsd: 0,
  domainAndMiscUsd: 0,
  workerOpsUsd: 0,
};

/**
 * Option B Preset 2: Paid-Pilot Pro-Forma fixed monthly platform floor
 * ($5 CF Workers Paid incl. `standard-1` Container allowance + $19 Neon Launch + $2 domain/misc = $26/mo).
 */
export const PAID_PILOT_PLATFORM_COSTS: PlatformCostsInput = {
  label: 'Paid-Pilot Pro-Forma ($26.00/mo)',
  cloudflareWorkersPaidUsd: 5.0,
  neonPlanUsd: 19.0,
  domainAndMiscUsd: 2.0,
  workerOpsUsd: 0,
};

export const MonthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const SafeAnonymizedOrgIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine(
    (v) => !v.includes('@') && !/\d{5}-\d{7}-\d/.test(v),
    'orgId must be an anonymized identifier with zero PII',
  );

export interface CustomerContributionLine {
  readonly orgId: string;
  readonly distinctJobs: number;
  readonly usageRowCount: number;
  readonly privacyFilterCalls: number;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly revenuePkr: number;
  readonly modelCostPkr: number;
  readonly modelCostUsd: number;
  readonly runtimeCostPkr: number;
  readonly runtimeCostUsd: number;
  readonly privacyContainerCostPkr: number;
  readonly privacyContainerCostUsd: number;
  readonly reviewMinutes: number;
  readonly reviewCostPkr: number;
  readonly totalDirectCostPkr: number;
  readonly contribution1Pkr: number;
  readonly contribution1MarginPct: number | null;
  readonly allocatedPlatformCostPkr: number;
  readonly contribution2Pkr: number;
  readonly contribution2MarginPct: number | null;
}

export interface WorkerContributionLine {
  readonly workerName: string;
  readonly workKinds: readonly string[];
  readonly distinctJobs: number;
  readonly usageRowCount: number;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly modelCostPkr: number;
  readonly runtimeCostPkr: number;
  readonly privacyContainerCostPkr: number;
  readonly reviewMinutes: number;
  readonly reviewCostPkr: number;
  readonly totalDirectCostPkr: number;
  readonly allocatedRevenuePkr: number;
  readonly contribution1Pkr: number;
  readonly allocatedPlatformCostPkr: number;
  readonly contribution2Pkr: number;
}

export interface MonthlyContributionStatement {
  readonly month: string;
  readonly datasetLabel: string;
  readonly generatedAt: string;
  readonly fxPkrPerUsd: number;
  readonly reviewerHourlyRatePkr: number;
  readonly platformCostsLabel: string;
  readonly platformCostsUsd: {
    readonly cloudflareWorkersPaidUsd: number;
    readonly neonPlanUsd: number;
    readonly domainAndMiscUsd: number;
    readonly workerOpsUsd: number;
    readonly totalUsd: number;
  };
  readonly platformCostsPkr: {
    readonly cloudflareWorkersPaidPkr: number;
    readonly neonPlanPkr: number;
    readonly domainAndMiscPkr: number;
    readonly workerOpsPkr: number;
    readonly totalPkr: number;
  };
  readonly customers: readonly CustomerContributionLine[];
  readonly workers: readonly WorkerContributionLine[];
  readonly totals: {
    readonly customerCount: number;
    readonly payingCustomerCount: number;
    readonly distinctJobs: number;
    readonly usageRowCount: number;
    readonly privacyFilterCalls: number;
    readonly tokensIn: number;
    readonly tokensOut: number;
    readonly revenuePkr: number;
    readonly modelCostPkr: number;
    readonly modelCostUsd: number;
    readonly runtimeCostPkr: number;
    readonly runtimeCostUsd: number;
    readonly privacyContainerCostPkr: number;
    readonly privacyContainerCostUsd: number;
    readonly reviewMinutes: number;
    readonly reviewCostPkr: number;
    readonly totalDirectCostPkr: number;
    readonly contribution1Pkr: number;
    readonly contribution1MarginPct: number | null;
    readonly totalPlatformCostPkr: number;
    readonly contribution2Pkr: number;
    readonly contribution2MarginPct: number | null;
  };
  readonly statementByProviderUsd: Readonly<Record<ProviderKey, number>>;
}

export interface BuildContributionStatementInput {
  readonly month: string;
  readonly datasetLabel: string;
  readonly usageRows: readonly UsageRow[];
  readonly revenueByOrgPkr: Readonly<Record<string, number>>;
  readonly reviewerHourlyRatePkr?: number;
  readonly fxPkrPerUsd?: number;
  readonly platformCosts?: PlatformCostsInput;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function round6(n: number): number {
  return Number(n.toFixed(6));
}

function computeMarginPct(contribution: number, revenue: number): number | null {
  if (revenue <= 0) return null;
  return round2((contribution / revenue) * 100);
}

export function isPrivacyFilterContainerRow(row: UsageRow): boolean {
  return (
    row.workKind === 'privacy_filter_container' ||
    row.model === 'openai/privacy-filter-q4'
  );
}

export function computeModelTokenCostUsd(
  model: string,
  tokensIn: number,
  tokensOut: number,
): number {
  const rate = MODEL_TOKEN_RATES_PER_1M_USD[model];
  if (!rate) {
    // Fallback to economy default (`gemini-3.5-flash-lite`) if an unknown model appears
    return round6(
      (tokensIn / 1_000_000) * 0.3 + (tokensOut / 1_000_000) * 2.5,
    );
  }
  return round6(
    (tokensIn / 1_000_000) * rate.inUsd + (tokensOut / 1_000_000) * rate.outUsd,
  );
}

export function resolveModelProvider(model: string): ProviderKey {
  return MODEL_TOKEN_RATES_PER_1M_USD[model]?.provider ?? 'google_ai_studio';
}

export function classifyWorkerName(workKind: string): string {
  switch (workKind) {
    case 'privacy_filter_container':
      return 'privacy_filter_container';
    case 'record_expense':
      return 'expense_intake_worker';
    case 'ask_books':
      return 'books_qa_worker';
    case 'categorize_lines':
    case 'start_close_tieout':
    case 'approve_or_reject_close':
      return 'monthly_close_worker';
    default:
      return `worker_${workKind}`;
  }
}

/**
 * Pure deterministic builder for the monthly contribution statement from `usage` rows.
 * Deduplicates `reviewMinutes` per `(orgId, jobId)` using the maximum logged value so Option A
 * paired (`model_call` + `deterministic_step`) rows never double-count ACCA reviewer minutes.
 */
export function buildMonthlyContributionStatement(
  rawInput: BuildContributionStatementInput,
): MonthlyContributionStatement {
  const month = MonthKeySchema.parse(rawInput.month);
  const fxPkrPerUsd = rawInput.fxPkrPerUsd ?? STEP36_FX_PKR_PER_USD;
  const reviewerHourlyRatePkr =
    rawInput.reviewerHourlyRatePkr ?? DEFAULT_REVIEWER_HOURLY_RATE_PKR;
  const platformCosts = PlatformCostsInputSchema.parse(
    rawInput.platformCosts ?? DEV_FREEZE_PLATFORM_COSTS,
  );

  const parsedRows = rawInput.usageRows.map((r) => UsageRowSchema.parse(r));
  for (const r of parsedRows) {
    SafeAnonymizedOrgIdSchema.parse(r.orgId);
  }

  // Collect all orgIds appearing in usage rows (preserving deterministic sorted order)
  const orgIdSet = new Set<string>();
  for (const r of parsedRows) orgIdSet.add(r.orgId);
  const orgIds = [...orgIdSet].sort();

  const totalPlatformUsd = round6(
    platformCosts.cloudflareWorkersPaidUsd +
      platformCosts.neonPlanUsd +
      platformCosts.domainAndMiscUsd +
      platformCosts.workerOpsUsd,
  );
  const totalPlatformPkr = round2(totalPlatformUsd * fxPkrPerUsd);

  const platformCostsPkr = {
    cloudflareWorkersPaidPkr: round2(
      platformCosts.cloudflareWorkersPaidUsd * fxPkrPerUsd,
    ),
    neonPlanPkr: round2(platformCosts.neonPlanUsd * fxPkrPerUsd),
    domainAndMiscPkr: round2(platformCosts.domainAndMiscUsd * fxPkrPerUsd),
    workerOpsPkr: round2(platformCosts.workerOpsUsd * fxPkrPerUsd),
    totalPkr: totalPlatformPkr,
  };

  // Track provider-level USD totals for reconciliation
  const statementByProviderUsd: Record<ProviderKey, number> = {
    google_ai_studio: 0,
    anthropic: 0,
    workers_ai: 0,
    cloudflare_workers_runtime: 0,
    cloudflare_containers_privacy_filter: 0,
    neon_postgres: 0,
    domain_and_misc: 0,
  };

  // Deduplicate review_minutes per (orgId, jobId)
  const jobReviewMinutes = new Map<string, number>();
  const jobWorkerName = new Map<string, string>();
  for (const r of parsedRows) {
    const compositeJobKey = `${r.orgId}::${r.jobId}`;
    if (!jobWorkerName.has(compositeJobKey)) {
      jobWorkerName.set(compositeJobKey, classifyWorkerName(r.workKind));
    }
    if (r.reviewMinutes !== null && r.reviewMinutes > 0) {
      const prev = jobReviewMinutes.get(compositeJobKey) ?? 0;
      if (r.reviewMinutes > prev) {
        jobReviewMinutes.set(compositeJobKey, r.reviewMinutes);
      }
    }
  }

  // Per-customer accumulation
  interface CustAcc {
    jobs: Set<string>;
    usageRowCount: number;
    privacyFilterCalls: number;
    tokensIn: number;
    tokensOut: number;
    modelCostUsd: number;
    runtimeCostUsd: number;
    privacyContainerCostUsd: number;
  }

  interface WorkerAcc {
    workKinds: Set<string>;
    jobs: Set<string>;
    usageRowCount: number;
    tokensIn: number;
    tokensOut: number;
    modelCostUsd: number;
    runtimeCostUsd: number;
    privacyContainerCostUsd: number;
    reviewMinutes: number;
  }

  const custMap = new Map<string, CustAcc>();
  const workerMap = new Map<string, WorkerAcc>();

  for (const orgId of orgIds) {
    custMap.set(orgId, {
      jobs: new Set(),
      usageRowCount: 0,
      privacyFilterCalls: 0,
      tokensIn: 0,
      tokensOut: 0,
      modelCostUsd: 0,
      runtimeCostUsd: 0,
      privacyContainerCostUsd: 0,
    });
  }

  for (const r of parsedRows) {
    const cAcc = custMap.get(r.orgId)!;
    const workerName = classifyWorkerName(r.workKind);
    let wAcc = workerMap.get(workerName);
    if (!wAcc) {
      wAcc = {
        workKinds: new Set(),
        jobs: new Set(),
        usageRowCount: 0,
        tokensIn: 0,
        tokensOut: 0,
        modelCostUsd: 0,
        runtimeCostUsd: 0,
        privacyContainerCostUsd: 0,
        reviewMinutes: 0,
      };
      workerMap.set(workerName, wAcc);
    }

    const compositeJobKey = `${r.orgId}::${r.jobId}`;
    cAcc.jobs.add(r.jobId);
    cAcc.usageRowCount += 1;
    cAcc.tokensIn += r.tokensIn;
    cAcc.tokensOut += r.tokensOut;

    wAcc.workKinds.add(r.workKind);
    wAcc.jobs.add(compositeJobKey);
    wAcc.usageRowCount += 1;
    wAcc.tokensIn += r.tokensIn;
    wAcc.tokensOut += r.tokensOut;

    if (isPrivacyFilterContainerRow(r)) {
      const containerUsd = r.costUsd;
      cAcc.privacyFilterCalls += 1;
      cAcc.privacyContainerCostUsd += containerUsd;
      wAcc.privacyContainerCostUsd += containerUsd;
      statementByProviderUsd.cloudflare_containers_privacy_filter +=
        containerUsd;
    } else if (r.callKind === 'model_call') {
      const tokenUsd = computeModelTokenCostUsd(
        r.model,
        r.tokensIn,
        r.tokensOut,
      );
      const effectiveModelUsd = Math.min(r.costUsd, tokenUsd);
      const residualRuntimeUsd = Math.max(0, r.costUsd - effectiveModelUsd);

      cAcc.modelCostUsd += effectiveModelUsd;
      cAcc.runtimeCostUsd += residualRuntimeUsd;
      wAcc.modelCostUsd += effectiveModelUsd;
      wAcc.runtimeCostUsd += residualRuntimeUsd;

      const provider = resolveModelProvider(r.model);
      statementByProviderUsd[provider] += effectiveModelUsd;
      // Split marginal runtime 65% Cloudflare Workers/DO/Workflow / 35% Neon compute
      statementByProviderUsd.cloudflare_workers_runtime +=
        residualRuntimeUsd * 0.65;
      statementByProviderUsd.neon_postgres += residualRuntimeUsd * 0.35;
    } else {
      // Deterministic Worker / Workflow / Neon step
      cAcc.runtimeCostUsd += r.costUsd;
      wAcc.runtimeCostUsd += r.costUsd;
      statementByProviderUsd.cloudflare_workers_runtime += r.costUsd * 0.65;
      statementByProviderUsd.neon_postgres += r.costUsd * 0.35;
    }
  }

  // Assign deduplicated review minutes per worker
  for (const [compositeJobKey, mins] of jobReviewMinutes.entries()) {
    const wName = jobWorkerName.get(compositeJobKey);
    if (wName && workerMap.has(wName)) {
      workerMap.get(wName)!.reviewMinutes += mins;
    }
  }

  const perCustomerPlatformPkr =
    orgIds.length > 0 ? totalPlatformPkr / orgIds.length : 0;

  const customers: CustomerContributionLine[] = orgIds.map((orgId) => {
    const acc = custMap.get(orgId)!;
    let reviewMinutes = 0;
    for (const jobId of acc.jobs) {
      reviewMinutes += jobReviewMinutes.get(`${orgId}::${jobId}`) ?? 0;
    }
    const revenuePkr = round2(rawInput.revenueByOrgPkr[orgId] ?? 0);
    const modelCostUsd = round6(acc.modelCostUsd);
    const runtimeCostUsd = round6(acc.runtimeCostUsd);
    const privacyContainerCostUsd = round6(acc.privacyContainerCostUsd);

    const modelCostPkr = round2(modelCostUsd * fxPkrPerUsd);
    const runtimeCostPkr = round2(runtimeCostUsd * fxPkrPerUsd);
    const privacyContainerCostPkr = round2(
      privacyContainerCostUsd * fxPkrPerUsd,
    );
    const reviewCostPkr = round2((reviewMinutes / 60) * reviewerHourlyRatePkr);
    const totalDirectCostPkr = round2(
      modelCostPkr + runtimeCostPkr + privacyContainerCostPkr + reviewCostPkr,
    );
    const contribution1Pkr = round2(revenuePkr - totalDirectCostPkr);
    const allocatedPlatformCostPkr = round2(perCustomerPlatformPkr);
    const contribution2Pkr = round2(
      contribution1Pkr - allocatedPlatformCostPkr,
    );

    return {
      orgId,
      distinctJobs: acc.jobs.size,
      usageRowCount: acc.usageRowCount,
      privacyFilterCalls: acc.privacyFilterCalls,
      tokensIn: acc.tokensIn,
      tokensOut: acc.tokensOut,
      revenuePkr,
      modelCostPkr,
      modelCostUsd,
      runtimeCostPkr,
      runtimeCostUsd,
      privacyContainerCostPkr,
      privacyContainerCostUsd,
      reviewMinutes: round2(reviewMinutes),
      reviewCostPkr,
      totalDirectCostPkr,
      contribution1Pkr,
      contribution1MarginPct: computeMarginPct(contribution1Pkr, revenuePkr),
      allocatedPlatformCostPkr,
      contribution2Pkr,
      contribution2MarginPct: computeMarginPct(contribution2Pkr, revenuePkr),
    };
  });

  const totalRevenuePkr = round2(
    customers.reduce((sum, c) => sum + c.revenuePkr, 0),
  );
  const totalDirectAllWorkersPkr = [...workerMap.values()].reduce((sum, w) => {
    const direct =
      (w.modelCostUsd + w.runtimeCostUsd + w.privacyContainerCostUsd) *
        fxPkrPerUsd +
      (w.reviewMinutes / 60) * reviewerHourlyRatePkr;
    return sum + direct;
  }, 0);

  // Allocate revenue & platform costs proportionally to direct cost share across workers
  // (or equally if direct costs are 0) so worker Contribution I & II reconcile cleanly to totals.
  const workerNames = [...workerMap.keys()].sort();
  const workers: WorkerContributionLine[] = workerNames.map((workerName) => {
    const w = workerMap.get(workerName)!;
    const modelCostPkr = round2(w.modelCostUsd * fxPkrPerUsd);
    const runtimeCostPkr = round2(w.runtimeCostUsd * fxPkrPerUsd);
    const privacyContainerCostPkr = round2(
      w.privacyContainerCostUsd * fxPkrPerUsd,
    );
    const reviewCostPkr = round2(
      (w.reviewMinutes / 60) * reviewerHourlyRatePkr,
    );
    const totalDirectCostPkr = round2(
      modelCostPkr + runtimeCostPkr + privacyContainerCostPkr + reviewCostPkr,
    );
    const share =
      totalDirectAllWorkersPkr > 0
        ? totalDirectCostPkr / totalDirectAllWorkersPkr
        : workerNames.length > 0
          ? 1 / workerNames.length
          : 0;
    const allocatedRevenuePkr = round2(totalRevenuePkr * share);
    const contribution1Pkr = round2(allocatedRevenuePkr - totalDirectCostPkr);
    const allocatedPlatformCostPkr = round2(totalPlatformPkr * share);
    const contribution2Pkr = round2(
      contribution1Pkr - allocatedPlatformCostPkr,
    );

    return {
      workerName,
      workKinds: [...w.workKinds].sort(),
      distinctJobs: w.jobs.size,
      usageRowCount: w.usageRowCount,
      tokensIn: w.tokensIn,
      tokensOut: w.tokensOut,
      modelCostPkr,
      runtimeCostPkr,
      privacyContainerCostPkr,
      reviewMinutes: round2(w.reviewMinutes),
      reviewCostPkr,
      totalDirectCostPkr,
      allocatedRevenuePkr,
      contribution1Pkr,
      allocatedPlatformCostPkr,
      contribution2Pkr,
    };
  });

  const totalsModelUsd = round6(
    customers.reduce((s, c) => s + c.modelCostUsd, 0),
  );
  const totalsRuntimeUsd = round6(
    customers.reduce((s, c) => s + c.runtimeCostUsd, 0),
  );
  const totalsContainerUsd = round6(
    customers.reduce((s, c) => s + c.privacyContainerCostUsd, 0),
  );
  const totalsModelPkr = round2(
    customers.reduce((s, c) => s + c.modelCostPkr, 0),
  );
  const totalsRuntimePkr = round2(
    customers.reduce((s, c) => s + c.runtimeCostPkr, 0),
  );
  const totalsContainerPkr = round2(
    customers.reduce((s, c) => s + c.privacyContainerCostPkr, 0),
  );
  const totalsReviewMins = round2(
    customers.reduce((s, c) => s + c.reviewMinutes, 0),
  );
  const totalsReviewPkr = round2(
    customers.reduce((s, c) => s + c.reviewCostPkr, 0),
  );
  const totalsDirectPkr = round2(
    customers.reduce((s, c) => s + c.totalDirectCostPkr, 0),
  );
  const totalsContrib1Pkr = round2(totalRevenuePkr - totalsDirectPkr);
  const totalsContrib2Pkr = round2(totalsContrib1Pkr - totalPlatformPkr);

  const normalizedProviders: Record<ProviderKey, number> = {
    google_ai_studio: round6(statementByProviderUsd.google_ai_studio),
    anthropic: round6(statementByProviderUsd.anthropic),
    workers_ai: round6(statementByProviderUsd.workers_ai),
    cloudflare_workers_runtime: round6(
      statementByProviderUsd.cloudflare_workers_runtime,
    ),
    cloudflare_containers_privacy_filter: round6(
      statementByProviderUsd.cloudflare_containers_privacy_filter,
    ),
    neon_postgres: round6(statementByProviderUsd.neon_postgres),
    domain_and_misc: round6(statementByProviderUsd.domain_and_misc),
  };

  return {
    month,
    datasetLabel: rawInput.datasetLabel,
    generatedAt: new Date().toISOString(),
    fxPkrPerUsd,
    reviewerHourlyRatePkr,
    platformCostsLabel: platformCosts.label,
    platformCostsUsd: {
      cloudflareWorkersPaidUsd: platformCosts.cloudflareWorkersPaidUsd,
      neonPlanUsd: platformCosts.neonPlanUsd,
      domainAndMiscUsd: platformCosts.domainAndMiscUsd,
      workerOpsUsd: platformCosts.workerOpsUsd,
      totalUsd: totalPlatformUsd,
    },
    platformCostsPkr,
    customers,
    workers,
    totals: {
      customerCount: customers.length,
      payingCustomerCount: customers.filter((c) => c.revenuePkr > 0).length,
      distinctJobs: customers.reduce((s, c) => s + c.distinctJobs, 0),
      usageRowCount: customers.reduce((s, c) => s + c.usageRowCount, 0),
      privacyFilterCalls: customers.reduce(
        (s, c) => s + c.privacyFilterCalls,
        0,
      ),
      tokensIn: customers.reduce((s, c) => s + c.tokensIn, 0),
      tokensOut: customers.reduce((s, c) => s + c.tokensOut, 0),
      revenuePkr: totalRevenuePkr,
      modelCostPkr: totalsModelPkr,
      modelCostUsd: totalsModelUsd,
      runtimeCostPkr: totalsRuntimePkr,
      runtimeCostUsd: totalsRuntimeUsd,
      privacyContainerCostPkr: totalsContainerPkr,
      privacyContainerCostUsd: totalsContainerUsd,
      reviewMinutes: totalsReviewMins,
      reviewCostPkr: totalsReviewPkr,
      totalDirectCostPkr: totalsDirectPkr,
      contribution1Pkr: totalsContrib1Pkr,
      contribution1MarginPct: computeMarginPct(
        totalsContrib1Pkr,
        totalRevenuePkr,
      ),
      totalPlatformCostPkr: totalPlatformPkr,
      contribution2Pkr: totalsContrib2Pkr,
      contribution2MarginPct: computeMarginPct(
        totalsContrib2Pkr,
        totalRevenuePkr,
      ),
    },
    statementByProviderUsd: normalizedProviders,
  };
}

// ---------------------------------------------------------------------------
// Provider-Bill Reconciliation (`> 5%` variance detection & explanation)
// ---------------------------------------------------------------------------

export const ProviderBillInputSchema = z.object({
  provider: ProviderKeySchema,
  service: z.string().min(1),
  billUsd: z.number().nonnegative(),
  explanation: z.string().min(1).optional(),
});
export type ProviderBillInput = z.infer<typeof ProviderBillInputSchema>;

export interface ProviderReconciliationLine {
  readonly provider: ProviderKey;
  readonly service: string;
  readonly statementUsd: number;
  readonly billUsd: number;
  readonly varianceUsd: number;
  readonly variancePct: number;
  readonly exceedsThreshold: boolean;
  readonly status: 'reconciled' | 'explained_variance' | 'unexplained_variance';
  readonly explanation: string | null;
}

export interface ProviderReconciliationResult {
  readonly thresholdPct: number;
  readonly totalStatementUsd: number;
  readonly totalBillUsd: number;
  readonly totalVarianceUsd: number;
  readonly totalVariancePct: number;
  readonly reconciledCount: number;
  readonly explainedVarianceCount: number;
  readonly unexplainedCount: number;
  readonly overallOk: boolean;
  readonly lines: readonly ProviderReconciliationLine[];
}

export function reconcileProviderBills(params: {
  readonly statementByProviderUsd: Readonly<Partial<Record<ProviderKey, number>>>;
  readonly bills: readonly ProviderBillInput[];
  readonly thresholdPct?: number;
}): ProviderReconciliationResult {
  const thresholdPct = params.thresholdPct ?? 5;
  const parsedBills = params.bills.map((b) => ProviderBillInputSchema.parse(b));

  const lines: ProviderReconciliationLine[] = parsedBills.map((bill) => {
    const statementUsd = round6(
      params.statementByProviderUsd[bill.provider] ?? 0,
    );
    const billUsd = round6(bill.billUsd);
    const varianceUsd = round6(billUsd - statementUsd);

    let variancePct: number;
    if (statementUsd === 0 && billUsd === 0) {
      variancePct = 0;
    } else if (statementUsd === 0 && billUsd > 0) {
      variancePct = 100;
    } else {
      variancePct = round2((varianceUsd / statementUsd) * 100);
    }

    const exceedsThreshold = Math.abs(variancePct) > thresholdPct;
    const explanation = bill.explanation?.trim() || null;

    let status: 'reconciled' | 'explained_variance' | 'unexplained_variance';
    if (!exceedsThreshold) {
      status = 'reconciled';
    } else if (explanation) {
      status = 'explained_variance';
    } else {
      status = 'unexplained_variance';
    }

    return {
      provider: bill.provider,
      service: bill.service,
      statementUsd,
      billUsd,
      varianceUsd,
      variancePct,
      exceedsThreshold,
      status,
      explanation,
    };
  });

  const totalStatementUsd = round6(
    lines.reduce((s, l) => s + l.statementUsd, 0),
  );
  const totalBillUsd = round6(lines.reduce((s, l) => s + l.billUsd, 0));
  const totalVarianceUsd = round6(totalBillUsd - totalStatementUsd);
  const totalVariancePct =
    totalStatementUsd === 0 && totalBillUsd === 0
      ? 0
      : totalStatementUsd === 0
        ? 100
        : round2((totalVarianceUsd / totalStatementUsd) * 100);

  const reconciledCount = lines.filter((l) => l.status === 'reconciled').length;
  const explainedVarianceCount = lines.filter(
    (l) => l.status === 'explained_variance',
  ).length;
  const unexplainedCount = lines.filter(
    (l) => l.status === 'unexplained_variance',
  ).length;

  return {
    thresholdPct,
    totalStatementUsd,
    totalBillUsd,
    totalVarianceUsd,
    totalVariancePct,
    reconciledCount,
    explainedVarianceCount,
    unexplainedCount,
    overallOk: unexplainedCount === 0,
    lines,
  };
}

/** Decision 3 Part A: Actual `$0.00` dev-account provider bills during our active freeze. */
export const DEV_FREEZE_ZERO_BILLS: readonly ProviderBillInput[] = [
  {
    provider: 'google_ai_studio',
    service: 'Google AI Studio (Gemini Paid Tier — freeze active)',
    billUsd: 0,
  },
  {
    provider: 'anthropic',
    service: 'Anthropic API (Optional fallback — freeze active)',
    billUsd: 0,
  },
  {
    provider: 'cloudflare_workers_runtime',
    service: 'Cloudflare Workers / Workflows / DO / R2 (Free local dev)',
    billUsd: 0,
  },
  {
    provider: 'cloudflare_containers_privacy_filter',
    service: 'Cloudflare Containers standard-1 (not yet deployed)',
    billUsd: 0,
  },
  {
    provider: 'neon_postgres',
    service: 'Neon Postgres (Free Tier dev branch)',
    billUsd: 0,
  },
];

/**
 * Decision 3 Part B: Synthetic Paid-Pilot bill fixture proving `> 5%` variance detection
 * and structured explanations (fixed plan floors + non-tenant eval/retry overhead).
 */
export const SYNTHETIC_PAID_PILOT_BILL_FIXTURE: readonly ProviderBillInput[] = [
  {
    provider: 'google_ai_studio',
    service: 'Google AI Studio — Gemini 3.5 Flash-Lite Paid Tier',
    billUsd: 1.41,
    explanation:
      'Bill is +11.4% above 4-shop tenant usage rows ($1.266) because weekly synthetic Promptfoo regression evals and 2 transient HTTP 429 retries were billed at the workspace level outside tenant job rows.',
  },
  {
    provider: 'anthropic',
    service: 'Anthropic API — Claude Sonnet 4.5 (Shop 03 Exception Escalation)',
    billUsd: 0.22,
  },
  {
    provider: 'cloudflare_workers_runtime',
    service: 'Cloudflare Workers Paid Plan ($5.00/mo base floor)',
    billUsd: 5.0,
    explanation:
      'Fixed $5.00/mo Workers Paid base subscription floor exceeds 4-shop marginal request usage ($0.300); fixed floor is accounted for in Contribution II, not Contribution I.',
  },
  {
    provider: 'cloudflare_containers_privacy_filter',
    service: 'Cloudflare Containers standard-1 (Step 31 Privacy Filter)',
    billUsd: 0.0,
    explanation:
      'Active container compute ($0.072 marginal equivalent across 600 calls, ~0.97 active hr) is 100% absorbed inside the $5.00 Workers Paid plan included allowance (25 GiB-hrs memory + 375 vCPU-min/mo); $0.00 overage billed.',
  },
  {
    provider: 'neon_postgres',
    service: 'Neon Postgres Launch Plan ($19.00/mo base floor)',
    billUsd: 19.0,
    explanation:
      'Fixed $19.00/mo Neon Launch plan minimum (autoscaling + 7-day PITR) exceeds 4-shop marginal query compute ($0.162); fixed floor belongs in Contribution II platform costs.',
  },
];

// ---------------------------------------------------------------------------
// Forced-RLS Neon Postgres Reader & Deterministic Synthetic Cohort Seeder
// ---------------------------------------------------------------------------

export const STEP36_SYNTHETIC_ORG_IDS = [
  'org_synth_s36_shop01',
  'org_synth_s36_shop02',
  'org_synth_s36_shop03',
  'org_synth_s36_shop04',
] as const;

export const STEP36_SYNTHETIC_REVENUE_PKR: Readonly<Record<string, number>> = {
  org_synth_s36_shop01: 3500, // Clean paying shop
  org_synth_s36_shop02: 3500, // Baseline paying shop
  org_synth_s36_shop03: 3500, // Messy high-exception paying shop
  org_synth_s36_shop04: 0, // Free Month-1 Diagnostic shop (exposes negative Contribution I)
};

function monthDateBounds(month: string): {
  readonly startIso: string;
  readonly endIso: string;
} {
  const [yStr, mStr] = MonthKeySchema.parse(month).split('-');
  const year = Number(yStr);
  const monthNum = Number(mStr);
  const start = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthNum, 1, 0, 0, 0));
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

async function withTenantRlsTx<T>(
  pool: PgPool,
  orgId: string,
  fn: (client: PgPoolClient) => Promise<T>,
): Promise<T> {
  SafeAnonymizedOrgIdSchema.parse(orgId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query("SELECT set_config('app.current_org_id', $1, true)", [
      orgId,
    ]);
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error on closed connection
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Fetches one company's monthly `usage` rows strictly under Forced RLS
 * (`SET LOCAL ROLE ledger_desk_app` + `app.current_org_id`).
 */
export async function fetchCompanyMonthlyUsageUnderRls(
  pool: PgPool,
  orgId: string,
  month: string,
): Promise<UsageRow[]> {
  const { startIso, endIso } = monthDateBounds(month);
  return withTenantRlsTx(pool, orgId, async (client) => {
    const res = await client.query<{
      usage_id: string;
      org_id: string;
      job_id: string;
      correlation_id: string;
      channel: string;
      call_kind: string;
      work_kind: string;
      model: string;
      tokens_in: number;
      tokens_out: number;
      cost_usd: string;
      cost_pkr: string;
      review_minutes: string | null;
      accepted_or_corrected: string;
      created_at: Date;
    }>(
      `SELECT usage_id, org_id, job_id, correlation_id, channel, call_kind,
              work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
              review_minutes, accepted_or_corrected, created_at
       FROM usage
       WHERE created_at >= $1 AND created_at < $2
       ORDER BY created_at ASC, usage_id ASC`,
      [startIso, endIso],
    );

    const rows = res.rows.map((r) =>
      UsageRowSchema.parse({
        usageId: r.usage_id,
        orgId: r.org_id,
        jobId: r.job_id,
        correlationId: r.correlation_id,
        channel: r.channel,
        callKind: r.call_kind,
        workKind: r.work_kind,
        model: r.model,
        tokensIn: Number(r.tokens_in),
        tokensOut: Number(r.tokens_out),
        costUsd: Number(r.cost_usd),
        costPkr: Number(r.cost_pkr),
        reviewMinutes:
          r.review_minutes === null ? null : Number(r.review_minutes),
        acceptedOrCorrected: r.accepted_or_corrected,
        createdAt: r.created_at.toISOString(),
      }),
    );

    // Defense-in-depth assertion that Forced RLS never leaked another tenant's row
    for (const row of rows) {
      if (row.orgId !== orgId) {
        throw new Error(
          `CRITICAL TENANT ISOLATION VIOLATION: expected ${orgId}, saw ${row.orgId}`,
        );
      }
    }
    return rows;
  });
}

export async function buildMonthlyContributionFromNeon(
  pool: PgPool,
  params: {
    readonly month: string;
    readonly orgIds: readonly string[];
    readonly revenueByOrgPkr: Readonly<Record<string, number>>;
    readonly reviewerHourlyRatePkr?: number;
    readonly fxPkrPerUsd?: number;
    readonly platformCosts?: PlatformCostsInput;
    readonly datasetLabel: string;
  },
): Promise<MonthlyContributionStatement> {
  const allRows: UsageRow[] = [];
  for (const orgId of params.orgIds) {
    const companyRows = await fetchCompanyMonthlyUsageUnderRls(
      pool,
      orgId,
      params.month,
    );
    allRows.push(...companyRows);
  }

  return buildMonthlyContributionStatement({
    month: params.month,
    datasetLabel: params.datasetLabel,
    usageRows: allRows,
    revenueByOrgPkr: params.revenueByOrgPkr,
    reviewerHourlyRatePkr:
      params.reviewerHourlyRatePkr ?? DEFAULT_REVIEWER_HOURLY_RATE_PKR,
    fxPkrPerUsd: params.fxPkrPerUsd ?? STEP36_FX_PKR_PER_USD,
    platformCosts: params.platformCosts ?? DEV_FREEZE_PLATFORM_COSTS,
  });
}

interface SynthShopProfile {
  readonly orgId: string;
  readonly tag: string;
  readonly reviewMinutes: number;
  readonly closeOutcome: 'accepted' | 'corrected';
  readonly tokenScale: number;
  readonly privacyContainerCalls: number;
  readonly sonnetEscalationTokens?: {
    readonly tokensIn: number;
    readonly tokensOut: number;
  };
}

const STEP36_SYNTH_PROFILES: readonly SynthShopProfile[] = [
  {
    orgId: 'org_synth_s36_shop01',
    tag: 's01',
    reviewMinutes: 22,
    closeOutcome: 'accepted',
    tokenScale: 0.82,
    privacyContainerCalls: 120,
  },
  {
    orgId: 'org_synth_s36_shop02',
    tag: 's02',
    reviewMinutes: 25,
    closeOutcome: 'accepted',
    tokenScale: 1.0,
    privacyContainerCalls: 150,
  },
  {
    orgId: 'org_synth_s36_shop03',
    tag: 's03',
    reviewMinutes: 52,
    closeOutcome: 'corrected',
    tokenScale: 1.35,
    privacyContainerCalls: 220,
    sonnetEscalationTokens: { tokensIn: 36_000, tokensOut: 7_200 },
  },
  {
    orgId: 'org_synth_s36_shop04',
    tag: 's04',
    reviewMinutes: 28,
    closeOutcome: 'accepted',
    tokenScale: 0.72,
    privacyContainerCalls: 110,
  },
];

function buildSyntheticRowsForShop(
  profile: SynthShopProfile,
  month: string,
): UsageRow[] {
  const { startIso } = monthDateBounds(month);
  const baseDate = new Date(startIso);
  const atDay = (dayOffset: number, hour: number): string => {
    const d = new Date(baseDate.getTime());
    d.setUTCDate(d.getUTCDate() + dayOffset);
    d.setUTCHours(hour, 0, 0, 0);
    return d.toISOString();
  };

  const rows: UsageRow[] = [];
  const scaleInt = (n: number) => Math.round(n * profile.tokenScale);

  const pushPairedJob = (p: {
    suffix: string;
    day: number;
    channel: UsageRow['channel'];
    workKind: string;
    model: string;
    tokensIn: number;
    tokensOut: number;
    modelRuntimeUsd: number;
    detRuntimeUsd: number;
    outcome: UsageRow['acceptedOrCorrected'];
    reviewMinutes: number | null;
  }) => {
    const tokenUsd = computeModelTokenCostUsd(p.model, p.tokensIn, p.tokensOut);
    const modelTotalUsd = round6(tokenUsd + p.modelRuntimeUsd);
    const detTotalUsd = round6(p.detRuntimeUsd);
    const jobId = `job_s36_${profile.tag}_${month}_${p.suffix}`;
    const corrId = `corr_s36${profile.tag}${p.suffix.replace(/[^a-z0-9]/gi, '').slice(0, 8)}`.padEnd(
      18,
      '0',
    );

    rows.push({
      usageId: `usg_s36_${profile.tag}_${month}_${p.suffix}_m`,
      orgId: profile.orgId,
      jobId,
      correlationId: corrId,
      channel: p.channel,
      callKind: 'model_call',
      workKind: p.workKind,
      model: p.model,
      tokensIn: p.tokensIn,
      tokensOut: p.tokensOut,
      costUsd: modelTotalUsd,
      costPkr: Number((modelTotalUsd * STEP36_FX_PKR_PER_USD).toFixed(4)),
      reviewMinutes: p.reviewMinutes,
      acceptedOrCorrected: p.outcome,
      createdAt: atDay(p.day, 10),
    });

    rows.push({
      usageId: `usg_s36_${profile.tag}_${month}_${p.suffix}_d`,
      orgId: profile.orgId,
      jobId,
      correlationId: corrId,
      channel: p.channel,
      callKind: 'deterministic_step',
      workKind: p.workKind,
      model: 'deterministic-code',
      tokensIn: 0,
      tokensOut: 0,
      costUsd: detTotalUsd,
      costPkr: Number((detTotalUsd * STEP36_FX_PKR_PER_USD).toFixed(4)),
      reviewMinutes: p.reviewMinutes, // Deliberately echoed on Option A pair to test deduplication
      acceptedOrCorrected: p.outcome,
      createdAt: atDay(p.day, 10),
    });
  };

  // 1. WhatsApp receipt & expense intake
  pushPairedJob({
    suffix: 'exp',
    day: 8,
    channel: 'whatsapp',
    workKind: 'record_expense',
    model: 'gemini-3.5-flash-lite',
    tokensIn: scaleInt(270_000),
    tokensOut: scaleInt(52_500),
    modelRuntimeUsd: 0.025,
    detRuntimeUsd: 0.025,
    outcome: 'accepted',
    reviewMinutes: null,
  });

  // 2. Routine KSoR categorization on Pi Durable Worker
  pushPairedJob({
    suffix: 'cat',
    day: 16,
    channel: 'worker',
    workKind: 'categorize_lines',
    model: 'gemini-3.5-flash-lite',
    tokensIn: scaleInt(98_000),
    tokensOut: scaleInt(24_500),
    modelRuntimeUsd: 0.012,
    detRuntimeUsd: 0.013,
    outcome: profile.closeOutcome,
    reviewMinutes: null,
  });

  // 3. Owner Q&A via Stateless /mcp connector
  pushPairedJob({
    suffix: 'qa',
    day: 21,
    channel: 'mcp',
    workKind: 'ask_books',
    model: 'gemini-3.5-flash-lite',
    tokensIn: scaleInt(18_000),
    tokensOut: scaleInt(3_000),
    modelRuntimeUsd: 0.005,
    detRuntimeUsd: 0.005,
    outcome: 'not_applicable',
    reviewMinutes: null,
  });

  // 4. Monthly Close Workflow tie-out + ACCA human review minutes
  pushPairedJob({
    suffix: 'cls',
    day: 27,
    channel: 'workflow',
    workKind: 'start_close_tieout',
    model: 'gemini-3.5-flash-lite',
    tokensIn: scaleInt(12_000),
    tokensOut: scaleInt(2_400),
    modelRuntimeUsd: 0.012,
    detRuntimeUsd: 0.013,
    outcome: profile.closeOutcome,
    reviewMinutes: profile.reviewMinutes,
  });

  // 5. Optional Sonnet exception escalation (messy shop 03)
  if (profile.sonnetEscalationTokens) {
    pushPairedJob({
      suffix: 'esc',
      day: 27,
      channel: 'workflow',
      workKind: 'categorize_lines',
      model: 'claude-sonnet-4-5',
      tokensIn: profile.sonnetEscalationTokens.tokensIn,
      tokensOut: profile.sonnetEscalationTokens.tokensOut,
      modelRuntimeUsd: 0.006,
      detRuntimeUsd: 0.004,
      outcome: 'corrected',
      reviewMinutes: null,
    });
  }

  // 6. Signed HTTP ACCA approval gate (pure deterministic code, 0 tokens)
  rows.push({
    usageId: `usg_s36_${profile.tag}_${month}_app_d`,
    orgId: profile.orgId,
    jobId: `job_s36_${profile.tag}_${month}_app`,
    correlationId: `corr_s36${profile.tag}approve00`,
    channel: 'http',
    callKind: 'deterministic_step',
    workKind: 'approve_or_reject_close',
    model: 'deterministic-code',
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0.003,
    costPkr: Number((0.003 * STEP36_FX_PKR_PER_USD).toFixed(4)),
    reviewMinutes: null,
    acceptedOrCorrected: profile.closeOutcome,
    createdAt: atDay(28, 14),
  });

  // 7. Explicit Step 31 Privacy Filter Container (`standard-1`) monthly invocation roll-up
  const containerUsd = round6(
    profile.privacyContainerCalls * STEP31_CONTAINER_COST_USD_PER_CALL,
  );
  rows.push({
    usageId: `usg_s36_${profile.tag}_${month}_prv_c`,
    orgId: profile.orgId,
    jobId: `job_s36_${profile.tag}_${month}_prv`,
    correlationId: `corr_s36${profile.tag}privacy00`,
    channel: 'worker',
    callKind: 'deterministic_step',
    workKind: 'privacy_filter_container',
    model: 'openai/privacy-filter-q4',
    tokensIn: 0,
    tokensOut: 0,
    costUsd: containerUsd,
    costPkr: Number((containerUsd * STEP36_FX_PKR_PER_USD).toFixed(4)),
    reviewMinutes: null,
    acceptedOrCorrected: 'not_applicable',
    createdAt: atDay(28, 15),
  });

  return rows;
}

/**
 * Idempotently seeds the deterministic 4-shop Step 36 synthetic monthly cohort on Neon `dev`
 * (or CI ephemeral Postgres 16). Strictly restricted to `org_synth_s36_*` synthetic tenants.
 * Writes every `usage` row inside a per-company Forced-RLS transaction (`ledger_desk_app`).
 */
export async function seedStep36SyntheticCohort(
  pool: PgPool,
  month = '2026-11',
): Promise<{
  readonly month: string;
  readonly orgIds: readonly string[];
  readonly rowsWritten: number;
}> {
  MonthKeySchema.parse(month);

  // Ensure the 4 synthetic tenant parent rows exist in `companies`
  const setupClient = await pool.connect();
  try {
    for (const orgId of STEP36_SYNTHETIC_ORG_IDS) {
      if (!orgId.startsWith('org_synth_s36_')) {
        throw new Error(`Refusing to seed non-synthetic orgId: ${orgId}`);
      }
      await setupClient.query(
        `INSERT INTO companies (org_id, adapter_kind)
         VALUES ($1, 'native-neon')
         ON CONFLICT (org_id) DO NOTHING`,
        [orgId],
      );
    }
  } finally {
    setupClient.release();
  }

  let rowsWritten = 0;
  for (const profile of STEP36_SYNTH_PROFILES) {
    const rows = buildSyntheticRowsForShop(profile, month);
    await withTenantRlsTx(pool, profile.orgId, async (client) => {
      for (const row of rows) {
        await client.query(
          `INSERT INTO usage (
             usage_id, org_id, job_id, correlation_id, channel, call_kind,
             work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
             review_minutes, accepted_or_corrected, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11, $12,
             $13, $14, $15
           )
           ON CONFLICT (usage_id) DO UPDATE SET
             tokens_in = EXCLUDED.tokens_in,
             tokens_out = EXCLUDED.tokens_out,
             cost_usd = EXCLUDED.cost_usd,
             cost_pkr = EXCLUDED.cost_pkr,
             review_minutes = EXCLUDED.review_minutes,
             accepted_or_corrected = EXCLUDED.accepted_or_corrected,
             created_at = EXCLUDED.created_at`,
          [
            row.usageId,
            row.orgId,
            row.jobId,
            row.correlationId,
            row.channel,
            row.callKind,
            row.workKind,
            row.model,
            row.tokensIn,
            row.tokensOut,
            row.costUsd,
            row.costPkr,
            row.reviewMinutes,
            row.acceptedOrCorrected,
            row.createdAt,
          ],
        );
        rowsWritten += 1;
      }
    });
  }

  return {
    month,
    orgIds: STEP36_SYNTHETIC_ORG_IDS,
    rowsWritten,
  };
}
