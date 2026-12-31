/**
 * Durable Object hosting Better Auth + Organization Plugin + WhatsApp Number Links (`AuthDoorDO`).
 *
 * Persists all 7 Better Auth tables (`user`, `session`, `account`, `verification`,
 * `organization`, `member`, `invitation`) plus `whatsapp_link_codes`, `whatsapp_links`,
 * and `whatsapp_processed_messages` in Durable Object SQLite so local `wrangler dev` and
 * Vitest Cloudflare Workers tests execute the REAL `better-auth` engine + live DB membership
 * re-checks with zero external network flakiness.
 *
 * Production / Neon dev Postgres runs the exact same Better Auth config via `createLedgerDeskAuth`
 * against Neon Postgres (`003_step20_auth_and_whatsapp.sql`).
 */

import { DurableObject } from 'cloudflare:workers';
import { requireMcpAuth } from '@better-auth/mcp';
import { z } from 'zod';
import { sha256Hex } from '../approvals/signed-links.js';
import type { Env } from '../contracts.js';
import {
  createEmptyAuthStore,
  createLedgerDeskAuth,
  TRUSTED_ORIGINS,
  type BetterAuthMemoryStore,
  type LedgerDeskAuthInstance,
} from './index.js';
import {
  normalizeOrganizationRole,
  type OrganizationRole,
} from './roles.js';
import {
  isTestFlagEnabled,
  missingSecretResponse,
  MissingSecretError,
  requireRuntimeSecret,
  timingSafeSecretEqual,
} from '../security/secrets.js';
import {
  maskPhoneLast4,
  RETENTION_POLICY_BY_CLASS,
  subtractDaysIso,
} from '../security/compliance.js';
import {
  ApproveSkillVersionSchema,
  CreateSharedSkillDraftSchema,
  DEFAULT_CONNECTOR_ACCESS_POLICY,
  evaluateConnectorAccess,
  renderSharedMonthlyCloseSkillMarkdown,
  SHARED_SKILL_NAME,
  type ConnectorAccessPolicy,
  type SharedSkillVersionRecord,
} from '../skills/index.js';
import { KSOR_BUILD_ID } from '../ksor/admitted-rules.js';
import {
  assertSsoDomainVerified,
  assertSsoUserMatchesProviderOrg,
  buildSsoDomainVerificationToken,
  normalizeSsoDomain,
  RegisterSsoProviderRequestSchema,
  resolveSsoProvisionedRole,
  SsoCallbackRequestSchema,
  validateSsoProviderRegistration,
  VerifySsoDomainRequestSchema,
} from './sso.js';
import {
  SANDBOX_COMPANY_NAME,
  SANDBOX_DEMO_OWNER_EMAIL,
  SANDBOX_DEMO_VIEWER_EMAIL,
  SANDBOX_TENANT_ORG_ID,
} from '../sandbox/index.js';

