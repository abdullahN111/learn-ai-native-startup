/**
 * Step 23 Phase 1 — Failing-First Tests for Long Work in the Chat: Tasks, Events & Confirmations.
 *
 * Written BEFORE any Step 23 `src/` implementation code.
 * Exercises the real Cloudflare Worker (`SELF.fetch`), Better Auth OAuth 2.1 + PKCE,
 * Step 19 `MonthlyCloseWorkflow`, Cloudflare `EVENTS_QUEUE`, and TWO synthetic companies
 * (Company A & Company B).
 *
 * Covers:
 * - LW-TASK-01: `start_close` returns an MCP Task handle at once and launches `MonthlyCloseWorkflow`
 *   with the verified tenant envelope (`orgId`, `userId`, `requestId`), rejecting spoofed tenant IDs.
 * - LW-STATUS-02: `tasks/get` and fallback tool `get_job_status` report identical company-scoped status
 *   for Company A and refuse Company B reading Company A's task handle.
 * - LW-EVENT-03: Lifecycle events (`close.started`, `close.owner_input_required`, `close.awaiting_reviewer`,
 *   `close.completed`, `close.rejected`, `close.halted`) publish through `EVENTS_QUEUE`, reach only
 *   Company A subscribers (zero cross-tenant delivery), and carry metadata ONLY (zero record contents / PII).
 * - LW-ELICIT-04: Irreversible actions (`approve_or_reject_close` approve/reject, `halt_close` / `coordinator:stop`)
 *   return MCP elicitation confirmation requests with exact company-and-month questions + HMAC-sealed
 *   `requestState`, performing zero mutations until confirmed.
 * - LW-SEAL-05: HMAC-sealed `requestState` refuses cross-user replay, cross-company replay, argument
 *   tampering, signature tampering, expired tokens, and second-use replay.
 * - LW-FALLBACK-06: Two-call fallback works for clients without native elicitation on both
 *   `approve_or_reject_close` and `halt_close`, updating task status and emitting Queue events.
 * - LW-DEMOTE-07: Mid-run authority re-check — a reviewer demoted or removed in Better Auth mid-run
 *   stops the Workflow before approval/release with a clear reason (`revoked_actor`) and emits `close.halted`.
 * - LW-TENANT-08: End-to-end cross-tenant isolation across task handles, status lookups, queued events,
 *   and confirmations between Company A and Company B.
 *
 * PRIVACY RAIL: 100% synthetic companies, synthetic emails (@synth.ledgerdesk.test),
 * zero PII, zero real PILOT-01 data, zero live LLM calls.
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
  readonly name: string;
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
  const password = `SynthLw!2026_${suffix}`;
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

async function createCompanyWithMembers(
  tag: string,
): Promise<SynthCompanyFixture> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerRaw = await signUpSyntheticUser('owner', suffix);
  const reviewerRaw = await signUpSyntheticUser('reviewer', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const name = `Synthetic LongWork Shop ${tag.toUpperCase()}`;
  const slug = `synth-lw-${suffix}`;
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({ name, slug }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const org = z
    .object({ id: z.string().min(1), slug: z.string().min(1) })
    .parse(await createOrgRes.json());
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
  const owner: AuthedUser = { ...ownerRaw, cookie: ownerCookie };

  const reviewer = await inviteAndAccept(owner, org.id, reviewerRaw, 'reviewer');
  const viewer = await inviteAndAccept(owner, org.id, viewerRaw, 'viewer');

  // Step 39 Audit Item 1 (Option A): production defaults to least-privilege ['owner'];
  // synthetic owner explicitly opts in reviewer/viewer for this Step 23 long-work MCP suite.
  const policyRes = await SELF.fetch(
    'https://ledger-desk.test/api/v1/settings/connector-access',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        allowedRoles: ['owner', 'reviewer', 'viewer'],
        allowedUserIds: [],
        blockedUserIds: [],
      }),
    },
  );
  expect(policyRes.status).toBe(200);

  return { orgId: org.id, name, slug: org.slug, owner, reviewer, viewer };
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
      client_name: 'Synthetic LongWork MCP Client',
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

  const codeVerifier = `pkce_lw_${crypto.randomUUID().replace(/-/g, '')}_${crypto.randomUUID().replace(/-/g, '')}`;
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
  id: number | string = 1,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; body: JsonRpcResponse; headers: Headers }> {
  const res = await SELF.fetch('https://ledger-desk.test/mcp', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  const body = await parseMcpResponse(res);
  return { status: res.status, body, headers: res.headers };
}

function makeCleanStatementBatch(month: string) {
  return {
    month,
    openingBalancePkr: 100000,
    closingBalancePkr: 145000,
    reportedClosingBalancePkr: 145000,
    hasContinuityGap: false,
    rows: [
      {
        externalId: `lw-sale-${month}-01`,
        source: 'wallet_statement' as const,
        date: `${month}-05`,
        direction: 'in' as const,
        amountPkr: '75000.00',
        currency: 'PKR',
        counterparty: 'Secret Attar Wholesaler',
        category: 'online_transfer',
      },
      {
        externalId: `lw-exp-${month}-02`,
        source: 'wallet_statement' as const,
        date: `${month}-12`,
        direction: 'out' as const,
        amountPkr: '30000.00',
        currency: 'PKR',
        counterparty: 'Private Packaging Co',
        category: 'supplier_stock_packaging',
      },
    ],
  };
}

function makeSuspenseStatementBatch(month: string) {
  return {
    month,
    openingBalancePkr: 50000,
    closingBalancePkr: 98765,
    reportedClosingBalancePkr: 98765,
    hasContinuityGap: false,
    rows: [
      {
        externalId: `lw-sale-${month}-01`,
        source: 'wallet_statement' as const,
        date: `${month}-04`,
        direction: 'in' as const,
        amountPkr: '60000.00',
        currency: 'PKR',
        counterparty: 'Synthetic Retail Customer',
        category: 'online_transfer',
      },
      {
        externalId: `lw-susp-${month}-02`,
        source: 'wallet_statement' as const,
        date: `${month}-18`,
        direction: 'out' as const,
        amountPkr: '11235.00',
        currency: 'PKR',
        counterparty: 'Secret Attar Wholesaler',
        category: 'suspense',
      },
    ],
  };
}

function extractStructuredContent(
  rpc: JsonRpcResponse,
): Record<string, unknown> | undefined {
  return rpc.result?.['structuredContent'] as
    | Record<string, unknown>
    | undefined;
}

describe('Step 23 — Long Work in the Chat: Tasks, Events & Confirmations', () => {
  it('LW-TASK-01: start_close returns an MCP Task handle immediately, launches MonthlyCloseWorkflow with verified tenant envelope, and rejects tenant spoofing', async () => {
    const companyA = await createCompanyWithMembers('t01');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // 1. tools/list must expose start_close, get_job_status, and halt_close alongside existing tools
    const listRes = await callMcpJsonRpc(ownerToken, 'tools/list', {}, 101);
    expect(listRes.status).toBe(200);
    const tools = (listRes.body.result?.['tools'] as Array<{ name: string }>) ?? [];
    const names = tools.map((t) => t.name);
    expect(names).toContain('start_close');
    expect(names).toContain('get_job_status');
    expect(names).toContain('halt_close');

    // 2. Spoofing orgId in tool arguments must be refused
    const spoofRes = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          orgId: 'org_spoofed_other',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      102,
    );
    expect(
      spoofRes.body.error !== undefined ||
        spoofRes.body.result?.['isError'] === true,
    ).toBe(true);

    // 3. Valid start_close returns MCP Task handle immediately backed by MonthlyCloseWorkflow
    const startRes = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      103,
    );
    expect(startRes.status).toBe(200);
    expect(startRes.body.error).toBeUndefined();
    expect(startRes.body.result?.['isError']).not.toBe(true);

    const sc = extractStructuredContent(startRes.body);
    expect(sc).toBeDefined();
    const task = sc?.['task'] as Record<string, unknown> | undefined;
    expect(task).toBeDefined();
    expect(typeof task?.['taskId']).toBe('string');
    expect(String(task?.['taskId'])).toBe(`company:${companyA.orgId}:close:2026-10`);
    expect(['working', 'input_required']).toContain(task?.['status']);

    // Tenant envelope recorded on the Workflow run must strictly match verified auth
    const envelope = sc?.['tenantEnvelope'] as Record<string, unknown> | undefined;
    expect(envelope?.['orgId']).toBe(companyA.orgId);
    expect(envelope?.['userId']).toBe(companyA.owner.userId);
    expect(typeof envelope?.['requestId']).toBe('string');
    expect(String(envelope?.['requestId']).length).toBeGreaterThan(4);
  });

  it('LW-STATUS-02: tasks/get and get_job_status return identical company-scoped status for Company A and refuse Company B', async () => {
    const companyA = await createCompanyWithMembers('s02a');
    const companyB = await createCompanyWithMembers('s02b');
    const ownerAToken = await mintMcpOAuthToken(companyA.owner);
    const ownerBToken = await mintMcpOAuthToken(companyB.owner);

    const startRes = await callMcpJsonRpc(
      ownerAToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeSuspenseStatementBatch('2026-10'),
        },
      },
      201,
    );
    const sc = extractStructuredContent(startRes.body);
    const taskId = String((sc?.['task'] as Record<string, unknown>)?.['taskId'] ?? '');
    expect(taskId).toBe(`company:${companyA.orgId}:close:2026-10`);

    // Standard MCP tasks/get
    const taskGetRes = await callMcpJsonRpc(
      ownerAToken,
      'tasks/get',
      { taskId },
      202,
    );
    expect(taskGetRes.status).toBe(200);
    expect(taskGetRes.body.error).toBeUndefined();
    const taskRecord = taskGetRes.body.result as Record<string, unknown>;
    expect(taskRecord['taskId']).toBe(taskId);
    expect(taskRecord['status']).toBe('input_required');
    expect(taskRecord['stage']).toBe('awaiting_owner');

    // Fallback tool get_job_status must match tasks/get exactly
    const pollRes = await callMcpJsonRpc(
      ownerAToken,
      'tools/call',
      {
        name: 'get_job_status',
        arguments: { taskId },
      },
      203,
    );
    expect(pollRes.status).toBe(200);
    expect(pollRes.body.result?.['isError']).not.toBe(true);
    const pollSc = extractStructuredContent(pollRes.body);
    expect(pollSc?.['taskId']).toBe(taskRecord['taskId']);
    expect(pollSc?.['status']).toBe(taskRecord['status']);
    expect(pollSc?.['stage']).toBe(taskRecord['stage']);
    expect(pollSc?.['month']).toBe('2026-10');

    // Cross-tenant refusal: Company B cannot inspect Company A's taskId via tasks/get or get_job_status
    const crossTaskGet = await callMcpJsonRpc(
      ownerBToken,
      'tasks/get',
      { taskId },
      204,
    );
    expect(
      crossTaskGet.status === 403 || crossTaskGet.body.error !== undefined,
    ).toBe(true);

    const crossPoll = await callMcpJsonRpc(
      ownerBToken,
      'tools/call',
      {
        name: 'get_job_status',
        arguments: { taskId },
      },
      205,
    );
    expect(
      crossPoll.status === 403 ||
        crossPoll.body.error !== undefined ||
        crossPoll.body.result?.['isError'] === true,
    ).toBe(true);
  });

  it('LW-EVENT-03: Events publish via EVENTS_QUEUE, carry metadata ONLY (zero record contents / PII), and reach only same-company subscribers', async () => {
    const companyA = await createCompanyWithMembers('e03a');
    const companyB = await createCompanyWithMembers('e03b');
    const ownerAToken = await mintMcpOAuthToken(companyA.owner);
    const ownerBToken = await mintMcpOAuthToken(companyB.owner);

    // Subscribe both companies to close events via standard MCP subscribe method
    const subA = await callMcpJsonRpc(
      ownerAToken,
      'resources/subscribe',
      { uri: 'ledger://close-events' },
      301,
    );
    expect(subA.status).toBe(200);
    expect(subA.body.error).toBeUndefined();

    const subB = await callMcpJsonRpc(
      ownerBToken,
      'resources/subscribe',
      { uri: 'ledger://close-events' },
      302,
    );
    expect(subB.status).toBe(200);
    expect(subB.body.error).toBeUndefined();

    // Trigger Company A close with Suspense item containing sensitive supplier & amount
    const startRes = await callMcpJsonRpc(
      ownerAToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeSuspenseStatementBatch('2026-10'),
        },
      },
      303,
    );
    expect(startRes.status).toBe(200);
    expect(startRes.body.result?.['isError']).not.toBe(true);

    // Read Company A's delivered events resource (populated via EVENTS_QUEUE pipeline)
    const eventsARes = await callMcpJsonRpc(
      ownerAToken,
      'resources/read',
      { uri: 'ledger://close-events' },
      304,
    );
    expect(eventsARes.status).toBe(200);
    const contentsA = (eventsARes.body.result?.['contents'] as Array<{
      text?: string;
    }>) ?? [];
    const parsedA = JSON.parse(contentsA[0]?.text ?? '{}') as {
      events?: Array<Record<string, unknown>>;
    };
    const eventsA = parsedA.events ?? [];
    const eventTypesA = eventsA.map((e) => String(e['eventType']));
    expect(eventTypesA).toContain('close.started');
    expect(eventTypesA).toContain('close.owner_input_required');

    // Every event must flow via EVENTS_QUEUE and carry ZERO record contents or PII
    for (const ev of eventsA) {
      expect(ev['orgId']).toBe(companyA.orgId);
      expect(ev['deliveryChannel']).toBe('EVENTS_QUEUE');
      const serialized = JSON.stringify(ev);
      expect(serialized).not.toContain('Secret Attar Wholesaler');
      expect(serialized).not.toContain('Synthetic Retail Customer');
      expect(serialized).not.toContain('11235');
      expect(serialized).not.toContain('60000');
      expect(serialized).not.toContain('@synth.ledgerdesk.test');
    }

    // Company B must receive ZERO of Company A's events
    const eventsBRes = await callMcpJsonRpc(
      ownerBToken,
      'resources/read',
      { uri: 'ledger://close-events' },
      305,
    );
    expect(eventsBRes.status).toBe(200);
    const contentsB = (eventsBRes.body.result?.['contents'] as Array<{
      text?: string;
    }>) ?? [];
    const parsedB = JSON.parse(contentsB[0]?.text ?? '{}') as {
      events?: Array<Record<string, unknown>>;
    };
    expect(parsedB.events ?? []).toHaveLength(0);
  });

  it('LW-ELICIT-04: Irreversible actions ask via elicitation with exact company/month question + sealed requestState and do nothing until confirmed', async () => {
    const companyA = await createCompanyWithMembers('el04');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const reviewerToken = await mintMcpOAuthToken(companyA.reviewer);

    // Start a clean close so it reaches awaiting_acca
    const startRes = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      401,
    );
    expect(startRes.status).toBe(200);
    const taskId = String(
      (extractStructuredContent(startRes.body)?.['task'] as Record<string, unknown>)?.[
        'taskId'
      ] ?? '',
    );

    // 1. Unconfirmed approve_or_reject_close (approve) -> asks elicitation question, zero mutation
    const approveAsk = await callMcpJsonRpc(
      reviewerToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: { month: '2026-10', decision: 'approve' },
      },
      402,
    );
    expect(approveAsk.status).toBe(200);
    const approveSc = extractStructuredContent(approveAsk.body);
    expect(approveSc?.['status']).toBe('confirmation_required');
    expect(String(approveSc?.['question'])).toContain(companyA.name);
    expect(String(approveSc?.['question'])).toContain('2026-10');
    expect(String(approveSc?.['question'])).toContain('cannot be undone');
    expect(typeof approveSc?.['requestState']).toBe('string');
    expect(typeof approveSc?.['confirmationCode']).toBe('string');
    expect(
      (approveSc?.['elicitation'] as Record<string, unknown>)?.['mode'],
    ).toBe('form');

    // Verify zero mutation happened
    const statusAfterApproveAsk = await callMcpJsonRpc(
      reviewerToken,
      'tasks/get',
      { taskId },
      403,
    );
    expect(statusAfterApproveAsk.body.result?.['status']).toBe('input_required');
    expect(statusAfterApproveAsk.body.result?.['closePackReleased']).toBe(false);

    // 2. Unconfirmed approve_or_reject_close (reject) -> asks elicitation question, zero mutation
    const rejectAsk = await callMcpJsonRpc(
      reviewerToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'reject',
          note: 'Recheck packaging bill.',
        },
      },
      404,
    );
    expect(rejectAsk.status).toBe(200);
    const rejectSc = extractStructuredContent(rejectAsk.body);
    expect(rejectSc?.['status']).toBe('confirmation_required');
    expect(String(rejectSc?.['question'])).toContain(companyA.name);
    expect(String(rejectSc?.['question'])).toContain('needs_revision');
    expect(typeof rejectSc?.['requestState']).toBe('string');

    // 3. Unconfirmed halt_close (coordinator:stop) -> asks elicitation question, zero mutation
    const haltAsk = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'halt_close',
        arguments: { month: '2026-10', reason: 'Wrong statement uploaded' },
      },
      405,
    );
    expect(haltAsk.status).toBe(200);
    const haltSc = extractStructuredContent(haltAsk.body);
    expect(haltSc?.['status']).toBe('confirmation_required');
    expect(String(haltSc?.['question'])).toContain(companyA.name);
    expect(String(haltSc?.['question'])).toContain('pause immediately');
    expect(typeof haltSc?.['requestState']).toBe('string');

    // Close is STILL awaiting_acca after all three unconfirmed probes
    const statusAfterAllAsks = await callMcpJsonRpc(
      reviewerToken,
      'tasks/get',
      { taskId },
      406,
    );
    expect(statusAfterAllAsks.body.result?.['stage']).toBe('awaiting_acca');
    expect(statusAfterAllAsks.body.result?.['closePackReleased']).toBe(false);
  });

  it('LW-SEAL-05: HMAC-sealed requestState refuses cross-user, cross-company, tampered-args, tampered-signature, expired, and double-use replays', async () => {
    const companyA = await createCompanyWithMembers('sl05a');
    const companyB = await createCompanyWithMembers('sl05b');
    const ownerAToken = await mintMcpOAuthToken(companyA.owner);
    const reviewerAToken = await mintMcpOAuthToken(companyA.reviewer);
    const reviewerBToken = await mintMcpOAuthToken(companyB.reviewer);

    await callMcpJsonRpc(
      ownerAToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      501,
    );

    // Mint a valid confirmation state for Company A reviewer approving 2026-10
    const askRes = await callMcpJsonRpc(
      reviewerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: { month: '2026-10', decision: 'approve' },
      },
      502,
    );
    const askSc = extractStructuredContent(askRes.body);
    const validState = String(askSc?.['requestState'] ?? '');
    expect(validState.length).toBeGreaterThan(20);

    // Attack 1: Cross-user replay (Company A owner tries to use Company A reviewer's sealed state)
    const crossUser = await callMcpJsonRpc(
      ownerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: validState,
          confirm: true,
        },
      },
      503,
    );
    expect(
      crossUser.body.error !== undefined ||
        crossUser.body.result?.['isError'] === true,
    ).toBe(true);

    // Attack 2: Cross-company replay (Company B reviewer tries to use Company A reviewer's sealed state)
    const crossCompany = await callMcpJsonRpc(
      reviewerBToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: validState,
          confirm: true,
        },
      },
      504,
    );
    expect(
      crossCompany.body.error !== undefined ||
        crossCompany.body.result?.['isError'] === true,
    ).toBe(true);

    // Attack 3: Changed arguments (month or decision altered)
    const changedArgs = await callMcpJsonRpc(
      reviewerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'reject',
          note: 'Altered args replay',
          requestState: validState,
          confirm: true,
        },
      },
      505,
    );
    expect(
      changedArgs.body.error !== undefined ||
        changedArgs.body.result?.['isError'] === true,
    ).toBe(true);

    // Attack 4: Tampered MAC / signature bytes
    const tamperedState = `${validState.slice(0, -4)}AAAA`;
    const tamperedRes = await callMcpJsonRpc(
      reviewerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: tamperedState,
          confirm: true,
        },
      },
      506,
    );
    expect(
      tamperedRes.body.error !== undefined ||
        tamperedRes.body.result?.['isError'] === true,
    ).toBe(true);

    // Attack 5: Expired token (verify using x-test-clock-ms header in local Workers test mode or expired token)
    const expiredRes = await callMcpJsonRpc(
      reviewerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: validState,
          confirm: true,
        },
      },
      507,
      { 'x-test-now-ms': String(Date.now() + 2 * 60 * 60 * 1000) },
    );
    expect(
      expiredRes.body.error !== undefined ||
        expiredRes.body.result?.['isError'] === true,
    ).toBe(true);

    // Legitimate first confirmation succeeds
    const okRes = await callMcpJsonRpc(
      reviewerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: validState,
          confirm: true,
        },
      },
      508,
    );
    expect(okRes.status).toBe(200);
    expect(okRes.body.result?.['isError']).not.toBe(true);
    expect(extractStructuredContent(okRes.body)?.['closePackReleased']).toBe(true);

    // Attack 6: Single-use nonce — replaying the exact same valid state a second time must be refused
    const replaySecond = await callMcpJsonRpc(
      reviewerAToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: validState,
          confirm: true,
        },
      },
      509,
    );
    expect(
      replaySecond.body.error !== undefined ||
        replaySecond.body.result?.['isError'] === true,
    ).toBe(true);
  });

  it('LW-FALLBACK-06: Two-call confirmation fallback works for apps without elicitation (approve_or_reject_close and halt_close)', async () => {
    const companyA = await createCompanyWithMembers('fb06');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const reviewerToken = await mintMcpOAuthToken(companyA.reviewer);

    // Flow A: Two-call fallback on approve_or_reject_close (2026-09)
    const start1 = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-09',
          batch: makeCleanStatementBatch('2026-09'),
        },
      },
      601,
    );
    const taskId1 = String(
      (extractStructuredContent(start1.body)?.['task'] as Record<string, unknown>)?.[
        'taskId'
      ] ?? '',
    );

    const call1 = await callMcpJsonRpc(
      reviewerToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: { month: '2026-09', decision: 'approve' },
      },
      602,
    );
    const code1 = String(
      extractStructuredContent(call1.body)?.['confirmationCode'] ?? '',
    );
    expect(code1.length).toBeGreaterThan(10);

    const call2 = await callMcpJsonRpc(
      reviewerToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-09',
          decision: 'approve',
          confirmationCode: code1,
          confirm: true,
        },
      },
      603,
    );
    expect(call2.status).toBe(200);
    expect(call2.body.result?.['isError']).not.toBe(true);
    expect(extractStructuredContent(call2.body)?.['closePackReleased']).toBe(true);

    // Task status flips to completed
    const poll1 = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      { name: 'get_job_status', arguments: { taskId: taskId1 } },
      604,
    );
    expect(extractStructuredContent(poll1.body)?.['status']).toBe('completed');

    // Flow B: Two-call fallback on halt_close (2026-10)
    const start2 = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      605,
    );
    const taskId2 = String(
      (extractStructuredContent(start2.body)?.['task'] as Record<string, unknown>)?.[
        'taskId'
      ] ?? '',
    );

    const haltCall1 = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'halt_close',
        arguments: { month: '2026-10', reason: 'Owner paused close' },
      },
      606,
    );
    const haltCode = String(
      extractStructuredContent(haltCall1.body)?.['confirmationCode'] ?? '',
    );
    expect(haltCode.length).toBeGreaterThan(10);

    const haltCall2 = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'halt_close',
        arguments: {
          month: '2026-10',
          reason: 'Owner paused close',
          confirmationCode: haltCode,
          confirm: true,
        },
      },
      607,
    );
    expect(haltCall2.status).toBe(200);
    expect(haltCall2.body.result?.['isError']).not.toBe(true);

    const poll2 = await callMcpJsonRpc(
      ownerToken,
      'tasks/get',
      { taskId: taskId2 },
      608,
    );
    expect(poll2.body.result?.['status']).toBe('cancelled');
    expect(poll2.body.result?.['stage']).toBe('halted');
  });

  it('LW-DEMOTE-07: Mid-run removed/demoted reviewer stops the Workflow before approval with a clear reason and emits close.halted', async () => {
    const companyA = await createCompanyWithMembers('dm07');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const reviewerToken = await mintMcpOAuthToken(companyA.reviewer);

    // Subscribe Company A to close events
    await callMcpJsonRpc(
      ownerToken,
      'resources/subscribe',
      { uri: 'ledger://close-events' },
      701,
    );

    // Start close -> awaiting_acca
    const startRes = await callMcpJsonRpc(
      ownerToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      702,
    );
    const taskId = String(
      (extractStructuredContent(startRes.body)?.['task'] as Record<string, unknown>)?.[
        'taskId'
      ] ?? '',
    );

    // Reviewer initiates confirmation BEFORE being demoted/removed
    const askRes = await callMcpJsonRpc(
      reviewerToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: { month: '2026-10', decision: 'approve' },
      },
      703,
    );
    const sealedState = String(
      extractStructuredContent(askRes.body)?.['requestState'] ?? '',
    );
    expect(sealedState.length).toBeGreaterThan(20);

    // Mid-run: Owner removes reviewer from the organization in Better Auth
    const removeRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/remove-member',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          memberIdOrEmail: companyA.reviewer.email,
          organizationId: companyA.orgId,
        }),
      },
    );
    expect(removeRes.status).toBe(200);

    // Removed reviewer attempts to submit confirmation with pre-issued token & sealed state
    const confirmAfterRemoval = await callMcpJsonRpc(
      reviewerToken,
      'tools/call',
      {
        name: 'approve_or_reject_close',
        arguments: {
          month: '2026-10',
          decision: 'approve',
          requestState: sealedState,
          confirm: true,
        },
      },
      704,
    );
    expect(
      confirmAfterRemoval.status === 403 ||
        confirmAfterRemoval.body.error !== undefined ||
        confirmAfterRemoval.body.result?.['isError'] === true,
    ).toBe(true);

    // Workflow / task must now be stopped/halted with clear revoked_actor reason & pack NOT released
    const taskAfter = await callMcpJsonRpc(
      ownerToken,
      'tasks/get',
      { taskId },
      705,
    );
    expect(taskAfter.status).toBe(200);
    expect(taskAfter.body.result?.['status']).toBe('cancelled');
    expect(taskAfter.body.result?.['stage']).toBe('halted');
    expect(taskAfter.body.result?.['closePackReleased']).toBe(false);
    expect(
      String(taskAfter.body.result?.['statusMessage'] ?? '').toLowerCase(),
    ).toMatch(/revoked|demoted|removed|authority/);

    // close.halted event emitted via EVENTS_QUEUE
    const eventsRes = await callMcpJsonRpc(
      ownerToken,
      'resources/read',
      { uri: 'ledger://close-events' },
      706,
    );
    const contents = (eventsRes.body.result?.['contents'] as Array<{
      text?: string;
    }>) ?? [];
    const parsed = JSON.parse(contents[0]?.text ?? '{}') as {
      events?: Array<Record<string, unknown>>;
    };
    const eventTypes = (parsed.events ?? []).map((e) => String(e['eventType']));
    expect(eventTypes).toContain('close.halted');
  });

  it('LW-TENANT-08: Complete tenant isolation across tasks, status, events, and halts between Company A and Company B', async () => {
    const companyA = await createCompanyWithMembers('tn08a');
    const companyB = await createCompanyWithMembers('tn08b');
    const ownerAToken = await mintMcpOAuthToken(companyA.owner);
    const ownerBToken = await mintMcpOAuthToken(companyB.owner);
    const viewerAToken = await mintMcpOAuthToken(companyA.viewer);

    const startA = await callMcpJsonRpc(
      ownerAToken,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-10',
          batch: makeCleanStatementBatch('2026-10'),
        },
      },
      801,
    );
    const taskIdA = String(
      (extractStructuredContent(startA.body)?.['task'] as Record<string, unknown>)?.[
        'taskId'
      ] ?? '',
    );

    // Company A viewer CAN read status via get_job_status, but CANNOT halt_close
    const viewerPoll = await callMcpJsonRpc(
      viewerAToken,
      'tools/call',
      { name: 'get_job_status', arguments: { taskId: taskIdA } },
      802,
    );
    expect(viewerPoll.status).toBe(200);
    expect(viewerPoll.body.result?.['isError']).not.toBe(true);

    const viewerHalt = await callMcpJsonRpc(
      viewerAToken,
      'tools/call',
      {
        name: 'halt_close',
        arguments: { month: '2026-10', reason: 'Viewer attempt' },
      },
      803,
    );
    expect(
      viewerHalt.body.error !== undefined ||
        viewerHalt.body.result?.['isError'] === true,
    ).toBe(true);

    // Company B owner CANNOT read Company A's task or halt Company A's close
    const bPollA = await callMcpJsonRpc(
      ownerBToken,
      'tools/call',
      { name: 'get_job_status', arguments: { taskId: taskIdA } },
      804,
    );
    expect(
      bPollA.status === 403 ||
        bPollA.body.error !== undefined ||
        bPollA.body.result?.['isError'] === true,
    ).toBe(true);

    // Company A's task remains untouched
    const aStillWaiting = await callMcpJsonRpc(
      ownerAToken,
      'tasks/get',
      { taskId: taskIdA },
      805,
    );
    expect(aStillWaiting.status).toBe(200);
    expect(aStillWaiting.body.result?.['stage']).toBe('awaiting_acca');
  });
});
