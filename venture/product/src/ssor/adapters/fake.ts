/**
 * Deterministic in-memory Fake SSoR + Outbox Store (for fast unit/contract tests).
 * Enforces identical server-assigned origins, append-only immutability, superseding resolution,
 * atomic rollback on matter+outbox writes, accept-once consumer semantics, and tenant isolation.
 */

import type { AdapterKind } from '../../dsor/types.js';
import {
  assignServerOrigin,
  type AppendCaseRecordInput,
  type CaseRecord,
  type MatterRecord,
  type OutboxEventRecord,
  type SsorStore,
  type WriteMatterAndOutboxInput,
} from '../types.js';

interface FakeOrgSsor {
  matters: Map<string, MatterRecord>; // keyed by workflowId
  records: CaseRecord[];
  outbox: OutboxEventRecord[];
  processedEvents: Set<string>;
}

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export class FakeSsorStore implements SsorStore {
  readonly adapterKind: AdapterKind = 'fake';
  readonly #orgs = new Map<string, FakeOrgSsor>();

  #org(orgId: string): FakeOrgSsor {
    let store = this.#orgs.get(orgId);
    if (!store) {
      store = {
        matters: new Map(),
        records: [],
        outbox: [],
        processedEvents: new Set(),
      };
      this.#orgs.set(orgId, store);
    }
    return store;
  }

  async ensureMatter(input: {
    orgId: string;
    month: string;
    workflowId: string;
  }): Promise<MatterRecord> {
    const store = this.#org(input.orgId);
    const existing = store.matters.get(input.workflowId);
    if (existing) return { ...existing };

    const now = new Date().toISOString();
    const created: MatterRecord = {
      matterId: randomId('mat'),
      orgId: input.orgId,
      month: input.month,
      workflowId: input.workflowId,
      stage: 'initialized',
      closePackReleased: false,
      createdAt: now,
      updatedAt: now,
    };
    store.matters.set(input.workflowId, created);
    return { ...created };
  }

  async appendCaseRecord(input: AppendCaseRecordInput): Promise<CaseRecord> {
    const store = this.#org(input.orgId);
    const origin = assignServerOrigin(input.sourceType);
    const record: CaseRecord = Object.freeze({
      recordId: randomId('rec'),
      matterId: input.matterId,
      orgId: input.orgId,
      kind: input.kind,
      origin,
      effectiveAt: input.effectiveAt,
      recordedAt: new Date().toISOString(),
      supersedesRecordId: input.supersedesRecordId ?? null,
      summary: input.summary,
      ksorCitations: [...(input.ksorCitations ?? [])],
      dsorEvidenceIds: [...(input.dsorEvidenceIds ?? [])],
    });
    store.records.push(record);
    return { ...record };
  }

  async listCaseRecords(
    orgId: string,
    matterId: string,
  ): Promise<CaseRecord[]> {
    return this.#org(orgId)
      .records.filter((r) => r.matterId === matterId)
      .map((r) => ({ ...r }));
  }

  async listActiveCaseRecords(
    orgId: string,
    matterId: string,
  ): Promise<CaseRecord[]> {
    const all = await this.listCaseRecords(orgId, matterId);
    const superseded = new Set(
      all
        .map((r) => r.supersedesRecordId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    );
    return all.filter((r) => !superseded.has(r.recordId));
  }

  async attemptTamperCaseRecord(
    orgId: string,
    recordId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }> {
    const exists = this.#org(orgId).records.some(
      (r) => r.recordId === recordId,
    );
    return {
      blocked: true,
      error: exists
        ? `case_records is append-only (SSOR-APPEND-03): ${mode.toUpperCase()} is forbidden`
        : 'case_records row not found under tenant scope',
    };
  }

  async writeMatterAndOutboxAtomically(
    input: WriteMatterAndOutboxInput,
  ): Promise<{ matterId: string; outboxId: string }> {
    const store = this.#org(input.orgId);
    // Snapshot prior state to emulate real ACID rollback on mid-tx failure
    const prevMatter = store.matters.get(input.workflowId);
    const prevOutboxLen = store.outbox.length;

    try {
      const now = new Date().toISOString();
      const matterId = prevMatter?.matterId ?? randomId('mat');
      if (!prevMatter) {
        store.matters.set(input.workflowId, {
          matterId,
          orgId: input.orgId,
          month: input.month,
          workflowId: input.workflowId,
          stage: 'initialized',
          closePackReleased: false,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (input.simulateFailureAfterMatterWrite) {
        throw new Error(
          'Simulated transaction failure between matter write and outbox insert',
        );
      }

      const outboxId = randomId('obx');
      if (!store.outbox.some((o) => o.eventId === input.eventId)) {
        store.outbox.push({
          outboxId,
          orgId: input.orgId,
          eventId: input.eventId,
          eventType: input.eventType,
          payload: { ...input.payload },
          status: 'pending',
          createdAt: now,
        });
      }
      return { matterId, outboxId };
    } catch (err) {
      // Roll back both writes atomically
      if (prevMatter) {
        store.matters.set(input.workflowId, prevMatter);
      } else {
        store.matters.delete(input.workflowId);
      }
      store.outbox.length = prevOutboxLen;
      throw err;
    }
  }

  async listOutboxEvents(orgId: string): Promise<OutboxEventRecord[]> {
    return this.#org(orgId).outbox.map((o) => ({ ...o }));
  }

  async consumeEventOnce(
    orgId: string,
    eventId: string,
    handler: () => Promise<void>,
  ): Promise<{ accepted: boolean; duplicate: boolean }> {
    const store = this.#org(orgId);
    if (store.processedEvents.has(eventId)) {
      return { accepted: false, duplicate: true };
    }
    await handler();
    store.processedEvents.add(eventId);
    const idx = store.outbox.findIndex((o) => o.eventId === eventId);
    if (idx >= 0) {
      store.outbox[idx] = { ...store.outbox[idx]!, status: 'processed' };
    }
    return { accepted: true, duplicate: false };
  }

  async dispose(): Promise<void> {
    // Nothing to release in memory
  }
}
