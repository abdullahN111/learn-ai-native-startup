/**
 * Step 29 Phase 1 — Failing-First Workers Pool Test Suite (`venture/product/test/step29-worker-platform.workers.test.ts`).
 *
 * Written BEFORE any Step 29 `src/platform/`, `src/router/`, `src/api/`, `src/webhooks/outbound.ts`,
 * `src/index.ts`, or `008_step29_worker_platform.sql` implementation exists.
 *
 * Proves every founder-locked policy rail from `venture/product/docs/platform-policy.md`:
 * - PLAT-01: Versioned worker registry (`categorizer`, `monthly-close`, `owner-questions`),
 *            immutable version history, suspend/resume/retire lifecycle, suspended/retired refusal,
 *            and hard policy refusal if any definition tries to grant `approve_or_reject_close`.
 * - PLAT-02: Cross-company assignment & memory isolation (Company A memory/state never leaks into Company B).
 * - PLAT-03: AI Gateway model router data-class & fallback enforcement — `personal` and unredacted
 *            `customer-financial` data NEVER fall back to disallowed models (Free Tier or Workers AI),
 *            failing closed (`503 POLICY_FALLBACK_DENIED`); placeholder-redacted `customer-financial`
 *            allows Workers AI when configured; every routed call targets Cloudflare AI Gateway.
 * - PLAT-04: Worker role contracts enforced in code on EVERY tool call and Workflow start
 *            (one test assertion per contract: `categorizer`, `monthly-close`, `owner-questions`,
 *            plus universal autonomous-worker veto on `approve_or_reject_close`).
 * - PLAT-05: Context planner enforces token budget while retaining KSoR rules, attaches one
 *            correlation ID (`corr_...`) per assignment, charges usage per worker & company,
 *            and serves a company-scoped weekly routing report with fallbacks & reasons.
 * - API-01:  Company API keys (`owner`-only creation/revocation, shown once, stored only as hash,
 *            `close:approve` forbidden on `owner` keys per `SEC-02`, cross-company isolation,
 *            role/scope enforcement, viewer redaction, immediate revocation, per-key rate limit `429`).
 * - API-02:  `GET /api/v1/openapi.json` returns valid OpenAPI 3.1 matching `SLICE_A_TOOL_DEFINITIONS`.
 * - HOOK-01: Outbound webhooks (`close.ready`, `close.blocked`, `suspense.pending`) are tenant-scoped,
 *            Web Crypto `HMAC-SHA256` signed, tamper-evident, and idempotent on retried delivery.
 *
 * PRIVACY & COST RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`), zero PII,
 * zero real `PILOT-01` data, `$0.00` (zero live LLM calls).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';
import { SLICE_A_TOOL_DEFINITIONS } from '../src/tools/index.js';

interface AuthedUser {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
}

interface SynthCompanyFixture {
  readonly orgId: string;
  readonly slug: string;
  readonly owner: AuthedUser;
  readonly reviewer: AuthedUser;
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
  const password = `SynthS29!2026_${suffix}`;
  const res = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Step29 ${label} ${suffix}`,
    }),
  });
  expect(res.status, `sign-up failed for ${email}`).toBe(200);
  const cookie = mergeCookies('', res);
  const body = z
    .object({
      user: z.object({ id: z.string().min(1), email: z.string().email() }),
    })
    .parse(await res.json());
  return { userId: body.user.id, email: body.user.email, cookie };
}

async function inviteAndAccept(
  owner: AuthedUser,
  orgId: string,
  invitee: AuthedUser,
  role: 'reviewer' | 'viewer',
): Promise<AuthedUser> {
  const inviteRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/invite-member',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        email: invitee.email,
        role,
        organizationId: orgId,
      }),
    },
  );
  expect(inviteRes.status).toBe(200);
  const inv = z.object({ id: z.string().min(1) }).parse(await inviteRes.json());

  const acceptRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/accept-invitation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: invitee.cookie },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(acceptRes.status).toBe(200);
  let cookie = mergeCookies(invitee.cookie, acceptRes);

  const activeRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ organizationId: orgId }),
    },
  );
  expect(activeRes.status).toBe(200);
  cookie = mergeCookies(cookie, activeRes);
  return { ...invitee, cookie };
}

async function createCompanyWithMembers(
  tag: string,
): Promise<SynthCompanyFixture> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const owner = await signUpSyntheticUser('owner', suffix);
  const reviewer0 = await signUpSyntheticUser('reviewer', suffix);
  const viewer0 = await signUpSyntheticUser('viewer', suffix);

  const slug = `synth-s29-${suffix}`.toLowerCase();
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ name: `Synth S29 ${tag}`, slug }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const org = z.object({ id: z.string().min(1) }).parse(await createOrgRes.json());

  const activeOwnerRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(activeOwnerRes.status).toBe(200);
  const ownerAuthed: AuthedUser = {
    ...owner,
    cookie: mergeCookies(owner.cookie, activeOwnerRes),
  };

  const reviewer = await inviteAndAccept(
    ownerAuthed,
    org.id,
    reviewer0,
    'reviewer',
  );
  const viewer = await inviteAndAccept(ownerAuthed, org.id, viewer0, 'viewer');

  return { orgId: org.id, slug, owner: ownerAuthed, reviewer, viewer };
}

async function verifyWebCryptoWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signatureHeader: string,
): Promise<boolean> {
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
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return signatureHeader === `sha256=${expectedHex}`;
}

describe('Step 29: The Worker Platform (Control Plane, Model Router, Governance, Public API & Webhooks)', () => {
  it('PLAT-01: versioned worker registry preserves history, enforces suspend/resume/retire, and blocks autonomous approve_or_reject_close definitions', async () => {
    const companyA = await createCompanyWithMembers('plat01');

    // 1. Default policy workers are registered at v1
    const listRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      workers: Array<{
        workerKey: string;
        version: number;
        status: string;
        allowedTools: string[];
      }>;
    };
    const keys = listBody.workers.map((w) => w.workerKey).sort();
    expect(keys).toEqual(['categorizer', 'monthly-close', 'owner-questions']);
    for (const w of listBody.workers) {
      expect(w.version).toBe(1);
      expect(w.status).toBe('active');
      expect(w.allowedTools).not.toContain('approve_or_reject_close');
    }

    // 2. Attempting to register a worker definition with `approve_or_reject_close` is hard-refused
    const illegalDefRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'rogue-approver',
          instructionsRef: 'ksor:rules-01-20@v1',
          allowedTools: ['approve_or_reject_close'],
          allowedWorkflows: [],
          allowedDataClasses: ['public'],
          defaultActivity: 'close_draft',
          tokenBudget: 4000,
        }),
      },
    );
    expect(illegalDefRes.status).toBe(403);
    const illegalBody = (await illegalDefRes.json()) as { code?: string };
    expect(illegalBody.code).toBe('POLICY_APPROVAL_VETO');

    // 3. Updating `categorizer` publishes v2 while preserving v1 in version history
    const v2Res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'categorizer',
          instructionsRef: 'ksor:rules-01-20@v2-petty-cash-note',
          allowedTools: [
            'record_expense',
            'list_open_questions',
            'list_exceptions',
            'query_monthly_close_summary',
          ],
          allowedWorkflows: [],
          allowedDataClasses: ['public', 'customer-financial'],
          defaultActivity: 'categorize_lines',
          tokenBudget: 6000,
        }),
      },
    );
    expect(v2Res.status).toBe(201);
    const v2Body = (await v2Res.json()) as {
      worker: { workerKey: string; version: number };
      historyCount: number;
    };
    expect(v2Body.worker.version).toBe(2);
    expect(v2Body.historyCount).toBe(2);

    // 4. Suspending `categorizer` blocks new assignments until resumed
    const suspendRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers/categorizer/lifecycle',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ action: 'suspend' }),
      },
    );
    expect(suspendRes.status).toBe(200);

    const blockedAssignRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'categorizer',
          activity: 'categorize_lines',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedTool: 'query_monthly_close_summary',
          inputText: 'Categorize 2026-11 synthetic supplier line SYN-06.',
        }),
      },
    );
    expect(blockedAssignRes.status).toBe(409);
    const blockedAssignBody = (await blockedAssignRes.json()) as {
      code?: string;
    };
    expect(blockedAssignBody.code).toBe('WORKER_SUSPENDED');

    // 5. Resuming `categorizer` allows assignments again (running at v2)
    const resumeRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers/categorizer/lifecycle',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ action: 'resume' }),
      },
    );
    expect(resumeRes.status).toBe(200);

    const okAssignRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'categorizer',
          activity: 'categorize_lines',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedTool: 'query_monthly_close_summary',
          inputText: 'Categorize 2026-11 synthetic supplier line SYN-06.',
        }),
      },
    );
    expect(okAssignRes.status).toBe(200);
    const okAssignBody = (await okAssignRes.json()) as {
      workerVersion: number;
    };
    expect(okAssignBody.workerVersion).toBe(2);

    // 6. Retiring a worker is terminal: cannot assign and cannot resume
    const createTempRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'temp-qa-helper',
          instructionsRef: 'ksor:rules-01-20@v1',
          allowedTools: ['ask_books'],
          allowedWorkflows: [],
          allowedDataClasses: ['public'],
          defaultActivity: 'owner_qa',
          tokenBudget: 4000,
        }),
      },
    );
    expect(createTempRes.status).toBe(201);

    const retireRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers/temp-qa-helper/lifecycle',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ action: 'retire' }),
      },
    );
    expect(retireRes.status).toBe(200);

    const resumeRetiredRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/workers/temp-qa-helper/lifecycle',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ action: 'resume' }),
      },
    );
    expect(resumeRetiredRes.status).toBe(409);
    const resumeRetiredBody = (await resumeRetiredRes.json()) as {
      code?: string;
    };
    expect(resumeRetiredBody.code).toBe('WORKER_RETIRED');
  });

  it('PLAT-02: assignment for Company A never runs on or leaks into Company B worker instance or memory', async () => {
    const companyA = await createCompanyWithMembers('plat02a');
    const companyB = await createCompanyWithMembers('plat02b');

    const secretMarkerA = `COMPANY_A_MEMORY_CANARY_${crypto.randomUUID().slice(0, 8)}`;

    const assignARes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'owner-questions',
          activity: 'owner_qa',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedTool: 'ask_books',
          inputText: 'Summarize November supplier totals.',
          memoryNotes: [secretMarkerA],
        }),
      },
    );
    expect(assignARes.status).toBe(200);
    const assignABody = (await assignARes.json()) as {
      assignmentId: string;
      orgId: string;
      contextPlan: { orgId: string };
      memoryPreview: string[];
    };
    expect(assignABody.orgId).toBe(companyA.orgId);
    expect(assignABody.contextPlan.orgId).toBe(companyA.orgId);
    expect(assignABody.memoryPreview.join(' ')).toContain(secretMarkerA);

    // Company B runs an assignment on the exact same workerKey (`owner-questions`)
    const assignBRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyB.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'owner-questions',
          activity: 'owner_qa',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedTool: 'ask_books',
          inputText: 'What is in our memory?',
        }),
      },
    );
    expect(assignBRes.status).toBe(200);
    const assignBBody = (await assignBRes.json()) as {
      orgId: string;
      contextPlan: { orgId: string };
      memoryPreview: string[];
    };
    expect(assignBBody.orgId).toBe(companyB.orgId);
    expect(assignBBody.contextPlan.orgId).toBe(companyB.orgId);
    expect(JSON.stringify(assignBBody)).not.toContain(secretMarkerA);
    expect(JSON.stringify(assignBBody)).not.toContain(companyA.orgId);

    // Company B cannot fetch Company A's assignment record
    const crossReadRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/platform/assignments/${assignABody.assignmentId}`,
      {
        method: 'GET',
        headers: { cookie: companyB.owner.cookie },
      },
    );
    expect([403, 404]).toContain(crossReadRes.status);
  });

  it('PLAT-03: model router sends all calls through AI Gateway and NEVER falls back to a model disallowed for customer-financial or personal data', async () => {
    const companyA = await createCompanyWithMembers('plat03');

    // 1. Personal data when ALL Paid-Tier allowed models are unavailable MUST fail closed (never fall back to Workers AI or Free Tier)
    const personalDeniedRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'owner-questions',
          activity: 'owner_qa',
          dataClass: 'personal',
          placeholderRedacted: false,
          requestedTool: 'ask_books',
          inputText: 'Owner identity verification check for synthetic test.',
          simulateUnavailableModels: [
            'gemini-3.5-flash-lite',
            'gemini-3-flash-preview',
            'claude-haiku-4-5',
          ],
        }),
      },
    );
    expect(personalDeniedRes.status).toBe(503);
    const personalDeniedBody = (await personalDeniedRes.json()) as {
      code?: string;
      dataClass?: string;
      selectedModel?: string | null;
    };
    expect(personalDeniedBody.code).toBe('POLICY_FALLBACK_DENIED');
    expect(personalDeniedBody.dataClass).toBe('personal');
    expect(personalDeniedBody.selectedModel ?? null).toBeNull();

    // 2. Unredacted customer-financial data when Paid-Tier models are unavailable MUST ALSO fail closed (Workers AI disallowed when placeholderRedacted=false)
    const unredactedFinRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'categorizer',
          activity: 'categorize_lines',
          dataClass: 'customer-financial',
          placeholderRedacted: false,
          requestedTool: 'query_monthly_close_summary',
          inputText: 'Unredacted synthetic statement batch.',
          simulateUnavailableModels: [
            'gemini-3.5-flash-lite',
            'gemini-3-flash-preview',
            'claude-haiku-4-5',
          ],
        }),
      },
    );
    expect(unredactedFinRes.status).toBe(503);
    const unredactedFinBody = (await unredactedFinRes.json()) as {
      code?: string;
    };
    expect(unredactedFinBody.code).toBe('POLICY_FALLBACK_DENIED');

    // 2b. Post-challenge tightened policy proof: even placeholderRedacted=true customer-financial
    // MUST fail closed when Paid-Tier models are unavailable (Workers AI restricted to `public` only until Step 31)
    const redactedFinDeniedRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'categorizer',
          activity: 'categorize_lines',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedTool: 'query_monthly_close_summary',
          inputText: 'Placeholder-redacted financial line still blocked from Workers AI until Step 31.',
          simulateUnavailableModels: [
            'gemini-3.5-flash-lite',
            'gemini-3-flash-preview',
            'claude-haiku-4-5',
          ],
        }),
      },
    );
    expect(redactedFinDeniedRes.status).toBe(503);
    const redactedFinDeniedBody = (await redactedFinDeniedRes.json()) as {
      code?: string;
    };
    expect(redactedFinDeniedBody.code).toBe('POLICY_FALLBACK_DENIED');

    // 3. When primary Paid-Tier model is unavailable, allowed fallback (`gemini-3-flash-preview`) succeeds via Cloudflare AI Gateway
    const allowedFallbackRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'owner-questions',
          activity: 'owner_qa',
          dataClass: 'personal',
          placeholderRedacted: false,
          requestedTool: 'ask_books',
          inputText: 'Allowed Paid-Tier fallback check.',
          simulateUnavailableModels: ['gemini-3.5-flash-lite'],
        }),
      },
    );
    expect(allowedFallbackRes.status).toBe(200);
    const allowedFallbackBody = (await allowedFallbackRes.json()) as {
      routing: {
        selectedModel: string;
        gatewayUrl: string;
        fallbacksAttempted: Array<{ modelId: string; reason: string }>;
      };
    };
    expect(allowedFallbackBody.routing.selectedModel).toBe(
      'gemini-3-flash-preview',
    );
    expect(allowedFallbackBody.routing.gatewayUrl).toMatch(
      /^https:\/\/gateway\.ai\.cloudflare\.com\/v1\//,
    );
    expect(allowedFallbackBody.routing.fallbacksAttempted.length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('PLAT-04: worker role contracts are enforced in code on every tool call and Workflow start (one check per contract + universal approve_or_reject_close veto)', async () => {
    const companyA = await createCompanyWithMembers('plat04');

    const forbiddenCases: Array<{
      label: string;
      workerKey: string;
      activity: string;
      dataClass: string;
      requestedTool?: string;
      requestedWorkflow?: string;
    }> = [
      {
        label: 'categorizer cannot start_close',
        workerKey: 'categorizer',
        activity: 'categorize_lines',
        dataClass: 'customer-financial',
        requestedTool: 'start_close',
      },
      {
        label: 'categorizer cannot start MonthlyCloseWorkflow',
        workerKey: 'categorizer',
        activity: 'categorize_lines',
        dataClass: 'customer-financial',
        requestedWorkflow: 'MonthlyCloseWorkflow',
      },
      {
        label: 'categorizer cannot approve_or_reject_close',
        workerKey: 'categorizer',
        activity: 'categorize_lines',
        dataClass: 'customer-financial',
        requestedTool: 'approve_or_reject_close',
      },
      {
        label: 'monthly-close cannot record_expense',
        workerKey: 'monthly-close',
        activity: 'close_draft',
        dataClass: 'customer-financial',
        requestedTool: 'record_expense',
      },
      {
        label: 'monthly-close cannot approve_or_reject_close (ACCA human veto)',
        workerKey: 'monthly-close',
        activity: 'close_draft',
        dataClass: 'customer-financial',
        requestedTool: 'approve_or_reject_close',
      },
      {
        label: 'owner-questions cannot start MonthlyCloseWorkflow',
        workerKey: 'owner-questions',
        activity: 'owner_qa',
        dataClass: 'customer-financial',
        requestedWorkflow: 'MonthlyCloseWorkflow',
      },
      {
        label: 'owner-questions cannot approve_or_reject_close',
        workerKey: 'owner-questions',
        activity: 'owner_qa',
        dataClass: 'customer-financial',
        requestedTool: 'approve_or_reject_close',
      },
      {
        label: 'categorizer cannot process personal data class',
        workerKey: 'categorizer',
        activity: 'categorize_lines',
        dataClass: 'personal',
        requestedTool: 'query_monthly_close_summary',
      },
    ];

    for (const c of forbiddenCases) {
      const res = await SELF.fetch(
        'https://ledger-desk.test/api/v1/platform/assignments',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: companyA.owner.cookie,
          },
          body: JSON.stringify({
            workerKey: c.workerKey,
            activity: c.activity,
            dataClass: c.dataClass,
            placeholderRedacted: true,
            ...(c.requestedTool ? { requestedTool: c.requestedTool } : {}),
            ...(c.requestedWorkflow
              ? { requestedWorkflow: c.requestedWorkflow }
              : {}),
            inputText: `Contract refusal check: ${c.label}`,
          }),
        },
      );
      expect(res.status, c.label).toBe(403);
      const body = (await res.json()) as { code?: string };
      expect(
        body.code === 'ROLE_CONTRACT_DENIED' ||
          body.code === 'DATA_CLASS_DENIED',
        `${c.label} got unexpected code ${body.code}`,
      ).toBe(true);
    }

    // Positive contract check: monthly-close MAY start MonthlyCloseWorkflow
    const allowedWorkflowRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'monthly-close',
          activity: 'close_draft',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedWorkflow: 'MonthlyCloseWorkflow',
          inputText: 'Draft monthly close for 2026-11.',
        }),
      },
    );
    expect(allowedWorkflowRes.status).toBe(200);
  });

  it('PLAT-05: context planner enforces token budget, attaches one correlation ID per assignment, charges usage to worker + company, and produces company-scoped weekly routing report', async () => {
    const companyA = await createCompanyWithMembers('plat05a');
    const companyB = await createCompanyWithMembers('plat05b');

    // Generate oversized memory notes (> 6,000 token budget for `categorizer`)
    const oversizedMemories = Array.from(
      { length: 40 },
      (_, idx) => `Synthetic memory note #${idx}: ${'supplier-note '.repeat(90)}`,
    );

    const assignRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          workerKey: 'categorizer',
          activity: 'categorize_lines',
          dataClass: 'customer-financial',
          placeholderRedacted: true,
          requestedTool: 'query_monthly_close_summary',
          inputText: 'Categorize 2026-11 synthetic batch.',
          memoryNotes: oversizedMemories,
          simulateUnavailableModels: ['gemini-3.5-flash-lite'],
        }),
      },
    );
    expect(assignRes.status).toBe(200);
    const headerCorrId = assignRes.headers.get('x-correlation-id');
    const body = (await assignRes.json()) as {
      correlationId: string;
      contextPlan: {
        tokenBudget: number;
        plannedTokens: number;
        trimmedMemoryCount: number;
        ksorRulesRetained: boolean;
      };
      usageCharged: {
        orgId: string;
        workerKey: string;
        workerVersion: number;
        correlationId: string;
        costUsd: number;
      };
    };

    expect(body.correlationId).toMatch(/^corr_[a-f0-9]{16}$/);
    expect(headerCorrId).toBe(body.correlationId);
    expect(body.contextPlan.tokenBudget).toBe(6000);
    expect(body.contextPlan.plannedTokens).toBeLessThanOrEqual(
      body.contextPlan.tokenBudget,
    );
    expect(body.contextPlan.trimmedMemoryCount).toBeGreaterThan(0);
    expect(body.contextPlan.ksorRulesRetained).toBe(true);
    expect(body.usageCharged.orgId).toBe(companyA.orgId);
    expect(body.usageCharged.workerKey).toBe('categorizer');
    expect(body.usageCharged.correlationId).toBe(body.correlationId);
    expect(body.usageCharged.costUsd).toBeGreaterThanOrEqual(0);

    // Weekly routing report for Company A includes worker/model/activity/dataClass & fallback reason
    const reportARes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/routing-report?days=7',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(reportARes.status).toBe(200);
    const reportA = (await reportARes.json()) as {
      orgId: string;
      totals: { calls: number; fallbackCount: number };
      byWorker: Array<{ workerKey: string; calls: number }>;
      byModel: Array<{ modelId: string; calls: number }>;
      byActivity: Array<{ activity: string; calls: number }>;
      byDataClass: Array<{ dataClass: string; calls: number }>;
      fallbacks: Array<{ correlationId: string; reason: string }>;
    };
    expect(reportA.orgId).toBe(companyA.orgId);
    expect(reportA.totals.calls).toBeGreaterThanOrEqual(1);
    expect(reportA.totals.fallbackCount).toBeGreaterThanOrEqual(1);
    expect(reportA.byWorker.some((r) => r.workerKey === 'categorizer')).toBe(
      true,
    );
    expect(
      reportA.byModel.some((r) => r.modelId === 'gemini-3-flash-preview'),
    ).toBe(true);
    expect(
      reportA.byActivity.some((r) => r.activity === 'categorize_lines'),
    ).toBe(true);
    expect(
      reportA.byDataClass.some((r) => r.dataClass === 'customer-financial'),
    ).toBe(true);
    expect(
      reportA.fallbacks.some(
        (f) => f.correlationId === body.correlationId && f.reason.length > 0,
      ),
    ).toBe(true);

    // Company B's routing report has 0 calls from Company A
    const reportBRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/platform/routing-report?days=7',
      {
        method: 'GET',
        headers: { cookie: companyB.owner.cookie },
      },
    );
    expect(reportBRes.status).toBe(200);
    const reportB = (await reportBRes.json()) as {
      orgId: string;
      totals: { calls: number };
    };
    expect(reportB.orgId).toBe(companyB.orgId);
    expect(reportB.totals.calls).toBe(0);
  });

  it('API-01: company API keys are hashed & shown once, forbid owner close:approve, isolate Company A from B, enforce scopes/viewer redaction/revocation/rate limits', async () => {
    const companyA = await createCompanyWithMembers('api01a');
    const companyB = await createCompanyWithMembers('api01b');

    // 1. Owner cannot mint a key with `close:approve` (SEC-02 parity)
    const illegalScopeRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/api-keys',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          name: 'Illegal Approver Key',
          role: 'owner',
          scopes: ['books:read', 'close:approve'],
        }),
      },
    );
    expect(illegalScopeRes.status).toBe(403);

    // 2. Non-owner (viewer) cannot mint API keys
    const viewerMintRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/api-keys',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify({
          name: 'Viewer Self Mint',
          role: 'viewer',
          scopes: ['books:read'],
        }),
      },
    );
    expect(viewerMintRes.status).toBe(403);

    // 3. Company A owner mints a read-only `viewer` API key with rateLimitPerMinute = 2
    const createKeyRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/api-keys',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          name: 'Accounting Software Pull Key',
          role: 'viewer',
          scopes: ['books:read'],
          rateLimitPerMinute: 2,
        }),
      },
    );
    expect(createKeyRes.status).toBe(201);
    const createdKey = (await createKeyRes.json()) as {
      keyId: string;
      orgId: string;
      keyPrefix: string;
      apiKey: string;
    };
    expect(createdKey.orgId).toBe(companyA.orgId);
    expect(createdKey.apiKey).toMatch(/^ld_live_[A-Za-z0-9_-]{32,}$/);

    // 4. Listing keys NEVER returns plaintext secret or raw hash
    const listKeysRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/api-keys',
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(listKeysRes.status).toBe(200);
    const listKeysText = await listKeysRes.text();
    expect(listKeysText).toContain(createdKey.keyPrefix);
    expect(listKeysText).not.toContain(createdKey.apiKey);

    // 5. Key reads Company A's summary (1st & 2nd calls of 2/min limit) with viewer redaction enforced
    const summaryRes1 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/summary?month=2026-11',
      {
        method: 'GET',
        headers: { authorization: `Bearer ${createdKey.apiKey}` },
      },
    );
    expect(summaryRes1.status).toBe(200);
    const summaryBody1 = (await summaryRes1.json()) as {
      shopCode: string;
      redactedOwnerOnlyLines: boolean;
    };
    expect(summaryBody1.shopCode).toBe(companyA.orgId);
    expect(summaryBody1.redactedOwnerOnlyLines).toBe(true);

    const summaryRes2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/summary?month=2026-11',
      {
        method: 'GET',
        headers: { authorization: `Bearer ${createdKey.apiKey}` },
      },
    );
    expect(summaryRes2.status).toBe(200);

    // 6. Rate limit enforces 429 on 3rd request within the minute window
    const rateLimitedRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/summary?month=2026-11',
      {
        method: 'GET',
        headers: { authorization: `Bearer ${createdKey.apiKey}` },
      },
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get('retry-after')).toBeTruthy();

    // 7. Mint a fresh key (higher limit) to test cross-company isolation, scope refusal & immediate revocation
    const writeCheckKeyRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/api-keys',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          name: 'Read-Only Owner Key',
          role: 'owner',
          scopes: ['books:read'],
          rateLimitPerMinute: 30,
        }),
      },
    );
    expect(writeCheckKeyRes.status).toBe(201);
    const readOnlyOwnerKey = (await writeCheckKeyRes.json()) as {
      keyId: string;
      apiKey: string;
    };

    // Company A key targeting Company B via spoof header fails 403 (zero Company B data)
    const crossHeaderRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/summary?month=2026-11',
      {
        method: 'GET',
        headers: {
          authorization: `Bearer ${readOnlyOwnerKey.apiKey}`,
          'x-org-id': companyB.orgId,
        },
      },
    );
    expect(crossHeaderRes.status).toBe(403);

    // Key lacks `expenses:write` scope -> calling POST /api/v1/expenses is refused 403
    const outOfScopeRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${readOnlyOwnerKey.apiKey}`,
        },
        body: JSON.stringify({
          month: '2026-11',
          date: '2026-11-12',
          supplier: 'SYNTH_SUPPLIER_01',
          category: 'shop_ops',
          amountPkr: '900.00',
          note: 'Scope refusal check',
        }),
      },
    );
    expect(outOfScopeRes.status).toBe(403);

    // Revoking key refuses subsequent requests immediately with 401
    const revokeRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/api-keys/${readOnlyOwnerKey.keyId}`,
      {
        method: 'DELETE',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(revokeRes.status).toBe(200);

    const afterRevokeRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/summary?month=2026-11',
      {
        method: 'GET',
        headers: { authorization: `Bearer ${readOnlyOwnerKey.apiKey}` },
      },
    );
    expect(afterRevokeRes.status).toBe(401);
  });

  it('API-02: GET /api/v1/openapi.json generates valid OpenAPI 3.1 matching the single tool layer', async () => {
    const res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/openapi.json',
      { method: 'GET' },
    );
    expect(res.status).toBe(200);
    const spec = (await res.json()) as {
      openapi: string;
      info: { title: string; version: string };
      paths: Record<string, unknown>;
      components: {
        securitySchemes?: Record<string, unknown>;
        schemas?: Record<string, { type?: string; properties?: Record<string, unknown> }>;
      };
      'x-ledger-desk-tools'?: Array<{
        name: string;
        inputSchema: { type?: string; properties?: Record<string, unknown> };
      }>;
    };

    expect(spec.openapi).toMatch(/^3\.1\./);
    expect(spec.info.title).toContain('Ledger Desk');
    expect(spec.components.securitySchemes?.['bearerAuth']).toBeTruthy();
    expect(spec.paths['/api/v1/books/summary']).toBeTruthy();
    expect(spec.paths['/api/v1/books/ask']).toBeTruthy();
    expect(spec.paths['/api/v1/expenses']).toBeTruthy();
    expect(spec.paths['/api/v1/closes/start']).toBeTruthy();
    expect(spec.paths['/api/v1/api-keys']).toBeTruthy();
    expect(spec.paths['/api/v1/webhooks']).toBeTruthy();

    // Every single Slice A tool definition is reflected in the generated OpenAPI tool schemas
    const toolNamesInSpec = (spec['x-ledger-desk-tools'] ?? []).map(
      (t) => t.name,
    );
    for (const def of SLICE_A_TOOL_DEFINITIONS) {
      expect(
        toolNamesInSpec,
        `openapi.json missing tool schema for ${def.name}`,
      ).toContain(def.name);
    }
  });

  it('HOOK-01: outbound webhooks are tenant-scoped, HMAC-SHA256 signed, tamper-evident, and idempotent on retried delivery', async () => {
    const companyA = await createCompanyWithMembers('hook01a');
    const companyB = await createCompanyWithMembers('hook01b');

    // 1. Company A registers a `close.ready` webhook subscription
    const subRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/webhooks',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          url: 'https://bookkeeping-partner.synth.ledgerdesk.test/hooks/ledger-desk',
          events: ['close.ready', 'close.blocked', 'suspense.pending'],
        }),
      },
    );
    expect(subRes.status).toBe(201);
    const sub = (await subRes.json()) as {
      subscriptionId: string;
      orgId: string;
      secret: string;
    };
    expect(sub.orgId).toBe(companyA.orgId);
    expect(sub.secret).toMatch(/^whsec_[A-Za-z0-9_-]{32,}$/);

    // 2. Company B cannot see Company A's webhook subscription
    const listBRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/webhooks',
      {
        method: 'GET',
        headers: { cookie: companyB.owner.cookie },
      },
    );
    expect(listBRes.status).toBe(200);
    const listB = (await listBRes.json()) as {
      subscriptions: Array<{ subscriptionId: string }>;
    };
    expect(
      listB.subscriptions.some((s) => s.subscriptionId === sub.subscriptionId),
    ).toBe(false);

    // 3. Emit `close.ready` for Company A -> produces HMAC-SHA256 signed delivery
    const eventId = `evt_close_ready_${crypto.randomUUID().slice(0, 12)}`;
    const emitRes1 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/webhooks/emit',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          eventType: 'close.ready',
          eventId,
          month: '2026-11',
          closePackId: 'pack_synth_2026_11',
        }),
      },
    );
    expect(emitRes1.status).toBe(202);
    const emitBody1 = (await emitRes1.json()) as {
      eventId: string;
      deliveries: Array<{
        subscriptionId: string;
        duplicate: boolean;
        actedCount: number;
        headers: {
          'x-ledgerdesk-event-id': string;
          'x-ledgerdesk-event': string;
          'x-ledgerdesk-timestamp': string;
          'x-ledgerdesk-signature': string;
        };
        rawBody: string;
      }>;
    };
    expect(emitBody1.deliveries.length).toBe(1);
    const delivery1 = emitBody1.deliveries[0]!;
    expect(delivery1.subscriptionId).toBe(sub.subscriptionId);
    expect(delivery1.duplicate).toBe(false);
    expect(delivery1.actedCount).toBe(1);
    expect(delivery1.headers['x-ledgerdesk-event-id']).toBe(eventId);
    expect(delivery1.headers['x-ledgerdesk-event']).toBe('close.ready');

    // Verify authentic Web Crypto HMAC-SHA256 signature & reject tampered body
    const validSig = await verifyWebCryptoWebhookSignature(
      sub.secret,
      delivery1.headers['x-ledgerdesk-timestamp'],
      delivery1.rawBody,
      delivery1.headers['x-ledgerdesk-signature'],
    );
    expect(validSig).toBe(true);

    const tamperedSig = await verifyWebCryptoWebhookSignature(
      sub.secret,
      delivery1.headers['x-ledgerdesk-timestamp'],
      `${delivery1.rawBody} `,
      delivery1.headers['x-ledgerdesk-signature'],
    );
    expect(tamperedSig).toBe(false);

    // 4. Retried delivery with the same eventId is idempotent (NEVER acted on twice)
    const emitRes2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/webhooks/emit',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          eventType: 'close.ready',
          eventId,
          month: '2026-11',
          closePackId: 'pack_synth_2026_11',
        }),
      },
    );
    expect(emitRes2.status).toBe(202);
    const emitBody2 = (await emitRes2.json()) as {
      deliveries: Array<{ duplicate: boolean; actedCount: number }>;
    };
    expect(emitBody2.deliveries[0]?.duplicate).toBe(true);
    expect(emitBody2.deliveries[0]?.actedCount).toBe(1);
  });
});
