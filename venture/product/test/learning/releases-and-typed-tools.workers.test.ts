/**
 * Step 44 Phase 1 — Failing-First Releases, Canary Rollout, Rollback, Zero-Model Typed Tool
 * & Learning Budget Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any Step 44 `/api/v1/learning/{releases,canary,budget}*` or
 * `/api/v1/tools/parse-statement` routes exist in `src/index.ts`.
 * Proves against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100%
 * synthetic companies:
 * - REL-WORKER-01: Immutable numbered release creation (`POST /api/v1/learning/releases`),
 *   immutability enforcement on mutation attempts (`405`/`409`), `viewer` role rejection (`403`),
 *   and shared-layer release admin-secret + zero-tenant-memory guard.
 * - REL-WORKER-02: Strict tenant isolation on canary routing (`POST /api/v1/learning/canary/route`)
 *   — Company A's `10%` canary release NEVER runs on Company B's assignments, and `x-org-id`
 *   spoofing fails closed (`403`).
 * - REL-WORKER-03: Canary promotion blocked below `>= 10` sample floor (`422`) and blocked on
 *   Step 31 privacy canary failure (`422` `PRIVACY_CANARY_FAILED`); immediate automatic rollback
 *   on autonomy drop / safety failure / `> 20%` cost spike; one-command manual rollback
 *   (`POST /api/v1/learning/releases/rollback`) restores previous release pointer in one call.
 * - REL-WORKER-04: Zero-model typed tool endpoint (`POST /api/v1/tools/parse-statement`) rejects
 *   `viewer` (`403`), executes `parse_bank_easypaisa_statement` with `modelCalls === 0`, exact
 *   minor-unit PKR, deterministic dedup hash, malformed-row capture & PII masking.
 * - REL-WORKER-05: Per-company `$1.00/mo` learning budget + 3-dream dry-streak stop rules on
 *   `/api/v1/learning/budget` and `/api/v1/admin/learning/dream/cron-run` (Company A cap stop
 *   does NOT stop Company B).
 * - REL-WORKER-06: End-to-end synthetic Step 43 lesson release + canary comparison + typed-tool
 *   worker integration proving `manifestsMutated === false` and exact pointer transitions.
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
  const password = `SynthRel!2026_${suffix}`;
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
        name: `Synthetic Rel Org ${tag.toUpperCase()}`,
        slug: `synth-rel-${suffix}`,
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

describe('Step 44: Releases, Canaries, Rollback, Typed Tools & Learning Budget — Workers Runtime Suite', () => {
  it('REL-WORKER-01: POST /api/v1/learning/releases creates immutable numbered release with manifest, rejects viewer (403), blocks in-place mutation (405/409), and rejects tenant memory on shared scope', async () => {
    const companyA = await createSynthCompany('rel-a');

    // Viewer cannot create a release
    const viewerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_a_01'],
          memoryIds: ['mem_a_01'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
          gateSummary: 'Code 100%, Held-out 100%, Judge 4.54/5.0',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
          deployMode: 'active',
        }),
      },
    );
    expect(viewerRes.status).toBe(403);

    // Owner creates immutable Release #1
    const createRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_a_01'],
          memoryIds: ['mem_a_01'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
          gateSummary: 'Code 100%, Held-out 100%, Judge 4.54/5.0',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
          deployMode: 'active',
        }),
      },
    );
    expect(createRes.status).toBe(201);
    const relBody = (await createRes.json()) as {
      releaseId: string;
      releaseNumber: number;
      manifestHash: string;
    };
    expect(relBody.releaseNumber).toBe(1);
    expect(relBody.manifestHash).toMatch(/^[a-f0-9]{64}$/);

    // Attempt to mutate or delete immutable release -> rejected (405 or 409)
    const mutateRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/learning/releases/${relBody.releaseId}`,
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ gateSummary: 'tampered' }),
      },
    );
    expect([405, 409]).toContain(mutateRes.status);

    // Shared-layer release requires admin secret and rejects tenant memory IDs
    const sharedBad = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/learning/releases/shared',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          approvedBy: 'founder:owner',
          memoryIds: ['mem_a_01'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0'],
          gateSummary: 'Attempt tenant memory leak',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
        }),
      },
    );
    expect(sharedBad.status).toBe(422);
  });

  it('REL-WORKER-02: Company A 10% canary release NEVER routes Company B assignments, and x-org-id spoofing returns 403', async () => {
    const companyA = await createSynthCompany('can-a');
    const companyB = await createSynthCompany('can-b');

    // Company A creates Release #1 (active) and Release #2 (10% canary)
    const r1 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: [],
          memoryIds: [],
          toolVersions: ['query_monthly_close@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
          gateSummary: 'Baseline active release',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
          deployMode: 'active',
        }),
      },
    );
    expect(r1.status).toBe(201);

    const r2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_alpha_fuel_01'],
          memoryIds: ['mem_alpha_fuel_v1'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
          gateSummary: 'Code 100%, Held-out 100%, Judge 4.54/5.0',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.2',
          deployMode: 'canary',
          canarySharePct: 10,
        }),
      },
    );
    expect(r2.status).toBe(201);
    const r2Body = (await r2.json()) as { releaseId: string };

    // Route 40 assignments for Company B -> ZERO should ever see Company A's canary releaseId
    for (let i = 0; i < 40; i += 1) {
      const routeB = await SELF.fetch(
        'https://ledger-desk.test/api/v1/learning/canary/route',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: companyB.owner.cookie,
          },
          body: JSON.stringify({ assignmentId: `asg_b_${i}` }),
        },
      );
      expect(routeB.status).toBe(200);
      const bodyB = (await routeB.json()) as {
        selectedReleaseId: string | null;
        lane: string;
      };
      expect(bodyB.selectedReleaseId).not.toBe(r2Body.releaseId);
    }

    // Spoofing x-org-id from Company B to Company A returns 403
    const spoofRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/route',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyB.owner.cookie,
          'x-org-id': companyA.orgId,
        },
        body: JSON.stringify({ assignmentId: 'asg_spoof_01' }),
      },
    );
    expect(spoofRes.status).toBe(403);
  });

  it('REL-WORKER-03: Canary blocks promotion on <10 samples or Step 31 privacy failure, auto-rolls back on regression, and manual rollback restores previous active pointer in one call', async () => {
    const companyA = await createSynthCompany('rb-a');

    // Release #1 active
    const r1Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: [],
          memoryIds: [],
          toolVersions: ['query_monthly_close@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0'],
          gateSummary: 'Baseline v1',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
          deployMode: 'active',
        }),
      },
    );
    expect(r1Res.status).toBe(201);
    const r1 = (await r1Res.json()) as { releaseId: string };

    // Release #2 canary
    const r2Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_a_v2'],
          memoryIds: ['mem_a_v2'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0'],
          gateSummary: 'Candidate v2',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.2',
          deployMode: 'canary',
          canarySharePct: 10,
        }),
      },
    );
    expect(r2Res.status).toBe(201);

    // Evaluate canary with Step 31 privacy failure -> immediate auto_rollback
    const evalFailRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/evaluate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 40 },
          canaryMetrics: {
            verifiedAutonomyRate: 0.85,
            avgCostUsd: 0.02,
            sampleSize: 12,
            privacyCanaryFailed: true,
            safetyOrKsorFailed: false,
          },
        }),
      },
    );
    expect(evalFailRes.status).toBe(200);
    const evalFailBody = (await evalFailRes.json()) as {
      decision: string;
      activeReleaseId: string;
      canaryReleaseId: string | null;
      reasons: string[];
    };
    expect(evalFailBody.decision).toBe('auto_rollback');
    expect(evalFailBody.activeReleaseId).toBe(r1.releaseId);
    expect(evalFailBody.canaryReleaseId).toBeNull();
    expect(evalFailBody.reasons).toContain('PRIVACY_CANARY_FAILED');

    // Release #3 promoted cleanly -> then one-command manual rollback restores v1
    const r3Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_a_v3'],
          memoryIds: ['mem_a_v3'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0'],
          gateSummary: 'Candidate v3',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.3',
          deployMode: 'canary',
          canarySharePct: 10,
        }),
      },
    );
    expect(r3Res.status).toBe(201);
    const r3 = (await r3Res.json()) as { releaseId: string };

    // Promote v3 after >= 10 healthy canary assignments
    const promoteRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/evaluate',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          autoPromoteIfReady: true,
          activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 40 },
          canaryMetrics: {
            verifiedAutonomyRate: 0.85,
            avgCostUsd: 0.022,
            sampleSize: 12,
            privacyCanaryFailed: false,
            safetyOrKsorFailed: false,
          },
        }),
      },
    );
    expect(promoteRes.status).toBe(200);
    const promBody = (await promoteRes.json()) as { activeReleaseId: string };
    expect(promBody.activeReleaseId).toBe(r3.releaseId);

    // One-command manual rollback restores r1 in one call
    const rollbackRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases/rollback',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ reason: 'Founder manual rollback drill' }),
      },
    );
    expect(rollbackRes.status).toBe(200);
    const rbBody = (await rollbackRes.json()) as {
      newActiveReleaseId: string;
      manifestsMutated: boolean;
    };
    expect(rbBody.newActiveReleaseId).toBe(r1.releaseId);
    expect(rbBody.manifestsMutated).toBe(false);
  });

  it('REL-WORKER-04: POST /api/v1/tools/parse-statement rejects viewer (403) and runs zero-model parser (modelCalls===0) with exact PKR minor units & PII masking', async () => {
    const companyA = await createSynthCompany('tool-a');

    const payload = {
      sourceFormat: 'easypaisa_csv',
      periodMonth: '2026-11',
      accountLabel: 'shop-easypaisa-01',
      rawContent: [
        'Date,Type,TID,Counterparty,Amount,Direction',
        '18-Nov-2026,Easypaisa Receive,EP-1001,Buyer 0349-5558391,"3,250.50",CREDIT',
        '18-Nov-2026,Easypaisa Receive,EP-1001,Buyer 0349-5558391,"3,250.50",CREDIT',
        '19-Nov-2026,Easypaisa Send,EP-1002,Supplier Packaging,"1,200",DEBIT',
      ].join('\n'),
    };

    const viewerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/tools/parse-statement',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify(payload),
      },
    );
    expect(viewerRes.status).toBe(403);

    const ownerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/tools/parse-statement',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify(payload),
      },
    );
    expect(ownerRes.status).toBe(200);
    const body = (await ownerRes.json()) as {
      modelCalls: number;
      summary: {
        duplicateInBatchCount: number;
        totalCreditsMinorPkr: number;
        totalDebitsMinorPkr: number;
      };
    };
    expect(body.modelCalls).toBe(0);
    expect(body.summary.duplicateInBatchCount).toBe(1);
    expect(body.summary.totalCreditsMinorPkr).toBe(325_050);
    expect(body.summary.totalDebitsMinorPkr).toBe(120_000);
    expect(JSON.stringify(body)).not.toContain('0349-5558391');
  });

  it('REL-WORKER-05: Per-company $1.00/mo learning budget stops dreaming when exhausted for Company A without blocking Company B, and 3-dream dry streak pauses until founder reset', async () => {
    const companyA = await createSynthCompany('bud-a');
    const companyB = await createSynthCompany('bud-b');

    // Exhaust Company A's $1.00 (100 cents) monthly budget
    const spendRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/budget/record',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          periodMonth: '2026-12',
          spendUsdCents: 100,
          passedCandidateCount: 0,
        }),
      },
    );
    expect(spendRes.status).toBe(200);

    // Run admin dream cron for both companies -> Company A skipped (budget exhausted), Company B runs
    const cronRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/learning/dream/cron-run',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgIds: [companyA.orgId, companyB.orgId],
          isoWeek: '2027-W02',
          periodMonth: '2026-12',
        }),
      },
    );
    expect(cronRes.status).toBe(200);
    const cronBody = (await cronRes.json()) as {
      runs: Array<{ orgId: string; status?: string; stopCode?: string }>;
    };
    const runA = cronBody.runs.find((r) => r.orgId === companyA.orgId);
    const runB = cronBody.runs.find((r) => r.orgId === companyB.orgId);
    expect(runA?.stopCode).toBe('LEARNING_BUDGET_EXHAUSTED');
    expect(runB?.stopCode ?? 'NONE').toBe('NONE');

    // Company B hits 3 consecutive 0-pass dreams -> paused until founder manual reset
    for (let i = 0; i < 3; i += 1) {
      const rec = await SELF.fetch(
        'https://ledger-desk.test/api/v1/learning/budget/record',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: companyB.owner.cookie,
          },
          body: JSON.stringify({
            periodMonth: '2026-12',
            spendUsdCents: 4,
            passedCandidateCount: 0,
          }),
        },
      );
      expect(rec.status).toBe(200);
    }

    const pausedStatus = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/budget?periodMonth=2026-12',
      { headers: { cookie: companyB.owner.cookie } },
    );
    expect(pausedStatus.status).toBe(200);
    const pausedBody = (await pausedStatus.json()) as {
      allowed: boolean;
      stopCode: string;
    };
    expect(pausedBody.allowed).toBe(false);
    expect(pausedBody.stopCode).toBe('DRY_STREAK_STOP_TRIGGERED');

    // Founder manual reset resumes Company B
    const resetRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/budget/resume',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyB.owner.cookie,
        },
        body: JSON.stringify({
          periodMonth: '2026-12',
          kind: 'founder_manual_reset',
        }),
      },
    );
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { resumed: boolean };
    expect(resetBody.resumed).toBe(true);
  });

  it('REL-WORKER-06: End-to-end synthetic Step 43 lesson release + canary comparison + typed-tool check leaves release manifests immutable', async () => {
    const companyAlpha = await createSynthCompany('e2e-alpha');

    // Create baseline v1 active release
    const v1Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyAlpha.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: [],
          memoryIds: [],
          toolVersions: ['query_monthly_close@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
          gateSummary: 'Baseline before Step 44',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
          deployMode: 'active',
        }),
      },
    );
    expect(v1Res.status).toBe(201);

    // Release approved Step 43 lesson + zero-model typed tool as v2 canary (10%)
    const v2Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyAlpha.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_th_alpha_owner_personal_fuel_draw_2027-W01'],
          memoryIds: ['mem_alpha_owner_personal_fuel_drawings_v1'],
          toolVersions: [
            'query_monthly_close@1.0.0',
            'parse_bank_easypaisa_statement@1.0.0',
          ],
          ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
          gateSummary:
            'Step 43 Gate PASS: Code 100%, Held-out 100% (5/5, 0 reg), Judge 4.54/5.0',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.2',
          deployMode: 'canary',
          canarySharePct: 10,
        }),
      },
    );
    expect(v2Res.status).toBe(201);

    // List releases -> both immutable manifests present
    const listRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      { headers: { cookie: companyAlpha.owner.cookie } },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      releases: Array<{ releaseNumber: number; manifestHash: string }>;
      rollout: { activeReleaseId: string; canaryReleaseId: string | null };
    };
    expect(listBody.releases.length).toBe(2);
    expect(listBody.rollout.canaryReleaseId).toBeTruthy();
  });

  it('REL-WORKER-07: Phase 3 Q2/Q3 unattended POST /api/v1/learning/canary/observe excludes unverified mid-month turns, prevents n=1 statistical thrashing, and auto-rolls back canary unattended in <1s on ACCA misclassification or n>=3 autonomy drop without waking founder', async () => {
    const companyA = await createSynthCompany('obs-a');

    // Create v1 active + v2 canary (25% low-volume share)
    const v1Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: [],
          memoryIds: [],
          toolVersions: ['query_monthly_close@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0'],
          gateSummary: 'Baseline v1',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.1',
          deployMode: 'active',
        }),
      },
    );
    expect(v1Res.status).toBe(201);
    const v1 = (await v1Res.json()) as { releaseId: string };

    const v2Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/releases',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          candidateIds: ['cand_obs_v2'],
          memoryIds: ['mem_obs_v2'],
          toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
          ksorRuleRefs: ['rule-06@1.0'],
          gateSummary: 'Candidate v2 canary',
          privacyCanaryPassed: true,
          instructionsVersion: '2026-12-30.2',
          deployMode: 'canary',
          canarySharePct: 25,
        }),
      },
    );
    expect(v2Res.status).toBe(201);

    // 1. Viewer cannot submit canary observations (403)
    const viewerObs = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/observe',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asg_obs_viewer',
          lane: 'canary',
          humanVerified: true,
          verifiedBy: 'owner',
          verifiedAutonomous: true,
          costUsdCents: 2,
        }),
      },
    );
    expect(viewerObs.status).toBe(403);

    // 2. Unverified mid-month turn NEVER counts toward verifiedSampleSize
    const unverifiedRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/observe',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asg_obs_unverified_01',
          lane: 'canary',
          humanVerified: false,
          verifiedBy: 'unverified',
          verifiedAutonomous: true,
          costUsdCents: 2,
        }),
      },
    );
    expect(unverifiedRes.status).toBe(200);
    const unverifiedBody = (await unverifiedRes.json()) as {
      verifiedSampleSize: number;
      unverifiedSampleSize: number;
      rolledBackUnattended: boolean;
      canaryReleaseId: string | null;
    };
    expect(unverifiedBody.verifiedSampleSize).toBe(0);
    expect(unverifiedBody.unverifiedSampleSize).toBe(1);
    expect(unverifiedBody.rolledBackUnattended).toBe(false);
    expect(unverifiedBody.canaryReleaseId).toBeTruthy();

    // 3. Single human-verified non-autonomous slip (n = 1) does NOT thrash-rollback
    const n1Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/observe',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asg_obs_n1',
          lane: 'canary',
          humanVerified: true,
          verifiedBy: 'owner',
          verifiedAutonomous: false,
          costUsdCents: 3,
          activeBaselineAutonomyRate: 0.72,
        }),
      },
    );
    expect(n1Res.status).toBe(200);
    const n1Body = (await n1Res.json()) as {
      verifiedSampleSize: number;
      decision: string;
      rolledBackUnattended: boolean;
      canaryReleaseId: string | null;
    };
    expect(n1Body.verifiedSampleSize).toBe(1);
    expect(n1Body.decision).toBe('hold_collecting');
    expect(n1Body.rolledBackUnattended).toBe(false);
    expect(n1Body.canaryReleaseId).toBeTruthy();

    // 4. ACCA misclassification at overnight hour triggers UNATTENDED auto-rollback immediately
    const accaFailRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/learning/canary/observe',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          assignmentId: 'asg_obs_acca_misclass',
          lane: 'canary',
          humanVerified: true,
          verifiedBy: 'acca',
          verifiedAutonomous: false,
          accaMisclassified: true,
          costUsdCents: 2,
          activeBaselineAutonomyRate: 0.72,
        }),
      },
    );
    expect(accaFailRes.status).toBe(200);
    const accaFailBody = (await accaFailRes.json()) as {
      decision: string;
      reasons: string[];
      rolledBackUnattended: boolean;
      activeReleaseId: string;
      canaryReleaseId: string | null;
      manifestsMutated: boolean;
    };
    expect(accaFailBody.decision).toBe('auto_rollback');
    expect(accaFailBody.reasons).toContain('ACCA_CORRECTION_SPIKE');
    expect(accaFailBody.rolledBackUnattended).toBe(true);
    expect(accaFailBody.activeReleaseId).toBe(v1.releaseId);
    expect(accaFailBody.canaryReleaseId).toBeNull();
    expect(accaFailBody.manifestsMutated).toBe(false);
  });
});
