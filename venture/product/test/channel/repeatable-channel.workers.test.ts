/**
 * Step 41 Phase 1 — Failing-First Repeatable Channel Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any Step 41 `src/channel/*` or `/api/v1/channel/*` routes exist in
 * `venture/product/src/index.ts`. Proves against the REAL Cloudflare Worker (`SELF.fetch`)
 * at $0.00 cost with 100% synthetic companies & synthetic prospects:
 * - CHAN-WORKER-01: Zero-PII anonymized tracker ingestion (`POST /api/v1/channel/outreach/prospects`)
 *   accepts clean anonymized `CH-*` records and fails closed (`400`, zero rows persisted) on
 *   unexpected contact keys (`.strict()`), emails, Pakistani/international phone numbers,
 *   CNICs, or `@handles`.
 * - CHAN-WORKER-02: Approval-gated scheduled outreach drafter (`POST /api/v1/channel/outreach/cron/draft`
 *   & `0 4 * * *` Cron integration) drafts due batches in `pending_approval` with `sentCount === 0`
 *   (zero automatic sends), is idempotent on replay for the same date, blocks `/send` (`403`/`409`)
 *   until an authenticated `owner` explicitly approves with compliance attestation, and denies
 *   non-owner roles (`viewer` / `reviewer`) from approving batches.
 * - CHAN-WORKER-03: Replay-safe approved dispatch and HARD max-2-follow-up cap — dispatching an
 *   approved batch advances `followUpCount` once and returns `duplicate: true` on replay without
 *   double-sending; after Follow-up 1 (`1`) and Follow-up 2 (`2`), any 3rd follow-up attempt is
 *   mechanically rejected (`MAX_FOLLOWUPS_EXCEEDED` / never drafted), and opted-out prospects
 *   are permanently excluded from future batches.
 * - CHAN-WORKER-04: Deterministic Funnel & CAC endpoint (`POST /api/v1/channel/funnel/compute`)
 *   returns exact stage conversion rates, biggest drop-off, and CAC at `PKR 1,500 / hr` (handling
 *   `paying = 0` safely as `cacPkr: null`, never `PKR 0` or `NaN`), AND enforces strict tenant
 *   isolation (Company B cannot read, draft, approve, or dispatch Company A's outreach batches,
 *   even with spoofed `x-org-id` headers).
 *
 * PRIVACY RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`) and synthetic prospect IDs
 * (`CH-SYNTH-*`), zero PII, zero real customer data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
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
  const password = `SynthChan!2026_${suffix}`;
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
        name: `Synthetic Channel Org ${tag.toUpperCase()}`,
        slug: `synth-chan-${suffix}`,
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

  // Invite & accept read-only viewer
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

describe('Step 41: Repeatable Channel — Approval-Gated Cron Drafter, Max-2-Follow-Ups & Funnel/CAC Workers Suite', () => {
  it('CHAN-WORKER-01: anonymized tracker accepts clean CH-* prospects and rejects emails, phones, CNICs, @handles, and extra contact fields fail-closed', async () => {
    const company = await createSynthCompany('pii');

    // Clean anonymized prospect succeeds
    const cleanRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          prospectId: 'CH-SYNTH-01',
          experimentId: 'EXP-01',
          channel: 'acca_partner_referrals',
          segment: 'karachi_small_acca_practice_10_30_smes',
          sizeBand: '10-30_sme_clients',
          language: 'bilingual',
          notes: 'Small tax/accounting practice serving retail shops',
        }),
      },
    );
    expect(cleanRes.status).toBe(201);

    // Every PII violation MUST fail closed with 400
    const piiPayloads: ReadonlyArray<Record<string, unknown>> = [
      // Extra unexpected PII key (.strict())
      {
        prospectId: 'CH-SYNTH-BAD1',
        experimentId: 'EXP-01',
        channel: 'acca_partner_referrals',
        segment: 'karachi_acca_practice',
        sizeBand: '10-30_sme_clients',
        language: 'en',
        phoneNumber: '+923001234567',
      },
      // Email embedded in notes
      {
        prospectId: 'CH-SYNTH-BAD2',
        experimentId: 'EXP-01',
        channel: 'acca_partner_referrals',
        segment: 'karachi_acca_practice',
        sizeBand: '10-30_sme_clients',
        language: 'en',
        notes: 'Contact partner@synthfirm.pk for demo',
      },
      // Pakistani mobile number embedded in segment
      {
        prospectId: 'CH-SYNTH-BAD3',
        experimentId: 'EXP-01',
        channel: 'acca_partner_referrals',
        segment: 'karachi_acca 0300-1234567',
        sizeBand: '10-30_sme_clients',
        language: 'en',
      },
      // CNIC embedded in notes
      {
        prospectId: 'CH-SYNTH-BAD4',
        experimentId: 'EXP-01',
        channel: 'acca_partner_referrals',
        segment: 'karachi_acca_practice',
        sizeBand: '10-30_sme_clients',
        language: 'en',
        notes: 'ID 42101-1234567-1',
      },
      // Social handle embedded in notes
      {
        prospectId: 'CH-SYNTH-BAD5',
        experimentId: 'EXP-01',
        channel: 'acca_partner_referrals',
        segment: 'karachi_acca_practice',
        sizeBand: '10-30_sme_clients',
        language: 'en',
        notes: 'DM @karachi_tax_firm on Instagram',
      },
    ];

    for (const bad of piiPayloads) {
      const res = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channel/outreach/prospects',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify(bad),
        },
      );
      expect(res.status).toBe(400);
    }

    // Confirm ONLY the 1 clean prospect was persisted
    const listRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects',
      {
        method: 'GET',
        headers: { cookie: company.owner.cookie },
      },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      prospects: Array<{ prospectId: string }>;
    };
    expect(listBody.prospects.map((p) => p.prospectId)).toEqual(['CH-SYNTH-01']);
  }, 60_000);

  it('CHAN-WORKER-02: scheduled Cron drafter creates pending_approval batch with zero automatic sends, is idempotent, and blocks send until owner approves', async () => {
    const company = await createSynthCompany('gate');

    // Seed 1 clean prospect
    const addRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          prospectId: 'CH-SYNTH-GATE1',
          experimentId: 'EXP-01',
          channel: 'acca_partner_referrals',
          segment: 'karachi_small_acca_practice_10_30_smes',
          sizeBand: '10-30_sme_clients',
          language: 'bilingual',
        }),
      },
    );
    expect(addRes.status).toBe(201);

    // Run scheduled batch drafter (extending 0 4 * * * Cron behavior)
    const draft1 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          isoDate: '2027-01-05',
          channel: 'acca_partner_referrals',
          experimentId: 'EXP-01',
        }),
      },
    );
    expect(draft1.status).toBe(200);
    const batch1 = (await draft1.json()) as {
      batchId: string;
      status: string;
      sentCount: number;
      duplicate: boolean;
      items: Array<{ prospectId: string; touchNumber: number; draftBody: string }>;
    };
    expect(batch1.status).toBe('pending_approval');
    expect(batch1.sentCount).toBe(0);
    expect(batch1.duplicate).toBe(false);
    expect(batch1.items).toHaveLength(1);
    expect(batch1.items[0]?.touchNumber).toBe(0);

    // Replay Cron draft on the exact same date -> idempotent (returns same batchId)
    const draft2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          isoDate: '2027-01-05',
          channel: 'acca_partner_referrals',
          experimentId: 'EXP-01',
        }),
      },
    );
    expect(draft2.status).toBe(200);
    const batch2 = (await draft2.json()) as {
      batchId: string;
      duplicate: boolean;
      sentCount: number;
    };
    expect(batch2.batchId).toBe(batch1.batchId);
    expect(batch2.duplicate).toBe(true);
    expect(batch2.sentCount).toBe(0);

    // Attempting to dispatch BEFORE founder approval MUST fail closed (403/409)
    const unapprovedSend = await SELF.fetch(
      `https://ledger-desk.test/api/v1/channel/outreach/batches/${batch1.batchId}/send`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect([403, 409]).toContain(unapprovedSend.status);

    // Viewer CANNOT approve outreach batches (403)
    const viewerApprove = await SELF.fetch(
      `https://ledger-desk.test/api/v1/channel/outreach/batches/${batch1.batchId}/approve`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.viewer.cookie,
        },
        body: JSON.stringify({
          approved: true,
          complianceChecked: true,
          note: 'Unauthorized viewer attempt',
        }),
      },
    );
    expect(viewerApprove.status).toBe(403);
  }, 60_000);

  it('CHAN-WORKER-03: approved dispatch is replay-safe, enforces hard max-2-follow-up cap (3rd rejected), and excludes opted-out prospects', async () => {
    const company = await createSynthCompany('cap');

    // Add 2 prospects: one completes initial + 2 follow-ups; one opts out
    for (const prospectId of ['CH-SYNTH-CAP1', 'CH-SYNTH-OPT1']) {
      const res = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channel/outreach/prospects',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({
            prospectId,
            experimentId: 'EXP-01',
            channel: 'acca_partner_referrals',
            segment: 'karachi_small_acca_practice_10_30_smes',
            sizeBand: '10-30_sme_clients',
            language: 'en',
          }),
        },
      );
      expect(res.status).toBe(201);
    }

    // Opt out CH-SYNTH-OPT1 immediately
    const optOutRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects/CH-SYNTH-OPT1/status',
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ status: 'opted_out', optedOut: true }),
      },
    );
    expect(optOutRes.status).toBe(200);

    // Helper: draft -> approve -> send for a given date
    async function runCycle(isoDate: string) {
      const draftRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channel/outreach/cron/draft',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({
            isoDate,
            channel: 'acca_partner_referrals',
            experimentId: 'EXP-01',
          }),
        },
      );
      expect(draftRes.status).toBe(200);
      const draft = (await draftRes.json()) as {
        batchId: string;
        items: Array<{ prospectId: string; touchNumber: number }>;
      };

      if (draft.items.length === 0) {
        return { draft, sendBody: null };
      }

      const approveRes = await SELF.fetch(
        `https://ledger-desk.test/api/v1/channel/outreach/batches/${draft.batchId}/approve`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({
            approved: true,
            complianceChecked: true,
            note: `Founder approved batch ${isoDate} after PECA/PTA/WhatsApp review`,
          }),
        },
      );
      expect(approveRes.status).toBe(200);

      const sendRes = await SELF.fetch(
        `https://ledger-desk.test/api/v1/channel/outreach/batches/${draft.batchId}/send`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({ dryRun: true }),
        },
      );
      expect(sendRes.status).toBe(200);
      const sendBody = (await sendRes.json()) as {
        batchId: string;
        sentCount: number;
        duplicate: boolean;
      };
      return { draft, sendBody };
    }

    // Touch 0 (Initial outreach on Day 0) — CH-SYNTH-OPT1 excluded
    const t0 = await runCycle('2027-01-05');
    expect(t0.draft.items.map((i) => i.prospectId)).toEqual(['CH-SYNTH-CAP1']);
    expect(t0.draft.items[0]?.touchNumber).toBe(0);
    expect(t0.sendBody?.sentCount).toBe(1);
    expect(t0.sendBody?.duplicate).toBe(false);

    // Replay /send on already-dispatched batch -> strictly idempotent (no double send)
    const replaySend = await SELF.fetch(
      `https://ledger-desk.test/api/v1/channel/outreach/batches/${t0.draft.batchId}/send`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ dryRun: true }),
      },
    );
    expect(replaySend.status).toBe(200);
    const replayBody = (await replaySend.json()) as {
      sentCount: number;
      duplicate: boolean;
    };
    expect(replayBody.duplicate).toBe(true);
    expect(replayBody.sentCount).toBe(1);

    // Follow-up 1 (Day 4: >= 3 days after initial)
    const t1 = await runCycle('2027-01-09');
    expect(t1.draft.items.map((i) => i.prospectId)).toEqual(['CH-SYNTH-CAP1']);
    expect(t1.draft.items[0]?.touchNumber).toBe(1);
    expect(t1.sendBody?.sentCount).toBe(1);

    // Follow-up 2 (Day 16: >= 7 days after Follow-up 1 — FINAL polite close-out)
    const t2 = await runCycle('2027-01-16');
    expect(t2.draft.items.map((i) => i.prospectId)).toEqual(['CH-SYNTH-CAP1']);
    expect(t2.draft.items[0]?.touchNumber).toBe(2);
    expect(t2.sendBody?.sentCount).toBe(1);

    // Attempt 3rd follow-up (Day 25) -> MUST draft ZERO items (hard max-2-follow-up cap)
    const t3 = await runCycle('2027-01-25');
    expect(t3.draft.items).toHaveLength(0);
  }, 60_000);

  it('CHAN-WORKER-04: funnel/CAC endpoint handles paying=0 and synthetic cohorts accurately AND isolates outreach batches across companies', async () => {
    const companyA = await createSynthCompany('isoa');
    const companyB = await createSynthCompany('isob');

    // 1. Funnel/CAC with paying = 0 returns cacPkr: null (never PKR 0 or NaN)
    const zeroRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/funnel/compute',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          channel: 'acca_partner_referrals',
          stages: {
            firstContact: 0,
            replied: 0,
            callBooked: 0,
            pilotStarted: 0,
            paying: 0,
          },
          directCashSpendPkr: 0,
          founderHours: 0,
          founderHourlyRatePkr: 1500,
        }),
      },
    );
    expect(zeroRes.status).toBe(200);
    const zeroBody = (await zeroRes.json()) as {
      cacPkr: number | null;
      cacStatus: string;
      repeatabilityVerdict: string;
    };
    expect(zeroBody.cacPkr).toBeNull();
    expect(zeroBody.cacStatus).toBe('undefined_zero_customers');
    expect(zeroBody.repeatabilityVerdict).toBe('unproven_zero_wins');

    // 2. Funnel/CAC with synthetic partner cohort at PKR 1,500/hr
    const synthRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/funnel/compute',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          channel: 'acca_partner_referrals',
          stages: {
            firstContact: 30,
            replied: 9,
            callBooked: 4,
            pilotStarted: 2,
            paying: 2,
          },
          directCashSpendPkr: 0,
          founderHours: 12,
          founderHourlyRatePkr: 1500,
          monthlyContributionIPkr: 1624.04,
          ltvMonths: 12,
        }),
      },
    );
    expect(synthRes.status).toBe(200);
    const synthBody = (await synthRes.json()) as {
      founderTimeCostPkr: number;
      totalAcquisitionCostPkr: number;
      cacPkr: number | null;
      biggestDrop: { transition: string; droppedCount: number } | null;
    };
    expect(synthBody.founderTimeCostPkr).toBe(18_000);
    expect(synthBody.totalAcquisitionCostPkr).toBe(18_000);
    expect(synthBody.cacPkr).toBe(9_000);
    expect(synthBody.biggestDrop?.transition).toBe('firstContact->replied');
    expect(synthBody.biggestDrop?.droppedCount).toBe(21);

    // 3. Cross-tenant isolation: Company A creates a prospect + draft batch; Company B cannot see or approve it
    const addA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          prospectId: 'CH-SYNTH-ISO-A1',
          experimentId: 'EXP-01',
          channel: 'acca_partner_referrals',
          segment: 'karachi_small_acca_practice_10_30_smes',
          sizeBand: '10-30_sme_clients',
          language: 'en',
        }),
      },
    );
    expect(addA.status).toBe(201);

    const draftA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          isoDate: '2027-01-10',
          channel: 'acca_partner_referrals',
          experimentId: 'EXP-01',
        }),
      },
    );
    expect(draftA.status).toBe(200);
    const batchA = (await draftA.json()) as { batchId: string };

    // Company B lists prospects -> MUST be empty (zero leak from Company A)
    const listB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects',
      { method: 'GET', headers: { cookie: companyB.owner.cookie } },
    );
    expect(listB.status).toBe(200);
    const bodyB = (await listB.json()) as { prospects: unknown[] };
    expect(bodyB.prospects).toHaveLength(0);

    // Company B trying to approve Company A's batch (even with spoofed x-org-id) MUST fail closed
    const spoofApprove = await SELF.fetch(
      `https://ledger-desk.test/api/v1/channel/outreach/batches/${batchA.batchId}/approve`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyB.owner.cookie,
          'x-org-id': companyA.orgId,
        },
        body: JSON.stringify({
          approved: true,
          complianceChecked: true,
          note: 'Cross-tenant spoof attempt',
        }),
      },
    );
    expect([403, 404]).toContain(spoofApprove.status);
  }, 60_000);

  it('CHAN-WORKER-05 (Phase 3 Hardening Q2 & Q3 Option C): blocks unconsented WhatsApp prospects (400), caps daily draft batch at MAX_DAILY_BATCH_SIZE=10, and serves two-tier full-loaded CAC', async () => {
    const company = await createSynthCompany('p3');

    // 1. Q3 Option C: warm_intro_whatsapp without hasWarmIntroOrOptIn=true MUST fail closed (400)
    const badWa = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/prospects',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          prospectId: 'CH-SYNTH-BADWA',
          experimentId: 'EXP-01',
          channel: 'acca_partner_referrals',
          cohort: 'cold_fresh',
          contactMedium: 'warm_intro_whatsapp',
          hasWarmIntroOrOptIn: false,
          segment: 'karachi_small_acca_practice_10_30_smes',
          sizeBand: '10-30_sme_clients',
          language: 'bilingual',
        }),
      },
    );
    expect(badWa.status).toBe(400);

    // 2. Q3 Option C: queue 12 valid prospects -> Cron draft batch MUST cap strictly at 10
    for (let i = 1; i <= 12; i += 1) {
      const id = `CH-SYNTH-B${String(i).padStart(2, '0')}`;
      const res = await SELF.fetch(
        'https://ledger-desk.test/api/v1/channel/outreach/prospects',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: company.owner.cookie,
          },
          body: JSON.stringify({
            prospectId: id,
            experimentId: 'EXP-02',
            channel: 'acca_partner_referrals',
            cohort: i % 2 === 0 ? 'warm_from_exp01' : 'cold_fresh',
            contactMedium: 'linkedin_dm',
            hasWarmIntroOrOptIn: false,
            segment: 'karachi_small_acca_practice_10_30_smes',
            sizeBand: '10-30_sme_clients',
            language: 'en',
          }),
        },
      );
      expect(res.status).toBe(201);
    }

    const cappedDraftRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/outreach/cron/draft',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          isoDate: '2027-01-20',
          channel: 'acca_partner_referrals',
          experimentId: 'EXP-02',
        }),
      },
    );
    expect(cappedDraftRes.status).toBe(200);
    const cappedBody = (await cappedDraftRes.json()) as {
      items: unknown[];
      maxDailyBatchSize: number;
      cappedAtMaxBatchSize: boolean;
      sentCount: number;
    };
    expect(cappedBody.items).toHaveLength(10);
    expect(cappedBody.maxDailyBatchSize).toBe(10);
    expect(cappedBody.cappedAtMaxBatchSize).toBe(true);
    expect(cappedBody.sentCount).toBe(0);

    // 3. Q2 Option C: POST /api/v1/channel/funnel/compute-two-tier cleanly computes 2 partners -> 6 paying shops at 33h full-loaded
    const twoTierRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/channel/funnel/compute-two-tier',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          channel: 'acca_partner_referrals',
          tier1PartnerFirm: {
            firmsContacted: 25,
            firmsReplied: 8,
            firmCallsCompleted: 4,
            partnersCommitted: 2,
          },
          tier2EndShops: {
            shopsIntroduced: 8,
            shopPilotsStarted: 7,
            shopsPaying: 6,
          },
          directCashSpendPkr: 0,
          discoveryHours: 5,
          outreachHours: 8,
          partnerOnboardingHours: 20,
          founderHourlyRatePkr: 1500,
          monthlyContributionIPkr: 1624.04,
          ltvMonths: 12,
        }),
      },
    );
    expect(twoTierRes.status).toBe(200);
    const twoTierBody = (await twoTierRes.json()) as {
      totalFounderHours: number;
      totalAcquisitionCostPkr: number;
      cacPerPayingShopPkr: number | null;
      ltvToCacRatio: number | null;
      paybackMonths: number | null;
      repeatabilityVerdict: string;
    };
    expect(twoTierBody.totalFounderHours).toBe(33);
    expect(twoTierBody.totalAcquisitionCostPkr).toBe(49_500);
    expect(twoTierBody.cacPerPayingShopPkr).toBe(8_250);
    expect(twoTierBody.ltvToCacRatio).toBeCloseTo(2.36, 2);
    expect(twoTierBody.paybackMonths).toBeCloseTo(5.08, 2);
    expect(twoTierBody.repeatabilityVerdict).toBe('watch_low_ltv_cac');
  }, 60_000);
});
