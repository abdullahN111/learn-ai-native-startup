/**
 * Step 43: Experience Recorder (`venture/product/src/learning/experience.ts`).
 *
 * Writes one privacy-filtered `experience` row per finished assignment into Neon Postgres
 * under Forced Row-Level Security (`SET LOCAL ROLE ledger_desk_app` + `app.current_org_id`).
 * Every free-text field passes through Step 31 `FLOW-15` (`mask`, `broad`, fail-closed
 * `refuse_experience_write` if the privacy filter is unreachable).
 */

import type { Pool } from 'pg';
import {
  enforceFlowPrivacy,
  type PrivacyFilterClient,
} from '../privacy/index.js';
import { resolveCorrelationId } from '../usage/correlation.js';
import {
  RecordExperienceInputSchema,
  type EvidenceSource,
  type ExperienceOutcomeStatus,
  type ExperienceRecord,
} from './types.js';

export interface RecordExperienceParams {
  readonly orgId: string;
  readonly assignmentId: string;
  readonly workerName: string;
  readonly periodMonth: string;
  readonly transactionId: string;
  readonly topic?: string | undefined;
  readonly correlationId?: string | undefined;
  readonly inputSummary: string;
  readonly workerOutput: string;
  readonly outcomeStatus: ExperienceOutcomeStatus;
  readonly humanCorrection: string | null;
  readonly decisionReason?: string | null | undefined;
  readonly evidenceSource: EvidenceSource;
  readonly costPkr: number;
  readonly privacyClient: PrivacyFilterClient;
}

/**
 * Pure privacy-gating + schema-validation step for `FLOW-15`.
 * Shared by both Neon persistence (`recordFinishedAssignmentExperience`) and
 * Cloudflare Workers DO runtime endpoints so both enforce identical fail-closed masking.
 */
