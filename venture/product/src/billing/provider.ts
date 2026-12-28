/**
 * Step 37: BillingProvider Port Interface & Web Crypto Stripe Webhook HMAC Helpers.
 *
 * Clean port/adapter boundary (Decision 3 — Option A):
 * - `StripeTestModeHttpBillingProvider` (real Cloudflare-Workers-native Stripe Test Mode HTTP client)
 * - `LocalStripeSandboxProvider` (deterministic local $0.00 zero-network sandbox for Vitest/CI)
 */

import { timingSafeSecretEqual } from '../security/secrets.js';
import type { BillingPlanCode } from './types.js';

export interface ProviderCustomerResult {
  readonly customerId: string;
  readonly provider: 'stripe-test-http' | 'stripe-test-sandbox';
}

export interface ProviderPlanCatalogItem {
  readonly planCode: BillingPlanCode;
  readonly productId: string;
  readonly priceId: string;
  readonly unitAmountPkr: number;
}

export interface ProviderMeterEventInput {
  readonly customerId: string;
  readonly orgId: string;
  readonly eventName: string;
  readonly idempotencyKey: string;
  readonly value: number;
  readonly closeMonth: string;
  readonly usageJobId: string;
  readonly approvalId: string;
  readonly unitAmountPkr: number;
}

export interface ProviderMeterEventResult {
  readonly providerEventId: string;
  readonly providerInvoiceId: string;
  readonly deduplicated: boolean;
  readonly amountPkr: number;
}

export interface ProviderCreditNoteInput {
  readonly customerId: string;
  readonly orgId: string;
  readonly invoiceId: string;
  readonly meterEventId: string;
  readonly idempotencyKey: string;
  readonly amountPkr: number;
  readonly reason: string;
}

export interface ProviderCreditNoteResult {
  readonly providerCreditNoteId: string;
  readonly deduplicated: boolean;
  readonly amountPkr: number;
}

export interface ProviderCheckoutSessionInput {
  readonly customerId: string;
  readonly orgId: string;
  readonly invoiceId: string;
  readonly amountPkr: number;
  readonly successUrl: string;
  readonly cancelUrl: string;
}

export interface ProviderCheckoutSessionResult {
  readonly sessionId: string;
  readonly checkoutUrl: string;
}

export interface ProviderInvoiceLine {
  readonly invoiceId: string;
  readonly customerId: string;
  readonly orgId: string;
  readonly idempotencyKey: string;
  readonly closeMonth: string;
  readonly amountPkr: number;
  readonly status: 'open' | 'paid' | 'credited';
}

export interface BillingProvider {
  readonly providerName: 'stripe-test-http' | 'stripe-test-sandbox';

  ensureCustomer(params: {
    readonly orgId: string;
    readonly orgLabel: string;
  }): Promise<ProviderCustomerResult>;

  ensurePlanPrices(): Promise<readonly ProviderPlanCatalogItem[]>;

  reportAcceptedResultMeterEvent(
    input: ProviderMeterEventInput,
  ): Promise<ProviderMeterEventResult>;

  createCreditNote(
    input: ProviderCreditNoteInput,
  ): Promise<ProviderCreditNoteResult>;

  createHostedCheckoutSession(
    input: ProviderCheckoutSessionInput,
  ): Promise<ProviderCheckoutSessionResult>;

  listCustomerInvoiceLines(params: {
    readonly customerId: string;
  }): Promise<readonly ProviderInvoiceLine[]>;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Computes a Stripe-compatible `Stripe-Signature` header (`t=<unix>,v1=<hmac_sha256_hex>`).
 */
export async function computeStripeWebhookSignature(
  rawBody: string,
  webhookSecret: string,
  timestampSec = Math.floor(Date.now() / 1000),
): Promise<string> {
  const signedPayload = `${timestampSec}.${rawBody}`;
  const v1 = await hmacSha256Hex(webhookSecret, signedPayload);
  return `t=${timestampSec},v1=${v1}`;
}

/**
 * Verifies a Stripe `Stripe-Signature` header (`t=...,v1=...`) using Web Crypto HMAC-SHA256
 * with constant-time comparison and replay-tolerance window (default 300s).
 */
export async function verifyStripeWebhookSignature(params: {
  readonly rawBody: string;
  readonly signatureHeader: string | null | undefined;
  readonly webhookSecret: string;
  readonly toleranceSec?: number;
  readonly nowMs?: number;
}): Promise<{ readonly valid: boolean; readonly reason?: string }> {
  const { rawBody, signatureHeader, webhookSecret } = params;
  const toleranceSec = params.toleranceSec ?? 300;
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);

  if (!signatureHeader?.trim()) {
    return { valid: false, reason: 'Missing Stripe-Signature header.' };
  }
  if (!webhookSecret.trim()) {
    return { valid: false, reason: 'Missing Stripe webhook signing secret.' };
  }

  let timestampSec: number | null = null;
  const v1Signatures: string[] = [];

  for (const rawPart of signatureHeader.split(',')) {
    const part = rawPart.trim();
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === 't' && /^\d+$/.test(v)) {
      timestampSec = Number(v);
    } else if (k === 'v1' && v.length > 0) {
      v1Signatures.push(v);
    }
  }

  if (timestampSec === null || v1Signatures.length === 0) {
    return { valid: false, reason: 'Malformed Stripe-Signature header.' };
  }

  if (Math.abs(nowSec - timestampSec) > toleranceSec) {
    return {
      valid: false,
      reason: 'Stripe webhook timestamp outside replay tolerance window.',
    };
  }

  const expected = await hmacSha256Hex(
    webhookSecret,
    `${timestampSec}.${rawBody}`,
  );
  const matched = v1Signatures.some((sig) =>
    timingSafeSecretEqual(sig, expected),
  );
  if (!matched) {
    return { valid: false, reason: 'Stripe webhook signature mismatch.' };
  }
  return { valid: true };
}
