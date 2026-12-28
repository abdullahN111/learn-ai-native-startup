/**
 * Step 37: Real Cloudflare-Workers-Native Stripe Test Mode HTTP Client (`fetch` + Web Crypto).
 *
 * - Zero Node-only SDK bloat: uses standard `fetch` and `URLSearchParams` form encoding
 *   compatible with Cloudflare Workers and Node 24.
 * - Enforces Test Mode rail: refuses `sk_live_` keys unless `allowLiveMode` is explicitly
 *   enabled after legal/production sign-off.
 * - Uses Stripe Billing Meters (`POST /v1/billing/meter_events`) with BOTH `Idempotency-Key`
 *   HTTP header and `identifier` body field; treats Stripe's `400 duplicate_meter_event`
 *   gracefully as idempotent deduplication (`deduplicated: true`).
 * - Issues Credit Notes via `POST /v1/credit_notes` (never mutates/deletes meter or usage rows).
 */

import { BILLING_PLANS } from './plans.js';
import type {
  BillingProvider,
  ProviderCheckoutSessionInput,
  ProviderCheckoutSessionResult,
  ProviderCreditNoteInput,
  ProviderCreditNoteResult,
  ProviderCustomerResult,
  ProviderInvoiceLine,
  ProviderMeterEventInput,
  ProviderMeterEventResult,
  ProviderPlanCatalogItem,
} from './provider.js';

export interface StripeHttpProviderOptions {
  readonly secretKey: string;
  readonly apiBaseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly allowLiveMode?: boolean;
}

export class StripeTestModeHttpBillingProvider implements BillingProvider {
  readonly providerName = 'stripe-test-http' as const;
  readonly #secretKey: string;
  readonly #apiBaseUrl: string;
  readonly #fetch: typeof fetch;

