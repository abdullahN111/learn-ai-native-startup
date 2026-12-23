/**
 * Step 23: HMAC-SHA256 Sealed Confirmation `requestState` & Elicitation Helpers.
 *
 * Implements MCP 2026-07-28 multi-round-trip confirmation integrity:
 * - Wire format: `"v1." + base64url(JSON) + "." + base64url(HMAC-SHA256)`
 * - Constant-time verification via Web Crypto `crypto.subtle.verify`
 * - Bound strictly to: orgId, userId, tool, canonical argsHash (SHA-256), single-use nonce,
 *   5-minute (300 s) TTL (`exp`), and optional `ledgerSnapshotHash` (for close approvals).
 * - Serves BOTH native MCP form-mode elicitation AND the two-call `confirmationCode` fallback.
 */

export const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes (300 s — Founder-decided 2026-12-23)

export type ConfirmableToolName =
  | 'approve_or_reject_close'
  | 'submit_close_approval'
  | 'halt_close';

export type HaltReasonCode =
  | 'owner_requested'
  | 'reviewer_requested'
  | 'revoked_actor'
  | 'budget_exceeded'
  | 'policy_violation';

export type CloseLifecycleEventType =
  | 'close.started'
  | 'close.owner_input_required'
  | 'close.awaiting_reviewer'
  | 'close.completed'
  | 'close.rejected'
  | 'close.halted';

export interface SealedConfirmationPayload {
  readonly v: 1;
  readonly orgId: string;
  readonly userId: string;
  readonly tool: ConfirmableToolName;
  readonly argsHash: string;
  readonly nonce: string;
  readonly iatMs: number;
  readonly expMs: number;
  readonly ledgerSnapshotHash?: string;
}

