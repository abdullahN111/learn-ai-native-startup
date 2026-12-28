/**
 * Step 37: Per-Company Durable Object SQLite Billing Store (`DoBillingStore`).
 *
 * Lives inside `OrgProcessStoreDO` (`company:<orgId>:process-store`) so every company's
 * billing account, metered accepted-result events, disputes, and append-only credits are
 * isolated inside that company's dedicated Durable Object SQLite database and backed by
 * `BillingProvider` (`StripeTestModeHttpBillingProvider` when `sk_test_...` is set, or
 * `LocalStripeSandboxProvider` at `$0.00`).
 */

import type { Env } from '../contracts.js';
import {
  ACCEPTED_CLOSE_METER_EVENT_NAME,
  BILLING_PLANS,
  createDefaultBillingAccountState,
  evaluatePdfReleaseDecision,
  NET_GRACE_DAYS,
} from './plans.js';
import type { BillingProvider } from './provider.js';
import type {
  BillingAccountState,
  BillingCredit,
  BillingDispute,
  BillingMeterEvent,
  BillingPlanCode,
  BillingStatus,
  PaymentRail,
} from './types.js';

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
}

export class DoBillingStore {
  readonly #sql: SqlStorage;
  readonly #provider: BillingProvider;

  constructor(sql: SqlStorage, provider: BillingProvider, _env?: Env) {
    this.#sql = sql;
    this.#provider = provider;
    this.#initSchema();
  }

  #initSchema(): void {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _step37_billing_accounts (
        org_id TEXT PRIMARY KEY,
        plan_code TEXT NOT NULL DEFAULT 'starter_clean_close',
        billing_status TEXT NOT NULL DEFAULT 'active',
        payment_rail TEXT NOT NULL DEFAULT 'manual_bank_raast',
        stripe_customer_id TEXT,
        stripe_subscription_id TEXT,
        has_payment_method_on_file INTEGER NOT NULL DEFAULT 0,
        repeat_net7_release_enabled INTEGER NOT NULL DEFAULT 0,
        cleared_invoices_on_time INTEGER NOT NULL DEFAULT 0,
        open_invoice_id TEXT,
        open_invoice_issued_at TEXT,
        open_invoice_due_at TEXT,
        open_invoice_amount_pkr INTEGER NOT NULL DEFAULT 0,
        max_monthly_transactions INTEGER NOT NULL DEFAULT 150,
        max_accounts INTEGER NOT NULL DEFAULT 1,
        unpaid_interactive_calls_30d INTEGER NOT NULL DEFAULT 0,
        open_unclosed_months INTEGER NOT NULL DEFAULT 0,
        open_dispute_opened_at TEXT,
        dispute_pause_used_invoice_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _step37_billing_meter_events (
        meter_event_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        close_month TEXT NOT NULL,
        usage_job_id TEXT NOT NULL,
        approval_id TEXT NOT NULL,
        plan_code TEXT NOT NULL,
        event_name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_amount_pkr INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'PKR',
        status TEXT NOT NULL DEFAULT 'invoiced',
        provider_event_id TEXT,
        provider_invoice_id TEXT,
        pdf_release_state TEXT NOT NULL DEFAULT 'held_pending_payment',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (org_id, idempotency_key)
      );

      CREATE TABLE IF NOT EXISTS _step37_billing_disputes (
        dispute_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        meter_event_id TEXT NOT NULL,
        opened_by_user_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        resolution_note TEXT,
        resolved_by_user_id TEXT,
        opened_at TEXT NOT NULL,
        resolved_at TEXT,
        UNIQUE (org_id, meter_event_id)
      );

      CREATE TABLE IF NOT EXISTS _step37_billing_credits (
        credit_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        dispute_id TEXT NOT NULL,
        meter_event_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        amount_pkr INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'PKR',
        provider_credit_note_id TEXT,
        reason TEXT NOT NULL,
        issued_by_user_id TEXT NOT NULL,
        issued_at TEXT NOT NULL,
        UNIQUE (org_id, idempotency_key)
      );

