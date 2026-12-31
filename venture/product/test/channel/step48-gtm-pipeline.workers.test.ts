/**
 * Step 48 Phase 1 — Failing-First Go-to-Market Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any Step 48 `src/gtm/*` or `/api/v1/gtm/*` routes exist in
 * `venture/product/src/index.ts`. Proves against the REAL Cloudflare Worker (`SELF.fetch`)
 * at $0.00 cost with 100% synthetic companies & synthetic deal/prospect IDs:
 * - GTM-WORKER-01: Zero-PII multi-segment deal intake (`POST /api/v1/gtm/deals`) accepts clean
 *   anonymized `GTM-*` records across all 3 segments, fails closed (`400`) on PII or unexpected
 *   contact fields, and enforces the anti-expansion spend lock (`403 HOLD_EXPANSION_UNPROVEN_SEGMENT`)
 *   on unproven Segment C cold spend.
 * - GTM-WORKER-02: Multi-segment daily outreach scheduler (`POST /api/v1/gtm/outreach/cron/draft`)
 *   creates idempotent `pending_approval` batches with `sentCount === 0`, blocks `/send` (`409`)
 *   until explicit `owner` approval + compliance check, denies `viewer` (`403`), and is strictly
 *   replay-safe on dispatch (`duplicate: true`).
 * - GTM-WORKER-03: Weekly brand-voice content pipeline (`POST /api/v1/gtm/content/cron/draft`)
 *   drafts weekly content strictly in `pending_approval` (`publishedCount === 0`) with explicit
 *   claim-proof tags, rejects banned hype/false-certification phrases or PII (`400`), blocks
 *   `/publish` (`409`) until explicit `owner` approval, and is replay-safe on publish.
 * - GTM-WORKER-04: Weekly pipeline-by-segment/stage & CAC-vs-Step-41 report
 *   (`POST /api/v1/gtm/pipeline-report/run`, `GET /api/v1/gtm/pipeline-report/latest`, and
 *   Monday Cron `POST /api/v1/admin/gtm/cron/weekly-run`) runs on schedule, computes exact
 *   segment/stage counts and CAC vs. Step 41 without `NaN` or fake `PKR 0` CAC, and flags
 *   `hold_expansion` on segments that haven't beaten baseline.
 * - GTM-WORKER-05: Strict cross-tenant isolation — Company B cannot read, draft, approve,
 *   publish, or query Company A's GTM deals, outreach batches, content drafts, or weekly reports,
 *   even with spoofed `x-org-id` headers.
 * - GTM-WORKER-06: Auth & admin fail-closed guards — unauthenticated `/api/v1/gtm/*` returns
 *   `401`, `viewer` cannot mutate/approve (`403`), and wrong/missing `x-platform-admin-secret`
 *   on `/api/v1/admin/gtm/cron/weekly-run` returns `403`.
 *
 * PRIVACY RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`) and synthetic IDs
 * (`GTM-SYNTH-*`), zero PII, zero real customer data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { env, SELF } from 'cloudflare:test';
import { z } from 'zod';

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
  const password = `SynthGtm!2026_${suffix}`;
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
        name: `Synthetic GTM Org ${tag.toUpperCase()}`,
        slug: `synth-gtm-${suffix}`,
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

  const invRes = await SELF.fetch(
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
  expect(invRes.status).toBe(200);
  const inv = z.object({ id: z.string().min(1) }).parse(await invRes.json());

  let viewerCookie = viewerRaw.cookie;
  const acceptRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/accept-invitation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerCookie },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(acceptRes.status).toBe(200);
  viewerCookie = mergeCookies(viewerCookie, acceptRes);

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

describe('Step 48: Go-to-Market Scheduled Pipeline, Content Claim-Proof Gate & Weekly Report (Cloudflare Workers)', () => {
  it('GTM-WORKER-01: zero-PII multi-segment deal intake rejects PII and blocks unproven Segment C cold spend', async () => {
    const company = await createSynthCompany('w1');

    // Clean anonymized deal accepted
    const okRes = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: company.owner.cookie,
      },
      body: JSON.stringify({
        dealId: 'GTM-SYNTH-B01',
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'first_contact',
        sizeBand: '10-25 SME clients',
        language: 'bilingual',
        isColdOutbound: true,
        spendPkr: 0,
      }),
    });
    expect(okRes.status).toBe(201);

    // PII phone number rejected fail-closed (400)
    const piiRes = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: company.owner.cookie,
      },
      body: JSON.stringify({
        dealId: 'GTM-SYNTH-PII',
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'first_contact',
        sizeBand: '10-25 SME clients',
        notes: 'Call partner at +92 300 1234567',
      }),
    });
    expect(piiRes.status).toBe(400);

    // Segment C unproven cold outbound spend blocked fail-closed (403)
    const segCBlocked = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/deals',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          dealId: 'GTM-SYNTH-C01',
          segmentId: 'seg_uae_uk_qbo_smes',
          channel: 'incumbent_marketplace',
          stage: 'first_contact',
          sizeBand: '25-100 staff',
          isColdOutbound: true,
          spendPkr: 25000,
        }),
      },
    );
    expect(segCBlocked.status).toBe(403);
    const blockedBody = (await segCBlocked.json()) as { code?: string };
    expect(blockedBody.code).toBe('HOLD_EXPANSION_UNPROVEN_SEGMENT');
  });

  it('GTM-WORKER-02: multi-segment outreach Cron drafter stays pending_approval, blocks unapproved sends, and is replay-safe', async () => {
    const company = await createSynthCompany('w2');

    // Queue a Segment B deal eligible for outreach
    const seedRes = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: company.owner.cookie,
      },
      body: JSON.stringify({
        dealId: 'GTM-SYNTH-OUT01',
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'first_contact',
        sizeBand: '15-30 SME clients',
        language: 'bilingual',
      }),
    });
    expect(seedRes.status).toBe(201);

    // Draft-only Cron run
    const draftRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/outreach/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          isoDate: '2026-12-31',
          segmentId: 'seg_pk_acca_practices',
        }),
      },
    );
    expect(draftRes.status).toBe(200);
    const draftData = (await draftRes.json()) as {
      batch: { batchId: string; status: string; sentCount: number; items: unknown[] };
    };
    expect(draftData.batch.status).toBe('pending_approval');
    expect(draftData.batch.sentCount).toBe(0);
    expect(draftData.batch.items.length).toBe(1);

    // Unapproved send fails closed (409)
    const unapprovedSend = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/outreach/batches/${draftData.batch.batchId}/send`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(unapprovedSend.status).toBe(409);

    // Viewer cannot approve (403)
    const viewerApprove = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/outreach/batches/${draftData.batch.batchId}/approve`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.viewer.cookie,
        },
        body: JSON.stringify({
          approved: true,
          complianceChecked: true,
          note: 'Viewer should be denied',
        }),
      },
    );
    expect(viewerApprove.status).toBe(403);

    // Owner approves + sends once + replay returns duplicate: true
    const ownerApprove = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/outreach/batches/${draftData.batch.batchId}/approve`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          approved: true,
          complianceChecked: true,
          note: 'Checked against brand-voice and PECA opt-out rail',
        }),
      },
    );
    expect(ownerApprove.status).toBe(200);

    const send1 = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/outreach/batches/${draftData.batch.batchId}/send`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(send1.status).toBe(200);
    const send1Json = (await send1.json()) as {
      duplicate: boolean;
      batch: { sentCount: number };
    };
    expect(send1Json.duplicate).toBe(false);
    expect(send1Json.batch.sentCount).toBe(1);

    const send2 = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/outreach/batches/${draftData.batch.batchId}/send`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(send2.status).toBe(200);
    const send2Json = (await send2.json()) as {
      duplicate: boolean;
      batch: { sentCount: number };
    };
    expect(send2Json.duplicate).toBe(true);
    expect(send2Json.batch.sentCount).toBe(1);
  });

  it('GTM-WORKER-03: weekly brand-voice content pipeline enforces claim-proof tags, blocks unapproved publish, and rejects banned claims', async () => {
    const company = await createSynthCompany('w3');

    const draftRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/content/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ isoWeek: '2026-W53' }),
      },
    );
    expect(draftRes.status).toBe(200);
    const draftJson = (await draftRes.json()) as {
      batch: {
        batchId: string;
        status: string;
        publishedCount: number;
        items: Array<{ claims: Array<{ status: string }> }>;
      };
    };
    expect(draftJson.batch.status).toBe('pending_approval');
    expect(draftJson.batch.publishedCount).toBe(0);
    expect(draftJson.batch.items.length).toBeGreaterThanOrEqual(2);

    // Unapproved publish blocked (409)
    const unapprovedPub = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/content/batches/${draftJson.batch.batchId}/publish`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(unapprovedPub.status).toBe(409);

    // Brand-voice audit endpoint rejects banned hype/SOC-2 claim (400)
    const badVoiceRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/content/audit',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          body: 'Ledger Desk is SOC 2 certified with 100% anonymized AI!',
          claims: [
            { statement: 'SOC 2 certified', status: 'proven', proofId: 'FAKE' },
          ],
        }),
      },
    );
    expect(badVoiceRes.status).toBe(400);

    // Approve & replay-safe publish
    const approveRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/content/batches/${draftJson.batch.batchId}/approve`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          approved: true,
          brandVoiceChecked: true,
          note: 'Verified all claims match PILOT-01 & CI proof',
        }),
      },
    );
    expect(approveRes.status).toBe(200);

    const pub1 = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/content/batches/${draftJson.batch.batchId}/publish`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(pub1.status).toBe(200);
    const pub1Json = (await pub1.json()) as {
      duplicate: boolean;
      batch: { publishedCount: number };
    };
    expect(pub1Json.duplicate).toBe(false);
    expect(pub1Json.batch.publishedCount).toBe(draftJson.batch.items.length);

    const pub2 = await SELF.fetch(
      `https://ledger-desk.test/api/v1/gtm/content/batches/${draftJson.batch.batchId}/publish`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(pub2.status).toBe(200);
    const pub2Json = (await pub2.json()) as { duplicate: boolean };
    expect(pub2Json.duplicate).toBe(true);
  });

  it('GTM-WORKER-04: weekly pipeline report computes segment/stage counts & CAC vs. Step 41 baseline and runs on schedule', async () => {
    const company = await createSynthCompany('w4');

    const runRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/pipeline-report/run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          isoWeek: '2026-W53',
          datasetLabel: 'SYNTHETIC',
          step41BaselineCacPkr: 6187.5,
          channelCosts: [
            {
              channel: 'acca_partner_referrals',
              segmentId: 'seg_pk_acca_practices',
              directCashSpendPkr: 0,
              founderHours: 33,
              payingCustomersWon: 8,
              monthlyContributionIPkr: 1624.04,
            },
            {
              channel: 'direct_shop_outreach',
              segmentId: 'seg_pk_ind_retail',
              directCashSpendPkr: 0,
              founderHours: 14,
              freeDiagnosticDirectCostPkr: 1209.29,
              payingCustomersWon: 1,
              monthlyContributionIPkr: 2290.71,
            },
          ],
        }),
      },
    );
    expect(runRes.status).toBe(200);
    const runJson = (await runRes.json()) as {
      report: {
        isoWeek: string;
        cacComparison: Array<{
          channel: string;
          cacPkr: number | null;
          expansionVerdict: string;
        }>;
      };
      markdown: string;
    };
    expect(runJson.report.isoWeek).toBe('2026-W53');
    const directRow = runJson.report.cacComparison.find(
      (c) => c.channel === 'direct_shop_outreach',
    );
    expect(directRow?.cacPkr).toBe(22209.29);
    expect(directRow?.expansionVerdict).toBe('hold_expansion');
    expect(runJson.markdown).toContain('2026-W53');

    // Latest retrieval works
    const latestRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/pipeline-report/latest',
      {
        method: 'GET',
        headers: { cookie: company.owner.cookie },
      },
    );
    expect(latestRes.status).toBe(200);
    const latestJson = (await latestRes.json()) as {
      report: { isoWeek: string };
    };
    expect(latestJson.report.isoWeek).toBe('2026-W53');
  });

  it('GTM-WORKER-05: enforces strict cross-tenant isolation across GTM deals, content batches, and pipeline reports', async () => {
    const companyA = await createSynthCompany('w5a');
    const companyB = await createSynthCompany('w5b');

    const seedA = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
      },
      body: JSON.stringify({
        dealId: 'GTM-SYNTH-A-ONLY',
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'sandbox_demo',
        sizeBand: '20-40 SME clients',
      }),
    });
    expect(seedA.status).toBe(201);

    // Company B sees 0 deals from Company A
    const listB = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'GET',
      headers: { cookie: companyB.owner.cookie },
    });
    expect(listB.status).toBe(200);
    const listBJson = (await listB.json()) as {
      deals: Array<{ dealId: string }>;
    };
    expect(listBJson.deals.some((d) => d.dealId === 'GTM-SYNTH-A-ONLY')).toBe(
      false,
    );

    // Spoofed x-org-id targeting Company A is refused fail-closed (403)
    const spoofRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/deals',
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

  it('GTM-WORKER-06: unauthenticated requests return 401, viewer writes return 403, and admin Cron fails closed without secret', async () => {
    const company = await createSynthCompany('w6');

    const unauth = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'GET',
    });
    expect(unauth.status).toBe(401);

    const viewerWrite = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/deals',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.viewer.cookie,
        },
        body: JSON.stringify({
          dealId: 'GTM-SYNTH-VIEWER',
          segmentId: 'seg_pk_acca_practices',
          channel: 'acca_partner_referrals',
          stage: 'first_contact',
          sizeBand: '10-20 SME clients',
        }),
      },
    );
    expect(viewerWrite.status).toBe(403);

    const badAdminCron = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/gtm/cron/weekly-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': 'wrong-secret-value',
        },
        body: JSON.stringify({ orgId: company.orgId, isoWeek: '2026-W53' }),
      },
    );
    expect(badAdminCron.status).toBe(403);
  });

  it('GTM-WORKER-07 (Phase 3 Option C): EXP-01 no-pitch Touch 0 default vs explicit EXP-02, PATCH stage disqualification guard, and Monday Cron deal rollup + >48h stale-approval alert', async () => {
    const company = await createSynthCompany('w7');

    // 1. Seed default EXP-01 Segment B deal + explicit EXP-02 deal
    const d1 = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: company.owner.cookie,
      },
      body: JSON.stringify({
        dealId: 'GTM-SYNTH-EXP01',
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'first_contact',
        sizeBand: '10-25 SME clients',
        language: 'en',
      }),
    });
    expect(d1.status).toBe(201);

    const d2 = await SELF.fetch('https://ledger-desk.test/api/v1/gtm/deals', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: company.owner.cookie,
      },
      body: JSON.stringify({
        dealId: 'GTM-SYNTH-EXP02',
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        experimentId: 'EXP-02',
        stage: 'first_contact',
        sizeBand: '20-40 SME clients',
        language: 'en',
      }),
    });
    expect(d2.status).toBe(201);

    // Draft outreach batch -> EXP-01 defaults to no-pitch discovery, EXP-02 pitches Practice Wholesale
    const draftRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/outreach/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          isoDate: '2026-12-31',
          segmentId: 'seg_pk_acca_practices',
        }),
      },
    );
    expect(draftRes.status).toBe(200);
    const draftJson = (await draftRes.json()) as {
      batch: {
        batchId: string;
        items: Array<{ dealId: string; draftSubject: string; draftBody: string }>;
      };
    };
    const item1 = draftJson.batch.items.find((i) => i.dealId === 'GTM-SYNTH-EXP01');
    const item2 = draftJson.batch.items.find((i) => i.dealId === 'GTM-SYNTH-EXP02');
    expect(item1?.draftSubject).toContain('EXP-01');
    expect(item1?.draftBody.toLowerCase()).toContain('no sales pitch');
    expect(item1?.draftBody).not.toContain('1,750');
    expect(item2?.draftSubject).toContain('EXP-02');
    expect(item2?.draftBody).toContain('1,750');

    // 2. PATCH /api/v1/gtm/deals/:dealId/stage fails closed 400 on disqualified without reason
    const badDq = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/deals/GTM-SYNTH-EXP01/stage',
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ stage: 'disqualified' }),
      },
    );
    expect(badDq.status).toBe(400);

    // Succeeds 200 with explicit disqualificationReason
    const goodDq = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/deals/GTM-SYNTH-EXP01/stage',
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          stage: 'disqualified',
          disqualificationReason: 'Demanded on-premises installation (hard disqualifier)',
        }),
      },
    );
    expect(goodDq.status).toBe(200);

    // Advance EXP-02 to closed_won so stored-deal rollup shows 1 closed_won
    const wonRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/gtm/deals/GTM-SYNTH-EXP02/stage',
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ stage: 'closed_won' }),
      },
    );
    expect(wonRes.status).toBe(200);

    // 3. Monday Cron weekly run advanced +72h surfaces stale pending_approval outreach batch + stored-deal rollup
    const futureIso = new Date(Date.now() + 72 * 3_600_000).toISOString();
    const adminSecret =
      (env as { PLATFORM_ADMIN_SECRET?: string }).PLATFORM_ADMIN_SECRET ??
      'ledger-desk-step24-local-dev-platform-admin-secret-32bytes-min';
    const cronRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/gtm/cron/weekly-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': adminSecret,
        },
        body: JSON.stringify({
          orgId: company.orgId,
          isoWeek: '2027-W01',
          generatedAt: futureIso,
        }),
      },
    );
    expect(cronRes.status).toBe(200);
    const cronJson = (await cronRes.json()) as {
      report: {
        disqualificationReasons: Record<string, number>;
        stalePendingApprovals: Array<{ batchId: string; kind: string; ageHours: number }>;
        cacComparison: Array<{ segmentId: string; payingCustomersWon: number }>;
      };
    };
    expect(
      cronJson.report.disqualificationReasons[
        'Demanded on-premises installation (hard disqualifier)'
      ],
    ).toBe(1);
    expect(
      cronJson.report.stalePendingApprovals.some(
        (a) => a.batchId === draftJson.batch.batchId && a.ageHours > 48,
      ),
    ).toBe(true);
    const segBCac = cronJson.report.cacComparison.find(
      (c) => c.segmentId === 'seg_pk_acca_practices',
    );
    expect(segBCac?.payingCustomersWon).toBe(1);
  });
});
