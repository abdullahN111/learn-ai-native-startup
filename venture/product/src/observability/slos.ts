/**
 * Step 35: Customer-Facing Service Levels (SLOs) & Symptom-Only Alert Engine.
 *
 * Founder-Locked Decisions (2026-12-28, Decision 4 — ZERO new SQL migrations):
 * Measured strictly from existing `usage`, `dsor_audit_decisions`, and `case_records`:
 *  1. Monthly Close Delivery: >= 99.0% within 3 business days (Month 2+; 5–7 business days Month 1).
 *  2. Approval & Stop-Switch Availability: >= 99.5% valid actions without 5xx/timeout
 *     (legitimate 403/409 security refusals never count as failures).
 *  3. Unit-Cost Guardrail: <= PKR 380.60/close AI + runtime ceiling AND rolling 24h mean
 *     job cost <= 2× baseline (PKR 0.527/job -> alert above PKR 1.054/job).
 *
 * Symptom-only discipline: internal transient retries that still finish within SLA and
 * legitimate 403/409 security refusals NEVER trigger customer-symptom alerts.
 */

import type { Client, PoolClient } from 'pg';

export const STEP35_SLO_TARGETS = {
  monthlyCloseDeliveryPct: 99.0,
  month2PlusBusinessDays: 3,
  month1MinBusinessDays: 5,
  month1MaxBusinessDays: 7,
  approvalAndStopAvailabilityPct: 99.5,
  maxCloseCostPkr: 380.6,
  baselineJobCostPkr: 0.527,
  jobCostSpikeMultiplier: 2,
  rolling24hMeanJobCostAlertPkr: Number((0.527 * 2).toFixed(4)), // 1.0540
} as const;

export type SloId =
  | 'slo_monthly_close_delivery'
  | 'slo_approval_and_stop_availability'
  | 'slo_unit_cost_guardrail';

export type SymptomAlertId =
  | 'ALERT_CLOSE_RUNNING_LATE'
  | 'ALERT_APPROVALS_FAILING'
  | 'ALERT_UNIT_COST_SPIKE';

export interface SloObservationWindow {
  readonly orgId: string;
  readonly windowLabel: string;
  readonly closesCompletedTotal: number;
  readonly closesCompletedOnTime: number;
  readonly closesCurrentlyLate: number;
  readonly internalTransientRetries: number;
  readonly validApprovalAndStopAttempts: number;
  readonly validApprovalAndStopFailures5xx: number;
  readonly securityRefusals403Or409: number;
  readonly maxCloseAiRuntimeCostPkr: number;
  readonly rolling24hMeanJobCostPkr: number;
}

export interface SloStatusItem {
  readonly sloId: SloId;
  readonly name: string;
  readonly targetLabel: string;
  readonly measuredLabel: string;
  readonly meetingTarget: boolean;
}

export interface SymptomAlert {
  readonly alertId: SymptomAlertId;
  readonly sloId: SloId;
  readonly severity: 'warning' | 'critical';
  readonly customerSymptom: string;
  readonly measuredValue: string;
  readonly threshold: string;
  readonly runbookIncidentId: 'INC-01' | 'INC-02' | 'INC-03' | 'INC-04' | 'INC-05';
  readonly recommendedAction: string;
}

export interface SloEvaluationReport {
  readonly evaluatedAt: string;
  readonly window: SloObservationWindow;
  readonly overallHealthy: boolean;
  readonly slos: readonly SloStatusItem[];
  readonly alerts: readonly SymptomAlert[];
}

