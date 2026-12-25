/**
 * Step 29: Public API & Worker Platform Route Dispatcher (`src/api/public-api.ts`).
 *
 * Keeps `src/index.ts` thin by handling:
 * - Bearer company API key resolution (`Authorization: Bearer ld_live_...`),
 *   per-key rate limiting (`429` + `Retry-After`), and scope checking across `/api/v1/*`.
 * - `/api/v1/platform/*` (versioned workers, lifecycle, governed assignments, weekly routing report).
 * - `/api/v1/api-keys*` (owner-only create/list/revoke; `close:approve` forbidden).
 * - `/api/v1/webhooks*` (owner-only create/list/emit signed idempotent outbound webhooks).
 */

import { assertRoleCanPerform } from '../auth/roles.js';
import {
  detectCrossTenantSpoof,
  type VerifiedTenantContext,
} from '../auth/tenant.js';
import type { Env } from '../contracts.js';
import { isTestFlagEnabled } from '../security/secrets.js';
import {
  CreateWorkerDefinitionInputSchema,
  PlatformAssignmentRequestSchema,
  WorkerLifecycleRequestSchema,
} from '../platform/types.js';
import {
  CreateWebhookSubscriptionSchema,
  EmitOutboundWebhookSchema,
} from '../webhooks/outbound.js';
import { CreateConnectorRequestSchema } from '../connectors/index.js';
import {
  assertApiKeyScope,
  CreateApiKeyRequestSchema,
  validateApiKeyScopesForRole,
  type ApiKeyScope,
  type VerifiedApiKeyContext,
} from './api-keys.js';
import {
  attachRateLimitHeaders,
  type RateLimitCheckResult,
} from './rate-limiter.js';

export function getPlatformControl(
  env: Env,
  orgId: string,
): DurableObjectStub {
  if (!env.PLATFORM_CONTROL) {
    throw new Error('PLATFORM_CONTROL Durable Object binding is missing.');
  }
  return env.PLATFORM_CONTROL.get(
    env.PLATFORM_CONTROL.idFromName(`company:${orgId}:platform`),
  );
}

export function getApiKeyDirectory(env: Env): DurableObjectStub {
  if (!env.API_KEY_DIRECTORY) {
    throw new Error('API_KEY_DIRECTORY Durable Object binding is missing.');
  }
  return env.API_KEY_DIRECTORY.get(
    env.API_KEY_DIRECTORY.idFromName('global:api-key-directory'),
  );
}

export function extractBearerApiKey(request: Request): string | null {
  const auth = request.headers.get('authorization')?.trim();
  if (!auth) return null;
  const match = /^Bearer\s+(ld_live_[A-Za-z0-9_-]+)$/i.exec(auth);
  return match?.[1] ?? null;
}

export type ResolveApiKeyResult =
  | {
      readonly ok: true;
      readonly tenant: VerifiedTenantContext;
      readonly apiKey: VerifiedApiKeyContext;
    }
  | {
      readonly ok: false;
      readonly response: Response;
    };

export async function resolveBearerApiKeyTenant(
  rawKey: string,
  env: Env,
): Promise<ResolveApiKeyResult> {
  const res = await getApiKeyDirectory(env).fetch(
    'https://ledger-desk.internal/keys/verify',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rawKey }),
    },
  );
  const body = (await res.json()) as {
    ok?: boolean;
    status?: number;
    error?: string;
    context?: VerifiedApiKeyContext;
    rateLimit?: RateLimitCheckResult;
  };
  if (!res.ok || !body.ok || !body.context) {
    let resp = Response.json(
      { error: body.error ?? 'Unauthorized API key.' },
      { status: body.status ?? res.status },
    );
    if (body.rateLimit) {
      resp = attachRateLimitHeaders(resp, body.rateLimit);
    }
    return { ok: false, response: resp };
  }

  return {
    ok: true,
    apiKey: body.context,
    tenant: {
      userId: `apikey:${body.context.keyId}`,
      orgId: body.context.orgId,
      role: body.context.role,
    },
  };
}

