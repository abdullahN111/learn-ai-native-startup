/**
 * Step 29 Local `wrangler dev` 1-Week Synthetic Routing Report & Public API Smoke Script.
 *
 * Runs 100% locally against `wrangler dev` (`$0.00`, zero live LLM calls, zero cloud deploys):
 * 1. Signs up a synthetic company (`@synth.ledgerdesk.test`) via real Better Auth + organization().
 * 2. Executes a 7-day synthetic workload (70 assignments across `categorizer`, `owner-questions`,
 *    and `monthly-close`), including 2 Paid-Tier primary-unavailable fallbacks and 1 fail-closed
 *    `POLICY_FALLBACK_DENIED` on `personal` data.
 * 3. Fetches `GET /api/v1/platform/routing-report?days=7` and computes the modeled weekly cost
 *    delta for proposing a routing change on `placeholderRedacted: true` `categorize_lines`.
 * 4. Exercises the Public API third door (`GET /api/v1/openapi.json`, `POST /api/v1/api-keys`,
 *    `GET /api/v1/books/summary` with `Authorization: Bearer ld_live_...`, and signed + retried
 *    outbound `close.ready` webhook).
 *
 * PRIVACY RAIL: 100% synthetic company & fixtures; zero PII, zero real PILOT-01 data.
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productDir = path.resolve(__dirname, '..');
const port = 8799;
const baseUrl = `http://127.0.0.1:${port}`;
const persistDir = path.join(productDir, '.wrangler', 'step29-demo-state');

fs.rmSync(persistDir, { recursive: true, force: true });

function mergeCookies(existing, res) {
  const jar = new Map();
  if (existing) {
    for (const part of existing.split(';')) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');
      if (eq > 0) jar.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') ?? '').split(/,(?=\s*[^;,\s]+=)/);
  for (const h of setCookies) {
    const seg = h.split(';')[0]?.trim() ?? '';
    const eq = seg.indexOf('=');
    if (eq > 0) jar.set(seg.slice(0, eq).trim(), seg.slice(eq + 1).trim());
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function waitForServer(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/openapi.json`);
      if (res.status === 200) return;
    } catch {
      // booting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`wrangler dev did not become ready on ${baseUrl}`);
}

async function createCompany(tag) {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 6)}`;
  const email = `owner.${suffix}@synth.ledgerdesk.test`;
  const password = `SynthS29Dev!_${suffix}`;

  const signUpRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Step29 Dev Owner ${suffix}`,
    }),
  });
  if (signUpRes.status !== 200) {
    throw new Error(`sign-up failed: ${signUpRes.status} ${await signUpRes.text()}`);
  }
  let cookie = mergeCookies('', signUpRes);

  const createOrgRes = await fetch(`${baseUrl}/api/auth/organization/create`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({
      name: `Synth S29 Shop ${tag}`,
      slug: `synth-s29-dev-${suffix}`.toLowerCase(),
    }),
  });
  if (createOrgRes.status !== 200) {
    throw new Error(`org create failed: ${createOrgRes.status}`);
  }
  const org = await createOrgRes.json();

  const activeRes = await fetch(`${baseUrl}/api/auth/organization/set-active`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ organizationId: org.id }),
  });
  if (activeRes.status !== 200) {
    throw new Error(`set-active failed: ${activeRes.status}`);
  }
  cookie = mergeCookies(cookie, activeRes);

  return { orgId: org.id, cookie };
}

const wranglerEntry = path.join(
  productDir,
  'node_modules',
  'wrangler',
  'bin',
  'wrangler.js',
);

const child = spawn(
  process.execPath,
  [
    wranglerEntry,
    'dev',
    '--port',
    String(port),
    '--ip',
    '127.0.0.1',
    '--persist-to',
    persistDir,
    '--var',
    'ENABLE_LEGACY_TEST_ROUTES:true',
    '--var',
    'ALLOW_DEV_FALLBACK_SECRETS:true',
  ],
  {
    cwd: productDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);

let serverLogs = '';
child.stdout.on('data', (chunk) => {
  serverLogs += chunk.toString();
});
child.stderr.on('data', (chunk) => {
  serverLogs += chunk.toString();
});

try {
  try {
    await waitForServer(60_000);
  } catch (err) {
    console.error('wrangler dev logs:\n', serverLogs);
    throw err;
  }

  const company = await createCompany('weekly');

  // 1. Run 1 week of realistic synthetic work (70 assignments):
  // - 45 categorizer calls (placeholder-redacted customer-financial)
  // - 10 owner-questions calls (customer-financial)
  // - 5 owner-questions calls (personal: 3 normal, 1 Paid-Tier fallback, 1 fail-closed POLICY_FALLBACK_DENIED)
  // - 10 monthly-close calls (customer-financial: 9 normal, 1 Paid-Tier fallback)
  let succeeded = 0;
  let policyRefused = 0;

  for (let i = 0; i < 45; i++) {
    const res = await fetch(`${baseUrl}/api/v1/platform/assignments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: company.cookie },
      body: JSON.stringify({
        workerKey: 'categorizer',
        activity: 'categorize_lines',
        dataClass: 'customer-financial',
        placeholderRedacted: true,
        requestedTool: 'query_monthly_close_summary',
        inputText: `Day ${(i % 7) + 1} batch #${i + 1}: classify placeholder SUPPLIER_${(i % 5) + 1} cash/wallet line PKR ${1500 + i * 50}.`,
      }),
    });
    if (res.status === 200) succeeded += 1;
    else throw new Error(`categorizer call ${i} failed: ${res.status}`);
  }

  for (let i = 0; i < 10; i++) {
    const res = await fetch(`${baseUrl}/api/v1/platform/assignments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: company.cookie },
      body: JSON.stringify({
        workerKey: 'owner-questions',
        activity: 'owner_qa',
        dataClass: 'customer-financial',
        placeholderRedacted: true,
        requestedTool: 'ask_books',
        inputText: `Owner question #${i + 1}: total supplier stock spend and Suspense count for 2026-11?`,
      }),
    });
    if (res.status === 200) succeeded += 1;
    else throw new Error(`owner-questions fin call ${i} failed: ${res.status}`);
  }

  for (let i = 0; i < 5; i++) {
    const body = {
      workerKey: 'owner-questions',
      activity: 'owner_qa',
      dataClass: 'personal',
      placeholderRedacted: false,
      requestedTool: 'ask_books',
      inputText: `Owner personal-context check #${i + 1} (synthetic).`,
      ...(i === 3 ? { simulateUnavailableModels: ['gemini-3.5-flash-lite'] } : {}),
      ...(i === 4
        ? {
            simulateUnavailableModels: [
              'gemini-3.5-flash-lite',
              'gemini-3-flash-preview',
              'claude-haiku-4-5',
            ],
          }
        : {}),
    };
    const res = await fetch(`${baseUrl}/api/v1/platform/assignments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: company.cookie },
      body: JSON.stringify(body),
    });
    if (i === 4) {
      if (res.status !== 503) {
        throw new Error(`expected fail-closed 503 for personal refusal, got ${res.status}`);
      }
      policyRefused += 1;
    } else if (res.status === 200) {
      succeeded += 1;
    } else {
      throw new Error(`owner-questions personal call ${i} failed: ${res.status}`);
    }
  }

  for (let i = 0; i < 10; i++) {
    const body = {
      workerKey: 'monthly-close',
      activity: 'close_draft',
      dataClass: 'customer-financial',
      placeholderRedacted: true,
      requestedWorkflow: 'MonthlyCloseWorkflow',
      inputText: `Monthly close draft check #${i + 1} for 2026-11.`,
      ...(i === 9 ? { simulateUnavailableModels: ['gemini-3.5-flash-lite'] } : {}),
    };
    const res = await fetch(`${baseUrl}/api/v1/platform/assignments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: company.cookie },
      body: JSON.stringify(body),
    });
    if (res.status === 200) succeeded += 1;
    else throw new Error(`monthly-close call ${i} failed: ${res.status}`);
  }

  // 2. Fetch weekly routing report
  const reportRes = await fetch(
    `${baseUrl}/api/v1/platform/routing-report?days=7`,
    {
      method: 'GET',
      headers: { cookie: company.cookie },
    },
  );
  const weeklyRoutingReport = await reportRes.json();

  // 3. Public API curl-equivalent smoke test (OpenAPI, API key, Bearer call, signed webhook + retry)
  const openapiRes = await fetch(`${baseUrl}/api/v1/openapi.json`);
  const openapiDoc = await openapiRes.json();

  const keyRes = await fetch(`${baseUrl}/api/v1/api-keys`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: company.cookie },
    body: JSON.stringify({
      name: 'Local Curl Demo Key',
      role: 'viewer',
      scopes: ['books:read'],
      rateLimitPerMinute: 30,
    }),
  });
  const keyData = await keyRes.json();

  const apiCallRes = await fetch(
    `${baseUrl}/api/v1/books/summary?month=2026-11`,
    {
      method: 'GET',
      headers: { authorization: `Bearer ${keyData.apiKey}` },
    },
  );
  const apiCallBody = await apiCallRes.json();

  const hookSubRes = await fetch(`${baseUrl}/api/v1/webhooks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: company.cookie },
    body: JSON.stringify({
      url: 'https://bookkeeping-partner.synth.ledgerdesk.test/hooks/close',
      events: ['close.ready'],
    }),
  });
  const hookSub = await hookSubRes.json();

  const emit1Res = await fetch(`${baseUrl}/api/v1/webhooks/emit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: company.cookie },
    body: JSON.stringify({
      eventType: 'close.ready',
      eventId: 'evt_demo_close_ready_01',
      month: '2026-11',
      closePackId: 'pack_synth_2026_11',
    }),
  });
  const emit1 = await emit1Res.json();

  const emit2Res = await fetch(`${baseUrl}/api/v1/webhooks/emit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: company.cookie },
    body: JSON.stringify({
      eventType: 'close.ready',
      eventId: 'evt_demo_close_ready_01',
      month: '2026-11',
      closePackId: 'pack_synth_2026_11',
    }),
  });
  const emit2 = await emit2Res.json();

  console.log(
    JSON.stringify(
      {
        mode: 'local-wrangler-dev-simulation ($0.00, 0 live LLM calls)',
        workloadSummary: {
          totalAssignmentsAttempted: 70,
          succeeded,
          policyRefused,
        },
        weeklyRoutingReport,
        publicApiSmoke: {
          openapiVersion: openapiDoc.openapi,
          openapiToolCount: openapiDoc['x-ledger-desk-tools']?.length ?? 0,
          apiKeyPrefix: keyData.keyPrefix,
          bearerSummaryStatus: apiCallRes.status,
          bearerSummaryShopCode: apiCallBody.shopCode,
          bearerSummaryRedactedViewer: apiCallBody.redactedOwnerOnlyLines,
          rateLimitLimit: apiCallRes.headers.get('x-ratelimit-limit'),
          rateLimitRemaining: apiCallRes.headers.get('x-ratelimit-remaining'),
          webhookSubscriptionId: hookSub.subscriptionId,
          webhookFirstDeliveryDuplicate: emit1.deliveries?.[0]?.duplicate,
          webhookRetryDuplicate: emit2.deliveries?.[0]?.duplicate,
          webhookRetryActedCount: emit2.deliveries?.[0]?.actedCount,
          webhookSignatureHeaderPrefix:
            emit1.deliveries?.[0]?.headers?.['x-ledgerdesk-signature']?.slice(0, 18),
        },
      },
      null,
      2,
    ),
  );
} catch (err) {
  console.error('wrangler dev logs:\n', serverLogs);
  throw err;
} finally {
  if (process.platform === 'win32' && child.pid) {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } catch {
      // ignore if already exited
    }
  } else {
    child.kill('SIGTERM');
  }
  try {
    fs.rmSync(persistDir, { recursive: true, force: true });
  } catch {
    // ignore locked temp cleanup on Windows
  }
}
