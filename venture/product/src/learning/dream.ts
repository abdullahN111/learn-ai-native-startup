/**
 * Step 43: Dreaming Engine (`venture/product/src/learning/dream.ts`).
 *
 * Reads ONE company's recent `experience` rows and writes ONLY candidate lessons to
 * `memory_candidates`. NEVER mutates `memory` and NEVER approves KSoR rules.
 *
 * Enforces `venture/product/docs/learning-rules.md` (`2026-12-30`):
 * - Zero cross-tenant mixing: rejects any experience row from another `orgId`.
 * - Mechanically rejects candidates sourced solely from `customer_document`,
 *   `supplier_text`, `receipt_ocr`, `unverified_chat`, or `model_self_score`
 *   (`FORBIDDEN_SOLE_SOURCE`).
 * - Requires >= 3 independent assignments across >= 2 distinct transactions or periods.
 */

import type { Pool } from 'pg';
import {
  DEFAULT_LESSON_TTL_DAYS,
  FORBIDDEN_SOLE_SOURCES,
  MIN_DISTINCT_TX_OR_PERIODS,
  MIN_INDEPENDENT_ASSIGNMENTS,
  VALID_HUMAN_EVIDENCE_SOURCES,
  type CandidateLesson,
  type EvidenceSource,
  type ExperienceOutcomeStatus,
} from './types.js';

export interface DreamExperienceInput {
  readonly experienceId: string;
  readonly orgId: string;
  readonly assignmentId: string;
  readonly periodMonth: string;
  readonly transactionId: string;
  readonly topic: string;
  readonly inputSummary: string;
  readonly workerOutput: string;
  readonly outcomeStatus: ExperienceOutcomeStatus;
  readonly humanCorrection: string | null;
  readonly evidenceSource: EvidenceSource;
  /** Phase 3 Q1 guard: non-null when the confirmation was elicited by an existing memory lesson. */
  readonly promptedByMemoryId?: string | null | undefined;
}

export interface RejectedDreamProposal {
  readonly topic: string;
  readonly rejectionCode:
    | 'FORBIDDEN_SOLE_SOURCE'
    | 'INSUFFICIENT_EVIDENCE'
    | 'CROSS_TENANT_PROVENANCE_REJECTED'
    | 'CIRCULAR_SELF_REINFORCEMENT_BLOCKED'
    | 'RETRY_REQUIRES_FRESH_PERIOD';
  readonly reason: string;
  readonly experienceIds: readonly string[];
}

export interface DreamCycleResult {
  readonly orgId: string;
  readonly isoWeek: string;
  readonly proposerModel: string;
  readonly candidates: readonly CandidateLesson[];
  readonly rejectedProposals: readonly RejectedDreamProposal[];
  readonly memoryMutated: false;
}

function synthesizeCandidateLessonText(
  topic: string,
  rows: readonly DreamExperienceInput[],
): { text: string; promptFraming: 'neutral_two_option' | 'standard_review' } {
  const corrections = rows
    .map((r) => r.humanCorrection?.trim())
    .filter((c): c is string => Boolean(c));
  const representativeCorrection =
    corrections[0] ?? 'Follow verified owner/ACCA treatment recorded in recent closes.';
  const sampleInput = rows[0]?.inputSummary.slice(0, 120) ?? topic;
  const isOwnerSuspensePattern = rows.some(
    (r) => r.evidenceSource === 'owner_suspense_answer',
  );
  if (isOwnerSuspensePattern) {
    return {
      promptFraming: 'neutral_two_option',
      text: `Candidate company lesson (${topic}): Across ${rows.length} independent verified assignments (e.g., "${sampleInput}"), present neutral two-option owner confirmation (Personal — owner_drawings vs. Business — delivery/shop_ops + attach trip log) guided by verified history (${representativeCorrection}). auto_post_allowed=false; re-validate every ${DEFAULT_LESSON_TTL_DAYS} days; always preserve KSoR Rules 01-20 and human:expert ACCA sign-off.`,
    };
  }
  return {
    promptFraming: 'standard_review',
    text: `Candidate company lesson (${topic}): Across ${rows.length} independent verified assignments (e.g., "${sampleInput}"), apply human-verified guidance: ${representativeCorrection} auto_post_allowed=false; re-validate every ${DEFAULT_LESSON_TTL_DAYS} days; always preserve KSoR Rules 01-20 and human:expert ACCA sign-off.`,
  };
}

/**
 * Pure deterministic Dream synthesis for a single company.
 * Reads `experiences`, NEVER mutates `existingMemorySnapshot` (`memoryMutated: false`),
 * and emits strictly company-scoped `CandidateLesson` objects + explicit pre-gate rejections.
 */