  constructor(options: StripeHttpProviderOptions) {
    const key = options.secretKey.trim();
    if (!key) {
      throw new Error('StripeTestModeHttpBillingProvider requires a non-empty secret key.');
    }
    if (!options.allowLiveMode && !key.startsWith('sk_test_')) {
      throw new Error(
        'StripeTestModeHttpBillingProvider runs strictly in test mode and requires a sk_test_... key (live keys are rejected fail-closed).',
      );
    }
    this.#secretKey = key;
    this.#apiBaseUrl = (options.apiBaseUrl ?? 'https://api.stripe.com').replace(
      /\/+$/,
      '',
    );
    this.#fetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  async #postForm(
    path: string,
    params: Record<string, string>,
    idempotencyKey?: string,
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.#secretKey}`,
      'content-type': 'application/x-www-form-urlencoded',
    };
    if (idempotencyKey) {
      headers['idempotency-key'] = idempotencyKey;
    }

    const res = await this.#fetch(`${this.#apiBaseUrl}${path}`, {
      method: 'POST',
      headers,
      body: new URLSearchParams(params).toString(),
    });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  async #getJson(
    path: string,
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const res = await this.#fetch(`${this.#apiBaseUrl}${path}`, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${this.#secretKey}`,
      },
    });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  async ensureCustomer(params: {
    readonly orgId: string;
    readonly orgLabel: string;
  }): Promise<ProviderCustomerResult> {
    const { status, body } = await this.#postForm(
      '/v1/customers',
      {
        name: params.orgLabel,
        'metadata[org_id]': params.orgId,
      },
      `cust_org_${params.orgId}`,
    );
    if (status < 200 || status >= 300 || typeof body.id !== 'string') {
      throw new Error(
        `Stripe customer creation failed (HTTP ${status}): ${JSON.stringify(body.error ?? body)}`,
      );
    }
    return {
      customerId: body.id,
      provider: this.providerName,
    };
  }

  async ensurePlanPrices(): Promise<readonly ProviderPlanCatalogItem[]> {
    const plans: Array<'starter_clean_close' | 'growth_multi_account'> = [
      'starter_clean_close',
      'growth_multi_account',
    ];
    const items: ProviderPlanCatalogItem[] = [];
    for (const code of plans) {
      const spec = BILLING_PLANS[code];
      const unitPkr = spec.pricePerAcceptedClosePkr ?? 0;
      const prod = await this.#postForm(
        '/v1/products',
        {
          name: spec.displayName,
          'metadata[plan_code]': code,
        },
        `prod_${code}`,
      );
      if (prod.status < 200 || prod.status >= 300 || typeof prod.body.id !== 'string') {
        throw new Error(`Stripe product sync failed for ${code} (HTTP ${prod.status}).`);
      }
      const price = await this.#postForm(
        '/v1/prices',
        {
          product: prod.body.id,
          currency: 'pkr',
          unit_amount: String(unitPkr * 100), // Stripe minor units (paisa)
          'recurring[interval]': 'month',
          'recurring[usage_type]': 'metered',
          'metadata[plan_code]': code,
        },
        `price_${code}_${unitPkr}`,
      );
      if (price.status < 200 || price.status >= 300 || typeof price.body.id !== 'string') {
        throw new Error(`Stripe price sync failed for ${code} (HTTP ${price.status}).`);
      }
      items.push({
        planCode: code,
        productId: prod.body.id,
        priceId: price.body.id,
        unitAmountPkr: unitPkr,
      });
    }
    return items;
  }

  async reportAcceptedResultMeterEvent(
    input: ProviderMeterEventInput,
  ): Promise<ProviderMeterEventResult> {
    const { status, body } = await this.#postForm(
      '/v1/billing/meter_events',
      {
        event_name: input.eventName,
        identifier: input.idempotencyKey,
        'payload[stripe_customer_id]': input.customerId,
        'payload[value]': String(input.value),
        'payload[close_month]': input.closeMonth,
        'payload[org_id]': input.orgId,
        'payload[usage_job_id]': input.usageJobId,
        'payload[approval_id]': input.approvalId,
      },
      input.idempotencyKey,
    );

    const errObj = body.error as { code?: string; message?: string } | undefined;
    if (status === 400 && errObj?.code === 'duplicate_meter_event') {
      return {
        providerEventId: input.idempotencyKey,
        providerInvoiceId: `in_meter_${input.orgId}_${input.closeMonth}`,
        deduplicated: true,
        amountPkr: input.unitAmountPkr,
      };
    }

    if (status < 200 || status >= 300) {
      throw new Error(
        `Stripe meter_events request failed (HTTP ${status}): ${errObj?.message ?? JSON.stringify(body)}`,
      );
    }

    const identifier =
      typeof body.identifier === 'string' ? body.identifier : input.idempotencyKey;
    return {
      providerEventId: identifier,
      providerInvoiceId: `in_meter_${input.orgId}_${input.closeMonth}`,
      deduplicated: false,
      amountPkr: input.unitAmountPkr,
    };
  }

  async createCreditNote(
    input: ProviderCreditNoteInput,
  ): Promise<ProviderCreditNoteResult> {
    const { status, body } = await this.#postForm(
      '/v1/credit_notes',
      {
        invoice: input.invoiceId,
        amount: String(input.amountPkr * 100), // Stripe minor units
        reason: 'order_change',
        memo: input.reason,
        'metadata[org_id]': input.orgId,
        'metadata[meter_event_id]': input.meterEventId,
      },
      input.idempotencyKey,
    );
    if (status < 200 || status >= 300 || typeof body.id !== 'string') {
      throw new Error(
        `Stripe credit note creation failed (HTTP ${status}): ${JSON.stringify(body.error ?? body)}`,
      );
    }
    return {
      providerCreditNoteId: body.id,
      deduplicated: false,
      amountPkr: input.amountPkr,
    };
  }

  async createHostedCheckoutSession(
    input: ProviderCheckoutSessionInput,
  ): Promise<ProviderCheckoutSessionResult> {
    const { status, body } = await this.#postForm(
      '/v1/checkout/sessions',
      {
        mode: 'payment',
        customer: input.customerId,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        'line_items[0][price_data][currency]': 'pkr',
        'line_items[0][price_data][unit_amount]': String(input.amountPkr * 100),
        'line_items[0][price_data][product_data][name]': `Ledger Desk Accepted Monthly Close (${input.invoiceId})`,
        'line_items[0][quantity]': '1',
        'metadata[org_id]': input.orgId,
        'metadata[invoice_id]': input.invoiceId,
      },
      `checkout_${input.orgId}_${input.invoiceId}`,
    );
    if (
      status < 200 ||
      status >= 300 ||
      typeof body.id !== 'string' ||
      typeof body.url !== 'string'
    ) {
      throw new Error(
        `Stripe checkout session creation failed (HTTP ${status}): ${JSON.stringify(body.error ?? body)}`,
      );
    }
    return {
      sessionId: body.id,
      checkoutUrl: body.url,
    };
  }

  async listCustomerInvoiceLines(params: {
    readonly customerId: string;
  }): Promise<readonly ProviderInvoiceLine[]> {
    const { status, body } = await this.#getJson(
      `/v1/invoices?customer=${encodeURIComponent(params.customerId)}&limit=50`,
    );
    if (status < 200 || status >= 300 || !Array.isArray(body.data)) {
      throw new Error(`Stripe invoice list failed (HTTP ${status}).`);
    }
    return (body.data as Array<Record<string, unknown>>).map((inv) => {
      const meta = (inv.metadata ?? {}) as Record<string, string>;
      return {
        invoiceId: String(inv.id ?? ''),
        customerId: params.customerId,
        orgId: String(meta.org_id ?? ''),
        idempotencyKey: String(meta.idempotency_key ?? inv.id ?? ''),
        closeMonth: String(meta.close_month ?? ''),
        amountPkr: Math.round(Number(inv.amount_due ?? 0) / 100),
        status:
          inv.status === 'paid'
            ? 'paid'
            : inv.status === 'void'
              ? 'credited'
              : 'open',
      };
    });
  }
}
