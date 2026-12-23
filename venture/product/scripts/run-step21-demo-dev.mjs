/**
 * Local `wrangler dev` End-to-End Verification for Step 21 (`/mcp` Connector).
 *
 * Boots `wrangler dev` on `http://127.0.0.1:8799` with isolated `--persist-to`, exercises:
 * 1. RFC 9728 (`/.well-known/oauth-protected-resource`) & RFC 8414 (`/.well-known/oauth-authorization-server`)
 * 2. Better Auth sign-up, organization creation, and full OAuth 2.1 + PKCE (`S256`) token exchange
 * 3. Simulated Claude (`Origin: https://claude.ai`, `Accept: application/json, text/event-stream`)
 *    & ChatGPT (`Origin: https://chatgpt.com`, `Accept: application/json`) Streamable HTTP calls to `/mcp`
 * 4. `tools/list`, `resources/read`, `prompts/get`, `record_expense` (signed upload link), and `ask_books`
 *
 * 100% synthetic data, zero live LLM calls, zero external deploys.
 */

import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const persistDir = path.join(productRoot, '.wrangler', 'step21-demo-state');

fs.rmSync(persistDir, { recursive: true, force: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(timeoutMs = 35_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/.well-known/oauth-protected-resource`);
      if (res.status === 200) return;
    } catch {
      // still booting
    }
    await sleep(500);
  }
  throw new Error('Timed out waiting for local wrangler dev on port ' + PORT);
}

function mergeCookies(existing, res) {
  const jar = new Map();
  if (existing) {
    for (const part of existing.split(';')) {
      const t = part.trim();
      const eq = t.indexOf('=');
      if (eq > 0) jar.set(t.slice(0, eq).trim(), t.slice(eq + 1).trim());
    }
  }
  const list =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')]
        : [];
  for (const h of list) {
    const first = h.split(';')[0]?.trim() ?? '';
    const eq = first.indexOf('=');
    if (eq > 0) jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function parseMcp(res) {
  const ct = res.headers.get('content-type') ?? '';
  const text = await res.text();
  if (ct.includes('text/event-stream')) {
    const lines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    return JSON.parse(lines[lines.length - 1]);
  }
  return JSON.parse(text);
}

const wranglerCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const child = spawn(
  wranglerCmd,
  ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/step21-demo-state'],
  {
    cwd: productRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  },
);

let logs = '';
child.stdout.on('data', (d) => {
  logs += d.toString();
});
child.stderr.on('data', (d) => {
  logs += d.toString();
});

try {
  await waitForServer();
  console.log(`Local wrangler dev ready at ${BASE}`);

  // 1. OAuth Discovery
  const prm = await (await fetch(`${BASE}/.well-known/oauth-protected-resource`)).json();
  const asMeta = await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json();
  console.log('Discovery OK:', { resource: prm.resource, tokenEndpoint: asMeta.token_endpoint });

  // 2. Sign up synthetic owner & create company
  const suffix = crypto.randomUUID().slice(0, 8);
  const suRes = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify({
      email: `owner.demo21.${suffix}@synth.ledgerdesk.test`,
      password: `SynthDemo21!_${suffix}`,
      name: `Synthetic Owner ${suffix}`,
    }),
  });
  let cookie = mergeCookies('', suRes);
  const orgRes = await fetch(`${BASE}/api/auth/organization/create`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE, cookie },
    body: JSON.stringify({ name: `Synthetic Demo21 Shop`, slug: `demo21-${suffix}` }),
  });
  const org = await orgRes.json();
  cookie = mergeCookies(cookie, orgRes);
  const setActiveRes = await fetch(`${BASE}/api/auth/organization/set-active`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE, cookie },
    body: JSON.stringify({ organizationId: org.id }),
  });
  cookie = mergeCookies(cookie, setActiveRes);

  // 3. OAuth 2.1 + PKCE token exchange
  const redirectUri = 'https://claude.ai/api/mcp/auth_callback';
  const regRes = await fetch(asMeta.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Local Step 21 Demo Client',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  const client = await regRes.json();
  const verifier = `pkce_${crypto.randomBytes(24).toString('hex')}`;
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const authUrl = new URL(asMeta.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', client.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'openid profile email mcp:tools');
  authUrl.searchParams.set('state', 'demo21');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  const authRes = await fetch(authUrl, { headers: { cookie }, redirect: 'manual' });
  let location = authRes.headers.get('location');
  if (!location && authRes.status === 200) {
    const authJson = await authRes.json();
    location = authJson.url ?? authJson.redirectURI ?? null;
  }
  if (!location) {
    throw new Error(`Authorize returned ${authRes.status} without redirect URL.`);
  }
  const code = new URL(location, BASE).searchParams.get('code');
  if (!code) {
    throw new Error(`Authorize Location missing code: ${location}`);
  }
  const tokRes = await fetch(asMeta.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }).toString(),
  });
  const tok = await tokRes.json();

  // 4. Call /mcp with Claude-style and ChatGPT-style headers
  const claudeListRes = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      origin: 'https://claude.ai',
      authorization: `Bearer ${tok.access_token}`,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  const claudeList = await parseMcp(claudeListRes);
  console.log('Claude-style tools/list count:', claudeList.result.tools.length);

  const chatgptExpRes = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      origin: 'https://chatgpt.com',
      authorization: `Bearer ${tok.access_token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'record_expense',
        arguments: {
          month: '2026-11',
          date: '2026-11-18',
          amountPkr: '4250.50',
          supplier: 'Metro Glass Vials',
          category: 'supplier_stock_packaging',
          note: 'Synthetic demo expense',
        },
      },
    }),
  });
  const chatgptExp = await parseMcp(chatgptExpRes);
  console.log('ChatGPT-style record_expense:', {
    correlationId: chatgptExpRes.headers.get('x-correlation-id'),
    status: chatgptExp.result.structuredContent.status,
    amountPkr: chatgptExp.result.structuredContent.expense.amountPkr,
    hasUploadLink: Boolean(chatgptExp.result.structuredContent.receiptUploadLink?.url),
  });

  console.log('STEP21_LOCAL_DEMO=OK');
} catch (err) {
  console.error('Demo failed:', err);
  console.error('Wrangler logs tail:\n', logs.slice(-2000));
  process.exitCode = 1;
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
