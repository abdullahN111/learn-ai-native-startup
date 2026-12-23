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
  DEFAULT_DEV_BETTER_AUTH_SECRET,
  TRUSTED_ORIGINS,
  type BetterAuthMemoryStore,
  type LedgerDeskAuthInstance,
} from './index.js';
import {
  normalizeOrganizationRole,
  type OrganizationRole,
} from './roles.js';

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
        secret:
          env.BETTER_AUTH_SECRET?.trim() || DEFAULT_DEV_BETTER_AUTH_SECRET,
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
    `);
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

    const authReq = new Request(effectiveUrl, {
      method: request.method,
      headers,
      body:
        request.method === 'GET' || request.method === 'HEAD'
          ? null
          : await request.arrayBuffer(),
    });

    const response = await this.#auth.handler(authReq);

    // For trusted MCP clients (Claude, ChatGPT, loopback Inspector) registered via RFC 7591,
    // allow direct PKCE authorization after verified session login so standard MCP flows work cleanly.
    if (
      url.pathname === '/api/auth/oauth2/register' &&
      request.method === 'POST' &&
      response.status < 300
    ) {
      const trustedRedirectHosts = new Set([
        'claude.ai',
        'chatgpt.com',
        'chat.openai.com',
        'localhost',
        '127.0.0.1',
        'ledger-desk.test',
        'ledger-desk.local',
      ]);
      for (const clientRow of this.#store.oauthClient) {
        const uris = Array.isArray(clientRow.redirectUris)
          ? (clientRow.redirectUris as string[])
          : [];
        const allTrusted =
          uris.length > 0 &&
          uris.every((u) => {
            try {
              return trustedRedirectHosts.has(new URL(u).hostname);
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
    return response;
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
    const body = z
      .object({
        orgId: z.string().min(1),
        phoneNumber: z.string().min(1),
        nowMs: z.number().int().positive().optional(),
      })
      .parse(await request.json());

    const phone = normalizePhoneE164(body.phoneNumber);
    const rows = this.ctx.storage.sql
      .exec<{
        org_id: string;
        opted_in: number;
        last_inbound_at_ms: number | null;
      }>(
        `SELECT org_id, opted_in, last_inbound_at_ms FROM _wa_links WHERE phone_e164 = ? AND org_id = ?`,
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
}
