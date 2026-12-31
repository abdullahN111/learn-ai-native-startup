/**
 * Signed, Expiring Human Approval Links (Web Crypto HMAC-SHA256).
 *
 * Proves who may approve (orgId + requiredRole + approvalId + conversationId) and when the link expires.
 * Uses only standard Web Crypto so zero third-party crypto packages are needed in Workers.
 */

import { z } from 'zod';

export const ApprovalTokenPayloadSchema = z.object({
  approvalId: z.string().min(1),
  orgId: z.string().min(1),
  conversationId: z.string().min(1),
  requiredRole: z.enum([
    'owner',
    'reviewer',
    'reviewer:expert',
    'ops_backup_delegate',
    'acca_domain_reviewer',
    'founder_emergency_only',
  ]),
  /** Step 20: binds approval link to the specifically named reviewer/approver user ID. */
  targetUserId: z.string().min(1).optional(),
  expiresAtMs: z.number().int().positive(),
  /** Step 18 carry-forward #2: binds ACCA approval links to a deterministic ledger snapshot so late edits auto-invalidate stale links. */
  ledgerSnapshotHash: z.string().min(1).optional(),
});

export type ApprovalTokenPayload = z.infer<typeof ApprovalTokenPayloadSchema>;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signApprovalToken(
  payload: ApprovalTokenPayload,
  secret: string,
): Promise<string> {
  const validated = ApprovalTokenPayloadSchema.parse(payload);
  const bodyB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify(validated)),
  );
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(bodyB64),
  );
  const sigB64 = toBase64Url(new Uint8Array(sig));
  return `${bodyB64}.${sigB64}`;
}

export type VerifyApprovalTokenResult =
  | { readonly ok: true; readonly payload: ApprovalTokenPayload }
  | {
      readonly ok: false;
      readonly code: 'invalid_signature' | 'expired';
      readonly reason: string;
    };

export async function verifyApprovalToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): Promise<VerifyApprovalTokenResult> {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      ok: false,
      code: 'invalid_signature',
      reason: 'Malformed signed approval token.',
    };
  }
  const [bodyB64, sigB64] = parts;

  let sigBytes: Uint8Array;
  try {
    sigBytes = fromBase64Url(sigB64);
  } catch {
    return {
      ok: false,
      code: 'invalid_signature',
      reason: 'Invalid approval token signature encoding.',
    };
  }

  const key = await importHmacKey(secret);
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    new TextEncoder().encode(bodyB64),
  );
  if (!valid) {
    return {
      ok: false,
      code: 'invalid_signature',
      reason: 'Approval link signature failed verification.',
    };
  }

  try {
    const jsonText = new TextDecoder().decode(fromBase64Url(bodyB64));
    const parsed = ApprovalTokenPayloadSchema.parse(JSON.parse(jsonText));
    if (nowMs > parsed.expiresAtMs) {
      return {
        ok: false,
        code: 'expired',
        reason: 'Signed approval link has expired.',
      };
    }
    return { ok: true, payload: parsed };
  } catch {
    return {
      ok: false,
      code: 'invalid_signature',
      reason: 'Corrupted approval token payload.',
    };
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface SnapshotLedgerEntryInput {
  readonly entryId: string;
  readonly date: string;
  readonly direction: 'in' | 'out';
  readonly amountMinor: bigint | string;
  readonly currency: string;
  readonly category: string;
  readonly supplier: string;
  readonly status: string;
  readonly receiptSha256?: string;
}

/**
 * Computes a deterministic SHA-256 hash over a month's ledger entries so any late
 * mutation automatically invalidates previously issued ACCA signed approval tokens.
 */
export async function computeLedgerSnapshotHash(
  orgId: string,
  month: string,
  entries: readonly SnapshotLedgerEntryInput[],
): Promise<string> {
  const canonical = [...entries]
    .sort((a, b) => a.entryId.localeCompare(b.entryId))
    .map((e) => ({
      entryId: e.entryId,
      date: e.date,
      direction: e.direction,
      amountMinor: e.amountMinor.toString(),
      currency: e.currency,
      category: e.category,
      supplier: e.supplier,
      status: e.status,
      receiptSha256: e.receiptSha256 ?? null,
    }));
  const payload = JSON.stringify({ orgId, month, entries: canonical });
  return sha256Hex(new TextEncoder().encode(payload));
}
