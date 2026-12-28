/**
 * Step 37: Server-Rendered Payment Page (`GET /billing/pay`).
 *
 * Payment ALWAYS lives on Ledger Desk's own web page outside AI chat (never inside a chat
 * screen or model context). Served with strict CSP, `X-Frame-Options: DENY`, and
 * `Referrer-Policy: no-referrer`.
 */

import { BILLING_PLANS, evaluateEffectiveBillingStatus } from './plans.js';
import type { BillingAccountState, BillingMeterEvent } from './types.js';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderBillingPayHtml(params: {
  readonly account: BillingAccountState;
  readonly invoiceEvent: BillingMeterEvent | null;
  readonly providerName: 'stripe-test-http' | 'stripe-test-sandbox';
  readonly checkoutUrl?: string | null;
  readonly nowMs?: number;
}): string {
  const { account, invoiceEvent, providerName, checkoutUrl } = params;
  const effectiveStatus = evaluateEffectiveBillingStatus(
    account,
    params.nowMs ?? Date.now(),
  );
  const plan = BILLING_PLANS[account.planCode];
  const amountPkr =
    invoiceEvent?.unitAmountPkr ?? account.openInvoiceAmountPkr ?? 0;
  const invoiceId =
    invoiceEvent?.providerInvoiceId ?? account.openInvoiceId ?? 'No open invoice';

  const statusBadge =
    effectiveStatus === 'active'
      ? 'Active'
      : effectiveStatus === 'past_due'
        ? 'Past Due (Writes Paused — Reads Open)'
        : effectiveStatus === 'suspended'
          ? 'Suspended (Read-Only Export Preserved)'
          : 'Unpaid (Writes Paused — Reads Open)';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ledger Desk — Billing &amp; Payment</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; color: #111827; line-height: 1.5; }
    .card { border: 1px solid #d1d5db; border-radius: 10px; padding: 1.25rem 1.5rem; margin-bottom: 1.25rem; background: #ffffff; }
    .banner { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 0.75rem 1rem; margin-bottom: 1.25rem; font-size: 0.95rem; }
    .kv { display: flex; justify-content: space-between; border-bottom: 1px solid #f3f4f6; padding: 0.5rem 0; }
    .kv:last-child { border-bottom: none; }
    .label { color: #4b5563; font-weight: 500; }
    .value { font-weight: 600; }
    .muted { color: #6b7280; font-size: 0.9rem; }
    .btn { display: inline-block; padding: 0.65rem 1.1rem; border-radius: 8px; background: #111827; color: #ffffff; text-decoration: none; font-weight: 600; margin-top: 0.75rem; }
    code { background: #f3f4f6; padding: 0.15rem 0.35rem; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>Ledger Desk — Billing &amp; Payment</h1>
  <div class="banner">
    <strong>Security Notice:</strong> Payment always happens on this Ledger Desk page or our hosted processor checkout — <strong>never inside an AI chat screen</strong>. Never paste card numbers, CVV, or bank passwords into Claude, ChatGPT, or WhatsApp.
  </div>

  <div class="card">
    <h2>Account &amp; Plan Summary</h2>
    <div class="kv"><span class="label">Plan</span><span class="value">${escapeHtml(plan.displayName)}</span></div>
    <div class="kv"><span class="label">Pricing Model</span><span class="value">Pure Metered Per Accepted ACCA-Approved Close (PKR 0 base; PKR 0 if rejected)</span></div>
    <div class="kv"><span class="label">Account Status</span><span class="value">${escapeHtml(statusBadge)}</span></div>
    <div class="kv"><span class="label">Invoice Reference</span><span class="value"><code>${escapeHtml(invoiceId)}</code></span></div>
    <div class="kv"><span class="label">Amount Due</span><span class="value">PKR ${escapeHtml(amountPkr.toLocaleString('en-US'))}</span></div>
    <div class="kv"><span class="label">Billing Processor Mode</span><span class="value"><code>${escapeHtml(providerName)}</code> (Test Mode Only)</span></div>
  </div>

  <div class="card">
    <h2>Payment Options (Outside Chat)</h2>
    <p><strong>1. International / Card-on-File (Stripe Test Mode):</strong> Hosted Stripe Checkout (auto-captures on ACCA sign-off and releases Close Pack PDF immediately).</p>
    ${checkoutUrl ? `<p><a class="btn" href="${escapeHtml(checkoutUrl)}" rel="noopener noreferrer">Open Hosted Checkout (Test Mode)</a></p>` : '<p class="muted">Hosted test-mode checkout activates when a Stripe Test Mode key is configured; local test sandbox settlement uses <code>POST /api/v1/billing/pay/complete</code>.</p>'}
    <p><strong>2. Pakistan Local Rails (Bank Transfer / Raast / Easypaisa):</strong> Transfer the exact invoice amount referencing <code>${escapeHtml(invoiceId)}</code>. Once cleared, your signed Monthly Close Pack PDF unlocks immediately and write access resumes.</p>
    <p class="muted">Your existing books, prior paid Monthly Close Packs, and data export remain readable at all times — Ledger Desk never deletes your books as payment leverage.</p>
  </div>
</body>
</html>`;
}
