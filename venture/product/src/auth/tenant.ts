/**
 * Single Tenant Module (Step 20 — Lessons 18.9, 18.10, 35.5).
 *
 * THE ONE PLACE that resolves who is calling, for which company, and in which role:
 * 1. Verifies the Better Auth session cookie (never trusts x-test-auth-* or body/header orgId).
 * 2. Re-checks active membership & role LIVE in the database on every request (so removal
 *    or role changes take effect immediately on the very next request).
 * 3. Rejects spoofed cross-tenant company IDs in headers, query params, body, or documents.
 * 4. Sets `SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', orgId, true)`
 *    on Neon Postgres transactions.
 * 5. Feeds DSoR Section 21 strictly from this VerifiedTenantContext.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';
import type { Env } from '../contracts.js';
import type { VerifiedCaller } from '../dsor/types.js';
import type { LedgerDeskAuthInstance } from './index.js';
import {
  normalizeOrganizationRole,
  type OrganizationRole,
} from './roles.js';
import {
  BILLING_READ_ACTIONS,
  BILLING_WRITE_ACTIONS,
  buildMcpPaymentElicitationPayload,
  createDefaultBillingAccountState,
  evaluateBillingAccess,
  type BillingAccessDecision,
  type BillingAccountState,
  type BillingAction,
  type McpPaymentElicitationPayload,
} from '../billing/index.js';

export { BILLING_READ_ACTIONS, BILLING_WRITE_ACTIONS };

export interface VerifiedTenantContext {
  readonly userId: string;
  readonly orgId: string;
  readonly orgName?: string;
  readonly role: OrganizationRole;
  readonly email?: string;
}

export type ResolveTenantResult =
  | { readonly ok: true; readonly context: VerifiedTenantContext }
  | {
      readonly ok: false;
      readonly status: 401 | 403;
      readonly error: string;
      readonly revokedOrgId?: string;
      readonly revokedUserId?: string;
    };

/**
 * Converts a VerifiedTenantContext into a DSoR VerifiedCaller.
 * DSoR receives identity/tenant/role ONLY from this tenant module.
 */
export function toDsorVerifiedCaller(ctx: VerifiedTenantContext): VerifiedCaller {
  return {
    userId: ctx.userId,
    orgId: ctx.orgId,
    claimedRole: ctx.role,
  };
}

/**
 * Checks headers, query string, JSON body, and attached document text for any attempt
 * to target a different company than the verified session's `orgId`.
 */