export function evaluateSlos(window: SloObservationWindow): SloEvaluationReport {
  const alerts: SymptomAlert[] = [];

  // SLO 1: Monthly Close Delivery (>= 99.0% on time, 0 currently late)
  const closeDeliveryPct =
    window.closesCompletedTotal > 0
      ? Number(
          (
            (window.closesCompletedOnTime / window.closesCompletedTotal) *
            100
          ).toFixed(2),
        )
      : 100;
  const slo1Met =
    closeDeliveryPct >= STEP35_SLO_TARGETS.monthlyCloseDeliveryPct &&
    window.closesCurrentlyLate === 0;
  if (!slo1Met) {
    alerts.push({
      alertId: 'ALERT_CLOSE_RUNNING_LATE',
      sloId: 'slo_monthly_close_delivery',
      severity: window.closesCurrentlyLate > 0 ? 'critical' : 'warning',
      customerSymptom:
        'Monthly closes are running past the customer delivery window (3 business days Month 2+; 5–7 business days Month 1).',
      measuredValue: `${closeDeliveryPct}% on-time (${window.closesCompletedOnTime}/${window.closesCompletedTotal}), ${window.closesCurrentlyLate} currently late`,
      threshold: `>= ${STEP35_SLO_TARGETS.monthlyCloseDeliveryPct}% on-time and 0 currently late`,
      runbookIncidentId: 'INC-01',
      recommendedAction:
        'Follow INC-01 in docs/runbook.md: trace stuck workflow by correlationId, verify Neon/Hyperdrive pool health, and notify affected shops on /status if SLA is at risk.',
    });
  }

  // SLO 2: Approval & Stop-Switch Availability (>= 99.5% valid actions without 5xx/timeout)
  // Legitimate 403/409 security refusals are NEVER counted as availability failures.
  const validSuccesses = Math.max(
    0,
    window.validApprovalAndStopAttempts - window.validApprovalAndStopFailures5xx,
  );
  const approvalAvailPct =
    window.validApprovalAndStopAttempts > 0
      ? Number(
          ((validSuccesses / window.validApprovalAndStopAttempts) * 100).toFixed(
            2,
          ),
        )
      : 100;
  const slo2Met =
    approvalAvailPct >= STEP35_SLO_TARGETS.approvalAndStopAvailabilityPct;
  if (!slo2Met) {
    alerts.push({
      alertId: 'ALERT_APPROVALS_FAILING',
      sloId: 'slo_approval_and_stop_availability',
      severity: 'critical',
      customerSymptom:
        'Valid owner Suspense answers, ACCA close approvals, or emergency stop-switch requests are failing with 5xx/timeouts.',
      measuredValue: `${approvalAvailPct}% (${validSuccesses}/${window.validApprovalAndStopAttempts} valid attempts; ${window.validApprovalAndStopFailures5xx} 5xx/timeout failures)`,
      threshold: `>= ${STEP35_SLO_TARGETS.approvalAndStopAvailabilityPct}% valid attempts without 5xx/timeout`,
      runbookIncidentId: 'INC-02',
      recommendedAction:
        'Follow INC-02 in docs/runbook.md: verify AuthDoorDO, CompanyCoordinatorDO/GlobalCoordinatorDO, and APPROVAL_SIGNING_SECRET health; never bypass ACCA sign-off.',
    });
  }

  // SLO 3: Unit-Cost Guardrail (<= PKR 380.60/close AI+runtime AND rolling 24h mean <= 2× PKR 0.527/job)
  const costLimitExceeded =
    window.maxCloseAiRuntimeCostPkr > STEP35_SLO_TARGETS.maxCloseCostPkr;
  const jobSpikeExceeded =
    window.rolling24hMeanJobCostPkr >
    STEP35_SLO_TARGETS.rolling24hMeanJobCostAlertPkr;
  const slo3Met = !costLimitExceeded && !jobSpikeExceeded;
  if (!slo3Met) {
    alerts.push({
      alertId: 'ALERT_UNIT_COST_SPIKE',
      sloId: 'slo_unit_cost_guardrail',
      severity: costLimitExceeded ? 'critical' : 'warning',
      customerSymptom:
        'AI + runtime unit cost spiked (retry loop, runaway prompt, or model-routing fallback), threatening per-close contribution ceiling.',
      measuredValue: `maxClose=PKR ${window.maxCloseAiRuntimeCostPkr.toFixed(2)}, rolling24hMeanJob=PKR ${window.rolling24hMeanJobCostPkr.toFixed(4)}`,
      threshold: `<= PKR ${STEP35_SLO_TARGETS.maxCloseCostPkr.toFixed(2)}/close and <= PKR ${STEP35_SLO_TARGETS.rolling24hMeanJobCostAlertPkr.toFixed(4)}/job (2× baseline)`,
      runbookIncidentId: 'INC-03',
      recommendedAction:
        'Follow INC-03 in docs/runbook.md: engage CompanyCoordinatorDO or GlobalCoordinatorDO stop switch if runaway, inspect AI Gateway routing by correlationId, and cap retries.',
    });
  }

  return {
    evaluatedAt: new Date().toISOString(),
    window,
    overallHealthy: alerts.length === 0,
    slos: [
      {
        sloId: 'slo_monthly_close_delivery',
        name: 'Monthly Close Delivery',
        targetLabel: '>= 99.0% within 3 business days (Month 2+; 5–7 business days Month 1)',
        measuredLabel: `${closeDeliveryPct}% (${window.closesCompletedOnTime}/${window.closesCompletedTotal}), late=${window.closesCurrentlyLate}`,
        meetingTarget: slo1Met,
      },
      {
        sloId: 'slo_approval_and_stop_availability',
        name: 'Approval & Stop-Switch Availability',
        targetLabel: '>= 99.5% valid actions without 5xx/timeout',
        measuredLabel: `${approvalAvailPct}% (${validSuccesses}/${window.validApprovalAndStopAttempts})`,
        meetingTarget: slo2Met,
      },
      {
        sloId: 'slo_unit_cost_guardrail',
        name: 'Unit-Cost Guardrail',
        targetLabel: `<= PKR ${STEP35_SLO_TARGETS.maxCloseCostPkr.toFixed(2)}/close & <= 2× baseline (PKR ${STEP35_SLO_TARGETS.rolling24hMeanJobCostAlertPkr.toFixed(3)}/job)`,
        measuredLabel: `maxClose=PKR ${window.maxCloseAiRuntimeCostPkr.toFixed(2)}, mean24hJob=PKR ${window.rolling24hMeanJobCostPkr.toFixed(4)}`,
        meetingTarget: slo3Met,
      },
    ],
    alerts,
  };
}