export function checkApiKeyScopeForV1Path(
  scopes: readonly ApiKeyScope[] | undefined,
  method: string,
  pathname: string,
): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
  if (!scopes) return { allowed: true };

  // Approvals ALWAYS require an interactive verified human reviewer session (never an API key)
  if (/^\/api\/v1\/approvals\/[^/]+\/respond$/.test(pathname)) {
    return {
      allowed: false,
      reason:
        'Forbidden: close approvals require interactive signed-in human:expert verification, never an API key.',
    };
  }

  if (pathname === '/api/v1/books/summary' && method === 'GET') {
    return assertApiKeyScope(scopes, 'books:read');
  }
  if (pathname === '/api/v1/books/ask' && method === 'POST') {
    return assertApiKeyScope(scopes, 'books:read');
  }
  if (pathname === '/api/v1/expenses' && method === 'GET') {
    return assertApiKeyScope(scopes, 'books:read');
  }
  if (pathname === '/api/v1/expenses' && method === 'POST') {
    return assertApiKeyScope(scopes, 'expenses:write');
  }
  if (pathname === '/api/v1/imports/records' && method === 'POST') {
    return assertApiKeyScope(scopes, 'imports:write');
  }
  if (pathname === '/api/v1/closes/start' && method === 'POST') {
    return assertApiKeyScope(scopes, 'closes:manage');
  }
  if (/^\/api\/v1\/closes\/[^/]+$/.test(pathname) && method === 'GET') {
    return assertApiKeyScope(scopes, 'books:read');
  }
  if (pathname === '/api/v1/coordinator/stop' && method === 'POST') {
    const canHalt =
      scopes.includes('closes:halt') || scopes.includes('closes:manage');
    return canHalt
      ? { allowed: true }
      : {
          allowed: false,
          reason:
            'Forbidden: API key lacks required scope "closes:halt" or "closes:manage".',
        };
  }
  if (pathname.startsWith('/api/v1/api-keys')) {
    return assertApiKeyScope(scopes, 'keys:manage');
  }
  if (pathname.startsWith('/api/v1/webhooks')) {
    return assertApiKeyScope(scopes, 'webhooks:manage');
  }
  if (pathname.startsWith('/api/v1/connectors')) {
    return assertApiKeyScope(scopes, 'keys:manage');
  }
  if (pathname === '/api/v1/receipts' && method === 'GET') {
    return assertApiKeyScope(scopes, 'books:read');
  }
  if (pathname === '/api/v1/platform/workers' && method === 'POST') {
    return assertApiKeyScope(scopes, 'keys:manage');
  }
  if (
    /^\/api\/v1\/platform\/workers\/[^/]+\/lifecycle$/.test(pathname) &&
    method === 'POST'
  ) {
    return assertApiKeyScope(scopes, 'keys:manage');
  }
  if (pathname.startsWith('/api/v1/platform/')) {
    return assertApiKeyScope(scopes, 'books:read');
  }
  if (pathname === '/api/v1/me' && method === 'GET') {
    return assertApiKeyScope(scopes, 'books:read');
  }

  return {
    allowed: false,
    reason: `Forbidden: API keys are not permitted on route "${method} ${pathname}".`,
  };
}

/**
 * Handles Step 29 routes under `/api/v1/platform/*`, `/api/v1/api-keys*`, and `/api/v1/webhooks*`.
 * Returns `null` if the path does not match Step 29 routes.
 */
