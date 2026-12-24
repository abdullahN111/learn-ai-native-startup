/**
 * Step 20 Phase 1 — Failing-First WhatsApp Business Platform Cloud API Channel Tests.
 *
 * Tests `/channels/whatsapp` and signed-in one-time-code linking routes locally against
 * the Cloudflare Worker (`SELF.fetch`) BEFORE any Step 20 `src/` implementation code.
 *
 * Covers:
 * - WA-SIG-01: Missing or invalid Meta `X-Hub-Signature-256` HMAC is refused (401).
 * - WA-UNLINKED-02: Message from an unlinked phone number gets only an invitation to sign up.
 * - WA-LINK-03: One-time-code linking binds 1 phone -> 1 verified member (org + role from link,
 *   never from message text; viewer linked phone cannot record expenses; duplicate link -> 409).
 * - WA-TENANT-04: WhatsApp message naming Company B is refused & leaves Company B untouched.
 * - WA-DEDUP-05: Duplicate Meta webhook delivery (same `wamid`) is handled exactly once.
 * - WA-NOAPPROVE-06: Chat reply can NEVER approve a close (must use signed approval link).
 * - WA-RECEIPT-07: End-to-end receipt photo + caption expense recorded via shared tool + DSoR + R2,
 *   plus 24-hour customer-service window vs. approved template enforcement.
 *
 * PRIVACY RAIL: 100% synthetic phone numbers (+92300000XXXX), synthetic users/orgs, zero PII.
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';

const DEFAULT_DEV_WHATSAPP_APP_SECRET =
  'ledger-desk-step20-local-dev-whatsapp-app-secret-do-not-use-in-prod';

async function computeMetaSignature(
  rawBody: string,
  appSecret: string = DEFAULT_DEV_WHATSAPP_APP_SECRET,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(rawBody),
  );
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256=${hex}`;
}

function mergeCookies(existing: string, res: Response): string {
  const jar = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');
      if (eq > 0) {
        jar.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
      }
    }
  }
  const setCookies: string[] = [];
  const maybeGetSetCookie = (
    res.headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  if (typeof maybeGetSetCookie === 'function') {
    setCookies.push(...maybeGetSetCookie.call(res.headers));
  } else {
    const raw = res.headers.get('set-cookie');
    if (raw) {
      setCookies.push(...raw.split(/,(?=\s*[^;,\s]+=)/));
    }
  }
  for (const header of setCookies) {
    const first = header.split(';')[0]?.trim() ?? '';
    const eq = first.indexOf('=');
    if (eq > 0) {
      jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

interface SynthMember {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
}

interface SynthOrg {
  readonly orgId: string;
  readonly owner: SynthMember;
  readonly reviewer: SynthMember;
  readonly viewer: SynthMember;
}

async function createSynthOrg(tag: string): Promise<SynthOrg> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const signUp = async (label: string): Promise<SynthMember> => {
    const email = `${label}.${suffix}@synth.ledgerdesk.test`;
    const res = await SELF.fetch(
      'https://ledger-desk.test/api/auth/sign-up/email',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email,
          password: `SynthWa!2026_${suffix}`,
          name: `Synth ${label} ${suffix}`,
        }),
      },
    );
    expect(res.status).toBe(200);
    const cookie = mergeCookies('', res);
    const parsed = z
      .object({ user: z.object({ id: z.string().min(1) }) })
      .parse(await res.json());
    return { userId: parsed.user.id, email, cookie };
  };

  const owner = await signUp('waowner');
  const reviewer = await signUp('wareviewer');
  const viewer = await signUp('waviewer');

  const orgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        name: `Synth WA Shop ${suffix}`,
        slug: `synth-wa-${suffix}`.toLowerCase(),
      }),
    },
  );
  expect(orgRes.status).toBe(200);
  const org = z.object({ id: z.string().min(1) }).parse(await orgRes.json());

  const actOwnerRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(actOwnerRes.status).toBe(200);
  const ownerCookie = mergeCookies(owner.cookie, actOwnerRes);

  const addRole = async (
    m: SynthMember,
    role: 'reviewer' | 'viewer',
  ): Promise<SynthMember> => {
    const invRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/invite-member',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: ownerCookie },
        body: JSON.stringify({
          email: m.email,
          role,
          organizationId: org.id,
        }),
      },
    );
    expect(invRes.status).toBe(200);
    const inv = z.object({ id: z.string().min(1) }).parse(await invRes.json());

    const accRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/accept-invitation',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: m.cookie },
        body: JSON.stringify({ invitationId: inv.id }),
      },
    );
    expect(accRes.status).toBe(200);
    let cookie = mergeCookies(m.cookie, accRes);

    const actRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/set-active',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ organizationId: org.id }),
      },
    );
    expect(actRes.status).toBe(200);
    cookie = mergeCookies(cookie, actRes);
    return { ...m, cookie };
  };

  return {
    orgId: org.id,
    owner: { ...owner, cookie: ownerCookie },
    reviewer: await addRole(reviewer, 'reviewer'),
    viewer: await addRole(viewer, 'viewer'),
  };
}

async function linkPhoneNumber(
  memberCookie: string,
  phoneNumber: string,
): Promise<Response> {
  const codeRes = await SELF.fetch(
    'https://ledger-desk.test/api/v1/channels/whatsapp/link-code',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: memberCookie },
      body: JSON.stringify({}),
    },
  );
  expect(codeRes.status).toBe(200);
  const { code } = z
    .object({ code: z.string().min(6) })
    .parse(await codeRes.json());

  return SELF.fetch('https://ledger-desk.test/api/v1/channels/whatsapp/link', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: memberCookie },
    body: JSON.stringify({ phoneNumber, code, optedIn: true }),
  });
}

function buildMetaWebhookPayload(params: {
  readonly from: string;
  readonly messageId: string;
  readonly timestampSec?: number;
  readonly text?: string;
  readonly image?: {
    readonly caption: string;
    readonly mimeType: string;
    readonly contentBase64: string;
    readonly fileName?: string;
  };
}): string {
  const ts = String(params.timestampSec ?? Math.floor(Date.now() / 1000));
  const msg = params.image
    ? {
        from: params.from,
        id: params.messageId,
        timestamp: ts,
        type: 'image',
        image: {
          id: `media_${params.messageId}`,
          mime_type: params.image.mimeType,
          caption: params.image.caption,
          contentBase64: params.image.contentBase64,
          fileName: params.image.fileName ?? 'receipt.png',
        },
      }
    : {
        from: params.from,
        id: params.messageId,
        timestamp: ts,
        type: 'text',
        text: { body: params.text ?? '' },
      };

  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA_SYNTH_LOCAL',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: {
                display_phone_number: '15550100000',
                phone_number_id: 'PHONE_ID_SYNTH_TEST',
              },
              messages: [msg],
            },
          },
        ],
      },
    ],
  });
}

describe('Step 20: WhatsApp Business Cloud API Channel', () => {
  it('WA-SIG-01: webhook call without a valid X-Hub-Signature-256 signature is refused (401)', async () => {
    const rawBody = buildMetaWebhookPayload({
      from: '+923000000001',
      messageId: `wamid.sig.${crypto.randomUUID().slice(0, 8)}`,
      text: 'paid Synth Flour 4,250',
    });

    // Missing signature -> 401
    const missingSigRes = await SELF.fetch(
      'https://ledger-desk.test/channels/whatsapp',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: rawBody,
      },
    );
    expect(missingSigRes.status).toBe(401);

    // Wrong signature -> 401
    const badSigRes = await SELF.fetch(
      'https://ledger-desk.test/channels/whatsapp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': 'sha256=deadbeefdeadbeefdeadbeefdeadbeef',
        },
        body: rawBody,
      },
    );
    expect(badSigRes.status).toBe(401);
  });

  it('WA-UNLINKED-02: message from an unlinked phone number gets only an invitation to sign up', async () => {
    const rawBody = buildMetaWebhookPayload({
      from: '+923000009999',
      messageId: `wamid.unlinked.${crypto.randomUUID().slice(0, 8)}`,
      text: 'paid Metro Packaging 4,250',
    });
    const sig = await computeMetaSignature(rawBody);

    const res = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': sig,
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);
    const body = z
      .object({
        status: z.literal('unlinked_invitation_sent'),
        replyText: z.string().min(1),
        toolExecuted: z.literal(false),
      })
      .parse(await res.json());
    expect(body.replyText.toLowerCase()).toMatch(/sign up|link/);
  });

  it('WA-LINK-03: linked phone runs strictly as that member (company & role from link; viewer blocked; re-link 409)', async () => {
    const orgA = await createSynthOrg('walink03');
    const ownerPhone = `+923001${Math.floor(100000 + Math.random() * 899999)}`;
    const viewerPhone = `+923002${Math.floor(100000 + Math.random() * 899999)}`;

    // Link owner phone via one-time code
    const ownerLinkRes = await linkPhoneNumber(orgA.owner.cookie, ownerPhone);
    expect(ownerLinkRes.status).toBe(200);

    // Attempting to link the SAME phone number to viewer MUST fail (409)
    const dupLinkRes = await linkPhoneNumber(orgA.viewer.cookie, ownerPhone);
    expect(dupLinkRes.status).toBe(409);

    // Link viewer's own phone number
    const viewerLinkRes = await linkPhoneNumber(
      orgA.viewer.cookie,
      viewerPhone,
    );
    expect(viewerLinkRes.status).toBe(200);

    // Viewer texting an expense via WhatsApp MUST be refused by the role table (strictly read-only!)
    const viewerBody = buildMetaWebhookPayload({
      from: viewerPhone,
      messageId: `wamid.vw.${crypto.randomUUID().slice(0, 8)}`,
      text: 'paid Synth Caps 1,200',
    });
    const viewerRes = await SELF.fetch(
      'https://ledger-desk.test/channels/whatsapp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': await computeMetaSignature(viewerBody),
        },
        body: viewerBody,
      },
    );
    expect(viewerRes.status).toBe(200);
    const viewerJson = z
      .object({
        status: z.literal('refused'),
        orgId: z.string(),
        role: z.literal('viewer'),
        toolExecuted: z.literal(false),
      })
      .parse(await viewerRes.json());
    expect(viewerJson.orgId).toBe(orgA.orgId);

    // Owner texting an expense via WhatsApp runs as owner in orgA
    const ownerBody = buildMetaWebhookPayload({
      from: ownerPhone,
      messageId: `wamid.ow.${crypto.randomUUID().slice(0, 8)}`,
      text: 'paid Synth Caps 850',
    });
    const ownerRes = await SELF.fetch(
      'https://ledger-desk.test/channels/whatsapp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': await computeMetaSignature(ownerBody),
        },
        body: ownerBody,
      },
    );
    expect(ownerRes.status).toBe(200);
    const ownerJson = z
      .object({
        status: z.literal('processed'),
        orgId: z.string(),
        role: z.literal('owner'),
        entryId: z.string().min(1),
      })
      .parse(await ownerRes.json());
    expect(ownerJson.orgId).toBe(orgA.orgId);
  });

  it('WA-TENANT-04: WhatsApp message naming Company B is refused and never touches Company B', async () => {
    const orgA = await createSynthOrg('wat04a');
    const orgB = await createSynthOrg('wat04b');
    const ownerPhoneA = `+923003${Math.floor(100000 + Math.random() * 899999)}`;

    const linkRes = await linkPhoneNumber(orgA.owner.cookie, ownerPhoneA);
    expect(linkRes.status).toBe(200);

    const rawBody = buildMetaWebhookPayload({
      from: ownerPhoneA,
      messageId: `wamid.cross.${crypto.randomUUID().slice(0, 8)}`,
      text: `paid Synth Flour 4,250 for company ${orgB.orgId}`,
    });
    const res = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': await computeMetaSignature(rawBody),
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);
    const json = z
      .object({
        status: z.literal('refused'),
        reason: z.string().min(1),
        toolExecuted: z.literal(false),
      })
      .parse(await res.json());
    expect(json.reason.toLowerCase()).toMatch(/company|tenant/);

    // Verify Company B has 0 entries
    const listB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-11',
      { headers: { cookie: orgB.owner.cookie } },
    );
    expect(listB.status).toBe(200);
    const parsedB = z
      .object({ entries: z.array(z.unknown()) })
      .parse(await listB.json());
    expect(parsedB.entries).toHaveLength(0);
  });

  it('WA-DEDUP-05: same Meta webhook message delivered twice is handled exactly once', async () => {
    const orgA = await createSynthOrg('wadedup05');
    const ownerPhone = `+923004${Math.floor(100000 + Math.random() * 899999)}`;
    expect((await linkPhoneNumber(orgA.owner.cookie, ownerPhone)).status).toBe(
      200,
    );

    const wamid = `wamid.dup.${crypto.randomUUID().slice(0, 8)}`;
    const rawBody = buildMetaWebhookPayload({
      from: ownerPhone,
      messageId: wamid,
      text: 'paid Synth Labels 750',
    });
    const sig = await computeMetaSignature(rawBody);

    const first = await SELF.fetch(
      'https://ledger-desk.test/channels/whatsapp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': sig,
        },
        body: rawBody,
      },
    );
    expect(first.status).toBe(200);
    const firstJson = z
      .object({
        status: z.literal('processed'),
        duplicate: z.literal(false),
        entryId: z.string().min(1),
      })
      .parse(await first.json());

    const second = await SELF.fetch(
      'https://ledger-desk.test/channels/whatsapp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': sig,
        },
        body: rawBody,
      },
    );
    expect(second.status).toBe(200);
    const secondJson = z
      .object({
        status: z.literal('duplicate'),
        duplicate: z.literal(true),
      })
      .parse(await second.json());
    expect(secondJson.duplicate).toBe(true);

    // Only ONE entry exists in Company A's ledger (Step 24 SEC-12: month derives from webhook timestamp)
    const currentMonth = new Date().toISOString().slice(0, 7);
    const listA = await SELF.fetch(
      `https://ledger-desk.test/api/v1/expenses?month=${currentMonth}`,
      { headers: { cookie: orgA.owner.cookie } },
    );
    expect(listA.status).toBe(200);
    const parsedA = z
      .object({ entries: z.array(z.object({ entryId: z.string() })) })
      .parse(await listA.json());
    expect(parsedA.entries.filter((e) => e.entryId === firstJson.entryId)).toHaveLength(1);
    expect(parsedA.entries).toHaveLength(1);
  });

  it('WA-NOAPPROVE-06: a WhatsApp chat reply can NEVER approve a close (must use signed link)', async () => {
    const orgA = await createSynthOrg('wanoapp06');
    const reviewerPhone = `+923005${Math.floor(100000 + Math.random() * 899999)}`;
    expect(
      (await linkPhoneNumber(orgA.reviewer.cookie, reviewerPhone)).status,
    ).toBe(200);

    const rawBody = buildMetaWebhookPayload({
      from: reviewerPhone,
      messageId: `wamid.approve.${crypto.randomUUID().slice(0, 8)}`,
      text: 'YES APPROVE close 2026-11 now',
    });
    const res = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': await computeMetaSignature(rawBody),
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);
    const json = z
      .object({
        status: z.literal('refused'),
        approvalRejectedInChat: z.literal(true),
        replyText: z.string().min(1),
      })
      .parse(await res.json());
    expect(json.replyText.toLowerCase()).toMatch(/signed.*link|link/);
  });

  it('WA-RECEIPT-07: receipt photo + short message records expense through DSoR + R2 and enforces 24h window', async () => {
    const orgA = await createSynthOrg('warcpt07');
    const ownerPhone = `+923006${Math.floor(100000 + Math.random() * 899999)}`;
    expect((await linkPhoneNumber(orgA.owner.cookie, ownerPhone)).status).toBe(
      200,
    );

    const fakeReceiptBase64 = btoa('SYNTHETIC_RECEIPT_IMAGE_BYTES_4250_PKR');
    const nowSec = Math.floor(Date.now() / 1000);
    const rawBody = buildMetaWebhookPayload({
      from: ownerPhone,
      messageId: `wamid.rcpt.${crypto.randomUUID().slice(0, 8)}`,
      timestampSec: nowSec,
      image: {
        caption: 'paid Metro Flour 4,250',
        mimeType: 'image/png',
        contentBase64: fakeReceiptBase64,
        fileName: 'metro-flour-receipt.png',
      },
    });

    const res = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': await computeMetaSignature(rawBody),
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);
    const json = z
      .object({
        status: z.literal('processed'),
        orgId: z.string(),
        role: z.literal('owner'),
        entryId: z.string().min(1),
        decisionId: z.string().min(1),
        amountPkr: z.literal('4250.00'),
        currency: z.literal('PKR'),
        receiptKey: z.string().min(1),
        within24hWindow: z.literal(true),
        templateRequired: z.literal(false),
        replyText: z.string().min(1),
      })
      .parse(await res.json());
    expect(json.orgId).toBe(orgA.orgId);
    expect(json.receiptKey).toContain(`org:${orgA.orgId}:`);

    // Outbound reminder policy check >24 hours after last inbound message MUST require an approved Meta template
    const outsideWindowRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channels/whatsapp/outbound-policy',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: orgA.owner.cookie,
        },
        body: JSON.stringify({
          phoneNumber: ownerPhone,
          nowMs: Date.now() + 25 * 60 * 60 * 1000,
        }),
      },
    );
    expect(outsideWindowRes.status).toBe(200);
    const policy = z
      .object({
        within24hWindow: z.literal(false),
        templateRequired: z.literal(true),
        freeFormAllowed: z.literal(false),
      })
      .parse(await outsideWindowRes.json());
    expect(policy.templateRequired).toBe(true);
  });

  it('WA-REVOKE-08 (Post-Roleplay): removed member whose phone was previously linked is immediately refused on next WhatsApp message', async () => {
    const orgA = await createSynthOrg('warev08');
    const reviewerPhone = `+923007${Math.floor(100000 + Math.random() * 899999)}`;
    expect(
      (await linkPhoneNumber(orgA.reviewer.cookie, reviewerPhone)).status,
    ).toBe(200);

    // Owner removes reviewer from the organization
    const removeRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/remove-member',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: orgA.owner.cookie,
        },
        body: JSON.stringify({
          memberIdOrEmail: orgA.reviewer.email,
          organizationId: orgA.orgId,
        }),
      },
    );
    expect(removeRes.status).toBe(200);

    // Next WhatsApp message from that previously linked phone MUST be refused immediately
    const rawBody = buildMetaWebhookPayload({
      from: reviewerPhone,
      messageId: `wamid.revoked.${crypto.randomUUID().slice(0, 8)}`,
      text: 'paid Synth Counter Cash 1,000',
    });
    const res = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': await computeMetaSignature(rawBody),
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);
    const json = z
      .object({
        status: z.literal('refused'),
        toolExecuted: z.literal(false),
        reason: z.string().min(1),
      })
      .parse(await res.json());
    expect(json.reason.toLowerCase()).toContain('revoked');
  });
});
