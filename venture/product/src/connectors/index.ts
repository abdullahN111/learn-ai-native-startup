/**
 * Step 30: Per-Company Connector Credentials & R2 Tenant Prefix Guard (`src/connectors/index.ts`).
 *
 * Security invariants:
 * - Every external connector a worker uses on a customer's behalf (bank feed, wallet feed,
 *   accounting sync) has its own per-company credentials resolved strictly from the verified
 *   company (`orgId`) — never shared across shops.
 * - R2 receipt keys MUST match strictly `org:<orgId>:` (or `org:<orgId>/`) with zero path
 *   traversal (`..`, encoded traversal, backslashes, or null bytes).
 */

import { z } from 'zod';

export const ConnectorKindSchema = z.enum([
  'bank_feed',
  'wallet_feed',
  'accounting_sync',
]);
export type ConnectorKind = z.infer<typeof ConnectorKindSchema>;

export const CreateConnectorRequestSchema = z
  .object({
    connectorKind: ConnectorKindSchema,
    label: z.string().trim().min(1).max(120),
    accountRef: z.string().trim().min(1).max(120),
  })
  .strict();
export type CreateConnectorRequest = z.infer<typeof CreateConnectorRequestSchema>;

export interface StoredConnectorMetadata {
  readonly connectorId: string;
  readonly orgId: string;
  readonly connectorKind: ConnectorKind;
  readonly label: string;
  readonly accountRef: string;
  readonly active: boolean;
  readonly createdAt: string;
  readonly revokedAt: string | null;
}

export function generateConnectorWebhookSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `ld_conn_${hex}`;
}

export async function hashConnectorSecret(rawSecret: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(rawSecret),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Validates that an R2 object key belongs strictly to `orgId` and contains zero path traversal.
 * Rejects `..`, `%2e`, backslashes, control characters, and any prefix other than
 * `org:<orgId>:` or `org:<orgId>/`.
 */
export function assertR2KeyBelongsToOrg(
  rawKey: string,
  orgId: string,
): { readonly ok: true; readonly key: string } | { readonly ok: false; readonly reason: string } {
  const key = rawKey.trim();
  if (!key || key.length > 512) {
    return { ok: false, reason: 'Invalid R2 receipt key.' };
  }
  if (/[\0\\\r\n]/.test(key)) {
    return { ok: false, reason: 'Forbidden characters in R2 receipt key.' };
  }
  const lower = key.toLowerCase();
  if (
    lower.includes('..') ||
    lower.includes('%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c')
  ) {
    return {
      ok: false,
      reason: 'Cross-tenant R2 path traversal attempt rejected.',
    };
  }
  const colonPrefix = `org:${orgId}:`;
  const slashPrefix = `org:${orgId}/`;
  if (!key.startsWith(colonPrefix) && !key.startsWith(slashPrefix)) {
    return {
      ok: false,
      reason: `Cross-tenant R2 receipt access rejected: key does not belong to company "${orgId}".`,
    };
  }
  // Ensure normalized path segments still stay within the tenant prefix
  const segments = key.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) {
    return {
      ok: false,
      reason: 'Malformed R2 key segments rejected.',
    };
  }
  return { ok: true, key };
}
