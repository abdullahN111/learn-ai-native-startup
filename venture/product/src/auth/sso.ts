/**
 * Step 47: Enterprise Single Sign-On (OIDC & SAML 2.0) Policy & Guards (`src/auth/sso.ts`).
 *
 * Paired with Better Auth's `@better-auth/sso` plugin (`src/auth/index.ts`):
 * - Links every OIDC / SAML 2.0 provider strictly to ONE organization (`organizationId`).
 * - Prevents cross-org domain hijacking (`409 SSO_DOMAIN_ALREADY_CLAIMED`).
 * - Defaults all SSO-provisioned users strictly to read-only `viewer` (never auto-`owner`).
 * - Preserves `SEC-02`: SSO can NEVER grant `reviewer` unless the user's email is actively
 *   platform-verified in `verified_reviewers` (`SEC_02_UNVERIFIED_REVIEWER_BLOCKED`).
 * - Fails closed on cross-org or cross-domain IdP callbacks (`SSO_ORG_BOUNDARY_DENIED`).
 */

import { z } from 'zod';

export const SSO_DEFAULT_PROVISIONED_ROLE = 'viewer' as const;

const PROVIDER_ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const SsoOidcConfigInputSchema = z
  .object({
    clientId: z.string().trim().min(2).max(256),
    clientSecret: z.string().trim().min(8).max(512),
    authorizationEndpoint: z.string().url().optional(),
    tokenEndpoint: z.string().url().optional(),
    discoveryEndpoint: z.string().url().optional(),
  })
  .strict();

export const SsoSamlConfigInputSchema = z
  .object({
    entryPoint: z.string().url(),
    cert: z.string().trim().min(10).max(16_384),
    callbackUrl: z.string().url().optional(),
    entityId: z.string().trim().min(2).max(256).optional(),
  })
  .strict();

export const RegisterSsoProviderRequestSchema = z
  .object({
    providerId: z.string().trim().regex(PROVIDER_ID_RE),
    protocol: z.enum(['oidc', 'saml']),
    issuer: z.string().url(),
    domain: z.string().trim().min(3).max(253),
    oidcConfig: SsoOidcConfigInputSchema.optional(),
    samlConfig: SsoSamlConfigInputSchema.optional(),
  })
  .strict();
export type RegisterSsoProviderRequest = z.infer<
  typeof RegisterSsoProviderRequestSchema
>;

export const SsoCallbackRequestSchema = z
  .object({
    providerId: z.string().trim().regex(PROVIDER_ID_RE),
    protocol: z.enum(['oidc', 'saml']),
    email: z.string().trim().email(),
    name: z.string().trim().min(1).max(120),
    subject: z.string().trim().min(1).max(256),
    claimedRole: z.string().trim().max(64).optional(),
    targetOrganizationId: z.string().trim().min(1).max(128).optional(),
  })
  .strict();
export type SsoCallbackRequest = z.infer<typeof SsoCallbackRequestSchema>;

export interface ExistingSsoProviderSummary {
  readonly providerId: string;
  readonly organizationId: string;
  readonly domain: string;
}

export function normalizeSsoDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
}

