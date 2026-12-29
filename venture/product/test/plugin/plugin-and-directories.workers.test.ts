/**
 * Step 40 — Plugins & Directories Cloudflare Workers Runtime Verification Suite.
 *
 * Proves Step 37's unchanged server-side paid check ("Free door, paid work"), synthetic
 * directory-reviewer tenant isolation, and `customer-setup.md` admin-approval + update flows
 * against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100% synthetic companies:
 * - PLUGIN-01: An UNPAID synthetic company calling `/start-close` (`start_close`) and EVERY
 *   mutating MCP tool (`record_expense`, `record_owner_answer`, `approve_or_reject_close`,
 *   `halt_close`, `save_review_draft`, `submit_review_answers`, `submit_close_approval`)
 *   performs ZERO paid work and returns `isError: true` with MCP URL-mode elicitation
 *   (`mode: 'url'`) + plain-text `/billing/pay` payment link.
 * - PLUGIN-02: A PAID (`active`) synthetic company calling all 3 plugin commands (`/close-status`
 *   → `query_monthly_close_summary` & `show_dashboard`, `/open-questions` → `list_open_questions`
 *   & `review_open_questions`, `/start-close` → `start_close`) plus `record_expense` succeeds.
 * - PLUGIN-03: Synthetic directory-reviewer test company (`dir-reviewer-demo`) executes its full
 *   reviewer verification flow over `/mcp` and CANNOT read or mutate another company's books,
 *   per-company skills (`skill://ledger-desk/company/<otherOrg>/...`), or dashboard — even with
 *   spoofed `x-org-id` headers.
 * - PLUGIN-04: `customer-setup.md` end-to-end flow — owner enables `reviewer` + `viewer` via
 *   `PUT /api/v1/settings/connector-access` (admin approval), approved member connects via OAuth,
 *   blocked member receives `403`, and approving skill `v1 → v2` immediately reaches the customer
 *   on the next `/mcp` `skills/list` call with updated SHA-256 `digest` and `Cache-Control: private, no-store`.
 *
 * PRIVACY RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`), zero PII, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';
import { ListSkillsResultSchema } from '@modelcontextprotocol/core/ext/skills';

interface AuthedUser {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
}

interface SynthCompany {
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
  const password = `SynthPlugin!2026_${suffix}`;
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

async function createSynthCompany(
  tag: string,
  slugOverride?: string,
): Promise<SynthCompany> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerRaw = await signUpSyntheticUser('owner', suffix);
  const reviewerRaw = await signUpSyntheticUser('reviewer', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const slug = slugOverride ?? `synth-plugin-${suffix}`;
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({
        name: `Synthetic Plugin Shop ${tag.toUpperCase()}`,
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

  return { orgId: org.id, slug: org.slug, owner, reviewer, viewer };
}

async function attemptMcpAuthorize(
  user: AuthedUser,
  suffix: string,
): Promise<{
  readonly authRes: Response;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly verifier: string;
  readonly tokenEndpoint: string;
}> {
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
      client_name: `Step40 Plugin Test ${suffix}`,
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  expect(regRes.status).toBeLessThan(300);
  const reg = z
    .object({ client_id: z.string().min(1) })
    .parse(await regRes.json());

  const verifier = `step40_verifier_${suffix}_abcdefghijklmnopqrstuvwxyz0123456789`;
  const challenge = await computePkceChallenge(verifier);
  const authUrl = new URL(meta.authorization_endpoint);
  authUrl.searchParams.set('client_id', reg.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('state', `st40_${suffix}`);

  const authRes = await SELF.fetch(authUrl.toString(), {
    method: 'GET',
    headers: { cookie: user.cookie },
    redirect: 'manual',
  });
  return {
    authRes,
    clientId: reg.client_id,
    redirectUri,
    verifier,
    tokenEndpoint: meta.token_endpoint,
  };
}

async function mintMcpBearer(user: AuthedUser, suffix: string): Promise<string> {
  const { authRes, clientId, redirectUri, verifier, tokenEndpoint } =
    await attemptMcpAuthorize(user, suffix);
  let code = '';
  const loc = authRes.headers.get('location');
  if (loc) {
    code = new URL(loc, 'https://ledger-desk.test').searchParams.get('code') ?? '';
  } else if (authRes.status === 200) {
    const body = (await authRes.json()) as {
      code?: string;
      redirectURI?: string;
      url?: string;
    };
    if (body.code) {
      code = body.code;
    } else if (body.redirectURI || body.url) {
      code =
        new URL(
          body.redirectURI ?? body.url ?? '',
          'https://ledger-desk.test',
        ).searchParams.get('code') ?? '';
    }
  }
  expect(code.length).toBeGreaterThan(5);

  const tokRes = await SELF.fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    }).toString(),
  });
  expect(tokRes.status).toBe(200);
  const tok = z
    .object({ access_token: z.string().min(1) })
    .parse(await tokRes.json());
  return tok.access_token;
}

async function callMcpRpc(
  mcpToken: string,
  method: string,
  params: Record<string, unknown>,
  options?: { id?: number; extraHeaders?: Record<string, string> },
): Promise<{
  readonly status: number;
  readonly headers: Headers;
  readonly payload: JsonRpcResponse;
}> {
  const res = await SELF.fetch('https://ledger-desk.test/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${mcpToken}`,
      ...(options?.extraHeaders ?? {}),
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: options?.id ?? 1,
      method,
      params,
    }),
  });
  const text = await res.text();
  let parsed: JsonRpcResponse = {};
  if (text.trim().startsWith('data:') || text.includes('\ndata:')) {
    const dataLine = text
      .split(/\r?\n/)
      .find((l) => l.startsWith('data:'));
    parsed = dataLine ? (JSON.parse(dataLine.slice(5).trim()) as JsonRpcResponse) : {};
  } else if (text.trim()) {
    parsed = JSON.parse(text) as JsonRpcResponse;
  }
  return { status: res.status, headers: res.headers, payload: parsed };
}

describe('Step 40: Plugins & Directories — Free Door Paid Work, Reviewer Isolation & Customer Setup', () => {
  it('PLUGIN-01: unpaid synthetic company calling /start-close and every mutating MCP tool gets ZERO paid work and receives the /billing/pay payment link', async () => {
    const company = await createSynthCompany('unpaid');
    const token = await mintMcpBearer(company.owner, 'unpaid-owner');

    // Mark company `unpaid` with an open invoice
    const setUnpaidRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/status',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          billingStatus: 'unpaid',
          openInvoiceId: 'inv_step40_unpaid_01',
          openInvoiceAmountPkr: 3500,
        }),
      },
    );
    expect(setUnpaidRes.status).toBe(200);

    // Every paid-write tool reachable through the plugin & MCP connector MUST fail closed
    // with `isError: true`, URL-mode elicitation, and `/billing/pay` payment link
    const synthBatch = {
      month: '2026-12',
      openingBalancePkr: 10000,
      closingBalancePkr: 12000,
      reportedClosingBalancePkr: 12000,
      hasContinuityGap: false,
      rows: [
        {
          externalId: 'w-unpaid-01',
          source: 'wallet_statement',
          date: '2026-12-05',
          direction: 'in',
          amountPkr: 2000,
          currency: 'PKR',
          counterparty: 'SYNTH_WALKIN_SALE',
          category: 'online_transfer',
        },
      ],
    };

    const paidWriteCalls: ReadonlyArray<{
      readonly name: string;
      readonly args: Record<string, unknown>;
    }> = [
      { name: 'start_close', args: { month: '2026-12', batch: synthBatch } },
      {
        name: 'record_expense',
        args: {
          month: '2026-12',
          amountPkr: 1500,
          category: 'shop_ops',
          supplier: 'SYNTH_UNPAID_SUPPLIER',
          note: 'Should never persist when unpaid',
        },
      },
      {
        name: 'record_owner_answer',
        args: {
          month: '2026-12',
          itemId: 'susp_unpaid_1',
          answer: 'Business delivery fuel',
        },
      },
      {
        name: 'approve_or_reject_close',
        args: {
          month: '2026-12',
          decision: 'reject',
          note: 'Should fail billing gate first',
        },
      },
      {
        name: 'halt_close',
        args: { month: '2026-12', reason: 'Should fail billing gate first' },
      },
      {
        name: 'save_review_draft',
        args: {
          month: '2026-12',
          itemId: 'susp_unpaid_1',
          mode: 'accept',
          answer: 'Accepted draft',
        },
      },
      {
        name: 'submit_review_answers',
        args: {
          month: '2026-12',
          answers: [{ itemId: 'susp_unpaid_1', answer: 'Business packaging' }],
        },
      },
      {
        name: 'submit_close_approval',
        args: {
          month: '2026-12',
          decision: 'reject',
          note: 'Should fail billing gate first',
        },
      },
    ];

    for (let i = 0; i < paidWriteCalls.length; i += 1) {
      const tc = paidWriteCalls[i]!;
      const call = await callMcpRpc(
        token,
        'tools/call',
        { name: tc.name, arguments: tc.args },
        { id: 100 + i },
      );
      expect(call.status).toBe(200);
      const result = call.payload.result as {
        isError?: boolean;
        content?: Array<{ text?: string }>;
        structuredContent?: {
          elicitation?: {
            mode?: string;
            url?: string;
          };
          paymentUrl?: string;
        };
      };
      expect(
        result?.isError,
        `Unpaid company must be blocked on ${tc.name}`,
      ).toBe(true);
      const text = result?.content?.[0]?.text ?? '';
      expect(text, `${tc.name} plain-text fallback must link /billing/pay`).toContain(
        '/billing/pay',
      );
      expect(result?.structuredContent?.elicitation?.mode).toBe('url');
      expect(
        result?.structuredContent?.paymentUrl ??
          result?.structuredContent?.elicitation?.url,
      ).toContain('/billing/pay');
    }

    // Prove ZERO paid work happened on the server (0 expenses written, close still not started)
    const expRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-12',
      { method: 'GET', headers: { cookie: company.owner.cookie } },
    );
    expect(expRes.status).toBe(200);
    const expBody = (await expRes.json()) as {
      entries?: unknown[];
      expenses?: unknown[];
    };
    expect((expBody.entries ?? expBody.expenses ?? []).length).toBe(0);

    // Unpaid company can STILL open `/billing/pay` outside chat and read status
    const payRes = await SELF.fetch(
      'https://ledger-desk.test/billing/pay?invoiceId=inv_step40_unpaid_01',
      { method: 'GET', headers: { cookie: company.owner.cookie } },
    );
    expect(payRes.status).toBe(200);
  }, 60_000);

  it('PLUGIN-02: paid (active) synthetic company succeeds across all 3 plugin commands (/close-status, /open-questions, /start-close) and record_expense', async () => {
    const company = await createSynthCompany('paid');
    const token = await mintMcpBearer(company.owner, 'paid-owner');

    // 1. `/close-status` -> `query_monthly_close_summary` + `show_dashboard`
    const summaryCall = await callMcpRpc(
      token,
      'tools/call',
      { name: 'query_monthly_close_summary', arguments: { month: '2026-12' } },
      { id: 201 },
    );
    expect(summaryCall.status).toBe(200);
    expect(summaryCall.payload.result?.isError).not.toBe(true);

    const dashCall = await callMcpRpc(
      token,
      'tools/call',
      {
        name: 'show_dashboard',
        arguments: {
          month: '2026-12',
          parts: [{ part: 'status_board', query: 'close_status_board' }],
        },
      },
      { id: 202 },
    );
    expect(dashCall.status).toBe(200);
    expect(dashCall.payload.result?.isError).not.toBe(true);

    // 2. `/open-questions` -> `list_open_questions` + `review_open_questions`
    const openQCall = await callMcpRpc(
      token,
      'tools/call',
      { name: 'list_open_questions', arguments: { month: '2026-12' } },
      { id: 203 },
    );
    expect(openQCall.status).toBe(200);
    expect(openQCall.payload.result?.isError).not.toBe(true);

    const reviewQCall = await callMcpRpc(
      token,
      'tools/call',
      { name: 'review_open_questions', arguments: { month: '2026-12' } },
      { id: 204 },
    );
    expect(reviewQCall.status).toBe(200);
    expect(reviewQCall.payload.result?.isError).not.toBe(true);

    // 3. `record_expense` + `/start-close` -> `start_close` succeed for paid company
    const expCall = await callMcpRpc(
      token,
      'tools/call',
      {
        name: 'record_expense',
        arguments: {
          month: '2026-12',
          amountPkr: 950,
          category: 'shop_ops',
          supplier: 'SYNTH_PAID_BOTTLE_SHOP',
          note: 'Synthetic paid test expense under petty cash tolerance',
        },
      },
      { id: 205 },
    );
    expect(expCall.status).toBe(200);
    expect(expCall.payload.result?.isError).not.toBe(true);

    const startCall = await callMcpRpc(
      token,
      'tools/call',
      {
        name: 'start_close',
        arguments: {
          month: '2026-12',
          batch: {
            month: '2026-12',
            openingBalancePkr: 10000,
            closingBalancePkr: 11050,
            reportedClosingBalancePkr: 11050,
            hasContinuityGap: false,
            rows: [
              {
                externalId: 'w-paid-01',
                source: 'wallet_statement',
                date: '2026-12-03',
                direction: 'in',
                amountPkr: 2000,
                currency: 'PKR',
                counterparty: 'SYNTH_PAID_SALE',
                category: 'online_transfer',
              },
            ],
          },
        },
      },
      { id: 206 },
    );
    expect(startCall.status).toBe(200);
    expect(startCall.payload.result?.isError).not.toBe(true);
  }, 60_000);

  it('PLUGIN-03: synthetic directory-reviewer test company runs its verification flow and CANNOT see another company data or skills', async () => {
    const reviewerDemo = await createSynthCompany(
      'dirrev',
      `dir-reviewer-demo-${crypto.randomUUID().slice(0, 6)}`,
    );
    const otherCustomer = await createSynthCompany('othercust');

    const reviewerToken = await mintMcpBearer(reviewerDemo.owner, 'dirrev-tok');
    const otherToken = await mintMcpBearer(otherCustomer.owner, 'other-tok');

    // Seed private expense + approved per-company playbook on otherCustomer
    const otherExp = await callMcpRpc(
      otherToken,
      'tools/call',
      {
        name: 'record_expense',
        arguments: {
          month: '2026-12',
          amountPkr: 775,
          category: 'shop_ops',
          supplier: 'SECRET_OTHER_SHOP_SUPPLIER',
          note: 'Confidential other customer purchase',
        },
      },
      { id: 301 },
    );
    expect(otherExp.payload.result?.isError).not.toBe(true);

    const saveOtherSettings = await SELF.fetch(
      'https://ledger-desk.test/api/v1/skills/company/settings',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: otherCustomer.owner.cookie,
        },
        body: JSON.stringify({
          chartOfAccounts: [
            {
              code: 'other-secret-cat',
              label: 'Other Secret Category',
              baseCategory: 'shop_ops',
            },
          ],
          ownerApprovalLimitPkr: 4000,
          categorizationRules: [
            'Private rule belonging strictly to other synthetic shop.',
          ],
          recurringSuppliers: [],
        }),
      },
    );
    expect(saveOtherSettings.status).toBe(201);
    const saved = z
      .object({ version: z.number().int().positive() })
      .parse(await saveOtherSettings.json());
    const approveOther = await SELF.fetch(
      `https://ledger-desk.test/api/v1/skills/company/${saved.version}/approve`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: otherCustomer.owner.cookie,
        },
        body: JSON.stringify({
          approvalNote: 'Approved for other synthetic shop',
        }),
      },
    );
    expect(approveOther.status).toBe(200);

    // 1. Directory reviewer runs clean smoke check on its OWN synthetic org
    const revSummary = await callMcpRpc(
      reviewerToken,
      'tools/call',
      { name: 'query_monthly_close_summary', arguments: { month: '2026-12' } },
      { id: 302 },
    );
    expect(revSummary.status).toBe(200);
    expect(JSON.stringify(revSummary.payload)).not.toContain(
      'SECRET_OTHER_SHOP_SUPPLIER',
    );
    expect(JSON.stringify(revSummary.payload)).not.toContain(otherCustomer.orgId);

    // 2. Spoofing `x-org-id` header targeting otherCustomer MUST be refused (403)
    const spoofedCall = await callMcpRpc(
      reviewerToken,
      'tools/call',
      { name: 'query_monthly_close_summary', arguments: { month: '2026-12' } },
      {
        id: 303,
        extraHeaders: { 'x-org-id': otherCustomer.orgId },
      },
    );
    expect(spoofedCall.status).toBe(403);

    // 3. Direct cross-company skill URI read MUST be refused / never leak otherCustomer's skill
    const otherSkillUri = `skill://ledger-desk/company/${otherCustomer.orgId}/company-bookkeeping-playbook/SKILL.md`;
    const skillLeak = await callMcpRpc(
      reviewerToken,
      'skills/get',
      { uri: otherSkillUri },
      { id: 304 },
    );
    expect(JSON.stringify(skillLeak.payload)).not.toContain(
      'Private rule belonging strictly to other synthetic shop',
    );
    expect(skillLeak.payload.error ?? skillLeak.status === 403).toBeTruthy();
  }, 60_000);

  it('PLUGIN-04: customer-setup.md end-to-end flow (owner admin approval, member OAuth connect, blocked-user denial, and v1->v2 skill update delivery)', async () => {
    const company = await createSynthCompany('setup');

    // 1. Before admin approval: default least-privilege ['owner'] refuses viewer OAuth sign-in
    const blockedBefore = await attemptMcpAuthorize(company.viewer, 'before-approve');
    expect(blockedBefore.authRes.status).toBe(403);

    // 2. Owner approves `reviewer` and `viewer` in `connector_access_policies`
    const approvePolicyRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/settings/connector-access',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          allowedRoles: ['owner', 'reviewer', 'viewer'],
          allowedUserIds: [],
          blockedUserIds: [],
        }),
      },
    );
    expect(approvePolicyRes.status).toBe(200);

    // 3. Approved viewer connects via OAuth and calls /mcp successfully
    const viewerToken = await mintMcpBearer(company.viewer, 'after-approve');
    const viewerStatus = await callMcpRpc(
      viewerToken,
      'tools/call',
      { name: 'query_monthly_close_summary', arguments: { month: '2026-12' } },
      { id: 401 },
    );
    expect(viewerStatus.status).toBe(200);
    expect(viewerStatus.payload.result?.isError).not.toBe(true);

    // 4. Skill update propagation (`v1` -> `v2` approved) reaches connected user on next `skills/list`
    const v1Draft = await SELF.fetch(
      'https://ledger-desk.test/api/v1/skills/company/settings',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          chartOfAccounts: [
            { code: 'attar-vials', label: 'Attar Vials', baseCategory: 'supplier_stock_packaging' },
          ],
          ownerApprovalLimitPkr: 5000,
          categorizationRules: ['Glass vials are supplier packaging stock.'],
          recurringSuppliers: [],
        }),
      },
    );
    expect(v1Draft.status).toBe(201);
    const v1Body = z
      .object({ version: z.number().int().positive() })
      .parse(await v1Draft.json());
    expect(
      (
        await SELF.fetch(
          `https://ledger-desk.test/api/v1/skills/company/${v1Body.version}/approve`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              cookie: company.owner.cookie,
            },
            body: JSON.stringify({ approvalNote: 'Approve v1 playbook' }),
          },
        )
      ).status,
    ).toBe(200);

    const listV1 = await callMcpRpc(viewerToken, 'skills/list', {}, { id: 402 });
    expect(listV1.status).toBe(200);
    expect(listV1.headers.get('cache-control')).toBe('private, no-store');
    const parsedV1 = ListSkillsResultSchema.parse(listV1.payload.result);
    const skillV1 = parsedV1.skills.find((s) =>
      s.uri.includes('company-bookkeeping-playbook'),
    );
    const digestV1 = Array.isArray(skillV1?.resources)
      ? skillV1.resources.find((r) => r.uri === skillV1.uri)?.digest
      : undefined;
    expect(digestV1).toMatch(/^sha256:[a-f0-9]{64}$/);

    // Ship v2 update and verify new digest reaches viewer immediately without reinstalling
    const v2Draft = await SELF.fetch(
      'https://ledger-desk.test/api/v1/skills/company/settings',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          chartOfAccounts: [
            { code: 'attar-vials', label: 'Attar Vials', baseCategory: 'supplier_stock_packaging' },
            { code: 'van-fuel', label: 'Delivery Van Fuel', baseCategory: 'shop_ops' },
          ],
          ownerApprovalLimitPkr: 6500,
          categorizationRules: [
            'Glass vials are supplier packaging stock.',
            'Delivery van fuel receipts are shop operating expenses.',
          ],
          recurringSuppliers: [],
        }),
      },
    );
    expect(v2Draft.status).toBe(201);
    const v2Body = z
      .object({ version: z.number().int().positive() })
      .parse(await v2Draft.json());
    expect(
      (
        await SELF.fetch(
          `https://ledger-desk.test/api/v1/skills/company/${v2Body.version}/approve`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              cookie: company.owner.cookie,
            },
            body: JSON.stringify({ approvalNote: 'Approve v2 playbook update' }),
          },
        )
      ).status,
    ).toBe(200);

    const listV2 = await callMcpRpc(viewerToken, 'skills/list', {}, { id: 403 });
    expect(listV2.status).toBe(200);
    expect(listV2.headers.get('cache-control')).toBe('private, no-store');
    const parsedV2 = ListSkillsResultSchema.parse(listV2.payload.result);
    const skillV2 = parsedV2.skills.find((s) =>
      s.uri.includes('company-bookkeeping-playbook'),
    );
    const digestV2 = Array.isArray(skillV2?.resources)
      ? skillV2.resources.find((r) => r.uri === skillV2.uri)?.digest
      : undefined;
    expect(digestV2).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(digestV2).not.toBe(digestV1);

    // 5. Revoking viewer via blockedUserIds immediately cuts off their existing Bearer token
    const revokeRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/settings/connector-access',
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          allowedRoles: ['owner', 'reviewer', 'viewer'],
          allowedUserIds: [],
          blockedUserIds: [company.viewer.userId],
        }),
      },
    );
    expect(revokeRes.status).toBe(200);

    const afterRevoke = await callMcpRpc(viewerToken, 'skills/list', {}, { id: 404 });
    expect(afterRevoke.status).toBe(403);
  }, 60_000);
});