const LINK_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function normalizePhoneE164(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]/g, '');
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export class AuthDoorDO extends DurableObject<Env> {
  #store: BetterAuthMemoryStore = createEmptyAuthStore();
  #auth!: LedgerDeskAuthInstance;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    void ctx.blockConcurrencyWhile(async () => {
      this.#initSchema();
      this.#hydrateStore();
      this.#auth = await createLedgerDeskAuth({
        database: this.#store,
        secret: requireRuntimeSecret(env, 'BETTER_AUTH_SECRET'),
        ...(env.BETTER_AUTH_BASE_URL?.trim()
          ? { baseURL: env.BETTER_AUTH_BASE_URL.trim() }
          : {}),
      });
    });
  }

  #initSchema(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS _ba_snapshot (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _wa_link_codes (
        code_hash TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        expires_at_ms INTEGER NOT NULL,
        used_at_ms INTEGER
      );

      CREATE TABLE IF NOT EXISTS _wa_links (
        phone_e164 TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        opted_in INTEGER NOT NULL DEFAULT 1,
        last_inbound_at_ms INTEGER,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _wa_processed_messages (
        wamid TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        phone_e164 TEXT NOT NULL,
        processed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _verified_reviewers (
        email TEXT PRIMARY KEY,
        credential_ref TEXT NOT NULL,
        verified_by TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        verified_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _verified_reviewer_audit (
        audit_id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        action TEXT NOT NULL,
        credential_ref TEXT NOT NULL,
        active INTEGER NOT NULL,
        verified_by TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _step39_shared_skill_versions (
        skill_version_id TEXT PRIMARY KEY,
        skill_name TEXT NOT NULL,
        version INTEGER NOT NULL UNIQUE,
        status TEXT NOT NULL,
        ksor_build_id TEXT NOT NULL,
        ksor_version TEXT NOT NULL,
        summary TEXT NOT NULL,
        content_markdown TEXT NOT NULL,
        content_sha256 TEXT NOT NULL,
        content_bytes INTEGER NOT NULL,
        created_by_user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        approved_by_user_id TEXT,
        approved_by_role TEXT,
        approved_at TEXT,
        approval_note TEXT
      );
    `);
  }

  /**
   * Step 24 (SEC-02 + SEC-R01 — Binding Step 20 Rail, Option A):
   * Checks whether `email` is a platform-verified ACCA (human:expert) reviewer via:
   * 1. Authoritative row in `_verified_reviewers` (synced from Neon `verified_reviewers`):
   *    - `active === 1` -> allowed
   *    - `active === 0` -> IMMEDIATELY denied (deactivation overrides any env allowlist!)
   * 2. Optional `VERIFIED_REVIEWER_EMAILS` env allowlist ONLY when no authoritative row exists
   *    (for local/CI tests; empty = deny by default).
   */
  #isVerifiedReviewerEmail(rawEmail: string | null | undefined): boolean {
    const email = rawEmail?.trim().toLowerCase();
    if (!email) return false;

    const rows = this.ctx.storage.sql
      .exec<{ active: number }>(
        `SELECT active FROM _verified_reviewers WHERE email = ?`,
        email,
      )
      .toArray();
    if (rows[0] !== undefined) {
      return rows[0].active === 1;
    }

    const envAllowlist = this.env.VERIFIED_REVIEWER_EMAILS?.trim();
    if (!envAllowlist) return false;

    for (const rawEntry of envAllowlist.split(',')) {
      const entry = rawEntry.trim().toLowerCase();
      if (!entry) continue;
      if (entry === email) return true;
      if (entry.includes('*')) {
        const escaped: string = entry
          .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '[^@\\s]+');
        if (new RegExp(`^${escaped}$`).test(email)) {
          return true;
        }
      }
    }
    return false;
  }

  #authorizePlatformAdmin(request: Request): Response | null {
    let expectedSecret: string;
    try {
      expectedSecret = requireRuntimeSecret(this.env, 'PLATFORM_ADMIN_SECRET');
    } catch (err) {
      if (err instanceof MissingSecretError) {
        return missingSecretResponse();
      }
      throw err;
    }
    const provided = request.headers.get('x-platform-admin-secret')?.trim() ?? '';
    if (!provided || !timingSafeSecretEqual(provided, expectedSecret)) {
      return Response.json(
        { error: 'Unauthorized: valid platform admin secret required.' },
        { status: 401 },
      );
    }
    return null;
  }

  #appendVerifiedReviewerAudit(entry: {
    email: string;
    action: 'register' | 'update' | 'deactivate';
    credentialRef: string;
    active: boolean;
    verifiedBy: string;
    occurredAt: string;
  }): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO _verified_reviewer_audit
       (audit_id, email, action, credential_ref, active, verified_by, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      `vra_${crypto.randomUUID()}`,
      entry.email,
      entry.action,
      entry.credentialRef,
      entry.active ? 1 : 0,
      entry.verifiedBy,
      entry.occurredAt,
    );
  }

  #lookupUserEmail(userId: string): string | null {
    const row = this.#store.user.find((u) => u.id === userId);
    return typeof row?.email === 'string' ? row.email : null;
  }

  #hydrateStore(): void {
    const rows = this.ctx.storage.sql
      .exec<{ payload_json: string }>(
        `SELECT payload_json FROM _ba_snapshot WHERE id = 1`,
      )
      .toArray();
    const raw = rows[0]?.payload_json;
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<BetterAuthMemoryStore>;
      const fresh = createEmptyAuthStore();
      for (const key of Object.keys(fresh)) {
        const list = parsed[key];
        if (Array.isArray(list)) {
          fresh[key] = list.map((item) => this.#reviveDates(item));
        }
      }
      this.#store = fresh;
    } catch {
      this.#store = createEmptyAuthStore();
    }
  }

  #reviveDates(record: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (
        typeof v === 'string' &&
        (k.endsWith('At') || k === 'expiresAt') &&
        /^\d{4}-\d{2}-\d{2}T/.test(v)
      ) {
        out[k] = new Date(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  #persistStore(): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO _ba_snapshot (id, payload_json, updated_at) VALUES (1, ?, ?)
       ON CONFLICT (id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
      JSON.stringify(this.#store),
      new Date().toISOString(),
    );
  }

  /**
   * Re-checks live organization membership directly in the persisted Better Auth `member` table.
   */
  #lookupLiveMemberRole(
    orgId: string,
    userId: string,
  ): OrganizationRole | null {
    const match = this.#store.member.find(
      (m) => m.organizationId === orgId && m.userId === userId,
    );
    if (!match || typeof match.role !== 'string') return null;
    return normalizeOrganizationRole(match.role);
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname.startsWith('/api/auth') ||
      url.pathname.startsWith('/.well-known/oauth-') ||
      url.pathname.startsWith('/.well-known/openid-configuration')
    ) {
      return this.#handleBetterAuth(request);
    }
    if (url.pathname === '/internal/resolve-tenant' && request.method === 'POST') {
      return this.#handleResolveTenant(request);
    }
    if (url.pathname === '/internal/resolve-mcp-bearer' && request.method === 'POST') {
      return this.#handleResolveMcpBearer(request);
    }
    if (url.pathname === '/internal/member-role' && request.method === 'POST') {
      return this.#handleMemberRoleLookup(request);
    }
    if (url.pathname === '/internal/org-owner' && request.method === 'POST') {
      return this.#handleOrgOwnerLookup(request);
    }
    if (url.pathname === '/internal/whatsapp/link-code' && request.method === 'POST') {
      return this.#handleCreateWhatsappLinkCode(request);
    }
    if (url.pathname === '/internal/whatsapp/link' && request.method === 'POST') {
      return this.#handleConfirmWhatsappLink(request);
    }
    if (url.pathname === '/internal/whatsapp/resolve-phone' && request.method === 'POST') {
      return this.#handleResolveWhatsappPhone(request);
    }
    if (url.pathname === '/internal/whatsapp/claim-message' && request.method === 'POST') {
      return this.#handleClaimWhatsappMessage(request);
    }
    if (url.pathname === '/internal/whatsapp/outbound-policy' && request.method === 'POST') {
      return this.#handleWhatsappOutboundPolicy(request);
    }
    if (url.pathname === '/internal/whatsapp/unlink' && request.method === 'POST') {
      return this.#handleUnlinkWhatsappPhone(request);
    }
    if (url.pathname === '/internal/verified-reviewers/register' && request.method === 'POST') {
      return this.#handleRegisterVerifiedReviewer(request);
    }
    if (url.pathname === '/internal/verified-reviewers/sync' && request.method === 'POST') {
      return this.#handleSyncVerifiedReviewers(request);
    }
    if (url.pathname === '/internal/verified-reviewers/audit' && request.method === 'GET') {
      return this.#handleListVerifiedReviewerAudit(request);
    }
    if (url.pathname === '/internal/verified-reviewers/check' && request.method === 'POST') {
      return this.#handleCheckVerifiedReviewer(request);
    }
    if (url.pathname === '/internal/org/purge' && request.method === 'POST') {
      return this.#handlePurgeOrg(request);
    }
    if (url.pathname === '/internal/org/access-inventory' && request.method === 'POST') {
      return this.#handleOrgAccessInventory(request);
    }
    if (url.pathname === '/internal/org/retention-purge' && request.method === 'POST') {
      return this.#handleOrgRetentionPurge(request);
    }
    if (url.pathname === '/internal/skills/shared' && request.method === 'GET') {
      return this.#handleListSharedSkills();
    }
    if (url.pathname === '/internal/skills/shared/active' && request.method === 'GET') {
      return this.#handleGetActiveSharedSkill();
    }
    if (url.pathname === '/internal/skills/shared/drafts' && request.method === 'POST') {
      return this.#handleCreateSharedSkillDraft(request);
    }
    if (url.pathname === '/internal/skills/shared/approve' && request.method === 'POST') {
      return this.#handleApproveSharedSkill(request);
    }
    if (url.pathname === '/internal/sso/providers' && request.method === 'GET') {
      return this.#handleListSsoProviders(request);
    }
    if (url.pathname === '/internal/sso/providers' && request.method === 'POST') {
      return this.#handleRegisterSsoProvider(request);
    }
    if (url.pathname === '/internal/sso/verify-domain' && request.method === 'POST') {
      return this.#handleVerifySsoDomain(request);
    }
    if (url.pathname === '/internal/sso/callback' && request.method === 'POST') {
      return this.#handleSsoCallback(request);
    }
    if (url.pathname === '/internal/sandbox/session' && request.method === 'POST') {
      return this.#handleSandboxSession(request);
    }

    return new Response('Not Found', { status: 404 });
  }

  async #handleBetterAuth(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const headers = new Headers(request.headers);

    // Keep Better Auth's browser CSRF origin check 100% active:
    // - If `Origin` is present (every browser POST, including `Origin: null` or `https://evil.com`),
    //   forward it UNTOUCHED so Better Auth rejects cross-origin/null requests with 403.
    // - Only when `Origin` and `Sec-Fetch-Site` are BOTH completely absent (non-browser API/CLI/SELF.fetch
    //   targeting a trusted host origin), supply `url.origin` so Better Auth accepts non-browser calls.
    if (
      !headers.has('origin') &&
      !headers.has('sec-fetch-site') &&
      (TRUSTED_ORIGINS as readonly string[]).includes(url.origin)
    ) {
      headers.set('origin', url.origin);
    }

    // Support RFC 8414 root authorization-server metadata path (`/.well-known/oauth-authorization-server`)
    // alongside path-inserted `/.well-known/oauth-authorization-server/api/auth` for Claude/ChatGPT/Inspector.
    const effectiveUrl =
      url.pathname === '/.well-known/oauth-authorization-server'
        ? `${url.origin}/.well-known/oauth-authorization-server/api/auth${url.search}`
        : request.url;

    const rawBodyBuf =
      request.method === 'GET' || request.method === 'HEAD'
        ? null
        : await request.arrayBuffer();

    // Step 39: Enforce per-company connector access policy at OAuth 2.1 sign-in
    // BEFORE Better Auth issues any authorization code.
    if (url.pathname === '/api/auth/oauth2/authorize') {
      const cookie = headers.get('cookie')?.trim();
      if (cookie) {
        const sessionHeaders = new Headers({
          cookie,
          host: url.host,
          'x-forwarded-proto': url.protocol.replace(':', ''),
        });
        const sessionData = await this.#auth.api.getSession({
          headers: sessionHeaders,
        });
        const userId = sessionData?.user?.id;
        const activeOrgId = (
          sessionData?.session as { activeOrganizationId?: string | null } | undefined
        )?.activeOrganizationId?.trim();
        if (userId && activeOrgId) {
          const liveRole = this.#lookupLiveMemberRole(activeOrgId, userId);
          if (!liveRole) {
            return Response.json(
              {
                error:
                  'Forbidden: caller is not an active member of this organization.',
                code: 'connector_access_denied',
              },
              { status: 403 },
            );
          }
          const accessCheck = await this.#checkConnectorAccessForOrg(
            activeOrgId,
            userId,
            liveRole,
            'oauth_authorize',
          );
          if (!accessCheck.allowed) {
            return Response.json(
              {
                error: accessCheck.reason,
                code: 'connector_access_denied',
              },
              { status: 403 },
            );
          }
        }
      }
    }

    // Step 24 (SEC-02 — Binding Step 20 Rail, Option A):
    // Gate `reviewer` role assignment on invite, accept, add-member, and update-member-role
    // strictly to platform-verified ACCA (`human:expert`) accounts.
    if (request.method === 'POST' && rawBodyBuf) {
      let parsedBody: Record<string, unknown> | null = null;
      try {
        parsedBody = JSON.parse(
          new TextDecoder().decode(rawBodyBuf),
        ) as Record<string, unknown>;
      } catch {
        parsedBody = null;
      }

      if (
        url.pathname === '/api/auth/organization/invite-member' &&
        parsedBody
      ) {
        const reqRole = Array.isArray(parsedBody.role)
          ? parsedBody.role.join(',')
          : typeof parsedBody.role === 'string'
            ? parsedBody.role
            : '';
        if (normalizeOrganizationRole(reqRole) === 'reviewer') {
          const email =
            typeof parsedBody.email === 'string' ? parsedBody.email : '';
          if (!this.#isVerifiedReviewerEmail(email)) {
            return Response.json(
              {
                error:
                  'Forbidden: reviewer role is restricted to platform-verified ACCA (human:expert) accounts. Shop owners cannot invite unverified emails as reviewer.',
              },
              { status: 403 },
            );
          }
        }
      }

      if (
        url.pathname === '/api/auth/organization/accept-invitation' &&
        parsedBody &&
        typeof parsedBody.invitationId === 'string'
      ) {
        const inv = this.#store.invitation.find(
          (i) => i.id === parsedBody!.invitationId,
        );
        const invRole = typeof inv?.role === 'string' ? inv.role : '';
        const invEmail = typeof inv?.email === 'string' ? inv.email : '';
        if (
          normalizeOrganizationRole(invRole) === 'reviewer' &&
          !this.#isVerifiedReviewerEmail(invEmail)
        ) {
          return Response.json(
            {
              error:
                'Forbidden: reviewer invitation cannot be accepted because this account is not a platform-verified ACCA (human:expert) reviewer.',
            },
            { status: 403 },
          );
        }
      }

      if (
        (url.pathname === '/api/auth/organization/update-member-role' ||
          url.pathname === '/api/auth/organization/add-member') &&
        parsedBody
      ) {
        const reqRole = Array.isArray(parsedBody.role)
          ? parsedBody.role.join(',')
          : typeof parsedBody.role === 'string'
            ? parsedBody.role
            : '';
        if (normalizeOrganizationRole(reqRole) === 'reviewer') {
          let targetEmail: string | null =
            typeof parsedBody.email === 'string' ? parsedBody.email : null;
          if (!targetEmail && typeof parsedBody.userId === 'string') {
            targetEmail = this.#lookupUserEmail(parsedBody.userId);
          }
          if (!targetEmail && typeof parsedBody.memberId === 'string') {
            const m = this.#store.member.find(
              (row) => row.id === parsedBody!.memberId,
            );
            if (m && typeof m.userId === 'string') {
              targetEmail = this.#lookupUserEmail(m.userId);
            }
          }
          if (!this.#isVerifiedReviewerEmail(targetEmail)) {
            return Response.json(
              {
                error:
                  'Forbidden: cannot assign reviewer role to an unverified account. Only platform-verified ACCA (human:expert) accounts may hold reviewer.',
              },
              { status: 403 },
            );
          }
        }
      }
    }

    const authReq = new Request(effectiveUrl, {
      method: request.method,
      headers,
      body: rawBodyBuf,
    });

    const response = await this.#auth.handler(authReq);

    // For trusted MCP clients (Claude, ChatGPT, and loopback Inspector only in local dev)
    // registered via RFC 7591, allow direct PKCE authorization after verified session login.
    // Step 24 (SEC-04): Never auto-skip consent for localhost/127.0.0.1 outside local dev!
    if (
      url.pathname === '/api/auth/oauth2/register' &&
      request.method === 'POST' &&
      response.status < 300
    ) {
      const trustedRedirectHosts = new Set([
        'claude.ai',
        'chatgpt.com',
        'chat.openai.com',
      ]);
      if (isTestFlagEnabled(this.env, 'ALLOW_LOCAL_DEV_OAUTH')) {
        trustedRedirectHosts.add('localhost');
        trustedRedirectHosts.add('127.0.0.1');
        trustedRedirectHosts.add('ledger-desk.test');
        trustedRedirectHosts.add('ledger-desk.local');
      }
      for (const clientRow of this.#store.oauthClient) {
        const uris = Array.isArray(clientRow.redirectUris)
          ? (clientRow.redirectUris as string[])
          : [];
        const allTrusted =
          uris.length > 0 &&
          uris.every((u) => {
            try {
              const parsedUri = new URL(u);
              const isLocal =
                parsedUri.hostname === 'localhost' ||
                parsedUri.hostname === '127.0.0.1';
              if (!isLocal && parsedUri.protocol !== 'https:') return false;
              return trustedRedirectHosts.has(parsedUri.hostname);
            } catch {
              return false;
            }
          });
        if (allTrusted) {
          clientRow.skipConsent = true;
        }
      }
    }

    if (
      request.method !== 'GET' &&
      request.method !== 'HEAD'
    ) {
      this.#persistStore();
    } else if (url.pathname === '/api/auth/oauth2/authorize') {
      // Authorization code issuance writes to `verification` on GET /oauth2/authorize
      this.#persistStore();
    }

    // Step 33: Emit metadata-only security audit events for auth & membership actions
    if (request.method === 'POST' && response.status < 300) {
      await this.#emitBetterAuthAuditEvent(url.pathname, rawBodyBuf);
    }
    return response;
  }

  async #appendOrgSecurityAudit(
    orgId: string,
    payload: {
      actorUserId: string;
      actorRole: 'owner' | 'reviewer' | 'viewer' | 'system';
      action:
        | 'sign_in'
        | 'role_change'
        | 'member_invited'
        | 'member_removed'
        | 'admin_action'
        | 'skill_draft_created'
        | 'skill_version_approved'
        | 'connector_signin_denied';
      targetType: string;
      targetId: string;
      outcome: 'allowed' | 'denied' | 'completed';
      summary: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<void> {
    if (!this.env.ORG_PROCESS_STORE || !orgId) return;
    try {
      const stub = this.env.ORG_PROCESS_STORE.get(
        this.env.ORG_PROCESS_STORE.idFromName(`company:${orgId}:process-store`),
      );
      await stub.fetch('https://ledger-desk.internal/internal/security/audit-log/append', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, ...payload }),
      });
    } catch {
      // Non-blocking in auth DO if process store is unreachable in isolated unit test
    }
  }

  async #emitBetterAuthAuditEvent(
    pathname: string,
    rawBodyBuf: ArrayBuffer | null,
  ): Promise<void> {
    let parsedBody: Record<string, unknown> | null = null;
    if (rawBodyBuf) {
      try {
        parsedBody = JSON.parse(
          new TextDecoder().decode(rawBodyBuf),
        ) as Record<string, unknown>;
      } catch {
        parsedBody = null;
      }
    }

    if (pathname === '/api/auth/sign-in/email' && parsedBody) {
      const email =
        typeof parsedBody.email === 'string'
          ? parsedBody.email.trim().toLowerCase()
          : '';
      const userRow = this.#store.user.find(
        (u) => typeof u.email === 'string' && u.email.toLowerCase() === email,
      );
      const userId = typeof userRow?.id === 'string' ? userRow.id : null;
      if (!userId) return;
      const memberships = this.#store.member.filter((m) => m.userId === userId);
      for (const m of memberships) {
        const orgId = typeof m.organizationId === 'string' ? m.organizationId : '';
        const role =
          typeof m.role === 'string'
            ? (normalizeOrganizationRole(m.role) ?? 'viewer')
            : 'viewer';
        if (orgId) {
          await this.#appendOrgSecurityAudit(orgId, {
            actorUserId: userId,
            actorRole: role,
            action: 'sign_in',
            targetType: 'session',
            targetId: userId,
            outcome: 'allowed',
            summary: `Verified member signed in (${role})`,
            metadata: { channel: 'email_password' },
          });
        }
      }
      return;
    }

    if (pathname === '/api/auth/organization/invite-member' && parsedBody) {
      const orgId =
        typeof parsedBody.organizationId === 'string'
          ? parsedBody.organizationId
          : '';
      const role =
        typeof parsedBody.role === 'string'
          ? parsedBody.role
          : Array.isArray(parsedBody.role)
            ? parsedBody.role.join(',')
            : 'viewer';
      if (orgId) {
        const ownerRow = this.#store.member.find(
          (m) =>
            m.organizationId === orgId &&
            typeof m.role === 'string' &&
            normalizeOrganizationRole(m.role) === 'owner',
        );
        await this.#appendOrgSecurityAudit(orgId, {
          actorUserId:
            typeof ownerRow?.userId === 'string' ? ownerRow.userId : 'owner:session',
          actorRole: 'owner',
          action: 'member_invited',
          targetType: 'invitation',
          targetId: `role:${normalizeOrganizationRole(role) ?? 'unknown'}`,
          outcome: 'completed',
          summary: `Owner invited organization member with role ${normalizeOrganizationRole(role) ?? 'unknown'}`,
          metadata: { role: normalizeOrganizationRole(role) ?? 'unknown' },
        });
      }
      return;
    }

    if (
      (pathname === '/api/auth/organization/update-member-role' ||
        pathname === '/api/auth/organization/accept-invitation') &&
      parsedBody
    ) {
      let orgId =
        typeof parsedBody.organizationId === 'string'
          ? parsedBody.organizationId
          : '';
      let targetId =
        typeof parsedBody.memberId === 'string'
          ? parsedBody.memberId
          : typeof parsedBody.invitationId === 'string'
            ? parsedBody.invitationId
            : 'member';
      let roleLabel =
        typeof parsedBody.role === 'string' ? parsedBody.role : '';
      if (!orgId && typeof parsedBody.invitationId === 'string') {
        const inv = this.#store.invitation.find(
          (i) => i.id === parsedBody!.invitationId,
        );
        if (inv && typeof inv.organizationId === 'string') {
          orgId = inv.organizationId;
        }
        if (!roleLabel && inv && typeof inv.role === 'string') {
          roleLabel = inv.role;
        }
      }
      if (!orgId && typeof parsedBody.memberId === 'string') {
        const mem = this.#store.member.find(
          (m) => m.id === parsedBody!.memberId,
        );
        if (mem && typeof mem.organizationId === 'string') {
          orgId = mem.organizationId;
        }
      }
      if (orgId) {
        await this.#appendOrgSecurityAudit(orgId, {
          actorUserId: 'org:member-change',
          actorRole: 'owner',
          action: 'role_change',
          targetType: 'member',
          targetId,
          outcome: 'completed',
          summary: `Organization role updated or invitation accepted (${normalizeOrganizationRole(roleLabel) ?? 'member'})`,
          metadata: { path: pathname },
        });
      }
      return;
    }

    if (pathname === '/api/auth/organization/remove-member' && parsedBody) {
      const orgId =
        typeof parsedBody.organizationId === 'string'
          ? parsedBody.organizationId
          : '';
      const targetId =
        typeof parsedBody.memberIdOrEmail === 'string'
          ? 'redacted_member_ref'
          : 'member';
      if (orgId) {
        await this.#appendOrgSecurityAudit(orgId, {
          actorUserId: 'owner:session',
          actorRole: 'owner',
          action: 'member_removed',
          targetType: 'member',
          targetId,
          outcome: 'completed',
          summary: 'Owner removed organization member',
        });
      }
    }
  }

  async #sha256Base64Url(input: string): Promise<string> {
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)),
    );
    let binary = '';
    for (const b of digest) binary += String.fromCharCode(b);
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }

  async #handleResolveMcpBearer(request: Request): Promise<Response> {
    const authHeader = request.headers.get('authorization')?.trim() ?? '';
    const match = authHeader.match(/^Bearer\s+(\S+)$/i);
    const rawToken = match?.[1]?.trim();
    if (!rawToken) {
      return Response.json(
        { ok: false, error: 'Unauthorized: missing Bearer token.' },
        { status: 401 },
      );
    }

    let requestOrigin = 'https://ledger-desk.test';
    try {
      const body = (await request.json()) as { requestOrigin?: string };
      if (body.requestOrigin) requestOrigin = body.requestOrigin;
    } catch {
      // Keep default origin
    }

    let userId: string | undefined;
    let orgId: string | undefined;

    // Path 1: Signed JWT access token verified via `@better-auth/mcp` `requireMcpAuth`
    if (rawToken.split('.').length === 3) {
      let verifiedClaims: Record<string, unknown> | undefined;
      const verifier = requireMcpAuth(
        this.#auth,
        (_req, claims) => {
          verifiedClaims = claims as Record<string, unknown>;
          return new Response(null, { status: 200 });
        },
        {
          resource: `${requestOrigin}/mcp`,
          issuer: `${requestOrigin}/api/auth`,
        },
      );
      const checkRes = await verifier(
        new Request(`${requestOrigin}/mcp`, {
          method: 'POST',
          headers: { authorization: `Bearer ${rawToken}` },
        }),
      );
      if (checkRes.status !== 200 || !verifiedClaims) {
        return Response.json(
          { ok: false, error: 'Unauthorized: invalid or expired JWT access token.' },
          { status: 401 },
        );
      }
      if (typeof verifiedClaims.sub === 'string') userId = verifiedClaims.sub;
      if (typeof verifiedClaims.org_id === 'string') {
        orgId = verifiedClaims.org_id;
      }
    } else {
      // Path 2: Better Auth opaque OAuth access token (SHA-256 base64url hashed in `oauthAccessToken`)
      const tokenHash = await this.#sha256Base64Url(rawToken);
      const tokenRow = this.#store.oauthAccessToken.find(
        (row) => row.token === tokenHash || row.token === rawToken,
      );
      if (!tokenRow) {
        return Response.json(
          { ok: false, error: 'Unauthorized: unknown or expired OAuth access token.' },
          { status: 401 },
        );
      }
      if (tokenRow.revoked) {
        return Response.json(
          { ok: false, error: 'Unauthorized: OAuth access token has been revoked.' },
          { status: 401 },
        );
      }
      const expiresAtVal = tokenRow.expiresAt;
      const expiresMs =
        expiresAtVal instanceof Date
          ? expiresAtVal.getTime()
          : typeof expiresAtVal === 'string'
            ? Date.parse(expiresAtVal)
            : 0;
      if (!expiresMs || expiresMs <= Date.now()) {
        return Response.json(
          { ok: false, error: 'Unauthorized: OAuth access token has expired.' },
          { status: 401 },
        );
      }
      if (typeof tokenRow.userId === 'string') userId = tokenRow.userId;
      if (typeof tokenRow.referenceId === 'string' && tokenRow.referenceId.trim()) {
        orgId = tokenRow.referenceId.trim();
      } else if (typeof tokenRow.sessionId === 'string') {
        const sess = this.#store.session.find((s) => s.id === tokenRow.sessionId);
        if (sess && typeof sess.activeOrganizationId === 'string') {
          orgId = sess.activeOrganizationId;
        }
      }
    }

    if (!userId) {
      return Response.json(
        { ok: false, error: 'Unauthorized: token is not bound to a verified user.' },
        { status: 401 },
      );
    }

    if (!orgId) {
      return Response.json(
        { ok: false, error: 'Forbidden: OAuth token has no verified active organization.' },
        { status: 403 },
      );
    }

    // Live DB membership re-check on EVERY MCP call (removed member refused immediately!)
    const liveRole = this.#lookupLiveMemberRole(orgId, userId);
    if (!liveRole) {
      return Response.json(
        {
          ok: false,
          error:
            'Forbidden: caller is no longer an active member of this organization (removed or revoked).',
          revokedOrgId: orgId,
          revokedUserId: userId,
        },
        { status: 403 },
      );
    }

    // Step 39: Re-check per-company connector access policy LIVE on every MCP call
    // so revoking a role or adding a member to blockedUserIds cuts off access immediately.
    const connectorAccess = await this.#checkConnectorAccessForOrg(
      orgId,
      userId,
      liveRole,
      'mcp_bearer',
    );
    if (!connectorAccess.allowed) {
      return Response.json(
        {
          ok: false,
          error: connectorAccess.reason,
          code: 'connector_access_denied',
          revokedOrgId: orgId,
          revokedUserId: userId,
        },
        { status: 403 },
      );
    }

    const userRow = this.#store.user.find((u) => u.id === userId);
    const email = typeof userRow?.email === 'string' ? userRow.email : undefined;
    const orgRow = this.#store.organization.find((o) => o.id === orgId);
    const orgName = typeof orgRow?.name === 'string' ? orgRow.name : undefined;

    return Response.json({
      ok: true,
      context: {
        userId,
        orgId,
        ...(orgName ? { orgName } : {}),
        role: liveRole,
        ...(email ? { email } : {}),
      },
    });
  }

  async #handleResolveTenant(request: Request): Promise<Response> {
    const cookie = request.headers.get('cookie')?.trim();
    if (!cookie) {
      return Response.json(
        { ok: false, error: 'Unauthorized: missing session cookie.' },
        { status: 401 },
      );
    }

    let requestOrigin = 'https://ledger-desk.test';
    try {
      const body = (await request.json()) as { requestOrigin?: string };
      if (body.requestOrigin) requestOrigin = body.requestOrigin;
    } catch {
      // Keep default origin
    }
    const originUrl = new URL(requestOrigin);
    const sessionHeaders = new Headers({
      cookie,
      host: originUrl.host,
      'x-forwarded-proto': originUrl.protocol.replace(':', ''),
    });

    const sessionData = await this.#auth.api.getSession({
      headers: sessionHeaders,
    });
    if (!sessionData?.user?.id || !sessionData.session) {
      return Response.json(
        { ok: false, error: 'Unauthorized: invalid or expired session.' },
        { status: 401 },
      );
    }

    const userId = sessionData.user.id;
    const activeOrgId = (
      sessionData.session as { activeOrganizationId?: string | null }
    ).activeOrganizationId?.trim();

    if (!activeOrgId) {
      return Response.json(
        { ok: false, error: 'Forbidden: no active organization in session.' },
        { status: 403 },
      );
    }

    const liveRole = this.#lookupLiveMemberRole(activeOrgId, userId);
    if (!liveRole) {
      return Response.json(
        {
          ok: false,
          error:
            'Forbidden: caller is not an active member of this organization (removed or revoked).',
        },
        { status: 403 },
      );
    }

    return Response.json({
      ok: true,
      context: {
        userId,
        orgId: activeOrgId,
        role: liveRole,
        ...(sessionData.user.email ? { email: sessionData.user.email } : {}),
      },
    });
  }

  async #handleMemberRoleLookup(request: Request): Promise<Response> {
    const body = z
      .object({ orgId: z.string().min(1), userId: z.string().min(1) })
      .parse(await request.json());
    const role = this.#lookupLiveMemberRole(body.orgId, body.userId);
    return Response.json({ role });
  }

  async #handleOrgOwnerLookup(request: Request): Promise<Response> {
    const body = z
      .object({ orgId: z.string().min(1) })
      .parse(await request.json());
    const ownerRow = this.#store.member.find(
      (m) =>
        m.organizationId === body.orgId &&
        typeof m.role === 'string' &&
        normalizeOrganizationRole(m.role) === 'owner',
    );
    const ownerUserId =
      typeof ownerRow?.userId === 'string' ? ownerRow.userId : null;
    return Response.json({ ownerUserId });
  }

  async #handleCreateWhatsappLinkCode(request: Request): Promise<Response> {
    const body = z
      .object({ orgId: z.string().min(1), userId: z.string().min(1) })
      .parse(await request.json());

    const liveRole = this.#lookupLiveMemberRole(body.orgId, body.userId);
    if (!liveRole) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rawBytes = crypto.getRandomValues(new Uint8Array(6));
    const code = Array.from(rawBytes)
      .map((b) => (b % 36).toString(36).toUpperCase())
      .join('');
    const codeHash = await sha256Hex(new TextEncoder().encode(code));
    const expiresAtMs = Date.now() + LINK_CODE_TTL_MS;

    this.ctx.storage.sql.exec(
      `INSERT INTO _wa_link_codes (code_hash, org_id, user_id, expires_at_ms, used_at_ms)
       VALUES (?, ?, ?, ?, NULL)`,
      codeHash,
      body.orgId,
      body.userId,
      expiresAtMs,
    );

    return Response.json({
      code,
      expiresAt: new Date(expiresAtMs).toISOString(),
    });
  }

  async #handleConfirmWhatsappLink(request: Request): Promise<Response> {
    const body = z
      .object({
        orgId: z.string().min(1),
        userId: z.string().min(1),
        phoneNumber: z.string().min(6),
        code: z.string().min(6),
        optedIn: z.boolean().default(true),
      })
      .parse(await request.json());

    const liveRole = this.#lookupLiveMemberRole(body.orgId, body.userId);
    if (!liveRole) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const phone = normalizePhoneE164(body.phoneNumber);
    const codeHash = await sha256Hex(
      new TextEncoder().encode(body.code.trim().toUpperCase()),
    );

    const codeRows = this.ctx.storage.sql
      .exec<{
        org_id: string;
        user_id: string;
        expires_at_ms: number;
        used_at_ms: number | null;
      }>(
        `SELECT org_id, user_id, expires_at_ms, used_at_ms FROM _wa_link_codes WHERE code_hash = ?`,
        codeHash,
      )
      .toArray();

    const foundCode = codeRows[0];
    if (
      !foundCode ||
      foundCode.org_id !== body.orgId ||
      foundCode.user_id !== body.userId ||
      foundCode.used_at_ms !== null ||
      Date.now() > foundCode.expires_at_ms
    ) {
      return Response.json(
        { error: 'Invalid, expired, or already-used one-time linking code.' },
        { status: 400 },
      );
    }

    // One phone number -> strictly ONE verified member globally
    const existingLinks = this.ctx.storage.sql
      .exec<{ org_id: string; user_id: string }>(
        `SELECT org_id, user_id FROM _wa_links WHERE phone_e164 = ?`,
        phone,
      )
      .toArray();
    const existing = existingLinks[0];
    if (
      existing &&
      (existing.org_id !== body.orgId || existing.user_id !== body.userId)
    ) {
      return Response.json(
        {
          error:
            'Phone number is already linked to another verified member. Unlink it first.',
        },
        { status: 409 },
      );
    }

    const nowMs = Date.now();
    this.ctx.storage.sql.exec(
      `UPDATE _wa_link_codes SET used_at_ms = ? WHERE code_hash = ?`,
      nowMs,
      codeHash,
    );

    this.ctx.storage.sql.exec(
      `INSERT INTO _wa_links (phone_e164, org_id, user_id, opted_in, last_inbound_at_ms, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)
       ON CONFLICT (phone_e164) DO UPDATE SET opted_in = excluded.opted_in`,
      phone,
      body.orgId,
      body.userId,
      body.optedIn ? 1 : 0,
      new Date(nowMs).toISOString(),
    );

    return Response.json({
      linked: true,
      phoneNumber: phone,
      orgId: body.orgId,
      userId: body.userId,
      role: liveRole,
      optedIn: body.optedIn,
    });
  }

  async #handleResolveWhatsappPhone(request: Request): Promise<Response> {
    const body = z
      .object({
        phoneNumber: z.string().min(1),
        inboundTimestampMs: z.number().int().positive().optional(),
      })
      .parse(await request.json());

    const phone = normalizePhoneE164(body.phoneNumber);
    const rows = this.ctx.storage.sql
      .exec<{
        org_id: string;
        user_id: string;
        opted_in: number;
        last_inbound_at_ms: number | null;
      }>(
        `SELECT org_id, user_id, opted_in, last_inbound_at_ms FROM _wa_links WHERE phone_e164 = ?`,
        phone,
      )
      .toArray();

    const link = rows[0];
    if (!link) {
      return Response.json({ linked: false });
    }

    // Re-check live membership in Better Auth `member` table!
    const liveRole = this.#lookupLiveMemberRole(link.org_id, link.user_id);
    if (!liveRole) {
      return Response.json({
        linked: true,
        revoked: true,
        orgId: link.org_id,
        userId: link.user_id,
      });
    }

    const nowMs = body.inboundTimestampMs ?? Date.now();
    if (body.inboundTimestampMs !== undefined) {
      this.ctx.storage.sql.exec(
        `UPDATE _wa_links SET last_inbound_at_ms = ? WHERE phone_e164 = ?`,
        nowMs,
        phone,
      );
    }

    return Response.json({
      linked: true,
      revoked: false,
      orgId: link.org_id,
      userId: link.user_id,
      role: liveRole,
      optedIn: link.opted_in === 1,
      lastInboundAtMs: nowMs,
    });
  }

  async #handleClaimWhatsappMessage(request: Request): Promise<Response> {
    const body = z
      .object({
        wamid: z.string().min(1),
        orgId: z.string().min(1),
        phoneNumber: z.string().min(1),
      })
      .parse(await request.json());

    const existing = this.ctx.storage.sql
      .exec<{ wamid: string }>(
        `SELECT wamid FROM _wa_processed_messages WHERE wamid = ?`,
        body.wamid,
      )
      .toArray();

    if (existing.length > 0) {
      return Response.json({ duplicate: true });
    }

    this.ctx.storage.sql.exec(
      `INSERT INTO _wa_processed_messages (wamid, org_id, phone_e164, processed_at)
       VALUES (?, ?, ?, ?)`,
      body.wamid,
      body.orgId,
      normalizePhoneE164(body.phoneNumber),
      new Date().toISOString(),
    );

    return Response.json({ duplicate: false });
  }

  async #handleWhatsappOutboundPolicy(request: Request): Promise<Response> {
    const parsed = z
      .object({
        orgId: z.string().min(1),
        userId: z.string().min(1),
        phoneNumber: z.string().min(1),
        nowMs: z.number().int().positive().optional(),
      })
      .safeParse(await request.json().catch(() => null));

    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid outbound policy request: orgId, userId, and phoneNumber are required.' },
        { status: 400 },
      );
    }
    const body = parsed.data;

    // Step 24 (SEC-07 + SEC-R07): Always resolve LIVE membership role from Better Auth store;
    // never trust caller-supplied `body.role` and reject missing/revoked memberships.
    const liveRole = this.#lookupLiveMemberRole(body.orgId, body.userId);
    if (!liveRole) {
      return Response.json(
        { error: 'Forbidden: caller is not an active member of this organization.' },
        { status: 403 },
      );
    }

    const phone = normalizePhoneE164(body.phoneNumber);
    const rows = this.ctx.storage.sql
      .exec<{
        org_id: string;
        user_id: string;
        opted_in: number;
        last_inbound_at_ms: number | null;
      }>(
        `SELECT org_id, user_id, opted_in, last_inbound_at_ms FROM _wa_links WHERE phone_e164 = ? AND org_id = ?`,
        phone,
        body.orgId,
      )
      .toArray();

    const link = rows[0];
    if (!link) {
      return Response.json(
        { error: 'Linked WhatsApp number not found for your organization.' },
        { status: 404 },
      );
    }

    if (liveRole === 'viewer' && link.user_id !== body.userId) {
      return Response.json(
        {
          error:
            'Forbidden: viewer role cannot inspect outbound WhatsApp policy for another member phone.',
        },
        { status: 403 },
      );
    }

    const nowMs = body.nowMs ?? Date.now();
    const within24hWindow =
      link.opted_in === 1 &&
      link.last_inbound_at_ms !== null &&
      nowMs - link.last_inbound_at_ms <= TWENTY_FOUR_HOURS_MS;

    return Response.json({
      optedIn: link.opted_in === 1,
      within24hWindow,
      templateRequired: !within24hWindow,
      freeFormAllowed: within24hWindow,
    });
  }

  /**
   * Step 24 (SEC-07): Immediately revokes a linked WhatsApp phone number (e.g., lost or SIM-swapped phone).
   * Permitted for `owner` on any phone in their org, or for any member on their own linked phone.
   */
  async #handleUnlinkWhatsappPhone(request: Request): Promise<Response> {
    const body = z
      .object({
        orgId: z.string().min(1),
        userId: z.string().min(1),
        role: z.enum(['owner', 'reviewer', 'viewer']),
        phoneNumber: z.string().min(6),
      })
      .parse(await request.json());

    const liveRole = this.#lookupLiveMemberRole(body.orgId, body.userId);
    if (!liveRole) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const phone = normalizePhoneE164(body.phoneNumber);
    const rows = this.ctx.storage.sql
      .exec<{ org_id: string; user_id: string }>(
        `SELECT org_id, user_id FROM _wa_links WHERE phone_e164 = ? AND org_id = ?`,
        phone,
        body.orgId,
      )
      .toArray();

    const link = rows[0];
    if (!link) {
      return Response.json(
        { error: 'Linked WhatsApp number not found for your organization.' },
        { status: 404 },
      );
    }

    if (liveRole !== 'owner' && link.user_id !== body.userId) {
      return Response.json(
        {
          error:
            'Forbidden: only the shop owner or the phone owner may unlink this WhatsApp number.',
        },
        { status: 403 },
      );
    }

    this.ctx.storage.sql.exec(
      `DELETE FROM _wa_links WHERE phone_e164 = ? AND org_id = ?`,
      phone,
      body.orgId,
    );

    return Response.json({
      unlinked: true,
      phoneNumber: phone,
      orgId: body.orgId,
    });
  }

  /**
   * Step 24 (SEC-02 + SEC-R04 — Option A): Platform-internal registration/deactivation of verified ACCA reviewers.
   * Requires constant-time `x-platform-admin-secret`, ignores caller-supplied `verifiedBy` (always server-assigned),
   * and appends every mutation to `_verified_reviewer_audit`.
   */
  async #handleRegisterVerifiedReviewer(request: Request): Promise<Response> {
    const authErr = this.#authorizePlatformAdmin(request);
    if (authErr) return authErr;

    const body = z
      .object({
        email: z.string().email(),
        credentialRef: z.string().min(1),
        active: z.boolean().default(true),
      })
      .parse(await request.json());

    const normalizedEmail = body.email.trim().toLowerCase();
    const serverVerifiedBy = 'platform:admin-secret';
    const nowIso = new Date().toISOString();

    const existing = this.ctx.storage.sql
      .exec<{ active: number }>(
        `SELECT active FROM _verified_reviewers WHERE email = ?`,
        normalizedEmail,
      )
      .toArray()[0];

    const action: 'register' | 'update' | 'deactivate' = !body.active
      ? 'deactivate'
      : existing
        ? 'update'
        : 'register';

    this.ctx.storage.sql.exec(
      `INSERT INTO _verified_reviewers (email, credential_ref, verified_by, active, verified_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (email) DO UPDATE SET
         credential_ref = excluded.credential_ref,
         verified_by = excluded.verified_by,
         active = excluded.active,
         verified_at = excluded.verified_at`,
      normalizedEmail,
      body.credentialRef,
      serverVerifiedBy,
      body.active ? 1 : 0,
      nowIso,
    );

    this.#appendVerifiedReviewerAudit({
      email: normalizedEmail,
      action,
      credentialRef: body.credentialRef,
      active: body.active,
      verifiedBy: serverVerifiedBy,
      occurredAt: nowIso,
    });

    return Response.json({
      registered: true,
      email: normalizedEmail,
      credentialRef: body.credentialRef,
      verifiedBy: serverVerifiedBy,
      active: body.active,
    });
  }

  /**
   * Step 24 (SEC-R01): Authoritative snapshot sync from Neon `verified_reviewers` into `AuthDoorDO`.
   * Propagates additions, updates, and deactivations (`active = false` or removals from Neon)
   * immediately while recording every state change in `_verified_reviewer_audit`.
   */
  async #handleSyncVerifiedReviewers(request: Request): Promise<Response> {
    const authErr = this.#authorizePlatformAdmin(request);
    if (authErr) return authErr;

    const body = z
      .object({
        reviewers: z.array(
          z.object({
            email: z.string().email(),
            credentialRef: z.string().min(1),
            active: z.boolean(),
            verifiedAt: z.string().min(1).optional(),
          }),
        ),
      })
      .parse(await request.json());

    const nowIso = new Date().toISOString();
    const serverVerifiedBy = 'platform:neon-sync';
    const existingRows = this.ctx.storage.sql
      .exec<{ email: string; credential_ref: string; active: number }>(
        `SELECT email, credential_ref, active FROM _verified_reviewers`,
      )
      .toArray();
    const existingByEmail = new Map(
      existingRows.map((r) => [r.email, r] as const),
    );

    const incomingEmails = new Set<string>();
    let activeCount = 0;
    let deactivatedCount = 0;

    for (const item of body.reviewers) {
      const email = item.email.trim().toLowerCase();
      incomingEmails.add(email);
      const prev = existingByEmail.get(email);
      const activeInt = item.active ? 1 : 0;
      if (item.active) activeCount += 1;

      this.ctx.storage.sql.exec(
        `INSERT INTO _verified_reviewers (email, credential_ref, verified_by, active, verified_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (email) DO UPDATE SET
           credential_ref = excluded.credential_ref,
           verified_by = excluded.verified_by,
           active = excluded.active,
           verified_at = excluded.verified_at`,
        email,
        item.credentialRef,
        serverVerifiedBy,
        activeInt,
        item.verifiedAt ?? nowIso,
      );

      if (!item.active && (!prev || prev.active === 1)) {
        deactivatedCount += 1;
        this.#appendVerifiedReviewerAudit({
          email,
          action: 'deactivate',
          credentialRef: item.credentialRef,
          active: false,
          verifiedBy: serverVerifiedBy,
          occurredAt: nowIso,
        });
      } else if (!prev) {
        this.#appendVerifiedReviewerAudit({
          email,
          action: 'register',
          credentialRef: item.credentialRef,
          active: item.active,
          verifiedBy: serverVerifiedBy,
          occurredAt: nowIso,
        });
      } else if (prev.active !== activeInt || prev.credential_ref !== item.credentialRef) {
        this.#appendVerifiedReviewerAudit({
          email,
          action: item.active ? 'update' : 'deactivate',
          credentialRef: item.credentialRef,
          active: item.active,
          verifiedBy: serverVerifiedBy,
          occurredAt: nowIso,
        });
      }
    }

    // Deactivation propagation: any previously-active local row absent from Neon snapshot is deactivated
    for (const prev of existingRows) {
      if (prev.active === 1 && !incomingEmails.has(prev.email)) {
        this.ctx.storage.sql.exec(
          `UPDATE _verified_reviewers SET active = 0, verified_by = ?, verified_at = ? WHERE email = ?`,
          serverVerifiedBy,
          nowIso,
          prev.email,
        );
        deactivatedCount += 1;
        this.#appendVerifiedReviewerAudit({
          email: prev.email,
          action: 'deactivate',
          credentialRef: prev.credential_ref,
          active: false,
          verifiedBy: serverVerifiedBy,
          occurredAt: nowIso,
        });
      }
    }

    return Response.json({
      synced: true,
      syncedCount: body.reviewers.length,
      activeCount,
      deactivatedCount,
    });
  }

  async #handleListVerifiedReviewerAudit(request: Request): Promise<Response> {
    const authErr = this.#authorizePlatformAdmin(request);
    if (authErr) return authErr;

    const rows = this.ctx.storage.sql
      .exec<{
        audit_id: string;
        email: string;
        action: string;
        credential_ref: string;
        active: number;
        verified_by: string;
        occurred_at: string;
      }>(
        `SELECT audit_id, email, action, credential_ref, active, verified_by, occurred_at
         FROM _verified_reviewer_audit
         ORDER BY occurred_at DESC
         LIMIT 200`,
      )
      .toArray();

    return Response.json({
      entries: rows.map((r) => ({
        auditId: r.audit_id,
        email: r.email,
        action: r.action,
        credentialRef: r.credential_ref,
        active: r.active === 1,
        verifiedBy: r.verified_by,
        occurredAt: r.occurred_at,
      })),
    });
  }

  async #handleCheckVerifiedReviewer(request: Request): Promise<Response> {
    const body = z
      .object({
        userId: z.string().min(1).optional(),
        email: z.string().email().optional(),
      })
      .parse(await request.json());

    const email =
      body.email ?? (body.userId ? this.#lookupUserEmail(body.userId) : null);
    const verified = this.#isVerifiedReviewerEmail(email);
    return Response.json({ verified });
  }

  async #handlePurgeOrg(request: Request): Promise<Response> {
    const body = z
      .object({ orgId: z.string().min(1) })
      .parse(await request.json());
    const { orgId } = body;

    const countWa = (): { links: number; codes: number; msgs: number } => {
      const links = Number(
        this.ctx.storage.sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _wa_links WHERE org_id = ?`,
            orgId,
          )
          .toArray()[0]?.c ?? 0,
      );
      const codes = Number(
        this.ctx.storage.sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _wa_link_codes WHERE org_id = ?`,
            orgId,
          )
          .toArray()[0]?.c ?? 0,
      );
      const msgs = Number(
        this.ctx.storage.sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _wa_processed_messages WHERE org_id = ?`,
            orgId,
          )
          .toArray()[0]?.c ?? 0,
      );
      return { links, codes, msgs };
    };

    const waBefore = countWa();
    const membersBefore = this.#store.member.filter(
      (m) => m.organizationId === orgId,
    ).length;
    const invitesBefore = this.#store.invitation.filter(
      (i) => i.organizationId === orgId,
    ).length;
    const orgsBefore = this.#store.organization.filter(
      (o) => o.id === orgId,
    ).length;
    const sessionsBefore = this.#store.session.filter(
      (s) => s.activeOrganizationId === orgId,
    ).length;
    const ssoBefore = this.#store.ssoProvider.filter(
      (p) => p.organizationId === orgId,
    ).length;

    const beforeCount =
      waBefore.links +
      waBefore.codes +
      waBefore.msgs +
      membersBefore +
      invitesBefore +
      orgsBefore +
      sessionsBefore +
      ssoBefore;

    // 1. Unlink all WhatsApp numbers, codes, and processed messages for orgId
    this.ctx.storage.sql.exec(`DELETE FROM _wa_links WHERE org_id = ?`, orgId);
    this.ctx.storage.sql.exec(
      `DELETE FROM _wa_link_codes WHERE org_id = ?`,
      orgId,
    );
    this.ctx.storage.sql.exec(
      `DELETE FROM _wa_processed_messages WHERE org_id = ?`,
      orgId,
    );

    // 2. Remove org memberships, invitations, org record, SSO providers, and revoke active sessions for orgId
    this.#store.member = this.#store.member.filter(
      (m) => m.organizationId !== orgId,
    );
    this.#store.invitation = this.#store.invitation.filter(
      (i) => i.organizationId !== orgId,
    );
    this.#store.organization = this.#store.organization.filter(
      (o) => o.id !== orgId,
    );
    this.#store.session = this.#store.session.filter(
      (s) => s.activeOrganizationId !== orgId,
    );
    this.#store.ssoProvider = this.#store.ssoProvider.filter(
      (p) => p.organizationId !== orgId,
    );
    this.#persistStore();

    const waAfter = countWa();
    const afterCount =
      waAfter.links +
      waAfter.codes +
      waAfter.msgs +
      this.#store.member.filter((m) => m.organizationId === orgId).length +
      this.#store.invitation.filter((i) => i.organizationId === orgId).length +
      this.#store.organization.filter((o) => o.id === orgId).length +
      this.#store.session.filter((s) => s.activeOrganizationId === orgId)
        .length +
      this.#store.ssoProvider.filter((p) => p.organizationId === orgId).length;

    return Response.json({
      orgId,
      whatsappUnlinkedCount: waBefore.links - waAfter.links,
      beforeCount,
      deletedCount: beforeCount - afterCount,
      afterCount,
    });
  }

  async #handleOrgAccessInventory(request: Request): Promise<Response> {
    const body = z
      .object({ orgId: z.string().min(1) })
      .parse(await request.json());
    const { orgId } = body;

    const members = this.#store.member
      .filter((m) => m.organizationId === orgId)
      .map((m) => ({
        userId: String(m.userId ?? ''),
        role:
          typeof m.role === 'string'
            ? (normalizeOrganizationRole(m.role) ?? m.role)
            : 'viewer',
        ...(m.createdAt instanceof Date
          ? { addedAt: m.createdAt.toISOString() }
          : typeof m.createdAt === 'string'
            ? { addedAt: m.createdAt }
            : {}),
      }));

    const waRows = this.ctx.storage.sql
      .exec<{
        phone_e164: string;
        user_id: string;
        opted_in: number;
        created_at: string;
      }>(
        `SELECT phone_e164, user_id, opted_in, created_at
           FROM _wa_links
          WHERE org_id = ?
          ORDER BY created_at ASC`,
        orgId,
      )
      .toArray();

    const whatsappLinks = waRows.map((w) => ({
      phoneMasked: maskPhoneLast4(w.phone_e164),
      userId: w.user_id,
      optedIn: Number(w.opted_in) === 1,
      createdAt: w.created_at,
    }));

    return Response.json({ orgId, members, whatsappLinks });
  }

  async #handleOrgRetentionPurge(request: Request): Promise<Response> {
    const body = z
      .object({
        orgId: z.string().min(1),
        nowIso: z.string().datetime().optional(),
      })
      .parse(await request.json());
    const nowIso = body.nowIso ?? new Date().toISOString();
    const codeCutoffMs = Date.parse(
      subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.whatsapp_link_codes_expired.days,
      ),
    );
    const msgCutoffIso = subtractDaysIso(
      nowIso,
      RETENTION_POLICY_BY_CLASS.whatsapp_processed_messages.days,
    );

    const codesBefore = Number(
      this.ctx.storage.sql
        .exec<{ c: number }>(
          `SELECT COUNT(*) AS c FROM _wa_link_codes WHERE org_id = ? AND expires_at_ms <= ?`,
          body.orgId,
          codeCutoffMs,
        )
        .toArray()[0]?.c ?? 0,
    );
    this.ctx.storage.sql.exec(
      `DELETE FROM _wa_link_codes WHERE org_id = ? AND expires_at_ms <= ?`,
      body.orgId,
      codeCutoffMs,
    );

    const msgsBefore = Number(
      this.ctx.storage.sql
        .exec<{ c: number }>(
          `SELECT COUNT(*) AS c FROM _wa_processed_messages WHERE org_id = ? AND processed_at <= ?`,
          body.orgId,
          msgCutoffIso,
        )
        .toArray()[0]?.c ?? 0,
    );
    this.ctx.storage.sql.exec(
      `DELETE FROM _wa_processed_messages WHERE org_id = ? AND processed_at <= ?`,
      body.orgId,
      msgCutoffIso,
    );

    return Response.json({
      orgId: body.orgId,
      deletedCounts: {
        whatsapp_link_codes_expired: codesBefore,
        whatsapp_processed_messages: msgsBefore,
      },
    });
  }

  async #checkConnectorAccessForOrg(
    orgId: string,
    userId: string,
    role: OrganizationRole,
    stage: 'oauth_authorize' | 'mcp_bearer',
  ): Promise<{ readonly allowed: true } | { readonly allowed: false; readonly reason: string }> {
    let policy: ConnectorAccessPolicy = DEFAULT_CONNECTOR_ACCESS_POLICY;
    if (this.env.ORG_PROCESS_STORE) {
      try {
        const stub = this.env.ORG_PROCESS_STORE.get(
          this.env.ORG_PROCESS_STORE.idFromName(`company:${orgId}:process-store`),
        );
        const res = await stub.fetch(
          `https://ledger-desk.internal/internal/skills/connector-access?orgId=${encodeURIComponent(orgId)}`,
          { method: 'GET' },
        );
        if (res.ok) {
          const data = (await res.json()) as Partial<ConnectorAccessPolicy>;
          policy = {
            allowedRoles: Array.isArray(data.allowedRoles)
              ? data.allowedRoles
              : DEFAULT_CONNECTOR_ACCESS_POLICY.allowedRoles,
            allowedUserIds: Array.isArray(data.allowedUserIds)
              ? data.allowedUserIds
              : [],
            blockedUserIds: Array.isArray(data.blockedUserIds)
              ? data.blockedUserIds
              : [],
          };
        }
      } catch {
        // Fail closed to least-privilege default `['owner']`
        policy = DEFAULT_CONNECTOR_ACCESS_POLICY;
      }
    }

    const decision = evaluateConnectorAccess(policy, { userId, role });
    if (!decision.allowed) {
      await this.#appendOrgSecurityAudit(orgId, {
        actorUserId: userId,
        actorRole: role,
        action: 'connector_signin_denied',
        targetType: 'mcp_connector',
        targetId: stage,
        outcome: 'denied',
        summary: `MCP connector access denied at ${stage} for role ${role}`,
        metadata: { stage, role },
      });
    }
    return decision;
  }

  #mapSharedSkillRow(row: {
    skill_version_id: string;
    skill_name: string;
    version: number;
    status: 'draft' | 'approved' | 'superseded';
    ksor_build_id: string;
    ksor_version: string;
    summary: string;
    content_markdown: string;
    content_sha256: string;
    content_bytes: number;
    created_by_user_id: string;
    created_at: string;
    approved_by_user_id: string | null;
    approved_by_role: 'reviewer' | null;
    approved_at: string | null;
    approval_note: string | null;
  }): SharedSkillVersionRecord {
    return {
      skillVersionId: row.skill_version_id,
      skillName: SHARED_SKILL_NAME,
      version: Number(row.version),
      status: row.status,
      ksorBuildId: row.ksor_build_id,
      ksorVersion: row.ksor_version,
      summary: row.summary,
      contentMarkdown: row.content_markdown,
      contentSha256: row.content_sha256,
      contentBytes: Number(row.content_bytes),
      createdByUserId: row.created_by_user_id,
      createdAt: row.created_at,
      approvedByUserId: row.approved_by_user_id,
      approvedByRole: row.approved_by_role,
      approvedAt: row.approved_at,
      approvalNote: row.approval_note,
    };
  }

  #handleListSharedSkills(): Response {
    const rows = this.ctx.storage.sql
      .exec<{
        skill_version_id: string;
        skill_name: string;
        version: number;
        status: 'draft' | 'approved' | 'superseded';
        ksor_build_id: string;
        ksor_version: string;
        summary: string;
        content_markdown: string;
        content_sha256: string;
        content_bytes: number;
        created_by_user_id: string;
        created_at: string;
        approved_by_user_id: string | null;
        approved_by_role: 'reviewer' | null;
        approved_at: string | null;
        approval_note: string | null;
      }>(
        `SELECT * FROM _step39_shared_skill_versions ORDER BY version DESC`,
      )
      .toArray();
    const versions = rows.map((r) => this.#mapSharedSkillRow(r));
    const activeVersion = versions.find((v) => v.status === 'approved') ?? null;
    const ksorBuildMatched =
      activeVersion !== null && activeVersion.ksorBuildId === KSOR_BUILD_ID;
    return Response.json({
      skillName: SHARED_SKILL_NAME,
      currentKsorBuildId: KSOR_BUILD_ID,
      ksorBuildMatched,
      activeVersion,
      versions,
    });
  }

  #handleGetActiveSharedSkill(): Response {
    const row = this.ctx.storage.sql
      .exec<{
        skill_version_id: string;
        skill_name: string;
        version: number;
        status: 'draft' | 'approved' | 'superseded';
        ksor_build_id: string;
        ksor_version: string;
        summary: string;
        content_markdown: string;
        content_sha256: string;
        content_bytes: number;
        created_by_user_id: string;
        created_at: string;
        approved_by_user_id: string | null;
        approved_by_role: 'reviewer' | null;
        approved_at: string | null;
        approval_note: string | null;
      }>(
        `SELECT * FROM _step39_shared_skill_versions
          WHERE status = 'approved'
          ORDER BY version DESC
          LIMIT 1`,
      )
      .toArray()[0];
    return Response.json({
      activeVersion: row ? this.#mapSharedSkillRow(row) : null,
      currentKsorBuildId: KSOR_BUILD_ID,
    });
  }

  async #handleCreateSharedSkillDraft(request: Request): Promise<Response> {
    const body = (await request.json()) as {
      orgId: string;
      actorUserId: string;
      actorRole: OrganizationRole;
      actorEmail?: string;
      summary: unknown;
    };
    if (
      body.actorRole !== 'reviewer' ||
      !this.#isVerifiedReviewerEmail(body.actorEmail)
    ) {
      return Response.json(
        {
          error:
            'Forbidden: only platform-verified ACCA reviewers (human:expert) may draft shared skills.',
        },
        { status: 403 },
      );
    }
    const parsed = CreateSharedSkillDraftSchema.safeParse({
      summary: body.summary,
    });
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid shared skill draft.' },
        { status: 400 },
      );
    }

    const maxRow = this.ctx.storage.sql
      .exec<{ max_ver: number | null }>(
        `SELECT MAX(version) AS max_ver FROM _step39_shared_skill_versions`,
      )
      .toArray()[0];
    const nextVersion = Number(maxRow?.max_ver ?? 0) + 1;
    const rendered = await renderSharedMonthlyCloseSkillMarkdown({
      version: nextVersion,
      summary: parsed.data.summary,
    });
    const nowIso = new Date().toISOString();
    const skillVersionId = `shv_${crypto.randomUUID()}`;

    this.ctx.storage.sql.exec(
      `INSERT INTO _step39_shared_skill_versions (
         skill_version_id, skill_name, version, status,
         ksor_build_id, ksor_version, summary,
         content_markdown, content_sha256, content_bytes,
         created_by_user_id, created_at
       ) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?)`,
      skillVersionId,
      SHARED_SKILL_NAME,
      nextVersion,
      rendered.ksorBuildId,
      rendered.ksorVersion,
      parsed.data.summary,
      rendered.markdown,
      rendered.contentSha256,
      rendered.contentBytes,
      body.actorUserId,
      nowIso,
    );

    await this.#appendOrgSecurityAudit(body.orgId, {
      actorUserId: body.actorUserId,
      actorRole: 'reviewer',
      action: 'skill_draft_created',
      targetType: 'shared_skill',
      targetId: `v${nextVersion}`,
      outcome: 'completed',
      summary: `Verified ACCA reviewer drafted shared skill ${SHARED_SKILL_NAME} v${nextVersion}`,
      metadata: {
        skillName: SHARED_SKILL_NAME,
        version: nextVersion,
        ksorBuildId: rendered.ksorBuildId,
      },
    });

    return Response.json(
      {
        skillVersionId,
        skillName: SHARED_SKILL_NAME,
        version: nextVersion,
        status: 'draft',
        ksorBuildId: rendered.ksorBuildId,
        ksorVersion: rendered.ksorVersion,
        contentSha256: rendered.contentSha256,
        contentBytes: rendered.contentBytes,
        createdAt: nowIso,
      },
      { status: 201 },
    );
  }

  async #handleApproveSharedSkill(request: Request): Promise<Response> {
    const body = (await request.json()) as {
      orgId: string;
      actorUserId: string;
      actorRole: OrganizationRole;
      actorEmail?: string;
      version: number;
      approvalNote: unknown;
    };
    if (
      body.actorRole !== 'reviewer' ||
      !this.#isVerifiedReviewerEmail(body.actorEmail)
    ) {
      return Response.json(
        {
          error:
            'Forbidden: only platform-verified ACCA reviewers (human:expert) may approve shared skills.',
        },
        { status: 403 },
      );
    }
    const parsed = ApproveSkillVersionSchema.safeParse({
      approvalNote: body.approvalNote,
    });
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid approval note.' },
        { status: 400 },
      );
    }

    const target = this.ctx.storage.sql
      .exec<{
        skill_version_id: string;
        ksor_build_id: string;
        content_sha256: string;
        content_bytes: number;
      }>(
        `SELECT skill_version_id, ksor_build_id, content_sha256, content_bytes
           FROM _step39_shared_skill_versions
          WHERE version = ?`,
        body.version,
      )
      .toArray()[0];

    if (!target) {
      return Response.json(
        { error: `Shared skill version ${body.version} not found.` },
        { status: 404 },
      );
    }

    const nowIso = new Date().toISOString();
    this.ctx.storage.sql.exec(
      `UPDATE _step39_shared_skill_versions
          SET status = 'superseded'
        WHERE status = 'approved' AND version <> ?`,
      body.version,
    );
    this.ctx.storage.sql.exec(
      `UPDATE _step39_shared_skill_versions
          SET status = 'approved',
              approved_by_user_id = ?,
              approved_by_role = 'reviewer',
              approved_at = ?,
              approval_note = ?
        WHERE version = ?`,
      body.actorUserId,
      nowIso,
      parsed.data.approvalNote,
      body.version,
    );

    await this.#appendOrgSecurityAudit(body.orgId, {
      actorUserId: body.actorUserId,
      actorRole: 'reviewer',
      action: 'skill_version_approved',
      targetType: 'shared_skill',
      targetId: `v${body.version}`,
      outcome: 'completed',
      summary: `Verified ACCA reviewer approved shared skill ${SHARED_SKILL_NAME} v${body.version}`,
      metadata: {
        skillName: SHARED_SKILL_NAME,
        version: body.version,
        ksorBuildId: target.ksor_build_id,
        contentSha256: target.content_sha256,
      },
    });

    return Response.json({
      skillVersionId: target.skill_version_id,
      skillName: SHARED_SKILL_NAME,
      version: body.version,
      status: 'approved',
      ksorBuildId: target.ksor_build_id,
      contentSha256: target.content_sha256,
      contentBytes: Number(target.content_bytes),
      approvedByUserId: body.actorUserId,
      approvedByRole: 'reviewer',
      approvedAt: nowIso,
    });
  }

  async #handleListSsoProviders(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const orgId = url.searchParams.get('orgId')?.trim() ?? '';
    if (!orgId) {
      return Response.json({ error: 'orgId query param required.' }, { status: 400 });
    }
    const providers = this.#store.ssoProvider
      .filter((p) => p.organizationId === orgId)
      .map((p) => ({
        id: String(p.id ?? ''),
        providerId: String(p.providerId ?? ''),
        protocol: p.samlConfig ? 'saml' : 'oidc',
        issuer: String(p.issuer ?? ''),
        domain: String(p.domain ?? ''),
        organizationId: String(p.organizationId ?? ''),
        domainVerified: Boolean(p.domainVerified),
      }));
    return Response.json({ orgId, providers });
  }

  async #handleRegisterSsoProvider(request: Request): Promise<Response> {
    const raw = (await request.json()) as Record<string, unknown>;
    const organizationId =
      typeof raw.organizationId === 'string' ? raw.organizationId.trim() : '';
    const actorUserId =
      typeof raw.actorUserId === 'string' ? raw.actorUserId.trim() : '';
    const parsed = RegisterSsoProviderRequestSchema.safeParse({
      providerId: raw.providerId,
      protocol: raw.protocol,
      issuer: raw.issuer,
      domain: raw.domain,
      ...(raw.oidcConfig !== undefined ? { oidcConfig: raw.oidcConfig } : {}),
      ...(raw.samlConfig !== undefined ? { samlConfig: raw.samlConfig } : {}),
    });
    if (!parsed.success) {
      return Response.json(
        {
          error: 'Invalid SSO provider payload.',
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const existingSummaries = this.#store.ssoProvider.map((p) => ({
      providerId: String(p.providerId ?? ''),
      organizationId: String(p.organizationId ?? ''),
      domain: String(p.domain ?? ''),
    }));

    const check = validateSsoProviderRegistration({
      organizationId,
      providerId: parsed.data.providerId,
      protocol: parsed.data.protocol,
      issuer: parsed.data.issuer,
      domain: parsed.data.domain,
      oidcConfig: parsed.data.oidcConfig,
      samlConfig: parsed.data.samlConfig,
      existingProviders: existingSummaries,
    });
    if (!check.ok) {
      return Response.json(
        { error: check.reason, code: check.code },
        { status: check.status },
      );
    }

    const now = new Date();
    const id = `ssop_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const verificationToken = await buildSsoDomainVerificationToken({
      organizationId,
      providerId: parsed.data.providerId,
      domain: check.normalizedDomain,
      secret: requireRuntimeSecret(this.env, 'BETTER_AUTH_SECRET'),
    });
    const record: Record<string, unknown> = {
      id,
      providerId: parsed.data.providerId,
      issuer: parsed.data.issuer,
      domain: check.normalizedDomain,
      organizationId,
      userId: actorUserId,
      domainVerified: false,
      verificationToken,
      oidcConfig: parsed.data.oidcConfig
        ? JSON.stringify({
            issuer: parsed.data.issuer,
            pkce: true,
            ...parsed.data.oidcConfig,
          })
        : null,
      samlConfig: parsed.data.samlConfig
        ? JSON.stringify({
            issuer: parsed.data.issuer,
            ...parsed.data.samlConfig,
          })
        : null,
      createdAt: now,
      updatedAt: now,
    };

    // Upsert strictly within the caller's own organization
    this.#store.ssoProvider = this.#store.ssoProvider.filter(
      (p) =>
        !(
          p.providerId === parsed.data.providerId &&
          p.organizationId === organizationId
        ),
    );
    this.#store.ssoProvider.push(record);
    this.#persistStore();

    await this.#appendOrgSecurityAudit(organizationId, {
      actorUserId: actorUserId || 'system:sso',
      actorRole: 'owner',
      action: 'admin_action',
      targetType: 'sso_provider',
      targetId: parsed.data.providerId,
      outcome: 'completed',
      summary: `Owner registered ${parsed.data.protocol.toUpperCase()} SSO provider for domain ${check.normalizedDomain} (pending DNS TXT verification)`,
      metadata: {
        providerId: parsed.data.providerId,
        protocol: parsed.data.protocol,
        domain: check.normalizedDomain,
        domainVerified: false,
      },
    });

    return Response.json(
      {
        id,
        providerId: parsed.data.providerId,
        protocol: parsed.data.protocol,
        issuer: parsed.data.issuer,
        domain: check.normalizedDomain,
        organizationId,
        domainVerified: false,
        verificationToken,
        verificationTxtRecord: {
          host: `_ledger-desk-sso.${check.normalizedDomain}`,
          value: verificationToken,
        },
      },
      { status: 201 },
    );
  }

  async #handleVerifySsoDomain(request: Request): Promise<Response> {
    const raw = (await request.json()) as Record<string, unknown>;
    const organizationId =
      typeof raw.organizationId === 'string' ? raw.organizationId.trim() : '';
    const actorUserId =
      typeof raw.actorUserId === 'string' ? raw.actorUserId.trim() : '';
    const providerId =
      typeof raw.providerId === 'string' ? raw.providerId.trim() : '';
    const parsed = VerifySsoDomainRequestSchema.safeParse({
      verificationToken: raw.verificationToken,
    });
    if (!organizationId || !providerId || !parsed.success) {
      return Response.json(
        { error: 'Invalid SSO domain verification request.' },
        { status: 400 },
      );
    }

    const provider = this.#store.ssoProvider.find(
      (p) =>
        String(p.providerId ?? '') === providerId &&
        String(p.organizationId ?? '') === organizationId,
    );
    if (!provider) {
      return Response.json(
        {
          error: 'SSO provider not found for this organization.',
          code: 'SSO_PROVIDER_NOT_FOUND',
        },
        { status: 404 },
      );
    }

    const expectedToken =
      typeof provider.verificationToken === 'string'
        ? provider.verificationToken
        : '';
    if (
      !expectedToken ||
      !timingSafeSecretEqual(parsed.data.verificationToken, expectedToken)
    ) {
      return Response.json(
        {
          error: 'Forbidden: DNS TXT verification token mismatch.',
          code: 'SSO_VERIFICATION_TOKEN_MISMATCH',
        },
        { status: 403 },
      );
    }

    provider.domainVerified = true;
    provider.updatedAt = new Date();
    this.#persistStore();

    const domain = normalizeSsoDomain(String(provider.domain ?? ''));
    await this.#appendOrgSecurityAudit(organizationId, {
      actorUserId: actorUserId || 'system:sso',
      actorRole: 'owner',
      action: 'admin_action',
      targetType: 'sso_provider',
      targetId: providerId,
      outcome: 'completed',
      summary: `Owner verified DNS TXT ownership for SSO domain ${domain}`,
      metadata: {
        providerId,
        domain,
        domainVerified: true,
      },
    });

    return Response.json({
      providerId,
      organizationId,
      domain,
      domainVerified: true,
    });
  }

  async #issueSyntheticBetterAuthSession(params: {
    readonly email: string;
    readonly name: string;
    readonly organizationId: string;
    readonly role: OrganizationRole;
  }): Promise<{ readonly userId: string; readonly setCookieHeaders: string[] }> {
    const email = params.email.trim().toLowerCase();
    const secret = requireRuntimeSecret(this.env, 'BETTER_AUTH_SECRET');
    const derivedPassword = `BaSso!${(await sha256Hex(new TextEncoder().encode(`derived:${secret}:${email}`))).slice(0, 24)}`;

    const existingUser = this.#store.user.find(
      (u) => String(u.email ?? '').toLowerCase() === email,
    );

    let authRes: Response;
    if (!existingUser) {
      authRes = await this.#auth.handler(
        new Request('https://ledger-desk.test/api/auth/sign-up/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://ledger-desk.test',
          },
          body: JSON.stringify({
            email,
            password: derivedPassword,
            name: params.name,
          }),
        }),
      );
    } else {
      authRes = await this.#auth.handler(
        new Request('https://ledger-desk.test/api/auth/sign-in/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://ledger-desk.test',
          },
          body: JSON.stringify({
            email,
            password: derivedPassword,
          }),
        }),
      );
    }

    if (!authRes.ok) {
      throw new Error(`Better Auth synthetic session issuance failed (${authRes.status}).`);
    }

    const userRow = this.#store.user.find(
      (u) => String(u.email ?? '').toLowerCase() === email,
    );
    if (!userRow || typeof userRow.id !== 'string') {
      throw new Error('User row missing after Better Auth sign-in/sign-up.');
    }
    const userId = userRow.id;

    // Bind membership strictly to params.organizationId with exact role
    const existingMember = this.#store.member.find(
      (m) => m.organizationId === params.organizationId && m.userId === userId,
    );
    if (!existingMember) {
      this.#store.member.push({
        id: `mem_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        organizationId: params.organizationId,
        userId,
        role: params.role,
        createdAt: new Date(),
      });
    } else if (existingMember.role !== params.role) {
      existingMember.role = params.role;
    }

    // Bind the latest session for this user strictly to params.organizationId
    for (let i = this.#store.session.length - 1; i >= 0; i--) {
      const s = this.#store.session[i];
      if (s && s.userId === userId) {
        s.activeOrganizationId = params.organizationId;
        break;
      }
    }
    this.#persistStore();

    const setCookieHeaders: string[] = [];
    const maybeGetSetCookie = (
      authRes.headers as Headers & { getSetCookie?: () => string[] }
    ).getSetCookie;
    if (typeof maybeGetSetCookie === 'function') {
      setCookieHeaders.push(...maybeGetSetCookie.call(authRes.headers));
    } else {
      const single = authRes.headers.get('set-cookie');
      if (single) setCookieHeaders.push(single);
    }

    return { userId, setCookieHeaders };
  }

  async #handleSsoCallback(request: Request): Promise<Response> {
    const raw = await request.json().catch(() => null);
    const parsed = SsoCallbackRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid SSO callback payload.', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const provider = this.#store.ssoProvider.find(
      (p) => String(p.providerId ?? '') === parsed.data.providerId,
    );
    if (!provider) {
      return Response.json(
        { error: 'Unknown SSO provider.', code: 'SSO_PROVIDER_NOT_FOUND' },
        { status: 404 },
      );
    }

    const providerProtocol = provider.samlConfig ? 'saml' : 'oidc';
    if (providerProtocol !== parsed.data.protocol) {
      return Response.json(
        {
          error: `SSO protocol mismatch: provider expects ${providerProtocol}.`,
          code: 'SSO_PROTOCOL_MISMATCH',
        },
        { status: 403 },
      );
    }

    const providerOrgId = String(provider.organizationId ?? '');
    const providerDomain = normalizeSsoDomain(String(provider.domain ?? ''));

    // Step 47 Phase 3 Option C: refuse SSO logins until DNS TXT ownership is verified
    const domainVerifiedCheck = assertSsoDomainVerified({
      domainVerified: Boolean(provider.domainVerified),
      domain: providerDomain,
      providerId: parsed.data.providerId,
    });
    if (!domainVerifiedCheck.allowed) {
      return Response.json(
        { error: domainVerifiedCheck.reason, code: domainVerifiedCheck.code },
        { status: domainVerifiedCheck.status },
      );
    }

    const targetOrgId = parsed.data.targetOrganizationId ?? providerOrgId;

    const orgBoundary = assertSsoUserMatchesProviderOrg({
      userEmail: parsed.data.email,
      providerDomain,
      providerOrganizationId: providerOrgId,
      targetOrganizationId: targetOrgId,
    });
    if (!orgBoundary.allowed) {
      return Response.json(
        { error: orgBoundary.reason, code: orgBoundary.code },
        { status: 403 },
      );
    }

    const roleCheck = resolveSsoProvisionedRole({
      claimedRole: parsed.data.claimedRole,
      isVerifiedAccaReviewer: this.#isVerifiedReviewerEmail(parsed.data.email),
    });
    if (!roleCheck.allowed) {
      return Response.json(
        { error: roleCheck.reason, code: roleCheck.code },
        { status: 403 },
      );
    }

    const { userId, setCookieHeaders } =
      await this.#issueSyntheticBetterAuthSession({
        email: parsed.data.email,
        name: parsed.data.name,
        organizationId: providerOrgId,
        role: roleCheck.role,
      });

    await this.#appendOrgSecurityAudit(providerOrgId, {
      actorUserId: userId,
      actorRole: roleCheck.role,
      action: 'sign_in',
      targetType: 'sso_provider',
      targetId: parsed.data.providerId,
      outcome: 'completed',
      summary: `User authenticated via ${providerProtocol.toUpperCase()} SSO provider and joined org as ${roleCheck.role}`,
      metadata: {
        providerId: parsed.data.providerId,
        protocol: providerProtocol,
        role: roleCheck.role,
      },
    });

    const headers = new Headers({ 'content-type': 'application/json' });
    for (const cookie of setCookieHeaders) {
      headers.append('set-cookie', cookie);
    }
    return new Response(
      JSON.stringify({
        userId,
        organizationId: providerOrgId,
        role: roleCheck.role,
        providerId: parsed.data.providerId,
        protocol: providerProtocol,
      }),
      { status: 200, headers },
    );
  }

  async #handleSandboxSession(request: Request): Promise<Response> {
    const body = z
      .object({
        role: z.enum(['owner', 'viewer']).default('owner'),
      })
      .parse(await request.json());

    // Ensure synthetic sandbox organization exists strictly as `org_ledger_desk_sandbox`
    if (
      !this.#store.organization.some((o) => o.id === SANDBOX_TENANT_ORG_ID)
    ) {
      this.#store.organization.push({
        id: SANDBOX_TENANT_ORG_ID,
        name: SANDBOX_COMPANY_NAME,
        slug: 'ledger-desk-sandbox',
        createdAt: new Date(),
        metadata: JSON.stringify({ tenantKind: 'sandbox', syntheticOnly: true }),
      });
      this.#persistStore();
    }

    const email =
      body.role === 'owner'
        ? SANDBOX_DEMO_OWNER_EMAIL
        : SANDBOX_DEMO_VIEWER_EMAIL;
    const name =
      body.role === 'owner' ? 'Sandbox Demo Owner' : 'Sandbox Demo Viewer';

    const { userId, setCookieHeaders } =
      await this.#issueSyntheticBetterAuthSession({
        email,
        name,
        organizationId: SANDBOX_TENANT_ORG_ID,
        role: body.role,
      });

    const headers = new Headers({ 'content-type': 'application/json' });
    for (const cookie of setCookieHeaders) {
      headers.append('set-cookie', cookie);
    }
    return new Response(
      JSON.stringify({
        orgId: SANDBOX_TENANT_ORG_ID,
        userId,
        role: body.role,
        syntheticOnly: true,
      }),
      { status: 200, headers },
    );
  }
}