export async function preparePrivacyFilteredExperience(
  params: RecordExperienceParams,
): Promise<ExperienceRecord> {
  const correlationId = resolveCorrelationId(params.correlationId);
  const parsed = RecordExperienceInputSchema.parse({
    assignmentId: params.assignmentId,
    workerName: params.workerName,
    periodMonth: params.periodMonth,
    transactionId: params.transactionId,
    topic: params.topic ?? 'general_close_pattern',
    correlationId,
    inputSummary: params.inputSummary,
    workerOutput: params.workerOutput,
    outcomeStatus: params.outcomeStatus,
    humanCorrection: params.humanCorrection,
    decisionReason: params.decisionReason ?? null,
    evidenceSource: params.evidenceSource,
    costPkr: params.costPkr,
  });

  const maskField = async (
    label: string,
    text: string,
  ): Promise<{ maskedText: string; spanCount: number }> => {
    const res = await enforceFlowPrivacy({
      flowId: 'FLOW-15',
      orgId: params.orgId,
      conversationId: parsed.assignmentId,
      text,
      client: params.privacyClient,
    });
    if (!res.allowed) {
      throw new Error(
        `FLOW-15 failed closed (${res.failClosedAction}) while masking experience.${label}: ${res.reason}`,
      );
    }
    return { maskedText: res.text, spanCount: res.spans.length };
  };

  const maskedInput = await maskField('inputSummary', parsed.inputSummary);
  const maskedOutput = await maskField('workerOutput', parsed.workerOutput);
  let maskedCorrectionText: string | null = null;
  let correctionSpans = 0;
  if (parsed.humanCorrection && parsed.humanCorrection.trim().length > 0) {
    const corr = await maskField('humanCorrection', parsed.humanCorrection);
    maskedCorrectionText = corr.maskedText;
    correctionSpans = corr.spanCount;
  }

  let maskedDecisionReason: string | null = null;
  let reasonSpans = 0;
  if (parsed.decisionReason && parsed.decisionReason.trim().length > 0) {
    const reasonMask = await maskField('decisionReason', parsed.decisionReason);
    maskedDecisionReason = reasonMask.maskedText;
    reasonSpans = reasonMask.spanCount;
  }

  return {
    experienceId: `exp_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    orgId: params.orgId,
    assignmentId: parsed.assignmentId,
    workerName: parsed.workerName,
    periodMonth: parsed.periodMonth,
    transactionId: parsed.transactionId,
    topic: parsed.topic,
    correlationId,
    inputSummary: maskedInput.maskedText,
    workerOutput: maskedOutput.maskedText,
    outcomeStatus: parsed.outcomeStatus,
    humanCorrection: maskedCorrectionText,
    decisionReason: maskedDecisionReason,
    evidenceSource: parsed.evidenceSource,
    costPkr: parsed.costPkr,
    privacyFlowId: 'FLOW-15',
    privacyMaskedCount:
      maskedInput.spanCount +
      maskedOutput.spanCount +
      correctionSpans +
      reasonSpans,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Persists one `FLOW-15`-masked experience row per finished assignment into Neon Postgres
 * under Forced Row-Level Security (`ledger_desk_app`, `NOBYPASSRLS`).
 * Idempotent on `(org_id, assignment_id)`.
 */
export async function recordFinishedAssignmentExperience(
  params: RecordExperienceParams & { readonly pool: Pool },
): Promise<ExperienceRecord> {
  const prepared = await preparePrivacyFilteredExperience(params);
  const client = await params.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      prepared.orgId,
    ]);

    const res = await client.query<{
      experience_id: string;
      org_id: string;
      assignment_id: string;
      worker_name: string;
      period_month: string;
      transaction_id: string;
      topic: string;
      correlation_id: string;
      input_summary: string;
      worker_output: string;
      outcome_status: ExperienceOutcomeStatus;
      human_correction: string | null;
      decision_reason: string | null;
      evidence_source: EvidenceSource;
      cost_pkr: string;
      privacy_flow_id: 'FLOW-15';
      privacy_masked_count: number;
      created_at: Date;
    }>(
      `INSERT INTO experience (
         experience_id, org_id, assignment_id, worker_name, period_month,
         transaction_id, topic, correlation_id, input_summary, worker_output,
         outcome_status, human_correction, decision_reason, evidence_source, cost_pkr,
         privacy_flow_id, privacy_masked_count
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15,
         'FLOW-15', $16
       )
       ON CONFLICT (org_id, assignment_id) DO NOTHING
       RETURNING *`,
      [
        prepared.experienceId,
        prepared.orgId,
        prepared.assignmentId,
        prepared.workerName,
        prepared.periodMonth,
        prepared.transactionId,
        prepared.topic,
        prepared.correlationId,
        prepared.inputSummary,
        prepared.workerOutput,
        prepared.outcomeStatus,
        prepared.humanCorrection,
        prepared.decisionReason,
        prepared.evidenceSource,
        prepared.costPkr,
        prepared.privacyMaskedCount,
      ],
    );

    let row = res.rows[0];
    if (!row) {
      const existing = await client.query<NonNullable<typeof row>>(
        `SELECT * FROM experience WHERE org_id = $1 AND assignment_id = $2`,
        [prepared.orgId, prepared.assignmentId],
      );
      row = existing.rows[0];
    }

    await client.query('COMMIT');

    if (!row) {
      throw new Error('Failed to persist or retrieve experience record under RLS.');
    }

    return {
      experienceId: row.experience_id,
      orgId: row.org_id,
      assignmentId: row.assignment_id,
      workerName: row.worker_name,
      periodMonth: row.period_month,
      transactionId: row.transaction_id,
      topic: row.topic,
      correlationId: row.correlation_id,
      inputSummary: row.input_summary,
      workerOutput: row.worker_output,
      outcomeStatus: row.outcome_status,
      humanCorrection: row.human_correction,
      decisionReason: row.decision_reason ?? null,
      evidenceSource: row.evidence_source,
      costPkr: Number(row.cost_pkr),
      privacyFlowId: row.privacy_flow_id,
      privacyMaskedCount: Number(row.privacy_masked_count),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Lists recent experience rows strictly for `orgId` under Forced RLS (`ledger_desk_app`).
 */
export async function listCompanyExperienceUnderRls(
  pool: Pool,
  orgId: string,
  limit = 100,
): Promise<ExperienceRecord[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);
    const res = await client.query<{
      experience_id: string;
      org_id: string;
      assignment_id: string;
      worker_name: string;
      period_month: string;
      transaction_id: string;
      topic: string;
      correlation_id: string;
      input_summary: string;
      worker_output: string;
      outcome_status: ExperienceOutcomeStatus;
      human_correction: string | null;
      decision_reason: string | null;
      evidence_source: EvidenceSource;
      cost_pkr: string;
      privacy_flow_id: 'FLOW-15';
      privacy_masked_count: number;
      created_at: Date;
    }>(
      `SELECT *
         FROM experience
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [orgId, limit],
    );
    await client.query('COMMIT');
    return res.rows.map((row) => ({
      experienceId: row.experience_id,
      orgId: row.org_id,
      assignmentId: row.assignment_id,
      workerName: row.worker_name,
      periodMonth: row.period_month,
      transactionId: row.transaction_id,
      topic: row.topic,
      correlationId: row.correlation_id,
      inputSummary: row.input_summary,
      workerOutput: row.worker_output,
      outcomeStatus: row.outcome_status,
      humanCorrection: row.human_correction,
      decisionReason: row.decision_reason ?? null,
      evidenceSource: row.evidence_source,
      costPkr: Number(row.cost_pkr),
      privacyFlowId: row.privacy_flow_id,
      privacyMaskedCount: Number(row.privacy_masked_count),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    }));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
