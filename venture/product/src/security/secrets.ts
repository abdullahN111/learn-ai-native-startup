/**
 * Centralized Fail-Closed Secret Loader (Step 24 — SEC-14).
 *
 * Security rail (Chapter 28.6 Fail Closed & Book Lesson 35.8):
 * - Runtime signing/auth/webhook secrets MUST come from Cloudflare secrets or git-ignored `.dev.vars`.
 * - NEVER silently fall back to hardcoded strings committed in Git when an env var is missing.
 * - Dev/test fallbacks are allowed ONLY when `ALLOW_DEV_FALLBACK_SECRETS === 'true'` is explicitly
 *   bound in local Vitest config (never set in `wrangler.jsonc` or deployed Workers).
 */

import type { Env } from '../contracts.js';

export type RequiredSecretName =
  | 'BETTER_AUTH_SECRET'
  | 'APPROVAL_SIGNING_SECRET'
  | 'WEBHOOK_SIGNING_SECRET'
  | 'WHATSAPP_APP_SECRET'
  | 'WHATSAPP_VERIFY_TOKEN'
  | 'PLATFORM_ADMIN_SECRET';

const TEST_ONLY_FALLBACKS: Readonly<Record<RequiredSecretName, string>> = {
  BETTER_AUTH_SECRET:
    'ledger-desk-step20-local-dev-better-auth-secret-32bytes-minimum',
  APPROVAL_SIGNING_SECRET:
    'ledger-desk-step18-local-dev-approval-signing-secret-do-not-use-in-prod',
  WEBHOOK_SIGNING_SECRET:
    'ledger-desk-step19-local-dev-webhook-signing-secret-do-not-use-in-prod',
  WHATSAPP_APP_SECRET:
    'ledger-desk-step20-local-dev-whatsapp-app-secret-do-not-use-in-prod',
  WHATSAPP_VERIFY_TOKEN: 'ledger-desk-step20-local-whatsapp-verify-token',
  PLATFORM_ADMIN_SECRET:
    'ledger-desk-step24-local-dev-platform-admin-secret-32bytes-min',
};

const MIN_SECRET_LENGTH: Readonly<Record<RequiredSecretName, number>> = {
  BETTER_AUTH_SECRET: 32,
  APPROVAL_SIGNING_SECRET: 32,
  WEBHOOK_SIGNING_SECRET: 32,
  WHATSAPP_APP_SECRET: 32,
  WHATSAPP_VERIFY_TOKEN: 16,
  PLATFORM_ADMIN_SECRET: 32,
};

export class MissingSecretError extends Error {
  readonly secretName: RequiredSecretName;

  constructor(secretName: RequiredSecretName, reason: string) {
    super(reason);
    this.name = 'MissingSecretError';
    this.secretName = secretName;
  }
}

export function isTestFlagEnabled(
  env: Partial<Env> | undefined,
  flag:
    | 'ENABLE_LEGACY_TEST_ROUTES'
    | 'ALLOW_TEST_CLOCK_HEADER'
    | 'ALLOW_DEV_FALLBACK_SECRETS'
    | 'ALLOW_LOCAL_DEV_OAUTH'
    | 'ALLOW_SYNTHETIC_RECEIPT_BYTES',
): boolean {
  return env?.[flag]?.trim() === 'true';
}

export function requireRuntimeSecret(
  env: Partial<Env> | undefined,
  name: RequiredSecretName,
): string {
  const raw = env?.[name]?.trim() ?? '';
  const minLen = MIN_SECRET_LENGTH[name];
  if (raw.length >= minLen) {
    return raw;
  }

  if (isTestFlagEnabled(env, 'ALLOW_DEV_FALLBACK_SECRETS')) {
    return TEST_ONLY_FALLBACKS[name];
  }

  throw new MissingSecretError(
    name,
    `Server configuration error: required secret ${name} is missing or shorter than ${minLen} characters (fail-closed).`,
  );
}

/**
 * Constant-time UTF-8 string comparison for verifying shared runtime/admin secrets.
 */
export function timingSafeSecretEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Returns a safe, non-secret HTTP 500 JSON error when a required runtime secret is missing.
 */
export function missingSecretResponse(): Response {
  return Response.json(
    {
      error:
        'Server security configuration error: a required signing secret is not configured.',
    },
    { status: 500 },
  );
}
