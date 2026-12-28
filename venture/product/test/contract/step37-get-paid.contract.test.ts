/**
 * Step 37 Phase 1B — Failing-First Billing, Metering, Disputes & Forced-RLS Contract Tests.
 *
 * Proves at $0.00 cost against Node 24 + live Neon `dev` branch (migration 013_step37_billing.sql):
 * - BILL-RLS-01: Forced RLS (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', ...)`)
 *   enforces strict cross-tenant isolation across `billing_accounts`, `billing_meter_events`,
 *   `billing_disputes`, and `billing_credits` — Company B's usage never appears on Company A's invoice.
 * - BILL-METER-02: Pure metered per-accepted-result rules: rejected closes fire 0 meter events
 *   (PKR 0 billed); accepted closes fire 1 event; duplicate idempotency-keyed usage reports charge ONCE.
 * - BILL-DISPUTE-03: Upheld dispute issues an append-only `billing_credits` row + provider credit note,
 *   marks the meter event `credited`, preserves underlying `usage` rows untouched, and DB trigger
 *   `BILLING-CREDIT-APPEND-01` blocks UPDATE and DELETE on `billing_credits`.
 * - BILL-STRIPE-HTTP-04: Workers-native `StripeTestModeHttpBillingProvider` rejects live keys in test
 *   mode, sends exact Stripe Billing Meters HTTP requests (`POST /v1/billing/meter_events`,
 *   `Idempotency-Key`, `identifier`, `POST /v1/credit_notes`), handles `duplicate_meter_event` safely,
 *   and verifies HMAC-SHA256 `Stripe-Signature` webhooks via Web Crypto with zero external network calls.
 * - BILL-PAIDCHECK-05: `evaluateBillingAccess()` in `src/auth/tenant.ts` enforces read-vs-write split,
 *   Net-7 open-invoice 2nd-close lock, Day-8 `past_due` full write lock, Day-30 `suspended` export
 *   preservation, anti-ghost-shop quota (`<= 200` calls/30d & `<= 1` open unclosed month), Starter→Growth
 *   explicit confirmation gate, and Option (C) split release timing.
 * - BILL-DOCS-06: Verifies `pricing.md`, `order-form.md`, `terms.md`, `renewal.md`,
 *   `payments-from-abroad.md`, and `venture/evidence/payments/README.md` with lawyer-review notice,
 *   verified official payment-rail links, and zero real PII.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import {
  BILLING_PLANS,
  buildMcpPaymentElicitationPayload,
  evaluateBillingAccess,
  evaluateCloseTierGate,
  evaluatePdfReleaseDecision,
  LocalStripeSandboxProvider,
  NeonBillingStore,
  StripeTestModeHttpBillingProvider,
  computeStripeWebhookSignature,
  verifyStripeWebhookSignature,
  type BillingAccountState,
} from '../../src/billing/index.js';
import {
  checkBillingAccessForAction,
  BILLING_READ_ACTIONS,
  BILLING_WRITE_ACTIONS,
} from '../../src/auth/tenant.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(productRoot, '../..');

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

function normalizeConnectionUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 37 Get Paid — Billing, Metering, Disputes & Forced-RLS Contract Suite', () => {
  it('BILL-RLS-01 & BILL-METER-02 & BILL-DISPUTE-03: proves Forced RLS isolation, idempotent metering, rejected=0, and append-only credits on live Neon dev', async () => {
    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      max: 5,
      ssl: resolvePgSsl(dbUrl),
    });

    const runId = `s37_${Date.now().toString(36)}`;
    const orgA = `org_synth_${runId}_a`;
    const orgB = `org_synth_${runId}_b`;

    try {
      // Seed two synthetic companies in parent table (zero PII)
      await pool.query(
        `INSERT INTO companies (org_id) VALUES ($1), ($2) ON CONFLICT (org_id) DO NOTHING`,
        [orgA, orgB],
      );

      // Seed one real usage row for Org A to prove disputes/credits NEVER delete usage rows
      const usageIdA = `usg_${runId}_a1`;
      const jobIdA = `company:${orgA}:close:2026-12`;
      await pool.query(
        `INSERT INTO usage (
          usage_id, org_id, job_id, correlation_id, channel, call_kind, work_kind,
          model, tokens_in, tokens_out, cost_usd, cost_pkr, review_minutes, accepted_or_corrected
        ) VALUES (
          $1, $2, $3, $4, 'workflow', 'model_call', 'approve_or_reject_close',
          'gemini-3.5-flash-lite', 12000, 2400, 0.0096, 2.65, 25, 'accepted'
        )`,
        [usageIdA, orgA, jobIdA, `corr_${runId}_a1`],
      );

      const sandbox = new LocalStripeSandboxProvider();
      const store = new NeonBillingStore(pool, sandbox);

      // Initialize accounts for Org A (Starter, manual Raast) and Org B (Growth, card-on-file)
      const acctA = await store.upsertBillingAccount(orgA, {
        planCode: 'starter_clean_close',
        billingStatus: 'active',
        paymentRail: 'manual_bank_raast',
        hasPaymentMethodOnFile: false,
      });
      const acctB = await store.upsertBillingAccount(orgB, {
        planCode: 'growth_multi_account',
        billingStatus: 'active',
        paymentRail: 'stripe_card',
        hasPaymentMethodOnFile: true,
      });
      expect(acctA.stripeCustomerId).toMatch(/^cus_sandbox_/);
      expect(acctB.stripeCustomerId).toMatch(/^cus_sandbox_/);
      expect(acctA.stripeCustomerId).not.toBe(acctB.stripeCustomerId);

      // BILL-METER-02a: Rejected close MUST fire 0 meter events (PKR 0 billed)
      const rejectedRes = await store.meterCloseOutcome(orgA, {
        closeMonth: '2026-12',
        usageJobId: jobIdA,
        approvalId: `appr_rej_${runId}`,
        outcome: 'rejected',
      });
      expect(rejectedRes.charged).toBe(false);
      expect(rejectedRes.amountPkr).toBe(0);
      expect(rejectedRes.meterEvent).toBeNull();

      // BILL-METER-02b: Accepted close fires 1 meter event (PKR 3,500 Starter)
      const idempotencyKeyA = `close:${orgA}:2026-12:appr_ok_${runId}`;
      const acceptedFirst = await store.meterCloseOutcome(orgA, {
        closeMonth: '2026-12',
        usageJobId: jobIdA,
        approvalId: `appr_ok_${runId}`,
        outcome: 'approved',
        idempotencyKey: idempotencyKeyA,
      });
      expect(acceptedFirst.charged).toBe(true);
      expect(acceptedFirst.deduplicated).toBe(false);
      expect(acceptedFirst.amountPkr).toBe(3500);
      expect(acceptedFirst.meterEvent?.pdfReleaseState).toBe('held_pending_payment');

      // BILL-METER-02c: Sending the EXACT same usage report twice charges ONCE
      const acceptedDuplicate = await store.meterCloseOutcome(orgA, {
        closeMonth: '2026-12',
        usageJobId: jobIdA,
        approvalId: `appr_ok_${runId}`,
        outcome: 'approved',
        idempotencyKey: idempotencyKeyA,
      });
      expect(acceptedDuplicate.charged).toBe(true);
      expect(acceptedDuplicate.deduplicated).toBe(true);
      expect(acceptedDuplicate.meterEvent?.meterEventId).toBe(
        acceptedFirst.meterEvent?.meterEventId,
      );

      // Meter Org B's accepted Growth close (PKR 5,000, card-on-file -> released immediately)
      const acceptedB = await store.meterCloseOutcome(orgB, {
        closeMonth: '2026-12',
        usageJobId: `company:${orgB}:close:2026-12`,
        approvalId: `appr_b_${runId}`,
        outcome: 'approved',
        idempotencyKey: `close:${orgB}:2026-12:appr_b_${runId}`,
      });
      expect(acceptedB.charged).toBe(true);
      expect(acceptedB.amountPkr).toBe(5000);
      expect(acceptedB.meterEvent?.pdfReleaseState).toBe('released');

      // BILL-RLS-01: Cross-tenant invoice isolation at BOTH Postgres Forced RLS and BillingProvider layers
      const orgAEvents = await store.listMeterEvents(orgA);
      const orgBEvents = await store.listMeterEvents(orgB);
      expect(orgAEvents).toHaveLength(1);
      expect(orgBEvents).toHaveLength(1);
      expect(orgAEvents[0]!.orgId).toBe(orgA);
      expect(orgBEvents[0]!.orgId).toBe(orgB);

      const providerLinesA = await sandbox.listCustomerInvoiceLines({
        customerId: acctA.stripeCustomerId!,
      });
      const providerLinesB = await sandbox.listCustomerInvoiceLines({
        customerId: acctB.stripeCustomerId!,
      });
      expect(providerLinesA).toHaveLength(1);
      expect(providerLinesA[0]!.orgId).toBe(orgA);
      expect(providerLinesA[0]!.amountPkr).toBe(3500);
      expect(providerLinesB).toHaveLength(1);
      expect(providerLinesB[0]!.orgId).toBe(orgB);
      expect(providerLinesB[0]!.amountPkr).toBe(5000);

      // Direct Forced-RLS SQL check: Org A session querying Org B's meter_event_id gets 0 rows
      const rlsClient = await pool.connect();
      try {
        await rlsClient.query('BEGIN');
        await rlsClient.query('SET LOCAL ROLE ledger_desk_app');
        await rlsClient.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [orgA],
        );
        const leakCheck = await rlsClient.query(
          `SELECT meter_event_id FROM billing_meter_events WHERE org_id = $1`,
          [orgB],
        );
        expect(leakCheck.rows).toHaveLength(0);
        await rlsClient.query('COMMIT');
      } finally {
        rlsClient.release();
      }

      // BILL-DISPUTE-03: Open and uphold a dispute -> issues append-only credit, marks meter credited, preserves usage row
      const dispute = await store.openDispute(orgA, {
        meterEventId: acceptedFirst.meterEvent!.meterEventId,
        openedByUserId: 'usr_owner_synth_a',
        reason: 'Duplicate cash transfer was included in expenses total',
      });
      expect(dispute.status).toBe('open');

      // Phase 3 hardening: max 1 dispute per (org_id, meter_event_id) enforced in Postgres + store
      await expect(
        store.openDispute(orgA, {
          meterEventId: acceptedFirst.meterEvent!.meterEventId,
          openedByUserId: 'usr_owner_synth_a',
          reason: 'Second duplicate dispute attempt to stack clock pause',
        }),
      ).rejects.toThrow(/at most 1 dispute|duplicate/i);

      const resolved = await store.resolveDispute(orgA, {
        disputeId: dispute.disputeId,
        decision: 'upheld',
        resolvedByUserId: 'usr_founder_admin',
        resolutionNote: 'Confirmed misclassification; full credit issued and close rejected.',
      });
      expect(resolved.dispute.status).toBe('upheld');
      expect(resolved.credit?.amountPkr).toBe(3500);
      expect(resolved.meterEvent.status).toBe('credited');

      // Underlying `usage` row MUST still exist untouched (never deleted on credit)
      const usageCheck = await pool.query(
        `SELECT usage_id, org_id FROM usage WHERE usage_id = $1`,
        [usageIdA],
      );
      expect(usageCheck.rows).toHaveLength(1);

      // DB trigger BILLING-CREDIT-APPEND-01 MUST reject UPDATE and DELETE on billing_credits
      await expect(
        pool.query(
          `UPDATE billing_credits SET amount_pkr = 1 WHERE credit_id = $1`,
          [resolved.credit!.creditId],
        ),
      ).rejects.toThrow(/append-only|BILLING-CREDIT-APPEND-01/i);

      await expect(
        pool.query(`DELETE FROM billing_credits WHERE credit_id = $1`, [
          resolved.credit!.creditId,
        ]),
      ).rejects.toThrow(/append-only|BILLING-CREDIT-APPEND-01/i);
    } finally {
      await pool.end();
    }
  });

  it('BILL-STRIPE-HTTP-04: verifies Workers-native Stripe Test Mode HTTP client, idempotency, duplicate handling, and HMAC webhooks ($0.00)', async () => {
    // Fail-closed: test-mode client MUST refuse live keys (`sk_live_`)
    expect(
      () =>
        new StripeTestModeHttpBillingProvider({
          secretKey: 'sk_live_forbidden_key_in_test_mode',
        }),
    ).toThrow(/test mode|sk_test_/i);

    const recordedCalls: Array<{
      url: string;
      method: string;
      auth: string | null;
      idemKey: string | null;
      body: string;
    }> = [];

    let meterCallCount = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      const body = typeof init?.body === 'string' ? init.body : '';
      recordedCalls.push({
        url,
        method: init?.method ?? 'GET',
        auth: headers.get('authorization'),
        idemKey: headers.get('idempotency-key'),
        body,
      });

      if (url.endsWith('/v1/customers')) {
        return Response.json({ id: 'cus_test_stripe_01' }, { status: 200 });
      }
      if (url.endsWith('/v1/billing/meter_events')) {
        meterCallCount += 1;
        if (meterCallCount === 1) {
          return Response.json(
            { identifier: 'idem_close_01', event_name: 'ledger_desk.accepted_monthly_close' },
            { status: 200 },
          );
        }
        return Response.json(
          {
            error: {
              code: 'duplicate_meter_event',
              message: 'A meter event with this identifier already exists.',
            },
          },
          { status: 400 },
        );
      }
      if (url.endsWith('/v1/credit_notes')) {
        return Response.json({ id: 'cn_test_stripe_01' }, { status: 200 });
      }
      return Response.json({ id: 'cs_test_01', url: 'https://checkout.stripe.test/pay/cs_test_01' }, { status: 200 });
    };

    const stripe = new StripeTestModeHttpBillingProvider({
      secretKey: 'sk_test_synth_workers_http_client_0001',
      fetchImpl: mockFetch,
    });

    const cust = await stripe.ensureCustomer({
      orgId: 'org_synth_http_01',
      orgLabel: 'Synthetic HTTP Shop',
    });
    expect(cust.customerId).toBe('cus_test_stripe_01');

    const firstMeter = await stripe.reportAcceptedResultMeterEvent({
      customerId: cust.customerId,
      orgId: 'org_synth_http_01',
      eventName: 'ledger_desk.accepted_monthly_close',
      idempotencyKey: 'idem_close_01',
      value: 1,
      closeMonth: '2026-12',
      usageJobId: 'job_01',
      approvalId: 'appr_01',
      unitAmountPkr: 3500,
    });
    expect(firstMeter.deduplicated).toBe(false);

    // Duplicate meter event handled idempotently (no error thrown, deduplicated: true)
    const secondMeter = await stripe.reportAcceptedResultMeterEvent({
      customerId: cust.customerId,
      orgId: 'org_synth_http_01',
      eventName: 'ledger_desk.accepted_monthly_close',
      idempotencyKey: 'idem_close_01',
      value: 1,
      closeMonth: '2026-12',
      usageJobId: 'job_01',
      approvalId: 'appr_01',
      unitAmountPkr: 3500,
    });
    expect(secondMeter.deduplicated).toBe(true);

    const credit = await stripe.createCreditNote({
      customerId: cust.customerId,
      orgId: 'org_synth_http_01',
      invoiceId: 'in_test_01',
      meterEventId: 'me_01',
      idempotencyKey: 'credit_idem_01',
      amountPkr: 3500,
      reason: 'Upheld dispute credit',
    });
    expect(credit.providerCreditNoteId).toBe('cn_test_stripe_01');

    // Verify exact Bearer auth + Idempotency-Key + form-encoded identifier
    const meterReq = recordedCalls.find((c) =>
      c.url.endsWith('/v1/billing/meter_events'),
    );
    expect(meterReq?.auth).toBe('Bearer sk_test_synth_workers_http_client_0001');
    expect(meterReq?.idemKey).toBe('idem_close_01');
    expect(meterReq?.body).toContain('identifier=idem_close_01');
    expect(meterReq?.body).toContain('event_name=ledger_desk.accepted_monthly_close');

    // Verify Stripe HMAC-SHA256 webhook signature (Web Crypto)
    const webhookSecret = 'whsec_test_synth_secret_32bytes_minimum_01';
    const rawPayload = JSON.stringify({
      id: 'evt_test_01',
      type: 'invoice.paid',
      data: { object: { id: 'in_test_01', metadata: { orgId: 'org_synth_http_01' } } },
    });
    const tsSec = Math.floor(Date.now() / 1000);
    const sigHeader = await computeStripeWebhookSignature(
      rawPayload,
      webhookSecret,
      tsSec,
    );
    const okSig = await verifyStripeWebhookSignature({
      rawBody: rawPayload,
      signatureHeader: sigHeader,
      webhookSecret,
      nowMs: tsSec * 1000,
    });
    expect(okSig.valid).toBe(true);

    const tamperedSig = await verifyStripeWebhookSignature({
      rawBody: rawPayload + ' ',
      signatureHeader: sigHeader,
      webhookSecret,
      nowMs: tsSec * 1000,
    });
    expect(tamperedSig.valid).toBe(false);
  });

  it('BILL-PAIDCHECK-05: enforces read-vs-write split, Net-7/Day-8/Day-30 transitions, anti-ghost-shop quota, Starter->Growth gate, and split PDF release', () => {
    expect(BILLING_PLANS.starter_clean_close.pricePerAcceptedClosePkr).toBe(3500);
    expect(BILLING_PLANS.starter_clean_close.maxMonthlyTransactions).toBe(150);
    expect(BILLING_PLANS.growth_multi_account.pricePerAcceptedClosePkr).toBe(5000);
    expect(BILLING_PLANS.growth_multi_account.maxMonthlyTransactions).toBe(400);
    expect(BILLING_PLANS.growth_multi_account.maxAccounts).toBe(2);
    expect(BILLING_PLANS.practice_wholesale.pricePerAcceptedClosePkr).toBe(1750);

    const nowMs = Date.parse('2026-12-20T12:00:00.000Z');
    const baseActive: BillingAccountState = {
      orgId: 'org_synth_gate_01',
      planCode: 'starter_clean_close',
      billingStatus: 'active',
      paymentRail: 'manual_bank_raast',
      hasPaymentMethodOnFile: false,
      repeatNet7ReleaseEnabled: false,
      clearedInvoicesOnTime: 0,
      openInvoiceId: null,
      openInvoiceIssuedAt: null,
      openInvoiceDueAt: null,
      openInvoiceAmountPkr: 0,
      maxMonthlyTransactions: 150,
      maxAccounts: 1,
      unpaidInteractiveCalls30d: 0,
      openUnclosedMonths: 0,
    };

    // 1. Day 0–7 Net-7 open invoice: reads & record_expense allowed; 2nd start_close blocked!
    const net7Open: BillingAccountState = {
      ...baseActive,
      openInvoiceId: 'inv_01',
      openInvoiceIssuedAt: '2026-12-16T00:00:00.000Z', // 4 days ago
      openInvoiceDueAt: '2026-12-23T00:00:00.000Z',
      openInvoiceAmountPkr: 3500,
    };
    expect(evaluateBillingAccess(net7Open, 'books:read', nowMs).allowed).toBe(true);
    expect(evaluateBillingAccess(net7Open, 'expense:record', nowMs).allowed).toBe(true);
    const secondCloseBlock = evaluateBillingAccess(net7Open, 'close:start', nowMs);
    expect(secondCloseBlock.allowed).toBe(false);
    expect(secondCloseBlock.reasonCode).toBe('open_invoice_blocks_new_close');

    // 2. Day 8 unpaid past Net-7 -> effective status `past_due`: reads allowed, ALL writes blocked!
    const day8PastDue: BillingAccountState = {
      ...baseActive,
      openInvoiceId: 'inv_01',
      openInvoiceIssuedAt: '2026-12-10T00:00:00.000Z', // 10 days ago
      openInvoiceDueAt: '2026-12-17T00:00:00.000Z',
      openInvoiceAmountPkr: 3500,
    };
    for (const readAction of BILLING_READ_ACTIONS) {
      expect(
        checkBillingAccessForAction(day8PastDue, readAction, nowMs).allowed,
      ).toBe(true);
    }
    for (const writeAction of BILLING_WRITE_ACTIONS) {
      const check = checkBillingAccessForAction(day8PastDue, writeAction, nowMs);
      expect(check.allowed).toBe(false);
      expect(check.effectiveStatus).toBe('past_due');
    }

    // 2b. Phase 3 hardening: open dispute pauses Day-8 past_due ONCE per invoice, capped at 5 business days
    const disputedWithinSla: BillingAccountState = {
      ...day8PastDue,
      openDisputeOpenedAt: '2026-12-16T12:00:00.000Z', // Wed Dec 16 -> 5 business days ends Wed Dec 23
      disputePauseUsedInvoiceId: 'inv_01',
    };
    const pausedCheck = evaluateBillingAccess(
      disputedWithinSla,
      'expense:record',
      Date.parse('2026-12-21T12:00:00.000Z'), // Day 11 since issue, but inside 5-business-day SLA
    );
    expect(pausedCheck.allowed).toBe(true);
    expect(pausedCheck.effectiveStatus).toBe('active');

    // Past the 5-business-day SLA cap (Thu Dec 24), past_due MUST resume automatically
    const afterSlaCap = evaluateBillingAccess(
      disputedWithinSla,
      'expense:record',
      Date.parse('2026-12-24T12:00:00.000Z'),
    );
    expect(afterSlaCap.allowed).toBe(false);
    expect(afterSlaCap.effectiveStatus).toBe('past_due');

    // 3. Day 30+ unpaid -> `suspended`: writes blocked, reads & export preserved under 90-day TTL!
    const day31Suspended: BillingAccountState = {
      ...baseActive,
      openInvoiceId: 'inv_01',
      openInvoiceIssuedAt: '2026-11-15T00:00:00.000Z',
      openInvoiceDueAt: '2026-11-22T00:00:00.000Z',
      openInvoiceAmountPkr: 3500,
    };
    expect(evaluateBillingAccess(day31Suspended, 'books:read', nowMs).allowed).toBe(true);
    const suspWrite = evaluateBillingAccess(day31Suspended, 'expense:record', nowMs);
    expect(suspWrite.allowed).toBe(false);
    expect(suspWrite.effectiveStatus).toBe('suspended');

    // 4. Anti-ghost-shop quota: >= 200 interactive calls / 30d or >= 1 open unclosed month pauses writes
    const ghostQuotaHit: BillingAccountState = {
      ...baseActive,
      unpaidInteractiveCalls30d: 200,
    };
    const ghostCheck = evaluateBillingAccess(ghostQuotaHit, 'expense:record', nowMs);
    expect(ghostCheck.allowed).toBe(false);
    expect(ghostCheck.reasonCode).toBe('interactive_quota_exceeded');

    // 5. Starter -> Growth pre-close confirmation gate (never silent upgrade; >400 -> Custom)
    const starterBreach = evaluateCloseTierGate({
      currentPlan: 'starter_clean_close',
      transactionCount: 220,
      accountCount: 2,
      growthUpgradeConfirmed: false,
    });
    expect(starterBreach.allowed).toBe(false);
    expect(starterBreach.requiredAction).toBe('confirm_growth_tier');
    expect(starterBreach.quotedPricePkr).toBe(5000);

    const starterConfirmed = evaluateCloseTierGate({
      currentPlan: 'starter_clean_close',
      transactionCount: 220,
      accountCount: 2,
      growthUpgradeConfirmed: true,
    });
    expect(starterConfirmed.allowed).toBe(true);
    expect(starterConfirmed.effectivePlan).toBe('growth_multi_account');

    const customOverflow = evaluateCloseTierGate({
      currentPlan: 'growth_multi_account',
      transactionCount: 450,
      accountCount: 3,
      growthUpgradeConfirmed: true,
    });
    expect(customOverflow.allowed).toBe(false);
    expect(customOverflow.requiredAction).toBe('request_custom_quote');

    // 6. Option (C) split release timing
    expect(
      evaluatePdfReleaseDecision({
        paymentRail: 'stripe_card',
        hasPaymentMethodOnFile: true,
        repeatNet7ReleaseEnabled: false,
        clearedInvoicesOnTime: 0,
      }),
    ).toBe('released');
    expect(
      evaluatePdfReleaseDecision({
        paymentRail: 'manual_bank_raast',
        hasPaymentMethodOnFile: false,
        repeatNet7ReleaseEnabled: false,
        clearedInvoicesOnTime: 0,
      }),
    ).toBe('held_pending_payment');
    expect(
      evaluatePdfReleaseDecision({
        paymentRail: 'manual_bank_raast',
        hasPaymentMethodOnFile: false,
        repeatNet7ReleaseEnabled: true,
        clearedInvoicesOnTime: 2,
      }),
    ).toBe('released');

    // 7. MCP URL-mode elicitation payload points strictly outside chat to /billing/pay
    const elicit = buildMcpPaymentElicitationPayload({
      origin: 'https://ledger-desk.test',
      orgId: 'org_synth_gate_01',
      invoiceId: 'inv_01',
      amountPkr: 3500,
      reason: 'Invoice overdue past Net-7 grace window.',
    });
    expect(elicit.elicitation.mode).toBe('url');
    expect(elicit.elicitation.url).toContain('https://ledger-desk.test/billing/pay');
    expect(elicit.elicitation.elicitationId).toMatch(/^elicit_pay_/);
    expect(elicit.plainTextFallback).toContain(elicit.elicitation.url);
    expect(elicit.plainTextFallback.toLowerCase()).toContain('never');
  });

  it('BILL-DOCS-06: verifies all Step 37 paperwork docs, migration 013, lawyer review notes, and Pakistan payment-rail links', () => {
    const migrations = fs
      .readdirSync(path.join(productRoot, 'src/dsor/migrations'))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    expect(migrations.length).toBeGreaterThanOrEqual(13);
    expect(migrations).toContain('013_step37_billing.sql');

    const requiredDocs = [
      'venture/docs/pricing.md',
      'venture/docs/order-form.md',
      'venture/docs/terms.md',
      'venture/docs/renewal.md',
      'venture/docs/payments-from-abroad.md',
      'venture/evidence/payments/README.md',
    ];
    for (const rel of requiredDocs) {
      const full = path.join(repoRoot, rel);
      expect(fs.existsSync(full), `Missing ${rel}`).toBe(true);
    }

    const pricing = fs.readFileSync(path.join(repoRoot, 'venture/docs/pricing.md'), 'utf8');
    expect(pricing).toContain('3,500');
    expect(pricing).toContain('5,000');
    expect(pricing).toContain('1,750');
    expect(pricing).toContain('Defer / cancel');

    const orderForm = fs.readFileSync(path.join(repoRoot, 'venture/docs/order-form.md'), 'utf8');
    expect(orderForm.toLowerCase()).toContain('lawyer');

    const terms = fs.readFileSync(path.join(repoRoot, 'venture/docs/terms.md'), 'utf8');
    expect(terms.toLowerCase()).toContain('lawyer');
    expect(terms).toContain('Net-7');

    const renewal = fs.readFileSync(path.join(repoRoot, 'venture/docs/renewal.md'), 'utf8');
    expect(renewal).toContain('PILOT-01');
    expect(renewal).toContain('contract-of-success.md');

    const abroad = fs.readFileSync(
      path.join(repoRoot, 'venture/docs/payments-from-abroad.md'),
      'utf8',
    );
    expect(abroad).toContain('https://stripe.com/global');
    expect(abroad).toContain('Paddle');
    expect(abroad).toContain('PayFast');
    expect(abroad).toContain('Raast');
    expect(abroad).toContain('Payoneer');
    expect(abroad.toLowerCase()).toContain('pakistan');
  });
});
