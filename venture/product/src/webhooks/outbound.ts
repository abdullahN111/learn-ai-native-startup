/**
 * Step 29: Signed, Queued & Idempotent Outbound Webhooks (`src/webhooks/outbound.ts`).
 *
 * Implements `venture/product/docs/platform-policy.md` §5 and DEBT-09 / DEBT-04 bridges:
 * - Events: `close.ready`, `close.blocked`, `suspense.pending`.
 * - Metadata-only JSON payload (zero PII, zero owner-only categories).
 * - Web Crypto `HMAC-SHA256` signing over `${timestamp}.${rawBody}` (`sha256=<hex>`).
 * - Constant-time signature verification helper for receivers and tests.
 */

import { z } from 'zod';

export const OutboundWebhookEventSchema = z.enum([
  'close.ready',
  'close.ready_to_sign',
  'close.blocked',
  'suspense.pending',
]);
export type OutboundWebhookEvent = z.infer<typeof OutboundWebhookEventSchema>;

export const CreateWebhookSubscriptionSchema = z
  .object({
    url: z
      .string()
      .url()
      .refine((u) => u.startsWith('https://'), {
        message: 'Outbound webhook URL must use HTTPS.',
      }),
    events: z.array(OutboundWebhookEventSchema).min(1).max(10),
  })
  .strict();
export type CreateWebhookSubscriptionInput = z.infer<
  typeof CreateWebhookSubscriptionSchema
>;

export const EmitOutboundWebhookSchema = z
  .object({
    eventType: OutboundWebhookEventSchema,
    eventId: z.string().min(4).max(128).optional(),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    closePackId: z.string().min(1).max(128).optional(),
    pendingCount: z.number().int().nonnegative().optional(),
  })
  .strict();
export type EmitOutboundWebhookInput = z.infer<typeof EmitOutboundWebhookSchema>;

export function generateWebhookSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `whsec_${hex}`;
}

export async function signOutboundWebhookPayload(
  secret: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  );
  const hex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256=${hex}`;
}

export async function verifyOutboundWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signatureHeader: string,
): Promise<boolean> {
  const expected = await signOutboundWebhookPayload(secret, timestamp, rawBody);
  if (expected.length !== signatureHeader.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ signatureHeader.charCodeAt(i);
  }
  return diff === 0;
}

export interface SignedWebhookEnvelope {
  readonly subscriptionId: string;
  readonly url: string;
  readonly duplicate: boolean;
  readonly actedCount: number;
  readonly headers: {
    readonly 'x-ledgerdesk-api-version'?: string;
    readonly 'x-ledgerdesk-event-id': string;
    readonly 'x-ledgerdesk-event': OutboundWebhookEvent;
    readonly 'x-ledgerdesk-timestamp': string;
    readonly 'x-ledgerdesk-signature': string;
  };
  readonly rawBody: string;
}

export async function buildSignedWebhookEnvelope(params: {
  readonly subscriptionId: string;
  readonly url: string;
  readonly secret: string;
  readonly orgId: string;
  readonly eventId: string;
  readonly eventType: OutboundWebhookEvent;
  readonly month: string;
  readonly closePackId?: string | undefined;
  readonly pendingCount?: number | undefined;
  readonly timestamp?: string | undefined;
  readonly duplicate: boolean;
  readonly actedCount: number;
}): Promise<SignedWebhookEnvelope> {
  const timestamp =
    params.timestamp ?? String(Math.floor(Date.now() / 1000));
  const payload: Record<string, unknown> = {
    apiVersion: '2026-12',
    eventId: params.eventId,
    eventType: params.eventType,
    orgId: params.orgId,
    month: params.month,
    emittedAt: new Date(Number(timestamp) * 1000).toISOString(),
  };
  if (params.closePackId) payload['closePackId'] = params.closePackId;
  if (params.pendingCount !== undefined) {
    payload['pendingCount'] = params.pendingCount;
  }
  if (params.eventType === 'close.ready_to_sign') {
    payload['exportPath'] =
      `/api/v1/integrations/accountant/close-packs/${params.month}`;
    payload['signOffRequiredBy'] = 'human:expert';
  }

  const rawBody = JSON.stringify(payload);
  const signature = await signOutboundWebhookPayload(
    params.secret,
    timestamp,
    rawBody,
  );

  return {
    subscriptionId: params.subscriptionId,
    url: params.url,
    duplicate: params.duplicate,
    actedCount: params.actedCount,
    headers: {
      'x-ledgerdesk-api-version': '2026-12',
      'x-ledgerdesk-event-id': params.eventId,
      'x-ledgerdesk-event': params.eventType,
      'x-ledgerdesk-timestamp': timestamp,
      'x-ledgerdesk-signature': signature,
    },
    rawBody,
  };
}