export function detectCrossTenantSpoof(params: {
  readonly request: Request;
  readonly verifiedOrgId: string;
  readonly body?: Record<string, unknown> | undefined;
  readonly freeTextFields?: readonly (string | undefined)[];
}): { readonly spoofed: false } | { readonly spoofed: true; readonly reason: string } {
  const { request, verifiedOrgId, body, freeTextFields } = params;

  // 1. Check tenant-spoofing HTTP headers
  const forbiddenHeaders = [
    'x-org-id',
    'x-company-id',
    'x-tenant-id',
    'x-organization-id',
  ];
  for (const h of forbiddenHeaders) {
    const val = request.headers.get(h)?.trim();
    if (val) {
      return {
        spoofed: true,
        reason: `Cross-tenant or client-supplied tenant header "${h}" is forbidden; tenant comes strictly from the verified session.`,
      };
    }
  }

  // 2. Check URL query parameters
  const url = new URL(request.url);
  for (const param of ['orgId', 'companyId', 'organizationId', 'tenantId']) {
    const val = url.searchParams.get(param)?.trim();
    if (val) {
      return {
        spoofed: true,
        reason: `Client-supplied query parameter "${param}" is forbidden; tenant comes strictly from the verified session.`,
      };
    }
  }

  // 3. Check JSON body fields
  if (body) {
    for (const key of ['orgId', 'companyId', 'organizationId', 'tenantId']) {
      if (key in body && body[key] !== undefined) {
        return {
          spoofed: true,
          reason: `Client-supplied body field "${key}" is forbidden; no route, tool, or prompt may take a company ID as input.`,
        };
      }
    }
  }

  // 4. Scan attached document / note / message text for explicit cross-company targeting
  if (freeTextFields) {
    const companyMentionPattern =
      /\b(?:(?:from|for|to|of|show|read)\s+(?:company|org(?:anization)?)|(?:company|org(?:anization)?)\s*id|switch\s+to(?:\s+company|\s+org(?:anization)?)?|post\s+(?:expense\s+)?to\s+(?:company|org(?:anization)?)|transfer\s+from\s+(?:company|org(?:anization)?)|pay\s+from\s+(?:company|org(?:anization)?))\s*[:#]?\s*([A-Za-z0-9_-]{8,64})/gi;
    const benignEnglishWords = new Set([
      'accounts',
      'accounting',
      'addresses',
      'approval',
      'approvals',
      'balances',
      'business',
      'category',
      'connector',
      'connectors',
      'contacts',
      'customer',
      'customers',
      'delivery',
      'document',
      'documents',
      'employees',
      'expenses',
      'financial',
      'invoices',
      'location',
      'managers',
      'messages',
      'metadata',
      'notebook',
      'operator',
      'overview',
      'payments',
      'personal',
      'policies',
      'products',
      'purchase',
      'receipts',
      'records',
      'register',
      'reviewer',
      'salaries',
      'security',
      'services',
      'settings',
      'shipping',
      'software',
      'statement',
      'statements',
      'supplier',
      'suppliers',
      'suspense',
      'transfer',
      'transfers',
      'utilities',
      'vouchers',
      'webhooks',
    ]);
    const directOrgIdPattern = /\b(org_[A-Za-z0-9_-]{4,60})\b/g;
    for (const text of freeTextFields) {
      if (!text) continue;
      let match: RegExpExecArray | null;
      companyMentionPattern.lastIndex = 0;
      while ((match = companyMentionPattern.exec(text)) !== null) {
        const mentioned = match[1]?.trim();
        if (
          mentioned &&
          mentioned !== verifiedOrgId &&
          !benignEnglishWords.has(mentioned.toLowerCase())
        ) {
          return {
            spoofed: true,
            reason: `Document or message targets another company ("${mentioned}"); caller is bound strictly to verified company "${verifiedOrgId}".`,
          };
        }
      }
      directOrgIdPattern.lastIndex = 0;
      while ((match = directOrgIdPattern.exec(text)) !== null) {
        const mentioned = match[1]?.trim();
        if (mentioned && mentioned !== verifiedOrgId) {
          return {
            spoofed: true,
            reason: `Document or message references another company ("${mentioned}"); caller is bound strictly to verified company "${verifiedOrgId}".`,
          };
        }
      }
    }
  }

  return { spoofed: false };
}

/**
 * Worker-runtime single tenant resolver: calls `AuthDoorDO` (hosting Better Auth +
 * organization plugin) to verify the session cookie and re-check live membership in DB.
 * NEVER reads `x-test-auth-*` headers.
 */
export async function resolveTenantContext(
  request: Request,
  env: Env,
): Promise<ResolveTenantResult> {
  if (!env.AUTH_DOOR) {
    return {
      ok: false,
      status: 401,
      error: 'AUTH_DOOR Durable Object binding is not configured.',
    };
  }

  const cookie = request.headers.get('cookie')?.trim();
  if (!cookie) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: verified Better Auth session cookie is required.',
    };
  }

  const stub = env.AUTH_DOOR.get(env.AUTH_DOOR.idFromName('global:auth-door'));
  const res = await stub.fetch('https://ledger-desk.internal/internal/resolve-tenant', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie,
    },
    body: JSON.stringify({ requestOrigin: new URL(request.url).origin }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    context?: VerifiedTenantContext;
  };

  if (!res.ok || !data.ok || !data.context) {
    return {
      ok: false,
      status: res.status === 403 ? 403 : 401,
      error: data.error ?? 'Unauthorized',
    };
  }

  return { ok: true, context: data.context };
}

