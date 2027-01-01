/**
 * Step 49 (REM-04): Password-Based Owner MFA (Better Auth `twoFactor()` Plugin — TOTP)
 * Workers Runtime Proof Suite (`test/security/step49-rem04-owner-mfa.workers.test.ts`).
 *
 * Proves at $0.00 cost inside real Cloudflare Workers (`AuthDoorDO` + `better-auth@1.7.31`):
 * - MFA-WORKER-01: A password-based `owner` can enable TOTP MFA via `/api/auth/two-factor/enable`,
 *   verify initial setup via `/api/auth/two-factor/verify-totp` (real RFC 6238 HMAC-SHA1 TOTP),
 *   and on subsequent `/api/auth/sign-in/email` login CANNOT skip the second factor:
 *     - Password login returns `{ twoFactorRedirect: true }` with NO session cookie (`get-session`
 *       returns `null` and protected `/api/v1/security/audit-log` returns `401`).
 *     - Wrong 6-digit TOTP code (`000000`) fails closed (`401`/`400`) with zero session issued.
 *     - Valid RFC 6238 6-digit TOTP code completes login (`200`) and unlocks owner access.
 * - MFA-WORKER-02: Enterprise OIDC/SAML SSO users signing in through `@better-auth/sso`
 *   (`/api/v1/enterprise/sso/callback` after DNS TXT domain verification) are NEVER blocked
 *   by local password TOTP (`shouldEnforcePasswordOwnerMfa` returns `false` for `authMethod: 'sso'`).
 *
 * PRIVACY RAIL: 100% synthetic users & domains (`@synth.ledgerdesk.test`), zero PII, `$0.00`.
 */

import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { shouldEnforcePasswordOwnerMfa } from '../../src/auth/index.js';

