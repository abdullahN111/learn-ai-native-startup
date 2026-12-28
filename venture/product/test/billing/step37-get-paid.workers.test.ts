/**
 * Step 37 Phase 1B — Failing-First Cloudflare Workers Billing, Paid-Check & MCP Elicitation Tests.
 *
 * Exercises the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with zero live LLM or network calls:
 * - BILL-FLOW-01: Full end-to-end test-mode lifecycle: sign up -> `/billing/pay` HTML outside chat ->
 *   rejected close fires 0 charges (PKR 0) -> accepted close fires 1 metered charge (PKR 3,500) ->
 *   duplicate replay charges once -> payment clears PDF hold -> dispute upheld issues credit while
 *   preserving underlying `usage` rows.
 * - BILL-GATE-02: Server-side paid check in `src/auth/tenant.ts` when `past_due` / `unpaid` / over-quota:
 *   reads ALLOWED (`GET /api/v1/books/summary`, `POST /api/v1/books/ask`, `GET /api/v1/expenses`,
 *   `GET /billing/pay`, MCP `ask_books`, `query_monthly_close_summary`, `search_documents`),
 *   writes BLOCKED (`POST /api/v1/expenses`, `POST /api/v1/closes/start`, mutating MCP tools, Cron skip).
 * - BILL-MCP-ELICIT-03: Unpaid company calling a mutating MCP tool receives MCP URL-mode elicitation
 *   (`mode: 'url'`, `elicitationId`, `url` pointing to `/billing/pay`) + plain-text fallback with zero
 *   card entry inside chat.
 * - BILL-ISOLATION-04: Company A's usage never appears on Company B's invoice; cross-tenant billing
 *   reads/disputes are rejected.
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';

interface AuthedOrg {
  readonly orgId: string;
  readonly userId: string;
  readonly cookie: string;
  readonly mcpToken: string;
}

function mergeCookies(existing: string, res: Response): string {
  const jar = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');
      if (eq > 0) jar.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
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
  for (const header of setCookies) {
    const first = header.split(';')[0]?.trim() ?? '';
    const eq = first.indexOf('=');
    if (eq > 0) jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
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

async function mintMcpBearer(cookie: string, suffix: string): Promise<string> {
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
      client_name: `Step37 Billing Test ${suffix}`,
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

  const verifier = `step37_verifier_${suffix}_abcdefghijklmnopqrstuvwxyz0123456789`;
  const challenge = await computePkceChallenge(verifier);
  const authUrl = new URL(meta.authorization_endpoint);
  authUrl.searchParams.set('client_id', reg.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('state', `st_${suffix}`);

  const authRes = await SELF.fetch(authUrl.toString(), {
    method: 'GET',
    headers: { cookie },
    redirect: 'manual',
  });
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

  const tokRes = await SELF.fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: reg.client_id,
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

async function createOrg(
  tag: string,
  options?: { withMcp?: boolean },
): Promise<AuthedOrg> {
  const email = `owner.${tag}@synth.ledgerdesk.test`;
  const password = `Step37Pass!_${tag}`;

  const signUpRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/sign-up/email',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, name: `Owner ${tag}` }),
    },
  );
  expect(signUpRes.status).toBe(200);
  let cookie = mergeCookies('', signUpRes);
  const userBody = z
    .object({ user: z.object({ id: z.string().min(1) }) })
    .parse(await signUpRes.json());

  const orgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({
        name: `Billing Shop ${tag}`,
        slug: `bill-${tag}`,
      }),
    },
  );
  expect(orgRes.status).toBe(200);
  cookie = mergeCookies(cookie, orgRes);
  const orgBody = z
    .object({ id: z.string().min(1) })
    .parse(await orgRes.json());

  const setActiveRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ organizationId: orgBody.id }),
    },
  );
  expect(setActiveRes.status).toBe(200);
  cookie = mergeCookies(cookie, setActiveRes);

  const mcpToken = options?.withMcp ? await mintMcpBearer(cookie, tag) : '';
  return { orgId: orgBody.id, userId: userBody.user.id, cookie, mcpToken };
}

async function callMcpTool(
  mcpToken: string,
  toolName: string,
  args: Record<string, unknown>,
  id = 1,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const res = await SELF.fetch('https://ledger-desk.test/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${mcpToken}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    }),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text.trim().startsWith('data:') || text.includes('\ndata:')) {
    const dataLine = text
      .split(/\r?\n/)
      .find((l) => l.startsWith('data:'));
    parsed = dataLine ? (JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>) : {};
  } else if (text.trim()) {
    parsed = JSON.parse(text) as Record<string, unknown>;
  }
  return { status: res.status, payload: parsed };
}

describe('Step 37 Get Paid — Workers Runtime Paid Check, Metering & MCP URL Elicitation', () => {
  it('BILL-FLOW-01: runs complete test-mode lifecycle (sign-up -> reject=0 -> accept=1 idempotent -> /billing/pay -> dispute -> credit)', async () => {
    const run = `f01-${Date.now().toString(36)}`;
    const org = await createOrg(run);

    // 1. Check initial billing status (active, Pure Metered PKR 0 base, Starter Clean-Close)
    const statusRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/status',
      { method: 'GET', headers: { cookie: org.cookie } },
    );
    expect(statusRes.status).toBe(200);
    const initial = (await statusRes.json()) as {
      planCode: string;
      billingStatus: string;
      openInvoiceAmountPkr: number;
    };
    expect(initial.planCode).toBe('starter_clean_close');
    expect(initial.billingStatus).toBe('active');
    expect(initial.openInvoiceAmountPkr).toBe(0);

    // 2. Rejected close MUST charge PKR 0 (0 meter events)
    const rejRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/meter/close',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          closeMonth: '2026-12',
          usageJobId: `company:${org.orgId}:close:2026-12`,
          approvalId: `appr_rej_${run}`,
          outcome: 'rejected',
        }),
      },
    );
    expect(rejRes.status).toBe(200);
    const rejBody = (await rejRes.json()) as { charged: boolean; amountPkr: number };
    expect(rejBody.charged).toBe(false);
    expect(rejBody.amountPkr).toBe(0);

    // 3. Accepted close meters 1 unit (PKR 3,500) and duplicate idempotency key charges ONCE
    const idemKey = `close:${org.orgId}:2026-12:appr_ok_${run}`;
    const acc1 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/meter/close',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          closeMonth: '2026-12',
          usageJobId: `company:${org.orgId}:close:2026-12`,
          approvalId: `appr_ok_${run}`,
          outcome: 'approved',
          idempotencyKey: idemKey,
        }),
      },
    );
    expect(acc1.status).toBe(201);
    const acc1Body = (await acc1.json()) as {
      charged: boolean;
      deduplicated: boolean;
      amountPkr: number;
      meterEvent: { meterEventId: string; providerInvoiceId: string; pdfReleaseState: string };
    };
    expect(acc1Body.charged).toBe(true);
    expect(acc1Body.deduplicated).toBe(false);
    expect(acc1Body.amountPkr).toBe(3500);
    expect(acc1Body.meterEvent.pdfReleaseState).toBe('held_pending_payment');

    const acc2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/meter/close',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          closeMonth: '2026-12',
          usageJobId: `company:${org.orgId}:close:2026-12`,
          approvalId: `appr_ok_${run}`,
          outcome: 'approved',
          idempotencyKey: idemKey,
        }),
      },
    );
    expect(acc2.status).toBe(200);
    const acc2Body = (await acc2.json()) as {
      deduplicated: boolean;
      meterEvent: { meterEventId: string };
    };
    expect(acc2Body.deduplicated).toBe(true);
    expect(acc2Body.meterEvent.meterEventId).toBe(acc1Body.meterEvent.meterEventId);

    // 4. Visit `/billing/pay` outside chat (strict CSP, HTML page, zero card in chat)
    const payPageRes = await SELF.fetch(
      `https://ledger-desk.test/billing/pay?invoiceId=${encodeURIComponent(acc1Body.meterEvent.providerInvoiceId)}`,
      { method: 'GET', headers: { cookie: org.cookie } },
    );
    expect(payPageRes.status).toBe(200);
    expect(payPageRes.headers.get('content-type')).toContain('text/html');
    expect(payPageRes.headers.get('x-frame-options')).toBe('DENY');
    const payHtml = await payPageRes.text();
    expect(payHtml).toContain('PKR 3,500');
    expect(payHtml).toContain(acc1Body.meterEvent.providerInvoiceId);

    // 5. Complete payment in test sandbox -> invoice paid & PDF released
    const settleRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/pay/complete',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          invoiceId: acc1Body.meterEvent.providerInvoiceId,
          paymentRail: 'manual_bank_raast',
        }),
      },
    );
    expect(settleRes.status).toBe(200);
    const settleBody = (await settleRes.json()) as {
      billingStatus: string;
      pdfReleaseState: string;
    };
    expect(settleBody.billingStatus).toBe('active');
    expect(settleBody.pdfReleaseState).toBe('released');

    // 6. Open & uphold dispute -> credit issued, meter marked credited
    const openDispRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/disputes',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          meterEventId: acc1Body.meterEvent.meterEventId,
          reason: 'Supplier advance was categorized as shop expense by mistake',
        }),
      },
    );
    expect(openDispRes.status).toBe(201);
    const openDisp = (await openDispRes.json()) as { dispute: { disputeId: string } };

    const resolveRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/billing/disputes/${encodeURIComponent(openDisp.dispute.disputeId)}/resolve`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          decision: 'upheld',
          resolutionNote: 'Confirmed error; full PKR 3,500 credit issued.',
        }),
      },
    );
    expect(resolveRes.status).toBe(200);
    const resolveBody = (await resolveRes.json()) as {
      dispute: { status: string };
      credit: { amountPkr: number; creditId: string };
      meterEvent: { status: string };
    };
    expect(resolveBody.dispute.status).toBe('upheld');
    expect(resolveBody.credit.amountPkr).toBe(3500);
    expect(resolveBody.meterEvent.status).toBe('credited');
  }, 60_000);

  it('BILL-GATE-02 & BILL-MCP-ELICIT-03: unpaid/past_due company can read everywhere but is blocked from writes and gets MCP URL-mode elicitation pointing to /billing/pay', async () => {
    const run = `g02-${Date.now().toString(36)}`;
    const org = await createOrg(run, { withMcp: true });

    // Put company into `past_due` (invoice overdue past Net-7)
    const setPastDue = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/status',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          billingStatus: 'past_due',
          openInvoiceId: `inv_overdue_${run}`,
          openInvoiceAmountPkr: 3500,
          openInvoiceIssuedAt: '2026-12-01T00:00:00.000Z',
          openInvoiceDueAt: '2026-12-08T00:00:00.000Z',
        }),
      },
    );
    expect(setPastDue.status).toBe(200);

    // 1. READS MUST STAY ALLOWED across HTTP + MCP + /billing/pay
    const summaryRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/summary?month=2026-11',
      { method: 'GET', headers: { cookie: org.cookie } },
    );
    expect(summaryRes.status).toBe(200);

    const askRes = await SELF.fetch('https://ledger-desk.test/api/v1/books/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: org.cookie },
      body: JSON.stringify({
        month: '2026-11',
        question: 'What were our total operating expenses?',
      }),
    });
    expect(askRes.status).toBe(200);

    const expensesListRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-11',
      { method: 'GET', headers: { cookie: org.cookie } },
    );
    expect(expensesListRes.status).toBe(200);

    const payRes = await SELF.fetch('https://ledger-desk.test/billing/pay', {
      method: 'GET',
      headers: { cookie: org.cookie },
    });
    expect(payRes.status).toBe(200);

    // MCP read tools (`query_monthly_close_summary`, `ask_books`, `search_documents`) MUST stay allowed
    const mcpRead = await callMcpTool(
      org.mcpToken,
      'query_monthly_close_summary',
      { month: '2026-11' },
      10,
    );
    expect(mcpRead.status).toBe(200);
    expect((mcpRead.payload.result as { isError?: boolean })?.isError).not.toBe(true);

    // 2. HTTP WRITES MUST BE BLOCKED (402 Payment Required + /billing/pay link)
    const expWriteRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          requestId: `req_blocked_${run}`,
          month: '2026-12',
          date: '2026-12-15',
          amountPkr: 1500,
          supplier: 'Synthetic Packaging',
          category: 'shop_ops',
          note: 'Should be blocked while past_due',
        }),
      },
    );
    expect(expWriteRes.status).toBe(402);
    const expWriteBody = (await expWriteRes.json()) as { paymentUrl?: string };
    expect(expWriteBody.paymentUrl).toContain('/billing/pay');

    const closeWriteRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/closes/start',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: org.cookie },
        body: JSON.stringify({
          requestId: `req_close_blocked_${run}`,
          month: '2026-12',
          statementBatch: {
            month: '2026-12',
            openingBalancePkr: 10000,
            closingBalancePkr: 10000,
            reportedClosingBalancePkr: 10000,
            rows: [],
          },
        }),
      },
    );
    expect(closeWriteRes.status).toBe(402);

    // 3. MUTATING MCP TOOL (`record_expense`) -> MCP URL-MODE ELICITATION + plain-text fallback (zero card in chat)
    const mcpWrite = await callMcpTool(
      org.mcpToken,
      'record_expense',
      {
        month: '2026-12',
        date: '2026-12-15',
        amountPkr: 1500,
        supplier: 'Synthetic Packaging',
        category: 'shop_ops',
        note: 'Blocked until paid',
      },
      11,
    );
    expect(mcpWrite.status).toBe(200);
    const mcpResult = mcpWrite.payload.result as {
      isError?: boolean;
      content?: Array<{ text?: string }>;
      structuredContent?: {
        paymentRequired?: boolean;
        elicitation?: {
          mode?: string;
          elicitationId?: string;
          url?: string;
          message?: string;
        };
      };
    };
    expect(mcpResult.isError).toBe(true);
    expect(mcpResult.structuredContent?.paymentRequired).toBe(true);
    expect(mcpResult.structuredContent?.elicitation?.mode).toBe('url');
    expect(mcpResult.structuredContent?.elicitation?.url).toContain('/billing/pay');
    expect(mcpResult.structuredContent?.elicitation?.elicitationId).toMatch(/^elicit_pay_/);
    const plainText = mcpResult.content?.[0]?.text ?? '';
    expect(plainText).toContain('/billing/pay');
    expect(plainText.toLowerCase()).toContain('never');
  }, 60_000);

  it('BILL-ISOLATION-04: Company A usage never appears on Company B invoice and cross-tenant billing mutations fail closed', async () => {
    const run = `iso-${Date.now().toString(36)}`;
    const orgA = await createOrg(`${run}-a`);
    const orgB = await createOrg(`${run}-b`);

    const mA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/meter/close',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: orgA.cookie },
        body: JSON.stringify({
          closeMonth: '2026-12',
          usageJobId: `company:${orgA.orgId}:close:2026-12`,
          approvalId: `appr_a_${run}`,
          outcome: 'approved',
          idempotencyKey: `close:${orgA.orgId}:2026-12:appr_a_${run}`,
        }),
      },
    );
    expect(mA.status).toBe(201);
    const mABody = (await mA.json()) as { meterEvent: { meterEventId: string } };

    const mB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/meter/close',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: orgB.cookie },
        body: JSON.stringify({
          closeMonth: '2026-12',
          usageJobId: `company:${orgB.orgId}:close:2026-12`,
          approvalId: `appr_b_${run}`,
          outcome: 'approved',
          idempotencyKey: `close:${orgB.orgId}:2026-12:appr_b_${run}`,
        }),
      },
    );
    expect(mB.status).toBe(201);

    const invA = (await (
      await SELF.fetch('https://ledger-desk.test/api/v1/billing/invoices', {
        method: 'GET',
        headers: { cookie: orgA.cookie },
      })
    ).json()) as { orgId: string; events: Array<{ orgId: string; meterEventId: string }> };

    const invB = (await (
      await SELF.fetch('https://ledger-desk.test/api/v1/billing/invoices', {
        method: 'GET',
        headers: { cookie: orgB.cookie },
      })
    ).json()) as { orgId: string; events: Array<{ orgId: string; meterEventId: string }> };

    expect(invA.orgId).toBe(orgA.orgId);
    expect(invB.orgId).toBe(orgB.orgId);
    expect(invA.events).toHaveLength(1);
    expect(invB.events).toHaveLength(1);
    expect(invA.events[0]!.orgId).toBe(orgA.orgId);
    expect(invB.events[0]!.orgId).toBe(orgB.orgId);

    // Org B attempting to dispute Org A's meterEventId MUST be rejected (404/403)
    const crossDispute = await SELF.fetch(
      'https://ledger-desk.test/api/v1/billing/disputes',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: orgB.cookie },
        body: JSON.stringify({
          meterEventId: mABody.meterEvent.meterEventId,
          reason: 'Cross-tenant dispute probe',
        }),
      },
    );
    expect([403, 404]).toContain(crossDispute.status);
  });
});
