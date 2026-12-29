/**
 * Step 28 Sprint 1 — Failing-First Proof Tests for All 5 Locked `fix now` Items.
 *
 * Written BEFORE any Sprint 1 `src/` or CI fixes:
 * - DEBT-01: `PiLedgerWorker.alarm()` must expire ONLY approvals whose `expires_at <= now`
 *   (a 60s heartbeat or earlier approval expiry must NEVER expire a valid 48h ACCA link).
 * - DEBT-02: Bank-feed webhook consumer must resolve the real org's active owner (never
 *   hardcode `usr_owner_alpha`/`beta`) and must NOT mark outbox/processed_events when DSoR refuses.
 * - DEBT-06:
 *   (a) Exact month-end `asOfDate` (`2026-02-28`, `2026-12-31` — never `2026-02-30`) across all tools/resources.
 *   (b) `query_monthly_close_summary` includes `cash_wages` for owner/reviewer (redacted for viewer),
 *       splits `moneyIn` channels accurately, and filters `requestedCategory` accurately.
 *   (c) `record_owner_answer` persists owner clarification state so answered items leave `list_open_questions`
 *       without deleting or hiding the original Suspense entry (KSoR Rules 06 & 10).
 *   (d) MCP `start_close` respects `CompanyCoordinatorDO` & `GlobalCoordinatorDO` stop switches,
 *       and `CompanyCoordinatorDO /lock/release` frees period locks after close completion/rejection/halt.
 * - DEBT-17: `ledger://close-report/{month}` redacts `OWNER_ONLY_CATEGORIES` even when `status === 'suspense'`
 *   so `viewer` can never read owner drawings/cash wages via MCP resource.
 * - DEBT-21: Verified alongside `test/worker.test.ts`, `vitest.config.ts`, and `.github/workflows/ci.yml`.
 *
 * PRIVACY RAIL: 100% synthetic companies (@synth.ledgerdesk.test), zero PII, zero real PILOT-01 data, $0.00.
 */

import { describe, expect, it } from 'vitest';
import {
  env as workerEnv,
  runDurableObjectAlarm,
  runInDurableObject,
  SELF,
} from 'cloudflare:test';
import { z } from 'zod';
import type { Env } from '../src/contracts.js';
import { computeHmacSha256Hex } from '../src/webhooks/bank-feed.js';
import { signApprovalToken } from '../src/approvals/signed-links.js';

const env = workerEnv as unknown as Env;

const DEFAULT_DEV_WEBHOOK_SECRET =
  'ledger-desk-step19-local-dev-webhook-signing-secret-do-not-use-in-prod';