function collectCookieJar(res: Response, existing = ''): string {
  const map = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
      }
    }
  }
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')!]
        : [];
  for (const raw of setCookies) {
    const firstPart = raw.split(';')[0] ?? '';
    const idx = firstPart.indexOf('=');
    if (idx > 0) {
      const name = firstPart.slice(0, idx).trim();
      const val = firstPart.slice(idx + 1).trim();
      if (val === '' || raw.toLowerCase().includes('max-age=0')) {
        map.delete(name);
      } else {
        map.set(name, val);
      }
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function base32Decode(encoded: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = encoded.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

/**
 * Pure RFC 6238 / RFC 4226 6-digit TOTP generator using Web Crypto HMAC-SHA1.
 */
async function generateTotpCode(
  base32Secret: string,
  nowMs = Date.now(),
  periodSec = 30,
  digits = 6,
): Promise<string> {
  const keyBytes = base32Decode(base32Secret);
  const counter = Math.floor(nowMs / 1000 / periodSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, counterBuf),
  );
  const offset = sig[sig.length - 1]! & 0x0f;
  const binary =
    ((sig[offset]! & 0x7f) << 24) |
    ((sig[offset + 1]! & 0xff) << 16) |
    ((sig[offset + 2]! & 0xff) << 8) |
    (sig[offset + 3]! & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

describe('Step 49 (REM-04): Password-Based Owner MFA (Better Auth twoFactor) Workers Proof', () => {
  it('MFA-WORKER-01: password owner cannot skip TOTP second factor once MFA is enabled, fails closed on wrong code, and succeeds on valid RFC 6238 TOTP', async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const email = `owner.mfa.${suffix}@synth.ledgerdesk.test`;
    const password = `MfaOwnerPass!${suffix}99`;

    // 1. Policy helper checks: strictly password + owner + twoFactorEnabled
    expect(
      shouldEnforcePasswordOwnerMfa({
        authMethod: 'password',
        role: 'owner',
        twoFactorEnabled: true,
      }),
    ).toBe(true);
    expect(
      shouldEnforcePasswordOwnerMfa({
        authMethod: 'sso',
        role: 'owner',
        twoFactorEnabled: true,
      }),
    ).toBe(false);
    expect(
      shouldEnforcePasswordOwnerMfa({
        authMethod: 'password',
        role: 'viewer',
        twoFactorEnabled: true,
      }),
    ).toBe(false);

    // 2. Sign up password owner & create organization
    const signUpRes = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic MFA Owner',
        email,
        password,
      }),
    });
    expect(signUpRes.status).toBe(200);
    let cookie = collectCookieJar(signUpRes);
    expect(cookie).toContain('better-auth.session_token');

    const orgRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/create',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          name: `MFA Shop ${suffix}`,
          slug: `mfa-shop-${suffix}`,
        }),
      },
    );
    expect(orgRes.status).toBe(200);
    cookie = collectCookieJar(orgRes, cookie);

    // 3. Enable TOTP MFA for the password owner
    const enableRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/two-factor/enable',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ password }),
      },
    );
    expect(enableRes.status).toBe(200);
    const enableBody = (await enableRes.json()) as {
      totpURI?: string;
      backupCodes?: string[];
    };
    expect(enableBody.totpURI).toMatch(/^otpauth:\/\/totp\//);
    expect(Array.isArray(enableBody.backupCodes)).toBe(true);
    expect((enableBody.backupCodes ?? []).length).toBeGreaterThanOrEqual(5);

    const parsedUri = new URL(enableBody.totpURI!);
    const secret = parsedUri.searchParams.get('secret');
    expect(secret).toBeTruthy();

    // Verify initial TOTP setup so `twoFactorEnabled` flips to true
    const setupCode = await generateTotpCode(secret!);
    const verifySetupRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/two-factor/verify-totp',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ code: setupCode }),
      },
    );
    expect(verifySetupRes.status).toBe(200);
    cookie = collectCookieJar(verifySetupRes, cookie);

    // 4. Fresh password sign-in WITHOUT existing cookies MUST require TOTP (no session cookie!)
    const loginRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/sign-in/email',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      },
    );
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as {
      twoFactorRedirect?: boolean;
      token?: string;
    };
    expect(loginBody.twoFactorRedirect).toBe(true);
    const pendingMfaCookie = collectCookieJar(loginRes);
    expect(pendingMfaCookie).not.toContain('better-auth.session_token');

    // Attempt to skip second factor -> MUST fail closed (no session + 401 on protected owner route)
    const skippedSessionRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/get-session',
      {
        headers: { cookie: pendingMfaCookie },
      },
    );
    const skippedSessionBody = await skippedSessionRes.json();
    expect(skippedSessionBody).toBeNull();

    const skippedProtectedRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/security/audit-log',
      {
        headers: { cookie: pendingMfaCookie },
      },
    );
    expect(skippedProtectedRes.status).toBe(401);

    // 5. Wrong 6-digit TOTP code MUST fail closed
    const badCode = setupCode === '000000' ? '111111' : '000000';
    const wrongTotpRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/two-factor/verify-totp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: pendingMfaCookie,
        },
        body: JSON.stringify({ code: badCode }),
      },
    );
    expect(wrongTotpRes.status).toBeGreaterThanOrEqual(400);
    expect(wrongTotpRes.status).toBeLessThan(500);
    expect(collectCookieJar(wrongTotpRes)).not.toContain(
      'better-auth.session_token',
    );

    // 6. Valid 6-digit TOTP completes login and issues full session cookie
    const validCode = await generateTotpCode(secret!);
    const validTotpRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/two-factor/verify-totp',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: pendingMfaCookie,
        },
        body: JSON.stringify({ code: validCode }),
      },
    );
    expect(validTotpRes.status).toBe(200);
    const verifiedSessionCookie = collectCookieJar(validTotpRes, pendingMfaCookie);
    expect(verifiedSessionCookie).toContain('better-auth.session_token');

    const activeSessionRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/get-session',
      {
        headers: { cookie: verifiedSessionCookie },
      },
    );
    expect(activeSessionRes.status).toBe(200);
    const activeSession = (await activeSessionRes.json()) as {
      user?: { email?: string; twoFactorEnabled?: boolean };
    };
    expect(activeSession.user?.email).toBe(email);
    expect(activeSession.user?.twoFactorEnabled).toBe(true);
  });

  it('MFA-WORKER-02: enterprise SSO callback login is never blocked by local password TOTP', async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const domain = `sso-mfa-${suffix}.synth.ledgerdesk.test`;
    const ownerEmail = `owner.sso.${suffix}@${domain}`;
    const password = `SsoOwnerPass!${suffix}99`;

    // Owner creates org & registers verified SSO provider
    const signUpRes = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic SSO Org Owner',
        email: ownerEmail,
        password,
      }),
    });
    expect(signUpRes.status).toBe(200);
    let cookie = collectCookieJar(signUpRes);

    const orgRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/create',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          name: `SSO MFA Org ${suffix}`,
          slug: `sso-mfa-org-${suffix}`,
        }),
      },
    );
    expect(orgRes.status).toBe(200);
    cookie = collectCookieJar(orgRes, cookie);
    const orgBody = (await orgRes.json()) as { id: string };

    const setActiveRes = await SELF.fetch(
      'https://ledger-desk.test/api/auth/organization/set-active',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ organizationId: orgBody.id }),
      },
    );
    expect(setActiveRes.status).toBe(200);
    cookie = collectCookieJar(setActiveRes, cookie);

    const regRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/providers',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          providerId: `okta-mfa-${suffix}`,
          protocol: 'oidc',
          issuer: `https://idp.${domain}`,
          domain,
          oidcConfig: {
            clientId: 'synth-client-id',
            clientSecret: 'synth-client-secret-32bytes-minimum-ok',
            authorizationEndpoint: `https://idp.${domain}/oauth2/v1/authorize`,
            tokenEndpoint: `https://idp.${domain}/oauth2/v1/token`,
            discoveryEndpoint: `https://idp.${domain}/.well-known/openid-configuration`,
          },
        }),
      },
    );
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as {
      verificationToken: string;
    };

    const verifyDomainRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/enterprise/sso/providers/okta-mfa-${suffix}/verify-domain`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ verificationToken: regBody.verificationToken }),
      },
    );
    expect(verifyDomainRes.status).toBe(200);

    // SSO user signs in through IdP callback — succeeds directly without local TOTP prompt
    const ssoLoginRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/enterprise/sso/callback',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: `okta-mfa-${suffix}`,
          protocol: 'oidc',
          email: `staff.sso.${suffix}@${domain}`,
          name: 'Synthetic SSO Staff',
          subject: `sub_sso_${suffix}`,
        }),
      },
    );
    expect(ssoLoginRes.status).toBe(200);
    const ssoBody = (await ssoLoginRes.json()) as {
      role?: string;
      organizationId?: string;
      twoFactorRedirect?: boolean;
    };
    expect(ssoBody.twoFactorRedirect).not.toBe(true);
    expect(ssoBody.role).toBe('viewer');
    expect(ssoBody.organizationId).toBe(orgBody.id);
    expect(collectCookieJar(ssoLoginRes)).toContain('better-auth.session_token');
  });
});
