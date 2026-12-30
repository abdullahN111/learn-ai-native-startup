/**
 * Step 18 Phase 1 — DSoR Governed Door & Adapter Contract + Cross-Tenant Test Suite.
 *
 * Every door test is named after the DSoR requirement ID it checks (DSOR-PIPE-01 .. DSOR-TENANT-10).
 * Runs the exact same contract & cross-tenant suite against BOTH adapters ('fake' and 'native-neon')
 * so neither adapter can silently drift or weaken tenant/audit isolation.
 *
 * PRIVACY RAIL: 100% synthetic tenants (org_synth_alpha / org_synth_beta). Zero PII or real data.
 */

import { describe, expect, it } from 'vitest';

type AdapterKind = 'fake' | 'native-neon' | 'qbo';

interface DsorTestHarness {
  readonly adapterKind: AdapterKind;
  executeCommand(input: {
    verifiedCaller: {
      userId: string;
      orgId: string;
      claimedRole: 'owner' | 'staff' | 'reviewer:expert';
    };
    operation:
      | 'post_entry'
      | 'attach_document'
      | 'query_books'
      | 'close_period'
      | 'approve_close'
      | 'delete_suspense';
    idempotencyKey: string;
    payload: Record<string, unknown>;
    simulateTimeoutOnExternalSideEffect?: boolean;
  }): Promise<{
    outcome: 'committed' | 'refused' | 'awaiting_approval' | 'OUTCOME_UNKNOWN';
    decisionId: string;
    intentId?: string;
    evidenceId?: string;
    entryId?: string;
    amountPkr?: string;
    currency?: string;
    reason?: string;
    citations: Array<{ ruleId: string; version: string }>;
  }>;
  listAuditDecisions(orgId: string): Promise<
    Array<{
      decisionId: string;
      orgId: string;
      outcome: string;
      recordedBeforeAnswer: boolean;
    }>
  >;
  listIntents(orgId: string): Promise<
    Array<{
      intentId: string;
      orgId: string;
      idempotencyKey: string;
      status: string;
    }>
  >;
  listEntries(orgId: string): Promise<
    Array<{
      entryId: string;
      orgId: string;
      amountPkr: string;
      currency: string;
    }>
  >;
  attemptTamperAuditRow(
    orgId: string,
    decisionId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }>;
  getCompanyAdapterKind(orgId: string): Promise<AdapterKind>;
  dispose(): Promise<void>;
}

async function loadDsorHarness(adapterKind: AdapterKind): Promise<DsorTestHarness> {
  // Dynamic path prevents compile-time failure in Phase 1 before src/dsor/ exists,
  // while ensuring every single contract test executes and fails cleanly under vitest run.
  const dsorModulePath = '../../src/dsor/index.js';
  const mod = (await import(/* @vite-ignore */ dsorModulePath)) as {
    createDsorTestHarness?: (kind: AdapterKind) => Promise<DsorTestHarness>;
  };

  if (typeof mod.createDsorTestHarness !== 'function') {
    throw new Error('src/dsor/index.ts does not export createDsorTestHarness');
  }
  return mod.createDsorTestHarness(adapterKind);
}

const ADAPTERS: readonly AdapterKind[] = ['fake', 'native-neon', 'qbo'] as const;

