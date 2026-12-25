/**
 * Step 29: Company API Keys, Scope Validation & Dedicated `ApiKeyDirectoryDO` (`src/api/api-keys.ts`).
 *
 * Security & DEBT-07 non-regression rails:
 * - Keys are generated with Web Crypto randomness (`ld_live_<40 hex>`), shown ONCE,
 *   and persisted ONLY as Web Crypto `SHA-256` hex digests (`key_hash`).
 * - Stored in a dedicated `ApiKeyDirectoryDO` — NEVER stuffed into `AuthDoorDO`'s `_ba_snapshot` JSON row.
 * - `owner` may NEVER mint or hold `close:approve` (`SEC-02` parity).
 * - Revocation takes effect immediately (`401 Unauthorized`).
 * - Enforces per-key minute rate limit via `SqliteMinuteRateLimiter` (`DEBT-15` bridge).
 */

import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import {
  OrganizationRoleSchema,
  type OrganizationRole,
} from '../auth/roles.js';
import type { Env } from '../contracts.js';
import {
  SqliteMinuteRateLimiter,
  type RateLimitCheckResult,
} from './rate-limiter.js';

export const ApiKeyScopeSchema = z.enum([
  'books:read',
  'expenses:write',
  'imports:write',
  'closes:manage',
  'reviews:read',
  'closes:halt',
  'keys:manage',
  'webhooks:manage',
]);
export type ApiKeyScope = z.infer<typeof ApiKeyScopeSchema>;

export const ROLE_ALLOWED_API_SCOPES: Readonly<
  Record<OrganizationRole, ReadonlySet<ApiKeyScope>>
> = {
  owner: new Set<ApiKeyScope>([
    'books:read',
    'expenses:write',
    'imports:write',
    'closes:manage',
    'keys:manage',
    'webhooks:manage',
  ]),
  reviewer: new Set<ApiKeyScope>(['books:read', 'reviews:read', 'closes:halt']),
  viewer: new Set<ApiKeyScope>(['books:read']),
};

export const CreateApiKeyRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    role: OrganizationRoleSchema,
    scopes: z.array(z.string().min(1)).min(1).max(16),
    rateLimitPerMinute: z.number().int().min(1).max(120).default(60),
  })
  .strict();
export type CreateApiKeyRequest = z.infer<typeof CreateApiKeyRequestSchema>;

export interface StoredApiKeyMetadata {
  readonly keyId: string;
  readonly orgId: string;
  readonly name: string;
  readonly keyPrefix: string;
  readonly role: OrganizationRole;
  readonly scopes: readonly ApiKeyScope[];
  readonly rateLimitPerMinute: number;
  readonly createdAt: string;
  readonly revokedAt: string | null;
}

export interface VerifiedApiKeyContext {
  readonly keyId: string;
  readonly orgId: string;
  readonly role: OrganizationRole;
  readonly scopes: readonly ApiKeyScope[];
  readonly rateLimit: RateLimitCheckResult;
}

export function validateApiKeyScopesForRole(
  role: OrganizationRole,
  requestedScopes: readonly string[],
):
  | { readonly ok: true; readonly scopes: readonly ApiKeyScope[] }
  | { readonly ok: false; readonly code: 'SCOPE_NOT_ALLOWED_FOR_ROLE'; readonly error: string } {
  const allowed = ROLE_ALLOWED_API_SCOPES[role];
  const unique: ApiKeyScope[] = [];

  for (const raw of requestedScopes) {
    if (raw === 'close:approve') {
      return {
        ok: false,
        code: 'SCOPE_NOT_ALLOWED_FOR_ROLE',
        error: `Forbidden: scope "close:approve" cannot be minted on an API key for role "${role}" (SEC-02 & review-contract.md ACCA human:expert veto).`,
      };
    }
    const parsed = ApiKeyScopeSchema.safeParse(raw);
    if (!parsed.success || !allowed.has(parsed.data)) {
      return {
        ok: false,
        code: 'SCOPE_NOT_ALLOWED_FOR_ROLE',
        error: `Forbidden: scope "${raw}" is not allowed for role "${role}" under platform-policy.md.`,
      };
    }
    if (!unique.includes(parsed.data)) {
      unique.push(parsed.data);
    }
  }
  return { ok: true, scopes: unique };
}