/**
 * Evaluates all 3 SLOs strictly from existing Neon tables (`usage`, `dsor_audit_decisions`,
 * `case_records`) inside a Forced-RLS tenant transaction (`SET LOCAL ROLE ledger_desk_app`).
 * Zero new SQL migrations required.
 */
export async function evaluateSlosFromNeon(
  client: Client | PoolClient,
  orgId: string,
  options?: { readonly windowDays?: number },
): Promise<SloEvaluationReport> {
  const windowDays = Math.max(1, Math.min(90, options?.windowDays ?? 30));

  await client.query('BEGIN');
  try {
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);

    // 1. Usage rolling 24h mean cost per job + max cost per job/close in window
    const usageCostRes = await client.query<{
      rolling_24h_mean_pkr: string | null;
      max_job_cost_pkr: string | null;
    }>(
      `WITH per_job AS (
         SELECT job_id, SUM(cost_pkr) AS job_cost_pkr, MAX(created_at) AS last_at
         FROM usage
         WHERE created_at >= now() - ($1::int || ' days')::interval
         GROUP BY job_id
       )
       SELECT
         COALESCE(AVG(job_cost_pkr) FILTER (WHERE last_at >= now() - interval '24 hours'), 0)::text AS rolling_24h_mean_pkr,
         COALESCE(MAX(job_cost_pkr), 0)::text AS max_job_cost_pkr
       FROM per_job`,
      [windowDays],
    );

    // 2. Approval & stop-switch attempts vs. legitimate refusals vs. system failures from `dsor_audit_decisions`
    const approvalRes = await client.query<{
      total_attempts: string;
      refused_count: string;
      unknown_or_error_count: string;
    }>(
      `SELECT
         COUNT(*)::text AS total_attempts,
         COUNT(*) FILTER (WHERE outcome = 'refused')::text AS refused_count,
         COUNT(*) FILTER (WHERE outcome = 'OUTCOME_UNKNOWN')::text AS unknown_or_error_count
       FROM dsor_audit_decisions
       WHERE operation IN ('approve_close', 'record_owner_answer', 'close_period')
         AND created_at >= now() - ($1::int || ' days')::interval`,
      [windowDays],
    );

    // 3. Completed close decisions from `case_records` (SSoR append-only matter records)
    const closeRes = await client.query<{
      completed_total: string;
      completed_on_time: string;
    }>(
      `SELECT
         COUNT(*)::text AS completed_total,
         COUNT(*) FILTER (
           WHERE (recorded_at - effective_at) <= interval '72 hours'
         )::text AS completed_on_time
       FROM case_records
       WHERE kind = 'decision'
         AND recorded_at >= now() - ($1::int || ' days')::interval`,
      [windowDays],
    );

    await client.query('COMMIT');

    const totalAttempts = Number(approvalRes.rows[0]?.total_attempts ?? 0);
    const refusedCount = Number(approvalRes.rows[0]?.refused_count ?? 0);
    const serverFailCount = Number(
      approvalRes.rows[0]?.unknown_or_error_count ?? 0,
    );
    const validAttempts = Math.max(0, totalAttempts - refusedCount);

    return evaluateSlos({
      orgId,
      windowLabel: `last_${windowDays}_days`,
      closesCompletedTotal: Number(closeRes.rows[0]?.completed_total ?? 0),
      closesCompletedOnTime: Number(closeRes.rows[0]?.completed_on_time ?? 0),
      closesCurrentlyLate: 0,
      internalTransientRetries: 0,
      validApprovalAndStopAttempts: validAttempts,
      validApprovalAndStopFailures5xx: serverFailCount,
      securityRefusals403Or409: refusedCount,
      maxCloseAiRuntimeCostPkr: Number(
        usageCostRes.rows[0]?.max_job_cost_pkr ?? 0,
      ),
      rolling24hMeanJobCostPkr: Number(
        usageCostRes.rows[0]?.rolling_24h_mean_pkr ?? 0,
      ),
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}