      CREATE TRIGGER IF NOT EXISTS trg_step37_billing_credits_no_update
        BEFORE UPDATE ON _step37_billing_credits
        BEGIN
          SELECT RAISE(ABORT, 'billing_credits is append-only (BILLING-CREDIT-APPEND-01): UPDATE is forbidden');
        END;

      CREATE TRIGGER IF NOT EXISTS trg_step37_billing_credits_no_delete
        BEFORE DELETE ON _step37_billing_credits
        BEGIN
          SELECT RAISE(ABORT, 'billing_credits is append-only (BILLING-CREDIT-APPEND-01): DELETE is forbidden');
        END;
    `);
  }

  #mapAccount(row: Record<string, SqlStorageValue>): BillingAccountState {
    return {
      orgId: String(row.org_id),
      planCode: row.plan_code as BillingPlanCode,
      billingStatus: row.billing_status as BillingStatus,
      paymentRail: row.payment_rail as PaymentRail,
      stripeCustomerId: row.stripe_customer_id
        ? String(row.stripe_customer_id)
        : null,
      stripeSubscriptionId: row.stripe_subscription_id
        ? String(row.stripe_subscription_id)
        : null,
      hasPaymentMethodOnFile: Number(row.has_payment_method_on_file) === 1,
      repeatNet7ReleaseEnabled: Number(row.repeat_net7_release_enabled) === 1,
      clearedInvoicesOnTime: Number(row.cleared_invoices_on_time ?? 0),
      openInvoiceId: row.open_invoice_id ? String(row.open_invoice_id) : null,
      openInvoiceIssuedAt: row.open_invoice_issued_at
        ? String(row.open_invoice_issued_at)
        : null,
      openInvoiceDueAt: row.open_invoice_due_at
        ? String(row.open_invoice_due_at)
        : null,
      openInvoiceAmountPkr: Number(row.open_invoice_amount_pkr ?? 0),
      maxMonthlyTransactions: Number(row.max_monthly_transactions ?? 150),
      maxAccounts: Number(row.max_accounts ?? 1),
      unpaidInteractiveCalls30d: Number(row.unpaid_interactive_calls_30d ?? 0),
      openUnclosedMonths: Number(row.open_unclosed_months ?? 0),
      openDisputeOpenedAt: row.open_dispute_opened_at
        ? String(row.open_dispute_opened_at)
        : null,
      disputePauseUsedInvoiceId: row.dispute_pause_used_invoice_id
        ? String(row.dispute_pause_used_invoice_id)
        : null,
      updatedAt: String(row.updated_at),
    };
  }

  #mapMeterEvent(row: Record<string, SqlStorageValue>): BillingMeterEvent {
    return {
      meterEventId: String(row.meter_event_id),
      orgId: String(row.org_id),
      idempotencyKey: String(row.idempotency_key),
      closeMonth: String(row.close_month),
      usageJobId: String(row.usage_job_id),
      approvalId: String(row.approval_id),
      planCode: row.plan_code as BillingPlanCode,
      eventName: String(row.event_name),
      quantity: Number(row.quantity),
      unitAmountPkr: Number(row.unit_amount_pkr),
      currency: row.currency as BillingMeterEvent['currency'],
      status: row.status as BillingMeterEvent['status'],
      providerEventId: row.provider_event_id
        ? String(row.provider_event_id)
        : null,
      providerInvoiceId: row.provider_invoice_id
        ? String(row.provider_invoice_id)
        : null,
      pdfReleaseState: row.pdf_release_state as BillingMeterEvent['pdfReleaseState'],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  #mapDispute(row: Record<string, SqlStorageValue>): BillingDispute {
    return {
      disputeId: String(row.dispute_id),
      orgId: String(row.org_id),
      meterEventId: String(row.meter_event_id),
      openedByUserId: String(row.opened_by_user_id),
      reason: String(row.reason),
      status: row.status as BillingDispute['status'],
      resolutionNote: row.resolution_note ? String(row.resolution_note) : null,
      resolvedByUserId: row.resolved_by_user_id
        ? String(row.resolved_by_user_id)
        : null,
      openedAt: String(row.opened_at),
      resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
    };
  }

  #mapCredit(row: Record<string, SqlStorageValue>): BillingCredit {
    return {
      creditId: String(row.credit_id),
      orgId: String(row.org_id),
      disputeId: String(row.dispute_id),
      meterEventId: String(row.meter_event_id),
      idempotencyKey: String(row.idempotency_key),
      amountPkr: Number(row.amount_pkr),
      currency: row.currency as BillingCredit['currency'],
      providerCreditNoteId: row.provider_credit_note_id
        ? String(row.provider_credit_note_id)
        : null,
      reason: String(row.reason),
      issuedByUserId: String(row.issued_by_user_id),
      issuedAt: String(row.issued_at),
    };
  }

  getAccount(orgId: string): BillingAccountState {
    const row = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_accounts WHERE org_id = ?`,
        orgId,
      )
      .toArray()[0];
    return row ? this.#mapAccount(row) : createDefaultBillingAccountState(orgId);
  }

  async upsertAccount(
    orgId: string,
    patch: Partial<{
      planCode: BillingPlanCode;
      billingStatus: BillingStatus;
      paymentRail: PaymentRail;
      hasPaymentMethodOnFile: boolean;
      repeatNet7ReleaseEnabled: boolean;
      clearedInvoicesOnTime: number;
      openInvoiceId: string | null;
      openInvoiceIssuedAt: string | null;
      openInvoiceDueAt: string | null;
      openInvoiceAmountPkr: number;
      unpaidInteractiveCalls30d: number;
      openUnclosedMonths: number;
    }>,
  ): Promise<BillingAccountState> {
    const existing = this.getAccount(orgId);
    let stripeCustomerId = existing.stripeCustomerId ?? null;
    if (!stripeCustomerId) {
      const cust = await this.#provider.ensureCustomer({
        orgId,
        orgLabel: `Ledger Desk Org ${orgId}`,
      });
      stripeCustomerId = cust.customerId;
    }

    const planCode = patch.planCode ?? existing.planCode;
    const planSpec = BILLING_PLANS[planCode];
    const nowIso = new Date().toISOString();

    const merged: BillingAccountState = {
      ...existing,
      ...patch,
      planCode,
      stripeCustomerId,
      maxMonthlyTransactions:
        planSpec.maxMonthlyTransactions ?? existing.maxMonthlyTransactions,
      maxAccounts: planSpec.maxAccounts ?? existing.maxAccounts,
      updatedAt: nowIso,
    };

    this.#sql.exec(
      `INSERT INTO _step37_billing_accounts (
        org_id, plan_code, billing_status, payment_rail, stripe_customer_id,
        has_payment_method_on_file, repeat_net7_release_enabled, cleared_invoices_on_time,
        open_invoice_id, open_invoice_issued_at, open_invoice_due_at, open_invoice_amount_pkr,
        max_monthly_transactions, max_accounts, unpaid_interactive_calls_30d, open_unclosed_months,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (org_id) DO UPDATE SET
        plan_code = excluded.plan_code,
        billing_status = excluded.billing_status,
        payment_rail = excluded.payment_rail,
        stripe_customer_id = excluded.stripe_customer_id,
        has_payment_method_on_file = excluded.has_payment_method_on_file,
        repeat_net7_release_enabled = excluded.repeat_net7_release_enabled,
        cleared_invoices_on_time = excluded.cleared_invoices_on_time,
        open_invoice_id = excluded.open_invoice_id,
        open_invoice_issued_at = excluded.open_invoice_issued_at,
        open_invoice_due_at = excluded.open_invoice_due_at,
        open_invoice_amount_pkr = excluded.open_invoice_amount_pkr,
        max_monthly_transactions = excluded.max_monthly_transactions,
        max_accounts = excluded.max_accounts,
        unpaid_interactive_calls_30d = excluded.unpaid_interactive_calls_30d,
        open_unclosed_months = excluded.open_unclosed_months,
        updated_at = excluded.updated_at`,
      orgId,
      merged.planCode,
      merged.billingStatus,
      merged.paymentRail,
      merged.stripeCustomerId,
      merged.hasPaymentMethodOnFile ? 1 : 0,
      merged.repeatNet7ReleaseEnabled ? 1 : 0,
      merged.clearedInvoicesOnTime,
      merged.openInvoiceId,
      merged.openInvoiceIssuedAt,
      merged.openInvoiceDueAt,
      merged.openInvoiceAmountPkr,
      merged.maxMonthlyTransactions,
      merged.maxAccounts,
      merged.unpaidInteractiveCalls30d,
      merged.openUnclosedMonths,
      nowIso,
      nowIso,
    );

    return this.getAccount(orgId);
  }

  async meterCloseOutcome(
    orgId: string,
    input: {
      readonly closeMonth: string;
      readonly usageJobId: string;
      readonly approvalId: string;
      readonly outcome: 'approved' | 'rejected';
      readonly idempotencyKey?: string;
      readonly planCode?: BillingPlanCode;
    },
  ): Promise<{
    readonly charged: boolean;
    readonly deduplicated: boolean;
    readonly amountPkr: number;
    readonly meterEvent: BillingMeterEvent | null;
  }> {
    if (input.outcome === 'rejected') {
      return {
        charged: false,
        deduplicated: false,
        amountPkr: 0,
        meterEvent: null,
      };
    }

    const account = await this.upsertAccount(orgId, {});
    const effectivePlan = input.planCode ?? account.planCode;
    const unitAmountPkr =
      BILLING_PLANS[effectivePlan].pricePerAcceptedClosePkr ?? 3500;
    const idempotencyKey =
      input.idempotencyKey?.trim() ||
      `close:${orgId}:${input.closeMonth}:${input.approvalId}`;

    const existingRow = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_meter_events WHERE org_id = ? AND idempotency_key = ?`,
        orgId,
        idempotencyKey,
      )
      .toArray()[0];

    if (existingRow) {
      const ev = this.#mapMeterEvent(existingRow);
      return {
        charged: ev.unitAmountPkr > 0,
        deduplicated: true,
        amountPkr: ev.unitAmountPkr,
        meterEvent: ev,
      };
    }

    const providerRes = await this.#provider.reportAcceptedResultMeterEvent({
      customerId: account.stripeCustomerId!,
      orgId,
      eventName: ACCEPTED_CLOSE_METER_EVENT_NAME,
      idempotencyKey,
      value: 1,
      closeMonth: input.closeMonth,
      usageJobId: input.usageJobId,
      approvalId: input.approvalId,
      unitAmountPkr,
    });

    const pdfReleaseState = evaluatePdfReleaseDecision({
      paymentRail: account.paymentRail,
      hasPaymentMethodOnFile: account.hasPaymentMethodOnFile,
      repeatNet7ReleaseEnabled: account.repeatNet7ReleaseEnabled,
      clearedInvoicesOnTime: account.clearedInvoicesOnTime,
    });
    const autoCaptured =
      account.paymentRail === 'stripe_card' && account.hasPaymentMethodOnFile;

    const meterEventId = randomId('bme');
    const nowIso = new Date().toISOString();
    const dueIso = new Date(
      Date.now() + NET_GRACE_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    this.#sql.exec(
      `INSERT INTO _step37_billing_meter_events (
        meter_event_id, org_id, idempotency_key, close_month, usage_job_id,
        approval_id, plan_code, event_name, quantity, unit_amount_pkr, currency,
        status, provider_event_id, provider_invoice_id, pdf_release_state,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'PKR', ?, ?, ?, ?, ?, ?)`,
      meterEventId,
      orgId,
      idempotencyKey,
      input.closeMonth,
      input.usageJobId,
      input.approvalId,
      effectivePlan,
      ACCEPTED_CLOSE_METER_EVENT_NAME,
      unitAmountPkr,
      autoCaptured ? 'paid' : 'invoiced',
      providerRes.providerEventId,
      providerRes.providerInvoiceId,
      pdfReleaseState,
      nowIso,
      nowIso,
    );

    if (!autoCaptured && unitAmountPkr > 0) {
      await this.upsertAccount(orgId, {
        openInvoiceId: providerRes.providerInvoiceId,
        openInvoiceIssuedAt: nowIso,
        openInvoiceDueAt: dueIso,
        openInvoiceAmountPkr: unitAmountPkr,
      });
    } else if (autoCaptured) {
      await this.upsertAccount(orgId, {
        clearedInvoicesOnTime: account.clearedInvoicesOnTime + 1,
        openInvoiceId: null,
        openInvoiceIssuedAt: null,
        openInvoiceDueAt: null,
        openInvoiceAmountPkr: 0,
        billingStatus: 'active',
      });
    }

    const row = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_meter_events WHERE meter_event_id = ?`,
        meterEventId,
      )
      .toArray()[0]!;

    return {
      charged: unitAmountPkr > 0,
      deduplicated: providerRes.deduplicated,
      amountPkr: unitAmountPkr,
      meterEvent: this.#mapMeterEvent(row),
    };
  }

  async completePayment(
    orgId: string,
    input: {
      readonly invoiceId: string;
      readonly paymentRail?: PaymentRail;
      readonly markOnTime?: boolean;
    },
  ): Promise<{
    readonly account: BillingAccountState;
    readonly pdfReleaseState: 'released';
    readonly updatedEventCount: number;
  }> {
    const account = await this.upsertAccount(orgId, {});
    const nowIso = new Date().toISOString();

    const matching = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT meter_event_id FROM _step37_billing_meter_events WHERE org_id = ? AND provider_invoice_id = ?`,
        orgId,
        input.invoiceId,
      )
      .toArray();

    for (const row of matching) {
      this.#sql.exec(
        `UPDATE _step37_billing_meter_events
         SET status = 'paid', pdf_release_state = 'released', updated_at = ?
         WHERE org_id = ? AND meter_event_id = ?`,
        nowIso,
        orgId,
        String(row.meter_event_id),
      );
    }

    const updatedAccount = await this.upsertAccount(orgId, {
      billingStatus: 'active',
      ...(input.paymentRail ? { paymentRail: input.paymentRail } : {}),
      clearedInvoicesOnTime:
        account.clearedInvoicesOnTime + (input.markOnTime === false ? 0 : 1),
      openInvoiceId:
        account.openInvoiceId === input.invoiceId ? null : account.openInvoiceId,
      openInvoiceIssuedAt:
        account.openInvoiceId === input.invoiceId
          ? null
          : account.openInvoiceIssuedAt,
      openInvoiceDueAt:
        account.openInvoiceId === input.invoiceId
          ? null
          : account.openInvoiceDueAt,
      openInvoiceAmountPkr:
        account.openInvoiceId === input.invoiceId
          ? 0
          : account.openInvoiceAmountPkr,
      unpaidInteractiveCalls30d: 0,
      openUnclosedMonths: 0,
    });

    return {
      account: updatedAccount,
      pdfReleaseState: 'released',
      updatedEventCount: matching.length,
    };
  }

  listInvoicesAndEvents(orgId: string): {
    readonly orgId: string;
    readonly account: BillingAccountState;
    readonly events: readonly BillingMeterEvent[];
    readonly disputes: readonly BillingDispute[];
    readonly credits: readonly BillingCredit[];
  } {
    const account = this.getAccount(orgId);
    const events = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_meter_events WHERE org_id = ? ORDER BY created_at DESC`,
        orgId,
      )
      .toArray()
      .map((r) => this.#mapMeterEvent(r));
    const disputes = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_disputes WHERE org_id = ? ORDER BY opened_at DESC`,
        orgId,
      )
      .toArray()
      .map((r) => this.#mapDispute(r));
    const credits = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_credits WHERE org_id = ? ORDER BY issued_at DESC`,
        orgId,
      )
      .toArray()
      .map((r) => this.#mapCredit(r));
    return { orgId, account, events, disputes, credits };
  }

  openDispute(
    orgId: string,
    input: {
      readonly meterEventId: string;
      readonly openedByUserId: string;
      readonly reason: string;
    },
  ): { readonly ok: true; readonly dispute: BillingDispute } | { readonly ok: false; readonly status: 404 | 409; readonly error: string } {
    const found = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT meter_event_id, provider_invoice_id FROM _step37_billing_meter_events WHERE org_id = ? AND meter_event_id = ?`,
        orgId,
        input.meterEventId,
      )
      .toArray()[0];
    if (!found) {
      return {
        ok: false,
        status: 404,
        error: 'Meter event not found for this organization.',
      };
    }

    const existing = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT dispute_id FROM _step37_billing_disputes WHERE org_id = ? AND meter_event_id = ?`,
        orgId,
        input.meterEventId,
      )
      .toArray()[0];
    if (existing) {
      return {
        ok: false,
        status: 409,
        error:
          'Duplicate dispute rejected: at most 1 dispute is allowed per metered close event.',
      };
    }

    const disputeId = randomId('bdisp');
    const nowIso = new Date().toISOString();
    this.#sql.exec(
      `INSERT INTO _step37_billing_disputes (
        dispute_id, org_id, meter_event_id, opened_by_user_id, reason, status, opened_at
      ) VALUES (?, ?, ?, ?, ?, 'open', ?)`,
      disputeId,
      orgId,
      input.meterEventId,
      input.openedByUserId,
      input.reason,
      nowIso,
    );
    this.#sql.exec(
      `UPDATE _step37_billing_meter_events SET status = 'disputed', updated_at = ?
       WHERE org_id = ? AND meter_event_id = ?`,
      nowIso,
      orgId,
      input.meterEventId,
    );

    const invoiceId = found.provider_invoice_id
      ? String(found.provider_invoice_id)
      : null;
    if (invoiceId) {
      const acct = this.getAccount(orgId);
      if (
        acct.openInvoiceId === invoiceId &&
        acct.disputePauseUsedInvoiceId !== invoiceId
      ) {
        this.#sql.exec(
          `UPDATE _step37_billing_accounts
           SET open_dispute_opened_at = ?, dispute_pause_used_invoice_id = ?, updated_at = ?
           WHERE org_id = ?`,
          nowIso,
          invoiceId,
          nowIso,
          orgId,
        );
      }
    }

    const row = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_disputes WHERE dispute_id = ?`,
        disputeId,
      )
      .toArray()[0]!;
    return { ok: true, dispute: this.#mapDispute(row) };
  }

  async resolveDispute(
    orgId: string,
    input: {
      readonly disputeId: string;
      readonly decision: 'upheld' | 'denied';
      readonly resolvedByUserId: string;
      readonly resolutionNote: string;
    },
  ): Promise<{
    readonly dispute: BillingDispute;
    readonly meterEvent: BillingMeterEvent;
    readonly credit: BillingCredit | null;
  } | null> {
    const dRow = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_disputes WHERE org_id = ? AND dispute_id = ?`,
        orgId,
        input.disputeId,
      )
      .toArray()[0];
    if (!dRow) return null;
    const existingDispute = this.#mapDispute(dRow);

    const mRow = this.#sql
      .exec<Record<string, SqlStorageValue>>(
        `SELECT * FROM _step37_billing_meter_events WHERE org_id = ? AND meter_event_id = ?`,
        orgId,
        existingDispute.meterEventId,
      )
      .toArray()[0];
    if (!mRow) return null;
    const existingMeter = this.#mapMeterEvent(mRow);

    const account = await this.upsertAccount(orgId, {});
    const creditIdemKey = `credit:${orgId}:${input.disputeId}`;
    let providerCreditNoteId: string | null = null;
    if (input.decision === 'upheld' && existingMeter.unitAmountPkr > 0) {
      const cn = await this.#provider.createCreditNote({
        customerId: account.stripeCustomerId!,
        orgId,
        invoiceId: existingMeter.providerInvoiceId ?? existingMeter.meterEventId,
        meterEventId: existingMeter.meterEventId,
        idempotencyKey: creditIdemKey,
        amountPkr: existingMeter.unitAmountPkr,
        reason: input.resolutionNote,
      });
      providerCreditNoteId = cn.providerCreditNoteId;
    }

    const nowIso = new Date().toISOString();
    this.#sql.exec(
      `UPDATE _step37_billing_disputes
       SET status = ?, resolution_note = ?, resolved_by_user_id = ?, resolved_at = ?
       WHERE org_id = ? AND dispute_id = ?`,
      input.decision,
      input.resolutionNote,
      input.resolvedByUserId,
      nowIso,
      orgId,
      input.disputeId,
    );

    const nextStatus = input.decision === 'upheld' ? 'credited' : 'invoiced';
    this.#sql.exec(
      `UPDATE _step37_billing_meter_events SET status = ?, updated_at = ?
       WHERE org_id = ? AND meter_event_id = ?`,
      nextStatus,
      nowIso,
      orgId,
      existingMeter.meterEventId,
    );

    let credit: BillingCredit | null = null;
    if (input.decision === 'upheld' && existingMeter.unitAmountPkr > 0) {
      const existingCredit = this.#sql
        .exec<Record<string, SqlStorageValue>>(
          `SELECT * FROM _step37_billing_credits WHERE org_id = ? AND idempotency_key = ?`,
          orgId,
          creditIdemKey,
        )
        .toArray()[0];
      if (existingCredit) {
        credit = this.#mapCredit(existingCredit);
      } else {
        const creditId = randomId('bcred');
        this.#sql.exec(
          `INSERT INTO _step37_billing_credits (
            credit_id, org_id, dispute_id, meter_event_id, idempotency_key,
            amount_pkr, currency, provider_credit_note_id, reason, issued_by_user_id, issued_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          creditId,
          orgId,
          input.disputeId,
          existingMeter.meterEventId,
          creditIdemKey,
          existingMeter.unitAmountPkr,
          existingMeter.currency,
          providerCreditNoteId,
          input.resolutionNote,
          input.resolvedByUserId,
          nowIso,
        );
        const cRow = this.#sql
          .exec<Record<string, SqlStorageValue>>(
            `SELECT * FROM _step37_billing_credits WHERE credit_id = ?`,
            creditId,
          )
          .toArray()[0]!;
        credit = this.#mapCredit(cRow);
      }

      if (
        account.openInvoiceId &&
        account.openInvoiceId === existingMeter.providerInvoiceId
      ) {
        await this.upsertAccount(orgId, {
          openInvoiceId: null,
          openInvoiceIssuedAt: null,
          openInvoiceDueAt: null,
          openInvoiceAmountPkr: 0,
          billingStatus: 'active',
        });
      }
    }

    const updatedDispute = this.#mapDispute(
      this.#sql
        .exec<Record<string, SqlStorageValue>>(
          `SELECT * FROM _step37_billing_disputes WHERE dispute_id = ?`,
          input.disputeId,
        )
        .toArray()[0]!,
    );
    const updatedMeter = this.#mapMeterEvent(
      this.#sql
        .exec<Record<string, SqlStorageValue>>(
          `SELECT * FROM _step37_billing_meter_events WHERE meter_event_id = ?`,
          existingMeter.meterEventId,
        )
        .toArray()[0]!,
    );

    this.#sql.exec(
      `UPDATE _step37_billing_accounts SET open_dispute_opened_at = NULL, updated_at = ? WHERE org_id = ?`,
      nowIso,
      orgId,
    );

    return { dispute: updatedDispute, meterEvent: updatedMeter, credit };
  }
}
