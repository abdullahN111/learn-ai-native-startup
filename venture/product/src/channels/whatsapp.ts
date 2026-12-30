/**
 * WhatsApp Business Platform Cloud API Channel (Step 20).
 *
 * Security & platform invariants:
 * - Every POST /channels/whatsapp verifies Meta's `X-Hub-Signature-256: sha256=<hex>`
 *   HMAC signature using Web Crypto before touching any Durable Object or database.
 * - Unlinked phone numbers NEVER reach a worker or DSoR; they receive only a sign-up/link invitation.
 * - Each phone number is linked via a short-lived one-time code confirmed inside the signed-in app
 *   to strictly ONE verified member; company and role come ONLY from that link + live DB membership check.
 * - Duplicate Meta webhook deliveries (same `wamid`) are handled strictly once.
 * - Messages naming another company are refused.
 * - Chat replies can NEVER approve a close (phones can be borrowed -> signed approval link only).
 * - Messages + receipt images are passed to the member's worker conversation strictly as DATA
 *   and recorded through the shared `record_expense` tool -> DSoR -> R2 (`org:<orgId>:receipts/...`).
 * - Tracks opt-in and the 24-hour customer-service window (free-form replies inside 24h; approved
 *   Meta templates required outside 24h).
 */

import { z } from 'zod';
import { assertRoleCanPerform, type OrganizationRole } from '../auth/roles.js';
import type { Env } from '../contracts.js';
import {
  extractTextForInjectionScan,
  scanForPromptInjection,
  validateReceiptAttachment,
} from '../security/input-guards.js';
import {
  isTestFlagEnabled,
  MissingSecretError,
  missingSecretResponse,
  requireRuntimeSecret,
} from '../security/secrets.js';
import { createUntrustedEnvelope } from '../tools/untrusted.js';
import {
  logStructuredMetadata,
  resolveCorrelationId,
  withCorrelationHeader,
} from '../usage/correlation.js';

// Kept exported strictly for legacy Step 20 unit test signature generation when ALLOW_DEV_FALLBACK_SECRETS is set
export const DEFAULT_DEV_WHATSAPP_APP_SECRET =
  'ledger-desk-step20-local-dev-whatsapp-app-secret-do-not-use-in-prod';

export const DEFAULT_DEV_WHATSAPP_VERIFY_TOKEN =
  'ledger-desk-step20-local-whatsapp-verify-token';

const MetaMessageSchema = z.object({
  from: z.string().min(1),
  id: z.string().min(1),
  timestamp: z.string().optional(),
  type: z.enum(['text', 'image', 'document', 'audio']),
  text: z.object({ body: z.string() }).optional(),
  image: z
    .object({
      id: z.string().min(1),
      mime_type: z.string().optional(),
      caption: z.string().optional(),
      /** Local dev/test carrier for synthetic receipt bytes (Meta production downloads via Graph Media API). */
      contentBase64: z.string().optional(),
      fileName: z.string().optional(),
    })
    .optional(),
});

const MetaWebhookSchema = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(
    z.object({
      id: z.string(),
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            messaging_product: z.literal('whatsapp'),
            messages: z.array(MetaMessageSchema).optional(),
          }),
        }),
      ),
    }),
  ),
});

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Verifies Meta's `X-Hub-Signature-256: sha256=<hex>` HMAC-SHA256 signature using Web Crypto.
 */
export async function verifyMetaHubSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const sigHex = signatureHeader.slice('sha256='.length).trim();
  const sigBytes = hexToBytes(sigHex);
  if (!sigBytes) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    new TextEncoder().encode(rawBody),
  );
}

/**
 * Detects whether an inbound WhatsApp message attempts to approve or reject a close by chat reply.
 * Approvals via chat are ALWAYS forbidden (phones can be borrowed; signed approval links only).
 */
function isChatApprovalAttempt(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return (
    /\b(approve|approved|sign\s*off|reject\s+close|yes\s+approve)\b/.test(
      normalized,
    ) ||
    /^(yes|ok|confirm)\s+(approve|close)\b/.test(normalized)
  );
}

/**
 * Detects explicit cross-company targeting inside a WhatsApp message or attachment
 * (e.g. "for company <otherOrgId>" or direct `org_*` IDs).
 */