export function validateSsoProviderRegistration(input: {
  readonly organizationId: string;
  readonly providerId: string;
  readonly protocol: 'oidc' | 'saml';
  readonly issuer: string;
  readonly domain: string;
  readonly oidcConfig?: {
    readonly clientId: string;
    readonly clientSecret: string;
    readonly authorizationEndpoint?: string | undefined;
    readonly tokenEndpoint?: string | undefined;
  } | undefined;
  readonly samlConfig?: {
    readonly entryPoint: string;
    readonly cert: string;
    readonly callbackUrl?: string | undefined;
  } | undefined;
  readonly existingProviders?: readonly ExistingSsoProviderSummary[] | undefined;
}):
  | { readonly ok: true; readonly normalizedDomain: string; readonly organizationId: string }
  | { readonly ok: false; readonly status: number; readonly code: string; readonly reason: string } {
  const orgId = input.organizationId.trim();
  if (!orgId) {
    return {
      ok: false,
      status: 400,
      code: 'SSO_MISSING_ORGANIZATION',
      reason: 'An active verified organizationId is required to register an SSO provider.',
    };
  }
  if (!PROVIDER_ID_RE.test(input.providerId.trim())) {
    return {
      ok: false,
      status: 400,
      code: 'SSO_INVALID_PROVIDER_ID',
      reason: 'providerId must be 3-64 characters matching ^[a-zA-Z0-9_-]+$.',
    };
  }
  if (!input.issuer.trim().toLowerCase().startsWith('https://')) {
    return {
      ok: false,
      status: 400,
      code: 'SSO_INSECURE_ISSUER',
      reason: 'SSO issuer URL must use https://.',
    };
  }

  const normalizedDomain = normalizeSsoDomain(input.domain);
  if (!DOMAIN_RE.test(normalizedDomain)) {
    return {
      ok: false,
      status: 400,
      code: 'SSO_INVALID_DOMAIN',
      reason: 'SSO domain must be a valid DNS hostname (no wildcards or paths).',
    };
  }

  if (input.protocol === 'oidc') {
    if (
      !input.oidcConfig?.clientId?.trim() ||
      (input.oidcConfig.clientSecret?.trim().length ?? 0) < 8
    ) {
      return {
        ok: false,
        status: 400,
        code: 'SSO_INVALID_OIDC_CONFIG',
        reason: 'OIDC providers require clientId and clientSecret (min 8 chars).',
      };
    }
  } else if (input.protocol === 'saml') {
    if (
      !input.samlConfig?.entryPoint?.trim().toLowerCase().startsWith('https://') ||
      (input.samlConfig.cert?.trim().length ?? 0) < 10
    ) {
      return {
        ok: false,
        status: 400,
        code: 'SSO_INVALID_SAML_CONFIG',
        reason: 'SAML 2.0 providers require an https:// entryPoint and X.509 signing cert.',
      };
    }
  }

  const existing = input.existingProviders ?? [];
  for (const provider of existing) {
    if (
      normalizeSsoDomain(provider.domain) === normalizedDomain &&
      provider.organizationId !== orgId
    ) {
      return {
        ok: false,
        status: 409,
        code: 'SSO_DOMAIN_ALREADY_CLAIMED',
        reason: `Domain "${normalizedDomain}" is already bound to another organization and cannot be claimed.`,
      };
    }
    if (
      provider.providerId === input.providerId.trim() &&
      provider.organizationId !== orgId
    ) {
      return {
        ok: false,
        status: 409,
        code: 'SSO_PROVIDER_ID_CONFLICT',
        reason: `providerId "${input.providerId}" is already registered by another organization.`,
      };
    }
  }

  return {
    ok: true,
    normalizedDomain,
    organizationId: orgId,
  };
}

export function resolveSsoProvisionedRole(input: {
  readonly claimedRole?: string | null | undefined;
  readonly isVerifiedAccaReviewer: boolean;
}):
  | { readonly allowed: true; readonly role: 'viewer' | 'reviewer' }
  | { readonly allowed: false; readonly code: string; readonly role: 'viewer'; readonly reason: string } {
  const raw = input.claimedRole?.trim().toLowerCase();
  if (!raw || raw === 'viewer') {
    return { allowed: true, role: SSO_DEFAULT_PROVISIONED_ROLE };
  }
  if (raw === 'owner' || raw === 'admin') {
    return {
      allowed: false,
      code: 'SSO_OWNER_ESCALATION_BLOCKED',
      role: 'viewer',
      reason:
        'SSO provisioning defaults strictly to read-only viewer and cannot auto-grant owner/admin privileges.',
    };
  }
  if (raw === 'reviewer' || raw === 'reviewer:expert') {
    if (!input.isVerifiedAccaReviewer) {
      return {
        allowed: false,
        code: 'SEC_02_UNVERIFIED_REVIEWER_BLOCKED',
        role: 'viewer',
        reason:
          'SEC-02: SSO cannot grant reviewer close-approval role to an unverified email (active verified_reviewers entry required).',
      };
    }
    return { allowed: true, role: 'reviewer' };
  }
  return {
    allowed: false,
    code: 'SSO_UNKNOWN_ROLE_BLOCKED',
    role: 'viewer',
    reason: `SSO role "${raw}" is denied by default.`,
  };
}

