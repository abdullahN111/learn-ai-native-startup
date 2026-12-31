/**
 * Step 42: Scheduled Weekly Metrics Brief (`src/operations/weekly-brief.ts`).
 *
 * Built strictly from `venture/docs/operations/specs/weekly-metrics-brief.md` (`SPEC-042`):
 * - 100% deterministic TypeScript ($0.00 LLM spend) combining Forced-RLS `usage` metrics,
 *   Step 36 contribution figures, and Step 41 funnel/CAC snapshots into a one-page Monday brief.
 * - Computes week-over-week biggest mover (`biggestMover`) and deterministic guardrail alerts
 *   (`CLOSE_SLA_BREACH`, `OPEN_EXCEPTIONS_HIGH`, `AI_COST_OVER_CEILING`,
 *   `ACCA_REVIEW_OVER_CAP`, `CONTRIBUTION_BELOW_FLOOR`, `ZERO_CUSTOMERS_UNPROVEN`, `CAC_OVER_LTV`).
 * - Enforces fail-closed zero-PII / zero-customer-name validation (Zod `.strict()` + regex guard)
 *   and per-company Forced-RLS `ledger_desk_app` Postgres aggregation (`fetchWeeklyUsageMetricsUnderRls`).
 */

import { z } from 'zod';

export const MONDAY_BRIEF_CRON_EXPRESSION = '0 3 * * 1' as const;

export const WEEKLY_BRIEF_GUARDRAILS = {
  minOnTimeCloseRatePct: 99.0, // Step 35 SLO
  maxOpenExceptionsCount: 5,
  maxAvgCostPerClosePkr: 380.6, // metrics.md §3 AI + runtime ceiling
  maxAvgAccaReviewMinutes: 35.0, // Step 15 Trigger 4 cap
  earlyWarnAccaReviewMinutes: 30.0, // Phase 3 Q2 Option C early capacity warning
  singleReviewerShopThreshold: 2, // Phase 3 Q2 Option C: recruit Backup ACCA #2 at Paid Shop #2
  minContribution1MarginPct: 55.0, // scope.md §3 Evidence Rule cap
} as const;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\d\s.-]{9,15}\d|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const HANDLE_RE = /(?:^|\s)@[A-Za-z0-9_]{2,}/;

export function detectWeeklyBriefPii(value: string): string | null {
  if (EMAIL_RE.test(value)) return 'email_address_detected';
  if (CNIC_RE.test(value)) return 'cnic_detected';
  if (PHONE_RE.test(value)) return 'phone_number_detected';
  if (HANDLE_RE.test(value)) return 'social_handle_detected';
  return null;
}

const SafeIdentifierSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((v) => detectWeeklyBriefPii(v) === null, {
    message: 'Identifier must not contain PII (email, phone, CNIC, or handle).',
  });

const SafeChannelSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((v) => detectWeeklyBriefPii(v) === null, {
    message: 'Channel key must be an anonymized slug with zero PII.',
  });

export const IsoWeekSchema = z
  .string()
  .regex(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, 'isoWeek must match YYYY-Www');

export const WeeklyOperationsInputSchema = z
  .object({
    shopsScheduled: z.number().int().nonnegative(),
    shopsClosedOnTime: z.number().int().nonnegative(),
    openExceptionsCount: z.number().int().nonnegative(),
    acceptedJobs: z.number().int().nonnegative(),
    correctedJobs: z.number().int().nonnegative(),
    avgCostPerClosePkr: z.number().nonnegative(),
    avgAccaReviewMinutes: z.number().nonnegative(),
    backupAccaActive: z.boolean().default(false),
    slaBreachedEscalationsCount: z.number().int().nonnegative().default(0),
  })
  .strict()
  .refine((v) => v.shopsClosedOnTime <= v.shopsScheduled, {
    message: 'shopsClosedOnTime cannot exceed shopsScheduled.',
  });

