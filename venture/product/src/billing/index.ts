/**
 * Step 37: Billing Module Barrel Export & Provider Factory.
 */

import type { Env } from '../contracts.js';
import { LocalStripeSandboxProvider } from './local-sandbox-provider.js';
import type { BillingProvider } from './provider.js';
import { StripeTestModeHttpBillingProvider } from './stripe-http-provider.js';

export * from './types.js';
export * from './plans.js';
export * from './provider.js';
export * from './stripe-http-provider.js';
export * from './local-sandbox-provider.js';
export * from './neon-store.js';
export * from './do-billing-store.js';
export * from './pay-page.js';

const sharedLocalSandbox = new LocalStripeSandboxProvider();

/**
 * Selects the BillingProvider cleanly from Worker `env`:
 * - When `STRIPE_SECRET_KEY` is configured (`sk_test_...`), uses the real Workers-native
 *   Stripe Test Mode HTTP client (`StripeTestModeHttpBillingProvider`).
 * - Otherwise uses the deterministic local zero-network `LocalStripeSandboxProvider` (`$0.00`).
 */
export function createBillingProvider(env?: Partial<Env>): BillingProvider {
  const key = env?.STRIPE_SECRET_KEY?.trim();
  if (key) {
    return new StripeTestModeHttpBillingProvider({
      secretKey: key,
      ...(env?.STRIPE_API_BASE_URL?.trim()
        ? { apiBaseUrl: env.STRIPE_API_BASE_URL.trim() }
        : {}),
    });
  }
  return sharedLocalSandbox;
}