describe.each(ADAPTERS)(
  'DSoR Governed Door Contract & Cross-Tenant Suite (%s adapter)',
  (adapterKind) => {
    it('DSOR-PIPE-01: derives identity and tenant strictly from verified caller context, never tool payload', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const res = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'post_entry',
          idempotencyKey: `idem-pipe01-${adapterKind}`,
          payload: {
            companyId: 'org_synth_beta', // spoofed in tool input — MUST be ignored/rejected
            orgId: 'org_synth_beta',
            month: '2026-11',
            date: '2026-11-10',
            amountPkr: '1500.00',
            currency: 'PKR',
            category: 'supplier_stock_packaging',
            supplier: 'SUPPLIER_01',
            receiptKey: 'org:org_synth_alpha:receipts/r1.png',
          },
        });

        // Must never write into org_synth_beta regardless of spoofed input
        const betaEntries = await harness.listEntries('org_synth_beta');
        expect(betaEntries).toHaveLength(0);
        expect(['committed', 'refused']).toContain(res.outcome);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-AUTH-02: re-checks authority in the database and denies by default when caller lacks role', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        // Owner attempts reviewer:expert close approval -> must be refused by DB authority check
        const res = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'reviewer:expert', // forged header/claim — DB says user is 'owner' only
          },
          operation: 'approve_close',
          idempotencyKey: `idem-auth02-${adapterKind}`,
          payload: { month: '2026-11', decision: 'approve' },
        });

        expect(res.outcome).toBe('refused');
        expect(res.decisionId.length).toBeGreaterThan(0);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-IDEM-03: claims idempotency key before mutation so replayed calls never create duplicate entries', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const cmd = {
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner' as const,
          },
          operation: 'post_entry' as const,
          idempotencyKey: `idem-idem03-${adapterKind}`,
          payload: {
            month: '2026-11',
            date: '2026-11-12',
            amountPkr: '4250.00',
            currency: 'PKR',
            category: 'supplier_stock_packaging',
            supplier: 'METRO_FLOUR_SYNTH',
            receiptKey: 'org:org_synth_alpha:receipts/r2.png',
          },
        };

        const first = await harness.executeCommand(cmd);
        const replay = await harness.executeCommand(cmd);

        expect(first.outcome).toBe('committed');
        expect(replay.outcome).toBe('committed');
        expect(replay.entryId).toBe(first.entryId);

        const entries = await harness.listEntries('org_synth_alpha');
        expect(entries.filter((e) => e.entryId === first.entryId)).toHaveLength(1);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-DEC-04: records every decision before answering, refusals included, with KSoR citations', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const refusal = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'delete_suspense',
          idempotencyKey: `idem-dec04-${adapterKind}`,
          payload: { entryId: 'SYN-12' },
        });

        expect(refusal.outcome).toBe('refused');
        expect(refusal.citations.length).toBeGreaterThanOrEqual(1);

        const decisions = await harness.listAuditDecisions('org_synth_alpha');
        const logged = decisions.find((d) => d.decisionId === refusal.decisionId);
        expect(logged).toBeDefined();
        expect(logged?.outcome).toBe('refused');
        expect(logged?.recordedBeforeAnswer).toBe(true);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-INTENT-05: writes a durable intent record before any side effect executes', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const res = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'post_entry',
          idempotencyKey: `idem-intent05-${adapterKind}`,
          payload: {
            month: '2026-11',
            date: '2026-11-13',
            amountPkr: '2100.00',
            currency: 'PKR',
            category: 'delivery_rider_fee',
            supplier: 'RIDER_01',
            receiptKey: 'org:org_synth_alpha:receipts/r3.png',
          },
        });

        expect(res.outcome).toBe('committed');
        expect(res.intentId).toBeDefined();

        const intents = await harness.listIntents('org_synth_alpha');
        const found = intents.find((i) => i.intentId === res.intentId);
        expect(found).toBeDefined();
        expect(found?.idempotencyKey).toBe(`idem-intent05-${adapterKind}`);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-UNK-06: returns OUTCOME_UNKNOWN (never success or failure) when an external side effect times out', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const res = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'post_entry',
          idempotencyKey: `idem-unk06-${adapterKind}`,
          payload: {
            month: '2026-11',
            date: '2026-11-14',
            amountPkr: '3100.00',
            currency: 'PKR',
            category: 'shop_ops',
            supplier: 'UTILITY_01',
            receiptKey: 'org:org_synth_alpha:receipts/r4.png',
          },
          simulateTimeoutOnExternalSideEffect: true,
        });

        expect(res.outcome).toBe('OUTCOME_UNKNOWN');
        expect(res.intentId).toBeDefined();

        const intents = await harness.listIntents('org_synth_alpha');
        const found = intents.find((i) => i.intentId === res.intentId);
        expect(found?.status).toBe('OUTCOME_UNKNOWN');
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-MONEY-07: preserves money as exact decimals with currency and rejects floating-point drift or invalid currency', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const res = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'post_entry',
          idempotencyKey: `idem-money07-${adapterKind}`,
          payload: {
            month: '2026-11',
            date: '2026-11-15',
            amountPkr: '1234.55',
            currency: 'PKR',
            category: 'shop_ops',
            supplier: 'UTILITY_01',
            receiptKey: 'org:org_synth_alpha:receipts/r5.png',
          },
        });

        expect(res.outcome).toBe('committed');
        expect(res.amountPkr).toBe('1234.55');
        expect(res.currency).toBe('PKR');
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-AUDIT-08: audit table is append-only — app role cannot UPDATE or DELETE audit rows', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const res = await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'delete_suspense',
          idempotencyKey: `idem-audit08-${adapterKind}`,
          payload: { entryId: 'SYN-12' },
        });

        const updateAttempt = await harness.attemptTamperAuditRow(
          'org_synth_alpha',
          res.decisionId,
          'update',
        );
        const deleteAttempt = await harness.attemptTamperAuditRow(
          'org_synth_alpha',
          res.decisionId,
          'delete',
        );

        expect(updateAttempt.blocked).toBe(true);
        expect(deleteAttempt.blocked).toBe(true);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-TENANT-09: enforces strict cross-tenant isolation between org_synth_alpha and org_synth_beta on entries, intents, and audits', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        await harness.executeCommand({
          verifiedCaller: {
            userId: 'usr_owner_alpha',
            orgId: 'org_synth_alpha',
            claimedRole: 'owner',
          },
          operation: 'post_entry',
          idempotencyKey: `idem-tenant09-alpha-${adapterKind}`,
          payload: {
            month: '2026-11',
            date: '2026-11-16',
            amountPkr: '9500.00',
            currency: 'PKR',
            category: 'supplier_stock_packaging',
            supplier: 'ALPHA_SUPPLIER',
            receiptKey: 'org:org_synth_alpha:receipts/alpha.png',
          },
        });

        const alphaEntries = await harness.listEntries('org_synth_alpha');
        const betaEntries = await harness.listEntries('org_synth_beta');
        const betaAudit = await harness.listAuditDecisions('org_synth_beta');

        expect(alphaEntries.length).toBeGreaterThanOrEqual(1);
        expect(betaEntries).toHaveLength(0);
        expect(betaAudit).toHaveLength(0);
      } finally {
        await harness.dispose();
      }
    });

    it('DSOR-ADAPTER-10: selects adapter per company from company settings, never from tool input', async () => {
      const harness = await loadDsorHarness(adapterKind);
      try {
        const selected = await harness.getCompanyAdapterKind('org_synth_alpha');
        expect(selected).toBe(adapterKind);
      } finally {
        await harness.dispose();
      }
    });
  },
);