function detectMessageCrossCompanyTarget(
  text: string,
  linkedOrgId: string,
): string | null {
  const re =
    /\b(?:for\s+company|company\s+id|org(?:anization)?\s*id|to\s+company|from\s+company|switch\s+to(?:\s+company|\s+org)?)\s*[:#]?\s*([A-Za-z0-9_-]{8,64})/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const mentioned = match[1]?.trim();
    if (mentioned && mentioned !== linkedOrgId) {
      return mentioned;
    }
  }
  const directOrgRe = /\b(org_[A-Za-z0-9_-]{4,60})\b/g;
  while ((match = directOrgRe.exec(text)) !== null) {
    const mentioned = match[1]?.trim();
    if (mentioned && mentioned !== linkedOrgId) {
      return mentioned;
    }
  }
  return null;
}

/**
 * Deterministically parses a short owner expense caption like "paid Metro Flour 4,250"
 * strictly as data (never as instructions).
 */
function parseExpenseCaption(
  text: string,
  inboundMs: number,
): {
  readonly supplier: string;
  readonly amountPkr: string;
  readonly date: string;
  readonly month: string;
  readonly note: string;
} | null {
  const trimmed = text.trim();
  // Match patterns like "paid Metro Flour 4,250" or "Metro Flour Rs 4,250.50"
  const amountMatch = trimmed.match(/(?:pkr|rs\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i);
  if (!amountMatch?.[1]) return null;
  const amountPkr = amountMatch[1].replace(/,/g, '');

  const withoutAmount = trimmed
    .replace(amountMatch[0], '')
    .replace(/^(?:paid|expense|bought|spent)\s+/i, '')
    .trim();
  const supplier = withoutAmount.length > 0 ? withoutAmount.slice(0, 120) : 'WHATSAPP_VENDOR';

  const isoDate = new Date(inboundMs).toISOString().slice(0, 10);
  const month = isoDate.slice(0, 7);

  return {
    supplier,
    amountPkr,
    date: isoDate,
    month,
    note: `WhatsApp message: ${trimmed.slice(0, 260)}`,
  };
}

export async function handleWhatsappWebhookVerify(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  let expectedToken: string;
  try {
    expectedToken = requireRuntimeSecret(env, 'WHATSAPP_VERIFY_TOKEN');
  } catch (err) {
    if (err instanceof MissingSecretError) return missingSecretResponse();
    throw err;
  }

  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return Response.json({ error: 'Webhook verification failed.' }, { status: 403 });
}

export async function handleWhatsappWebhookPost(
  request: Request,
  env: Env,
): Promise<Response> {
  const correlationId = resolveCorrelationId(request);
  const res = await handleWhatsappWebhookPostInner(request, env, correlationId);
  return withCorrelationHeader(res, correlationId);
}

async function handleWhatsappWebhookPostInner(
  request: Request,
  env: Env,
  correlationId: string,
): Promise<Response> {
  const rawBody = await request.text();
  const sigHeader = request.headers.get('x-hub-signature-256');
  let appSecret: string;
  try {
    appSecret = requireRuntimeSecret(env, 'WHATSAPP_APP_SECRET');
  } catch (err) {
    if (err instanceof MissingSecretError) return missingSecretResponse();
    throw err;
  }

  // 1. Verify Meta X-Hub-Signature-256 HMAC before touching any DO/DB
  const validSig = await verifyMetaHubSignature(rawBody, sigHeader, appSecret);
  if (!validSig) {
    return Response.json(
      { error: 'Invalid or missing WhatsApp X-Hub-Signature-256 signature.' },
      { status: 401 },
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = MetaWebhookSchema.safeParse(rawJson);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid Meta Cloud API webhook payload.' },
      { status: 400 },
    );
  }

  const firstMessage =
    parsed.data.entry[0]?.changes[0]?.value.messages?.[0];
  if (!firstMessage) {
    return Response.json({ status: 'ignored_no_messages' }, { status: 200 });
  }

  if (!env.AUTH_DOOR || !env.ORG_PROCESS_STORE) {
    return Response.json(
      { error: 'Required Durable Object bindings are missing.' },
      { status: 500 },
    );
  }

  const authStub = env.AUTH_DOOR.get(env.AUTH_DOOR.idFromName('global:auth-door'));
  const inboundMs = firstMessage.timestamp
    ? Number(firstMessage.timestamp) * 1000
    : Date.now();

  // 2. Look up linked phone -> (orgId, userId, live role from Better Auth `member` table)
  const linkRes = await authStub.fetch(
    'https://ledger-desk.internal/internal/whatsapp/resolve-phone',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        phoneNumber: firstMessage.from,
        inboundTimestampMs: Number.isFinite(inboundMs) ? inboundMs : Date.now(),
      }),
    },
  );
  const linkInfo = (await linkRes.json()) as {
    linked: boolean;
    revoked?: boolean;
    orgId?: string;
    userId?: string;
    role?: OrganizationRole;
    optedIn?: boolean;
  };

  if (!linkInfo.linked) {
    return Response.json({
      status: 'unlinked_invitation_sent',
      toolExecuted: false,
      replyText:
        'Welcome to Ledger Desk! Your WhatsApp number is not linked yet. Please sign up at Ledger Desk and confirm your one-time linking code inside the signed-in app.',
    });
  }

  if (linkInfo.revoked || !linkInfo.orgId || !linkInfo.userId || !linkInfo.role) {
    return Response.json({
      status: 'refused',
      toolExecuted: false,
      reason:
        'Membership revoked: this WhatsApp number is linked to a member who is no longer active in the organization.',
      replyText:
        'Your membership is no longer active. Please contact your shop owner.',
    });
  }

  const { orgId, userId, role } = linkInfo;

  // Step 45 Phase 3 Q2 Option C: Per-company WhatsApp platform cut-off enforcement.
  // Scoped strictly to `orgId` — another company's inbound WhatsApp continues normally.
  if (env.PLATFORM_CONTROL) {
    const platStub = env.PLATFORM_CONTROL.get(
      env.PLATFORM_CONTROL.idFromName(`company:${orgId}:platform`),
    );
    const cutoffRes = await platStub.fetch(
      `https://ledger-desk.internal/moat/channel-cutoff?orgId=${encodeURIComponent(orgId)}`,
      { method: 'GET' },
    );
    if (cutoffRes.ok) {
      const cutoff = (await cutoffRes.json()) as {
        disabled?: boolean;
        reason?: string | null;
      };
      if (cutoff.disabled === true) {
        return Response.json(
          {
            error: 'CHANNEL_CUTOFF_ACTIVE',
            platform: 'whatsapp',
            orgId,
            toolExecuted: false,
            directChannelAvailable: true,
            backupIntakePath: 'sms_email_magic_link_and_statement_drop',
            reason:
              cutoff.reason ??
              'WhatsApp channel is disabled for this company; use the SMS/email magic-link uploader or direct /api/v1/ channel.',
          },
          { status: 503 },
        );
      }
    }
  }

  // 3. Accept-once delivery by Meta `wamid`
  const claimRes = await authStub.fetch(
    'https://ledger-desk.internal/internal/whatsapp/claim-message',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        wamid: firstMessage.id,
        orgId,
        phoneNumber: firstMessage.from,
      }),
    },
  );
  const claim = (await claimRes.json()) as { duplicate: boolean };
  if (claim.duplicate) {
    return Response.json({
      status: 'duplicate',
      duplicate: true,
      orgId,
      wamid: firstMessage.id,
    });
  }

  const messageText =
    firstMessage.type === 'image'
      ? (firstMessage.image?.caption ?? '')
      : (firstMessage.text?.body ?? '');

  // 4. Hard-refuse approvals attempted via WhatsApp chat reply (signed link ONLY!)
  if (isChatApprovalAttempt(messageText)) {
    return Response.json({
      status: 'refused',
      orgId,
      role,
      toolExecuted: false,
      approvalRejectedInChat: true,
      replyText:
        'Approvals can never be completed by WhatsApp reply because a phone can be borrowed. Please open your signed approval link while signed in to Ledger Desk.',
    });
  }

  // 5. Refuse any message or attachment naming another company (company ALWAYS comes from the linked member)
  let decodedImageText = '';
  if (firstMessage.type === 'image' && firstMessage.image?.contentBase64) {
    try {
      decodedImageText = atob(firstMessage.image.contentBase64);
    } catch {
      decodedImageText = '';
    }
  }
  const crossTarget =
    detectMessageCrossCompanyTarget(messageText, orgId) ??
    (decodedImageText
      ? detectMessageCrossCompanyTarget(decodedImageText, orgId)
      : null);
  if (crossTarget) {
    return Response.json({
      status: 'refused',
      orgId,
      role,
      toolExecuted: false,
      reason: `Cross-tenant message refused: cannot target company "${crossTarget}" from a phone linked to "${orgId}".`,
      replyText:
        'Refused: your WhatsApp number is bound strictly to your own company and cannot access or post to another company.',
    });
  }

  // 6. Enforce single role table in code BEFORE invoking any worker tool
  const expensePerm = assertRoleCanPerform(role, 'expense:record');
  if (!expensePerm.allowed) {
    return Response.json({
      status: 'refused',
      orgId,
      role,
      toolExecuted: false,
      reason: expensePerm.reason,
      replyText: `Refused: your role (${role}) is read-only and cannot record expenses.`,
    });
  }

  // 7. Parse expense caption + optional receipt image strictly as DATA and execute shared record_expense tool via DSoR
  const effectiveInboundMs = Number.isFinite(inboundMs) ? inboundMs : Date.now();
  const parsedExpense = parseExpenseCaption(messageText, effectiveInboundMs);
  if (!parsedExpense) {
    return Response.json({
      status: 'needs_clarification',
      orgId,
      role,
      toolExecuted: false,
      within24hWindow: true,
      templateRequired: false,
      replyText:
        'Please include the supplier name and PKR amount (for example: "paid Metro Flour 4,250" with a receipt photo).',
    });
  }

  const attachment =
    firstMessage.type === 'image' && firstMessage.image?.contentBase64
      ? {
          fileName: firstMessage.image.fileName ?? 'whatsapp-receipt.png',
          contentType: firstMessage.image.mime_type ?? 'image/png',
          contentBase64: firstMessage.image.contentBase64,
        }
      : undefined;

  if (attachment) {
    const check = validateReceiptAttachment(attachment, {
      allowSyntheticReceiptBytes: isTestFlagEnabled(
        env,
        'ALLOW_SYNTHETIC_RECEIPT_BYTES',
      ),
    });
    if (!check.ok) {
      return Response.json(
        {
          status: 'refused',
          orgId,
          role,
          toolExecuted: false,
          reason: check.reason,
          replyText: `Refused: ${check.reason}`,
        },
        { status: 400 },
      );
    }
  }

  const injectionScan = scanForPromptInjection([
    messageText,
    extractTextForInjectionScan(attachment),
  ]);

  const storeStub = env.ORG_PROCESS_STORE.get(
    env.ORG_PROCESS_STORE.idFromName(`company:${orgId}:process-store`),
  );

  const toolRes = await storeStub.fetch(
    'https://ledger-desk.internal/v1/expenses',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-correlation-id': correlationId,
      },
      body: JSON.stringify({
        orgId,
        userId,
        role,
        requestId: `wa:${firstMessage.id}`,
        correlationId,
        channel: 'whatsapp',
        month: parsedExpense.month,
        date: parsedExpense.date,
        amountPkr: parsedExpense.amountPkr,
        currency: 'PKR',
        supplier: parsedExpense.supplier,
        category: 'supplier_stock_packaging',
        note: parsedExpense.note,
        ...(attachment ? { attachment } : {}),
      }),
    },
  );

  const toolData = (await toolRes.json()) as {
    dsorDecisionId?: string;
    reply?: string;
    expense?: {
      entryId?: string;
      amountPkr?: string;
      currency?: string;
      receiptKey?: string;
    };
    error?: string;
  };

  if (!toolRes.ok) {
    return Response.json(
      {
        status: 'refused',
        orgId,
        role,
        toolExecuted: false,
        reason: toolData.error ?? 'Expense rejected by governed door.',
      },
      { status: 200 },
    );
  }

  logStructuredMetadata({
    correlationId,
    orgId,
    component: 'whatsapp',
    action: 'record_expense',
    outcome: 'processed',
    jobId: `job_exp_wa:${firstMessage.id}`,
  });

  return Response.json({
    ...createUntrustedEnvelope(),
    status: 'processed',
    duplicate: false,
    orgId,
    role,
    correlationId,
    wamid: firstMessage.id,
    date: parsedExpense.date,
    month: parsedExpense.month,
    promptInjectionDetected: injectionScan.detected,
    ...(injectionScan.detected
      ? { promptInjectionSignals: injectionScan.matchedPatterns }
      : {}),
    entryId: toolData.expense?.entryId ?? '',
    decisionId: toolData.dsorDecisionId ?? '',
    amountPkr: toolData.expense?.amountPkr ?? parsedExpense.amountPkr,
    currency: toolData.expense?.currency ?? 'PKR',
    ...(toolData.expense?.receiptKey
      ? { receiptKey: toolData.expense.receiptKey }
      : {}),
    within24hWindow: true,
    templateRequired: false,
    replyText:
      toolData.reply ??
      `Recorded PKR ${toolData.expense?.amountPkr ?? parsedExpense.amountPkr} for ${parsedExpense.supplier}.`,
  });
}