export type VerifyConfirmationResult =
  | { readonly ok: true; readonly payload: SealedConfirmationPayload }
  | {
      readonly ok: false;
      readonly code:
        | 'malformed'
        | 'invalid_signature'
        | 'expired'
        | 'org_mismatch'
        | 'user_mismatch'
        | 'tool_mismatch'
        | 'args_mismatch'
        | 'stale_ledger';
      readonly reason: string;
    };

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecodeBytes(input: string): Uint8Array | null {
  try {
    const padded = input
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(input.length / 4) * 4, '=');
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        sorted[key] = canonicalizeValue(v);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Computes a deterministic SHA-256 hex digest of tool arguments, stripping confirmation
 * control fields (`requestState`, `confirmationCode`, `confirm`) so Call 1 and Call 2 match
 * strictly when and ONLY when every action argument is identical.
 */
export async function computeCanonicalArgsHash(
  args: Record<string, unknown>,
): Promise<string> {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args)) {
    if (
      k === 'requestState' ||
      k === 'confirmationCode' ||
      k === 'confirm' ||
      v === undefined
    ) {
      continue;
    }
    cleaned[k] = v;
  }
  const canonicalJson = JSON.stringify(canonicalizeValue(cleaned));
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(canonicalJson),
    ),
  );
  return Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function importHmacKey(
  secret: string,
  usage: ('sign' | 'verify')[],
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`mcp.requestState.v1:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usage,
  );
}

export async function sealConfirmationState(
  input: {
    readonly orgId: string;
    readonly userId: string;
    readonly tool: ConfirmableToolName;
    readonly args: Record<string, unknown>;
    readonly nowMs?: number;
    readonly ttlMs?: number;
    readonly ledgerSnapshotHash?: string;
  },
  secret: string,
): Promise<{
  readonly requestState: string;
  readonly confirmationCode: string;
  readonly nonce: string;
  readonly expiresAt: string;
  readonly payload: SealedConfirmationPayload;
}> {
  const nowMs = input.nowMs ?? Date.now();
  const ttlMs = input.ttlMs ?? CONFIRMATION_TTL_MS;
  const nonce = `cnf_${crypto.randomUUID().replace(/-/g, '')}`;
  const argsHash = await computeCanonicalArgsHash(input.args);

  const payload: SealedConfirmationPayload = {
    v: 1,
    orgId: input.orgId,
    userId: input.userId,
    tool: input.tool,
    argsHash,
    nonce,
    iatMs: nowMs,
    expMs: nowMs + ttlMs,
    ...(input.ledgerSnapshotHash
      ? { ledgerSnapshotHash: input.ledgerSnapshotHash }
      : {}),
  };

  const payloadB64 = base64UrlEncodeBytes(
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  const signingInput = `v1.${payloadB64}`;
  const key = await importHmacKey(secret, ['sign']);
  const sig = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(signingInput),
    ),
  );
  const token = `${signingInput}.${base64UrlEncodeBytes(sig)}`;

  return {
    requestState: token,
    confirmationCode: token,
    nonce,
    expiresAt: new Date(payload.expMs).toISOString(),
    payload,
  };
}

export async function verifyConfirmationState(
  token: string,
  expected: {
    readonly orgId: string;
    readonly userId: string;
    readonly tool: ConfirmableToolName;
    readonly args: Record<string, unknown>;
    readonly nowMs?: number;
    readonly currentLedgerSnapshotHash?: string;
  },
  secret: string,
): Promise<VerifyConfirmationResult> {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || !parts[1] || !parts[2]) {
    return {
      ok: false,
      code: 'malformed',
      reason: 'Confirmation refused: malformed sealed requestState.',
    };
  }

  const signingInput = `${parts[0]}.${parts[1]}`;
  const sigBytes = base64UrlDecodeBytes(parts[2]);
  const payloadBytes = base64UrlDecodeBytes(parts[1]);
  if (!sigBytes || !payloadBytes) {
    return {
      ok: false,
      code: 'malformed',
      reason: 'Confirmation refused: corrupted sealed requestState encoding.',
    };
  }

  const key = await importHmacKey(secret, ['verify']);
  const validMac = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes.buffer as ArrayBuffer,
    new TextEncoder().encode(signingInput),
  );
  if (!validMac) {
    return {
      ok: false,
      code: 'invalid_signature',
      reason: 'Confirmation refused: invalid HMAC signature on requestState.',
    };
  }

  let payload: SealedConfirmationPayload;
  try {
    payload = JSON.parse(
      new TextDecoder().decode(payloadBytes),
    ) as SealedConfirmationPayload;
  } catch {
    return {
      ok: false,
      code: 'malformed',
      reason: 'Confirmation refused: unreadable requestState payload.',
    };
  }

  if (
    payload.v !== 1 ||
    typeof payload.orgId !== 'string' ||
    typeof payload.userId !== 'string' ||
    typeof payload.tool !== 'string' ||
    typeof payload.argsHash !== 'string' ||
    typeof payload.nonce !== 'string' ||
    typeof payload.expMs !== 'number'
  ) {
    return {
      ok: false,
      code: 'malformed',
      reason: 'Confirmation refused: incomplete sealed requestState payload.',
    };
  }

  const nowMs = expected.nowMs ?? Date.now();
  if (nowMs > payload.expMs) {
    return {
      ok: false,
      code: 'expired',
      reason:
        'Confirmation refused: sealed requestState has expired (5-minute TTL exceeded). Request a fresh confirmation.',
    };
  }

  if (payload.orgId !== expected.orgId) {
    return {
      ok: false,
      code: 'org_mismatch',
      reason:
        'Confirmation refused: sealed requestState belongs to a different company.',
    };
  }

  if (payload.userId !== expected.userId) {
    return {
      ok: false,
      code: 'user_mismatch',
      reason:
        'Confirmation refused: sealed requestState belongs to a different signed-in user.',
    };
  }

  if (payload.tool !== expected.tool) {
    return {
      ok: false,
      code: 'tool_mismatch',
      reason:
        'Confirmation refused: sealed requestState was minted for a different tool.',
    };
  }

  const expectedArgsHash = await computeCanonicalArgsHash(expected.args);
  if (payload.argsHash !== expectedArgsHash) {
    return {
      ok: false,
      code: 'args_mismatch',
      reason:
        'Confirmation refused: tool arguments do not match the originally confirmed arguments.',
    };
  }

  if (
    payload.ledgerSnapshotHash &&
    expected.currentLedgerSnapshotHash &&
    payload.ledgerSnapshotHash !== expected.currentLedgerSnapshotHash
  ) {
    return {
      ok: false,
      code: 'stale_ledger',
      reason:
        'Confirmation refused: ledger entries changed after confirmation was requested (ledgerSnapshotHash mismatch). Review the updated totals and confirm again.',
    };
  }

  return { ok: true, payload };
}

/**
 * Exact founder-approved plain-English confirmation questions naming company & effect.
 */
export function buildConfirmationQuestion(params: {
  readonly tool: ConfirmableToolName;
  readonly companyName: string;
  readonly month: string;
  readonly decision?: 'approve' | 'reject';
}): string {
  const { tool, companyName, month, decision } = params;
  if (tool === 'halt_close') {
    return `Halt the active Monthly Close run for ${companyName} (${month})? In-progress work will pause immediately.`;
  }
  if (decision === 'reject') {
    return `Reject the Monthly Close for ${companyName} (${month}) and return it to needs_revision with your note?`;
  }
  return `Approve and release the finalized Monthly Close Pack for ${companyName} (${month})? This action cannot be undone.`;
}

export function buildElicitationConfirmationResponse(params: {
  readonly tool: ConfirmableToolName;
  readonly companyName: string;
  readonly month: string;
  readonly decision?: 'approve' | 'reject';
  readonly requestState: string;
  readonly confirmationCode: string;
  readonly expiresAt: string;
}): Record<string, unknown> {
  const question = buildConfirmationQuestion(params);
  return {
    status: 'confirmation_required',
    confirmed: false,
    tool: params.tool,
    month: params.month,
    question,
    requestState: params.requestState,
    confirmationCode: params.confirmationCode,
    expiresAt: params.expiresAt,
    ttlSeconds: Math.round(CONFIRMATION_TTL_MS / 1000),
    elicitation: {
      mode: 'form',
      message: question,
      requestedSchema: {
        type: 'object',
        properties: {
          confirm: {
            type: 'boolean',
            title: 'Confirm irreversible action',
            description: question,
          },
        },
        required: ['confirm'],
      },
    },
    fallbackInstructions: `If your AI app does not display a confirmation form, ask the signed-in user "${question}" and call "${params.tool}" again with the exact same arguments plus confirm=true and confirmationCode="${params.confirmationCode}" before ${params.expiresAt}.`,
  };
}
