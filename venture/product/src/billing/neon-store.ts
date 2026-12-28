/**
 * Step 37: Neon Postgres Forced-RLS Billing Store (`013_step37_billing.sql`).
 *
 * Every query executes strictly inside `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`)
 * + `set_config('app.current_org_id', orgId, true)` so Postgres enforces tenant walls on
 * `billing_accounts`, `billing_meter_events`, `billing_disputes`, and append-only
 * `billing_credits` at the database engine layer.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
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

async function withBillingTenantTx<T>(
  pool: PgPool,
  orgId: string,
  fn: (client: PgPoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);
    const res = await fn(client);
    await client.query('COMMIT');
    return res;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {
      // Ignore rollback error on broken connection
    });
    throw err;
  } finally {
    client.release();
  }
}

function mapAccountRow(row: Record<string, unknown>): BillingAccountState {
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
    hasPaymentMethodOnFile: Boolean(row.has_payment_method_on_file),
    repeatNet7ReleaseEnabled: Boolean(row.repeat_net7_release_enabled),
    clearedInvoicesOnTime: Number(row.cleared_invoices_on_time ?? 0),
    openInvoiceId: row.open_invoice_id ? String(row.open_invoice_id) : null,
    openInvoiceIssuedAt: row.open_invoice_issued_at
      ? new Date(String(row.open_invoice_issued_at)).toISOString()
      : null,
    openInvoiceDueAt: row.open_invoice_due_at
      ? new Date(String(row.open_invoice_due_at)).toISOString()
      : null,
    openInvoiceAmountPkr: Number(row.open_invoice_amount_pkr ?? 0),
    maxMonthlyTransactions: Number(row.max_monthly_transactions ?? 150),
    maxAccounts: Number(row.max_accounts ?? 1),
    unpaidInteractiveCalls30d: Number(row.unpaid_interactive_calls_30d ?? 0),
    openUnclosedMonths: Number(row.open_unclosed_months ?? 0),
    openDisputeOpenedAt: row.open_dispute_opened_at
      ? new Date(String(row.open_dispute_opened_at)).toISOString()
      : null,
    disputePauseUsedInvoiceId: row.dispute_pause_used_invoice_id
      ? String(row.dispute_pause_used_invoice_id)
      : null,
    updatedAt: row.updated_at
      ? new Date(String(row.updated_at)).toISOString()
      : new Date().toISOString(),
  };
}

function mapMeterEventRow(row: Record<string, unknown>): BillingMeterEvent {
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
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

function mapDisputeRow(row: Record<string, unknown>): BillingDispute {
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
    openedAt: new Date(String(row.opened_at)).toISOString(),
    resolvedAt: row.resolved_at
      ? new Date(String(row.resolved_at)).toISOString()
      : null,
  };
}

function mapCreditRow(row: Record<string, unknown>): BillingCredit {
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
    issuedAt: new Date(String(row.issued_at)).toISOString(),
  };
}

export class NeonBillingStore {
  readonly #pool: PgPool;
  readonly #provider: BillingProvider;

  constructor(pool: PgPool, provider: BillingProvider) {
    this.#pool = pool;
    this.#provider = provider;
  }

  async getBillingAccount(orgId: string): Promise<BillingAccountState> {
    return withBillingTenantTx(this.#pool, orgId, async (client) => {
      const res = await client.query(
        `SELECT * FROM billing_accounts WHERE org_id = $1`,
        [orgId],
      );
      if (res.rows[0]) {
        return mapAccountRow(res.rows[0] as Record<string, unknown>);
      }
      return createDefaultBillingAccountState(orgId);
    });
  }

  async upsertBillingAccount(
    orgId: string,
    patch: Partial<{
      readonly planCode: BillingPlanCode;
      readonly billingStatus: BillingStatus;
      readonly paymentRail: PaymentRail;
      readonly hasPaymentMethodOnFile: boolean;
      readonly repeatNet7ReleaseEnabled: boolean;
      readonly clearedInvoicesOnTime: number;
      readonly openInvoiceId: string | null;
      readonly openInvoiceIssuedAt: string | null;
      readonly openInvoiceDueAt: string | null;
      readonly openInvoiceAmountPkr: number;
      readonly unpaidInteractiveCalls30d: number;
      readonly openUnclosedMonths: number;
    }>,
  ): Promise<BillingAccountState> {
    const existing = await this.getBillingAccount(orgId);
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
    const maxTxns = planSpec.maxMonthlyTransactions ?? existing.maxMonthlyTransactions;
    const maxAccts = planSpec.maxAccounts ?? existing.maxAccounts;

    const merged: BillingAccountState = {
      ...existing,
      ...patch,
      planCode,
      stripeCustomerId,
      maxMonthlyTransactions: maxTxns,
      maxAccounts: maxAccts,
    };

    return withBillingTenantTx(this.#pool, orgId, async (client) => {
      const res = await client.query(
        `INSERT INTO billing_accounts (
          org_id, plan_code, billing_status, payment_rail, stripe_customer_id,
          has_payment_method_on_file, repeat_net7_release_enabled, cleared_invoices_on_time,
          open_invoice_id, open_invoice_issued_at, open_invoice_due_at, open_invoice_amount_pkr,
          max_monthly_transactions, max_accounts, unpaid_interactive_calls_30d, open_unclosed_months,
          updated_at
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8,
          $9, $10, $11, $12,
          $13, $14, $15, $16,
          now()
        )
        ON CONFLICT (org_id) DO UPDATE SET
          plan_code = EXCLUDED.plan_code,
          billing_status = EXCLUDED.billing_status,
          payment_rail = EXCLUDED.payment_rail,
          stripe_customer_id = EXCLUDED.stripe_customer_id,
          has_payment_method_on_file = EXCLUDED.has_payment_method_on_file,
          repeat_net7_release_enabled = EXCLUDED.repeat_net7_release_enabled,
          cleared_invoices_on_time = EXCLUDED.cleared_invoices_on_time,
          open_invoice_id = EXCLUDED.open_invoice_id,
          open_invoice_issued_at = EXCLUDED.open_invoice_issued_at,
          open_invoice_due_at = EXCLUDED.open_invoice_due_at,
          open_invoice_amount_pkr = EXCLUDED.open_invoice_amount_pkr,
          max_monthly_transactions = EXCLUDED.max_monthly_transactions,
          max_accounts = EXCLUDED.max_accounts,
          unpaid_interactive_calls_30d = EXCLUDED.unpaid_interactive_calls_30d,
          open_unclosed_months = EXCLUDED.open_unclosed_months,
          updated_at = now()
        RETURNING *`,
        [
          orgId,
          merged.planCode,
          merged.billingStatus,
          merged.paymentRail,
          merged.stripeCustomerId,
          merged.hasPaymentMethodOnFile,
          merged.repeatNet7ReleaseEnabled,
          merged.clearedInvoicesOnTime,
          merged.openInvoiceId,
          merged.openInvoiceIssuedAt,
          merged.openInvoiceDueAt,
          merged.openInvoiceAmountPkr,
          merged.maxMonthlyTransactions,
          merged.maxAccounts,
          merged.unpaidInteractiveCalls30d,
          merged.openUnclosedMonths,
        ],
      );
      return mapAccountRow(res.rows[0] as Record<string, unknown>);
    });
  }

  /**
   * Meters a close outcome:
   * - `outcome === 'rejected'`: NEVER fires a meter event; returns `charged: false, amountPkr: 0`.
   * - `outcome === 'approved'`: idempotency-keyed per `(org_id, idempotency_key)`.
   *   Replaying the exact same report charges ONCE.
   */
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

    const account = await this.upsertBillingAccount(orgId, {});
    const effectivePlan = input.planCode ?? account.planCode;
    const unitAmountPkr =
      BILLING_PLANS[effectivePlan].pricePerAcceptedClosePkr ?? 3500;
    const idempotencyKey =
      input.idempotencyKey?.trim() ||
      `close:${orgId}:${input.closeMonth}:${input.approvalId}`;

    // Check DB idempotency first inside Forced-RLS transaction
    const existing = await withBillingTenantTx(this.#pool, orgId, async (client) => {
      const found = await client.query(
        `SELECT * FROM billing_meter_events WHERE org_id = $1 AND idempotency_key = $2`,
        [orgId, idempotencyKey],
      );
      return found.rows[0]
        ? mapMeterEventRow(found.rows[0] as Record<string, unknown>)
        : null;
    });
    if (existing) {
      return {
        charged: existing.unitAmountPkr > 0,
        deduplicated: true,
        amountPkr: existing.unitAmountPkr,
        meterEvent: existing,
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

    const meterEventId = randomId('bme');
    const nowIso = new Date().toISOString();
    const dueIso = new Date(
      Date.now() + NET_GRACE_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    const autoCaptured =
      account.paymentRail === 'stripe_card' && account.hasPaymentMethodOnFile;

    const inserted = await withBillingTenantTx(this.#pool, orgId, async (client) => {
      const ins = await client.query(
        `INSERT INTO billing_meter_events (
          meter_event_id, org_id, idempotency_key, close_month, usage_job_id,
          approval_id, plan_code, event_name, quantity, unit_amount_pkr, currency,
          status, provider_event_id, provider_invoice_id, pdf_release_state
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, 1, $9, 'PKR',
          $10, $11, $12, $13
        )
        ON CONFLICT (org_id, idempotency_key) DO NOTHING
        RETURNING *`,
        [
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
        ],
      );

      if (!ins.rows[0]) {
        const refetch = await client.query(
          `SELECT * FROM billing_meter_events WHERE org_id = $1 AND idempotency_key = $2`,
          [orgId, idempotencyKey],
        );
        return {
          deduplicated: true,
          event: mapMeterEventRow(refetch.rows[0] as Record<string, unknown>),
        };
      }

      if (!autoCaptured && unitAmountPkr > 0) {
        await client.query(
          `UPDATE billing_accounts
           SET open_invoice_id = $2,
               open_invoice_issued_at = $3,
               open_invoice_due_at = $4,
               open_invoice_amount_pkr = $5,
               updated_at = now()
           WHERE org_id = $1`,
          [orgId, providerRes.providerInvoiceId, nowIso, dueIso, unitAmountPkr],
        );
      } else if (autoCaptured) {
        await client.query(
          `UPDATE billing_accounts
           SET cleared_invoices_on_time = cleared_invoices_on_time + 1,
               open_invoice_id = NULL,
               open_invoice_issued_at = NULL,
               open_invoice_due_at = NULL,
               open_invoice_amount_pkr = 0,
               updated_at = now()
           WHERE org_id = $1`,
          [orgId],
        );
      }

      return {
        deduplicated: providerRes.deduplicated,
        event: mapMeterEventRow(ins.rows[0] as Record<string, unknown>),
      };
    });

    return {
      charged: unitAmountPkr > 0,
      deduplicated: inserted.deduplicated,
      amountPkr: inserted.event.unitAmountPkr,
      meterEvent: inserted.event,
    };
  }

  async listMeterEvents(orgId: string): Promise<readonly BillingMeterEvent[]> {
    return withBillingTenantTx(this.#pool, orgId, async (client) => {
      const res = await client.query(
        `SELECT * FROM billing_meter_events WHERE org_id = $1 ORDER BY created_at DESC`,
        [orgId],
      );
      return res.rows.map((r) => mapMeterEventRow(r as Record<string, unknown>));
    });
  }

  async openDispute(
    orgId: string,
    input: {
      readonly meterEventId: string;
      readonly openedByUserId: string;
      readonly reason: string;
    },
  ): Promise<BillingDispute> {
    return withBillingTenantTx(this.#pool, orgId, async (client) => {
      const found = await client.query(
        `SELECT meter_event_id, provider_invoice_id FROM billing_meter_events WHERE org_id = $1 AND meter_event_id = $2`,
        [orgId, input.meterEventId],
      );
      if (!found.rows[0]) {
        throw new Error(
          `Meter event "${input.meterEventId}" not found for organization "${orgId}".`,
        );
      }
      const existingDisp = await client.query(
        `SELECT dispute_id FROM billing_disputes WHERE org_id = $1 AND meter_event_id = $2`,
        [orgId, input.meterEventId],
      );
      if (existingDisp.rows[0]) {
        throw new Error(
          `Duplicate dispute rejected: at most 1 dispute is allowed per meter event "${input.meterEventId}".`,
        );
      }
      const disputeId = randomId('bdisp');
      const ins = await client.query(
        `INSERT INTO billing_disputes (
          dispute_id, org_id, meter_event_id, opened_by_user_id, reason, status
        ) VALUES ($1, $2, $3, $4, $5, 'open')
        RETURNING *`,
        [disputeId, orgId, input.meterEventId, input.openedByUserId, input.reason],
      );
      await client.query(
        `UPDATE billing_meter_events SET status = 'disputed', updated_at = now()
         WHERE org_id = $1 AND meter_event_id = $2`,
        [orgId, input.meterEventId],
      );
      const invoiceId = (found.rows[0] as { provider_invoice_id?: string | null })
        .provider_invoice_id;
      if (invoiceId) {
        // Apply 5-business-day Net-7 dispute clock pause ONCE per invoice only
        await client.query(
          `UPDATE billing_accounts
           SET open_dispute_opened_at = CASE
                 WHEN dispute_pause_used_invoice_id IS DISTINCT FROM $2 THEN now()
                 ELSE open_dispute_opened_at
               END,
               dispute_pause_used_invoice_id = COALESCE(dispute_pause_used_invoice_id, $2),
               updated_at = now()
           WHERE org_id = $1 AND open_invoice_id = $2`,
          [orgId, invoiceId],
        );
      }
      return mapDisputeRow(ins.rows[0] as Record<string, unknown>);
    });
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
  }> {
    const account = await this.getBillingAccount(orgId);
    const context = await withBillingTenantTx(this.#pool, orgId, async (client) => {
      const dRes = await client.query(
        `SELECT * FROM billing_disputes WHERE org_id = $1 AND dispute_id = $2`,
        [orgId, input.disputeId],
      );
      if (!dRes.rows[0]) {
        throw new Error(
          `Dispute "${input.disputeId}" not found for organization "${orgId}".`,
        );
      }
      const dispute = mapDisputeRow(dRes.rows[0] as Record<string, unknown>);
      const mRes = await client.query(
        `SELECT * FROM billing_meter_events WHERE org_id = $1 AND meter_event_id = $2`,
        [orgId, dispute.meterEventId],
      );
      const meterEvent = mapMeterEventRow(mRes.rows[0] as Record<string, unknown>);
      return { dispute, meterEvent };
    });

    let providerCreditNoteId: string | null = null;
    const creditIdemKey = `credit:${orgId}:${input.disputeId}`;
    if (input.decision === 'upheld' && context.meterEvent.unitAmountPkr > 0) {
      const cn = await this.#provider.createCreditNote({
        customerId: account.stripeCustomerId ?? `cus_sandbox_${orgId}`,
        orgId,
        invoiceId: context.meterEvent.providerInvoiceId ?? context.meterEvent.meterEventId,
        meterEventId: context.meterEvent.meterEventId,
        idempotencyKey: creditIdemKey,
        amountPkr: context.meterEvent.unitAmountPkr,
        reason: input.resolutionNote,
      });
      providerCreditNoteId = cn.providerCreditNoteId;
    }

    return withBillingTenantTx(this.#pool, orgId, async (client) => {
      const updDisp = await client.query(
        `UPDATE billing_disputes
         SET status = $3,
             resolution_note = $4,
             resolved_by_user_id = $5,
             resolved_at = now()
         WHERE org_id = $1 AND dispute_id = $2
         RETURNING *`,
        [
          orgId,
          input.disputeId,
          input.decision,
          input.resolutionNote,
          input.resolvedByUserId,
        ],
      );
      const dispute = mapDisputeRow(updDisp.rows[0] as Record<string, unknown>);

      let credit: BillingCredit | null = null;
      const nextMeterStatus =
        input.decision === 'upheld' ? 'credited' : 'invoiced';

      const updMeter = await client.query(
        `UPDATE billing_meter_events
         SET status = $3, updated_at = now()
         WHERE org_id = $1 AND meter_event_id = $2
         RETURNING *`,
        [orgId, dispute.meterEventId, nextMeterStatus],
      );
      const meterEvent = mapMeterEventRow(updMeter.rows[0] as Record<string, unknown>);

      if (input.decision === 'upheld' && meterEvent.unitAmountPkr > 0) {
        const insCredit = await client.query(
          `INSERT INTO billing_credits (
            credit_id, org_id, dispute_id, meter_event_id, idempotency_key,
            amount_pkr, currency, provider_credit_note_id, reason, issued_by_user_id
          ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10
          )
          ON CONFLICT (org_id, idempotency_key) DO NOTHING
          RETURNING *`,
          [
            randomId('bcred'),
            orgId,
            dispute.disputeId,
            meterEvent.meterEventId,
            creditIdemKey,
            meterEvent.unitAmountPkr,
            meterEvent.currency,
            providerCreditNoteId,
            input.resolutionNote,
            input.resolvedByUserId,
          ],
        );
        if (insCredit.rows[0]) {
          credit = mapCreditRow(insCredit.rows[0] as Record<string, unknown>);
        } else {
          const existingCredit = await client.query(
            `SELECT * FROM billing_credits WHERE org_id = $1 AND idempotency_key = $2`,
            [orgId, creditIdemKey],
          );
          credit = existingCredit.rows[0]
            ? mapCreditRow(existingCredit.rows[0] as Record<string, unknown>)
            : null;
        }

        // Clear matching open invoice if it was the credited invoice
        if (
          account.openInvoiceId &&
          account.openInvoiceId === meterEvent.providerInvoiceId
        ) {
          await client.query(
            `UPDATE billing_accounts
             SET open_invoice_id = NULL,
                 open_invoice_issued_at = NULL,
                 open_invoice_due_at = NULL,
                 open_invoice_amount_pkr = 0,
                 billing_status = 'active',
                 updated_at = now()
             WHERE org_id = $1`,
            [orgId],
          );
        }
      }

      await client.query(
        `UPDATE billing_accounts
         SET open_dispute_opened_at = NULL, updated_at = now()
         WHERE org_id = $1`,
        [orgId],
      );

      return { dispute, meterEvent, credit };
    });
  }
}