export const WeeklyEconomicsInputSchema = z
  .object({
    revenuePkr: z.number().nonnegative(),
    totalDirectCostPkr: z.number().nonnegative(),
    contribution1Pkr: z.number(),
    contribution1MarginPct: z.number().nullable(),
    contribution2Pkr: z.number(),
  })
  .strict();

export const WeeklyFunnelInputSchema = z
  .object({
    channel: SafeChannelSchema,
    firstContact: z.number().int().nonnegative(),
    replied: z.number().int().nonnegative(),
    callBooked: z.number().int().nonnegative(),
    pilotStarted: z.number().int().nonnegative(),
    paying: z.number().int().nonnegative(),
    cacPkr: z.number().nonnegative().nullable(),
    ltvToCacRatio: z.number().nonnegative().nullable(),
  })
  .strict()
  .refine((v) => !(v.paying === 0 && v.cacPkr !== null), {
    message: 'cacPkr must be null when paying === 0 (never fake PKR 0 CAC).',
  });

export const PreviousWeekSnapshotSchema = z
  .object({
    onTimeCloseRatePct: z.number().nullable(),
    openExceptionsCount: z.number().int().nonnegative(),
    avgCostPerClosePkr: z.number().nonnegative(),
    avgAccaReviewMinutes: z.number().nonnegative(),
    contribution1MarginPct: z.number().nullable(),
    newPayingCustomers: z.number().int().nonnegative(),
  })
  .strict();

export const GenerateWeeklyBriefRequestSchema = z
  .object({
    isoWeek: IsoWeekSchema,
    generatedAt: z.string().datetime().optional(),
    datasetLabel: z.enum(['SYNTHETIC', 'LIVE']).default('SYNTHETIC'),
    operations: WeeklyOperationsInputSchema,
    economics: WeeklyEconomicsInputSchema,
    funnel: WeeklyFunnelInputSchema,
    previousWeek: PreviousWeekSnapshotSchema.optional(),
  })
  .strict();

export const WeeklyBriefInputSchema = GenerateWeeklyBriefRequestSchema.extend({
  orgId: SafeIdentifierSchema,
}).strict();

export const AdminCronWeeklyBriefRequestSchema = z
  .object({
    orgIds: z.array(SafeIdentifierSchema).min(1).max(50),
    isoWeek: IsoWeekSchema,
    generatedAt: z.string().datetime().optional(),
    datasetLabel: z.enum(['SYNTHETIC', 'LIVE']).default('SYNTHETIC'),
  })
  .strict();

export type GenerateWeeklyBriefRequest = z.infer<
  typeof GenerateWeeklyBriefRequestSchema
>;
export type WeeklyBriefInput = z.infer<typeof WeeklyBriefInputSchema>;

export interface WeeklyBriefAlert {
  readonly code:
    | 'CLOSE_SLA_BREACH'
    | 'OPEN_EXCEPTIONS_HIGH'
    | 'AI_COST_OVER_CEILING'
    | 'ACCA_REVIEW_OVER_CAP'
    | 'CONTRIBUTION_BELOW_FLOOR'
    | 'CAPACITY_SINGLE_REVIEWER_RISK'
    | 'INTERNAL_ESCALATION_SLA_BREACHED'
    | 'ZERO_CUSTOMERS_UNPROVEN'
    | 'CAC_OVER_LTV';
  readonly severity: 'Sev-1' | 'Sev-2' | 'Info';
  readonly message: string;
}

export interface WeeklyBriefBiggestMover {
  readonly metric:
    | 'onTimeCloseRatePct'
    | 'openExceptionsCount'
    | 'avgCostPerClosePkr'
    | 'avgAccaReviewMinutes'
    | 'contribution1MarginPct'
    | 'newPayingCustomers';
  readonly previousValue: number;
  readonly currentValue: number;
  readonly delta: number;
  readonly deltaPct: number | null;
  readonly direction: 'up' | 'down' | 'flat';
}

