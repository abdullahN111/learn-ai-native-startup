/**
 * Step 25 Phase 2 — Failing-First Workers Tests for Correlation IDs & Per-Job Usage Telemetry.
 *
 * Written BEFORE any Step 25 `src/usage/` implementation code or migration `006_step25_usage.sql`.
 * Exercises the real Cloudflare Worker (`SELF.fetch`), Better Auth sessions + OAuth 2.1 PKCE,
 * `PiLedgerWorker`, `MonthlyCloseWorkflow`, `OrgProcessStoreDO`, `EVENTS_QUEUE`, and stateless `/mcp`
 * across TWO synthetic companies (Company A & Company B).
 *
 * Locked Step 25 Decisions Tested Here:
 * - Decision 2: `GET /api/v1/usage` (`owner` & `reviewer` only; `viewer` -> 403; strict tenant isolation).
 * - Decision 3 (Option A): 1 `model_call` row per LLM call + 1 `deterministic_step` row
 *   (`model = 'deterministic-code'`, `tokens_in = 0`, `tokens_out = 0`) for pure-code Workflow/approval
 *   steps, all sharing `(org_id, job_id, correlation_id)`.
 * - Decision 4: `accepted_or_corrected` in `('accepted', 'corrected', 'pending', 'not_applicable')`,
 *   with read-only `ask_books` marked `'not_applicable'` so it never inflates verified autonomy rate.
 * - Decision 5: Server-generated `corr_<id>` (optional incoming `x-correlation-id` accepted ONLY if
 *   strictly matching `^[a-zA-Z0-9_-]{8,64}$`, never used for auth/tenant identity), echoed on HTTP/MCP
 *   responses, and propagated across Worker, Workflow, DO, `EVENTS_QUEUE`, and metadata-only logs.
 *
 * PRIVACY RAIL: 100% synthetic companies (@synth.ledgerdesk.test), zero PII, zero real PILOT-01 data,
 * zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';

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

interface JsonRpcResponse {
  readonly jsonrpc?: string;
  readonly id?: string | number | null;
  readonly result?: Record<string, unknown>;
  readonly error?: { readonly code: number; readonly message: string };
}

const UsageRowSchema = z.object({
  usageId: z.string().min(1),
  orgId: z.string().min(1),
  jobId: z.string().min(1),
  correlationId: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/),
  channel: z.enum(['worker', 'workflow', 'mcp', 'http', 'whatsapp']),
  callKind: z.enum(['model_call', 'deterministic_step']),
  workKind: z.string().min(1),
  model: z.string().min(1),
  tokensIn: z.number().int().nonnegative(),
  tokensOut: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(),
  costPkr: z.number().nonnegative(),
  reviewMinutes: z.number().nonnegative().nullable(),
  acceptedOrCorrected: z.enum([
    'accepted',
    'corrected',
    'pending',
    'not_applicable',
  ]),
  createdAt: z.string().min(1),
});

const UsageListResponseSchema = z.object({
  orgId: z.string().min(1),
  rows: z.array(UsageRowSchema),
});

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

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function computePkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return base64UrlEncode(new Uint8Array(digest));
}

async function signUpSyntheticUser(
  label: string,
  suffix: string,
): Promise<AuthedUser> {
  const email = `${label}.${suffix}@synth.ledgerdesk.test`;
  const password = `SynthU25!2026_${suffix}`;
  const res = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Usage ${label} ${suffix}`,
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
  let updatedCookie = mergeCookies(invitee.cookie, acceptRes);

  const setActiveRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: updatedCookie },
      body: JSON.stringify({ organizationId: orgId }),
    },
  );
  expect(setActiveRes.status).toBe(200);
  updatedCookie = mergeCookies(updatedCookie, setActiveRes);

  return { ...invitee, cookie: updatedCookie };
}

async function createSyntheticCompany(
  label: string,
): Promise<SynthCompanyFixture> {
  const suffix = `${label}_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const owner = await signUpSyntheticUser('owner', suffix);
  const reviewerRaw = await signUpSyntheticUser('reviewer', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const slug = `synth-u25-${suffix}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ name: `Synthetic Usage Shop ${label}`, slug }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const ownerCookieAfterCreate = mergeCookies(owner.cookie, createOrgRes);
  const org = z
    .object({ id: z.string().min(1) })
    .parse(await createOrgRes.json());

  const setActiveRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: ownerCookieAfterCreate,
      },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveRes.status).toBe(200);
  const ownerFinal: AuthedUser = {
    ...owner,
    cookie: mergeCookies(ownerCookieAfterCreate, setActiveRes),
  };

  const reviewer = await inviteAndAccept(ownerFinal, org.id, reviewerRaw, 'reviewer');
  const viewer = await inviteAndAccept(ownerFinal, org.id, viewerRaw, 'viewer');

  return { orgId: org.id, slug, owner: ownerFinal, reviewer, viewer };
}

async function mintMcpOAuthToken(user: AuthedUser): Promise<string> {
  const metaRes = await SELF.fetch(
    'https://ledger-desk.test/.well-known/oauth-authorization-server',
  );
  expect(metaRes.status).toBe(200);
  const meta = z
    .object({
      authorization_endpoint: z.string().url(),
      token_endpoint: z.string().url(),
      registration_endpoint: z.string().url(),
    })
    .parse(await metaRes.json());

  const redirectUri = 'https://claude.ai/api/mcp/auth_callback';
  const regRes = await SELF.fetch(meta.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Step 25 Synthetic MCP Client',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  expect(regRes.status).toBeLessThan(300);
  const client = z
    .object({ client_id: z.string().min(1) })
    .parse(await regRes.json());

  const codeVerifier = `pkce_u25_${crypto.randomUUID().replace(/-/g, '')}_${crypto.randomUUID().replace(/-/g, '')}`;
  const codeChallenge = await computePkceChallenge(codeVerifier);

  const authUrl = new URL(meta.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', client.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('state', `st_${crypto.randomUUID().slice(0, 8)}`);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  const authRes = await SELF.fetch(authUrl.toString(), {
    method: 'GET',
    headers: { cookie: user.cookie },
    redirect: 'manual',
  });
  let location = authRes.headers.get('location');
  if (!location && authRes.status === 200) {
    const body = (await authRes.json()) as { url?: string; redirectURI?: string };
    location = body.url ?? body.redirectURI ?? null;
  }
  const code = location
    ? new URL(location, 'https://ledger-desk.test').searchParams.get('code')
    : null;
  expect(code).toBeTruthy();

  const tokenRes = await SELF.fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code: code!,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }).toString(),
  });
  expect(tokenRes.status).toBe(200);
  const tokenJson = z
    .object({ access_token: z.string().min(1) })
    .parse(await tokenRes.json());
  return tokenJson.access_token;
}

async function parseMcpResponse(res: Response): Promise<JsonRpcResponse> {
  const ct = res.headers.get('content-type') ?? '';
  const text = await res.text();
  if (ct.includes('text/event-stream')) {
    const dataLines = text
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter((line) => line.length > 0 && line !== '[DONE]');
    const last = dataLines[dataLines.length - 1];
    if (!last) return { error: { code: -32700, message: `Empty SSE: ${text}` } };
    return JSON.parse(last) as JsonRpcResponse;
  }
  return JSON.parse(text) as JsonRpcResponse;
}

async function callMcpJsonRpc(
  token: string,
  method: string,
  params: Record<string, unknown> = {},
  correlationId?: string,
): Promise<{ res: Response; body: JsonRpcResponse }> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${token}`,
  };
  if (correlationId !== undefined) {
    headers['x-correlation-id'] = correlationId;
  }
  const res = await SELF.fetch('https://ledger-desk.test/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `req_${crypto.randomUUID().slice(0, 8)}`,
      method,
      params,
    }),
  });
  const body = await parseMcpResponse(res);
  return { res, body };
}

function makeSyntheticStatementBatch(month: string) {
  return {
    month,
    openingBalancePkr: 10000,
    closingBalancePkr: 13600,
    reportedClosingBalancePkr: 13600,
    hasContinuityGap: false,
    rows: [
      {
        externalId: 'U25-W-01',
        source: 'wallet_statement' as const,
        date: `${month}-05`,
        direction: 'in' as const,
        amountPkr: '10000.00',
        currency: 'PKR',
        counterparty: 'SYNTH_CUST_01',
        category: 'online_transfer',
      },
      {
        externalId: 'U25-W-02',
        source: 'wallet_statement' as const,
        date: `${month}-12`,
        direction: 'out' as const,
        amountPkr: '6400.00',
        currency: 'PKR',
        counterparty: 'SYNTH_SECRET_SUPPLIER_DO_NOT_LOG',
        category: 'suspense',
      },
    ],
  };
}

describe('Step 25: Correlation IDs, Forced-RLS Usage Telemetry & Autonomy Tracking', () => {
  it('USG-CORR-01: generates corr_<id>, strictly validates incoming x-correlation-id ([a-zA-Z0-9_-]{8,64}), and echoes it on responses', async () => {
    const companyA = await createSyntheticCompany('corrA');

    // 1. No incoming header -> fresh server-generated `corr_<id>`
    const res1 = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
      },
      body: JSON.stringify({
        requestId: 'req_u25_corr_gen_1',
        month: '2026-11',
        date: '2026-11-10',
        amountPkr: '750.00',
        currency: 'PKR',
        supplier: 'SYNTH_SUPPLIER_CORR_1',
        category: 'shop_ops',
        note: 'Synthetic bottle caps purchase',
      }),
    });
    expect(res1.status).toBe(200);
    const generatedCorrId = res1.headers.get('x-correlation-id');
    expect(generatedCorrId).toBeTruthy();
    expect(generatedCorrId!).toMatch(/^corr_[a-zA-Z0-9_-]{8,59}$/);

    // 2. Valid incoming header (`[a-zA-Z0-9_-]{8,64}`) -> preserved and echoed
    const validIncoming = 'trace_step25_join_001';
    const res2 = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
        'x-correlation-id': validIncoming,
      },
      body: JSON.stringify({
        requestId: 'req_u25_corr_join_2',
        month: '2026-11',
        date: '2026-11-11',
        amountPkr: '820.00',
        currency: 'PKR',
        supplier: 'SYNTH_SUPPLIER_CORR_2',
        category: 'shop_ops',
        note: 'Synthetic shipping labels',
      }),
    });
    expect(res2.status).toBe(200);
    expect(res2.headers.get('x-correlation-id')).toBe(validIncoming);

    // 3. Invalid/malicious incoming header -> ignored & replaced with fresh `corr_<id>`
    const badIncoming = 'bad id; DROP TABLE usage;--';
    const res3 = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
        'x-correlation-id': badIncoming,
      },
      body: JSON.stringify({
        requestId: 'req_u25_corr_bad_3',
        month: '2026-11',
        date: '2026-11-12',
        amountPkr: '600.00',
        currency: 'PKR',
        supplier: 'SYNTH_SUPPLIER_CORR_3',
        category: 'shop_ops',
        note: 'Synthetic counter bags',
      }),
    });
    expect(res3.status).toBe(200);
    const sanitizedCorrId = res3.headers.get('x-correlation-id');
    expect(sanitizedCorrId).toBeTruthy();
    expect(sanitizedCorrId).not.toBe(badIncoming);
    expect(sanitizedCorrId!).toMatch(/^corr_[a-zA-Z0-9_-]{8,59}$/);
  });

  it('USG-WORKER-02: PiLedgerWorker writes exactly 1 model_call usage row per model call with matching correlation_id and not_applicable for ask_books', async () => {
    const companyA = await createSyntheticCompany('workerA');
    const corrId = 'corr_worker_turn_2502';

    const workerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/worker/messages',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
          'x-correlation-id': corrId,
        },
        body: JSON.stringify({
          conversationId: 'conv_u25_worker_01',
          requestId: 'req_u25_worker_01',
          month: '2026-11',
          message: 'What did we spend on shop ops in 2026-11?',
        }),
      },
    );
    expect(workerRes.status).toBe(200);
    expect(workerRes.headers.get('x-correlation-id')).toBe(corrId);

    const usageRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?correlationId=${encodeURIComponent(corrId)}`,
      {
        method: 'GET',
        headers: { cookie: companyA.owner.cookie },
      },
    );
    expect(usageRes.status).toBe(200);
    const parsed = UsageListResponseSchema.parse(await usageRes.json());
    expect(parsed.orgId).toBe(companyA.orgId);

    const modelRows = parsed.rows.filter((r) => r.callKind === 'model_call');
    expect(modelRows).toHaveLength(1);
    const row = modelRows[0]!;
    expect(row.orgId).toBe(companyA.orgId);
    expect(row.correlationId).toBe(corrId);
    expect(row.channel).toBe('worker');
    expect(row.tokensIn).toBeGreaterThan(0);
    expect(row.tokensOut).toBeGreaterThan(0);
    expect(row.costUsd).toBeGreaterThanOrEqual(0);
    expect(row.costPkr).toBeGreaterThanOrEqual(0);
    // Read-only ask_books query must be `not_applicable` so it never inflates autonomy rate
    expect(row.acceptedOrCorrected).toBe('not_applicable');
  });

  it('USG-WORKFLOW-03: MonthlyCloseWorkflow + OrgProcessStoreDO + EVENTS_QUEUE propagate correlation_id and record Option A deterministic_step + review outcomes', async () => {
    const companyA = await createSyntheticCompany('wfA');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const corrId = 'corr_close_wf_2503';

    // Subscribe to close lifecycle events to verify EVENTS_QUEUE correlation_id propagation
    const subRes = await callMcpJsonRpc(
      ownerToken,
      'resources/subscribe',
      { uri: 'ledger://close-events' },
    );
    expect(subRes.res.status).toBe(200);

    // Start close via MCP `start_close` carrying explicit `x-correlation-id`
    const startCall = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeSyntheticStatementBatch('2026-10'),
        },
      },
      corrId,
    );
    expect(startCall.res.status).toBe(200);
    expect(startCall.res.headers.get('x-correlation-id')).toBe(corrId);

    // Verify EVENTS_QUEUE events carry the exact correlation_id and ZERO supplier PII
    const eventsRes = await callMcpJsonRpc(ownerToken, 'resources/read', {
      uri: 'ledger://close-events',
    });
    expect(eventsRes.res.status).toBe(200);
    const contents = (eventsRes.body.result?.['contents'] as Array<{ text?: string }>) ?? [];
    const parsedEvents = JSON.parse(contents[0]?.text ?? '{}') as {
      events?: Array<Record<string, unknown>>;
    };
    const events = parsedEvents.events ?? [];
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events.some((e) => e['correlationId'] === corrId)).toBe(true);
    expect(JSON.stringify(events)).not.toContain('SYNTH_SECRET_SUPPLIER_DO_NOT_LOG');

    // Query usage rows under the exact workflow correlation_id
    const usageRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?correlationId=${encodeURIComponent(corrId)}`,
      {
        method: 'GET',
        headers: { cookie: companyA.reviewer.cookie },
      },
    );
    expect(usageRes.status).toBe(200);
    const parsed = UsageListResponseSchema.parse(await usageRes.json());
    expect(parsed.rows.length).toBeGreaterThanOrEqual(1);

    const detRow = parsed.rows.find((r) => r.callKind === 'deterministic_step');
    expect(detRow).toBeDefined();
    expect(detRow!.orgId).toBe(companyA.orgId);
    expect(detRow!.correlationId).toBe(corrId);
    expect(detRow!.model).toBe('deterministic-code');
    expect(detRow!.tokensIn).toBe(0);
    expect(detRow!.tokensOut).toBe(0);
    expect(detRow!.acceptedOrCorrected).toBe('pending');
  });

  it('USG-MCP-04: Stateless /mcp echoes x-correlation-id, writes usage rows with not_applicable for ask_books, and logs metadata-only correlation_id', async () => {
    const companyA = await createSyntheticCompany('mcpA');
    const ownerBearer = await mintMcpOAuthToken(companyA.owner);
    const askCorrId = 'corr_mcp_ask_2504';
    const expCorrId = 'corr_mcp_exp_2504';

    // 1. Read-only `ask_books` over `/mcp`
    const askCall = await callMcpJsonRpc(
      ownerBearer,
      'tools/call',
      {
        name: 'ask_books',
        arguments: { month: '2026-11', queryType: 'monthly_pnl_summary' },
      },
      askCorrId,
    );
    expect(askCall.res.status).toBe(200);
    expect(askCall.body.result?.['isError']).not.toBe(true);
    expect(askCall.res.headers.get('x-correlation-id')).toBe(askCorrId);

    // 2. Expense write over `/mcp`
    const expCall = await callMcpJsonRpc(
      ownerBearer,
      'tools/call',
      {
        name: 'record_expense',
        arguments: {
          month: '2026-11',
          date: '2026-11-15',
          amountPkr: '900.00',
          currency: 'PKR',
          supplier: 'SYNTH_MCP_SUPPLIER_SECRET_LABEL',
          category: 'shop_ops',
          note: 'Synthetic bottle boxes via MCP',
        },
      },
      expCorrId,
    );
    expect(expCall.res.status).toBe(200);
    expect(expCall.body.result?.['isError']).not.toBe(true);
    expect(expCall.res.headers.get('x-correlation-id')).toBe(expCorrId);

    // Verify usage rows for both MCP jobs
    const askUsageRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?correlationId=${encodeURIComponent(askCorrId)}`,
      { method: 'GET', headers: { cookie: companyA.owner.cookie } },
    );
    expect(askUsageRes.status).toBe(200);
    const askUsage = UsageListResponseSchema.parse(await askUsageRes.json());
    expect(askUsage.rows.length).toBeGreaterThanOrEqual(1);
    expect(askUsage.rows[0]!.channel).toBe('mcp');
    expect(askUsage.rows[0]!.correlationId).toBe(askCorrId);
    expect(askUsage.rows[0]!.acceptedOrCorrected).toBe('not_applicable');

    const expUsageRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?correlationId=${encodeURIComponent(expCorrId)}`,
      { method: 'GET', headers: { cookie: companyA.owner.cookie } },
    );
    expect(expUsageRes.status).toBe(200);
    const expUsage = UsageListResponseSchema.parse(await expUsageRes.json());
    expect(expUsage.rows.length).toBeGreaterThanOrEqual(1);
    expect(expUsage.rows[0]!.channel).toBe('mcp');
    expect(expUsage.rows[0]!.correlationId).toBe(expCorrId);
    expect(expUsage.rows[0]!.acceptedOrCorrected).toBe('pending');

    // Verify MCP audit logs carry the exact correlation IDs with ZERO supplier/note PII
    const logsRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/mcp/audit-logs',
      { method: 'GET', headers: { cookie: companyA.owner.cookie } },
    );
    expect(logsRes.status).toBe(200);
    const rawLogsText = await logsRes.text();
    expect(rawLogsText).toContain(askCorrId);
    expect(rawLogsText).toContain(expCorrId);
    expect(rawLogsText).not.toContain('SYNTH_MCP_SUPPLIER_SECRET_LABEL');
    expect(rawLogsText).not.toContain('Synthetic bottle boxes via MCP');
  });

  it('USG-TENANT-05: GET /api/v1/usage enforces strict cross-tenant isolation and restricts access to owner and reviewer only (viewer -> 403)', async () => {
    const companyA = await createSyntheticCompany('isoA');
    const companyB = await createSyntheticCompany('isoB');
    const corrA = 'corr_iso_alpha_2505';
    const corrB = 'corr_iso_beta_2505';

    // Generate 1 job in Company A and 1 job in Company B
    const resA = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
        'x-correlation-id': corrA,
      },
      body: JSON.stringify({
        requestId: 'req_u25_iso_a_1',
        month: '2026-11',
        date: '2026-11-18',
        amountPkr: '500.00',
        currency: 'PKR',
        supplier: 'SYNTH_ISO_A',
        category: 'shop_ops',
        note: 'Synthetic alpha expense',
      }),
    });
    expect(resA.status).toBe(200);

    const resB = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyB.owner.cookie,
        'x-correlation-id': corrB,
      },
      body: JSON.stringify({
        requestId: 'req_u25_iso_b_1',
        month: '2026-11',
        date: '2026-11-18',
        amountPkr: '650.00',
        currency: 'PKR',
        supplier: 'SYNTH_ISO_B',
        category: 'shop_ops',
        note: 'Synthetic beta expense',
      }),
    });
    expect(resB.status).toBe(200);

    // 1. Company A owner sees ONLY Company A rows
    const listA = await SELF.fetch('https://ledger-desk.test/api/v1/usage', {
      method: 'GET',
      headers: { cookie: companyA.owner.cookie },
    });
    expect(listA.status).toBe(200);
    const parsedA = UsageListResponseSchema.parse(await listA.json());
    expect(parsedA.orgId).toBe(companyA.orgId);
    expect(parsedA.rows.length).toBeGreaterThanOrEqual(1);
    expect(parsedA.rows.every((r) => r.orgId === companyA.orgId)).toBe(true);
    expect(parsedA.rows.some((r) => r.correlationId === corrA)).toBe(true);
    expect(parsedA.rows.some((r) => r.correlationId === corrB)).toBe(false);

    // 2. Company A reviewer can also read Company A usage rows
    const listARev = await SELF.fetch('https://ledger-desk.test/api/v1/usage', {
      method: 'GET',
      headers: { cookie: companyA.reviewer.cookie },
    });
    expect(listARev.status).toBe(200);
    const parsedARev = UsageListResponseSchema.parse(await listARev.json());
    expect(parsedARev.rows.some((r) => r.correlationId === corrA)).toBe(true);

    // 3. Company A viewer is strictly refused (403)
    const listAViewer = await SELF.fetch('https://ledger-desk.test/api/v1/usage', {
      method: 'GET',
      headers: { cookie: companyA.viewer.cookie },
    });
    expect(listAViewer.status).toBe(403);

    // 4. Company B querying Company A's correlationId returns 0 rows
    const crossCorr = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?correlationId=${encodeURIComponent(corrA)}`,
      { method: 'GET', headers: { cookie: companyB.owner.cookie } },
    );
    expect(crossCorr.status).toBe(200);
    const parsedCross = UsageListResponseSchema.parse(await crossCorr.json());
    expect(parsedCross.orgId).toBe(companyB.orgId);
    expect(parsedCross.rows).toHaveLength(0);

    // 5. Company B spoofing orgId query param is refused with 403
    const spoofOrg = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?orgId=${encodeURIComponent(companyA.orgId)}`,
      { method: 'GET', headers: { cookie: companyB.owner.cookie } },
    );
    expect(spoofOrg.status).toBe(403);
  });
});
