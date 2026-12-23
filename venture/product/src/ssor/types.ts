/**
 * SSoR (State System of Record — Append-Only Case Files) & Transactional Outbox Types.
 *
 * Core SSoR rules:
 * - One matter per company's monthly close (`matters`).
 * - Append-only `case_records` (episodes, claims, decisions); corrections supersede via `supersedesRecordId`.
 * - Every record carries two times (`effectiveAt` and server `recordedAt`) and a server-assigned
 *   `origin` (`observed` | `confirmed` | `reported` | `inferred`) derived strictly from `sourceType`,
 *   NEVER from a writer-supplied claim.
 * - Case files track state and explain decisions (KSoR rule versions + DSoR evidence IDs by reference),
 *   and NEVER authorize a DSoR write on their own.
 */

import type { AdapterKind } from '../dsor/types.js';

export type CaseRecordKind = 'episode' | 'claim' | 'decision';

export type CaseRecordOrigin =
  | 'observed'
  | 'confirmed'
  | 'reported'
  | 'inferred';

export type CaseRecordSourceType =
  | 'dsor_authority'
  | 'verified_human_approval'
  | 'external_email_or_whatsapp'
  | 'model_inference';

/**
 * Server-assigned origin mapping — writer-supplied `claimedOrigin` is ALWAYS ignored.
 */
export function assignServerOrigin(
  sourceType: CaseRecordSourceType,
): CaseRecordOrigin {
  switch (sourceType) {
    case 'dsor_authority':
      return 'observed';
    case 'verified_human_approval':
      return 'confirmed';
    case 'external_email_or_whatsapp':
      return 'reported';
    case 'model_inference':
      return 'inferred';
  }
}

export interface MatterRecord {
  readonly matterId: string;
  readonly orgId: string;
  readonly month: string;
  readonly workflowId: string;
  readonly stage: string;
  readonly ledgerSnapshotHash?: string;
  readonly closePackReleased: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CaseRecord {
  readonly recordId: string;
  readonly matterId: string;
  readonly orgId: string;
  readonly kind: CaseRecordKind;
  readonly origin: CaseRecordOrigin;
  readonly effectiveAt: string;
  readonly recordedAt: string;
  readonly supersedesRecordId: string | null;
  readonly summary: string;
  readonly ksorCitations: ReadonlyArray<{ ruleId: string; version: string }>;
  readonly dsorEvidenceIds: readonly string[];
}

export interface OutboxEventRecord {
  readonly outboxId: string;
  readonly orgId: string;
  readonly eventId: string;
  readonly eventType: string;
  readonly payload: Record<string, unknown>;
  readonly status: 'pending' | 'dispatched' | 'processed';
  readonly createdAt: string;
}

export interface AppendCaseRecordInput {
  readonly orgId: string;
  readonly matterId: string;
  readonly kind: CaseRecordKind;
  readonly sourceType: CaseRecordSourceType;
  /** Ignored by server — present in input type only to prove writer spoofing is rejected. */
  readonly claimedOrigin?: CaseRecordOrigin;
  readonly effectiveAt: string;
  readonly summary: string;
  readonly supersedesRecordId?: string;
  readonly ksorCitations?: ReadonlyArray<{ ruleId: string; version: string }>;
  readonly dsorEvidenceIds?: readonly string[];
}

export interface WriteMatterAndOutboxInput {
  readonly orgId: string;
  readonly month: string;
  readonly workflowId: string;
  readonly eventId: string;
  readonly eventType: string;
  readonly payload: Record<string, unknown>;
  readonly simulateFailureAfterMatterWrite?: boolean;
}

export interface SsorStore {
  readonly adapterKind: AdapterKind;

  ensureMatter(input: {
    orgId: string;
    month: string;
    workflowId: string;
  }): Promise<MatterRecord>;

  appendCaseRecord(input: AppendCaseRecordInput): Promise<CaseRecord>;

  listCaseRecords(orgId: string, matterId: string): Promise<CaseRecord[]>;

  listActiveCaseRecords(orgId: string, matterId: string): Promise<CaseRecord[]>;

  attemptTamperCaseRecord(
    orgId: string,
    recordId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }>;

  writeMatterAndOutboxAtomically(
    input: WriteMatterAndOutboxInput,
  ): Promise<{ matterId: string; outboxId: string }>;

  listOutboxEvents(orgId: string): Promise<OutboxEventRecord[]>;

  consumeEventOnce(
    orgId: string,
    eventId: string,
    handler: () => Promise<void>,
  ): Promise<{ accepted: boolean; duplicate: boolean }>;

  dispose(): Promise<void>;
}
