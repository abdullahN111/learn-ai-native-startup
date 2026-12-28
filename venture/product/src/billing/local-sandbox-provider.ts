/**
 * Step 37: Deterministic Local Zero-Network Stripe Test Sandbox (`$0.00`).
 *
 * Implements the exact same `BillingProvider` port as `StripeTestModeHttpBillingProvider`
 * with strict per-customer invoice isolation, idempotency-key deduplication, credit notes,
 * and hosted `/billing/pay` checkout URLs so Vitest, CI, and local `wrangler dev` run at
 * `$0.00` with zero external network calls.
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

interface SandboxInvoiceRecord extends ProviderInvoiceLine {
  readonly providerEventId: string;
}

export class LocalStripeSandboxProvider implements BillingProvider {
  readonly providerName = 'stripe-test-sandbox' as const;

  readonly #customersByOrg = new Map<string, string>();
  readonly #orgByCustomer = new Map<string, string>();
  readonly #meterByKey = new Map<string, ProviderMeterEventResult>();
  readonly #creditsByKey = new Map<string, ProviderCreditNoteResult>();
  readonly #invoicesByCustomer = new Map<string, SandboxInvoiceRecord[]>();

  async ensureCustomer(params: {
    readonly orgId: string;
    readonly orgLabel: string;
  }): Promise<ProviderCustomerResult> {
    const existing = this.#customersByOrg.get(params.orgId);
    if (existing) {
      return { customerId: existing, provider: this.providerName };
    }
    const clean = params.orgId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const customerId = `cus_sandbox_${clean}`;
    this.#customersByOrg.set(params.orgId, customerId);
    this.#orgByCustomer.set(customerId, params.orgId);
    return { customerId, provider: this.providerName };
  }

  async ensurePlanPrices(): Promise<readonly ProviderPlanCatalogItem[]> {
    return [
      {
        planCode: 'starter_clean_close',
        productId: 'prod_sandbox_starter_clean_close',
        priceId: 'price_sandbox_starter_3500_pkr',
        unitAmountPkr:
          BILLING_PLANS.starter_clean_close.pricePerAcceptedClosePkr ?? 3500,
      },
      {
        planCode: 'growth_multi_account',
        productId: 'prod_sandbox_growth_multi_account',
        priceId: 'price_sandbox_growth_5000_pkr',
        unitAmountPkr:
          BILLING_PLANS.growth_multi_account.pricePerAcceptedClosePkr ?? 5000,
      },
      {
        planCode: 'practice_wholesale',
        productId: 'prod_sandbox_practice_wholesale',
        priceId: 'price_sandbox_wholesale_1750_pkr',
        unitAmountPkr:
          BILLING_PLANS.practice_wholesale.pricePerAcceptedClosePkr ?? 1750,
      },
    ];
  }

  async reportAcceptedResultMeterEvent(
    input: ProviderMeterEventInput,
  ): Promise<ProviderMeterEventResult> {
    // Enforce strict customer <-> org ownership (never allow cross-tenant meter billing!)
    const ownerOrg = this.#orgByCustomer.get(input.customerId);
    if (ownerOrg && ownerOrg !== input.orgId) {
      throw new Error(
        `Tenant isolation violation: customer "${input.customerId}" belongs to "${ownerOrg}", not "${input.orgId}".`,
      );
    }

    const compositeKey = `${input.orgId}::${input.idempotencyKey}`;
    const existing = this.#meterByKey.get(compositeKey);
    if (existing) {
      return {
        ...existing,
        deduplicated: true,
      };
    }

    const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const providerEventId = `me_sandbox_${suffix}`;
    const providerInvoiceId = `in_sandbox_${suffix}`;

    const result: ProviderMeterEventResult = {
      providerEventId,
      providerInvoiceId,
      deduplicated: false,
      amountPkr: input.unitAmountPkr,
    };
    this.#meterByKey.set(compositeKey, result);

    const list = this.#invoicesByCustomer.get(input.customerId) ?? [];
    list.push({
      invoiceId: providerInvoiceId,
      providerEventId,
      customerId: input.customerId,
      orgId: input.orgId,
      idempotencyKey: input.idempotencyKey,
      closeMonth: input.closeMonth,
      amountPkr: input.unitAmountPkr,
      status: 'open',
    });
    this.#invoicesByCustomer.set(input.customerId, list);
    return result;
  }

  async createCreditNote(
    input: ProviderCreditNoteInput,
  ): Promise<ProviderCreditNoteResult> {
    const ownerOrg = this.#orgByCustomer.get(input.customerId);
    if (ownerOrg && ownerOrg !== input.orgId) {
      throw new Error(
        `Tenant isolation violation on credit note for customer "${input.customerId}".`,
      );
    }

    const compositeKey = `${input.orgId}::${input.idempotencyKey}`;
    const existing = this.#creditsByKey.get(compositeKey);
    if (existing) {
      return { ...existing, deduplicated: true };
    }

    const providerCreditNoteId = `cn_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const result: ProviderCreditNoteResult = {
      providerCreditNoteId,
      deduplicated: false,
      amountPkr: input.amountPkr,
    };
    this.#creditsByKey.set(compositeKey, result);

    const list = this.#invoicesByCustomer.get(input.customerId) ?? [];
    for (let i = 0; i < list.length; i++) {
      if (list[i]!.invoiceId === input.invoiceId) {
        list[i] = { ...list[i]!, status: 'credited' };
      }
    }
    return result;
  }

  async createHostedCheckoutSession(
    input: ProviderCheckoutSessionInput,
  ): Promise<ProviderCheckoutSessionResult> {
    const sessionId = `cs_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const url = new URL(input.successUrl);
    url.searchParams.set('sessionId', sessionId);
    url.searchParams.set('invoiceId', input.invoiceId);
    return {
      sessionId,
      checkoutUrl: url.toString(),
    };
  }

  async listCustomerInvoiceLines(params: {
    readonly customerId: string;
  }): Promise<readonly ProviderInvoiceLine[]> {
    const list = this.#invoicesByCustomer.get(params.customerId) ?? [];
    return list.map(({ providerEventId: _ignored, ...line }) => ({ ...line }));
  }
}
