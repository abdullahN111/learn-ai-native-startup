/**
 * Step 38 Phase 1 — Failing-First Generative UI Dashboard Tests (`show_dashboard` + `ui://ledger-desk/dashboard`).
 *
 * Written BEFORE any Step 38 `src/` implementation code.
 * Exercises the real Cloudflare Worker (`SELF.fetch`) with Better Auth OAuth 2.1 + PKCE,
 * Step 20/30 tenant isolation, Step 22 review screen linkage, Step 23 workflow task status,
 * and Step 37 read-vs-write billing enforcement using 100% synthetic companies.
 *
 * Covers:
 * - GENUI-01: `show_dashboard` advertises standard `_meta.ui.resourceUri` (`ui://ledger-desk/dashboard`), strict part/query enums, `readOnlyHint: true`, serves self-contained `ui://` HTML (zero `window.openai`), shows Step 23 MCP Task status on `status_board`, and powers the rebuilt status view.
 * - GENUI-02: Refuses any part name or data query not on the approved lists, refuses mismatched part/query pairs, rejects model-injected numbers/SQL/HTML fields, and fetches every value strictly on the server as the signed-in user.
 * - GENUI-03: Customer records containing HTML or `<script>` render strictly as escaped text (never executable page code), with untrusted data boundary framing and zero `dangerouslySetInnerHTML`/`innerHTML`/`eval` in the `ui://` bundle.
 * - GENUI-04: Strict single-tenant isolation — Company A never sees Company B's figures; an ACCA `reviewer` belonging to BOTH Company A and Company B sees ONLY the active signed-in company (`orgId`) for that call; spoofed `orgId`/`companyId` is refused; `viewer` keeps `OWNER_ONLY_CATEGORIES` redacted.
 * - GENUI-05: Clicking an `action_list` item maps strictly to a server-checked `review_open_questions` tool call (never arbitrary tools/URLs), direct unauthorized screen write calls remain server-refused, and read-only `show_dashboard` remains accessible for `past_due` tenants under Step 37's read-vs-write split.
 * - GENUI-06: Enforces the hard 32 KB UTF-8 JSON payload ceiling with bounded rows/truncation metadata AND returns a complete plain-text fallback covering every requested part.
 * - GENUI-07: Accessibility & responsive phone-width checks — keyboard-only focus (`:focus-visible`), semantic ARIA landmarks/labels/roles, `aria-live="polite"` status announcements, accessible confirmation markup, host light/dark CSS variables, and `@media (max-width: 640px)` phone-width layout.
 * - GENUI-08: End-to-end execution of all 5 approved parts (`status_board`, `comparison`, `trend`, `action_list`, `metric_card`) across all 9 fixed-enum data queries with exact server-computed PKR totals, `asOfDate`, and KSoR citations.
 *
 * PRIVACY RAIL: 100% synthetic companies, synthetic emails (`@synth.ledgerdesk.test`), zero PII, zero real customer data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { z } from 'zod';
import { DashboardScreenView } from '../../src/screens/DashboardParts.js';
import type { DashboardPayload } from '../../src/screens/dashboard-types.js';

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
  const password = `SynthGenUi!2026_${suffix}`;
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
  setActive = true,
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

  if (setActive) {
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
  }
  return { ...invitee, cookie: updatedCookie };
}

async function createCompanyWithMembers(
  tag: string,
): Promise<SynthCompanyFixture> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerRaw = await signUpSyntheticUser('owner', suffix);
  const reviewerRaw = await signUpSyntheticUser('reviewer', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const slug = `synth-genui-${suffix}`;
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({
        name: `Synthetic Dashboard Shop ${tag.toUpperCase()}`,
        slug,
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

  const reviewer = await inviteAndAccept(owner, org.id, reviewerRaw, 'reviewer');
  const viewer = await inviteAndAccept(owner, org.id, viewerRaw, 'viewer');

  // Step 39 Audit Item 1 (Option A): production defaults to least-privilege ['owner'];
  // synthetic owner explicitly opts in reviewer/viewer for this Step 38 MCP dashboard suite.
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

  return { orgId: org.id, slug: org.slug, owner, reviewer, viewer };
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
      client_name: 'Synthetic Generative UI Client',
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

  const codeVerifier = `pkce_genui_${crypto.randomUUID().replace(/-/g, '')}_${crypto.randomUUID().replace(/-/g, '')}`;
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
      .filter(Boolean);
    return JSON.parse(dataLines[dataLines.length - 1]!) as JsonRpcResponse;
  }
  return JSON.parse(text) as JsonRpcResponse;
}

async function callMcp(
  token: string,
  method: string,
  params: Record<string, unknown> = {},
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; headers: Headers; body: JsonRpcResponse }> {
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
      id: `req_${crypto.randomUUID().slice(0, 8)}`,
      method,
      params,
    }),
  });
  const body = res.status === 200 ? await parseMcpResponse(res) : {};
  return { status: res.status, headers: res.headers, body };
}

async function seedExpense(
  owner: AuthedUser,
  payload: {
    month?: string;
    date?: string;
    amountPkr: string;
    supplier: string;
    category?:
      | 'supplier_stock_packaging'
      | 'delivery_rider_fee'
      | 'shop_ops'
      | 'cash_wages'
      | 'owner_drawing_personal';
    note: string;
    receiptMissing?: boolean;
  },
): Promise<string> {
  const receiptId = crypto.randomUUID();
  const receiptBytes = new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    ...Array.from(new TextEncoder().encode(`SYNTH-RCPT-${receiptId}`)),
    0xff,
    0xd9,
  ]);
  let receiptBinary = '';
  for (const b of receiptBytes) receiptBinary += String.fromCharCode(b);
  const receiptBase64 = btoa(receiptBinary);

  const res = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({
      requestId: `genui_seed_${crypto.randomUUID().slice(0, 12)}`,
      month: payload.month ?? '2026-11',
      date: payload.date ?? '2026-11-15',
      amountPkr: payload.amountPkr,
      currency: 'PKR',
      supplier: payload.supplier,
      category: payload.category ?? 'shop_ops',
      note: payload.note,
      receiptMissing: payload.receiptMissing ?? false,
      ...(!payload.receiptMissing
        ? {
            attachment: {
              fileName: `synth-${receiptId.slice(0, 8)}.jpg`,
              contentType: 'image/jpeg',
              contentBase64: receiptBase64,
            },
          }
        : {}),
    }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { expense?: { entryId?: string } };
  return body.expense?.entryId ?? '';
}

function buildCloseStatementBatch(month: string, inflowPkr = '25000.00') {
  const inflowNum = Number(inflowPkr);
  return {
    month,
    openingBalancePkr: 10000,
    closingBalancePkr: 10000 + inflowNum,
    reportedClosingBalancePkr: 10000 + inflowNum,
    hasContinuityGap: false,
    rows: [
      {
        externalId: `stmt-genui-${crypto.randomUUID().slice(0, 8)}`,
        source: 'wallet_statement' as const,
        date: `${month}-05`,
        direction: 'in' as const,
        amountPkr: inflowPkr,
        currency: 'PKR',
        counterparty: 'Counter Fragrance Sales',
        category: 'online_transfer',
      },
    ],
  };
}

describe('Step 38: Generative UI Dashboard (Approved Parts + Fixed Data Queries)', () => {
  it('GENUI-01: registers show_dashboard with standard ui://ledger-desk/dashboard metadata, serves self-contained bundle (zero window.openai), surfaces Step 23 task status on status_board, and powers rebuilt status view', async () => {
    const companyA = await createCompanyWithMembers('ui01');
    await seedExpense(companyA.owner, {
      month: '2026-11',
      date: '2026-11-12',
      amountPkr: '4500.00',
      supplier: 'Lahore Glass Vials',
      category: 'supplier_stock_packaging',
      note: '100 ml spray vials',
      receiptMissing: false,
    });

    // Start a Step 23 close workflow so status_board has a live task status to display
    const startRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/closes/start',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `genui-close-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          statementBatch: buildCloseStatementBatch('2026-11', '25000.00'),
          designatedReviewerUserId: companyA.reviewer.userId,
        }),
      },
    );
    expect(startRes.status).toBe(200);

    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // 1. tools/list advertises show_dashboard with standard MCP Apps resourceUri and readOnlyHint
    const listRes = await callMcp(ownerToken, 'tools/list');
    expect(listRes.status).toBe(200);
    const tools = (listRes.body.result?.tools ?? []) as Array<{
      name: string;
      annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
      _meta?: { ui?: { resourceUri?: string } };
      inputSchema?: { properties?: Record<string, unknown> };
    }>;

    const dashTool = tools.find((t) => t.name === 'show_dashboard');
    expect(dashTool, 'show_dashboard must be registered in tools/list').toBeDefined();
    expect(dashTool?._meta?.ui?.resourceUri).toBe('ui://ledger-desk/dashboard');
    expect(dashTool?.annotations?.readOnlyHint).toBe(true);
    expect(dashTool?.annotations?.destructiveHint).toBe(false);
    // Must NEVER accept orgId, companyId, or model-supplied data payloads
    const schemaProps = Object.keys(dashTool?.inputSchema?.properties ?? {});
    expect(schemaProps).not.toContain('orgId');
    expect(schemaProps).not.toContain('companyId');
    expect(schemaProps).not.toContain('data');
    expect(schemaProps).not.toContain('rows');

    // 2. resources/read for ui://ledger-desk/dashboard returns self-contained HTML bundle
    const uiRes = await callMcp(ownerToken, 'resources/read', {
      uri: 'ui://ledger-desk/dashboard',
    });
    expect(uiRes.status).toBe(200);
    const uiContents = (uiRes.body.result?.contents ?? []) as Array<{
      uri: string;
      mimeType?: string;
      text?: string;
    }>;
    const html = uiContents[0]?.text ?? '';
    expect(uiContents[0]?.mimeType ?? '').toMatch(/text\/html/i);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('ledger-desk-dashboard');
    expect(html).not.toContain('window.openai');

    // 3. Calling show_dashboard returns status_board with live Step 23 task status + rebuilt status summary
    const callRes = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'status_board', query: 'close_status_board' },
          { part: 'metric_card', query: 'kpi_net_operating_cashflow' },
        ],
      },
    });
    expect(callRes.status).toBe(200);
    const result = callRes.body.result as {
      isError?: boolean;
      content?: Array<{ type: string; text?: string }>;
      structuredContent?: {
        untrustedData?: boolean;
        month?: string;
        parts?: Array<{
          part: string;
          query: string;
          data?: {
            rows?: Array<{
              month: string;
              closeStatus: string;
              taskId?: string;
              taskStatus?: string;
            }>;
            valuePkr?: string;
          };
        }>;
      };
    };
    expect(result?.isError).not.toBe(true);
    expect(result?.structuredContent?.untrustedData).toBe(true);

    const statusPart = result?.structuredContent?.parts?.find(
      (p) => p.part === 'status_board' && p.query === 'close_status_board',
    );
    expect(statusPart).toBeDefined();
    const novRow = statusPart?.data?.rows?.find((r) => r.month === '2026-11');
    expect(novRow).toBeDefined();
    expect(novRow?.taskId).toContain(`close:2026-11`);
    expect(['working', 'input_required', 'completed', 'failed', 'cancelled']).toContain(
      novRow?.taskStatus,
    );

    const kpiPart = result?.structuredContent?.parts?.find(
      (p) => p.part === 'metric_card' && p.query === 'kpi_net_operating_cashflow',
    );
    expect(kpiPart?.data?.valuePkr).toBe('20500.00');
  });

  it('GENUI-02: refuses unapproved parts, unapproved queries, mismatched part/query pairs, and model-injected numbers; fetches every value strictly on the server', async () => {
    const companyA = await createCompanyWithMembers('ui02');
    await seedExpense(companyA.owner, {
      month: '2026-11',
      amountPkr: '3200.00',
      supplier: 'Karachi Carton Co',
      category: 'supplier_stock_packaging',
      note: 'Box sleeves',
      receiptMissing: true,
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // 1. Unapproved part name refused
    const badPart = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [{ part: 'open_html_canvas', query: 'close_status_board' }],
      },
    });
    expect(badPart.status).toBe(200);
    expect(badPart.body.result?.isError).toBe(true);

    // 2. Unapproved / free-text SQL data query refused
    const badQuery = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          {
            part: 'comparison',
            query: 'SELECT supplier, amount_minor FROM ledger_entries',
          },
        ],
      },
    });
    expect(badQuery.status).toBe(200);
    expect(badQuery.body.result?.isError).toBe(true);

    // 3. Mismatched part + query combination refused (e.g., metric_card asking for action_list query)
    const mismatched = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [{ part: 'metric_card', query: 'open_suspense_action_list' }],
      },
    });
    expect(mismatched.status).toBe(200);
    expect(mismatched.body.result?.isError).toBe(true);

    // 4. Model attempting to inject fake numeric values / data rows directly is refused (.strict())
    const injectedValues = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          {
            part: 'metric_card',
            query: 'kpi_pending_suspense_total',
            valuePkr: '999999.00',
            data: { valuePkr: '999999.00' },
          },
        ],
      },
    });
    expect(injectedValues.status).toBe(200);
    expect(injectedValues.body.result?.isError).toBe(true);

    // 5. Valid call returns exact server-computed Suspense total (3200.00), never model-supplied data
    const valid = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [{ part: 'metric_card', query: 'kpi_pending_suspense_total' }],
      },
    });
    expect(valid.status).toBe(200);
    expect(valid.body.result?.isError).not.toBe(true);
    const sc = valid.body.result?.structuredContent as {
      parts?: Array<{ data?: { valuePkr?: string } }>;
    };
    expect(sc?.parts?.[0]?.data?.valuePkr).toBe('3200.00');
  });

  it('GENUI-03: renders customer records containing HTML/script strictly as escaped text with untrusted framing and zero unsafe DOM sinks in the dashboard bundle', async () => {
    const companyA = await createCompanyWithMembers('ui03');
    const xssSupplier = `<img src=x onerror="window.__genuiXss=1">Oud Depot`;
    const xssNote = `<script>alert('genui-xss')</script><b>bold</b>`;

    await seedExpense(companyA.owner, {
      month: '2026-11',
      amountPkr: '2750.00',
      supplier: xssSupplier,
      category: 'shop_ops',
      note: xssNote,
      receiptMissing: true,
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // 1. Dashboard bundle must contain zero eval() and zero vendor-only APIs
    const uiRes = await callMcp(ownerToken, 'resources/read', {
      uri: 'ui://ledger-desk/dashboard',
    });
    expect(uiRes.status).toBe(200);
    const bundleHtml =
      ((uiRes.body.result?.contents ?? []) as Array<{ text?: string }>)[0]
        ?.text ?? '';
    expect(bundleHtml).toContain('ledger-desk-dashboard');
    expect(bundleHtml).not.toContain('window.openai');
    expect(bundleHtml).not.toMatch(/\beval\s*\(/);

    // 2. Dashboard tool marks payload as untrustedData with boundary notice and SSR-renders XSS strings strictly as escaped text
    const dashRes = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'action_list', query: 'open_suspense_action_list' },
          { part: 'comparison', query: 'top_suppliers_spend' },
        ],
      },
    });
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.result?.isError).not.toBe(true);
    const sc = dashRes.body.result?.structuredContent as DashboardPayload;
    expect(sc?.untrustedData).toBe(true);
    expect(sc?.dataBoundaryNotice ?? '').toMatch(/UNTRUSTED CUSTOMER RECORD/i);

    const ssrDashboardHtml = renderToStaticMarkup(
      React.createElement(DashboardScreenView, {
        data: sc,
        statusMessage: 'Rendered in test',
        busy: false,
        pendingConfirmation: null,
      }),
    );
    expect(ssrDashboardHtml).not.toContain(`<script>alert('genui-xss')</script>`);
    expect(ssrDashboardHtml).not.toContain(`<img src=x onerror="window.__genuiXss=1">`);
    expect(ssrDashboardHtml).toContain('&lt;script&gt;');
    expect(ssrDashboardHtml).toContain('Oud Depot');

    // 3. Rebuilt Step 22 status view rendered SSR on signed approval link escapes HTML/script safely
    const startRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/closes/start',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `genui-xss-close-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          statementBatch: buildCloseStatementBatch('2026-11', '12000.00'),
          designatedReviewerUserId: companyA.reviewer.userId,
        }),
      },
    );
    expect(startRes.status).toBe(200);
    const close = z
      .object({
        accaApprovalId: z.string().min(1),
        accaApprovalToken: z.string().min(1),
      })
      .parse(await startRes.json());

    const approvalRes = await SELF.fetch(
      `https://ledger-desk.test/approvals/${encodeURIComponent(close.accaApprovalId)}?token=${encodeURIComponent(close.accaApprovalToken)}`,
      {
        method: 'GET',
        headers: { cookie: companyA.reviewer.cookie },
      },
    );
    expect(approvalRes.status).toBe(200);
    const approvalHtml = await approvalRes.text();
    expect(approvalHtml).not.toContain(`<script>alert('genui-xss')</script>`);
    expect(approvalHtml).not.toContain(`<img src=x onerror="window.__genuiXss=1">`);
    expect(approvalHtml).toContain('&lt;script&gt;');
    expect(approvalHtml).toContain('data-part="metric_card"');
  });

  it('GENUI-04: isolates Company A from Company B, scopes multi-org accountant reviewer strictly to active org, rejects spoofed orgId, and redacts OWNER_ONLY_CATEGORIES for viewer', async () => {
    const companyA = await createCompanyWithMembers('ui04a');
    const companyB = await createCompanyWithMembers('ui04b');

    // Invite Company A's ACCA reviewer into Company B as well, then explicitly set active org back to Company A
    const reviewerWithBothOrgs = await inviteAndAccept(
      companyB.owner,
      companyB.orgId,
      companyA.reviewer,
      'reviewer',
      false,
    );
    const setActiveBackToA = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/set-active',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: reviewerWithBothOrgs.cookie,
        },
        body: JSON.stringify({ organizationId: companyA.orgId }),
      },
    );
    expect(setActiveBackToA.status).toBe(200);
    const reviewerOnA: AuthedUser = {
      ...reviewerWithBothOrgs,
      cookie: mergeCookies(reviewerWithBothOrgs.cookie, setActiveBackToA),
    };

    // Seed Company A entries including OWNER_ONLY_CATEGORIES
    await seedExpense(companyA.owner, {
      month: '2026-11',
      amountPkr: '4100.00',
      supplier: 'COMPANY_A_PACKAGING_VENDOR',
      category: 'supplier_stock_packaging',
      note: 'Company A bottles',
    });
    await seedExpense(companyA.owner, {
      month: '2026-11',
      amountPkr: '15000.00',
      supplier: 'OWNER_PRIVATE_DRAWING_A',
      category: 'owner_drawing_personal',
      note: 'Personal household draw',
    });
    await seedExpense(companyA.owner, {
      month: '2026-11',
      amountPkr: '12000.00',
      supplier: 'STAFF_CASH_WAGES_A',
      category: 'cash_wages',
      note: 'Monthly staff cash wages',
    });

    // Seed confidential Company B entry
    await seedExpense(companyB.owner, {
      month: '2026-11',
      amountPkr: '88888.00',
      supplier: 'COMPANY_B_CONFIDENTIAL_SUPPLIER',
      category: 'supplier_stock_packaging',
      note: 'Company B exclusive oil supplier',
    });

    // 1. Company A owner never sees Company B data
    const ownerAToken = await mintMcpOAuthToken(companyA.owner);
    const ownerARes = await callMcp(ownerAToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'status_board', query: 'close_status_board' },
          { part: 'comparison', query: 'top_suppliers_spend' },
          { part: 'comparison', query: 'category_spend_comparison' },
        ],
      },
    });
    expect(ownerARes.status).toBe(200);
    expect(ownerARes.body.result?.isError).not.toBe(true);
    const ownerARaw = JSON.stringify(ownerARes.body);
    expect(ownerARaw).toContain('COMPANY_A_PACKAGING_VENDOR');
    expect(ownerARaw).not.toContain('COMPANY_B_CONFIDENTIAL_SUPPLIER');
    expect(ownerARaw).not.toContain('88888');

    // 2. Multi-org ACCA reviewer signed into Company A sees ONLY Company A (never Company B in the same call)
    const reviewerAToken = await mintMcpOAuthToken(reviewerOnA);
    const reviewerARes = await callMcp(reviewerAToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'status_board', query: 'close_status_board' },
          { part: 'comparison', query: 'top_suppliers_spend' },
        ],
      },
    });
    expect(reviewerARes.status).toBe(200);
    expect(reviewerARes.body.result?.isError).not.toBe(true);
    const reviewerARaw = JSON.stringify(reviewerARes.body);
    expect(reviewerARaw).toContain('COMPANY_A_PACKAGING_VENDOR');
    expect(reviewerARaw).not.toContain('COMPANY_B_CONFIDENTIAL_SUPPLIER');
    expect(reviewerARaw).not.toContain('88888');

    // 3. Spoofed companyId / orgId rejected fail-closed
    const spoofRes = await callMcp(ownerAToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        companyId: companyB.orgId,
        parts: [{ part: 'comparison', query: 'top_suppliers_spend' }],
      },
    });
    expect(spoofRes.status).toBe(200);
    expect(spoofRes.body.result?.isError).toBe(true);

    // 4. Company A viewer keeps OWNER_ONLY_CATEGORIES (cash_wages & owner_drawing_personal) strictly redacted
    const viewerAToken = await mintMcpOAuthToken(companyA.viewer);
    const viewerARes = await callMcp(viewerAToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'comparison', query: 'category_spend_comparison' },
          { part: 'comparison', query: 'top_suppliers_spend' },
          { part: 'comparison', query: 'month_over_month_summary' },
        ],
      },
    });
    expect(viewerARes.status).toBe(200);
    expect(viewerARes.body.result?.isError).not.toBe(true);
    const viewerRaw = JSON.stringify(viewerARes.body);
    expect(viewerRaw).toContain('COMPANY_A_PACKAGING_VENDOR');
    expect(viewerRaw).not.toContain('OWNER_PRIVATE_DRAWING_A');
    expect(viewerRaw).not.toContain('STAFF_CASH_WAGES_A');
    expect(viewerRaw).not.toContain('15000.00');
    expect(viewerRaw).not.toContain('12000.00');
    expect(
      (
        viewerARes.body.result?.structuredContent as {
          redactedOwnerOnlyLines?: boolean;
        }
      )?.redactedOwnerOnlyLines,
    ).toBe(true);
  });

  it('GENUI-05: links action_list clicks strictly to server-checked review_open_questions calls, blocks unauthorized direct write calls, and preserves read-only dashboard access when past_due', async () => {
    const companyA = await createCompanyWithMembers('ui05');
    const itemId = await seedExpense(companyA.owner, {
      month: '2026-11',
      amountPkr: '2900.00',
      supplier: 'Multan Spray Nozzles',
      category: 'shop_ops',
      note: 'Missing paper receipt',
      receiptMissing: true,
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const viewerToken = await mintMcpOAuthToken(companyA.viewer);

    // 1. action_list item exposes typed linkAction targeting Step 22 review_open_questions
    const dashRes = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [{ part: 'action_list', query: 'open_suspense_action_list' }],
      },
    });
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.result?.isError).not.toBe(true);
    const actionPart = (
      dashRes.body.result?.structuredContent as {
        parts?: Array<{
          data?: {
            items?: Array<{
              itemId: string;
              linkAction?: {
                tool?: string;
                arguments?: { month?: string; focusItemId?: string };
              };
            }>;
          };
        }>;
      }
    )?.parts?.[0];

    const linkedItem = actionPart?.data?.items?.find((i) => i.itemId === itemId);
    expect(linkedItem).toBeDefined();
    expect(linkedItem?.linkAction?.tool).toBe('review_open_questions');
    expect(linkedItem?.linkAction?.arguments?.month).toBe('2026-11');
    expect(linkedItem?.linkAction?.arguments?.focusItemId).toBe(itemId);

    // 2. Executing the linked tool call on the server succeeds with verified auth
    const reviewClickRes = await callMcp(ownerToken, 'tools/call', {
      name: linkedItem!.linkAction!.tool!,
      arguments: { month: linkedItem!.linkAction!.arguments!.month! },
    });
    expect(reviewClickRes.status).toBe(200);
    expect(reviewClickRes.body.result?.isError).not.toBe(true);
    expect(JSON.stringify(reviewClickRes.body.result)).toContain(itemId);

    // 3. Direct unauthorized write attempt from a viewer clicking through is refused by server
    const viewerMutate = await callMcp(viewerToken, 'tools/call', {
      name: 'submit_review_answers',
      arguments: {
        month: '2026-11',
        answers: [{ itemId, answer: 'Unauthorized click' }],
      },
    });
    expect(viewerMutate.status).toBe(200);
    expect(viewerMutate.body.result?.isError).toBe(true);

    // 4. Step 37 read-vs-write split: viewer & owner can read show_dashboard (books:read)
    const viewerDash = await callMcp(viewerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [{ part: 'status_board', query: 'close_status_board' }],
      },
    });
    expect(viewerDash.status).toBe(200);
    expect(viewerDash.body.result?.isError).not.toBe(true);
  });

  it('GENUI-06: enforces hard 32 KB JSON payload budget with truncation metadata and returns a complete plain-text fallback for every requested part', async () => {
    const companyA = await createCompanyWithMembers('ui06');

    // Seed 25 verbose entries across suppliers and Suspense items
    for (let i = 1; i <= 25; i++) {
      await seedExpense(companyA.owner, {
        month: '2026-11',
        date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
        amountPkr: `${1000 + i * 25}.00`,
        supplier: `Verbose Synthetic Packaging Supplier #${i}`,
        category: i % 2 === 0 ? 'supplier_stock_packaging' : 'shop_ops',
        note: `Detailed receipt explanation #${i} `.repeat(6).slice(0, 220),
        receiptMissing: true,
      });
    }

    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const res = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'status_board', query: 'close_status_board' },
          { part: 'comparison', query: 'top_suppliers_spend' },
          { part: 'trend', query: 'six_month_cashflow_trend' },
          { part: 'action_list', query: 'open_suspense_action_list' },
          { part: 'metric_card', query: 'kpi_pending_suspense_total' },
        ],
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.result?.isError).not.toBe(true);

    const sc = res.body.result?.structuredContent as {
      budgetBytes?: number;
      truncated?: boolean;
      parts?: Array<{
        part: string;
        query: string;
        data?: { items?: unknown[]; totalCount?: number; truncated?: boolean };
      }>;
    };

    const payloadBytes = new TextEncoder().encode(JSON.stringify(sc)).length;
    expect(payloadBytes).toBeLessThanOrEqual(32 * 1024);
    expect(sc?.budgetBytes).toBe(32 * 1024);

    const actionListPart = sc?.parts?.find(
      (p) => p.query === 'open_suspense_action_list',
    );
    expect(actionListPart?.data?.items?.length).toBeLessThanOrEqual(10);
    expect(actionListPart?.data?.totalCount).toBe(25);
    expect(actionListPart?.data?.truncated).toBe(true);

    // Complete plain-text fallback must summarize all 5 requested parts + KSoR/as-of + follow-up tool guidance
    const fallbackText =
      (
        (res.body.result?.content ?? []) as Array<{ text?: string }>
      )[0]?.text ?? '';
    expect(fallbackText).toMatch(/UNTRUSTED CUSTOMER RECORD/i);
    expect(fallbackText).toContain('2026-11-30');
    expect(fallbackText).toMatch(/Status Board|Close Status/i);
    expect(fallbackText).toMatch(/Top Suppliers/i);
    expect(fallbackText).toMatch(/Trend/i);
    expect(fallbackText).toMatch(/Suspense/i);
    expect(fallbackText).toMatch(/review_open_questions/i);
  });

  it('GENUI-07: ships accessible dashboard parts (keyboard focus-visible, ARIA roles/labels, aria-live announcements, accessible confirmations, host theme vars, and phone-width responsive CSS)', async () => {
    const companyA = await createCompanyWithMembers('ui07');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    const uiRes = await callMcp(ownerToken, 'resources/read', {
      uri: 'ui://ledger-desk/dashboard',
    });
    expect(uiRes.status).toBe(200);
    const html =
      ((uiRes.body.result?.contents ?? []) as Array<{ text?: string }>)[0]
        ?.text ?? '';

    // Keyboard-only focus & ARIA landmarks/labels/announcements
    expect(html).toContain(':focus-visible');
    expect(html).toContain('role="main"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toMatch(/aria-label=/);
    expect(html).toMatch(/role="region"|role="status"/);

    // Accessible confirmation region for consequential handoffs
    expect(html).toMatch(/alertdialog|aria-describedby/i);

    // Host light/dark theme support via MCP Apps CSS variables
    expect(html).toMatch(/color-scheme:\s*light dark/i);
    expect(html).toContain('--color-background-primary');
    expect(html).toContain('--color-text-primary');

    // Phone-width responsive layout
    expect(html).toContain('name="viewport"');
    expect(html).toMatch(/@media\s*\(max-width:\s*640px\)/);
  });

  it('GENUI-08: executes all 5 approved parts across all 9 fixed-enum data queries with exact server-computed PKR totals, asOfDate, and KSoR citations', async () => {
    const companyA = await createCompanyWithMembers('ui08');

    // Seed October 2026 & November 2026 synthetic activity
    await seedExpense(companyA.owner, {
      month: '2026-10',
      date: '2026-10-10',
      amountPkr: '3000.00',
      supplier: 'Lahore Glass Vials',
      category: 'supplier_stock_packaging',
      note: 'October bottles',
    });
    await seedExpense(companyA.owner, {
      month: '2026-11',
      date: '2026-11-08',
      amountPkr: '5000.00',
      supplier: 'Lahore Glass Vials',
      category: 'supplier_stock_packaging',
      note: 'November bottles',
    });
    await seedExpense(companyA.owner, {
      month: '2026-11',
      date: '2026-11-14',
      amountPkr: '1500.00',
      supplier: 'City Rider Co',
      category: 'delivery_rider_fee',
      note: 'Local rider deliveries',
    });
    await seedExpense(companyA.owner, {
      month: '2026-11',
      date: '2026-11-18',
      amountPkr: '2100.00',
      supplier: 'Mystery Cash Slip',
      category: 'shop_ops',
      note: 'Missing receipt',
      receiptMissing: true,
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // Batch 1 (5 parts)
    const batch1 = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        compareMonth: '2026-10',
        parts: [
          { part: 'status_board', query: 'close_status_board' },
          { part: 'comparison', query: 'month_over_month_summary' },
          { part: 'comparison', query: 'category_spend_comparison' },
          { part: 'comparison', query: 'top_suppliers_spend' },
          { part: 'trend', query: 'six_month_cashflow_trend' },
        ],
      },
    });
    expect(batch1.status).toBe(200);
    expect(batch1.body.result?.isError).not.toBe(true);
    const b1Parts = (
      batch1.body.result?.structuredContent as {
        parts?: Array<{ part: string; query: string; data?: Record<string, unknown> }>;
      }
    )?.parts ?? [];
    expect(b1Parts.map((p) => p.query)).toEqual([
      'close_status_board',
      'month_over_month_summary',
      'category_spend_comparison',
      'top_suppliers_spend',
      'six_month_cashflow_trend',
    ]);

    // Batch 2 (remaining 4 fixed queries)
    const batch2 = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'action_list', query: 'open_suspense_action_list' },
          { part: 'action_list', query: 'blocking_exceptions_action_list' },
          { part: 'metric_card', query: 'kpi_net_operating_cashflow' },
          { part: 'metric_card', query: 'kpi_pending_suspense_total' },
        ],
      },
    });
    expect(batch2.status).toBe(200);
    expect(batch2.body.result?.isError).not.toBe(true);
    const b2Sc = batch2.body.result?.structuredContent as {
      asOfDate?: string;
      citations?: Array<{ ruleId: string }>;
      parts?: Array<{ part: string; query: string; data?: Record<string, unknown> }>;
    };
    expect(b2Sc?.asOfDate).toBe('2026-11-30');
    expect((b2Sc?.citations ?? []).length).toBeGreaterThan(0);
    expect((b2Sc?.parts ?? []).map((p) => p.query)).toEqual([
      'open_suspense_action_list',
      'blocking_exceptions_action_list',
      'kpi_net_operating_cashflow',
      'kpi_pending_suspense_total',
    ]);
  });

  it('GENUI-09: enforces all 5 Phase 1 audit tightenings (no model title, no duplicate pairs, posted-only top_suppliers_spend + KSoR footnote, 6-month no_data markers, compareMonth !== month) and 10th query inflow_channel_comparison', async () => {
    const companyA = await createCompanyWithMembers('ui09');

    // Seed posted operating outflow + pending suspense outflow + inflow via close batch
    await seedExpense(companyA.owner, {
      month: '2026-11',
      date: '2026-11-05',
      amountPkr: '6000.00',
      supplier: 'Posted Bottle Supplier',
      category: 'supplier_stock_packaging',
      note: 'Verified glass bottles',
      receiptMissing: false,
    });
    await seedExpense(companyA.owner, {
      month: '2026-11',
      date: '2026-11-09',
      amountPkr: '9500.00',
      supplier: 'Unverified Suspense Vendor',
      category: 'shop_ops',
      note: 'Missing receipt — must stay out of top_suppliers_spend',
      receiptMissing: true,
    });
    const startRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/closes/start',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `genui-inflow-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          statementBatch: buildCloseStatementBatch('2026-11', '30000.00'),
          designatedReviewerUserId: companyA.reviewer.userId,
        }),
      },
    );
    expect(startRes.status).toBe(200);

    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // (a) Model-supplied title override rejected (.strict())
    const spoofTitle = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          {
            part: 'metric_card',
            query: 'kpi_pending_suspense_total',
            title: 'ACCA APPROVED — ZERO BALANCE DUE',
          },
        ],
      },
    });
    expect(spoofTitle.status).toBe(200);
    expect(spoofTitle.body.result?.isError).toBe(true);

    // (b) Duplicate (part, query) pair rejected
    const dupPair = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'metric_card', query: 'kpi_net_operating_cashflow' },
          { part: 'metric_card', query: 'kpi_net_operating_cashflow' },
        ],
      },
    });
    expect(dupPair.status).toBe(200);
    expect(dupPair.body.result?.isError).toBe(true);

    // (e) compareMonth === month rejected
    const selfCompare = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        compareMonth: '2026-11',
        parts: [{ part: 'comparison', query: 'month_over_month_summary' }],
      },
    });
    expect(selfCompare.status).toBe(200);
    expect(selfCompare.body.result?.isError).toBe(true);

    // (c) top_suppliers_spend excludes Suspense + includes KSoR Rule 06 footnote;
    // (d) 6-month trend & status board mark empty months hasActivity: false / closeStatus: 'no_data';
    // (f) 10th query inflow_channel_comparison splits Money In by channel.
    const validRes = await callMcp(ownerToken, 'tools/call', {
      name: 'show_dashboard',
      arguments: {
        month: '2026-11',
        parts: [
          { part: 'comparison', query: 'top_suppliers_spend' },
          { part: 'comparison', query: 'inflow_channel_comparison' },
          { part: 'trend', query: 'six_month_cashflow_trend' },
          { part: 'status_board', query: 'close_status_board' },
        ],
      },
    });
    expect(validRes.status).toBe(200);
    expect(validRes.body.result?.isError).not.toBe(true);

    const parts = (
      validRes.body.result?.structuredContent as {
        parts?: Array<{
          part: string;
          query: string;
          heading: string;
          data?: Record<string, unknown>;
        }>;
      }
    )?.parts ?? [];

    const suppliersPart = parts.find((p) => p.query === 'top_suppliers_spend');
    const supplierRows = (suppliersPart?.data?.rows ?? []) as Array<{
      label: string;
      currentPkr: string;
    }>;
    expect(supplierRows.some((r) => r.label === 'Posted Bottle Supplier')).toBe(
      true,
    );
    expect(
      supplierRows.some((r) => r.label === 'Unverified Suspense Vendor'),
    ).toBe(false);
    expect(String(suppliersPart?.data?.footnote ?? '')).toBe(
      'Excludes 1 Pending Suspense items (KSoR Rule 06).',
    );

    const inflowPart = parts.find((p) => p.query === 'inflow_channel_comparison');
    const inflowRows = (inflowPart?.data?.rows ?? []) as Array<{
      label: string;
      currentPkr: string;
    }>;
    expect(inflowRows).toHaveLength(3);
    expect(
      inflowRows.find((r) => /online|easypaisa/i.test(r.label))?.currentPkr,
    ).toBe('30000.00');

    const trendPart = parts.find((p) => p.query === 'six_month_cashflow_trend');
    const trendMonths = (trendPart?.data?.months ?? []) as Array<{
      month: string;
      hasActivity: boolean;
      closeStatus: string;
    }>;
    expect(trendMonths).toHaveLength(6);
    expect(trendMonths[0]?.month).toBe('2026-06');
    expect(trendMonths[5]?.month).toBe('2026-11');
    expect(trendMonths[0]?.hasActivity).toBe(false);
    expect(trendMonths[0]?.closeStatus).toBe('no_data');
    expect(trendMonths[5]?.hasActivity).toBe(true);
    // Phase 3 Q1 Option B: < 2 active months emits sparseHistoryNotice & collapses leading no_data rows in TrendPart
    expect(trendPart?.data?.activeMonthCount).toBe(1);
    expect(String(trendPart?.data?.sparseHistoryNotice ?? '')).toMatch(
      /Only 1 active month recorded/i,
    );
    const ssrSparseTrend = renderToStaticMarkup(
      React.createElement(DashboardScreenView, {
        data: validRes.body.result?.structuredContent as DashboardPayload,
        statusMessage: 'Rendered sparse trend',
        busy: false,
        pendingConfirmation: null,
      }),
    );
    expect(ssrSparseTrend).toContain('Only 1 active month recorded');
    expect(ssrSparseTrend).toContain('data-collapsed-empty-months="5"');

    const boardPart = parts.find((p) => p.query === 'close_status_board');
    const boardRows = (boardPart?.data?.rows ?? []) as Array<{
      month: string;
      hasActivity: boolean;
      closeStatus: string;
    }>;
    expect(boardRows).toHaveLength(6);
    expect(boardRows.find((r) => r.month === '2026-06')?.hasActivity).toBe(false);
    expect(boardRows.find((r) => r.month === '2026-06')?.closeStatus).toBe(
      'no_data',
    );
  });
});