export interface WeeklyMetricsBriefSummary {
  readonly shopsScheduled: number;
  readonly shopsClosedOnTime: number;
  readonly onTimeCloseRatePct: number | null;
  readonly openExceptionsCount: number;
  readonly verifiedAutonomyRatePct: number | null;
  readonly avgCostPerClosePkr: number;
  readonly avgAccaReviewMinutes: number;
  readonly backupAccaActive: boolean;
  readonly slaBreachedEscalationsCount: number;
  readonly revenuePkr: number;
  readonly totalDirectCostPkr: number;
  readonly contribution1Pkr: number;
  readonly contribution1MarginPct: number | null;
  readonly contribution2Pkr: number;
  readonly channel: string;
  readonly newPayingCustomers: number;
  readonly cacPkr: number | null;
  readonly ltvToCacRatio: number | null;
}

export interface WeeklyMetricsBrief {
  readonly briefId: string;
  readonly orgId: string;
  readonly isoWeek: string;
  readonly generatedAt: string;
  readonly datasetLabel: 'SYNTHETIC' | 'LIVE';
  readonly cronExpression: typeof MONDAY_BRIEF_CRON_EXPRESSION;
  readonly deliveryMode: 'stored_local_freeze';
  readonly summary: WeeklyMetricsBriefSummary;
  readonly biggestMover: WeeklyBriefBiggestMover | null;
  readonly alerts: readonly WeeklyBriefAlert[];
  readonly markdown: string;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function computeBiggestMover(
  summary: WeeklyMetricsBriefSummary,
  previousWeek: z.infer<typeof PreviousWeekSnapshotSchema> | undefined,
): WeeklyBriefBiggestMover | null {
  if (!previousWeek) return null;

  const candidates: ReadonlyArray<{
    readonly metric: WeeklyBriefBiggestMover['metric'];
    readonly prev: number | null;
    readonly curr: number | null;
  }> = [
    {
      metric: 'onTimeCloseRatePct',
      prev: previousWeek.onTimeCloseRatePct,
      curr: summary.onTimeCloseRatePct,
    },
    {
      metric: 'openExceptionsCount',
      prev: previousWeek.openExceptionsCount,
      curr: summary.openExceptionsCount,
    },
    {
      metric: 'avgCostPerClosePkr',
      prev: previousWeek.avgCostPerClosePkr,
      curr: summary.avgCostPerClosePkr,
    },
    {
      metric: 'avgAccaReviewMinutes',
      prev: previousWeek.avgAccaReviewMinutes,
      curr: summary.avgAccaReviewMinutes,
    },
    {
      metric: 'contribution1MarginPct',
      prev: previousWeek.contribution1MarginPct,
      curr: summary.contribution1MarginPct,
    },
    {
      metric: 'newPayingCustomers',
      prev: previousWeek.newPayingCustomers,
      curr: summary.newPayingCustomers,
    },
  ];

  let best: WeeklyBriefBiggestMover | null = null;
  let bestMagnitude = -1;

  for (const c of candidates) {
    if (c.prev === null || c.curr === null) continue;
    const delta = round2(c.curr - c.prev);
    let deltaPct: number | null = null;
    let magnitude = 0;
    if (c.prev !== 0) {
      deltaPct = round2((delta / Math.abs(c.prev)) * 100);
      magnitude = Math.abs(deltaPct);
    } else if (delta !== 0) {
      deltaPct = null;
      magnitude = Math.abs(delta) * 100;
    }

    if (magnitude > bestMagnitude) {
      bestMagnitude = magnitude;
      best = {
        metric: c.metric,
        previousValue: round2(c.prev),
        currentValue: round2(c.curr),
        delta,
        deltaPct,
        direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
      };
    }
  }

  return best;
}

function evaluateAlerts(
  summary: WeeklyMetricsBriefSummary,
): readonly WeeklyBriefAlert[] {
  const alerts: WeeklyBriefAlert[] = [];

  if (
    summary.onTimeCloseRatePct !== null &&
    summary.onTimeCloseRatePct < WEEKLY_BRIEF_GUARDRAILS.minOnTimeCloseRatePct
  ) {
    alerts.push({
      code: 'CLOSE_SLA_BREACH',
      severity: 'Sev-1',
      message: `On-time close rate ${summary.onTimeCloseRatePct}% is below Step 35 SLO (${WEEKLY_BRIEF_GUARDRAILS.minOnTimeCloseRatePct}%).`,
    });
  }

  if (
    summary.openExceptionsCount > WEEKLY_BRIEF_GUARDRAILS.maxOpenExceptionsCount
  ) {
    alerts.push({
      code: 'OPEN_EXCEPTIONS_HIGH',
      severity: 'Sev-2',
      message: `Open Suspense exceptions (${summary.openExceptionsCount}) exceed weekly cap (${WEEKLY_BRIEF_GUARDRAILS.maxOpenExceptionsCount}).`,
    });
  }

  if (summary.avgCostPerClosePkr > WEEKLY_BRIEF_GUARDRAILS.maxAvgCostPerClosePkr) {
    alerts.push({
      code: 'AI_COST_OVER_CEILING',
      severity: 'Sev-1',
      message: `Average AI/runtime cost per close (PKR ${summary.avgCostPerClosePkr}) exceeds metrics.md ceiling (PKR ${WEEKLY_BRIEF_GUARDRAILS.maxAvgCostPerClosePkr}).`,
    });
  }

  if (
    summary.avgAccaReviewMinutes > WEEKLY_BRIEF_GUARDRAILS.maxAvgAccaReviewMinutes
  ) {
    alerts.push({
      code: 'ACCA_REVIEW_OVER_CAP',
      severity: 'Sev-1',
      message: `Average ACCA review time (${summary.avgAccaReviewMinutes} min) exceeds Trigger 4 cap (${WEEKLY_BRIEF_GUARDRAILS.maxAvgAccaReviewMinutes} min).`,
    });
  }

  if (
    summary.contribution1MarginPct !== null &&
    summary.contribution1MarginPct <
      WEEKLY_BRIEF_GUARDRAILS.minContribution1MarginPct
  ) {
    alerts.push({
      code: 'CONTRIBUTION_BELOW_FLOOR',
      severity: 'Sev-1',
      message: `Contribution I margin (${summary.contribution1MarginPct}%) is below scope.md floor (${WEEKLY_BRIEF_GUARDRAILS.minContribution1MarginPct}%).`,
    });
  }

  if (
    (summary.shopsScheduled >=
      WEEKLY_BRIEF_GUARDRAILS.singleReviewerShopThreshold &&
      !summary.backupAccaActive) ||
    summary.avgAccaReviewMinutes >=
      WEEKLY_BRIEF_GUARDRAILS.earlyWarnAccaReviewMinutes
  ) {
    alerts.push({
      code: 'CAPACITY_SINGLE_REVIEWER_RISK',
      severity: 'Sev-2',
      message: `Single-ACCA capacity warning (${summary.shopsScheduled} shops scheduled, backupAccaActive=${String(summary.backupAccaActive)}, avgAccaReviewMinutes=${summary.avgAccaReviewMinutes}m): recruit & verify Backup ACCA #2 before onboarding Shop #3.`,
    });
  }

  if (summary.slaBreachedEscalationsCount > 0) {
    alerts.push({
      code: 'INTERNAL_ESCALATION_SLA_BREACHED',
      severity: 'Sev-1',
      message: `${summary.slaBreachedEscalationsCount} internal worker escalation(s) breached SLA and require human review or token re-issue.`,
    });
  }

  if (summary.newPayingCustomers === 0) {
    alerts.push({
      code: 'ZERO_CUSTOMERS_UNPROVEN',
      severity: 'Info',
      message:
        '0 paying customers won in window; CAC remains Undefined (null) until cleared cash arrives.',
    });
  } else if (summary.ltvToCacRatio !== null && summary.ltvToCacRatio < 1.0) {
    alerts.push({
      code: 'CAC_OVER_LTV',
      severity: 'Sev-1',
      message: `Channel LTV:CAC (${summary.ltvToCacRatio}x) is below 1.0x payback floor.`,
    });
  }

  return alerts;
}

function renderOnePageMarkdown(params: {
  readonly briefId: string;
  readonly orgId: string;
  readonly isoWeek: string;
  readonly generatedAt: string;
  readonly datasetLabel: 'SYNTHETIC' | 'LIVE';
  readonly summary: WeeklyMetricsBriefSummary;
  readonly biggestMover: WeeklyBriefBiggestMover | null;
  readonly alerts: readonly WeeklyBriefAlert[];
}): string {
  const { summary, biggestMover, alerts } = params;
  const closeRateText =
    summary.onTimeCloseRatePct === null
      ? 'N/A (0 scheduled)'
      : `${summary.onTimeCloseRatePct}% (${summary.shopsClosedOnTime}/${summary.shopsScheduled})`;
  const autonomyText =
    summary.verifiedAutonomyRatePct === null
      ? 'N/A (0 decided jobs)'
      : `${summary.verifiedAutonomyRatePct}%`;
  const contrib1Text =
    summary.contribution1MarginPct === null
      ? `PKR ${summary.contribution1Pkr} (N/A %)`
      : `PKR ${summary.contribution1Pkr} (${summary.contribution1MarginPct}%)`;
  const cacText =
    summary.cacPkr === null
      ? 'Undefined (null — 0 paying)'
      : `PKR ${summary.cacPkr}`;
  const moverLine = biggestMover
    ? `${biggestMover.metric}: ${biggestMover.previousValue} -> ${biggestMover.currentValue} (${biggestMover.delta >= 0 ? '+' : ''}${biggestMover.delta}${biggestMover.deltaPct === null ? '' : `, ${biggestMover.deltaPct >= 0 ? '+' : ''}${biggestMover.deltaPct}%`}, ${biggestMover.direction})`
    : 'No prior-week baseline recorded.';
  const alertLines =
    alerts.length === 0
      ? '- None (all guardrails within target).'
      : alerts.map((a) => `- **[${a.severity}] ${a.code}:** ${a.message}`).join('\n');

  return [
    `# Ledger Desk — Weekly Metrics Brief (${params.isoWeek})`,
    '',
    `- **Dataset:** \`${params.datasetLabel}\` | **Tenant Scope:** \`${params.orgId}\` (zero customer names / zero PII)`,
    `- **Brief ID:** \`${params.briefId}\` | **Generated:** \`${params.generatedAt}\` | **Schedule:** \`${MONDAY_BRIEF_CRON_EXPRESSION}\` (Monday 08:00 PKT)`,
    '',
    '## Core Weekly Numbers',
    '| Metric | Current Week | Guardrail |',
    '| --- | --- | --- |',
    `| Shops closed on time | ${closeRateText} | >= 99.0% (Step 35 SLO) |`,
    `| Open Suspense exceptions | ${summary.openExceptionsCount} | <= 5 / week |`,
    `| Verified Autonomy Rate | ${autonomyText} | Tracked upward |`,
    `| Avg AI/runtime cost per close | PKR ${summary.avgCostPerClosePkr} | <= PKR 380.60 |`,
    `| Avg ACCA review time | ${summary.avgAccaReviewMinutes} min | <= 35 min (Trigger 4) |`,
    `| Contribution I / Contribution II | ${contrib1Text} / PKR ${summary.contribution2Pkr} | >= 55% Contrib I |`,
    `| Channel (${summary.channel}) paying / CAC | ${summary.newPayingCustomers} paying / ${cacText} | >= 3.0x LTV:CAC |`,
    '',
    '## Biggest Week-over-Week Mover',
    `- ${moverLine}`,
    '',
    '## Threshold Alerts',
    alertLines,
  ].join('\n');
}

export function buildWeeklyMetricsBrief(rawInput: unknown): WeeklyMetricsBrief {
  const input = WeeklyBriefInputSchema.parse(rawInput);
  const generatedAt = input.generatedAt ?? new Date().toISOString();

  const onTimeCloseRatePct =
    input.operations.shopsScheduled === 0
      ? null
      : round2(
          (input.operations.shopsClosedOnTime /
            input.operations.shopsScheduled) *
            100,
        );
  const decidedJobs =
    input.operations.acceptedJobs + input.operations.correctedJobs;
  const verifiedAutonomyRatePct =
    decidedJobs === 0
      ? null
      : round2((input.operations.acceptedJobs / decidedJobs) * 100);

  const summary: WeeklyMetricsBriefSummary = {
    shopsScheduled: input.operations.shopsScheduled,
    shopsClosedOnTime: input.operations.shopsClosedOnTime,
    onTimeCloseRatePct,
    openExceptionsCount: input.operations.openExceptionsCount,
    verifiedAutonomyRatePct,
    avgCostPerClosePkr: round2(input.operations.avgCostPerClosePkr),
    avgAccaReviewMinutes: round2(input.operations.avgAccaReviewMinutes),
    backupAccaActive: input.operations.backupAccaActive,
    slaBreachedEscalationsCount: input.operations.slaBreachedEscalationsCount,
    revenuePkr: round2(input.economics.revenuePkr),
    totalDirectCostPkr: round2(input.economics.totalDirectCostPkr),
    contribution1Pkr: round2(input.economics.contribution1Pkr),
    contribution1MarginPct:
      input.economics.contribution1MarginPct === null
        ? null
        : round2(input.economics.contribution1MarginPct),
    contribution2Pkr: round2(input.economics.contribution2Pkr),
    channel: input.funnel.channel,
    newPayingCustomers: input.funnel.paying,
    cacPkr:
      input.funnel.paying === 0 || input.funnel.cacPkr === null
        ? null
        : round2(input.funnel.cacPkr),
    ltvToCacRatio:
      input.funnel.paying === 0 || input.funnel.ltvToCacRatio === null
        ? null
        : round2(input.funnel.ltvToCacRatio),
  };

  const briefId = `brief_${input.orgId}_${input.isoWeek}`;
  const biggestMover = computeBiggestMover(summary, input.previousWeek);
  const alerts = evaluateAlerts(summary);
  const markdown = renderOnePageMarkdown({
    briefId,
    orgId: input.orgId,
    isoWeek: input.isoWeek,
    generatedAt,
    datasetLabel: input.datasetLabel,
    summary,
    biggestMover,
    alerts,
  });

  // Final defense-in-depth PII sweep on rendered Markdown
  if (detectWeeklyBriefPii(markdown) !== null) {
    throw new Error(
      'WEEKLY_BRIEF_PII_BLOCKED: rendered brief unexpectedly matched PII pattern.',
    );
  }

  return {
    briefId,
    orgId: input.orgId,
    isoWeek: input.isoWeek,
    generatedAt,
    datasetLabel: input.datasetLabel,
    cronExpression: MONDAY_BRIEF_CRON_EXPRESSION,
    deliveryMode: 'stored_local_freeze',
    summary,
    biggestMover,
    alerts,
    markdown,
  };
}

/**
 * Computes ISO week string (`YYYY-Www`) in UTC for deterministic Cron idempotency.
 */
export function isoWeekFromDate(date: Date): string {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildDefaultCronWeeklyBriefInput(params: {
  readonly orgId: string;
  readonly isoWeek: string;
  readonly generatedAt: string;
  readonly datasetLabel?: 'SYNTHETIC' | 'LIVE';
}): WeeklyBriefInput {
  return {
    orgId: params.orgId,
    isoWeek: params.isoWeek,
    generatedAt: params.generatedAt,
    datasetLabel: params.datasetLabel ?? 'SYNTHETIC',
    operations: {
      shopsScheduled: 0,
      shopsClosedOnTime: 0,
      openExceptionsCount: 0,
      acceptedJobs: 0,
      correctedJobs: 0,
      avgCostPerClosePkr: 0,
      avgAccaReviewMinutes: 0,
      backupAccaActive: false,
      slaBreachedEscalationsCount: 0,
    },
    economics: {
      revenuePkr: 0,
      totalDirectCostPkr: 0,
      contribution1Pkr: 0,
      contribution1MarginPct: null,
      contribution2Pkr: 0,
    },
    funnel: {
      channel: 'acca_partner_referrals',
      firstContact: 0,
      replied: 0,
      callBooked: 0,
      pilotStarted: 0,
      paying: 0,
      cacPkr: null,
      ltvToCacRatio: null,
    },
  };
}

export interface PgQueryClient {
  query: <T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ) => Promise<{ rows: T[] }>;
}

export interface WeeklyUsageRlsSnapshot {
  readonly orgId: string;
  readonly distinctJobs: number;
  readonly acceptedJobs: number;
  readonly correctedJobs: number;
  readonly totalCostPkr: number;
  readonly avgAccaReviewMinutes: number;
  readonly rlsRoleVerified: string;
}

/**
 * Reads one company's weekly `usage` aggregate strictly under Postgres Forced RLS
 * (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', $1, true)`).
 * Deduplicates `review_minutes` and human decisions per `job_id` across Option A paired rows.
 */
export async function fetchWeeklyUsageMetricsUnderRls(
  client: PgQueryClient,
  orgId: string,
  windowStartIso: string,
  windowEndIso: string,
): Promise<WeeklyUsageRlsSnapshot> {
  const safeOrgId = SafeIdentifierSchema.parse(orgId);
  await client.query('BEGIN');
  try {
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      safeOrgId,
    ]);