export function assertApiKeyScope(
  keyScopes: readonly ApiKeyScope[] | undefined,
  requiredScope: ApiKeyScope,
): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
  if (!keyScopes) {
    // Session-authenticated user (not an API key): role contract governs
    return { allowed: true };
  }
  if (!keyScopes.includes(requiredScope)) {
    return {
      allowed: false,
      reason: `Forbidden: API key lacks required scope "${requiredScope}".`,
    };
  }
  return { allowed: true };
}

export async function sha256Hex(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(raw),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generatePlaintextApiKey(): {
  readonly apiKey: string;
  readonly keyPrefix: string;
} {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const apiKey = `ld_live_${hex}`;
  const keyPrefix = apiKey.slice(0, 14);
  return { apiKey, keyPrefix };
}

type ApiKeyRow = {
  [key: string]: SqlStorageValue;
  key_id: string;
  org_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  role: string;
  scopes_json: string;
  rate_limit_per_minute: number;
  created_at: string;
  revoked_at: string | null;
};

export class ApiKeyDirectoryDO extends DurableObject<Env> {
  readonly #sql: SqlStorage;
  readonly #limiter: SqliteMinuteRateLimiter;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#sql = ctx.storage.sql;
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _api_keys (
        key_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        scopes_json TEXT NOT NULL,
        rate_limit_per_minute INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        revoked_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_do_api_keys_org
        ON _api_keys(org_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_do_api_keys_hash
        ON _api_keys(key_hash);
    `);
    this.#limiter = new SqliteMinuteRateLimiter(this.#sql);
  }

  #toMetadata(row: ApiKeyRow): StoredApiKeyMetadata {
    const scopes = JSON.parse(row.scopes_json) as ApiKeyScope[];
    return {
      keyId: row.key_id,
      orgId: row.org_id,
      name: row.name,
      keyPrefix: row.key_prefix,
      role: row.role as OrganizationRole,
      scopes,
      rateLimitPerMinute: Number(row.rate_limit_per_minute),
      createdAt: row.created_at,
      revokedAt: row.revoked_at,
    };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // POST /keys/create
    if (url.pathname === '/keys/create' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        name: string;
        role: OrganizationRole;
        scopes: ApiKeyScope[];
        rateLimitPerMinute: number;
      };
      const { apiKey, keyPrefix } = generatePlaintextApiKey();
      const keyHash = await sha256Hex(apiKey);
      const keyId = `key_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const createdAt = new Date().toISOString();

      this.#sql.exec(
        `INSERT INTO _api_keys (key_id, org_id, name, key_prefix, key_hash, role, scopes_json, rate_limit_per_minute, created_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        keyId,
        body.orgId,
        body.name,
        keyPrefix,
        keyHash,
        body.role,
        JSON.stringify(body.scopes),
        body.rateLimitPerMinute,
        createdAt,
      );

      // Plaintext apiKey returned ONCE here; never stored and never returned again
      return Response.json(
        {
          keyId,
          orgId: body.orgId,
          name: body.name,
          keyPrefix,
          role: body.role,
          scopes: body.scopes,
          rateLimitPerMinute: body.rateLimitPerMinute,
          createdAt,
          apiKey,
        },
        { status: 201 },
      );
    }

    // GET /keys/list?orgId=...
    if (url.pathname === '/keys/list' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const rows = this.#sql
        .exec<ApiKeyRow>(
          `SELECT key_id, org_id, name, key_prefix, key_hash, role, scopes_json, rate_limit_per_minute, created_at, revoked_at
             FROM _api_keys
            WHERE org_id = ?
            ORDER BY created_at DESC`,
          orgId,
        )
        .toArray();
      return Response.json({
        keys: rows.map((r) => this.#toMetadata(r)),
      });
    }

    // POST /keys/revoke
    if (url.pathname === '/keys/revoke' && request.method === 'POST') {
      const body = (await request.json()) as { orgId: string; keyId: string };
      const existing = this.#sql
        .exec<ApiKeyRow>(
          `SELECT key_id, org_id, name, key_prefix, key_hash, role, scopes_json, rate_limit_per_minute, created_at, revoked_at
             FROM _api_keys
            WHERE key_id = ? AND org_id = ?`,
          body.keyId,
          body.orgId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json({ error: 'API key not found.' }, { status: 404 });
      }
      const revokedAt = new Date().toISOString();
      this.#sql.exec(
        `UPDATE _api_keys SET revoked_at = ? WHERE key_id = ? AND org_id = ?`,
        revokedAt,
        body.keyId,
        body.orgId,
      );
      return Response.json({ keyId: body.keyId, revoked: true, revokedAt });
    }

    // POST /keys/verify
    if (url.pathname === '/keys/verify' && request.method === 'POST') {
      const body = (await request.json()) as {
        rawKey: string;
        nowMs?: number;
      };
      if (!body.rawKey || !body.rawKey.startsWith('ld_live_')) {
        return Response.json(
          { ok: false, status: 401, error: 'Invalid API key format.' },
          { status: 401 },
        );
      }
      const keyHash = await sha256Hex(body.rawKey);
      const row = this.#sql
        .exec<ApiKeyRow>(
          `SELECT key_id, org_id, name, key_prefix, key_hash, role, scopes_json, rate_limit_per_minute, created_at, revoked_at
             FROM _api_keys
            WHERE key_hash = ?`,
          keyHash,
        )
        .toArray()[0];

      if (!row) {
        return Response.json(
          { ok: false, status: 401, error: 'API key not recognized.' },
          { status: 401 },
        );
      }
      if (row.revoked_at) {
        return Response.json(
          { ok: false, status: 401, error: 'API key has been revoked.' },
          { status: 401 },
        );
      }

      const rate = this.#limiter.consume(
        `org:${row.org_id}:apikey:${row.key_id}`,
        Number(row.rate_limit_per_minute),
        body.nowMs ?? Date.now(),
      );

      if (!rate.allowed) {
        return Response.json(
          {
            ok: false,
            status: 429,
            error: `Rate limit exceeded (${rate.limit} req/min). Retry after ${rate.retryAfterSeconds}s.`,
            rateLimit: rate,
          },
          { status: 429 },
        );
      }

      return Response.json({
        ok: true,
        context: {
          keyId: row.key_id,
          orgId: row.org_id,
          role: row.role as OrganizationRole,
          scopes: JSON.parse(row.scopes_json) as ApiKeyScope[],
          rateLimit: rate,
        } satisfies VerifiedApiKeyContext,
      });
    }

    // POST /keys/purge-org (Step 30: company deletion & verification)
    if (url.pathname === '/keys/purge-org' && request.method === 'POST') {
      const body = (await request.json()) as { orgId: string };
      const countKeys = (): number =>
        Number(
          this.#sql
            .exec<{ c: number }>(
              `SELECT COUNT(*) AS c FROM _api_keys WHERE org_id = ?`,
              body.orgId,
            )
            .toArray()[0]?.c ?? 0,
        );
      const countWindows = (): number =>
        Number(
          this.#sql
            .exec<{ c: number }>(
              `SELECT COUNT(*) AS c FROM _rate_limit_windows WHERE bucket_key LIKE ?`,
              `org:${body.orgId}:%`,
            )
            .toArray()[0]?.c ?? 0,
        );

      const beforeCount = countKeys() + countWindows();
      this.#sql.exec(`DELETE FROM _api_keys WHERE org_id = ?`, body.orgId);
      this.#sql.exec(
        `DELETE FROM _rate_limit_windows WHERE bucket_key LIKE ?`,
        `org:${body.orgId}:%`,
      );
      const afterCount = countKeys() + countWindows();
      return Response.json({
        orgId: body.orgId,
        beforeCount,
        deletedCount: beforeCount - afterCount,
        afterCount,
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}
