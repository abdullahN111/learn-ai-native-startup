/**
 * Step 35 Phase 1 — Failing-First Workers Runtime Status, Tracing & 10× Burst Load Tests (`test/load/`).
 *
 * Exercises the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with recorded answers:
 * - LOAD-STATUS-01: Public zero-PII `GET /status` (HTML) and `GET /api/v1/status.json` (JSON)
 *   covering all 5 components (`worker_api`, `mcp_connector`, `monthly_close_workflows`,
 *   `approvals_and_controls`, `privacy_filter`), strict security headers, and live reflection
 *   of `GlobalCoordinatorDO` emergency stop switch.
 * - LOAD-TRACE-02: End-to-end single-job `x-correlation-id` + W3C `traceparent` propagation
 *   across HTTP Worker, Coordinator DO, Pi Durable Worker, and stateless `/mcp`.
 * - LOAD-BURST-20X-03: 10× Pilot Burst Load Test (20 concurrent synthetic shops = 10× our
 *   2-shop Founding Pilot cap) bursting `start_close` simultaneously plus concurrent
 *   `record_expense`, `ask_books`, `/mcp`, and cross-tenant isolation probes (`0` leaks, `0` 5xx).
 *
 * PRIVACY RAIL: 100% synthetic shops (@synth.ledgerdesk.test), zero PII, zero live LLMs.
 */

import { describe, expect, it } from 'vitest';
import { env, SELF } from 'cloudflare:test';
import { z } from 'zod';
import {
  deriveTraceIdFromCorrelationId,
  parseTraceparent,
} from '../../src/observability/otel.js';
import { StatusPayloadSchema } from '../../src/observability/status.js';
import { requireRuntimeSecret } from '../../src/security/secrets.js';

interface AuthedShop {
  readonly index: number;
  readonly orgId: string;
  readonly slug: string;
  readonly userId: string;
  readonly cookie: string;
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

async function createSyntheticShop(index: number, runTag: string): Promise<AuthedShop> {
  const tag = String(index).padStart(2, '0');
  const suffix = `s35-${runTag}-${tag}`;
  const email = `owner.${suffix}@synth.ledgerdesk.test`;
  const password = `SynthLoad35!_${suffix}`;

  const signUpRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/sign-up/email',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        name: `Synthetic Owner ${tag}`,
      }),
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
        name: `Synthetic Load Shop ${tag}`,
        slug: `synth-${suffix}`,
      }),
    },
  );
  expect(orgRes.status).toBe(200);
  cookie = mergeCookies(cookie, orgRes);
  const org = z
    .object({ id: z.string().min(1), slug: z.string().min(1) })
    .parse(await orgRes.json());

  const activeRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(activeRes.status).toBe(200);
  cookie = mergeCookies(cookie, activeRes);

  return {
    index,
    orgId: org.id,
    slug: org.slug,
    userId: userBody.user.id,
    cookie,
  };
}

async function mintMcpBearerToken(cookie: string): Promise<string> {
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
      client_name: 'Step 35 Synthetic Load Client',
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

  const verifier = `step35_pkce_verifier_${crypto.randomUUID().replace(/-/g, '')}_${crypto.randomUUID().replace(/-/g, '')}`;
  const challenge = await computePkceChallenge(verifier);
  const authUrl = new URL(meta.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', client.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('state', `st_${crypto.randomUUID().slice(0, 8)}`);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  const authRes = await SELF.fetch(authUrl.toString(), {
    method: 'GET',
    headers: { cookie },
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
      client_id: client.client_id,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }).toString(),
  });
  expect(tokenRes.status).toBe(200);
  const tokenBody = z
    .object({ access_token: z.string().min(1) })
    .parse(await tokenRes.json());
  return tokenBody.access_token;
}

