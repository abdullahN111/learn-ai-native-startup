/**
 * Better Auth + Organization Plugin + MCP OAuth 2.1 Configuration (Steps 20 & 21).
 *
 * Shared configuration factory used identically by:
 * - Neon Postgres (`pg.Pool` / Hyperdrive) in production and live Neon dev contract tests
 * - Durable Object SQLite-persisted `AuthDoorDO` in Cloudflare Workers local dev / Vitest pool
 *
 * Roles:
 * - owner:    shop owner (full organization management, invite/remove members)
 * - reviewer: NDA-bound ACCA human:expert (organization-level admin denied; close sign-off in roles.ts)
 * - viewer:   shop manager/staff (strictly read-only; organization-level admin denied)
 */

import { betterAuth } from 'better-auth';
import { jwt, twoFactor } from 'better-auth/plugins';
import { organization } from 'better-auth/plugins/organization';
import { createAccessControl } from 'better-auth/plugins/access';
import {
  defaultStatements,
  ownerAc,
} from 'better-auth/plugins/organization/access';
import { mcp } from '@better-auth/mcp';
import { sso } from '@better-auth/sso';
import type { Pool as PgPool } from 'pg';

export const DEFAULT_DEV_BETTER_AUTH_SECRET =
  'ledger-desk-step20-local-dev-better-auth-secret-32bytes-minimum';

export const TRUSTED_ORIGINS = [
  'https://ledger-desk.test',
  'https://ledger-desk.local',
  'https://claude.ai',
  'https://chatgpt.com',
  'https://chat.openai.com',
  'http://localhost:8787',
  'http://127.0.0.1:8787',
  'http://localhost:8798',
  'http://127.0.0.1:8798',
  'http://localhost:8799',
  'http://127.0.0.1:8799',
  'http://localhost:6274',
  'http://127.0.0.1:6274',
] as const;

const ac = createAccessControl(defaultStatements);

const ownerRole = ac.newRole(ownerAc.statements);
const reviewerRole = ac.newRole({});
const viewerRole = ac.newRole({});

export const LEDGER_DESK_BETTER_AUTH_ROLES = {
  owner: ownerRole,
  reviewer: reviewerRole,
  viewer: viewerRole,
} as const;

export interface BetterAuthMemoryStore {
  user: Record<string, unknown>[];
  session: Record<string, unknown>[];
  account: Record<string, unknown>[];
  verification: Record<string, unknown>[];
  organization: Record<string, unknown>[];
  member: Record<string, unknown>[];
  invitation: Record<string, unknown>[];
  jwks: Record<string, unknown>[];
  oauthClient: Record<string, unknown>[];
  oauthResource: Record<string, unknown>[];
  oauthClientResource: Record<string, unknown>[];
  oauthRefreshToken: Record<string, unknown>[];
  oauthAccessToken: Record<string, unknown>[];
  oauthConsent: Record<string, unknown>[];
  oauthClientAssertion: Record<string, unknown>[];
  ssoProvider: Record<string, unknown>[];
  twoFactor: Record<string, unknown>[];
  [key: string]: Record<string, unknown>[];
}

export function createEmptyAuthStore(): BetterAuthMemoryStore {
  return {
    user: [],
    session: [],
    account: [],
    verification: [],
    organization: [],
    member: [],
    invitation: [],
    jwks: [],
    oauthClient: [],
    oauthResource: [],
    oauthClientResource: [],
    oauthRefreshToken: [],
    oauthAccessToken: [],
    oauthConsent: [],
    oauthClientAssertion: [],
    ssoProvider: [],
    twoFactor: [],
  };
}

/**
 * Step 49 (`REM-04`): Role & Auth-Method MFA Policy Guard.
 * Enforces TOTP MFA strictly on local password-based `owner` accounts when enabled,
 * so enterprise OIDC/SAML SSO users (whose IdP enforces MFA) are never blocked.
 */
