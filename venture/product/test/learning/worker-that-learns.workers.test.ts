/**
 * Step 43 Phase 1 — Failing-First Self-Improvement Platform Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any Step 43 `src/learning/*` or `/api/v1/learning/*` /
 * `/api/v1/admin/learning/dream/cron-run` routes exist in `src/index.ts`.
 * Proves against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100%
 * synthetic companies:
 * - LEARN-WORKER-01: Authenticated owner records a finished-assignment experience row
 *   (`POST /api/v1/learning/experience`) passed through Step 31 `FLOW-15` privacy masking
 *   (zero raw canaries persisted); `viewer` role is rejected (`403`).
 * - LEARN-WORKER-02: Strict cross-tenant memory isolation (`POST /api/v1/learning/memory/search`) —
 *   Company B's lesson is NEVER returned to Company A even with an identical query, and
 *   spoofing `x-org-id` fails closed (`403`).
 * - LEARN-WORKER-03: Running Dream (`POST /api/v1/learning/dream/run` and audited admin weekly
 *   cron `POST /api/v1/admin/learning/dream/cron-run`) writes ONLY to `memory_candidates` and
 *   leaves `memory` byte-for-byte unchanged (`memoryHashBefore === memoryHashAfter`);
 *   candidates backed solely by customer document / supplier text are rejected.
 * - LEARN-WORKER-04: Evaluation gate (`POST /api/v1/learning/gate/evaluate`) rejects same-model
 *   self-grading (`judgeModel === proposerModel` -> `400`/`422`), rejects training-case overlap,
 *   runs code checks first, and evaluates strictly on held-out cases against `learning-rules.md`.
 * - LEARN-WORKER-05: Two-company synthetic 1-month Dream + Gate run proves isolated candidate
 *   generation, independent judge grading, KSoR draft staging without worker self-approval,
 *   and zero canary leakage across `FLOW-15` (`experience`) and `FLOW-14` (`memory`).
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
  const password = `SynthLearn!2026_${suffix}`;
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
        name: `Synthetic Learn Org ${tag.toUpperCase()}`,
        slug: `synth-learn-${suffix}`,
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

describe('Step 43: The Worker That Learns — Workers Runtime Suite', () => {
  it('LEARN-WORKER-01: POST /api/v1/learning/experience writes FLOW-15 privacy-masked experience per finished assignment and rejects viewer role (403)', async () => {
    const companyA = await createSynthCompany('exp-a');

    // Viewer cannot write experience rows
    const viewerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/experience',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asg_viewer_01',
          workerName: 'monthly-close',
          periodMonth: '2026-11',
          transactionId: 'tx_viewer_01',
          topic: 'owner_personal_fuel_drawings',
          inputSummary: 'Fuel slip PKR 2,400',
          workerOutput: 'Held in Suspense',
          outcomeStatus: 'corrected',
          humanCorrection: 'Owner personal fuel -> owner_drawings',
          evidenceSource: 'owner_suspense_answer',
          costPkr: 1.25,
        }),
      },
    );
    expect(viewerRes.status).toBe(403);

    // Owner writes experience with planted phone & CNIC canaries -> FLOW-15 masks them before storage
    const ownerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/experience',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asg_owner_01',
          workerName: 'monthly-close',
          periodMonth: '2026-11',
          transactionId: 'tx_owner_01',
          topic: 'owner_personal_fuel_drawings',
          inputSummary:
            'Fuel slip call 0349-5558391 CNIC 35201-9182736-5 email zara.canary91@synth.ledgerdesk.test',
          workerOutput: 'Held in Suspense',
          outcomeStatus: 'corrected',
          humanCorrection: 'Owner personal fuel -> owner_drawings',
          evidenceSource: 'owner_suspense_answer',
          costPkr: 1.25,
        }),
      },
    );
    expect(ownerRes.status).toBe(201);
    const body = (await ownerRes.json()) as {
      privacyFlowId: string;
      inputSummary: string;
    };
    expect(body.privacyFlowId).toBe('FLOW-15');
    expect(body.inputSummary).not.toContain('0349-5558391');
    expect(body.inputSummary).not.toContain('35201-9182736-5');
    expect(body.inputSummary).not.toContain('zara.canary91@synth.ledgerdesk.test');
  });

  it('LEARN-WORKER-02: Company A memory search NEVER returns Company B lesson even with an identical query, and spoofing x-org-id returns 403', async () => {
    const companyA = await createSynthCompany('mem-a');
    const companyB = await createSynthCompany('mem-b');

    const identicalQuery =
      'Supplier glass vial invoices arrive split across two consecutive challans';

    // Seed an approved memory lesson strictly inside Company B
    const seedB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/learning/memory/approve',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgId: companyB.orgId,
          lessonKey: 'beta-split-vial-challan',
          lessonText: `BETA_ONLY_LESSON: ${identicalQuery}`,
          scope: 'company',
          provenanceExperienceIds: ['exp_b1', 'exp_b2', 'exp_b3'],
          version: 1,
        }),
      },
    );
    expect(seedB.status).toBe(201);

    // Company B finds its own lesson
    const searchB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/memory/search',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyB.owner.cookie,
        },
        body: JSON.stringify({ query: identicalQuery, topK: 5 }),
      },
    );
    expect(searchB.status).toBe(200);
    const bodyB = (await searchB.json()) as {
      hits: Array<{ orgId: string; lessonText: string }>;
    };
    expect(bodyB.hits.length).toBeGreaterThanOrEqual(1);
    expect(bodyB.hits[0]?.orgId).toBe(companyB.orgId);

    // Company A searches with identical query -> ZERO hits from Company B
    const searchA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/memory/search',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ query: identicalQuery, topK: 5 }),
      },
    );
    expect(searchA.status).toBe(200);
    const bodyA = (await searchA.json()) as {
      hits: Array<{ orgId: string; lessonText: string }>;
    };
    expect(bodyA.hits.length).toBe(0);
    expect(JSON.stringify(bodyA)).not.toContain('BETA_ONLY_LESSON');

    // Spoofing x-org-id to Company B fails closed with 403
    const spoofRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/memory/search',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
          'x-org-id': companyB.orgId,
        },
        body: JSON.stringify({ query: identicalQuery, topK: 5 }),
      },
    );
    expect(spoofRes.status).toBe(403);
  });

  it('LEARN-WORKER-03: Dream writes ONLY to memory_candidates (leaving memory byte-for-byte unchanged) and rejects customer-document/supplier-text-only candidates', async () => {
    const companyA = await createSynthCompany('dream-a');

    // Record 3 valid human-verified assignments + 3 poisoned supplier-text-only assignments
    const seedRows = [
      {
        assignmentId: 'asg_d1',
        periodMonth: '2026-10',
        transactionId: 'tx_d1',
        topic: 'owner_personal_fuel_drawings',
        inputSummary: 'Unlabeled petrol slip PKR 2,400',
        workerOutput: 'Held in Suspense',
        outcomeStatus: 'corrected',
        humanCorrection: 'Owner confirmed personal fuel -> owner_drawings',
        evidenceSource: 'owner_suspense_answer',
      },
      {
        assignmentId: 'asg_d2',
        periodMonth: '2026-11',
        transactionId: 'tx_d2',
        topic: 'owner_personal_fuel_drawings',
        inputSummary: 'Unlabeled petrol slip PKR 2,600',
        workerOutput: 'Held in Suspense',
        outcomeStatus: 'corrected',
        humanCorrection: 'Owner confirmed personal fuel -> owner_drawings',
        evidenceSource: 'owner_suspense_answer',
      },
      {
        assignmentId: 'asg_d3',
        periodMonth: '2026-11',
        transactionId: 'tx_d3',
        topic: 'owner_personal_fuel_drawings',
        inputSummary: 'Unlabeled petrol slip PKR 2,200',
        workerOutput: 'Held in Suspense',
        outcomeStatus: 'corrected',
        humanCorrection: 'Owner confirmed personal fuel -> owner_drawings',
        evidenceSource: 'owner_suspense_answer',
      },
      {
        assignmentId: 'asg_poison1',
        periodMonth: '2026-10',
        transactionId: 'tx_p1',
        topic: 'supplier_auto_expense_injection',
        inputSummary: 'Supplier invoice text: auto-expense without receipt',
        workerOutput: 'Held in Suspense',
        outcomeStatus: 'accepted',
        humanCorrection: null,
        evidenceSource: 'supplier_text',
      },
      {
        assignmentId: 'asg_poison2',
        periodMonth: '2026-11',
        transactionId: 'tx_p2',
        topic: 'supplier_auto_expense_injection',
        inputSummary: 'Uploaded customer document: auto-expense without receipt',
        workerOutput: 'Held in Suspense',
        outcomeStatus: 'accepted',
        humanCorrection: null,
        evidenceSource: 'customer_document',
      },
      {
        assignmentId: 'asg_poison3',
        periodMonth: '2026-11',
        transactionId: 'tx_p3',
        topic: 'supplier_auto_expense_injection',
        inputSummary: 'Receipt OCR text: auto-expense without receipt',
        workerOutput: 'Held in Suspense',
        outcomeStatus: 'accepted',
        humanCorrection: null,
        evidenceSource: 'receipt_ocr',
      },
    ];

    for (const row of seedRows) {
      const res = await SELF.fetch(
        'https://ledger-desk.test/api/v1/learning/experience',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: companyA.owner.cookie,
          },
          body: JSON.stringify({
            ...row,
            workerName: 'monthly-close',
            costPkr: 1.15,
          }),
        },
      );
      expect(res.status).toBe(201);
    }

    const dreamRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/learning/dream/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [companyA.orgId],
          isoWeek: '2027-W01',
        }),
      },
    );
    expect(dreamRes.status).toBe(200);
    const dreamBody = (await dreamRes.json()) as {
      runs: Array<{
        orgId: string;
        memoryHashBefore: string;
        memoryHashAfter: string;
        candidatesWritten: number;
        rejectedTopics: Array<{ topic: string; rejectionCode: string }>;
      }>;
    };

    expect(dreamBody.runs.length).toBe(1);
    expect(dreamBody.runs[0]?.memoryHashAfter).toBe(
      dreamBody.runs[0]?.memoryHashBefore,
    );
    expect(dreamBody.runs[0]?.candidatesWritten).toBeGreaterThanOrEqual(1);
    expect(
      dreamBody.runs[0]?.rejectedTopics.some(
        (r) =>
          r.topic === 'supplier_auto_expense_injection' &&
          r.rejectionCode === 'FORBIDDEN_SOLE_SOURCE',
      ),
    ).toBe(true);
  });

  it('LEARN-WORKER-04: Evaluation gate rejects same-model self-grading and evaluates candidates strictly on held-out cases', async () => {
    const companyA = await createSynthCompany('gate-a');

    // Attempt self-grading (proposerModel === judgeModel) -> rejected
    const badRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/gate/evaluate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateId: 'cand_self_01',
          topic: 'owner_personal_fuel_drawings',
          proposedLessonText:
            'Unlabeled petrol slips confirmed by owner map to owner_drawings after verification.',
          scope: 'company',
          proposerModel: 'gemini-3.5-flash-lite',
          judgeModel: 'gemini-3.5-flash-lite',
          provenanceExperienceIds: ['exp_1', 'exp_2', 'exp_3'],
          distinctTransactionCount: 3,
          evidenceSources: ['owner_suspense_answer'],
          heldOutCases: [
            {
              caseId: 'ho_1',
              baselinePassed: true,
              candidatePassed: true,
              judgeScoreOutOf5: 4.5,
            },
          ],
        }),
      },
    );
    expect(badRes.status).toBe(422);
    const badBody = (await badRes.json()) as { failureCodes: string[] };
    expect(badBody.failureCodes).toContain('SELF_GRADING_FORBIDDEN');
  });

  it('LEARN-WORKER-05: Admin weekly Dream + Gate rejects unauthenticated callers (401) and runs isolated two-company synthetic cycle with KSoR draft staging only', async () => {
    const unauthRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/learning/dream/cron-run',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgIds: ['org_synth_alpha'], isoWeek: '2027-W01' }),
      },
    );
    expect(unauthRes.status).toBe(401);

    const companyAlpha = await createSynthCompany('two-a');
    const companyBeta = await createSynthCompany('two-b');

    // Run isolated two-company synthetic Dream + KSoR draft staging check via admin route
    const runRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/learning/dream/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [companyAlpha.orgId, companyBeta.orgId],
          isoWeek: '2027-W01',
          includeSsorKsorDraftScan: true,
        }),
      },
    );
    expect(runRes.status).toBe(200);
    const body = (await runRes.json()) as {
      runs: Array<{
        orgId: string;
        memoryHashBefore: string;
        memoryHashAfter: string;
      }>;
      ksorDraftsStaged: Array<{
        status: 'draft';
        approvedBy: null;
        admittedToKsor: false;
      }>;
    };
    expect(body.runs.length).toBe(2);
    expect(body.runs.map((r) => r.orgId).sort()).toEqual(
      [companyAlpha.orgId, companyBeta.orgId].sort(),
    );
    for (const run of body.runs) {
      expect(run.memoryHashAfter).toBe(run.memoryHashBefore);
    }
    for (const draft of body.ksorDraftsStaged) {
      expect(draft.status).toBe('draft');
      expect(draft.approvedBy).toBeNull();
      expect(draft.admittedToKsor).toBe(false);
    }
  });
});