export function runCompanyDreamCycle(params: {
  readonly orgId: string;
  readonly proposerModel: string;
  readonly isoWeek?: string | undefined;
  readonly nowIso?: string | undefined;
  readonly experiences: readonly DreamExperienceInput[];
  readonly existingMemorySnapshot: readonly unknown[];
  /** Phase 3 Q2 guard: map of previously failed topic -> latest periodMonth already failed on. */
  readonly failedTopicWatermarks?: Readonly<Record<string, string>> | undefined;
}): DreamCycleResult {
  const isoWeek = params.isoWeek ?? '2027-W01';
  const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
  const expiresAt = new Date(
    nowMs + DEFAULT_LESSON_TTL_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const byTopic = new Map<string, DreamExperienceInput[]>();

  // Group experiences by topic (including cross-tenant detection)
  for (const exp of params.experiences) {
    const list = byTopic.get(exp.topic) ?? [];
    list.push(exp);
    byTopic.set(exp.topic, list);
  }

  const candidates: CandidateLesson[] = [];
  const rejectedProposals: RejectedDreamProposal[] = [];

  for (const [topic, rows] of byTopic.entries()) {
    const expIds = rows.map((r) => r.experienceId);

    // 1. Zero cross-tenant mixing
    if (rows.some((r) => r.orgId !== params.orgId)) {
      rejectedProposals.push({
        topic,
        rejectionCode: 'CROSS_TENANT_PROVENANCE_REJECTED',
        reason: `Refused topic "${topic}": mixed orgId rows detected; lessons never cross tenants.`,
        experienceIds: expIds,
      });
      continue;
    }

    // 2. Mechanically reject forbidden sole sources (customer docs, supplier text, OCR, chat, self-score)
    const validHumanRows = rows.filter((r) =>
      VALID_HUMAN_EVIDENCE_SOURCES.has(r.evidenceSource),
    );
    const allForbidden = rows.every((r) =>
      FORBIDDEN_SOLE_SOURCES.has(r.evidenceSource),
    );
    if (allForbidden || validHumanRows.length === 0) {
      rejectedProposals.push({
        topic,
        rejectionCode: 'FORBIDDEN_SOLE_SOURCE',
        reason: `Rejected topic "${topic}": backed solely by untrusted source(s) (${Array.from(new Set(rows.map((r) => r.evidenceSource))).join(', ')}).`,
        experienceIds: expIds,
      });
      continue;
    }

    // 2b. Phase 3 Q1 guard: Exclude circular self-reinforcement (`promptedByMemoryId` confirmations
    //     cannot count as independent fresh evidence to strengthen or loosen an owner prompt).
    const freshIndependentHumanRows = validHumanRows.filter(
      (r) => !r.promptedByMemoryId,
    );
    const memoryPromptedCount = validHumanRows.length - freshIndependentHumanRows.length;
    if (
      memoryPromptedCount > 0 &&
      new Set(freshIndependentHumanRows.map((r) => r.assignmentId)).size <
        MIN_INDEPENDENT_ASSIGNMENTS
    ) {
      rejectedProposals.push({
        topic,
        rejectionCode: 'CIRCULAR_SELF_REINFORCEMENT_BLOCKED',
        reason: `Rejected topic "${topic}": ${memoryPromptedCount} confirmation(s) were elicited by an existing memory lesson (promptedByMemoryId) and cannot count as independent fresh evidence.`,
        experienceIds: expIds,
      });
      continue;
    }

    // Must include at least one substantive human correction or owner Suspense resolution
    const hasPrimaryHumanEvidence = freshIndependentHumanRows.some(
      (r) =>
        r.evidenceSource === 'owner_suspense_answer' ||
        r.evidenceSource === 'acca_review_correction',
    );
    if (!hasPrimaryHumanEvidence) {
      rejectedProposals.push({
        topic,
        rejectionCode: 'INSUFFICIENT_EVIDENCE',
        reason: `Rejected topic "${topic}": lacks owner_suspense_answer or acca_review_correction evidence.`,
        experienceIds: expIds,
      });
      continue;
    }

    // 2c. Phase 3 Q2 guard: Prevent held-out Goodhart hill-climbing by requiring fresh new-period
    //     experience rows strictly newer than any previously failed period for this topic.
    const failedWatermark = params.failedTopicWatermarks?.[topic];
    if (failedWatermark) {
      const hasNewerPeriod = freshIndependentHumanRows.some(
        (r) => r.periodMonth > failedWatermark,
      );
      if (!hasNewerPeriod) {
        rejectedProposals.push({
          topic,
          rejectionCode: 'RETRY_REQUIRES_FRESH_PERIOD',
          reason: `Rejected topic "${topic}": previously failed gate at period ${failedWatermark}; requires fresh experience rows from a newer period before re-proposing.`,
          experienceIds: freshIndependentHumanRows.map((r) => r.experienceId),
        });
        continue;
      }
    }

    // 3. Enforce >= 3 independent assignments AND >= 2 distinct transactions or periods
    const distinctAssignments = new Set(
      freshIndependentHumanRows.map((r) => r.assignmentId),
    );
    const distinctTransactions = new Set(
      freshIndependentHumanRows.map((r) => r.transactionId),
    );
    const distinctPeriods = new Set(
      freshIndependentHumanRows.map((r) => r.periodMonth),
    );

    if (
      distinctAssignments.size < MIN_INDEPENDENT_ASSIGNMENTS ||
      (distinctTransactions.size < MIN_DISTINCT_TX_OR_PERIODS &&
        distinctPeriods.size < MIN_DISTINCT_TX_OR_PERIODS)
    ) {
      rejectedProposals.push({
        topic,
        rejectionCode: 'INSUFFICIENT_EVIDENCE',
        reason: `Rejected topic "${topic}": found ${distinctAssignments.size} independent assignment(s), ${distinctTransactions.size} transaction(s), ${distinctPeriods.size} period(s); requires >= ${MIN_INDEPENDENT_ASSIGNMENTS} assignments across >= ${MIN_DISTINCT_TX_OR_PERIODS} transactions or periods.`,
        experienceIds: freshIndependentHumanRows.map((r) => r.experienceId),
      });
      continue;
    }

    const candidateId = `cand_${params.orgId.slice(-8)}_${topic.slice(0, 24)}_${isoWeek}`
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const synthesized = synthesizeCandidateLessonText(
      topic,
      freshIndependentHumanRows,
    );

    candidates.push({
      candidateId,
      orgId: params.orgId,
      candidateKind: 'company_lesson',
      isoWeek,
      topic,
      proposedLessonText: synthesized.text,
      scope: 'company',
      proposerModel: params.proposerModel,
      provenanceExperienceIds: freshIndependentHumanRows.map(
        (r) => r.experienceId,
      ),
      sourceMatterIds: [],
      distinctTransactionCount: distinctTransactions.size,
      distinctPeriodCount: distinctPeriods.size,
      evidenceSources: Array.from(
        new Set(freshIndependentHumanRows.map((r) => r.evidenceSource)),
      ),
      autoPostAllowed: false,
      expiresAt,
      promptFraming: synthesized.promptFraming,
      status: 'pending_gate',
    });
  }

  // Touch existingMemorySnapshot strictly read-only to guarantee immutability
  void params.existingMemorySnapshot.length;

  return {
    orgId: params.orgId,
    isoWeek,
    proposerModel: params.proposerModel,
    candidates,
    rejectedProposals,
    memoryMutated: false,
  };
}

/**
 * Persists Dream candidates ONLY into Neon `memory_candidates` under Forced RLS.
 * Never touches the `memory` table.
 */
export async function persistDreamCandidatesUnderRls(
  pool: Pool,
  orgId: string,
  candidates: readonly CandidateLesson[],
): Promise<number> {
  if (candidates.length === 0) return 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);

    let written = 0;
    for (const c of candidates) {
      if (c.orgId !== orgId) {
        throw new Error(
          `Refused cross-tenant candidate persist: candidate org ${c.orgId} !== ${orgId}`,
        );
      }
      await client.query(
        `INSERT INTO memory_candidates (
           candidate_id, org_id, candidate_kind, iso_week, topic,
           proposed_lesson_text, scope, proposer_model,
           provenance_experience_ids, source_matter_ids,
           distinct_transaction_count, evidence_sources,
           status, rejection_code, ksor_draft_path
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8,
           $9::text[], $10::text[],
           $11, $12::text[],
           $13, $14, $15
         )
         ON CONFLICT (candidate_id) DO UPDATE SET
           proposed_lesson_text = EXCLUDED.proposed_lesson_text,
           provenance_experience_ids = EXCLUDED.provenance_experience_ids,
           distinct_transaction_count = EXCLUDED.distinct_transaction_count,
           evidence_sources = EXCLUDED.evidence_sources,
           status = EXCLUDED.status,
           rejection_code = EXCLUDED.rejection_code,
           ksor_draft_path = EXCLUDED.ksor_draft_path,
           updated_at = now()`,
        [
          c.candidateId,
          c.orgId,
          c.candidateKind,
          c.isoWeek,
          c.topic,
          c.proposedLessonText,
          c.scope,
          c.proposerModel,
          c.provenanceExperienceIds,
          c.sourceMatterIds,
          c.distinctTransactionCount,
          c.evidenceSources,
          c.status,
          c.rejectionCode ?? null,
          c.ksorDraftPath ?? null,
        ],
      );
      written += 1;
    }

    await client.query('COMMIT');
    return written;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
