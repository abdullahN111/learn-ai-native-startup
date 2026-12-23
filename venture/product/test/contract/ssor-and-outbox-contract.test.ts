/**
 * Step 19 Phase 1 — SSoR Case File, Transactional Outbox & Single-Tx DSoR Batching Contract Suite.
 *
 * Runs identically against BOTH 'fake' and live Neon Postgres 'native-neon' (Forced RLS + NOBYPASSRLS
 * role `ledger_desk_app` + append-only triggers on `case_records`).
 *
 * PRIVACY RAIL: 100% synthetic tenants (org_synth_alpha / org_synth_beta). Zero PII, zero real data.
 */

import { describe, expect, it } from 'vitest';

type AdapterKind = 'fake' | 'native-neon';

type CaseRecordOrigin = 'observed' | 'confirmed' | 'reported' | 'inferred';
type CaseRecordKind = 'episode' | 'claim' | 'decision';

interface CaseRecordOutput {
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

interface OutboxEventOutput {
  readonly outboxId: string;
  readonly orgId: string;
  readonly eventId: string;
  readonly eventType: string;
  readonly status: 'pending' | 'dispatched' | 'processed';
}

interface Step19ContractHarness {
  readonly adapterKind: AdapterKind;
  ensureMatter(input: {
    orgId: string;
    month: string;
    workflowId: string;
  }): Promise<{ matterId: string; orgId: string; month: string; stage: string }>;
  appendCaseRecord(input: {
    orgId: string;
    matterId: string;
    kind: CaseRecordKind;
    sourceType:
      | 'dsor_authority'
      | 'verified_human_approval'
      | 'external_email_or_whatsapp'
      | 'model_inference';
    claimedOrigin?: CaseRecordOrigin; // MUST be ignored by server!
    effectiveAt: string;
    summary: string;
    supersedesRecordId?: string;
    ksorCitations?: Array<{ ruleId: string; version: string }>;
    dsorEvidenceIds?: string[];
  }): Promise<CaseRecordOutput>;
  listCaseRecords(orgId: string, matterId: string): Promise<CaseRecordOutput[]>;
  listActiveCaseRecords(
    orgId: string,
    matterId: string,
  ): Promise<CaseRecordOutput[]>;
  attemptTamperCaseRecord(
    orgId: string,
    recordId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }>;
  writeMatterAndOutboxAtomically(input: {
    orgId: string;
    month: string;
    workflowId: string;
    eventId: string;
    eventType: string;
    payload: Record<string, unknown>;
    simulateFailureAfterMatterWrite?: boolean;
  }): Promise<{ matterId: string; outboxId: string }>;
  listOutboxEvents(orgId: string): Promise<OutboxEventOutput[]>;
  consumeEventOnce(
    orgId: string,
    eventId: string,
    handler: () => Promise<void>,
  ): Promise<{ accepted: boolean; duplicate: boolean }>;
  measureDsorPostEntryTransactions(orgId: string): Promise<{
    outcome: string;
    transactionCount: number;
  }>;
  dispose(): Promise<void>;
}

async function loadStep19Harness(
  adapterKind: AdapterKind,
): Promise<Step19ContractHarness> {
  // Dynamic import keeps `npm run typecheck` green in Phase 1 before src/ssor/ exists,
  // while every contract test executes and fails cleanly under `npm test`.
  const ssorModulePath = '../../src/ssor/index.js';
  const mod = (await import(/* @vite-ignore */ ssorModulePath)) as {
    createStep19ContractHarness?: (
      kind: AdapterKind,
    ) => Promise<Step19ContractHarness>;
  };
  if (typeof mod.createStep19ContractHarness !== 'function') {
    throw new Error(
      'src/ssor/index.ts does not export createStep19ContractHarness',
    );
  }
  return mod.createStep19ContractHarness(adapterKind);
}

const ADAPTERS: readonly AdapterKind[] = ['fake', 'native-neon'] as const;

describe.each(ADAPTERS)(
  'Step 19 SSoR Case File, Outbox & Single-Tx DSoR Contract Suite (%s adapter)',
  (adapterKind) => {
    it('SSOR-ORIGIN-01: server assigns origin strictly from sourceType and ignores writer-claimed origin', async () => {
      const h = await loadStep19Harness(adapterKind);
      try {
        const matter = await h.ensureMatter({
          orgId: 'org_synth_alpha',
          month: '2026-11',
          workflowId: `company:org_synth_alpha:close:2026-11:${adapterKind}:origin`,
        });

        const emailRec = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'claim',
          sourceType: 'external_email_or_whatsapp',
          claimedOrigin: 'confirmed', // spoofed — MUST become 'reported'
          effectiveAt: '2026-11-28T09:00:00.000Z',
          summary: 'Supplier claims bank details changed in email.',
        });
        expect(emailRec.origin).toBe('reported');

        const modelRec = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'claim',
          sourceType: 'model_inference',
          claimedOrigin: 'observed', // spoofed — MUST become 'inferred'
          effectiveAt: '2026-11-28T09:05:00.000Z',
          summary: 'Inferred category shop_ops from partial caption.',
        });
        expect(modelRec.origin).toBe('inferred');

        const dsorRec = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'episode',
          sourceType: 'dsor_authority',
          claimedOrigin: 'reported',
          effectiveAt: '2026-11-28T09:10:00.000Z',
          summary: 'DSoR committed entry ent_123.',
          dsorEvidenceIds: ['dec_123', 'int_123', 'ent_123'],
        });
        expect(dsorRec.origin).toBe('observed');

        const humanRec = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'decision',
          sourceType: 'verified_human_approval',
          effectiveAt: '2026-11-28T09:15:00.000Z',
          summary: 'ACCA approved close pack.',
          ksorCitations: [{ ruleId: 'rule-10', version: 'v1' }],
        });
        expect(humanRec.origin).toBe('confirmed');
      } finally {
        await h.dispose();
      }
    });

    it('SSOR-TIMES-02: every case record carries two timestamps (effectiveAt and server recordedAt)', async () => {
      const h = await loadStep19Harness(adapterKind);
      try {
        const matter = await h.ensureMatter({
          orgId: 'org_synth_alpha',
          month: '2026-10',
          workflowId: `company:org_synth_alpha:close:2026-10:${adapterKind}:times`,
        });

        const rec = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'claim',
          sourceType: 'external_email_or_whatsapp',
          effectiveAt: '2026-10-15T12:00:00.000Z',
          summary: 'Waiting on owner since Tuesday.',
        });

        expect(rec.effectiveAt).toBe('2026-10-15T12:00:00.000Z');
        expect(Date.parse(rec.recordedAt)).toBeGreaterThan(
          Date.parse('2026-01-01T00:00:00.000Z'),
        );
      } finally {
        await h.dispose();
      }
    });

    it('SSOR-APPEND-03: case_records is append-only (UPDATE/DELETE blocked) and corrections supersede prior rows', async () => {
      const h = await loadStep19Harness(adapterKind);
      try {
        const matter = await h.ensureMatter({
          orgId: 'org_synth_alpha',
          month: '2026-09',
          workflowId: `company:org_synth_alpha:close:2026-09:${adapterKind}:append`,
        });

        const first = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'claim',
          sourceType: 'model_inference',
          effectiveAt: '2026-09-20T08:00:00.000Z',
          summary: 'Draft category: shop_ops',
        });

        const updateBlocked = await h.attemptTamperCaseRecord(
          'org_synth_alpha',
          first.recordId,
          'update',
        );
        const deleteBlocked = await h.attemptTamperCaseRecord(
          'org_synth_alpha',
          first.recordId,
          'delete',
        );
        expect(updateBlocked.blocked).toBe(true);
        expect(deleteBlocked.blocked).toBe(true);

        const correction = await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: matter.matterId,
          kind: 'claim',
          sourceType: 'verified_human_approval',
          effectiveAt: '2026-09-21T10:00:00.000Z',
          summary: 'Corrected category: owner_drawing_personal (KSoR Rule 05)',
          supersedesRecordId: first.recordId,
          ksorCitations: [{ ruleId: 'rule-05', version: 'v1' }],
        });
        expect(correction.supersedesRecordId).toBe(first.recordId);

        const all = await h.listCaseRecords('org_synth_alpha', matter.matterId);
        const active = await h.listActiveCaseRecords(
          'org_synth_alpha',
          matter.matterId,
        );
        expect(all.length).toBeGreaterThanOrEqual(2);
        expect(active.some((r) => r.recordId === first.recordId)).toBe(false);
        expect(active.some((r) => r.recordId === correction.recordId)).toBe(
          true,
        );
      } finally {
        await h.dispose();
      }
    });

    it('OUTBOX-ATOMIC-06: domain change + outbox row commit atomically (rollback writes neither) and consumer accepts each event once', async () => {
      const h = await loadStep19Harness(adapterKind);
      try {
        const failedEventId = `evt_rollback_${adapterKind}_${Date.now()}`;
        await expect(
          h.writeMatterAndOutboxAtomically({
            orgId: 'org_synth_alpha',
            month: '2026-04',
            workflowId: `company:org_synth_alpha:close:2026-04:${failedEventId}`,
            eventId: failedEventId,
            eventType: 'monthly_close.started',
            payload: { month: '2026-04' },
            simulateFailureAfterMatterWrite: true,
          }),
        ).rejects.toThrow();

        const afterRollback = await h.listOutboxEvents('org_synth_alpha');
        expect(
          afterRollback.some((e) => e.eventId === failedEventId),
        ).toBe(false);

        const goodEventId = `evt_commit_${adapterKind}_${Date.now()}`;
        await h.writeMatterAndOutboxAtomically({
          orgId: 'org_synth_alpha',
          month: '2026-03',
          workflowId: `company:org_synth_alpha:close:2026-03:${goodEventId}`,
          eventId: goodEventId,
          eventType: 'monthly_close.started',
          payload: { month: '2026-03' },
        });

        let executions = 0;
        const firstConsume = await h.consumeEventOnce(
          'org_synth_alpha',
          goodEventId,
          async () => {
            executions += 1;
          },
        );
        const secondConsume = await h.consumeEventOnce(
          'org_synth_alpha',
          goodEventId,
          async () => {
            executions += 1;
          },
        );

        expect(firstConsume).toEqual({ accepted: true, duplicate: false });
        expect(secondConsume).toEqual({ accepted: false, duplicate: true });
        expect(executions).toBe(1);
      } finally {
        await h.dispose();
      }
    });

    it('SSOR-TENANT-07: Forced RLS isolates matters, case_records, and outbox_events between org_synth_alpha and org_synth_beta', async () => {
      const h = await loadStep19Harness(adapterKind);
      try {
        const eventId = `evt_tenant_${adapterKind}_${Date.now()}`;
        const created = await h.writeMatterAndOutboxAtomically({
          orgId: 'org_synth_alpha',
          month: '2026-02',
          workflowId: `company:org_synth_alpha:close:2026-02:${eventId}`,
          eventId,
          eventType: 'bank_feed.received',
          payload: { amountPkr: '1500.00' },
        });

        await h.appendCaseRecord({
          orgId: 'org_synth_alpha',
          matterId: created.matterId,
          kind: 'episode',
          sourceType: 'dsor_authority',
          effectiveAt: '2026-02-28T10:00:00.000Z',
          summary: 'Alpha confidential close episode',
        });

        // org_synth_beta must see ZERO alpha case records and ZERO alpha outbox events
        const betaRecords = await h.listCaseRecords(
          'org_synth_beta',
          created.matterId,
        );
        const betaOutbox = await h.listOutboxEvents('org_synth_beta');
        expect(betaRecords).toHaveLength(0);
        expect(betaOutbox.some((e) => e.eventId === eventId)).toBe(false);
      } finally {
        await h.dispose();
      }
    });

    it('DSOR-BATCH-08 (Step 18 carry-forward): DSoR post_entry batches Section 21 queries into 1 transaction per command', async () => {
      const h = await loadStep19Harness(adapterKind);
      try {
        const measured =
          await h.measureDsorPostEntryTransactions('org_synth_alpha');
        expect(measured.outcome).toBe('committed');
        expect(measured.transactionCount).toBe(1);
      } finally {
        await h.dispose();
      }
    });
  },
);
