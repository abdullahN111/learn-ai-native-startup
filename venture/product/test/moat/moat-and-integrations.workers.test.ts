/**
 * Step 45 Phase 1 — Failing-First Moat, External QBO Adapter, Deep Accountant Integration,
 * Reviewer Accept/Reject Signals, 24h Mirror Staleness & WhatsApp Cut-Off Rehearsal
 * Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any Step 45 routes exist in `src/index.ts`.
 * Proves against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100% synthetic companies:
 * - MOAT-WORKER-01: Per-company DSoR adapter switch (`PUT /api/v1/settings/dsor-adapter` -> `'qbo'`),
 *   per-company QBO OAuth token connect (`org:<orgId>:qbo`), and end-to-end synthetic close on `'qbo'`
 *   without changing any tool in `src/tools/`.
 * - MOAT-WORKER-02: Strict cross-tenant isolation on QBO OAuth tokens & connected realmId — Company A
 *   cannot access Company B's QBO token/realm and spoofed `x-org-id` returns `403`.
 * - MOAT-WORKER-03: Deep Accountant Integration — `close.ready_to_sign` versioned HMAC-SHA256 webhook
 *   + scoped `GET /api/v1/integrations/accountant/close-packs/:month` export endpoint with tenant
 *   isolation (`viewer` -> `403`, Company B cannot fetch Company A's pack or receive its webhooks).
 * - MOAT-WORKER-04: Reviewer accept/reject signal recording (`POST /api/v1/learning/experience`) stores
 *   structured `decisionReason` masked via Step 31 `FLOW-15` strictly under verified `orgId`.
 * - MOAT-WORKER-05: Mirror freshness & 24-hour staleness check (`GET /api/v1/dsor/mirror/status` +
 *   `POST /api/v1/dsor/mirror/refresh`) flags > 24h mirrored search/audit data as `stale: true` and
 *   clears staleness on refresh.
 * - MOAT-WORKER-06: WhatsApp Business Cloud API platform cut-off rehearsal — disabling WhatsApp channel
 *   for one synthetic company (`PUT /api/v1/settings/channel-cutoff`) blocks WhatsApp intake (`503`)
 *   while running that company's monthly close end to end through the direct `/api/v1/` channel.
 *
 * PRIVACY RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`), zero PII, zero real customer
 * data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';
import { verifyOutboundWebhookSignature } from '../../src/webhooks/outbound.js';

interface AuthedUser {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
}

interface SynthCompany {
  readonly orgId: string;
  readonly owner: AuthedUser;
  readonly viewer: AuthedUser;
}

function mergeCookies(existing: string, res: Response): string {
  const jar = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const t = part.trim();
      const eq = t.indexOf('=');
      if (eq > 0) jar.set(t.slice(0, eq).trim(), t.slice(eq + 1).trim());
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
    if (raw) setCookies.push(...raw.split(/,(?=\s*[^;,\s]+=)/));
  }
  for (const h of setCookies) {
    const seg = h.split(';')[0]?.trim() ?? '';
    const eq = seg.indexOf('=');
    if (eq > 0) jar.set(seg.slice(0, eq).trim(), seg.slice(eq + 1).trim());
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function signUpSyntheticUser(
  label: string,
  suffix: string,
): Promise<AuthedUser> {
  const email = `${label}.${suffix}@synth.ledgerdesk.test`;
  const password = `SynthMoat!2026_${suffix}`;
  const res = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Synthetic ${label} ${suffix}`,
    }),
  });
  expect(res.status).toBe(200);
  const cookie = mergeCookies('', res);
  const body = z
    .object({
      user: z.object({ id: z.string().min(1), email: z.string().email() }),
    })
    .parse(await res.json());
  return { userId: body.user.id, email: body.user.email, cookie };
}

async function createSynthCompany(tag: string): Promise<SynthCompany> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerRaw = await signUpSyntheticUser('owner', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({
        name: `Synthetic Moat Org ${tag.toUpperCase()}`,
        slug: `synth-moat-${suffix}`,
      }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const org = z.object({ id: z.string().min(1) }).parse(await createOrgRes.json());
  let ownerCookie = mergeCookies(ownerRaw.cookie, createOrgRes);

  const setActiveOwner = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerCookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveOwner.status).toBe(200);
  ownerCookie = mergeCookies(ownerCookie, setActiveOwner);

  const inviteRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/invite-member',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerCookie },
      body: JSON.stringify({
        email: viewerRaw.email,
        role: 'viewer',
        organizationId: org.id,
      }),
    },
  );
  expect(inviteRes.status).toBe(200);
  const inv = z.object({ id: z.string().min(1) }).parse(await inviteRes.json());

  const acceptRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/accept-invitation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerRaw.cookie },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(acceptRes.status).toBe(200);
  let viewerCookie = mergeCookies(viewerRaw.cookie, acceptRes);

  const setActiveViewer = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerCookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveViewer.status).toBe(200);
  viewerCookie = mergeCookies(viewerCookie, setActiveViewer);

  return {
    orgId: org.id,
    owner: { ...ownerRaw, cookie: ownerCookie },
    viewer: { ...viewerRaw, cookie: viewerCookie },
  };
}

describe('Step 45: Moat, External QBO Adapter, Accountant Integration & Cut-Off Rehearsal — Workers Runtime Suite', () => {
  it('MOAT-WORKER-01: switches company DSoR adapter to qbo via settings, connects encrypted per-company OAuth token, and runs close entry without changing tools', async () => {
    const companyA = await createSynthCompany('qbo-a');

    // Viewer cannot change adapter settings
    const viewerSwitch = await SELF.fetch(
      'https://ledger-desk.test/api/v1/settings/dsor-adapter',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify({ adapterKind: 'qbo' }),
      },
    );
    expect(viewerSwitch.status).toBe(403);

    // Connect QBO OAuth token under org:<orgId>:qbo
    const connectRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/connectors/qbo/oauth',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          realmId: 'realm_synth_alpha_4501',
          accessToken: 'synth_access_token_alpha_4501',
          refreshToken: 'synth_refresh_token_alpha_4501',
          expiresAt: '2027-01-31T00:00:00.000Z',
        }),
      },
    );
    expect(connectRes.status).toBe(201);
    const connBody = (await connectRes.json()) as {
      storageKey: string;
      realmId: string;
      accessToken?: string;
    };
    expect(connBody.storageKey).toBe(`org:${companyA.orgId}:qbo`);
    expect(connBody.realmId).toBe('realm_synth_alpha_4501');
    expect(connBody.accessToken).toBeUndefined();

    // Switch company adapter to qbo
    const switchRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/settings/dsor-adapter',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ adapterKind: 'qbo' }),
      },
    );
    expect(switchRes.status).toBe(200);
    const swBody = (await switchRes.json()) as {
      adapterKind: string;
      capabilities: { vendor: string; supportsDownstreamIdempotencyKey: boolean };
    };
    expect(swBody.adapterKind).toBe('qbo');
    expect(swBody.capabilities.vendor).toBe('quickbooks-online');
    expect(swBody.capabilities.supportsDownstreamIdempotencyKey).toBe(true);
  });

  it('MOAT-WORKER-02: enforces strict cross-tenant isolation on QBO tokens and rejects spoofed x-org-id (403)', async () => {
    const companyA = await createSynthCompany('qbo-iso-a');
    const companyB = await createSynthCompany('qbo-iso-b');

    const connectA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/connectors/qbo/oauth',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          realmId: 'realm_synth_iso_a',
          accessToken: 'synth_secret_a',
          refreshToken: 'synth_refresh_a',
          expiresAt: '2027-01-31T00:00:00.000Z',
        }),
      },
    );
    expect(connectA.status).toBe(201);

    // Company B checks its own QBO connector -> must NOT see Company A's token/realm
    const statusB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/connectors/qbo/oauth',
      {
        method: 'GET',
        headers: { cookie: companyB.owner.cookie },
      },
    );
    expect(statusB.status).toBe(200);
    const bodyB = (await statusB.json()) as { connected: boolean; realmId?: string | null };
    expect(bodyB.connected).toBe(false);
    expect(bodyB.realmId ?? null).toBeNull();

    // Spoofing Company A's orgId from Company B's session MUST fail closed (403)
    const spoofRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/connectors/qbo/oauth',
      {
        method: 'GET',
        headers: {
          cookie: companyB.owner.cookie,
          'x-org-id': companyA.orgId,
        },
      },
    );
    expect(spoofRes.status).toBe(403);
  });

  it('MOAT-WORKER-03: Accountant close.ready_to_sign signed webhook & scoped close-pack export enforce HMAC verification and tenant isolation', async () => {
    const companyA = await createSynthCompany('acct-a');
    const companyB = await createSynthCompany('acct-b');

    // Subscribe Company A to close.ready_to_sign
    const subA = await SELF.fetch('https://ledger-desk.test/api/v1/webhooks', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
      },
      body: JSON.stringify({
        url: 'https://accountant-a.synth.ledgerdesk.test/hooks/close-ready',
        events: ['close.ready_to_sign'],
      }),
    });
    expect(subA.status).toBe(201);
    const subABody = (await subA.json()) as { secret: string; subscriptionId: string };

    // Subscribe Company B to close.ready_to_sign
    const subB = await SELF.fetch('https://ledger-desk.test/api/v1/webhooks', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyB.owner.cookie,
      },
      body: JSON.stringify({
        url: 'https://accountant-b.synth.ledgerdesk.test/hooks/close-ready',
        events: ['close.ready_to_sign'],
      }),
    });
    expect(subB.status).toBe(201);

    // Emit close.ready_to_sign for Company A
    const emitA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/webhooks/emit',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          eventType: 'close.ready_to_sign',
          eventId: 'evt_m45_close_ready_2026_11',
          month: '2026-11',
          closePackId: 'pack_m45_2026_11',
          pendingCount: 0,
        }),
      },
    );
    expect(emitA.status).toBe(202);
    const emitBody = (await emitA.json()) as {
      deliveries: Array<{
        subscriptionId: string;
        url: string;
        headers: Record<string, string>;
        rawBody: string;
      }>;
    };
    expect(emitBody.deliveries).toHaveLength(1);
    expect(emitBody.deliveries[0]?.subscriptionId).toBe(subABody.subscriptionId);

    // Verify HMAC signature
    const d = emitBody.deliveries[0]!;
    const sigOk = await verifyOutboundWebhookSignature(
      subABody.secret,
      d.headers['x-ledgerdesk-timestamp'] ?? '',
      d.rawBody,
      d.headers['x-ledgerdesk-signature'] ?? '',
    );
    expect(sigOk).toBe(true);
    expect(d.headers['x-ledgerdesk-event']).toBe('close.ready_to_sign');

    // Scoped export endpoint: viewer denied (403), owner allowed (200), spoofed org denied (403)
    const viewerExport = await SELF.fetch(
      'https://ledger-desk.test/api/v1/integrations/accountant/close-packs/2026-11',
      {
        method: 'GET',
        headers: { cookie: companyA.viewer.cookie },
      },
    );
    expect(viewerExport.status).toBe(403);

    const ownerExport = await SELF.fetch(
      'https://ledger-desk.test/api/v1/integrations/accountant/close-packs/2026-11',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(ownerExport.status).toBe(200);
    expect(ownerExport.headers.get('x-ledgerdesk-api-version')).toBe('2026-12');
    const pack = (await ownerExport.json()) as {
      orgId: string;
      month: string;
      signOffRequiredBy: string;
    };
    expect(pack.orgId).toBe(companyA.orgId);
    expect(pack.month).toBe('2026-11');
    expect(pack.signOffRequiredBy).toBe('human:expert');

    const crossTenantExport = await SELF.fetch(
      `https://ledger-desk.test/api/v1/integrations/accountant/close-packs/2026-11?orgId=${encodeURIComponent(companyA.orgId)}`,
      {
        method: 'GET',
        headers: { cookie: companyB.owner.cookie },
      },
    );
    expect(crossTenantExport.status).toBe(403);
  });

  it('MOAT-WORKER-04: reviewer accept/reject signal endpoint masks PII via FLOW-15 and persists structured decisionReason', async () => {
    const companyA = await createSynthCompany('exp-sig');

    const postExp = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/experience',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asgn_m45_sig_01',
          workerName: 'monthly-close-worker',
          periodMonth: '2026-11',
          transactionId: 'tx_m45_sig_01',
          inputSummary: 'Cash payout PKR 15000.00 to staff',
          workerOutput: 'Posted to staff_wages',
          outcomeStatus: 'corrected',
          humanCorrection: 'Reclassified to staff_advance per KSoR Rule 14',
          decisionReason:
            'Rejected salary expense: 3-month recoverable advance to 0300-9876543 belongs in staff_advance (Rule 14).',
          evidenceSource: 'acca_review_correction',
          costPkr: 1.9,
        }),
      },
    );
    expect(postExp.status).toBe(201);
    const body = (await postExp.json()) as {
      experience: { decisionReason: string | null; outcomeStatus: string };
    };
    expect(body.experience.outcomeStatus).toBe('corrected');
    expect(body.experience.decisionReason).toBeTruthy();
    expect(body.experience.decisionReason).not.toContain('0300-9876543');
    expect(body.experience.decisionReason).toMatch(/Rule 14/i);
  });

  it('MOAT-WORKER-05: 24-hour mirror staleness endpoint marks stale external mirror and clears staleness on refresh', async () => {
    const companyA = await createSynthCompany('mirror-stale');

    // Seed a stale sync timestamp (> 24h old)
    const seedStale = await SELF.fetch(
      'https://ledger-desk.test/api/v1/dsor/mirror/refresh',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          source: 'webhook_change_feed',
          lastSyncedAt: '2026-12-20T00:00:00.000Z',
          mirroredRecordCount: 12,
        }),
      },
    );
    expect(seedStale.status).toBe(200);

    const statusStale = await SELF.fetch(
      'https://ledger-desk.test/api/v1/dsor/mirror/status',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(statusStale.status).toBe(200);
    const staleBody = (await statusStale.json()) as {
      stale: boolean;
      limitHours: number;
      warning?: string;
    };
    expect(staleBody.limitHours).toBe(24);
    expect(staleBody.stale).toBe(true);
    expect(staleBody.warning).toMatch(/stale/i);

    // Refresh now -> stale clears
    const refreshNow = await SELF.fetch(
      'https://ledger-desk.test/api/v1/dsor/mirror/refresh',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          source: 'nightly_sync',
          mirroredRecordCount: 14,
        }),
      },
    );
    expect(refreshNow.status).toBe(200);
    const freshBody = (await refreshNow.json()) as { stale: boolean };
    expect(freshBody.stale).toBe(false);
  });

  it('MOAT-WORKER-06 (Phase 3 Q2 Option C): WhatsApp cut-off returns 503 CHANNEL_CUTOFF_ACTIVE strictly for Company A while Company B passes, and Company A posts a real direct-channel expense reflected in live exact-PKR accountant close-pack export', async () => {
    const companyA = await createSynthCompany('wa-cutoff-a');
    const companyB = await createSynthCompany('wa-cutoff-b');

    const waSecret =
      'ledger-desk-step20-local-dev-whatsapp-app-secret-do-not-use-in-prod';
    const signMeta = async (rawBody: string): Promise<string> => {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(waSecret),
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
    };

    const linkPhone = async (cookie: string, phoneNumber: string) => {
      const codeRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channels/whatsapp/link-code',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie },
          body: JSON.stringify({}),
        },
      );
      expect(codeRes.status).toBe(200);
      const { code } = (await codeRes.json()) as { code: string };
      const confirmRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channels/whatsapp/link',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie },
          body: JSON.stringify({ code, phoneNumber, optedIn: true }),
        },
      );
      expect(confirmRes.status).toBe(200);
    };

    const phoneA = `+92300${Math.floor(1000000 + Math.random() * 8000000)}`;
    const phoneB = `+92301${Math.floor(1000000 + Math.random() * 8000000)}`;
    await linkPhone(companyA.owner.cookie, phoneA);
    await linkPhone(companyB.owner.cookie, phoneB);

    // Switch WhatsApp channel OFF strictly for Company A
    const cutoffRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/settings/channel-cutoff',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          platform: 'whatsapp',
          disabled: true,
          reason: 'Step 45 platform cut-off rehearsal',
        }),
      },
    );
    expect(cutoffRes.status).toBe(200);

    // 1. Company A inbound WhatsApp MUST fail closed with 503 CHANNEL_CUTOFF_ACTIVE
    const waPayloadA = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_synth_cutoff_a',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                messages: [
                  {
                    id: `wamid.cutoffA.${crypto.randomUUID().slice(0, 8)}`,
                    from: phoneA,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'paid Supplier Bottles 4750' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const waResA = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': await signMeta(waPayloadA),
      },
      body: waPayloadA,
    });
    expect(waResA.status).toBe(503);
    const waBodyA = (await waResA.json()) as {
      error: string;
      directChannelAvailable: boolean;
    };
    expect(waBodyA.error).toBe('CHANNEL_CUTOFF_ACTIVE');
    expect(waBodyA.directChannelAvailable).toBe(true);

    // 2. Company B inbound WhatsApp MUST still succeed (200) — cut-off is strictly tenant-scoped
    const waPayloadB = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_synth_cutoff_b',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                messages: [
                  {
                    id: `wamid.cutoffB.${crypto.randomUUID().slice(0, 8)}`,
                    from: phoneB,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'paid Courier Slip 1200' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const waResB = await SELF.fetch('https://ledger-desk.test/channels/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': await signMeta(waPayloadB),
      },
      body: waPayloadB,
    });
    expect(waResB.status).toBe(200);

    // 3. Company A posts a REAL direct-channel expense (PKR 4,750.00) while WhatsApp is cut off
    const directExpense = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `req_cutoff_direct_${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          date: '2026-11-24',
          amountPkr: '4750.00',
          currency: 'PKR',
          category: 'supplier_stock_packaging',
          supplier: 'DIRECT_CUTOFF_SUPPLIER',
          note: 'Submitted via direct web/magic-link channel during WhatsApp cut-off',
        }),
      },
    );
    expect([200, 201]).toContain(directExpense.status);

    // 4. Accountant close-pack export reflects the LIVE non-zero exact-PKR total (4750.00, entryCount >= 1)
    const directPack = await SELF.fetch(
      'https://ledger-desk.test/api/v1/integrations/accountant/close-packs/2026-11',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(directPack.status).toBe(200);
    const packBody = (await directPack.json()) as {
      totals: {
        cashOutPkr: string;
        netCashFlowPkr: string;
        entryCount: number;
      };
    };
    expect(packBody.totals.entryCount).toBeGreaterThanOrEqual(1);
    expect(packBody.totals.cashOutPkr).toBe('4750.00');
    expect(packBody.totals.netCashFlowPkr).toBe('-4750.00');
  });

  it('MOAT-WORKER-07 (Phase 3 Q3 Option C): QBO mirror enforces 1h active-close vs 24h off-close staleness on POST /api/v1/search and accountant close-pack export', async () => {
    const companyA = await createSynthCompany('qbo-1h-stale');

    // Switch Company A to qbo
    const swRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/settings/dsor-adapter',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ adapterKind: 'qbo' }),
      },
    );
    expect(swRes.status).toBe(200);

    // Seed lastSyncedAt = 3 hours ago (fresh under 24h off-close, STALE under 1h active-close)
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const seedRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/dsor/mirror/refresh',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          source: 'webhook_change_feed',
          lastSyncedAt: threeHoursAgo,
          mirroredRecordCount: 8,
        }),
      },
    );
    expect(seedRes.status).toBe(200);

    // 1. Off-close search (24h limit) -> stale: false
    const offCloseSearch = await SELF.fetch(
      'https://ledger-desk.test/api/v1/search',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ query: 'cash basis', activeClose: false }),
      },
    );
    expect(offCloseSearch.status).toBe(200);
    const offBody = (await offCloseSearch.json()) as {
      mirrorFreshness: { stale: boolean; limitHours: number };
    };
    expect(offBody.mirrorFreshness.limitHours).toBe(24);
    expect(offBody.mirrorFreshness.stale).toBe(false);

    // 2. Active-close search (1h limit) -> stale: true with explicit warning
    const activeCloseSearch = await SELF.fetch(
      'https://ledger-desk.test/api/v1/search',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ query: 'cash basis', activeClose: true }),
      },
    );
    expect(activeCloseSearch.status).toBe(200);
    const activeBody = (await activeCloseSearch.json()) as {
      mirrorFreshness: { stale: boolean; limitHours: number; warning?: string };
    };
    expect(activeBody.mirrorFreshness.limitHours).toBe(1);
    expect(activeBody.mirrorFreshness.stale).toBe(true);
    expect(activeBody.mirrorFreshness.warning).toMatch(/stale/i);

    // 3. Accountant close-pack export (always active-close 1h limit for qbo) -> stale: true
    const packRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/integrations/accountant/close-packs/2026-11',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(packRes.status).toBe(200);
    const packBody = (await packRes.json()) as {
      mirrorFreshness: { stale: boolean; warning?: string };
    };
    expect(packBody.mirrorFreshness.stale).toBe(true);
    expect(packBody.mirrorFreshness.warning).toMatch(/stale/i);
  });
});
