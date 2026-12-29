/**
 * Step 22 Phase 1 — Failing-First MCP App Review Screen Tests (`ui://` + Signed Approval Links).
 *
 * Written BEFORE any Step 22 `src/` implementation code or React/ext-apps package install.
 * Exercises the real Cloudflare Worker (`SELF.fetch`) with Better Auth OAuth 2.1 + PKCE
 * and TWO synthetic companies (Company A & Company B).
 *
 * Covers:
 * - SCR-APP-01: `review_open_questions` advertises standard `_meta.ui.resourceUri`, hides app-only tools from `tools/list`, serves self-contained `ui://` HTML bundle (zero vendor-only APIs), and returns a complete plain-text fallback.
 * - SCR-ROLE-02: Every click/action is a server-checked tool call; hidden screen-only tools (`save_review_draft`, `submit_review_answers`, `submit_close_approval`) refuse unauthorized roles (`viewer`, `owner` on approve) when called directly.
 * - SCR-XSS-03: Customer record containing HTML/script is rendered strictly as escaped text (never executable HTML/script) across both the MCP App payload and the signed approval HTML page.
 * - SCR-BUDGET-04: Enforces hard 32 KB JSON payload ceiling and max 20 items/page with explicit pagination metadata when > 20 items exist.
 * - SCR-A11Y-05: Self-contained screen HTML & signed approval page include keyboard `:focus-visible`, ARIA landmarks/labels/live regions, host light/dark theming CSS variables, and phone-width responsive layout.
 * - SCR-TENANT-06: Company A user cannot load Company B's screen data, drafts, or signed approval page (`403` / zero leakage).
 * - SCR-DRAFT-07: Per-user `ReviewDraftDO` keyed strictly `org:<orgId>:user:<userId>` resumes across Claude/ChatGPT sessions, isolates different users in the same company, refuses spoofed `userId`, and auto-clears on submit.
 * - SCR-TWOFACES-08: One Screen, Two Faces — the exact same React review component renders `GET /approvals/:approvalId?token=...` for the named ACCA reviewer while rejecting `viewer` or cross-tenant callers.
 *
 * PRIVACY RAIL: 100% synthetic companies, synthetic emails (@synth.ledgerdesk.test), zero PII, zero real data, zero live LLM calls.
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
  const password = `SynthApp!2026_${suffix}`;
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

  const slug = `synth-scr-${suffix}`;
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({
        name: `Synthetic Screen Shop ${tag.toUpperCase()}`,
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
  // synthetic owner explicitly opts in reviewer/viewer for this Step 22 MCP Apps screen suite.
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
      client_name: 'Synthetic MCP Apps Client',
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

  const codeVerifier = `pkce_app_${crypto.randomUUID().replace(/-/g, '')}_${crypto.randomUUID().replace(/-/g, '')}`;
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

async function seedSuspenseItem(
  owner: AuthedUser,
  payload: {
    month?: string;
    date?: string;
    amountPkr: string;
    supplier: string;
    note: string;
  },
): Promise<string> {
  const res = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({
      requestId: `scr_seed_${crypto.randomUUID().slice(0, 12)}`,
      month: payload.month ?? '2026-11',
      date: payload.date ?? '2026-11-15',
      amountPkr: payload.amountPkr,
      currency: 'PKR',
      supplier: payload.supplier,
      category: 'shop_ops',
      note: payload.note,
      receiptMissing: true,
    }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { expense?: { entryId?: string } };
  return body.expense?.entryId ?? '';
}

function buildCloseStatementBatch(month: string) {
  return {
    month,
    openingBalancePkr: 10000,
    closingBalancePkr: 15000,
    reportedClosingBalancePkr: 15000,
    hasContinuityGap: false,
    rows: [
      {
        externalId: `stmt-${crypto.randomUUID().slice(0, 8)}`,
        source: 'wallet_statement' as const,
        date: `${month}-05`,
        direction: 'in' as const,
        amountPkr: '5000.00',
        currency: 'PKR',
        counterparty: 'Walk-in Fragrance Sales',
        category: 'online_transfer',
      },
    ],
  };
}

describe('Step 22: First MCP App Review Screen (ui:// + Signed Approval Links)', () => {
  it('SCR-APP-01: registers review_open_questions with ui:// metadata, hides app-only tools from tools/list, serves self-contained ui:// HTML, and returns a complete plain-text fallback', async () => {
    const companyA = await createCompanyWithMembers('app01');
    const itemId = await seedSuspenseItem(companyA.owner, {
      amountPkr: '3250.00',
      supplier: 'Lahore Glass Bottles',
      note: 'Unmatched cash receipt for bottle cartons',
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    // 1. tools/list exposes review_open_questions with standard MCP Apps _meta.ui.resourceUri
    //    and MUST NOT show hidden screen-only tools to the model
    const listRes = await callMcp(ownerToken, 'tools/list');
    expect(listRes.status).toBe(200);
    const tools = (listRes.body.result?.tools ?? []) as Array<{
      name: string;
      _meta?: { ui?: { resourceUri?: string; visibility?: string[] } };
    }>;

    const reviewTool = tools.find((t) => t.name === 'review_open_questions');
    expect(reviewTool, 'review_open_questions must be registered').toBeDefined();
    expect(reviewTool?._meta?.ui?.resourceUri).toBe(
      'ui://ledger-desk/review-open-questions',
    );

    // Hidden screen-only tools must NOT be advertised to the model in tools/list
    const advertisedNames = tools.map((t) => t.name);
    expect(advertisedNames).not.toContain('save_review_draft');
    expect(advertisedNames).not.toContain('submit_review_answers');
    expect(advertisedNames).not.toContain('submit_close_approval');

    // 2. Reading ui://ledger-desk/review-open-questions returns self-contained HTML bundle
    const uiRes = await callMcp(ownerToken, 'resources/read', {
      uri: 'ui://ledger-desk/review-open-questions',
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
    expect(html).toContain('ledger-desk-review-screen');
    // Standard MCP Apps API only — zero vendor-only APIs
    expect(html).not.toContain('window.openai');

    // 3. Calling review_open_questions returns BOTH structuredContent AND a complete plain-text fallback
    const callRes = await callMcp(ownerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(callRes.status).toBe(200);
    const result = callRes.body.result as {
      isError?: boolean;
      content?: Array<{ type: string; text?: string }>;
      structuredContent?: {
        month?: string;
        untrustedData?: boolean;
        items?: Array<{ itemId: string; supplier: string; amountPkr: string }>;
      };
    };
    expect(result?.isError).not.toBe(true);
    expect(result?.structuredContent?.untrustedData).toBe(true);
    expect(result?.structuredContent?.items?.some((i) => i.itemId === itemId)).toBe(
      true,
    );

    // Plain-text fallback must contain the full item details + text-only action guidance
    const fallbackText = result?.content?.[0]?.text ?? '';
    expect(fallbackText).toContain(itemId);
    expect(fallbackText).toContain('Lahore Glass Bottles');
    expect(fallbackText).toContain('3250.00');
    expect(fallbackText).toMatch(/record_owner_answer/i);
  });

  it('SCR-ROLE-02: checks every click on the server and refuses direct calls to hidden screen-only tools by unauthorized roles', async () => {
    const companyA = await createCompanyWithMembers('role02');
    const itemId = await seedSuspenseItem(companyA.owner, {
      amountPkr: '1800.00',
      supplier: 'Karachi Caps Depot',
      note: 'Cash slip without receipt',
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const reviewerToken = await mintMcpOAuthToken(companyA.reviewer);
    const viewerToken = await mintMcpOAuthToken(companyA.viewer);

    // 1. UI capabilities reflect caller role accurately
    const ownerView = await callMcp(ownerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(ownerView.body.result?.structuredContent).toMatchObject({
      viewerRole: 'owner',
      canEditAnswers: true,
      canApproveClose: false,
    });

    const reviewerView = await callMcp(reviewerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(reviewerView.body.result?.structuredContent).toMatchObject({
      viewerRole: 'reviewer',
      canEditAnswers: false,
      canApproveClose: true,
    });

    const viewerView = await callMcp(viewerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(viewerView.body.result?.structuredContent).toMatchObject({
      viewerRole: 'viewer',
      canEditAnswers: false,
      canApproveClose: false,
    });

    // 2. Hidden is NOT protected: direct calls by viewer to ALL 3 hidden tools are REFUSED in code
    for (const call of [
      {
        name: 'save_review_draft',
        arguments: {
          month: '2026-11',
          itemId,
          mode: 'accept',
          answer: 'Shop supplies',
        },
      },
      {
        name: 'submit_review_answers',
        arguments: {
          month: '2026-11',
          answers: [{ itemId, answer: 'Shop supplies' }],
        },
      },
      {
        name: 'submit_close_approval',
        arguments: { month: '2026-11', decision: 'approve' },
      },
    ]) {
      const res = await callMcp(viewerToken, 'tools/call', call);
      expect(res.status).toBe(200);
      expect(res.body.result?.isError).toBe(true);
      expect(JSON.stringify(res.body.result)).toMatch(/forbidden|role/i);
    }

    // 3. Owner calling hidden submit_close_approval is REFUSED in code (ACCA reviewer-only)
    const ownerApprove = await callMcp(ownerToken, 'tools/call', {
      name: 'submit_close_approval',
      arguments: { month: '2026-11', decision: 'approve' },
    });
    expect(ownerApprove.status).toBe(200);
    expect(ownerApprove.body.result?.isError).toBe(true);

    // 4. Reviewer rejecting WITHOUT a note is REFUSED; approving succeeds
    const rejectNoNote = await callMcp(reviewerToken, 'tools/call', {
      name: 'submit_close_approval',
      arguments: { month: '2026-11', decision: 'reject' },
    });
    expect(rejectNoNote.status).toBe(200);
    expect(rejectNoNote.body.result?.isError).toBe(true);

    // Step 23 rail: hidden submit_close_approval enforces the exact same HMAC-sealed confirmation handshake
    const reviewerAsk = await callMcp(reviewerToken, 'tools/call', {
      name: 'submit_close_approval',
      arguments: {
        month: '2026-11',
        decision: 'approve',
        note: 'Verified all items in MCP App screen.',
      },
    });
    expect(reviewerAsk.status).toBe(200);
    expect(reviewerAsk.body.result?.isError).not.toBe(true);
    const askSc = reviewerAsk.body.result?.structuredContent as {
      status?: string;
      requestState?: string;
    };
    expect(askSc?.status).toBe('confirmation_required');
    expect(typeof askSc?.requestState).toBe('string');

    const reviewerApprove = await callMcp(reviewerToken, 'tools/call', {
      name: 'submit_close_approval',
      arguments: {
        month: '2026-11',
        decision: 'approve',
        note: 'Verified all items in MCP App screen.',
        requestState: askSc.requestState!,
        confirm: true,
      },
    });
    expect(reviewerApprove.status).toBe(200);
    expect(reviewerApprove.body.result?.isError).not.toBe(true);
    expect(
      (
        reviewerApprove.body.result?.structuredContent as {
          closeStatus?: string;
        }
      )?.closeStatus,
    ).toBe('approved');
  });

  it('SCR-XSS-03: renders customer records containing HTML/script strictly as escaped text, never executable code', async () => {
    const companyA = await createCompanyWithMembers('xss03');
    const xssSupplier = `<img src=x onerror="window.__xss=1">Attar Supply`;
    const xssNote = `<script>alert('xss-pwn')</script><b>fake bold</b>`;

    await seedSuspenseItem(companyA.owner, {
      amountPkr: '2450.00',
      supplier: xssSupplier,
      note: xssNote,
    });

    // Start a close to obtain a real signed approval link for the same ReviewScreen component
    const startRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/closes/start',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `xss-close-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          statementBatch: buildCloseStatementBatch('2026-11'),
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

    // Fetch the signed approval link HTML page rendered by the shared React ReviewScreen component
    const pageRes = await SELF.fetch(
      `https://ledger-desk.test/approvals/${encodeURIComponent(close.accaApprovalId)}?token=${encodeURIComponent(close.accaApprovalToken)}`,
      {
        method: 'GET',
        headers: { cookie: companyA.reviewer.cookie },
      },
    );
    expect(pageRes.status).toBe(200);
    const html = await pageRes.text();

    // Must NOT contain raw unescaped script or onerror HTML injection tags
    expect(html).not.toContain(`<script>alert('xss-pwn')</script>`);
    expect(html).not.toContain(`<img src=x onerror="window.__xss=1">`);
    // Must contain safely escaped text
    expect(html).toContain('Attar Supply');
    expect(html).toContain('&lt;script&gt;');
  });

  it('SCR-BUDGET-04: enforces hard 32 KB JSON payload ceiling and max 20 items per page with truncation notice', async () => {
    const companyA = await createCompanyWithMembers('budget04');

    // Seed 25 synthetic Suspense items with verbose notes
    for (let i = 1; i <= 25; i++) {
      await seedSuspenseItem(companyA.owner, {
        date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
        amountPkr: `${1500 + i * 10}.00`,
        supplier: `Synthetic Packaging Vendor #${i}`,
        note: `Verbose receipt clarification note #${i} `.repeat(6).slice(0, 240),
      });
    }

    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const res = await callMcp(ownerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(res.status).toBe(200);
    const sc = res.body.result?.structuredContent as {
      items?: unknown[];
      pagination?: {
        totalCount?: number;
        pageSize?: number;
        hasMore?: boolean;
        nextOffset?: number | null;
        truncated?: boolean;
        budgetBytes?: number;
      };
    };

    expect(sc?.items?.length).toBeLessThanOrEqual(20);
    expect(sc?.pagination?.totalCount).toBe(25);
    expect(sc?.pagination?.hasMore).toBe(true);
    expect(sc?.pagination?.truncated).toBe(true);
    expect(sc?.pagination?.nextOffset).toBe(20);

    const payloadBytes = new TextEncoder().encode(JSON.stringify(sc)).length;
    expect(payloadBytes).toBeLessThanOrEqual(32 * 1024);
  });

  it('SCR-A11Y-05: ships keyboard focus-visible, ARIA landmarks/labels, host theme variables, and phone-width layout', async () => {
    const companyA = await createCompanyWithMembers('a11y05');
    const ownerToken = await mintMcpOAuthToken(companyA.owner);

    const uiRes = await callMcp(ownerToken, 'resources/read', {
      uri: 'ui://ledger-desk/review-open-questions',
    });
    expect(uiRes.status).toBe(200);
    const html =
      (
        (uiRes.body.result?.contents ?? []) as Array<{ text?: string }>
      )[0]?.text ?? '';

    // Keyboard focus, ARIA landmarks & live region
    expect(html).toContain(':focus-visible');
    expect(html).toContain('role="main"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toMatch(/aria-label=/);

    // Host light/dark theme support via CSS variables & color-scheme
    expect(html).toMatch(/color-scheme:\s*light dark/i);
    expect(html).toContain('--color-background-primary');
    expect(html).toContain('--color-text-primary');

    // Phone-width responsive layout
    expect(html).toContain('name="viewport"');
    expect(html).toMatch(/@media\s*\(max-width:\s*640px\)/);
  });

  it('SCR-TENANT-06: isolates Company A screen data and signed approval pages from Company B', async () => {
    const companyA = await createCompanyWithMembers('ten06a');
    const companyB = await createCompanyWithMembers('ten06b');

    await seedSuspenseItem(companyB.owner, {
      amountPkr: '9999.00',
      supplier: 'COMPANY_B_ONLY_SCREEN_SUPPLIER',
      note: 'COMPANY_B_CONFIDENTIAL_SCREEN_NOTE',
    });

    const tokenA = await mintMcpOAuthToken(companyA.owner);

    const resA = await callMcp(tokenA, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(resA.status).toBe(200);
    const rawA = JSON.stringify(resA.body);
    expect(rawA).not.toContain('COMPANY_B_ONLY_SCREEN_SUPPLIER');
    expect(rawA).not.toContain('COMPANY_B_CONFIDENTIAL_SCREEN_NOTE');
    expect(rawA).not.toContain('9999.00');

    // Spoofed companyId in review_open_questions must be rejected
    const spoofRes = await callMcp(tokenA, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11', companyId: companyB.orgId },
    });
    expect(spoofRes.status).toBe(200);
    expect(spoofRes.body.result?.isError).toBe(true);
  });

  it('SCR-DRAFT-07: persists per-user half-finished draft in ReviewDraftDO (org:orgId:user:userId) across clients, isolates other users, and clears on submit', async () => {
    const companyA = await createCompanyWithMembers('draft07');
    const itemId = await seedSuspenseItem(companyA.owner, {
      amountPkr: '2750.00',
      supplier: 'Multan Oud Oil Co',
      note: 'Missing cash receipt for oud vial batch',
    });

    const ownerToken = await mintMcpOAuthToken(companyA.owner);
    const reviewerToken = await mintMcpOAuthToken(companyA.reviewer);

    // 1. Owner saves a draft from Claude-style client
    const saveRes = await callMcp(
      ownerToken,
      'tools/call',
      {
        name: 'save_review_draft',
        arguments: {
          month: '2026-11',
          itemId,
          mode: 'correct',
          answer: 'Supplier stock: oud vial refill batch (supplier_stock_packaging)',
        },
      },
      { origin: 'https://claude.ai' },
    );
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.result?.isError).not.toBe(true);

    // 2. Owner resumes from ChatGPT-style client -> sees exact saved draft
    const resumeRes = await callMcp(
      ownerToken,
      'tools/call',
      {
        name: 'review_open_questions',
        arguments: { month: '2026-11' },
      },
      { origin: 'https://chatgpt.com', accept: 'application/json' },
    );
    expect(resumeRes.status).toBe(200);
    const resumed = resumeRes.body.result?.structuredContent as {
      draft?: {
        items?: Record<string, { mode: string; answer: string }>;
        ttlDays?: number;
      };
    };
    expect(resumed?.draft?.items?.[itemId]).toMatchObject({
      mode: 'correct',
      answer: 'Supplier stock: oud vial refill batch (supplier_stock_packaging)',
    });
    expect(resumed?.draft?.ttlDays).toBe(14);

    // 3. Another user in the SAME company (reviewer) CANNOT see owner's private draft
    const reviewerView = await callMcp(reviewerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    expect(reviewerView.status).toBe(200);
    const reviewerDraft = (
      reviewerView.body.result?.structuredContent as {
        draft?: { items?: Record<string, unknown> };
      }
    )?.draft;
    expect(reviewerDraft?.items?.[itemId]).toBeUndefined();

    // 4. Spoofing userId on save_review_draft is refused
    const spoofUserRes = await callMcp(ownerToken, 'tools/call', {
      name: 'save_review_draft',
      arguments: {
        month: '2026-11',
        itemId,
        mode: 'accept',
        answer: 'Tampered',
        userId: companyA.reviewer.userId,
      },
    });
    expect(spoofUserRes.status).toBe(200);
    expect(spoofUserRes.body.result?.isError).toBe(true);

    // 5. Submitting answers via submit_review_answers clears the draft automatically
    const submitRes = await callMcp(ownerToken, 'tools/call', {
      name: 'submit_review_answers',
      arguments: {
        month: '2026-11',
        answers: [
          {
            itemId,
            answer:
              'Supplier stock: oud vial refill batch (supplier_stock_packaging)',
          },
        ],
      },
    });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.result?.isError).not.toBe(true);

    const afterSubmit = await callMcp(ownerToken, 'tools/call', {
      name: 'review_open_questions',
      arguments: { month: '2026-11' },
    });
    const clearedDraft = (
      afterSubmit.body.result?.structuredContent as {
        draft?: { items?: Record<string, unknown> };
      }
    )?.draft;
    expect(Object.keys(clearedDraft?.items ?? {})).toHaveLength(0);
  });

  it('SCR-TWOFACES-08: renders the exact same React ReviewScreen behind Step 20 signed approval links and enforces named-reviewer & tenant walls', async () => {
    const companyA = await createCompanyWithMembers('two08a');
    const companyB = await createCompanyWithMembers('two08b');

    const startRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/closes/start',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `two-close-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          statementBatch: buildCloseStatementBatch('2026-11'),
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

    const approvalUrl = `https://ledger-desk.test/approvals/${encodeURIComponent(close.accaApprovalId)}?token=${encodeURIComponent(close.accaApprovalToken)}`;

    // 1. Named ACCA reviewer in Company A gets the shared ReviewScreen HTML with approve controls
    const revRes = await SELF.fetch(approvalUrl, {
      method: 'GET',
      headers: { cookie: companyA.reviewer.cookie },
    });
    expect(revRes.status).toBe(200);
    expect(revRes.headers.get('content-type') ?? '').toMatch(/text\/html/i);
    const revHtml = await revRes.text();
    expect(revHtml).toContain('data-component="ledger-desk-review-screen"');
    expect(revHtml).toContain('2026-11');
    expect(revHtml).toMatch(/Approve Close/i);

    // 2. Viewer in Company A is refused (403)
    const viewerRes = await SELF.fetch(approvalUrl, {
      method: 'GET',
      headers: { cookie: companyA.viewer.cookie },
    });
    expect(viewerRes.status).toBe(403);

    // 3. Reviewer from Company B is refused (403)
    const crossTenantRes = await SELF.fetch(approvalUrl, {
      method: 'GET',
      headers: { cookie: companyB.reviewer.cookie },
    });
    expect(crossTenantRes.status).toBe(403);
  });
});