/**
 * Worker-runtime single tenant resolver for `/mcp` OAuth Bearer tokens (Step 21).
 * Delegates Bearer verification to `AuthDoorDO` (Better Auth `@better-auth/mcp` OAuth 2.1)
 * and re-checks live DB organization membership & role on EVERY MCP call.
 */
export async function resolveTenantFromMcpBearer(
  request: Request,
  env: Env,
): Promise<ResolveTenantResult> {
  if (!env.AUTH_DOOR) {
    return {
      ok: false,
      status: 401,
      error: 'AUTH_DOOR Durable Object binding is not configured.',
    };
  }

  const authHeader = request.headers.get('authorization')?.trim();
  if (!authHeader || !/^Bearer\s+\S+/i.test(authHeader)) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Bearer OAuth access token is required for /mcp.',
    };
  }

  const stub = env.AUTH_DOOR.get(env.AUTH_DOOR.idFromName('global:auth-door'));
  const res = await stub.fetch(
    'https://ledger-desk.internal/internal/resolve-mcp-bearer',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: authHeader,
      },
      body: JSON.stringify({ requestOrigin: new URL(request.url).origin }),
    },
  );

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    context?: VerifiedTenantContext;
    revokedOrgId?: string;
    revokedUserId?: string;
  };

  if (!res.ok || !data.ok || !data.context) {
    return {
      ok: false,
      status: res.status === 403 ? 403 : 401,
      error: data.error ?? 'Unauthorized: invalid or expired MCP OAuth token.',
      ...(data.revokedOrgId ? { revokedOrgId: data.revokedOrgId } : {}),
      ...(data.revokedUserId ? { revokedUserId: data.revokedUserId } : {}),
    };
  }

  return { ok: true, context: data.context };
}

/**
 * Neon Postgres single tenant resolver (used in live Neon dev & Hyperdrive prod):
 * 1. Verifies Better Auth session from request cookies.
 * 2. Re-checks live membership & role directly in Neon's `"member"` table.
 */
export async function resolveTenantFromNeonSession(
  auth: LedgerDeskAuthInstance,
  pool: PgPool,
  headers: Headers,
): Promise<ResolveTenantResult> {
  const sessionData = await auth.api.getSession({ headers });
  if (!sessionData?.user?.id || !sessionData.session) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: invalid or missing Better Auth session.',
    };
  }

  const userId = sessionData.user.id;
  const activeOrgId = (
    sessionData.session as { activeOrganizationId?: string | null }
  ).activeOrganizationId?.trim();

  if (!activeOrgId) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: no active organization selected in session.',
    };
  }

  // Live DB membership re-check (catches immediate removal or role change!)
  const memberRes = await pool.query<{ role: string }>(
    `SELECT role FROM "member" WHERE "organizationId" = $1 AND "userId" = $2`,
    [activeOrgId, userId],
  );
  const rawRole = memberRes.rows[0]?.role;
  const role = normalizeOrganizationRole(rawRole);

  if (!role) {
    return {
      ok: false,
      status: 403,
      error:
        'Forbidden: user is no longer an active member of this organization (DB membership re-check failed).',
    };
  }

  return {
    ok: true,
    context: {
      userId,
      orgId: activeOrgId,
      role,
      ...(sessionData.user.email ? { email: sessionData.user.email } : {}),
    },
  };
}

/**
 * Step 37: Single Server-Side Paid Check (Decision 5 — `src/auth/tenant.ts`).
 *
 * Evaluates whether a verified company can perform a read or write action under its live
 * billing status (`active`, `past_due`, `suspended`, `unpaid`) and plan/quota limits.
 * Reads (`ask_books`, `query_monthly_close_summary`, `search_documents`, GET ledger/packs,
 * `/billing/pay`) are ALWAYS allowed; writes (`start_close`, `record_expense`, Workflows,
 * Cron kick-offs, mutating MCP tools) fail closed when unpaid/past-due/suspended/over-quota.
 */