    const roleRes = await client.query<{ current_role: string }>(
      `SELECT current_user AS current_role`,
    );
    const rlsRoleVerified = roleRes.rows[0]?.current_role ?? '';

    const aggRes = await client.query<{
      distinct_jobs: string | number;
      accepted_jobs: string | number;
      corrected_jobs: string | number;
      total_cost_pkr: string | number | null;
      avg_review_minutes: string | number | null;
    }>(
      `WITH per_job AS (
         SELECT
           job_id,
           SUM(cost_pkr)::numeric AS job_cost_pkr,
           MAX(review_minutes)::numeric AS job_review_minutes,
           BOOL_OR(accepted_or_corrected = 'accepted') AS is_accepted,
           BOOL_OR(accepted_or_corrected = 'corrected') AS is_corrected
         FROM usage
         WHERE created_at >= $1::timestamptz
           AND created_at < $2::timestamptz
         GROUP BY job_id
       )
       SELECT
         COUNT(*)::int AS distinct_jobs,
         COUNT(*) FILTER (WHERE is_accepted AND NOT is_corrected)::int AS accepted_jobs,
         COUNT(*) FILTER (WHERE is_corrected)::int AS corrected_jobs,
         COALESCE(SUM(job_cost_pkr), 0)::float8 AS total_cost_pkr,
         COALESCE(AVG(job_review_minutes) FILTER (WHERE job_review_minutes > 0), 0)::float8 AS avg_review_minutes
       FROM per_job`,
      [windowStartIso, windowEndIso],
    );

    await client.query('COMMIT');

    const row = aggRes.rows[0];
    return {
      orgId: safeOrgId,
      distinctJobs: Number(row?.distinct_jobs ?? 0),
      acceptedJobs: Number(row?.accepted_jobs ?? 0),
      correctedJobs: Number(row?.corrected_jobs ?? 0),
      totalCostPkr: round2(Number(row?.total_cost_pkr ?? 0)),
      avgAccaReviewMinutes: round2(Number(row?.avg_review_minutes ?? 0)),
      rlsRoleVerified,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}