export function assertSsoUserMatchesProviderOrg(input: {
  readonly userEmail: string;
  readonly providerDomain: string;
  readonly providerOrganizationId: string;
  readonly targetOrganizationId: string;
}):
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: string; readonly reason: string } {
  const provOrg = input.providerOrganizationId.trim();
  const targetOrg = input.targetOrganizationId.trim();
  if (!provOrg || !targetOrg || provOrg !== targetOrg) {
    return {
      allowed: false,
      code: 'SSO_ORG_BOUNDARY_DENIED',
      reason:
        'Forbidden: an identity provider can only admit users into its own bound organization.',
    };
  }

  const emailParts = input.userEmail.trim().toLowerCase().split('@');
  const emailDomain = emailParts.length === 2 ? emailParts[1]?.trim() ?? '' : '';
  const expectedDomain = normalizeSsoDomain(input.providerDomain);

  if (!emailDomain || !expectedDomain || emailDomain !== expectedDomain) {
    return {
      allowed: false,
      code: 'SSO_ORG_BOUNDARY_DENIED',
      reason: `Forbidden: user email domain "${emailDomain || 'unknown'}" does not match provider domain "${expectedDomain}".`,
    };
  }

  return { allowed: true };
}

export const VerifySsoDomainRequestSchema = z
  .object({
    verificationToken: z.string().trim().min(10).max(256),
  })
  .strict();

export async function buildSsoDomainVerificationToken(input: {
  readonly organizationId: string;
  readonly providerId: string;
  readonly domain: string;
  readonly secret: string;
}): Promise<string> {
  const payload = `sso-dns-txt:${input.organizationId.trim()}:${input.providerId.trim()}:${normalizeSsoDomain(input.domain)}:${input.secret}`;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(payload),
  );
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `ledger-desk-sso-verify=${hex.slice(0, 32)}`;
}

export function assertSsoDomainVerified(input: {
  readonly domainVerified: boolean;
  readonly domain: string;
  readonly providerId: string;
}):
  | { readonly allowed: true }
  | {
      readonly allowed: false;
      readonly status: 403;
      readonly code: 'SSO_DOMAIN_UNVERIFIED';
      readonly reason: string;
    } {
  if (!input.domainVerified) {
    return {
      allowed: false,
      status: 403,
      code: 'SSO_DOMAIN_UNVERIFIED',
      reason: `Forbidden: SSO domain "${normalizeSsoDomain(input.domain)}" for provider "${input.providerId}" has not completed DNS TXT ownership verification.`,
    };
  }
  return { allowed: true };
}

export function assertSsoCallbackTransportAllowed(input: {
  readonly allowLocalDevOauth: boolean;
  readonly hasSignedAssertionHeader?: boolean | undefined;
}):
  | { readonly allowed: true }
  | {
      readonly allowed: false;
      readonly status: 403;
      readonly code: 'SSO_UNSIGNED_CALLBACK_FORBIDDEN';
      readonly reason: string;
    } {
  if (!input.allowLocalDevOauth && !input.hasSignedAssertionHeader) {
    return {
      allowed: false,
      status: 403,
      code: 'SSO_UNSIGNED_CALLBACK_FORBIDDEN',
      reason:
        'Forbidden: unsigned JSON SSO callbacks are disabled outside ALLOW_LOCAL_DEV_OAUTH local test mode; production requires cryptographically signed OIDC JWKS / SAML X.509 assertions.',
    };
  }
  return { allowed: true };
}