export function shouldEnforcePasswordOwnerMfa(input: {
  readonly authMethod: 'password' | 'sso';
  readonly role: string;
  readonly twoFactorEnabled: boolean;
}): boolean {
  return (
    input.authMethod === 'password' &&
    input.role === 'owner' &&
    input.twoFactorEnabled === true
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Hardware-accelerated Web Crypto PBKDF2-SHA256 password hashing (100k iterations).
 * Runs natively in both Cloudflare Workers (`workerd`) and Node 24 without hitting
 * Workers CPU-time limits caused by pure-JS scrypt.
 */
async function hashPasswordWebCrypto(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(derived))}`;
}

async function verifyPasswordWebCrypto(input: {
  hash: string;
  password: string;
}): Promise<boolean> {
  const parts = input.hash.split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2' || !parts[1] || !parts[2]) {
    return false;
  }
  const salt = hexToBytes(parts[1]);
  const expected = hexToBytes(parts[2]);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(input.password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations: 100_000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256,
    ),
  );
  if (derived.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < derived.length; i++) {
    diff |= derived[i]! ^ expected[i]!;
  }
  return diff === 0;
}

export interface CreateLedgerDeskAuthOptions {
  readonly database: PgPool | BetterAuthMemoryStore;
  readonly secret?: string;
  readonly baseURL?: string;
  readonly mcpResource?: string;
}

export async function createLedgerDeskAuth(
  options: CreateLedgerDeskAuthOptions,
) {
  const isMemoryStore =
    typeof (options.database as PgPool).query !== 'function';
  let dbOption: unknown;
  if (isMemoryStore) {
    // Dynamic import avoids esbuild/wrangler lazy-init bug when @better-auth/memory-adapter
    // is also dynamically imported inside better-auth itself.
    const { memoryAdapter } = await import('better-auth/adapters/memory');
    dbOption = memoryAdapter(options.database as BetterAuthMemoryStore);
  } else {
    dbOption = options.database as PgPool;
  }

  const canonicalResource =
    options.mcpResource?.trim() ||
    (options.baseURL
      ? `${options.baseURL.replace(/\/$/, '')}/mcp`
      : 'https://ledger-desk.test/mcp');

  const resolvedSecret = options.secret?.trim() ?? '';
  if (resolvedSecret.length < 32) {
    throw new Error(
      'BETTER_AUTH_SECRET must be at least 32 characters (fail-closed; no hardcoded fallback secret in production).',
    );
  }

  return betterAuth({
    secret: resolvedSecret,
    baseURL: options.baseURL ?? {
      allowedHosts: [
        'ledger-desk.test',
        'ledger-desk.local',
        'localhost:*',
        '127.0.0.1:*',
      ],
      protocol: 'auto',
      fallback: 'https://ledger-desk.test',
    },
    trustedOrigins: [...TRUSTED_ORIGINS],
    database: dbOption as PgPool,
    emailAndPassword: {
      enabled: true,
      password: {
        hash: hashPasswordWebCrypto,
        verify: verifyPasswordWebCrypto,
      },
    },
    plugins: [
      organization({
        ac,
        roles: LEDGER_DESK_BETTER_AUTH_ROLES,
        creatorRole: 'owner',
        allowUserToCreateOrganization: true,
        sendInvitationEmail: async () => {
          // Local / synthetic dev: invitations are accepted via API/app without sending real emails.
        },
      }),
      sso({
        domainVerification: {
          enabled: true,
        },
        organizationProvisioning: {
          disabled: false,
          defaultRole: 'viewer' as unknown as 'member',
          getRole: async () => 'viewer' as unknown as 'member',
        },
      }),
      twoFactor({
        issuer: 'Ledger Desk',
        totpOptions: {
          digits: 6,
          period: 30,
        },
      }),
      jwt(),
      mcp({
        loginPage: '/login',
        consentPage: '/consent',
        resource: canonicalResource,
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        scopes: ['openid', 'profile', 'email', 'offline_access', 'mcp:tools'],
        postLogin: {
          page: '/login',
          shouldRedirect: ({ session }) =>
            !(session as { activeOrganizationId?: string | null })
              .activeOrganizationId,
          consentReferenceId: ({ session }) =>
            (session as { activeOrganizationId?: string | null })
              .activeOrganizationId ?? undefined,
        },
        customAccessTokenClaims: ({ referenceId }) =>
          referenceId ? { org_id: referenceId } : {},
      }),
    ],
  });
}

export type LedgerDeskAuthInstance = Awaited<
  ReturnType<typeof createLedgerDeskAuth>
>;
