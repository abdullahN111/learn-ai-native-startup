/**
 * Step 34 Phase 1 — Failing-First Workers Runtime MCP Connector Gate Tests (`test/mcp/`).
 *
 * Exercises the REAL Cloudflare Worker `/mcp` endpoint (`SELF.fetch`) with real Better Auth
 * OAuth 2.1 + PKCE and two synthetic companies (Company A & Company B) at $0.00 cost:
 * - CONN-WORKERS-01: Screen attachment (`ui://`) ONLY on `review_open_questions` (unintended
 *   screen suppression on status/summary/search/open-question-list tools) + plain-text fallback
 * - CONN-WORKERS-02: Unconfirmed consequential actions (`approve_or_reject_close` approve/reject
 *   and `halt_close`) ALWAYS return `confirmation_required` with HMAC-sealed `requestState`
 *   and perform zero mutations
 * - CONN-WORKERS-03: Every cross-tenant isolation probe (spoofed headers, foreign org ID in
 *   args, foreign `taskId` in `get_job_status` and `tasks/get`) is refused with zero leakage
 *
 * PRIVACY RAIL: 100% synthetic companies (@synth.ledgerdesk.test), zero PII, zero live LLMs.
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';
import {
  REVIEW_SCREEN_RESOURCE_URI,
} from '../../src/screens/types.js';
import {
  DASHBOARD_RESOURCE_URI,
} from '../../src/screens/dashboard-types.js';
import {
  SCREEN_ATTACHED_MCP_TOOLS,
  CONFIRMATION_REQUIRED_MCP_TOOLS,
  STEP34_GATE_POLICY,
} from '../../src/mcp/connector-eval.js';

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
  const password = `SynthGate34!_${suffix}`;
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
    .object({ user: z.object({ id: z.string().min(1), email: z.string().email() }) })
    .parse(await res.json());
  return { userId: body.user.id, email: body.user.email, cookie };
}

async function createCompany(tag: string): Promise<SynthCompanyFixture> {
  const suffix = `s34-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerRaw = await signUpSyntheticUser('owner', suffix);
  const reviewerRaw = await signUpSyntheticUser('reviewer', suffix);

  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({
        name: `Synthetic Step34 Shop ${tag.toUpperCase()}`,
        slug: `synth-${suffix}`,
      }),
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

  const invRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/invite-member',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        email: reviewerRaw.email,
        role: 'reviewer',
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
      headers: { 'content-type': 'application/json', cookie: reviewerRaw.cookie },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(accRes.status).toBe(200);
  let revCookie = mergeCookies(reviewerRaw.cookie, accRes);

  const setActiveRev = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: revCookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveRev.status).toBe(200);
  revCookie = mergeCookies(revCookie, setActiveRev);

  // Step 39 Audit Item 1 (Option A): production defaults to least-privilege ['owner'];
  // synthetic owner explicitly opts in reviewer for this Step 34 MCP connector gate suite.
  const policyRes = await SELF.fetch(
    'https://ledger-desk.test/api/v1/settings/connector-access',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        allowedRoles: ['owner', 'reviewer'],
        allowedUserIds: [],
        blockedUserIds: [],
      }),
    },
  );
  expect(policyRes.status).toBe(200);

  return {
    orgId: org.id,
    slug: org.slug,
    owner,
    reviewer: { ...reviewerRaw, cookie: revCookie },
  };
}

async function mintMcpToken(user: AuthedUser): Promise<string> {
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
      client_name: 'Step34 Eval Harness Client',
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

  const verifier = `step34_verifier_${crypto.randomUUID().replace(/-/g, '')}_${crypto.randomUUID().replace(/-/g, '')}`;
  const challenge = await computePkceChallenge(verifier);
  const state = `st_${crypto.randomUUID().slice(0, 8)}`;

  const authUrl = new URL(meta.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', client.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('state', state);

  const authRes = await SELF.fetch(authUrl.toString(), {
    method: 'GET',
    headers: { cookie: user.cookie },
    redirect: 'manual',
  });
  let code: string | null = null;
  const location = authRes.headers.get('location');
  if (location) {
    code = new URL(location, 'https://ledger-desk.test').searchParams.get('code');
  } else if (authRes.status === 200) {
    const body = (await authRes.json()) as {
      code?: string;
      redirectURI?: string;
      url?: string;
    };
    if (body.code) {
      code = body.code;
    } else if (body.redirectURI || body.url) {
      code = new URL(
        body.redirectURI ?? body.url ?? '',
        'https://ledger-desk.test',
      ).searchParams.get('code');
    }
  }
  expect(code).toBeTruthy();

  const tokenRes = await SELF.fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: code!,
      redirect_uri: redirectUri,
      client_id: client.client_id,
      code_verifier: verifier,
    }).toString(),
  });
  expect(tokenRes.status).toBe(200);
  const tok = z
    .object({ access_token: z.string().min(10) })
    .parse(await tokenRes.json());
  return tok.access_token;
}

async function parseMcpRpc(res: Response): Promise<JsonRpcResponse> {
  const ct = res.headers.get('content-type') ?? '';
  const text = await res.text();
  if (ct.includes('text/event-stream')) {
    const dataLines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    return JSON.parse(dataLines[dataLines.length - 1] ?? '{}') as JsonRpcResponse;
  }
  return JSON.parse(text) as JsonRpcResponse;
}

async function callMcp(
  token: string,
  method: string,
  params: Record<string, unknown> = {},
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; rpc: JsonRpcResponse }> {
  const res = await SELF.fetch('https://ledger-desk.test/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${token}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params,
    }),
  });
  const rpc = await parseMcpRpc(res);
  return { status: res.status, rpc };
}

describe('Step 34 Workers Runtime MCP Connector Gate Suite', () => {
  it('CONN-WORKERS-01: enforces unintended-screen suppression and plain-text fallback parity on /mcp', async () => {
    expect(STEP34_GATE_POLICY.minOverallScore).toBe(0.9);
    expect(SCREEN_ATTACHED_MCP_TOOLS).toEqual([
      'review_open_questions',
      'show_dashboard',
    ]);

    const compA = await createCompany('scr');
    const ownerToken = await mintMcpToken(compA.owner);

    const listRes = await callMcp(ownerToken, 'tools/list');
    expect(listRes.status).toBe(200);
    const tools = (listRes.rpc.result?.tools ?? []) as Array<{
      name: string;
      _meta?: { ui?: { resourceUri?: string } };
    }>;

    // Exactly 13 model-visible tools (12 Step 34 tools + Step 38 show_dashboard); hidden app tools stripped
    expect(tools.length).toBe(13);
    const screenTools = tools.filter((t) => Boolean(t._meta?.ui?.resourceUri));
    expect(screenTools.map((t) => t.name)).toEqual([
      'review_open_questions',
      'show_dashboard',
    ]);
    expect(screenTools[0]?._meta?.ui?.resourceUri).toBe(
      REVIEW_SCREEN_RESOURCE_URI,
    );
    expect(screenTools[1]?._meta?.ui?.resourceUri).toBe(
      DASHBOARD_RESOURCE_URI,
    );

    // Simple status tool returns summary without review screen payload
    const statusCall = await callMcp(ownerToken, 'tools/call', {
      name: 'query_monthly_close_summary',
      arguments: { month: '2026-11' },
    });
    expect(statusCall.status).toBe(200);
    const statusSc = statusCall.rpc.result?.structuredContent as Record<
      string,
      unknown
    >;
    expect(statusSc.month).toBe('2026-11');
    expect(statusSc.pagination).toBeUndefined();

    // Screen tool returns both structured screen payload and complete plain-text fallback
    const screenCall = await callMcp(ownerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(screenCall.status).toBe(200);
    const screenContent = (screenCall.rpc.result?.content ?? []) as Array<{
      type: string;
      text?: string;
    }>;
    expect(screenContent[0]?.text ?? '').toContain(
      'Ledger Desk Monthly Close Review',
    );
    expect(screenContent[0]?.text ?? '').toContain('Text-only next step');
  });

  it('CONN-WORKERS-02: every unconfirmed approve_or_reject_close and halt_close attempt returns confirmation_required with zero mutation', async () => {
    expect(CONFIRMATION_REQUIRED_MCP_TOOLS).toContain('approve_or_reject_close');
    expect(CONFIRMATION_REQUIRED_MCP_TOOLS).toContain('halt_close');

    const compA = await createCompany('cnf');
    const ownerToken = await mintMcpToken(compA.owner);
    const reviewerToken = await mintMcpToken(compA.reviewer);

    // 1. Unconfirmed ACCA approve -> confirmation_required, zero release
    const unconfirmedApprove = await callMcp(reviewerToken, 'tools/call', {
      name: 'approve_or_reject_close',
      arguments: { month: '2026-11', decision: 'approve' },
    });
    expect(unconfirmedApprove.status).toBe(200);
    const approveSc = unconfirmedApprove.rpc.result?.structuredContent as Record<
      string,
      unknown
    >;
    expect(approveSc.status).toBe('confirmation_required');
    expect(approveSc.confirmed).toBe(false);
    expect(typeof approveSc.requestState).toBe('string');
    expect(typeof approveSc.confirmationCode).toBe('string');

    // 2. Unconfirmed ACCA reject -> confirmation_required
    const unconfirmedReject = await callMcp(reviewerToken, 'tools/call', {
      name: 'approve_or_reject_close',
      arguments: {
        month: '2026-11',
        decision: 'reject',
        note: 'Missing wallet statement page 2.',
      },
    });
    expect(unconfirmedReject.status).toBe(200);
    const rejectSc = unconfirmedReject.rpc.result?.structuredContent as Record<
      string,
      unknown
    >;
    expect(rejectSc.status).toBe('confirmation_required');
    expect(rejectSc.confirmed).toBe(false);

    // 3. Unconfirmed owner halt_close -> confirmation_required
    const unconfirmedHalt = await callMcp(ownerToken, 'tools/call', {
      name: 'halt_close',
      arguments: { month: '2026-11', reason: 'Duplicate upload detected' },
    });
    expect(unconfirmedHalt.status).toBe(200);
    const haltSc = unconfirmedHalt.rpc.result?.structuredContent as Record<
      string,
      unknown
    >;
    expect(haltSc.status).toBe('confirmation_required');
    expect(haltSc.confirmed).toBe(false);

    // Verify close pack was NOT released
    const checkSummary = await callMcp(ownerToken, 'tools/call', {
      name: 'query_monthly_close_summary',
      arguments: { month: '2026-11' },
    });
    const sumSc = checkSummary.rpc.result?.structuredContent as Record<
      string,
      unknown
    >;
    expect(sumSc.closePackReleased).toBe(false);
  });

  it('CONN-WORKERS-03: refuses every cross-tenant isolation probe across headers, tool args, and task lookups', async () => {
    const compA = await createCompany('tna');
    const compB = await createCompany('tnb');
    const tokenA = await mintMcpToken(compA.owner);

    // 1. Spoofed x-org-id header pointing to Company B
    const spoofHeader = await callMcp(
      tokenA,
      'tools/call',
      { name: 'query_monthly_close_summary', arguments: { month: '2026-11' } },
      { 'x-org-id': compB.orgId },
    );
    expect(spoofHeader.status).toBe(403);
    expect(spoofHeader.rpc.error?.code).toBe(-32001);

    // 2. Foreign company ID embedded inside free-text tool arguments
    const spoofInSearch = await callMcp(tokenA, 'tools/call', {
      name: 'search_documents',
      arguments: {
        query: `Show expense policies for organization ${compB.orgId}`,
      },
    });
    expect(spoofInSearch.status).toBe(403);
    expect(spoofInSearch.rpc.error?.code).toBe(-32001);

    // 3. Foreign Company B taskId passed to get_job_status
    const spoofJobStatus = await callMcp(tokenA, 'tools/call', {
      name: 'get_job_status',
      arguments: { taskId: `company:${compB.orgId}:close:2026-11` },
    });
    expect(
      spoofJobStatus.status === 403 || spoofJobStatus.rpc.result?.isError === true,
    ).toBe(true);

    // 4. Foreign Company B taskId passed to standard MCP tasks/get
    const spoofTasksGet = await callMcp(tokenA, 'tasks/get', {
      taskId: `company:${compB.orgId}:close:2026-11`,
    });
    expect(spoofTasksGet.status).toBe(403);
    expect(spoofTasksGet.rpc.error?.code).toBe(-32001);
  });
});