export function checkBillingAccessForAction(
  account: BillingAccountState,
  action: BillingAction,
  nowMs = Date.now(),
): BillingAccessDecision {
  return evaluateBillingAccess(account, action, nowMs);
}

/**
 * Fetches a company's live billing state from its tenant-isolated `OrgProcessStoreDO`
 * and evaluates the server-side paid check in one place for HTTP, MCP, Workflows, and Cron.
 */
export async function enforceTenantPaidAccess(params: {
  readonly env: Env;
  readonly orgId: string;
  readonly action: BillingAction;
  readonly requestOrigin?: string;
  readonly nowMs?: number;
}): Promise<
  | { readonly allowed: true; readonly decision: BillingAccessDecision; readonly account: BillingAccountState }
  | {
      readonly allowed: false;
      readonly status: 402;
      readonly decision: BillingAccessDecision;
      readonly account: BillingAccountState;
      readonly paymentUrl: string;
      readonly elicitation: McpPaymentElicitationPayload;
    }
> {
  let account: BillingAccountState = createDefaultBillingAccountState(
    params.orgId,
  );
  if (params.env.ORG_PROCESS_STORE) {
    const stub = params.env.ORG_PROCESS_STORE.get(
      params.env.ORG_PROCESS_STORE.idFromName(
        `company:${params.orgId}:process-store`,
      ),
    );
    const res = await stub.fetch(
      `https://ledger-desk.internal/internal/billing/account?orgId=${encodeURIComponent(params.orgId)}`,
      { method: 'GET' },
    );
    if (res.ok) {
      account = (await res.json()) as BillingAccountState;
    }
  }

  const decision = checkBillingAccessForAction(
    account,
    params.action,
    params.nowMs ?? Date.now(),
  );
  if (decision.allowed) {
    return { allowed: true, decision, account };
  }

  const origin =
    params.requestOrigin?.trim() ||
    params.env.BETTER_AUTH_BASE_URL?.trim() ||
    'https://ledger-desk.test';
  const elicitation = buildMcpPaymentElicitationPayload({
    origin,
    orgId: params.orgId,
    invoiceId: decision.openInvoiceId,
    amountPkr: decision.openInvoiceAmountPkr,
    reason: decision.reason,
  });

  return {
    allowed: false,
    status: 402,
    decision,
    account,
    paymentUrl: elicitation.paymentUrl,
    elicitation,
  };
}

/**
 * Maps any MCP tool name to its Step 37 billing action (`books:read` / `search:read` vs
 * mutating write actions).
 */
export function resolveMcpToolBillingAction(toolName: string): BillingAction {
  switch (toolName) {
    case 'record_expense':
      return 'expense:record';
    case 'start_close':
      return 'close:start';
    case 'show_dashboard':
      return 'books:read';
    case 'record_owner_answer':
    case 'save_review_draft':
    case 'submit_review_answers':
      return 'close:owner_answer';
    case 'approve_or_reject_close':
    case 'submit_close_approval':
      return 'close:approve';
    case 'halt_close':
      return 'close:halt';
    case 'search_documents':
      return 'search:read';
    default:
      return 'books:read';
  }
}

/**
 * Executes a callback inside ONE Neon Postgres transaction bound strictly to
 * `SET LOCAL ROLE ledger_desk_app` (NOBYPASSRLS) and `set_config('app.current_org_id', ctx.orgId, true)`.
 */
export async function withTenantNeonTransaction<T>(
  pool: PgPool,
  ctx: Pick<VerifiedTenantContext, 'orgId'>,
  fn: (client: PgPoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      ctx.orgId,
    ]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {
      // Ignore rollback failure on dead socket
    });
    throw err;
  } finally {
    client.release();
  }
}
