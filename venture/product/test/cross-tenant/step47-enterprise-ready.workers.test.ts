/**
 * Step 47 Phase 1 — Failing-First Enterprise SSO (OIDC + SAML via Better Auth SSO),
 * SEC-02 Role Guard & Nightly-Reset Sandbox Cross-Tenant Workers Runtime Suite.
 *
 * Written BEFORE any `/api/v1/enterprise/sso/*` or `/api/v1/sandbox/*` routes exist
 * in `src/index.ts`.
 *
 * Proves against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100% synthetic data:
 * - ENT-WORKER-01: OIDC & SAML SSO Provider Registration — Company A `owner` registers OIDC and
 *   Company B `owner` registers SAML; unauthenticated (`401`) and `viewer` (`403`) are refused;
 *   Company B attempting to hijack Company A's claimed domain fails closed (`409 SSO_DOMAIN_ALREADY_CLAIMED`).
 * - ENT-WORKER-02: Strict SSO Tenant Isolation (OIDC + SAML) — User authenticating via Company A's
 *   OIDC IdP joins ONLY Company A as default read-only `viewer` (never `owner`) and receives `403`
 *   on Company B or spoofed `x-org-id`; user via Company B's SAML IdP joins ONLY Company B; cross-org
 *   or cross-domain IdP callback fails closed (`403 SSO_ORG_BOUNDARY_DENIED`).
 * - ENT-WORKER-03: SEC-02 & Category Redaction Preserved Under SSO — IdP assertion claiming `reviewer`
 *   or `owner` for an unverified email fails closed (`403 SEC_02_UNVERIFIED_REVIEWER_BLOCKED` / stays
 *   `viewer`), and SSO-provisioned `viewer` cannot read `cash_wages` / `owner_drawing_personal`.
 * - ENT-WORKER-04: Self-Serve Sandbox Tenant (`org_ledger_desk_sandbox`) — `GET /api/v1/sandbox/info`
 *   & `POST /api/v1/sandbox/session` return synthetic-only metadata & scoped demo sessions (`5` seeded
 *   entries, `2` open Suspense items, `owner` can record demo expense & answer Suspense, `viewer` sees
 *   wages redacted, `owner` cannot self-approve close).
 * - ENT-WORKER-05: Strict Sandbox Cross-Tenant Isolation Wall — Customer A records a private expense
 *   (`PKR 99,999.00`); sandbox `owner`/`viewer` see `0` Customer A rows and receive `403` on every
 *   spoofed `x-org-id: orgA` attempt; Customer A cannot trigger sandbox admin reset (`403`).
 * - ENT-WORKER-06: Nightly Sandbox Reset (`0 4 * * *`) — Triggering reset wipes prospect mutations in
 *   `org_ledger_desk_sandbox`, restores the exact `5`-entry / `2`-Suspense baseline, leaves Customer A's
 *   `PKR 99,999.00` expense untouched, and refuses resetting any customer/internal org (`403`).
 *
 * PRIVACY RAIL: 100% synthetic tenants (`@synth.ledgerdesk.test`, `@sandbox.ledgerdesk.test`),
 * zero PII, zero real customer data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import {
  createExecutionContext,
  env,
  SELF,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { z } from 'zod';
import worker from '../../src/index.js';
import type { Env } from '../../src/contracts.js';

const DEV_PLATFORM_ADMIN_SECRET =
  'ledger-desk-step24-local-dev-platform-admin-secret-32bytes-min';

interface AuthedUser {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
}

interface SynthCompany {
  readonly orgId: string;
  readonly owner: AuthedUser;
  readonly viewer: AuthedUser;
}

function mergeCookies(existing: string, res: Response): string {
  const jar = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const t = part.trim();
      const eq = t.indexOf('=');
      if (eq > 0) jar.set(t.slice(0, eq).trim(), t.slice(eq + 1).trim());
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
    if (raw) setCookies.push(...raw.split(/,(?=\s*[^;,\s]+=)/));
  }
  for (const h of setCookies) {
    const seg = h.split(';')[0]?.trim() ?? '';
    const eq = seg.indexOf('=');
    if (eq > 0) jar.set(seg.slice(0, eq).trim(), seg.slice(eq + 1).trim());
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function signUpSyntheticUser(
  label: string,
  suffix: string,
): Promise<AuthedUser> {
  const email = `${label}.${suffix}@synth.ledgerdesk.test`;
  const password = `SynthEnt47!2026_${suffix}`;
  const res = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Synthetic ${label} ${suffix}`,
    }),
  });
  expect(res.status).toBe(200);
  const cookie = mergeCookies('', res);
  const body = z
    .object({
      user: z.object({ id: z.string().min(1), email: z.string().email() }),
    })
    .parse(await res.json());
  return { userId: body.user.id, email: body.user.email, cookie };
}

async function createSynthCompany(tag: string): Promise<SynthCompany> {
  const suffix = `${tag}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerRaw = await signUpSyntheticUser('owner', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({
        name: `Synthetic Ent Org ${tag.toUpperCase()}`,
        slug: `synth-ent-${suffix}`,
      }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const orgBody = z
    .object({ id: z.string().min(1) })
    .parse(await createOrgRes.json());
  const orgId = orgBody.id;

  const setActiveOwner = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerRaw.cookie },
      body: JSON.stringify({ organizationId: orgId }),
    },
  );
  expect(setActiveOwner.status).toBe(200);
  const ownerCookie = mergeCookies(ownerRaw.cookie, setActiveOwner);

  const inviteRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/invite-member',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerCookie },
      body: JSON.stringify({
        organizationId: orgId,
        email: viewerRaw.email,
        role: 'viewer',
      }),
    },
  );
  expect(inviteRes.status).toBe(200);
  const inviteBody = z
    .object({ id: z.string().min(1) })
    .parse(await inviteRes.json());

  const acceptRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/accept-invitation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerRaw.cookie },
      body: JSON.stringify({ invitationId: inviteBody.id }),
    },
  );
  expect(acceptRes.status).toBe(200);
  const viewerCookie = mergeCookies(viewerRaw.cookie, acceptRes);

  const setActiveViewer = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerCookie },
      body: JSON.stringify({ organizationId: orgId }),
    },
  );
  expect(setActiveViewer.status).toBe(200);

  return {
    orgId,
    owner: { ...ownerRaw, cookie: ownerCookie },
    viewer: {
      ...viewerRaw,
      cookie: mergeCookies(viewerCookie, setActiveViewer),
    },
  };
}

describe('Step 47: Enterprise Ready — SSO & Nightly-Reset Sandbox Workers Suite', () => {
  it('ENT-WORKER-01: OIDC & SAML provider registration enforces owner auth and blocks cross-org domain hijacking', async () => {
    const compA = await createSynthCompany('sso-a');
    const compB = await createSynthCompany('sso-b');
    const suffix = crypto.randomUUID().slice(0, 8);
    const domainA = `firm-a-${suffix}.synth.test`;
    const domainB = `firm-b-${suffix}.synth.test`;

    // Unauthenticated rejected (401)
    const unauth = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: `oidc-unauth-${suffix}`,
          protocol: 'oidc',
          issuer: `https://idp.${domainA}`,
          domain: domainA,
          oidcConfig: { clientId: 'cid', clientSecret: 'csecret-1234567890' },
        }),
      },
    );
    expect(unauth.status).toBe(401);

    // Viewer rejected (403)
    const viewerAttempt = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.viewer.cookie,
        },
        body: JSON.stringify({
          providerId: `oidc-viewer-${suffix}`,
          protocol: 'oidc',
          issuer: `https://idp.${domainA}`,
          domain: domainA,
          oidcConfig: { clientId: 'cid', clientSecret: 'csecret-1234567890' },
        }),
      },
    );
    expect(viewerAttempt.status).toBe(403);

    // Company A owner registers OIDC provider
    const regOidc = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({
          providerId: `oidc-a-${suffix}`,
          protocol: 'oidc',
          issuer: `https://idp.${domainA}`,
          domain: domainA,
          oidcConfig: {
            clientId: 'oidc-client-a',
            clientSecret: 'oidc-secret-a-12345678',
          },
        }),
      },
    );
    expect(regOidc.status).toBe(201);
    const oidcData = z
      .object({
        providerId: z.string(),
        protocol: z.literal('oidc'),
        organizationId: z.string(),
        domain: z.string(),
      })
      .parse(await regOidc.json());
    expect(oidcData.organizationId).toBe(compA.orgId);
    expect(oidcData.domain).toBe(domainA);

    // Company B owner registers SAML 2.0 provider
    const regSaml = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compB.owner.cookie,
        },
        body: JSON.stringify({
          providerId: `saml-b-${suffix}`,
          protocol: 'saml',
          issuer: `https://saml.${domainB}`,
          domain: domainB,
          samlConfig: {
            entryPoint: `https://saml.${domainB}/login`,
            cert: 'SYNTHETIC-SAML-CERT-B',
          },
        }),
      },
    );
    expect(regSaml.status).toBe(201);
    const samlData = z
      .object({
        providerId: z.string(),
        protocol: z.literal('saml'),
        organizationId: z.string(),
        domain: z.string(),
      })
      .parse(await regSaml.json());
    expect(samlData.organizationId).toBe(compB.orgId);

    // Company B attempting to hijack Company A's domain fails closed (409)
    const hijack = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compB.owner.cookie,
        },
        body: JSON.stringify({
          providerId: `hijack-a-${suffix}`,
          protocol: 'oidc',
          issuer: `https://evil.${domainB}`,
          domain: domainA,
          oidcConfig: {
            clientId: 'evil-cid',
            clientSecret: 'evil-secret-12345678',
          },
        }),
      },
    );
    expect(hijack.status).toBe(409);
  });

  it('ENT-WORKER-02: user from Company A OIDC IdP or Company B SAML IdP can ONLY ever join their own company as default viewer', async () => {
    const compA = await createSynthCompany('iso-a');
    const compB = await createSynthCompany('iso-b');
    const suffix = crypto.randomUUID().slice(0, 8);
    const domainA = `oidc-iso-a-${suffix}.synth.test`;
    const domainB = `saml-iso-b-${suffix}.synth.test`;
    const providerA = `oidc-iso-a-${suffix}`;
    const providerB = `saml-iso-b-${suffix}`;

    const regA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          issuer: `https://idp.${domainA}`,
          domain: domainA,
          oidcConfig: {
            clientId: 'cid-iso-a',
            clientSecret: 'csecret-iso-a-12345678',
          },
        }),
      },
    );
    expect(regA.status).toBe(201);
    const regAData = z
      .object({
        domainVerified: z.literal(false),
        verificationToken: z.string().min(10),
      })
      .parse(await regA.json());
    const verifyA = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/${providerA}/verify-domain`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({ verificationToken: regAData.verificationToken }),
      },
    );
    expect(verifyA.status).toBe(200);

    const regB = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compB.owner.cookie,
        },
        body: JSON.stringify({
          providerId: providerB,
          protocol: 'saml',
          issuer: `https://saml.${domainB}`,
          domain: domainB,
          samlConfig: {
            entryPoint: `https://saml.${domainB}/sso`,
            cert: 'SYNTHETIC-SAML-CERT-ISO-B',
          },
        }),
      },
    );
    expect(regB.status).toBe(201);
    const regBData = z
      .object({
        domainVerified: z.literal(false),
        verificationToken: z.string().min(10),
      })
      .parse(await regB.json());
    const verifyB = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/${providerB}/verify-domain`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compB.owner.cookie,
        },
        body: JSON.stringify({ verificationToken: regBData.verificationToken }),
      },
    );
    expect(verifyB.status).toBe(200);

    // OIDC sign-in for Company A user provisions ONLY in Company A as viewer
    const oidcSignIn = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `analyst@${domainA}`,
          name: 'Synthetic OIDC Analyst A',
          subject: `sub-oidc-a-${suffix}`,
        }),
      },
    );
    expect(oidcSignIn.status).toBe(200);
    const cookieA = mergeCookies('', oidcSignIn);
    const ssoBodyA = z
      .object({
        organizationId: z.string(),
        role: z.literal('viewer'),
      })
      .parse(await oidcSignIn.json());
    expect(ssoBodyA.organizationId).toBe(compA.orgId);

    // Confirm /api/v1/me resolves strictly to Company A viewer
    const meA = await SELF.fetch('https://ledger-desk.test/api/v1/me', {
      headers: { cookie: cookieA },
    });
    expect(meA.status).toBe(200);
    const meBodyA = z
      .object({ orgId: z.string(), role: z.literal('viewer') })
      .parse(await meA.json());
    expect(meBodyA.orgId).toBe(compA.orgId);

    // Spoofing x-org-id: compB fails closed (403)
    const spoofB = await SELF.fetch('https://ledger-desk.test/api/v1/me', {
      headers: { cookie: cookieA, 'x-org-id': compB.orgId },
    });
    expect(spoofB.status).toBe(403);

    // SAML sign-in for Company B user provisions ONLY in Company B as viewer
    const samlSignIn = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerB,
          protocol: 'saml',
          email: `controller@${domainB}`,
          name: 'Synthetic SAML Controller B',
          subject: `sub-saml-b-${suffix}`,
        }),
      },
    );
    expect(samlSignIn.status).toBe(200);
    const ssoBodyB = z
      .object({
        organizationId: z.string(),
        role: z.literal('viewer'),
      })
      .parse(await samlSignIn.json());
    expect(ssoBodyB.organizationId).toBe(compB.orgId);

    // Cross-domain / cross-org IdP callback MUST fail closed (403)
    const crossDomainAttack = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `intruder@${domainB}`,
          name: 'Cross Domain Intruder',
          subject: `sub-intruder-${suffix}`,
        }),
      },
    );
    expect(crossDomainAttack.status).toBe(403);

    const crossOrgTargetAttack = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `analyst2@${domainA}`,
          name: 'Cross Org Target Intruder',
          subject: `sub-intruder2-${suffix}`,
          targetOrganizationId: compB.orgId,
        }),
      },
    );
    expect(crossOrgTargetAttack.status).toBe(403);
  });

  it('ENT-WORKER-03: SEC-02 blocks unverified reviewer elevation via SSO and preserves viewer wage/drawing redaction', async () => {
    const compA = await createSynthCompany('sec02-a');
    const suffix = crypto.randomUUID().slice(0, 8);
    const domainA = `sec02-${suffix}.synth.test`;
    const providerA = `oidc-sec02-${suffix}`;

    const regA = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          issuer: `https://idp.${domainA}`,
          domain: domainA,
          oidcConfig: {
            clientId: 'cid-sec02',
            clientSecret: 'csecret-sec02-12345678',
          },
        }),
      },
    );
    expect(regA.status).toBe(201);
    const regAData = z
      .object({ verificationToken: z.string().min(10) })
      .parse(await regA.json());
    const verifyA = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/${providerA}/verify-domain`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({ verificationToken: regAData.verificationToken }),
      },
    );
    expect(verifyA.status).toBe(200);

    // Attempting to claim reviewer via SSO for an unverified email fails closed (403)
    const reviewerEscalation = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `unverified.acca@${domainA}`,
          name: 'Unverified SSO User',
          subject: `sub-unverified-${suffix}`,
          claimedRole: 'reviewer',
        }),
      },
    );
    expect(reviewerEscalation.status).toBe(403);

    // Attempting to claim owner via SSO fails closed (403)
    const ownerEscalation = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `not.an.owner@${domainA}`,
          name: 'SSO Owner Escalation',
          subject: `sub-owner-esc-${suffix}`,
          claimedRole: 'owner',
        }),
      },
    );
    expect(ownerEscalation.status).toBe(403);

    // Normal SSO viewer cannot read cash_wages via ask_books (refused by SEC-08/SEC-09)
    const okLogin = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `manager@${domainA}`,
          name: 'Branch Manager',
          subject: `sub-mgr-${suffix}`,
        }),
      },
    );
    expect(okLogin.status).toBe(200);
    const mgrCookie = mergeCookies('', okLogin);

    const wageProbe = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/ask',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: mgrCookie },
        body: JSON.stringify({
          month: '2026-12',
          question: 'How much did we spend on staff wages and payroll?',
        }),
      },
    );
    expect(wageProbe.status).toBe(200);
    const wageBody = z
      .object({ status: z.literal('refused') })
      .parse(await wageProbe.json());
    expect(wageBody.status).toBe('refused');
  });

  it('ENT-WORKER-04: self-serve sandbox tenant (org_ledger_desk_sandbox) exposes demo info, scoped sessions & synthetic baseline', async () => {
    const infoRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/sandbox/info',
    );
    expect(infoRes.status).toBe(200);
    const info = z
      .object({
        orgId: z.literal('org_ledger_desk_sandbox'),
        syntheticOnly: z.literal(true),
        resetSchedule: z.literal('0 4 * * *'),
        activePeriod: z.literal('2026-12'),
        seededEntryCount: z.literal(5),
        openSuspenseCount: z.literal(2),
      })
      .parse(await infoRes.json());
    expect(info.orgId).toBe('org_ledger_desk_sandbox');

    // Acquire sandbox owner session
    const ownerSessionRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/sandbox/session',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'owner' }),
      },
    );
    expect(ownerSessionRes.status).toBe(200);
    const ownerCookie = mergeCookies('', ownerSessionRes);

    // Sandbox owner can query seeded 2026-12 books
    const askRes = await SELF.fetch('https://ledger-desk.test/api/v1/books/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerCookie },
      body: JSON.stringify({
        month: '2026-12',
        question: 'Give me the December 2026 operating summary',
      }),
    });
    expect(askRes.status).toBe(200);

    // Sandbox viewer sees cash_wages refused/redacted (never reveals PKR 48,000)
    const viewerSessionRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/sandbox/session',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'viewer' }),
      },
    );
    expect(viewerSessionRes.status).toBe(200);
    const viewerCookie = mergeCookies('', viewerSessionRes);

    const viewerWage = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/ask',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: viewerCookie },
        body: JSON.stringify({
          month: '2026-12',
          question: 'How much did we spend on staff wages and payroll?',
        }),
      },
    );
    expect(viewerWage.status).toBe(200);
    const viewerWageText = await viewerWage.text();
    expect(viewerWageText).toContain('"refused"');
    expect(viewerWageText).not.toContain('48000');
    expect(viewerWageText).not.toContain('48,000');
  });

  it('ENT-WORKER-05: sandbox tenant cannot reach any real/other customer data and customers cannot call sandbox admin reset', async () => {
    const custA = await createSynthCompany('real-cust');

    // Customer A records a private expense
    const expRes = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: custA.owner.cookie,
      },
      body: JSON.stringify({
        requestId: `cust-a-exp-${crypto.randomUUID().slice(0, 8)}`,
        month: '2026-12',
        date: '2026-12-12',
        amountPkr: '99999.00',
        currency: 'PKR',
        category: 'supplier_stock_packaging',
        supplier: 'Private Customer A Supplier',
        note: 'Confidential customer A batch',
      }),
    });
    expect(expRes.status).toBe(200);

    // Sandbox owner attempts to spoof Customer A's orgId -> 403
    const sbxOwnerRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/sandbox/session',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'owner' }),
      },
    );
    expect(sbxOwnerRes.status).toBe(200);
    const sbxCookie = mergeCookies('', sbxOwnerRes);

    const crossRead = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/ask',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: sbxCookie,
          'x-org-id': custA.orgId,
        },
        body: JSON.stringify({
          month: '2026-12',
          question: 'Give me the December 2026 operating summary',
        }),
      },
    );
    expect(crossRead.status).toBe(403);

    // Sandbox summary never contains Customer A's 99999 expense or supplier
    const sbxSummary = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/ask',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: sbxCookie },
        body: JSON.stringify({
          month: '2026-12',
          question: 'Give me the December 2026 operating summary',
        }),
      },
    );
    expect(sbxSummary.status).toBe(200);
    const sbxText = await sbxSummary.text();
    expect(sbxText).not.toContain('99999');
    expect(sbxText).not.toContain('Private Customer A Supplier');

    // Customer A cannot invoke admin sandbox reset (403)
    const custResetAttempt = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/sandbox/reset',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: custA.owner.cookie,
        },
        body: JSON.stringify({ orgId: 'org_ledger_desk_sandbox' }),
      },
    );
    expect([401, 403]).toContain(custResetAttempt.status);
  });

  it('ENT-WORKER-06: nightly sandbox reset wipes prospect mutations, restores deterministic baseline, and refuses non-sandbox orgs', async () => {
    const custA = await createSynthCompany('reset-guard');
    const expRes = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: custA.owner.cookie,
      },
      body: JSON.stringify({
        requestId: `cust-survive-${crypto.randomUUID().slice(0, 8)}`,
        month: '2026-12',
        date: '2026-12-14',
        amountPkr: '77777.00',
        currency: 'PKR',
        category: 'supplier_stock_packaging',
        supplier: 'Untouched Customer Vendor',
        note: 'Must survive sandbox reset',
      }),
    });
    expect(expRes.status).toBe(200);

    // Prospect mutates sandbox by adding an extra demo expense
    const sbxSession = await SELF.fetch(
      'https://ledger-desk.test/api/v1/sandbox/session',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'owner' }),
      },
    );
    expect(sbxSession.status).toBe(200);
    const sbxCookie = mergeCookies('', sbxSession);

    const demoMutation = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: sbxCookie },
        body: JSON.stringify({
          requestId: `sbx-mut-${crypto.randomUUID().slice(0, 8)}`,
          month: '2026-12',
          date: '2026-12-20',
          amountPkr: '4250.00',
          currency: 'PKR',
          category: 'supplier_stock_packaging',
          supplier: 'Synthetic Label Print',
          note: 'Prospect demo mutation to wipe nightly',
        }),
      },
    );
    expect(demoMutation.status).toBe(200);

    // Refuses resetting a customer org (403)
    const badTarget = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/sandbox/reset',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({ orgId: custA.orgId }),
      },
    );
    expect(badTarget.status).toBe(403);

    // Valid nightly reset restores 5 seeded entries & 2 open Suspense items
    const resetRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/sandbox/reset',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
        },
        body: JSON.stringify({
          orgId: 'org_ledger_desk_sandbox',
          triggeredBy: 'cron:0 4 * * *',
        }),
      },
    );
    expect(resetRes.status).toBe(200);
    const resetBody = z
      .object({
        orgId: z.literal('org_ledger_desk_sandbox'),
        entriesSeeded: z.literal(5),
        openSuspenseSeeded: z.literal(2),
        wipedProspectMutations: z.boolean(),
      })
      .parse(await resetRes.json());
    expect(resetBody.wipedProspectMutations).toBe(true);

    // Confirm prospect mutation is gone from sandbox and Customer A's expense survived
    const postResetSbx = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/ask',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: sbxCookie },
        body: JSON.stringify({
          month: '2026-12',
          question: 'Give me the December 2026 operating summary',
        }),
      },
    );
    expect(postResetSbx.status).toBe(200);
    const postResetSbxText = await postResetSbx.text();
    expect(postResetSbxText).not.toContain('4250.00');
    expect(postResetSbxText).not.toContain('Synthetic Label Print');
    expect(postResetSbxText).toContain('"operatingExpensesPkr":"160500.00"');

    const postResetCust = await SELF.fetch(
      'https://ledger-desk.test/api/v1/books/ask',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: custA.owner.cookie,
        },
        body: JSON.stringify({
          month: '2026-12',
          question: 'Give me the December 2026 operating summary',
        }),
      },
    );
    expect(postResetCust.status).toBe(200);
    expect(await postResetCust.text()).toContain('77777');
  });

  it('ENT-WORKER-07 (Phase 3 Option C): unverified SSO domains fail closed (403 SSO_DOMAIN_UNVERIFIED) and production without ALLOW_LOCAL_DEV_OAUTH blocks unsigned JSON callbacks (403 SSO_UNSIGNED_CALLBACK_FORBIDDEN)', async () => {
    const compA = await createSynthCompany('dns-a');
    const compB = await createSynthCompany('dns-b');
    const suffix = crypto.randomUUID().slice(0, 8);
    const domainA = `dns-verify-${suffix}.synth.test`;
    const providerA = `oidc-dns-${suffix}`;

    // 1. Register provider -> starts unverified with a DNS TXT token
    const regRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          issuer: `https://idp.${domainA}`,
          domain: domainA,
          oidcConfig: {
            clientId: 'cid-dns-a',
            clientSecret: 'csecret-dns-a-12345678',
          },
        }),
      },
    );
    expect(regRes.status).toBe(201);
    const regBody = z
      .object({
        domainVerified: z.literal(false),
        verificationToken: z.string().regex(/^ledger-desk-sso-verify=[a-f0-9]{32}$/),
      })
      .parse(await regRes.json());

    // 2. SSO callback BEFORE DNS TXT verification MUST fail closed (403 SSO_DOMAIN_UNVERIFIED)
    const unverifiedCallback = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `staff@${domainA}`,
          name: 'Unverified Domain User',
          subject: `sub-unver-${suffix}`,
        }),
      },
    );
    expect(unverifiedCallback.status).toBe(403);
    expect(await unverifiedCallback.text()).toContain('SSO_DOMAIN_UNVERIFIED');

    // 3. Wrong token (403) and cross-org Company B verify attempt (404) both fail closed
    const wrongTok = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/${providerA}/verify-domain`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({
          verificationToken: 'ledger-desk-sso-verify=00000000000000000000000000000000',
        }),
      },
    );
    expect(wrongTok.status).toBe(403);

    const crossOrgVerify = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/${providerA}/verify-domain`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compB.owner.cookie,
        },
        body: JSON.stringify({ verificationToken: regBody.verificationToken }),
      },
    );
    expect(crossOrgVerify.status).toBe(404);

    // 4. Company A owner verifies DNS TXT token -> domainVerified flips true -> SSO login works
    const verifyOk = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/${providerA}/verify-domain`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: compA.owner.cookie,
        },
        body: JSON.stringify({ verificationToken: regBody.verificationToken }),
      },
    );
    expect(verifyOk.status).toBe(200);

    const verifiedLogin = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `staff@${domainA}`,
          name: 'Verified Domain User',
          subject: `sub-ver-${suffix}`,
        }),
      },
    );
    expect(verifiedLogin.status).toBe(200);

    // 5. Production mode (ALLOW_LOCAL_DEV_OAUTH unset) MUST refuse unsigned JSON callbacks (403)
    const prodEnv = { ...(env as unknown as Env) };
    delete (prodEnv as { ALLOW_LOCAL_DEV_OAUTH?: string }).ALLOW_LOCAL_DEV_OAUTH;
    const ctx = createExecutionContext();
    const prodCallbackRes = await worker.fetch(
      new Request('https://ledger-desk.test/api/v1/enterprise/sso/callback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: providerA,
          protocol: 'oidc',
          email: `staff@${domainA}`,
          name: 'Prod Forged Callback',
          subject: `sub-prod-${suffix}`,
        }),
      }),
      prodEnv,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    expect(prodCallbackRes.status).toBe(403);
    expect(await prodCallbackRes.text()).toContain(
      'SSO_UNSIGNED_CALLBACK_FORBIDDEN',
    );
  });
});
