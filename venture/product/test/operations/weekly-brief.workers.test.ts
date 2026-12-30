/**
 * Step 42 Phase 1 — Failing-First Weekly Metrics Brief Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any Step 42 `src/operations/*` or `/api/v1/operations/weekly-brief*` /
 * `/api/v1/admin/operations/weekly-brief/cron-run` routes exist in `src/index.ts`.
 * Proves against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100%
 * synthetic companies:
 * - OPS-WORKER-01: Authenticated owner generates a zero-PII one-page Monday brief
 *   (`POST /api/v1/operations/weekly-brief/generate`) with biggest mover & threshold alerts;
 *   rejects PII / customer names (`400`) and rejects `viewer` role (`403`).
 * - OPS-WORKER-02: Replay-safe idempotency per `(orgId, isoWeek)` — re-running generation
 *   for the same ISO week returns `duplicate: true` with the exact same `briefId` and zero
 *   duplicate persisted rows; `GET /api/v1/operations/weekly-brief/latest` and list endpoint
 *   return stored zero-PII briefs.
 * - OPS-WORKER-03: Audited service identity Cron run (`POST /api/v1/admin/operations/weekly-brief/cron-run`)
 *   rejects unauthenticated and tenant-cookie callers (`401`/`403`), executes under constant-time
 *   `PLATFORM_ADMIN_SECRET` without founder intervention, is replay-safe per ISO week, and
 *   exposes zero customer names.
 * - OPS-WORKER-04: Strict cross-tenant isolation — Company A's briefs are invisible to Company B
 *   (`0` briefs returned), and spoofing `x-org-id: companyA.orgId` fails closed (`403`).
 *
 * PRIVACY RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`), zero PII, zero real
 * customer data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';

const DEV_PLATFORM_ADMIN_SECRET =
  'ledger-desk-step24-local-dev-platform-admin-secret-32bytes-min';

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
  const password = `SynthOps!2026_${suffix}`;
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
        name: `Synthetic Ops Org ${tag.toUpperCase()}`,
        slug: `synth-ops-${suffix}`,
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

function makeCleanBriefPayload(isoWeek = '2027-W01') {
  return {
    isoWeek,
    generatedAt: '2027-01-04T03:00:00.000Z',
    datasetLabel: 'SYNTHETIC',
    operations: {
      shopsScheduled: 4,
      shopsClosedOnTime: 4,
      openExceptionsCount: 1,
      acceptedJobs: 20,
      correctedJobs: 3,
      avgCostPerClosePkr: 125.96,
      avgAccaReviewMinutes: 25,
    },
    economics: {
      revenuePkr: 14_000,
      totalDirectCostPkr: 3_837.16,
      contribution1Pkr: 10_162.84,
      contribution1MarginPct: 72.59,
      contribution2Pkr: 2_986.84,
    },
    funnel: {
      channel: 'acca_partner_referrals',
      firstContact: 15,
      replied: 5,
      callBooked: 3,
      pilotStarted: 2,
      paying: 0,
      cacPkr: null,
      ltvToCacRatio: null,
    },
    previousWeek: {
      onTimeCloseRatePct: 100,
      openExceptionsCount: 4,
      avgCostPerClosePkr: 140,
      avgAccaReviewMinutes: 30,
      contribution1MarginPct: 68.5,
      newPayingCustomers: 0,
    },
  };
}

describe('Step 42: Founder Operating System — Weekly Metrics Brief Workers Suite', () => {
  it('OPS-WORKER-01: owner generates zero-PII Monday brief with biggest mover & alerts; viewer (403) and PII/customer-name payloads (400) fail closed', async () => {
    const company = await createSynthCompany('gen');

    // Viewer cannot generate weekly briefs (403)
    const viewerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.viewer.cookie,
        },
        body: JSON.stringify(makeCleanBriefPayload('2027-W01')),
      },
    );
    expect(viewerRes.status).toBe(403);

    // Extra customerName field MUST fail closed (400)
    const piiNameRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          ...makeCleanBriefPayload('2027-W01'),
          customerName: 'Secret Shop Name',
        }),
      },
    );
    expect(piiNameRes.status).toBe(400);

    // Embedded Pakistani phone in channel MUST fail closed (400)
    const piiPhoneRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          ...makeCleanBriefPayload('2027-W01'),
          funnel: {
            ...makeCleanBriefPayload('2027-W01').funnel,
            channel: `call_${'0300'}-${'1234567'}`,
          },
        }),
      },
    );
    expect(piiPhoneRes.status).toBe(400);

    // Clean owner generation succeeds
    const okRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify(makeCleanBriefPayload('2027-W01')),
      },
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as {
      briefId: string;
      orgId: string;
      isoWeek: string;
      duplicate: boolean;
      deliveryMode: string;
      biggestMover: { metric: string; direction: string } | null;
      alerts: Array<{ code: string }>;
      markdown: string;
    };
    expect(body.orgId).toBe(company.orgId);
    expect(body.isoWeek).toBe('2027-W01');
    expect(body.duplicate).toBe(false);
    expect(body.deliveryMode).toBe('stored_local_freeze');
    expect(body.biggestMover?.metric).toBe('openExceptionsCount');
    expect(body.biggestMover?.direction).toBe('down');
    expect(body.alerts.map((a) => a.code)).toContain('ZERO_CUSTOMERS_UNPROVEN');
    expect(body.markdown).toContain('2027-W01');
    expect(body.markdown).not.toContain('Synthetic Ops Org');
  }, 60_000);

  it('OPS-WORKER-02: generation is strictly idempotent per (orgId, isoWeek) and readable via /latest and list endpoints', async () => {
    const company = await createSynthCompany('idem');

    const first = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify(makeCleanBriefPayload('2027-W02')),
      },
    );
    expect(first.status).toBe(200);
    const b1 = (await first.json()) as { briefId: string; duplicate: boolean };
    expect(b1.duplicate).toBe(false);

    // Replay exact same ISO week -> returns duplicate: true with identical briefId
    const replay = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify(makeCleanBriefPayload('2027-W02')),
      },
    );
    expect(replay.status).toBe(200);
    const b2 = (await replay.json()) as { briefId: string; duplicate: boolean };
    expect(b2.duplicate).toBe(true);
    expect(b2.briefId).toBe(b1.briefId);

    // GET /latest returns stored brief
    const latestRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/latest',
      {
        method: 'GET',
        headers: { cookie: company.owner.cookie },
      },
    );
    expect(latestRes.status).toBe(200);
    const latest = (await latestRes.json()) as {
      brief: { briefId: string; isoWeek: string } | null;
    };
    expect(latest.brief?.briefId).toBe(b1.briefId);
    expect(latest.brief?.isoWeek).toBe('2027-W02');

    // GET list returns exactly 1 brief (no duplicate rows)
    const listRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief',
      {
        method: 'GET',
        headers: { cookie: company.owner.cookie },
      },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      briefs: Array<{ briefId: string }>;
    };
    expect(listBody.briefs).toHaveLength(1);
    expect(listBody.briefs[0]?.briefId).toBe(b1.briefId);
  }, 60_000);

  it('OPS-WORKER-03: audited service identity Cron endpoint requires PLATFORM_ADMIN_SECRET and runs unattended with idempotent replay', async () => {
    const company = await createSynthCompany('cron');

    // Unauthenticated -> 401/403
    const unauth = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgIds: [company.orgId],
          isoWeek: '2027-W03',
          generatedAt: '2027-01-18T03:00:00.000Z',
        }),
      },
    );
    expect([401, 403]).toContain(unauth.status);

    // Tenant owner cookie without PLATFORM_ADMIN_SECRET -> 401/403
    const tenantBlocked = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          orgIds: [company.orgId],
          isoWeek: '2027-W03',
          generatedAt: '2027-01-18T03:00:00.000Z',
        }),
      },
    );
    expect([401, 403]).toContain(tenantBlocked.status);

    // Valid audited service identity executes unattended and replays idempotently
    const run1 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [company.orgId],
          isoWeek: '2027-W03',
          generatedAt: '2027-01-18T03:00:00.000Z',
        }),
      },
    );
    expect(run1.status).toBe(200);
    const body1 = (await run1.json()) as {
      cronExpression: string;
      processedCount: number;
      results: Array<{ orgId: string; briefId: string; duplicate: boolean }>;
    };
    expect(body1.cronExpression).toBe('0 3 * * 1');
    expect(body1.processedCount).toBe(1);
    expect(body1.results[0]?.orgId).toBe(company.orgId);
    expect(body1.results[0]?.duplicate).toBe(false);

    const run2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [company.orgId],
          isoWeek: '2027-W03',
          generatedAt: '2027-01-18T03:00:00.000Z',
        }),
      },
    );
    expect(run2.status).toBe(200);
    const body2 = (await run2.json()) as {
      results: Array<{ briefId: string; duplicate: boolean }>;
    };
    expect(body2.results[0]?.duplicate).toBe(true);
    expect(body2.results[0]?.briefId).toBe(body1.results[0]?.briefId);
  }, 60_000);

  it('OPS-WORKER-04: cross-tenant isolation prevents Company B from reading Company A briefs even with spoofed x-org-id', async () => {
    const companyA = await createSynthCompany('isoa');
    const companyB = await createSynthCompany('isob');

    const genA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/generate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify(makeCleanBriefPayload('2027-W04')),
      },
    );
    expect(genA.status).toBe(200);

    // Company B reads its own list -> MUST be empty
    const listB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief',
      {
        method: 'GET',
        headers: { cookie: companyB.owner.cookie },
      },
    );
    expect(listB.status).toBe(200);
    const bodyB = (await listB.json()) as { briefs: unknown[] };
    expect(bodyB.briefs).toHaveLength(0);

    // Company B spoofing x-org-id: companyA.orgId -> MUST fail closed (403)
    const spoofRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/operations/weekly-brief/latest',
      {
        method: 'GET',
        headers: {
          cookie: companyB.owner.cookie,
          'x-org-id': companyA.orgId,
        },
      },
    );
    expect(spoofRes.status).toBe(403);
  }, 60_000);

  it('OPS-WORKER-05 (Phase 3 Q1 Option C): unattended Monday Cron auto-hydrates Step 41 DO funnel counts and prior ISO week baseline to compute non-null biggestMover without manual POST', async () => {
    const company = await createSynthCompany('hydrate');

    // 1. Week 5 unattended Cron run -> 0 paying prospects yet
    const w5Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [company.orgId],
          isoWeek: '2027-W05',
          generatedAt: '2027-02-01T03:00:00.000Z',
        }),
      },
    );
    expect(w5Res.status).toBe(200);
    const w5Body = (await w5Res.json()) as {
      results: Array<{
        hydratedFromDo: boolean;
        hydratedFromPriorWeek: boolean;
        summary: { newPayingCustomers: number };
      }>;
    };
    expect(w5Body.results[0]?.hydratedFromDo).toBe(true);
    expect(w5Body.results[0]?.hydratedFromPriorWeek).toBe(false);
    expect(w5Body.results[0]?.summary.newPayingCustomers).toBe(0);

    // 2. Seed 2 Step 41 synthetic prospects in DO and advance both to `paying`
    for (const prospectId of ['CH-SYNTH-HYD1', 'CH-SYNTH-HYD2']) {
      const addRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channel/outreach/prospects',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({
            prospectId,
            experimentId: 'EXP-02',
            channel: 'acca_partner_referrals',
            cohort: 'cold_fresh',
            contactMedium: 'linkedin_dm',
            hasWarmIntroOrOptIn: false,
            segment: 'karachi_small_acca_practice_10_30_smes',
            sizeBand: '10-30_sme_clients',
            language: 'en',
          }),
        },
      );
      expect(addRes.status).toBe(201);

      const patchRes = await SELF.fetch(
        `https://ledger-desk.test/api/v1/channel/outreach/prospects/${prospectId}/status`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({ status: 'paying', optedOut: false }),
        },
      );
      expect(patchRes.status).toBe(200);
    }

    // 3. Week 6 unattended Cron run -> MUST auto-hydrate `newPayingCustomers: 2` from DO
    //    AND auto-hydrate `previousWeek` from stored W05 to produce a real non-null `biggestMover`!
    const w6Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [company.orgId],
          isoWeek: '2027-W06',
          generatedAt: '2027-02-08T03:00:00.000Z',
        }),
      },
    );
    expect(w6Res.status).toBe(200);
    const w6Body = (await w6Res.json()) as {
      results: Array<{
        hydratedFromDo: boolean;
        hydratedFromPriorWeek: boolean;
        summary: { newPayingCustomers: number };
        biggestMover: {
          metric: string;
          previousValue: number;
          currentValue: number;
          delta: number;
          direction: string;
        } | null;
      }>;
    };
    expect(w6Body.results[0]?.hydratedFromDo).toBe(true);
    expect(w6Body.results[0]?.hydratedFromPriorWeek).toBe(true);
    expect(w6Body.results[0]?.summary.newPayingCustomers).toBe(2);
    expect(w6Body.results[0]?.biggestMover?.metric).toBe('newPayingCustomers');
    expect(w6Body.results[0]?.biggestMover?.previousValue).toBe(0);
    expect(w6Body.results[0]?.biggestMover?.currentValue).toBe(2);
    expect(w6Body.results[0]?.biggestMover?.delta).toBe(2);
    expect(w6Body.results[0]?.biggestMover?.direction).toBe('up');
  }, 60_000);
});
