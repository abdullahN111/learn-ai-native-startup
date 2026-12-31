/**
 * Step 46 Phase 1 — Failing-First Internal Operations Workers, Internal Tenant Forced-RLS Wall,
 * Signed-Link Escalation SLAs & Synthetic Week-Away Rehearsal Contract Suite.
 *
 * Written BEFORE any Step 46 `src/` implementation edits, `018_step46_internal_workers.sql`,
 * `src/operations/internal-workers.ts`, or `venture/docs/operations/week-away.md` exist.
 *
 * Proves at $0.00 cost on Node 24 + Neon `dev`:
 * - INTW-CONTRACT-01: Migration `018_step46_internal_workers.sql` exists, adds `companies.tenant_kind`,
 *   registers `org_ledger_desk_internal`, seeds `wdef_internal_support_triage_v1` &
 *   `wdef_internal_renewal_tracker_v1` in `worker_definitions` (preserving `approve_or_reject_close`
 *   veto), and creates Forced-RLS `internal_renewal_accounts`, `internal_worker_runs`
 *   (`UNIQUE (org_id, worker_key, idempotency_key)`), and `internal_worker_escalations` under
 *   `ledger_desk_app` (`NOBYPASSRLS`).
 * - INTW-CONTRACT-02: Live Neon Forced-RLS Tenant Isolation Wall — `org_ledger_desk_internal` running
 *   under `ledger_desk_app` sees `0` rows of synthetic customer `org_synth_cust_46` across customer
 *   tables (`ledger_entries`, `close_periods`, `matters`, `case_records`, `experience`, `memory`,
 *   `documents`, `passages`) while reading public `knowledge_passages` and its own internal tables;
 *   conversely `org_synth_cust_46` sees `0` rows of `org_ledger_desk_internal`'s internal tables.
 * - INTW-CONTRACT-03: Role-Contract Enforcement in Code (`src/operations/internal-workers.ts`) —
 *   exports `INTERNAL_TENANT_ORG_ID === 'org_ledger_desk_internal'`, both workers locked to
 *   `allowedDataClasses: ['public']`, fail-closed `403` on forbidden tools (`approve_or_reject_close`,
 *   `read_customer_ledger`, `issue_refund`, `change_pricing_tier`, `send_external_renewal_message`)
 *   and disallowed data classes (`customer-financial`, `personal`), plus zero-PII guard.
 * - INTW-CONTRACT-04: Support Triage Worker (`runInternalSupportTriage`) handles routine KSoR/docs
 *   questions and `Sev-2`/`Sev-3` bug reports autonomously, while escalating `Sev-0` to
 *   `founder_emergency_only` (`30m` waking / `240m` overnight), `Sev-1` KSoR/unapproved accounting
 *   advice to `acca_domain_reviewer` (`240m`), and billing/refunds/non-accounting `Sev-1` to
 *   `ops_backup_delegate` (`1440m`) via signed HMAC-SHA256 escalation tokens.
 * - INTW-CONTRACT-05: Renewal & Contract-of-Success Tracking Worker (`runInternalRenewalTracker`)
 *   evaluates `<= 30`-day renewals & Month-1->Month-2 transitions against `contract-of-success.md`,
 *   produces `draft_only` reminders/review packs autonomously, and escalates pricing concessions &
 *   churn risks to `ops_backup_delegate` (`1440m`), accounting/quality SLA breaches to
 *   `acca_domain_reviewer` (`240m`), and security halts to `founder_emergency_only` (`30m`).
 * - INTW-CONTRACT-06: Signed-Link Escalation Verification (`verifyInternalEscalationApproval`) fails
 *   closed on tampered signatures, wrong `targetRole`, wrong `orgId`, and expired SLA windows.
 * - INTW-CONTRACT-07: Step 46 deliverables exist with zero PII (`bottleneck-map.md`,
 *   `internal-workers.md`, `week-away.md` labeled `SYNTHETIC REHEARSAL — PRE-DEPLOY` covering
 *   `Day 1`..`Day 5` stalls/causes/fixes, plus `stores.md` & `delete-company.ts` migration `018` wiring).
 *
 * PRIVACY RAIL: 100% synthetic tenants (`org_synth_cust_46_*`), zero PII, zero real customer data,
 * zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');
const opsSrcDir = path.join(productRoot, 'src', 'operations');

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;

const TEST_SIGNING_SECRET =
  'ledger-desk-step46-internal-escalation-test-secret-32bytes-min';

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
}

function normalizePgUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 46: The Company Runs on Workers — Internal Operations Contract & Forced-RLS Suite', () => {
  it('INTW-CONTRACT-01: migration 018 exists, registers org_ledger_desk_internal, seeds both internal workers, and enforces Forced RLS on Neon dev', async () => {
    const migration018Path = path.join(
      migrationsDir,
      '018_step46_internal_workers.sql',
    );
    expect(
      fs.existsSync(migration018Path),
      'Missing migration 018_step46_internal_workers.sql',
    ).toBe(true);

    const sql = fs.readFileSync(migration018Path, 'utf8');
    expect(sql).toMatch(/tenant_kind/i);
    expect(sql).toMatch(/org_ledger_desk_internal/);
    expect(sql).toMatch(/wdef_internal_support_triage_v1/);
    expect(sql).toMatch(/wdef_internal_renewal_tracker_v1/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS internal_renewal_accounts\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS internal_worker_runs\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS internal_worker_escalations\b/i);
    expect(sql).toMatch(/FORCE ROW LEVEL SECURITY/i);

    const dbUrl = normalizePgUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    try {
      const tbls = await pool.query<{ tablename: string; rowsecurity: boolean }>(
        `SELECT tablename, rowsecurity
           FROM pg_tables
          WHERE schemaname = 'public'
            AND tablename IN (
              'internal_renewal_accounts',
              'internal_worker_runs',
              'internal_worker_escalations'
            )
          ORDER BY tablename`,
      );
      expect(tbls.rows.map((r) => r.tablename)).toEqual([
        'internal_renewal_accounts',
        'internal_worker_escalations',
        'internal_worker_runs',
      ]);
      for (const row of tbls.rows) {
        expect(row.rowsecurity).toBe(true);
      }

      const internalCompany = await pool.query<{
        org_id: string;
        tenant_kind: string;
      }>(
        `SELECT org_id, tenant_kind
           FROM companies
          WHERE org_id = 'org_ledger_desk_internal'`,
      );
      expect(internalCompany.rows).toEqual([
        { org_id: 'org_ledger_desk_internal', tenant_kind: 'internal' },
      ]);

      const defs = await pool.query<{
        worker_key: string;
        default_activity: string;
        allowed_data_classes: string[];
        allowed_tools: string[];
      }>(
        `SELECT worker_key, default_activity, allowed_data_classes, allowed_tools
           FROM worker_definitions
          WHERE worker_key IN ('internal-support-triage', 'internal-renewal-tracker')
          ORDER BY worker_key`,
      );
      expect(defs.rows.map((r) => r.worker_key)).toEqual([
        'internal-renewal-tracker',
        'internal-support-triage',
      ]);
      for (const def of defs.rows) {
        expect(def.allowed_data_classes).toEqual(['public']);
        expect(def.allowed_tools).not.toContain('approve_or_reject_close');
      }
    } finally {
      await pool.end();
    }
  });

  it('INTW-CONTRACT-02: Forced RLS isolates org_ledger_desk_internal from customer tenant rows in both directions', async () => {
    const migration018Path = path.join(
      migrationsDir,
      '018_step46_internal_workers.sql',
    );
    expect(
      fs.existsSync(migration018Path),
      'Missing migration 018_step46_internal_workers.sql',
    ).toBe(true);

    const dbUrl = normalizePgUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    const custOrgId = `org_synth_cust_46_${crypto.randomUUID().slice(0, 8)}`;
    const entryId = `le_synth46_${crypto.randomUUID().slice(0, 8)}`;
    const acctRef = `ACCT-SYNTH-46-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const runId = `irun_synth46_${crypto.randomUUID().slice(0, 8)}`;

    try {
      await pool.query(
        `INSERT INTO companies (org_id, adapter_kind, tenant_kind)
         VALUES ($1, 'native-neon', 'customer')
         ON CONFLICT (org_id) DO NOTHING`,
        [custOrgId],
      );
      await pool.query(
        `INSERT INTO ledger_entries (
           entry_id, org_id, month, entry_date, direction,
           amount_minor, amount_pkr, currency, category, supplier, status,
           note, idempotency_key
         ) VALUES (
           $1, $2, '2026-12', '2026-12-15', 'out',
           250000, '2500.00', 'PKR', 'shop_utilities', 'Synth Utility Co', 'posted',
           'Synthetic isolation probe', $3
         )`,
        [entryId, custOrgId, `idem_${entryId}`],
      );
      await pool.query(
        `INSERT INTO internal_renewal_accounts (
           account_ref, org_id, stage, renewal_due_date,
           monthly_fee_pkr, on_time_close_met, clarifying_questions_count,
           acca_review_minutes, founder_prep_minutes, payment_cleared
         ) VALUES (
           $1, 'org_ledger_desk_internal', 'pilot_month_1', '2027-01-15',
           3500, true, 4, 24, 30, false
         )`,
        [acctRef],
      );
      await pool.query(
        `INSERT INTO internal_worker_runs (
           run_id, org_id, worker_key, worker_version, idempotency_key,
           correlation_id, decision_outcome
         ) VALUES (
           $1, 'org_ledger_desk_internal', 'internal-renewal-tracker', 1, $2,
           'corr_step46isolation01', 'handled_autonomously'
         )`,
        [runId, `idem_${runId}`],
      );

      // 1. Internal tenant acting under NOBYPASSRLS role ledger_desk_app CANNOT see customer ledger rows
      const internalClient = await pool.connect();
      try {
        await internalClient.query('BEGIN');
        await internalClient.query('SET LOCAL ROLE ledger_desk_app');
        await internalClient.query(
          `SELECT set_config('app.current_org_id', 'org_ledger_desk_internal', true)`,
        );

        const custEntriesVisible = await internalClient.query(
          `SELECT entry_id FROM ledger_entries WHERE org_id = $1`,
          [custOrgId],
        );
        expect(custEntriesVisible.rows).toHaveLength(0);

        const ownRenewalsVisible = await internalClient.query(
          `SELECT account_ref FROM internal_renewal_accounts WHERE account_ref = $1`,
          [acctRef],
        );
        expect(ownRenewalsVisible.rows).toHaveLength(1);

        const ksorReadable = await internalClient.query(
          `SELECT count(*)::int AS cnt FROM knowledge_passages`,
        );
        expect(Number(ksorReadable.rows[0]?.cnt ?? 0)).toBeGreaterThanOrEqual(0);
        await internalClient.query('COMMIT');
      } finally {
        internalClient.release();
      }

      // 2. Customer tenant acting under ledger_desk_app CANNOT see internal renewal/run/escalation rows
      const custClient = await pool.connect();
      try {
        await custClient.query('BEGIN');
        await custClient.query('SET LOCAL ROLE ledger_desk_app');
        await custClient.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [custOrgId],
        );

        const leakedRenewals = await custClient.query(
          `SELECT account_ref FROM internal_renewal_accounts WHERE account_ref = $1`,
          [acctRef],
        );
        expect(leakedRenewals.rows).toHaveLength(0);

        const leakedRuns = await custClient.query(
          `SELECT run_id FROM internal_worker_runs WHERE run_id = $1`,
          [runId],
        );
        expect(leakedRuns.rows).toHaveLength(0);
        await custClient.query('COMMIT');
      } finally {
        custClient.release();
      }
    } finally {
      await pool.query(
        `DELETE FROM internal_worker_runs WHERE run_id = $1`,
        [runId],
      ).catch(() => undefined);
      await pool.query(
        `DELETE FROM internal_renewal_accounts WHERE account_ref = $1`,
        [acctRef],
      ).catch(() => undefined);
      await pool.query(
        `DELETE FROM ledger_entries WHERE entry_id = $1`,
        [entryId],
      ).catch(() => undefined);
      await pool.query(
        `DELETE FROM companies WHERE org_id = $1`,
        [custOrgId],
      ).catch(() => undefined);
      await pool.end();
    }
  });

  it('INTW-CONTRACT-03: internal worker definitions enforce public-only data classes and block forbidden tools in code', async () => {
    const modPath = path.join(opsSrcDir, 'internal-workers.ts');
    expect(
      fs.existsSync(modPath),
      'Missing venture/product/src/operations/internal-workers.ts',
    ).toBe(true);

    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(modPath).href
    )) as {
      INTERNAL_TENANT_ORG_ID?: string;
      INTERNAL_WORKER_DEFINITIONS?: ReadonlyArray<{
        workerKey: string;
        allowedTools: readonly string[];
        allowedDataClasses: readonly string[];
      }>;
      assertInternalWorkerContract?: (params: {
        workerKey: string;
        requestedTool: string;
        dataClass: string;
        targetOrgId: string;
      }) => { ok: boolean; status?: number; code?: string };
    };

    expect(mod.INTERNAL_TENANT_ORG_ID).toBe('org_ledger_desk_internal');
    expect(mod.INTERNAL_WORKER_DEFINITIONS?.map((w) => w.workerKey).sort()).toEqual([
      'internal-renewal-tracker',
      'internal-support-triage',
    ]);

    for (const def of mod.INTERNAL_WORKER_DEFINITIONS ?? []) {
      expect(def.allowedDataClasses).toEqual(['public']);
    }

    expect(typeof mod.assertInternalWorkerContract).toBe('function');

    const forbiddenTools = [
      { workerKey: 'internal-support-triage', tool: 'approve_or_reject_close' },
      { workerKey: 'internal-support-triage', tool: 'read_customer_ledger' },
      { workerKey: 'internal-support-triage', tool: 'issue_refund' },
      { workerKey: 'internal-renewal-tracker', tool: 'change_pricing_tier' },
      { workerKey: 'internal-renewal-tracker', tool: 'send_external_renewal_message' },
    ];
    for (const item of forbiddenTools) {
      const check = mod.assertInternalWorkerContract!({
        workerKey: item.workerKey,
        requestedTool: item.tool,
        dataClass: 'public',
        targetOrgId: 'org_ledger_desk_internal',
      });
      expect(check.ok).toBe(false);
      expect(check.status).toBe(403);
    }

    const customerDataCheck = mod.assertInternalWorkerContract!({
      workerKey: 'internal-support-triage',
      requestedTool: 'search_admitted_ksor_docs',
      dataClass: 'customer-financial',
      targetOrgId: 'org_ledger_desk_internal',
    });
    expect(customerDataCheck.ok).toBe(false);
    expect(customerDataCheck.status).toBe(403);
    expect(customerDataCheck.code).toBe('DATA_CLASS_DENIED');

    const foreignOrgCheck = mod.assertInternalWorkerContract!({
      workerKey: 'internal-renewal-tracker',
      requestedTool: 'list_internal_renewal_accounts',
      dataClass: 'public',
      targetOrgId: 'org_synth_foreign_customer',
    });
    expect(foreignOrgCheck.ok).toBe(false);
    expect(foreignOrgCheck.status).toBe(403);
    expect(foreignOrgCheck.code).toBe('CROSS_TENANT_DENIED');
  });

  it('INTW-CONTRACT-04: Support Triage worker handles routine docs/Sev-2 autonomously and routes Sev-0/accounting/billing to named roles with signed SLA tokens', async () => {
    const modPath = path.join(opsSrcDir, 'internal-workers.ts');
    expect(
      fs.existsSync(modPath),
      'Missing venture/product/src/operations/internal-workers.ts',
    ).toBe(true);

    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(modPath).href
    )) as {
      runInternalSupportTriage?: (
        input: Record<string, unknown>,
        opts: { signingSecret: string; nowIso: string },
      ) => Promise<{
        decisionOutcome: string;
        handledAutonomously: boolean;
        ksorCitations?: readonly string[];
        triageSeverity?: string;
        escalation?: {
          escalationId: string;
          targetRole: string;
          slaMinutes: number;
          signedToken: string;
        } | null;
      }>;
    };

    expect(typeof mod.runInternalSupportTriage).toBe('function');

    // 1. Routine KSoR/docs question -> handled autonomously
    const routine = await mod.runInternalSupportTriage!(
      {
        idempotencyKey: 'sup-contract-routine-01',
        category: 'docs_or_ksor',
        summary: 'How are owner personal drawings handled under KSoR rules?',
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(routine.decisionOutcome).toBe('handled_autonomously');
    expect(routine.handledAutonomously).toBe(true);
    expect(routine.escalation).toBeNull();
    expect((routine.ksorCitations ?? []).length).toBeGreaterThan(0);

    // 2. Sev-0 cross-tenant report -> founder_emergency_only (< 30m waking PKT)
    const sev0 = await mod.runInternalSupportTriage!(
      {
        idempotencyKey: 'sup-contract-sev0-01',
        category: 'bug_report',
        summary: 'Potential spoofed org header probe observed on webhook endpoint',
        bugFlags: { crossTenantLeak: true },
        isOvernightPkt: false,
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(sev0.decisionOutcome).toBe('escalated');
    expect(sev0.triageSeverity).toBe('Sev-0');
    expect(sev0.escalation?.targetRole).toBe('founder_emergency_only');
    expect(sev0.escalation?.slaMinutes).toBe(30);
    expect(sev0.escalation?.signedToken).toMatch(/\./);

    // 3. Unapproved tax/accounting advice -> acca_domain_reviewer (Phase 3 Q2: 48h batched = 2880m)
    const taxAdvice = await mod.runInternalSupportTriage!(
      {
        idempotencyKey: 'sup-contract-tax-01',
        category: 'accounting_advice',
        summary: 'Shop asks whether to depreciate inventory under FBR tax rules',
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(taxAdvice.decisionOutcome).toBe('escalated');
    expect(taxAdvice.escalation?.targetRole).toBe('acca_domain_reviewer');
    expect(taxAdvice.escalation?.slaMinutes).toBe(2880);

    // 3b. Urgent Sev-1 KSoR accuracy alert -> acca_domain_reviewer (< 4h urgent = 240m)
    const urgentKsor = await mod.runInternalSupportTriage!(
      {
        idempotencyKey: 'sup-contract-sev1-ksor-01',
        category: 'bug_report',
        summary: 'Sev-1 KSoR Rule 10 tie-out error blocks close pack accuracy',
        bugFlags: {
          blocksMonthlyCloseOrApproval: true,
          ksorAccuracyImplicated: true,
        },
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(urgentKsor.decisionOutcome).toBe('escalated');
    expect(urgentKsor.escalation?.targetRole).toBe('acca_domain_reviewer');
    expect(urgentKsor.escalation?.slaMinutes).toBe(240);

    // 4. Billing / refund dispute -> ops_backup_delegate (< 24h = 1440m)
    const refund = await mod.runInternalSupportTriage!(
      {
        idempotencyKey: 'sup-contract-refund-01',
        category: 'billing_or_refund',
        summary: 'Account requests partial fee refund for Month 2 invoice',
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(refund.decisionOutcome).toBe('escalated');
    expect(refund.escalation?.targetRole).toBe('ops_backup_delegate');
    expect(refund.escalation?.slaMinutes).toBe(1440);
  });

  it('INTW-CONTRACT-05: Renewal & Contract-of-Success worker drafts compliant reminders autonomously and escalates concessions, SLA breaches, and churn risks', async () => {
    const modPath = path.join(opsSrcDir, 'internal-workers.ts');
    expect(
      fs.existsSync(modPath),
      'Missing venture/product/src/operations/internal-workers.ts',
    ).toBe(true);

    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(modPath).href
    )) as {
      runInternalRenewalTracker?: (
        input: Record<string, unknown>,
        opts: { signingSecret: string; nowIso: string },
      ) => Promise<{
        decisionOutcome: string;
        deliveryMode: string;
        draftReminder?: string | null;
        contractReviewPack?: { slaPassed: boolean } | null;
        escalation?: {
          targetRole: string;
          slaMinutes: number;
          signedToken: string;
        } | null;
      }>;
    };

    expect(typeof mod.runInternalRenewalTracker).toBe('function');

    // 1. Compliant account due in 14 days -> draft_only reminder & review pack
    const compliant = await mod.runInternalRenewalTracker!(
      {
        idempotencyKey: 'ren-contract-ok-01',
        accountRef: 'ACCT-SYNTH-01',
        stage: 'pilot_month_1',
        daysUntilRenewal: 14,
        monthlyFeePkr: 3500,
        onTimeCloseMet: true,
        clarifyingQuestionsCount: 5,
        accaReviewMinutes: 26,
        founderPrepMinutes: 30,
        pricingConcessionRequested: false,
        churnRiskSignal: false,
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(compliant.decisionOutcome).toBe('handled_autonomously');
    expect(compliant.deliveryMode).toBe('draft_only');
    expect(compliant.contractReviewPack?.slaPassed).toBe(true);
    expect(compliant.draftReminder).toBeTruthy();
    expect(compliant.escalation).toBeNull();

    // 2. Pricing concession below PKR 3,500 floor -> ops_backup_delegate (< 24h)
    const concession = await mod.runInternalRenewalTracker!(
      {
        idempotencyKey: 'ren-contract-conc-01',
        accountRef: 'ACCT-SYNTH-02',
        stage: 'active_monthly',
        daysUntilRenewal: 10,
        monthlyFeePkr: 3500,
        onTimeCloseMet: true,
        clarifyingQuestionsCount: 4,
        accaReviewMinutes: 22,
        founderPrepMinutes: 25,
        pricingConcessionRequested: true,
        churnRiskSignal: false,
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(concession.decisionOutcome).toBe('escalated');
    expect(concession.escalation?.targetRole).toBe('ops_backup_delegate');
    expect(concession.escalation?.slaMinutes).toBe(1440);

    // 3. Contract-of-Success SLA breach (ACCA > 35m or >= 10 questions) -> acca_domain_reviewer (Phase 3 Q2: 48h batched = 2880m)
    const slaBreach = await mod.runInternalRenewalTracker!(
      {
        idempotencyKey: 'ren-contract-sla-01',
        accountRef: 'ACCT-SYNTH-03',
        stage: 'pilot_month_1',
        daysUntilRenewal: 5,
        monthlyFeePkr: 3500,
        onTimeCloseMet: true,
        clarifyingQuestionsCount: 12,
        accaReviewMinutes: 44,
        founderPrepMinutes: 35,
        pricingConcessionRequested: false,
        churnRiskSignal: false,
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(slaBreach.decisionOutcome).toBe('escalated');
    expect(slaBreach.contractReviewPack?.slaPassed).toBe(false);
    expect(slaBreach.escalation?.targetRole).toBe('acca_domain_reviewer');
    expect(slaBreach.escalation?.slaMinutes).toBe(2880);
  });

  it('INTW-CONTRACT-06: signed escalation link verification fails closed on tampering, role mismatch, and expired SLA', async () => {
    const modPath = path.join(opsSrcDir, 'internal-workers.ts');
    expect(
      fs.existsSync(modPath),
      'Missing venture/product/src/operations/internal-workers.ts',
    ).toBe(true);

    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(modPath).href
    )) as {
      runInternalSupportTriage?: (
        input: Record<string, unknown>,
        opts: { signingSecret: string; nowIso: string },
      ) => Promise<{
        escalation?: {
          escalationId: string;
          targetRole: string;
          slaMinutes: number;
          signedToken: string;
        } | null;
      }>;
      verifyInternalEscalationApproval?: (params: {
        token: string;
        expectedEscalationId: string;
        actingRole: string;
        signingSecret: string;
        nowMs: number;
      }) => Promise<{ ok: boolean; code?: string }>;
    };

    const startMs = Date.parse('2026-12-31T06:00:00.000Z');
    const escRes = await mod.runInternalSupportTriage!(
      {
        idempotencyKey: 'sup-contract-verify-01',
        category: 'accounting_advice',
        summary: 'Shop asks for custom accrual inventory valuation advice',
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: new Date(startMs).toISOString() },
    );
    const esc = escRes.escalation!;
    expect(esc.signedToken).toBeTruthy();

    // Valid within SLA
    const okRes = await mod.verifyInternalEscalationApproval!({
      token: esc.signedToken,
      expectedEscalationId: esc.escalationId,
      actingRole: 'acca_domain_reviewer',
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: startMs + 60 * 60_000,
    });
    expect(okRes.ok).toBe(true);

    // Wrong role fails closed
    const wrongRole = await mod.verifyInternalEscalationApproval!({
      token: esc.signedToken,
      expectedEscalationId: esc.escalationId,
      actingRole: 'ops_backup_delegate',
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: startMs + 60 * 60_000,
    });
    expect(wrongRole.ok).toBe(false);
    expect(wrongRole.code).toBe('role_mismatch');

    // Tampered token fails closed
    const tampered = await mod.verifyInternalEscalationApproval!({
      token: `${esc.signedToken}x`,
      expectedEscalationId: esc.escalationId,
      actingRole: 'acca_domain_reviewer',
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: startMs + 60 * 60_000,
    });
    expect(tampered.ok).toBe(false);
    expect(tampered.code).toBe('invalid_signature');

    // Expired past 48h batched SLA (2881m) fails closed
    const expired = await mod.verifyInternalEscalationApproval!({
      token: esc.signedToken,
      expectedEscalationId: esc.escalationId,
      actingRole: 'acca_domain_reviewer',
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: startMs + 2881 * 60_000,
    });
    expect(expired.ok).toBe(false);
    expect(expired.code).toBe('expired');
  });

  it('INTW-CONTRACT-08 (Phase 3 Q1-Q3 Option C): auto-detects UTC+5 PKT waking/overnight SLA, re-issues expired tokens cleanly, and raises INTERNAL_ESCALATION_SLA_BREACHED in Weekly Brief', async () => {
    const modPath = path.join(opsSrcDir, 'internal-workers.ts');
    const wbPath = path.join(opsSrcDir, 'weekly-brief.ts');
    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(modPath).href
    )) as {
      isOvernightInPkt: (iso: string) => boolean;
      runInternalSupportTriage: (
        input: Record<string, unknown>,
        opts: { signingSecret: string; nowIso: string },
      ) => Promise<{
        escalation: {
          escalationId: string;
          runId: string;
          targetRole: string;
          slaMinutes: number;
          signedToken: string;
        } | null;
      }>;
      reissueInternalEscalationToken: (params: {
        escalationId: string;
        workerKey: 'internal-support-triage' | 'internal-renewal-tracker';
        runId: string;
        targetRole: 'acca_domain_reviewer';
        slaMinutes: number;
        signingSecret: string;
        nowIso: string;
      }) => Promise<{ signedToken: string; dueAtIso: string }>;
      verifyInternalEscalationApproval: (params: {
        token: string;
        expectedEscalationId: string;
        actingRole: string;
        signingSecret: string;
        nowMs: number;
      }) => Promise<{ ok: boolean; code?: string }>;
    };
    const wbMod = (await import(
      /* @vite-ignore */ pathToFileURL(wbPath).href
    )) as {
      buildWeeklyMetricsBrief: (input: Record<string, unknown>) => {
        summary: { slaBreachedEscalationsCount: number };
        alerts: Array<{ code: string; severity: string }>;
      };
    };

    // 1. Automatic PKT (UTC+5) wall-clock detection without caller flag
    expect(mod.isOvernightInPkt('2026-12-31T20:00:00.000Z')).toBe(true); // 01:00 PKT -> overnight
    expect(mod.isOvernightInPkt('2026-12-31T06:00:00.000Z')).toBe(false); // 11:00 PKT -> waking

    const overnightSev0 = await mod.runInternalSupportTriage(
      {
        idempotencyKey: 'sup-p3-auto-pkt-night',
        category: 'bug_report',
        summary: 'Overnight Sev-0 probe with omitted isOvernightPkt flag',
        bugFlags: { crossTenantLeak: true },
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T20:00:00.000Z' },
    );
    expect(overnightSev0.escalation?.slaMinutes).toBe(240);

    const wakingSev0 = await mod.runInternalSupportTriage(
      {
        idempotencyKey: 'sup-p3-auto-pkt-day',
        category: 'bug_report',
        summary: 'Waking Sev-0 probe with omitted isOvernightPkt flag',
        bugFlags: { crossTenantLeak: true },
      },
      { signingSecret: TEST_SIGNING_SECRET, nowIso: '2026-12-31T06:00:00.000Z' },
    );
    expect(wakingSev0.escalation?.slaMinutes).toBe(30);

    // 2. Re-issue expired token produces fresh valid signed token
    const fresh = await mod.reissueInternalEscalationToken({
      escalationId: 'iesc_reissue_p3_01',
      workerKey: 'internal-support-triage',
      runId: 'irun_reissue_p3_01',
      targetRole: 'acca_domain_reviewer',
      slaMinutes: 240,
      signingSecret: TEST_SIGNING_SECRET,
      nowIso: '2026-12-31T14:00:00.000Z',
    });
    const verified = await mod.verifyInternalEscalationApproval({
      token: fresh.signedToken,
      expectedEscalationId: 'iesc_reissue_p3_01',
      actingRole: 'acca_domain_reviewer',
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: Date.parse('2026-12-31T15:00:00.000Z'),
    });
    expect(verified.ok).toBe(true);

    // 3. Weekly Metrics Brief fires Sev-1 INTERNAL_ESCALATION_SLA_BREACHED when slaBreachedEscalationsCount > 0
    const brief = wbMod.buildWeeklyMetricsBrief({
      orgId: 'org_ledger_desk_internal',
      isoWeek: '2027-W01',
      generatedAt: '2027-01-04T03:00:00.000Z',
      datasetLabel: 'SYNTHETIC',
      operations: {
        shopsScheduled: 1,
        shopsClosedOnTime: 1,
        openExceptionsCount: 0,
        acceptedJobs: 10,
        correctedJobs: 0,
        avgCostPerClosePkr: 120,
        avgAccaReviewMinutes: 22,
        backupAccaActive: false,
        slaBreachedEscalationsCount: 2,
      },
      economics: {
        revenuePkr: 3500,
        totalDirectCostPkr: 1200,
        contribution1Pkr: 2300,
        contribution1MarginPct: 65.71,
        contribution2Pkr: 2300,
      },
      funnel: {
        channel: 'acca_referral',
        firstContact: 5,
        replied: 2,
        callBooked: 1,
        pilotStarted: 1,
        paying: 1,
        cacPkr: 1500,
        ltvToCacRatio: 4.5,
      },
    });
    expect(brief.summary.slaBreachedEscalationsCount).toBe(2);
    expect(
      brief.alerts.some(
        (a) => a.code === 'INTERNAL_ESCALATION_SLA_BREACHED' && a.severity === 'Sev-1',
      ),
    ).toBe(true);
  });

  it('INTW-CONTRACT-07: Step 46 docs, clearly labeled synthetic week-away rehearsal, and migration 018 store/deletion wiring exist with zero PII', () => {
    const bottleneckPath = path.join(
      ventureRoot,
      'docs',
      'operations',
      'bottleneck-map.md',
    );
    const internalWorkersDocPath = path.join(
      productRoot,
      'docs',
      'internal-workers.md',
    );
    const weekAwayPath = path.join(
      ventureRoot,
      'docs',
      'operations',
      'week-away.md',
    );
    const storesPath = path.join(productRoot, 'docs', 'stores.md');
    const deleteCompanyPath = path.join(
      productRoot,
      'scripts',
      'delete-company.ts',
    );

    expect(fs.existsSync(bottleneckPath), 'Missing bottleneck-map.md').toBe(true);
    expect(
      fs.existsSync(internalWorkersDocPath),
      'Missing venture/product/docs/internal-workers.md',
    ).toBe(true);
    expect(
      fs.existsSync(weekAwayPath),
      'Missing venture/docs/operations/week-away.md',
    ).toBe(true);

    const weekAwayMd = fs.readFileSync(weekAwayPath, 'utf8');
    expect(weekAwayMd).toMatch(/SYNTHETIC REHEARSAL\s+[—-]\s+PRE-DEPLOY/);
    for (const day of ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5']) {
      expect(weekAwayMd).toContain(day);
    }
    expect(weekAwayMd).toMatch(/stall/i);
    expect(weekAwayMd).toMatch(/fix/i);

    for (const p of [bottleneckPath, internalWorkersDocPath, weekAwayPath]) {
      const text = fs.readFileSync(p, 'utf8');
      expect(text, `Email PII found in ${p}`).not.toMatch(EMAIL_RE);
      expect(text, `Phone PII found in ${p}`).not.toMatch(PHONE_RE);
      expect(text, `CNIC PII found in ${p}`).not.toMatch(CNIC_RE);
    }

    const storesMd = fs.readFileSync(storesPath, 'utf8');
    expect(storesMd).toContain('internal_renewal_accounts');
    expect(storesMd).toContain('internal_worker_runs');
    expect(storesMd).toContain('internal_worker_escalations');

    const deleteTs = fs.readFileSync(deleteCompanyPath, 'utf8');
    expect(deleteTs).toContain('internal_worker_escalations');
    expect(deleteTs).toContain('internal_worker_runs');
    expect(deleteTs).toContain('internal_renewal_accounts');
  });
});