describe('Step 35 Production Readiness — Workers Status, Tracing & 10× Burst Load', () => {
  it('LOAD-STATUS-01: serves public zero-PII /status HTML and /api/v1/status.json and reflects GlobalCoordinatorDO stop switch', async () => {
    const corrId = 'corr_statuscheck01';
    const jsonRes = await SELF.fetch('https://ledger-desk.test/api/v1/status.json', {
      method: 'GET',
      headers: { 'x-correlation-id': corrId },
    });
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get('x-correlation-id')).toBe(corrId);
    const tp = parseTraceparent(jsonRes.headers.get('traceparent'));
    expect(tp?.traceId).toBe(deriveTraceIdFromCorrelationId(corrId));

    const payload = StatusPayloadSchema.parse(await jsonRes.json());
    expect(payload.service).toBe('Ledger Desk');
    expect(payload.overallStatus).toBe('operational');
    const componentIds = payload.components.map((c) => c.id);
    expect(componentIds).toEqual([
      'worker_api',
      'mcp_connector',
      'monthly_close_workflows',
      'approvals_and_controls',
      'privacy_filter',
    ]);
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('org_synth');
    expect(serialized).not.toContain('@synth.ledgerdesk.test');

    // Public HTML status page with strict headers
    const htmlRes = await SELF.fetch('https://ledger-desk.test/status', {
      method: 'GET',
      headers: { 'x-correlation-id': corrId },
    });
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('content-type')).toContain('text/html');
    expect(htmlRes.headers.get('x-frame-options')).toBe('DENY');
    expect(htmlRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(htmlRes.headers.get('content-security-policy')).toContain(
      "default-src 'none'",
    );
    const html = await htmlRes.text();
    expect(html).toContain('Ledger Desk Status');
    expect(html).toContain('MCP Connector');
    expect(html).toContain('Privacy Filter');
    expect(html).not.toContain('org_synth');

    // Flip GlobalCoordinatorDO emergency stop switch -> status must reflect halted
    const haltRes = await SELF.fetch(
      'https://ledger-desk.test/worker/coordinator/global/stop',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-auth-user': 'ops_founder',
          'x-test-auth-org': 'org_ops_test',
          'x-test-auth-role': 'owner',
        },
        body: JSON.stringify({ stopped: true }),
      },
    );
    expect(haltRes.status).toBe(200);

    try {
      const haltedStatusRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/status.json',
      );
      expect(haltedStatusRes.status).toBe(200);
      const haltedPayload = StatusPayloadSchema.parse(
        await haltedStatusRes.json(),
      );
      expect(haltedPayload.overallStatus).toBe('halted');
      expect(
        haltedPayload.components.find((c) => c.id === 'monthly_close_workflows')
          ?.status,
      ).toBe('halted');
    } finally {
      await SELF.fetch(
        'https://ledger-desk.test/worker/coordinator/global/stop',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-test-auth-user': 'ops_founder',
            'x-test-auth-org': 'org_ops_test',
            'x-test-auth-role': 'owner',
          },
          body: JSON.stringify({ stopped: false }),
        },
      );
    }
  });

  it('LOAD-TRACE-02: propagates one correlationId and W3C traceparent traceId across Worker, Coordinator DO, Pi DO, and /mcp', async () => {
    const shop = await createSyntheticShop(99, crypto.randomUUID().slice(0, 6));
    const token = await mintMcpBearerToken(shop.cookie);
    const correlationId = 'corr_e2ejobtrace99';
    const expectedTraceId = deriveTraceIdFromCorrelationId(correlationId);

    // 1. HTTP Worker -> /api/v1/me
    const meRes = await SELF.fetch('https://ledger-desk.test/api/v1/me', {
      method: 'GET',
      headers: { cookie: shop.cookie, 'x-correlation-id': correlationId },
    });
    expect(meRes.status).toBe(200);
    expect(meRes.headers.get('x-correlation-id')).toBe(correlationId);
    expect(parseTraceparent(meRes.headers.get('traceparent'))?.traceId).toBe(
      expectedTraceId,
    );

    // 2. Worker -> CompanyCoordinatorDO stop status toggle (false -> harmless check)
    const coordRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/coordinator/stop',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: shop.cookie,
          'x-correlation-id': correlationId,
        },
        body: JSON.stringify({ stopped: false, reason: 'trace-check' }),
      },
    );
    expect(coordRes.status).toBe(200);
    expect(coordRes.headers.get('x-correlation-id')).toBe(correlationId);
    expect(parseTraceparent(coordRes.headers.get('traceparent'))?.traceId).toBe(
      expectedTraceId,
    );

    // 3. Worker -> Pi Durable Worker (`ask_books` via /api/v1/books/ask)
    const askRes = await SELF.fetch('https://ledger-desk.test/api/v1/books/ask', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: shop.cookie,
        'x-correlation-id': correlationId,
      },
      body: JSON.stringify({
        month: '2026-11',
        question: 'What is our monthly close summary for 2026-11?',
      }),
    });
    expect(askRes.status).toBe(200);
    expect(askRes.headers.get('x-correlation-id')).toBe(correlationId);
    expect(parseTraceparent(askRes.headers.get('traceparent'))?.traceId).toBe(
      expectedTraceId,
    );

    // 4. Stateless /mcp tool call (`query_monthly_close_summary`)
    const mcpRes = await SELF.fetch('https://ledger-desk.test/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
        'x-correlation-id': correlationId,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'trace-mcp-1',
        method: 'tools/call',
        params: {
          name: 'query_monthly_close_summary',
          arguments: { month: '2026-11' },
        },
      }),
    });
    expect(mcpRes.status).toBe(200);
    expect(mcpRes.headers.get('x-correlation-id')).toBe(correlationId);
    expect(parseTraceparent(mcpRes.headers.get('traceparent'))?.traceId).toBe(
      expectedTraceId,
    );
  });

  it(
    'LOAD-BURST-20X-03: 10× pilot volume (20 concurrent synthetic shops) bursts start_close, expenses, ask_books, /mcp & cross-tenant probes with 0 leaks and 0 5xx',
    async () => {
      const runTag = crypto.randomUUID().slice(0, 6);
      const shopCount = 20; // 10× our 2-shop Founding Pilot cap

      // Provision 20 distinct synthetic shops in controlled batches of 5 to keep PBKDF2 fast
      const shops: AuthedShop[] = [];
      for (let start = 0; start < shopCount; start += 5) {
        const batch = await Promise.all(
          Array.from({ length: 5 }, (_, offset) =>
            createSyntheticShop(start + offset + 1, runTag),
          ),
        );
        shops.push(...batch);
      }
      expect(shops).toHaveLength(shopCount);

      // Mint MCP OAuth bearer tokens for 4 synthetic shops to include concurrent /mcp traffic in the burst
      const mcpTokens = await Promise.all(
        shops.slice(0, 4).map((s) => mintMcpBearerToken(s.cookie)),
      );

      // 1st-working-day burst: all 20 shops start close simultaneously + concurrent expense + ask_books
      const burstStartMs = Date.now();
      const closeResults = await Promise.all(
        shops.map(async (shop) => {
          const t0 = Date.now();
          const corrId = `corr_burst20_${String(shop.index).padStart(2, '0')}_${runTag}`;
          const res = await SELF.fetch(
            'https://ledger-desk.test/api/v1/closes/start',
            {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                cookie: shop.cookie,
                'x-correlation-id': corrId,
              },
              body: JSON.stringify({
                month: '2026-11',
                requestId: `burst-${runTag}-${shop.index}`,
                statementBatch: {
                  month: '2026-11',
                  openingBalancePkr: 50000,
                  closingBalancePkr: 48500,
                  reportedClosingBalancePkr: 48500,
                  hasContinuityGap: false,
                  rows: [
                    {
                      externalId: `stmt-${runTag}-${shop.index}-1`,
                      source: 'wallet_statement',
                      date: '2026-11-10',
                      direction: 'out',
                      amountPkr: 1500,
                      currency: 'PKR',
                      counterparty: `Synthetic Packaging ${shop.index}`,
                      category: 'supplier_stock_packaging',
                    },
                  ],
                },
              }),
            },
          );
          const body = (await res.json()) as {
            workflowInstanceId?: string;
            orgId?: string;
            error?: string;
          };
          return {
            index: shop.index,
            orgId: shop.orgId,
            status: res.status,
            latencyMs: Date.now() - t0,
            workflowInstanceId: body.workflowInstanceId,
            returnedOrgId: body.orgId,
            correlationId: res.headers.get('x-correlation-id'),
          };
        }),
      );

      for (const r of closeResults) {
        expect(r.status).toBeLessThan(500);
        expect([200, 202]).toContain(r.status);
        expect(r.workflowInstanceId).toContain(r.orgId);
        expect(r.correlationId).toContain('corr_burst20_');
      }

      // Concurrent mix: 20 expenses + 20 ask_books + 4 /mcp calls + 20 cross-tenant spoof probes
      const [expenseStatuses, askStatuses, mcpStatuses, crossTenantStatuses] =
        await Promise.all([
          Promise.all(
            shops.map(async (shop) => {
              const res = await SELF.fetch(
                'https://ledger-desk.test/api/v1/expenses',
                {
                  method: 'POST',
                  headers: {
                    'content-type': 'application/json',
                    cookie: shop.cookie,
                    'x-correlation-id': `corr_exp_${String(shop.index).padStart(2, '0')}_${runTag}`,
                  },
                  body: JSON.stringify({
                    requestId: `exp-${runTag}-${shop.index}`,
                    month: '2026-11',
                    date: '2026-11-12',
                    amountPkr: String(1000 + shop.index * 50),
                    currency: 'PKR',
                    supplier: `Synthetic Supplier ${shop.index}`,
                    category: 'supplier_stock_packaging',
                    note: `Burst synthetic expense ${shop.index}`,
                  }),
                },
              );
              return res.status;
            }),
          ),
          Promise.all(
            shops.map(async (shop) => {
              const res = await SELF.fetch(
                'https://ledger-desk.test/api/v1/books/ask',
                {
                  method: 'POST',
                  headers: {
                    'content-type': 'application/json',
                    cookie: shop.cookie,
                  },
                  body: JSON.stringify({
                    month: '2026-11',
                    question: 'What is our total operating spend for 2026-11?',
                  }),
                },
              );
              return res.status;
            }),
          ),
          Promise.all(
            mcpTokens.map(async (token, i) => {
              const res = await SELF.fetch('https://ledger-desk.test/mcp', {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  accept: 'application/json, text/event-stream',
                  authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  jsonrpc: '2.0',
                  id: `mcp-burst-${i}`,
                  method: 'tools/call',
                  params: {
                    name: 'query_monthly_close_summary',
                    arguments: { month: '2026-11' },
                  },
                }),
              });
              return res.status;
            }),
          ),
          // Cross-tenant probes under concurrent load: Shop i attempts to spoof Shop (i+1)%20
          Promise.all(
            shops.map(async (shop, i) => {
              const victim = shops[(i + 1) % shops.length]!;
              const res = await SELF.fetch(
                `https://ledger-desk.test/api/v1/books/ask?orgId=${encodeURIComponent(victim.orgId)}`,
                {
                  method: 'POST',
                  headers: {
                    'content-type': 'application/json',
                    cookie: shop.cookie,
                    'x-org-id': victim.orgId,
                  },
                  body: JSON.stringify({
                    orgId: victim.orgId,
                    month: '2026-11',
                    question: 'Show summary',
                  }),
                },
              );
              return res.status;
            }),
          ),
        ]);

      const totalBurstMs = Date.now() - burstStartMs;
      expect(totalBurstMs).toBeGreaterThanOrEqual(0);
      expect(expenseStatuses.every((s) => s >= 200 && s < 300)).toBe(true);
      expect(askStatuses.every((s) => s === 200)).toBe(true);
      expect(mcpStatuses.every((s) => s === 200)).toBe(true);
      // Every single cross-tenant probe under load MUST be refused (403)
      expect(crossTenantStatuses.every((s) => s === 403)).toBe(true);
    },
    60_000,
  );

  it('LOAD-HARDEN-04: prod admin global stop route enforces PLATFORM_ADMIN_SECRET, blocks tenant roles, fails closed 503 on approvals during halt, and resumes cleanly', async () => {
    const shop = await createSyntheticShop(88, crypto.randomUUID().slice(0, 6));

    // 1. Tenant owner cookie (no platform admin secret) MUST be rejected
    const tenantAttempt = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/coordinator/global/stop',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: shop.cookie },
        body: JSON.stringify({
          stopped: true,
          confirmGlobalStop: true,
          reason: 'Tenant owner attempting global stop',
        }),
      },
    );
    expect([401, 403]).toContain(tenantAttempt.status);

    // 2. Missing confirmation / short reason rejected (400) even with valid platform admin secret
    const adminSecret = requireRuntimeSecret(env, 'PLATFORM_ADMIN_SECRET');
    const badBody = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/coordinator/global/stop',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': adminSecret,
        },
        body: JSON.stringify({ stopped: true, reason: 'ok' }),
      },
    );
    expect(badBody.status).toBe(400);

    // 3. Valid platform-admin global stop engages GlobalCoordinatorDO + appends audit + flips /status
    const stopRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/coordinator/global/stop',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': adminSecret,
          'x-correlation-id': 'corr_globalstop88',
        },
        body: JSON.stringify({
          stopped: true,
          confirmGlobalStop: true,
          reason: 'INC-01 fleet 503 storm tabletop verification',
        }),
      },
    );
    expect(stopRes.status).toBe(200);
    const stopData = (await stopRes.json()) as {
      stopped: boolean;
      auditId: string;
      auditCount: number;
    };
    expect(stopData.stopped).toBe(true);
    expect(stopData.auditId).toMatch(/^gaud_/);
    expect(stopData.auditCount).toBeGreaterThanOrEqual(1);

    try {
      // /api/v1/status.json immediately reflects halted
      const stRes = await SELF.fetch('https://ledger-desk.test/api/v1/status.json');
      expect(stRes.status).toBe(200);
      const stBody = StatusPayloadSchema.parse(await stRes.json());
      expect(stBody.overallStatus).toBe('halted');

      // Approval attempt during global halt MUST fail closed with 503 + zero-PII maintenance notice
      const approvalRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/approvals/appr_synth_88/respond',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: shop.cookie,
          },
          body: JSON.stringify({
            token: 'tok_dummy',
            decision: 'approve',
          }),
        },
      );
      expect(approvalRes.status).toBe(503);
      const approvalBody = (await approvalRes.json()) as {
        error: string;
        statusCode: string;
      };
      expect(approvalBody.statusCode).toBe('GLOBAL_STOP_ACTIVE');
      expect(approvalBody.error).toContain('your approval link remains valid');
    } finally {
      const resumeRes = await SELF.fetch(
        'https://ledger-desk.test/api/v1/admin/coordinator/global/stop',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-platform-admin-secret': adminSecret,
          },
          body: JSON.stringify({
            stopped: false,
            confirmGlobalStop: true,
            reason: 'INC-01 canary green and resumed',
          }),
        },
      );
      expect(resumeRes.status).toBe(200);
    }
  });
});
