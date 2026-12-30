/**
 * Step 45: Per-Company Encrypted QuickBooks Online (QBO) OAuth Token Vault Helpers
 * (`venture/product/src/dsor/adapters/qbo-tokens.ts`).
 *
 * Security & Isolation Invariants (Isolation Without Postgres RLS):
 * - Every company's QBO OAuth token bundle is stored strictly under `org:<orgId>:qbo`.
 * - Tokens are AES-256-GCM encrypted using Web Crypto with `org:<orgId>:qbo` bound as
 *   Additional Authenticated Data (AAD) AND per-company derived key material, so another
 *   company's `orgId` can NEVER decrypt Company A's ciphertext even with the same master key.
 * - `assertQboRealmMatchesCompany` runs before every external QBO API call so a token
 *   pointing to the wrong realmId fails closed before touching external books.
 * - Raw tokens never appear in tool inputs, error messages, or logs.
 */

import { z } from 'zod';

export const QboTokenBundleSchema = z
  .object({
    accessToken: z.string().min(4).max(4096),
    refreshToken: z.string().min(4).max(4096),
    realmId: z.string().trim().min(1).max(128),
    expiresAt: z.string().datetime(),
  })
  .strict();
export type QboTokenBundle = z.infer<typeof QboTokenBundleSchema>;

export function buildQboTokenStorageKey(orgId: string): string {
  const clean = orgId.trim();
  if (!clean || /[\s:/\\]/.test(clean)) {
    throw new Error('Invalid orgId for QBO token storage key.');
  }
  return `org:${clean}:qbo`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    throw new Error('Invalid hex payload in encrypted QBO token bundle.');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function deriveTenantAesKey(
  masterSecret: string,
  orgId: string,
): Promise<CryptoKey> {
  if (masterSecret.trim().length < 16) {
    throw new Error(
      'QBO token encryption secret must be at least 16 characters.',
    );
  }
  const storageKey = buildQboTokenStorageKey(orgId);
  const material = new TextEncoder().encode(`${masterSecret}|${storageKey}`);
  const digest = await crypto.subtle.digest('SHA-256', material);
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptQboTokenBundle(
  masterSecret: string,
  orgId: string,
  bundle: QboTokenBundle,
): Promise<string> {
  const validated = QboTokenBundleSchema.parse(bundle);
  const storageKey = buildQboTokenStorageKey(orgId);
  const aesKey = await deriveTenantAesKey(masterSecret, orgId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(storageKey);
  const plaintext = new TextEncoder().encode(JSON.stringify(validated));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    aesKey,
    plaintext,
  );
  return `v1:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuf))}`;
}

export async function decryptQboTokenBundle(
  masterSecret: string,
  orgId: string,
  ciphertext: string,
): Promise<QboTokenBundle> {
  const parts = ciphertext.split(':');
  if (parts.length !== 3 || parts[0] !== 'v1' || !parts[1] || !parts[2]) {
    throw new Error('Malformed encrypted QBO token bundle.');
  }
  const storageKey = buildQboTokenStorageKey(orgId);
  const aesKey = await deriveTenantAesKey(masterSecret, orgId);
  const iv = hexToBytes(parts[1]);
  const data = hexToBytes(parts[2]);
  const aad = new TextEncoder().encode(storageKey);
  const plainBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(iv),
      additionalData: aad,
    },
    aesKey,
    new Uint8Array(data),
  );
  const decoded = JSON.parse(new TextDecoder().decode(plainBuf)) as unknown;
  return QboTokenBundleSchema.parse(decoded);
}

export function assertQboRealmMatchesCompany(
  expectedRealmId: string,
  targetRealmId: string,
): void {
  if (
    !expectedRealmId.trim() ||
    !targetRealmId.trim() ||
    expectedRealmId.trim() !== targetRealmId.trim()
  ) {
    throw new Error(
      `QBO_REALM_MISMATCH: connected realmId does not match target company account (blocked before external API call).`,
    );
  }
}

export function isQboTokenExpired(
  expiresAtIso: string,
  nowIso = new Date().toISOString(),
  skewSeconds = 60,
): boolean {
  const expMs = Date.parse(expiresAtIso);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(expMs) || !Number.isFinite(nowMs)) return true;
  return expMs - nowMs <= skewSeconds * 1000;
}