export async function handleStep29V1Routes(params: {
  readonly request: Request;
  readonly url: URL;
  readonly env: Env;
  readonly tenant: VerifiedTenantContext;
  readonly correlationId: string;
}): Promise<Response | null> {
  const { request, url, env, tenant, correlationId } = params;

  // ---------------------------------------------------------------------------
  // Control Plane: Versioned Workers & Lifecycle
  // ---------------------------------------------------------------------------
  if (url.pathname === '/api/v1/platform/workers' && request.method === 'GET') {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'books:read');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/workers',
      { method: 'GET' },
    );
  }

  if (
    url.pathname === '/api/v1/platform/workers' &&
    request.method === 'POST'
  ) {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = CreateWorkerDefinitionInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid worker definition', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/workers',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      },
    );
  }

  const lifecycleMatch =
    /^\/api\/v1\/platform\/workers\/([^/]+)\/lifecycle$/.exec(url.pathname);
  if (lifecycleMatch?.[1] && request.method === 'POST') {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = WorkerLifecycleRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid lifecycle action', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/workers/lifecycle',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          workerKey: decodeURIComponent(lifecycleMatch[1]),
          action: parsed.data.action,
        }),
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Assignment Router, Governance, Context Planner & Model Router
  // ---------------------------------------------------------------------------
  if (
    url.pathname === '/api/v1/platform/assignments' &&
    request.method === 'POST'
  ) {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
      freeTextFields: [
        typeof rawBody.inputText === 'string' ? rawBody.inputText : undefined,
      ],
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'books:read');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = PlatformAssignmentRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid assignment body', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const allowTestSimulation = isTestFlagEnabled(
      env,
      'ENABLE_LEGACY_TEST_ROUTES',
    );
    if (
      !allowTestSimulation &&
      parsed.data.simulateUnavailableModels &&
      parsed.data.simulateUnavailableModels.length > 0
    ) {
      return Response.json(
        {
          error:
            'Forbidden: test-only model fault simulation is disabled in this environment.',
        },
        { status: 403 },
      );
    }

    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/assignments',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-correlation-id': correlationId,
        },
        body: JSON.stringify({
          orgId: tenant.orgId,
          correlationId,
          allowTestSimulation,
          payload: parsed.data,
        }),
      },
    );
  }

  const assignmentGetMatch = /^\/api\/v1\/platform\/assignments\/([^/]+)$/.exec(
    url.pathname,
  );
  if (assignmentGetMatch?.[1] && request.method === 'GET') {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const assignmentId = decodeURIComponent(assignmentGetMatch[1]);
    return getPlatformControl(env, tenant.orgId).fetch(
      `https://ledger-desk.internal/assignments/get?orgId=${encodeURIComponent(tenant.orgId)}&assignmentId=${encodeURIComponent(assignmentId)}`,
      { method: 'GET' },
    );
  }

  if (
    url.pathname === '/api/v1/platform/routing-report' &&
    request.method === 'GET'
  ) {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
      return Response.json(
        { error: 'Forbidden: routing report is restricted to owner and reviewer.' },
        { status: 403 },
      );
    }
    const days = url.searchParams.get('days') ?? '7';
    return getPlatformControl(env, tenant.orgId).fetch(
      `https://ledger-desk.internal/routing-report?orgId=${encodeURIComponent(tenant.orgId)}&days=${encodeURIComponent(days)}`,
      { method: 'GET' },
    );
  }

  // ---------------------------------------------------------------------------
  // Public API Keys (Owner-Only Management, Dedicated ApiKeyDirectoryDO)
  // ---------------------------------------------------------------------------
  if (url.pathname === '/api/v1/api-keys' && request.method === 'POST') {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = CreateApiKeyRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid API key body', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const scopeCheck = validateApiKeyScopesForRole(
      parsed.data.role,
      parsed.data.scopes,
    );
    if (!scopeCheck.ok) {
      return Response.json(
        { code: scopeCheck.code, error: scopeCheck.error },
        { status: 403 },
      );
    }

    return getApiKeyDirectory(env).fetch(
      'https://ledger-desk.internal/keys/create',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: tenant.orgId,
          name: parsed.data.name,
          role: parsed.data.role,
          scopes: scopeCheck.scopes,
          rateLimitPerMinute: parsed.data.rateLimitPerMinute,
        }),
      },
    );
  }

  if (url.pathname === '/api/v1/api-keys' && request.method === 'GET') {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    return getApiKeyDirectory(env).fetch(
      `https://ledger-desk.internal/keys/list?orgId=${encodeURIComponent(tenant.orgId)}`,
      { method: 'GET' },
    );
  }

  const revokeKeyMatch = /^\/api\/v1\/api-keys\/([^/]+)$/.exec(url.pathname);
  if (revokeKeyMatch?.[1] && request.method === 'DELETE') {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    return getApiKeyDirectory(env).fetch(
      'https://ledger-desk.internal/keys/revoke',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: tenant.orgId,
          keyId: decodeURIComponent(revokeKeyMatch[1]),
        }),
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Outbound Webhooks (Owner-Only Management, Signed & Idempotent)
  // ---------------------------------------------------------------------------
  if (url.pathname === '/api/v1/webhooks' && request.method === 'POST') {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = CreateWebhookSubscriptionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid webhook subscription', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/webhooks/create',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: tenant.orgId,
          payload: parsed.data,
        }),
      },
    );
  }

  if (url.pathname === '/api/v1/webhooks' && request.method === 'GET') {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      `https://ledger-desk.internal/webhooks/list?orgId=${encodeURIComponent(tenant.orgId)}`,
      { method: 'GET' },
    );
  }

  if (url.pathname === '/api/v1/webhooks/emit' && request.method === 'POST') {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = EmitOutboundWebhookSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid webhook emit body', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/webhooks/emit',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: tenant.orgId,
          payload: parsed.data,
        }),
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Step 30: Per-Company Connector Credentials (Owner-Only Management)
  // ---------------------------------------------------------------------------
  if (url.pathname === '/api/v1/connectors' && request.method === 'POST') {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
      body: rawBody,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    const parsed = CreateConnectorRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid connector body', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      'https://ledger-desk.internal/connectors/create',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: tenant.orgId,
          payload: parsed.data,
        }),
      },
    );
  }

  if (url.pathname === '/api/v1/connectors' && request.method === 'GET') {
    const spoof = detectCrossTenantSpoof({
      request,
      verifiedOrgId: tenant.orgId,
    });
    if (spoof.spoofed) {
      return Response.json({ error: spoof.reason }, { status: 403 });
    }
    const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
    if (!perm.allowed) {
      return Response.json({ error: perm.reason }, { status: 403 });
    }
    return getPlatformControl(env, tenant.orgId).fetch(
      `https://ledger-desk.internal/connectors/list?orgId=${encodeURIComponent(tenant.orgId)}`,
      { method: 'GET' },
    );
  }

  return null;
}