const DEFAULT_DEV_APPROVAL_SECRET =
  'ledger-desk-step18-local-dev-approval-signing-secret-do-not-use-in-prod';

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
  const password = `SynthS28!2026_${suffix}`;
  const res = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Sprint28 ${label} ${suffix}`,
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

  const slug = `synth-s28-${suffix}`.toLowerCase();
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ name: `Synth S28 ${tag}`, slug }),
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

  // Step 39 Audit Item 1 (Option A): production defaults to least-privilege ['owner'];
  // synthetic owner explicitly opts in reviewer/viewer for this Step 28 MCP debt suite.
  const policyRes = await SELF.fetch(
    'https://ledger-desk.test/api/v1/settings/connector-access',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: ownerAuthed.cookie },
      body: JSON.stringify({
        allowedRoles: ['owner', 'reviewer', 'viewer'],
        allowedUserIds: [],
        blockedUserIds: [],
      }),
    },
  );
  expect(policyRes.status).toBe(200);

  return { orgId: org.id, slug, owner: ownerAuthed, reviewer, viewer };
}

async function mintMcpOAuthToken(user: AuthedUser): Promise<string> {
  const regRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/oauth2/register',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Sprint 28 Test MCP Client',
        redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    },
  );
  expect(regRes.status).toBe(201);
  const reg = z
    .object({ client_id: z.string().min(1) })
    .parse(await regRes.json());

  const verifier = `pkce-verifier-${crypto.randomUUID()}-${crypto.randomUUID()}`;
  const challenge = await computePkceChallenge(verifier);
  const state = `st-${crypto.randomUUID().slice(0, 8)}`;

  const authUrl = new URL('https://ledger-desk.test/api/auth/oauth2/authorize');
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', reg.client_id);
  authUrl.searchParams.set(
    'redirect_uri',
    'https://claude.ai/api/mcp/auth_callback',
  );
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  const authRes = await SELF.fetch(authUrl.toString(), {
    method: 'GET',
    headers: { cookie: user.cookie },
    redirect: 'manual',
  });
  expect(authRes.status).toBe(302);
  const loc = authRes.headers.get('location') ?? '';
  const code = new URL(loc).searchParams.get('code') ?? '';
  expect(code.length).toBeGreaterThan(0);

  const tokenRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/oauth2/token',
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        client_id: reg.client_id,
        code_verifier: verifier,
      }).toString(),
    },
  );
  expect(tokenRes.status).toBe(200);
  const tok = z
    .object({ access_token: z.string().min(1) })
    .parse(await tokenRes.json());
  return tok.access_token;
}

async function callMcp(
  token: string,
  method: string,
  params?: Record<string, unknown>,
): Promise<{ status: number; body: JsonRpcResponse }> {
  const res = await SELF.fetch('https://ledger-desk.test/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `s28-${crypto.randomUUID().slice(0, 8)}`,
      method,
      ...(params ? { params } : {}),
    }),
  });
  const ct = res.headers.get('content-type') ?? '';
  const text = await res.text();
  if (ct.includes('text/event-stream')) {
    const dataLine = text
      .split(/\r?\n/)
      .find((l) => l.startsWith('data:'))
      ?.slice(5)
      .trim();
    return {
      status: res.status,
      body: dataLine ? (JSON.parse(dataLine) as JsonRpcResponse) : {},
    };
  }
  return {
    status: res.status,
    body: text ? (JSON.parse(text) as JsonRpcResponse) : {},
  };
}

describe('Step 28 Sprint 1 — Failing-First Proof Tests (DEBT-01, DEBT-02, DEBT-06, DEBT-17)', () => {
  it('DEBT-01: PiLedgerWorker.alarm() expires ONLY approvals with expires_at <= alarm time, preserving valid 48h ACCA links', async () => {
    const convId = `conv-debt01-${crypto.randomUUID().slice(0, 8)}`;
    const orgId = 'org_synth_alpha';

    // 1. Start a clean close in PiLedgerWorker -> creates a valid 48-hour pending ACCA approval
    const startRes = await SELF.fetch(
      `https://ledger-desk.local/worker/conversations/${convId}/messages`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-auth-user': 'usr_owner_alpha',
          'x-test-auth-org': orgId,
          'x-test-auth-role': 'owner',
        },
        body: JSON.stringify({
          requestId: `req-debt01-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          message: 'Prepare 2026-11 close for ACCA sign-off.',
          statementBatch: {
            month: '2026-11',
            openingBalancePkr: 0,
            closingBalancePkr: 12000,
            reportedClosingBalancePkr: 12000,
            hasContinuityGap: false,
            rows: [
              {
                externalId: 'D01-IN-1',
                source: 'wallet_statement',
                date: '2026-11-05',
                direction: 'in',
                amountPkr: '12000.00',
                currency: 'PKR',
                counterparty: 'CUSTOMER_D01',
                category: 'online_transfer',
              },
            ],
          },
        }),
      },
    );
    expect(startRes.status).toBe(200);
    const started = (await startRes.json()) as {
      approval?: { approvalId: string; token: string };
    };
    const longApprovalId = started.approval?.approvalId ?? '';
    const longApprovalToken = started.approval?.token ?? '';
    expect(longApprovalId.length).toBeGreaterThan(0);

    // 2. Simulate an earlier alarm firing (e.g. a 60s heartbeat OR a shorter-lived approval expiring in 60s)
    const doName = `company:${orgId}:conversation:${convId}`;
    const stub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
    const shortApprovalId = `apr_short_${crypto.randomUUID().slice(0, 8)}`;
    const shortExpiresAtMs = Date.now() + 60_000;
    const shortToken = await signApprovalToken(
      {
        approvalId: shortApprovalId,
        orgId,
        conversationId: convId,
        requiredRole: 'owner',
        expiresAtMs: shortExpiresAtMs,
      },
      env.APPROVAL_SIGNING_SECRET || DEFAULT_DEV_APPROVAL_SECRET,
    );

    await runInDurableObject(stub, async (_instance, state) => {
      state.storage.sql.exec(
        `INSERT INTO _dsor_approvals
          (approval_id, org_id, conversation_id, month, required_role, subject, status, expires_at)
         VALUES (?, ?, ?, '2026-11', 'owner', 'Short 60s check-in', 'pending', ?)`,
        shortApprovalId,
        orgId,
        convId,
        new Date(shortExpiresAtMs).toISOString(),
      );
      await state.storage.setAlarm(shortExpiresAtMs);
    });

    // Fire the 60s alarm
    await runDurableObjectAlarm(stub);

    // 3. The 60s approval MUST be expired (410), while the 48-hour ACCA approval MUST STILL be pending & usable!
    const shortResp = await SELF.fetch(
      `https://ledger-desk.local/worker/approvals/${shortApprovalId}/respond`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-auth-user': 'usr_owner_alpha',
          'x-test-auth-org': orgId,
          'x-test-auth-role': 'owner',
        },
        body: JSON.stringify({ token: shortToken, decision: 'approve' }),
      },
    );
    expect(shortResp.status).toBe(410);

    const longResp = await SELF.fetch(
      `https://ledger-desk.local/worker/approvals/${longApprovalId}/respond`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-auth-user': 'usr_acca_alpha',
          'x-test-auth-org': orgId,
          'x-test-auth-role': 'reviewer:expert',
        },
        body: JSON.stringify({ token: longApprovalToken, decision: 'approve' }),
      },
    );
    expect(longResp.status).toBe(200);
  });

  it('DEBT-02: bank-feed webhook posts into a real Better Auth company (not hardcoded usr_owner_alpha) and fails closed without silently marking refused events processed', async () => {
    const company = await createCompanyWithMembers('debt02');

    // 1. Real Better Auth org receives signed bank-feed webhook -> must post to that company's ledger
    const realEventId = `evt_real_shop_${crypto.randomUUID().slice(0, 8)}`;
    const realRawBody = JSON.stringify({
      eventId: realEventId,
      orgId: company.orgId,
      month: '2026-11',
      source: 'easypaisa_webhook',
      date: '2026-11-18',
      direction: 'out',
      amountPkr: '3750.00',
      currency: 'PKR',
      counterparty: 'SYNTH_BANK_FEED_VENDOR',
      category: 'supplier_stock_packaging',
    });
    const realSig = await computeHmacSha256Hex(
      realRawBody,
      DEFAULT_DEV_WEBHOOK_SECRET,
    );

    const whRes = await SELF.fetch(
      'https://ledger-desk.test/worker/webhooks/bank-feed',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-webhook-signature': realSig,
        },
        body: realRawBody,
      },
    );
    expect(whRes.status).toBe(202);
    const whJson = (await whRes.json()) as {
      accepted: boolean;
      processedCount: number;
    };
    expect(whJson.accepted).toBe(true);
    expect(whJson.processedCount).toBe(1);

    // Confirm the entry actually landed in the real shop's books!
    const expRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-11',
      {
        method: 'GET',
        headers: { cookie: company.owner.cookie },
      },
    );
    expect(expRes.status).toBe(200);
    const expData = (await expRes.json()) as {
      entries: Array<{ supplier: string; amountPkr: string }>;
    };
    expect(
      expData.entries.some(
        (e) => e.supplier === 'SYNTH_BANK_FEED_VENDOR' && e.amountPkr === '3750.00',
      ),
    ).toBe(true);

    // 2. Unknown / ownerless org webhook MUST NOT be silently marked processed!
    const ghostOrgId = `org_ghost_${crypto.randomUUID().slice(0, 8)}`;
    const ghostEventId = `evt_ghost_${crypto.randomUUID().slice(0, 8)}`;
    const ghostBody = JSON.stringify({
      eventId: ghostEventId,
      orgId: ghostOrgId,
      month: '2026-11',
      source: 'easypaisa_webhook',
      date: '2026-11-18',
      direction: 'out',
      amountPkr: '1500.00',
      currency: 'PKR',
      counterparty: 'GHOST_VENDOR',
      category: 'supplier_stock_packaging',
    });
    const ghostSig = await computeHmacSha256Hex(
      ghostBody,
      DEFAULT_DEV_WEBHOOK_SECRET,
    );
    const ghostRes = await SELF.fetch(
      'https://ledger-desk.test/worker/webhooks/bank-feed',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-webhook-signature': ghostSig,
        },
        body: ghostBody,
      },
    );
    const ghostJson = (await ghostRes.json()) as {
      processedCount?: number;
      committed?: boolean;
    };
    expect(ghostJson.processedCount ?? 0).toBe(0);
  });

  it('DEBT-06: fixes exact end-of-month dates (2026-02-28 / 2026-12-31), query_monthly_close_summary cash_wages/channels/category math, record_owner_answer persistence, and MCP start_close coordinator stop switch + /lock/release', async () => {
    const company = await createCompanyWithMembers('debt06');
    const ownerTok = await mintMcpOAuthToken(company.owner);
    const viewerTok = await mintMcpOAuthToken(company.viewer);

    // 1. Exact calendar month-end dates for February (28) and December (31) — NEVER 2026-02-30!
    const febSummary = await callMcp(ownerTok, 'tools/call', {
      name: 'query_monthly_close_summary',
      arguments: { month: '2026-02' },
    });
    expect(
      (febSummary.body.result?.structuredContent as { asOfDate?: string })
        ?.asOfDate,
    ).toBe('2026-02-28');

    const decQuestions = await callMcp(ownerTok, 'tools/call', {
      name: 'list_open_questions',
      arguments: { month: '2026-12' },
    });
    expect(
      (decQuestions.body.result?.structuredContent as { asOfDate?: string })
        ?.asOfDate,
    ).toBe('2026-12-31');

    const febReport = await callMcp(ownerTok, 'resources/read', {
      uri: 'ledger://close-report/2026-02',
    });
    const febReportText = (
      febReport.body.result?.contents as Array<{ text?: string }>
    )?.[0]?.text;
    expect(JSON.parse(febReportText ?? '{}').asOfDate).toBe('2026-02-28');

    // 2. Seed online_transfer inflow, local_delivery_cod inflow, supplier expense, and cash_wages via import_records
    const importRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `imp-d06-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-02',
          sourceChannel: 'bank',
          format: 'json',
          openingBalancePkr: '0.00',
          reportedClosingBalancePkr: '12500.00',
          rows: [
            {
              externalId: 'D06-R1',
              date: '2026-02-05',
              direction: 'in',
              amountPkr: '20000.00',
              currency: 'PKR',
              counterparty: 'CUST_ONLINE',
              category: 'online_transfer',
              note: 'JazzCash online order',
            },
            {
              externalId: 'D06-R2',
              date: '2026-02-10',
              direction: 'in',
              amountPkr: '10000.00',
              currency: 'PKR',
              counterparty: 'CUST_COD',
              category: 'local_delivery_cod',
              note: 'Rider COD settlement',
            },
            {
              externalId: 'D06-R3',
              date: '2026-02-12',
              direction: 'out',
              amountPkr: '5500.00',
              currency: 'PKR',
              counterparty: 'SUPPLIER_BOTTLES',
              category: 'supplier_stock_packaging',
              note: 'Packaging bottles',
            },
            {
              externalId: 'D06-R4',
              date: '2026-02-25',
              direction: 'out',
              amountPkr: '12000.00',
              currency: 'PKR',
              counterparty: 'STAFF_PAY_01',
              category: 'cash_wages',
              note: 'Paid cash staff wages',
            },
          ],
        }),
      },
    );
    expect(importRes.status).toBe(201);

    // Owner calls query_monthly_close_summary for supplier_stock_packaging:
    // - moneyIn channels split accurately (20000 online + 10000 COD + 0 counterCash = 30000)
    // - operatingExpenses.totalPkr includes cash_wages (5500 + 12000 = 17500), matching ask_books!
    // - requestedCategory returns ONLY supplier_stock_packaging (5500, 1 row)
    const ownerSumRes = await callMcp(ownerTok, 'tools/call', {
      name: 'query_monthly_close_summary',
      arguments: { month: '2026-02', category: 'supplier_stock_packaging' },
    });
    const ownerSum = ownerSumRes.body.result?.structuredContent as {
      moneyIn: {
        totalPkr: number;
        onlineTransferPkr: number;
        localDeliveryCodPkr: number;
        counterCashPkr: number;
      };
      operatingExpenses: {
        totalPkr: number;
        supplierStockPackagingPkr: number;
        cashWagesPkr?: number;
      };
      requestedCategory: {
        name: string;
        totalPkr: number;
        rowIds: string[];
      };
    };
    expect(ownerSum.moneyIn.totalPkr).toBe(30000);
    expect(ownerSum.moneyIn.onlineTransferPkr).toBe(20000);
    expect(ownerSum.moneyIn.localDeliveryCodPkr).toBe(10000);
    expect(ownerSum.moneyIn.counterCashPkr).toBe(0);
    expect(ownerSum.operatingExpenses.totalPkr).toBe(17500);
    expect(ownerSum.requestedCategory.name).toBe('supplier_stock_packaging');
    expect(ownerSum.requestedCategory.totalPkr).toBe(5500);
    expect(ownerSum.requestedCategory.rowIds).toHaveLength(1);

    // Viewer still has cash_wages redacted (sees 5500 opex, NOT 17500)
    const viewerSumRes = await callMcp(viewerTok, 'tools/call', {
      name: 'query_monthly_close_summary',
      arguments: { month: '2026-02' },
    });
    const viewerSum = viewerSumRes.body.result?.structuredContent as {
      operatingExpenses: { totalPkr: number };
      redactedOwnerOnlyLines: boolean;
    };
    expect(viewerSum.redactedOwnerOnlyLines).toBe(true);
    expect(viewerSum.operatingExpenses.totalPkr).toBe(5500);

    // 3. record_owner_answer persists clarification so answered Suspense item leaves list_open_questions
    //    while remaining preserved in the ledger (never deleted/hidden)
    const suspExpRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `exp-susp-d06-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-02',
          date: '2026-02-19',
          amountPkr: '2400.00',
          currency: 'PKR',
          supplier: 'UNKNOWN_SHOP_VENDOR',
          category: 'shop_ops',
          note: 'Missing slip',
          receiptMissing: true,
        }),
      },
    );
    expect(suspExpRes.status).toBe(200);
    const suspExp = (await suspExpRes.json()) as {
      expense?: { entryId?: string };
    };
    const suspItemId = suspExp.expense?.entryId ?? '';
    expect(suspItemId.length).toBeGreaterThan(0);

    const beforeAns = await callMcp(ownerTok, 'tools/call', {
      name: 'list_open_questions',
      arguments: { month: '2026-02' },
    });
    expect(
      (beforeAns.body.result?.structuredContent as { openCount?: number })
        ?.openCount,
    ).toBe(1);

    const ansRes = await callMcp(ownerTok, 'tools/call', {
      name: 'record_owner_answer',
      arguments: {
        month: '2026-02',
        itemId: suspItemId,
        answer: 'Confirmed: courier packing tape for shop orders (shop_ops)',
      },
    });
    expect(ansRes.body.result?.isError).not.toBe(true);

    const afterAns = await callMcp(ownerTok, 'tools/call', {
      name: 'list_open_questions',
      arguments: { month: '2026-02' },
    });
    expect(
      (afterAns.body.result?.structuredContent as { openCount?: number })
        ?.openCount,
    ).toBe(0);

    // Entry MUST still exist in ledger (never deleted!)
    const allExpRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-02',
      {
        method: 'GET',
        headers: { cookie: company.owner.cookie },
      },
    );
    const allExp = (await allExpRes.json()) as {
      entries: Array<{ entryId: string; note: string }>;
    };
    const preserved = allExp.entries.find((e) => e.entryId === suspItemId);
    expect(preserved).toBeDefined();
    expect(preserved?.note).toContain('courier packing tape');

    // 4. MCP start_close MUST obey CompanyCoordinatorDO stop switch AND /lock/release must free locks
    const stopRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/coordinator/stop',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({ stopped: true, reason: 'Sprint 1 stop check' }),
      },
    );
    expect(stopRes.status).toBe(200);

    const blockedStart = await callMcp(ownerTok, 'tools/call', {
      name: 'start_close',
      arguments: {
        month: '2026-02',
        batch: {
          month: '2026-02',
          openingBalancePkr: 0,
          closingBalancePkr: 5000,
          reportedClosingBalancePkr: 5000,
          hasContinuityGap: false,
          rows: [
            {
              externalId: 'D06-STOP-1',
              source: 'wallet_statement',
              date: '2026-02-04',
              direction: 'in',
              amountPkr: '5000.00',
              currency: 'PKR',
              counterparty: 'CUST_STOP',
              category: 'online_transfer',
            },
          ],
        },
      },
    });
    expect(blockedStart.body.result?.isError).toBe(true);
    expect(JSON.stringify(blockedStart.body.result)).toMatch(/stopped|halted/i);

    // Unstop, acquire lock, and prove /lock/release frees the period lock cleanly
    await SELF.fetch('https://ledger-desk.test/api/v1/coordinator/stop', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: company.owner.cookie,
      },
      body: JSON.stringify({ stopped: false }),
    });
    const coordStub = env.COMPANY_COORDINATOR!.get(
      env.COMPANY_COORDINATOR!.idFromName(`company:${company.orgId}:coordinator`),
    );
    const acqRes = await coordStub.fetch(
      'https://ledger-desk.internal/lock/acquire',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-coord-org-id': company.orgId,
        },
        body: JSON.stringify({
          orgId: company.orgId,
          period: '2026-02',
          workflowId: `company:${company.orgId}:close:2026-02`,
        }),
      },
    );
    expect(acqRes.status).toBe(200);

    const relRes = await coordStub.fetch(
      'https://ledger-desk.internal/lock/release',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-coord-org-id': company.orgId,
        },
        body: JSON.stringify({
          orgId: company.orgId,
          period: '2026-02',
        }),
      },
    );
    expect(relRes.status).toBe(200);
    const relJson = (await relRes.json()) as {
      released?: boolean;
      status?: { activeLocks: string[] };
    };
    expect(relJson.released).toBe(true);
    expect(relJson.status?.activeLocks).not.toContain(`${company.orgId}:2026-02`);
  });

  it('DEBT-17: ledger://close-report/{month} redacts OWNER_ONLY_CATEGORIES (cash_wages / owner_drawing_personal) from viewer even when status === suspense', async () => {
    const company = await createCompanyWithMembers('debt17');
    const viewerTok = await mintMcpOAuthToken(company.viewer);

    // Seed an owner-only Suspense entry (cash_wages >= Rs. 1,000 with receiptMissing: true -> status='suspense', category='cash_wages')
    const wageExpRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `exp-wage-susp-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          date: '2026-11-20',
          amountPkr: '9500.00',
          currency: 'PKR',
          supplier: 'SECRET_WAGE_RECIPIENT',
          category: 'cash_wages',
          note: 'Confidential cash wage payout without receipt',
          receiptMissing: true,
        }),
      },
    );
    expect(wageExpRes.status).toBe(200);

    // Seed a non-sensitive shop_ops entry so viewer sees normal entries
    const opsExpRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: company.owner.cookie,
        },
        body: JSON.stringify({
          requestId: `exp-ops-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-11',
          date: '2026-11-21',
          amountPkr: '600.00',
          currency: 'PKR',
          supplier: 'VISIBLE_SHOP_SUPPLIER',
          category: 'shop_ops',
          note: 'Counter bulbs',
          receiptMissing: true,
        }),
      },
    );
    expect(opsExpRes.status).toBe(200);

    // Viewer reads MCP resource ledger://close-report/2026-11 -> MUST NOT see cash_wages Suspense entry!
    const reportRes = await callMcp(viewerTok, 'resources/read', {
      uri: 'ledger://close-report/2026-11',
    });
    expect(reportRes.status).toBe(200);
    const rawText =
      (reportRes.body.result?.contents as Array<{ text?: string }>)?.[0]
        ?.text ?? '{}';
    const report = JSON.parse(rawText) as {
      redactedOwnerOnlyLines: boolean;
      suspenseCount: number;
      entries: Array<{ supplier: string; category: string }>;
    };
    expect(report.redactedOwnerOnlyLines).toBe(true);
    expect(report.entries.some((e) => e.category === 'cash_wages')).toBe(false);
    expect(rawText).not.toContain('SECRET_WAGE_RECIPIENT');
    expect(
      report.entries.some((e) => e.supplier === 'VISIBLE_SHOP_SUPPLIER'),
    ).toBe(true);
  });
});
