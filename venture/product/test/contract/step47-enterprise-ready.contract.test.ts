/**
 * Step 47 Phase 1 — Failing-First Enterprise Ready (Better Auth SSO OIDC+SAML,
 * SEC-02 Role Guard, Sandbox Tenant Forced-RLS Wall & Docs/CI Wiring) Contract Suite.
 *
 * Written BEFORE any Step 47 `src/` edits, `@better-auth/sso` install, or
 * `019_step47_enterprise_sso_and_sandbox.sql` creation/execution.
 *
 * Proves at $0.00 cost on Node 24 + Neon `dev`:
 * - ENT-CONTRACT-01: `@better-auth/sso` is installed in `package.json` (matching `1.7.x`),
 *   migration `019_step47_enterprise_sso_and_sandbox.sql` exists, adds `"ssoProvider"`,
 *   extends `companies.tenant_kind` for `'sandbox'`, registers `org_ledger_desk_sandbox`,
 *   creates Forced-RLS `sandbox_reset_runs` under `ledger_desk_app` (`NOBYPASSRLS`), and
 *   matches live Neon `dev` schema.
 * - ENT-CONTRACT-02: `src/auth/sso.ts` enforces OIDC + SAML 2.0 validation, strict
 *   one-provider-to-one-organization domain binding (rejecting cross-org domain hijacking),
 *   least-privilege default role `'viewer'` (never auto-`'owner'`), and `SEC-02` lock on
 *   `'reviewer'` (`verified_reviewers` required).
 * - ENT-CONTRACT-03: Live Neon `dev` Forced-RLS Sandbox Isolation Wall — `org_ledger_desk_sandbox`
 *   under `ledger_desk_app` (`NOBYPASSRLS`) sees `0` rows of synthetic customer `org_synth_cust_47_*`
 *   across customer tables while `org_synth_cust_47_*` sees `0` rows of `org_ledger_desk_sandbox`.
 * - ENT-CONTRACT-04: `src/sandbox/index.ts` exports `SANDBOX_TENANT_ORG_ID`, `SANDBOX_RESET_CRON_EXPRESSION`
 *   (`'0 4 * * *'`), deterministic synthetic seed dataset (`5` entries, `2` open Suspense questions,
 *   zero PII), and fail-closed guard refusing to reset any `customer` or `internal` organization.
 * - ENT-CONTRACT-05: `src/auth/index.ts` wires `@better-auth/sso` (`sso(` plugin with
 *   `organizationProvisioning` defaulting to `'viewer'`) and includes `ssoProvider` in
 *   `BetterAuthMemoryStore`.
 * - ENT-CONTRACT-06: Step 47 enterprise & product deliverables exist with zero PII/real names
 *   (`gap-analysis.md`, `support-playbook.md`, `service-levels.md`, `demo.md`, all 8
 *   `venture/docs/product/*.md` files) AND `stores.md`, `delete-company.ts`, and
 *   `.github/workflows/ci.yml` are wired for migration `019` / Step 47 suites.
 *
 * PRIVACY RAIL: 100% synthetic tenants (`org_synth_cust_47_*`, `org_ledger_desk_sandbox`),
 * zero PII, zero real company names, zero customer data, zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const repoRoot = path.resolve(ventureRoot, '..');
const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');
const authSrcDir = path.join(productRoot, 'src', 'auth');
const sandboxSrcDir = path.join(productRoot, 'src', 'sandbox');

const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const REAL_EMAIL_RE = /[A-Z0-9._%+-]+@(?!synth\.ledgerdesk\.test\b|sandbox\.ledgerdesk\.test\b|example\.com\b)[A-Z0-9.-]+\.[A-Z]{2,}/i;

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
}

function normalizePgUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 47: Enterprise Ready — SSO, Sandbox Forced-RLS & Deliverables Contract Suite', () => {
  it('ENT-CONTRACT-01: @better-auth/sso is installed and migration 019 creates ssoProvider, sandbox tenant_kind & Forced-RLS sandbox_reset_runs on Neon dev', async () => {
    const pkgPath = path.join(productRoot, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(
      pkg.dependencies?.['@better-auth/sso'],
      'Missing @better-auth/sso dependency in venture/product/package.json',
    ).toMatch(/^[\^~]?1\.7\./);

    const migration019Path = path.join(
      migrationsDir,
      '019_step47_enterprise_sso_and_sandbox.sql',
    );
    expect(
      fs.existsSync(migration019Path),
      'Missing migration 019_step47_enterprise_sso_and_sandbox.sql',
    ).toBe(true);

    const sql = fs.readFileSync(migration019Path, 'utf8');
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS "ssoProvider"/i);
    expect(sql).toMatch(/"providerId"/);
    expect(sql).toMatch(/"oidcConfig"/);
    expect(sql).toMatch(/"samlConfig"/);
    expect(sql).toMatch(/"organizationId"/);
    expect(sql).toMatch(/org_ledger_desk_sandbox/);
    expect(sql).toMatch(/'sandbox'/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS sandbox_reset_runs\b/i);
    expect(sql).toMatch(/FORCE ROW LEVEL SECURITY/i);

    const dbUrl = normalizePgUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    try {
      const ssoTbl = await pool.query<{ exists: string | null }>(
        `SELECT to_regclass('public."ssoProvider"') AS exists`,
      );
      expect(ssoTbl.rows[0]?.exists).toBe('"ssoProvider"');

      const resetTbl = await pool.query<{
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
      }>(
        `SELECT relrowsecurity, relforcerowsecurity
           FROM pg_class
          WHERE relname = 'sandbox_reset_runs'`,
      );
      expect(resetTbl.rows[0]?.relrowsecurity).toBe(true);
      expect(resetTbl.rows[0]?.relforcerowsecurity).toBe(true);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE ledger_desk_app');
        await client.query(
          `SELECT set_config('app.current_org_id', 'org_ledger_desk_sandbox', true)`,
        );
        const companyRes = await client.query<{
          org_id: string;
          tenant_kind: string;
        }>(
          `SELECT org_id, tenant_kind FROM companies WHERE org_id = 'org_ledger_desk_sandbox'`,
        );
        expect(companyRes.rows).toHaveLength(1);
        expect(companyRes.rows[0]?.tenant_kind).toBe('sandbox');
        await client.query('COMMIT');
      } finally {
        client.release();
      }
    } finally {
      await pool.end();
    }
  });

  it('ENT-CONTRACT-02: src/auth/sso.ts enforces OIDC+SAML validation, domain anti-hijack, default viewer role, and SEC-02 reviewer lock', async () => {
    const ssoModPath = path.join(authSrcDir, 'sso.ts');
    expect(
      fs.existsSync(ssoModPath),
      'Missing src/auth/sso.ts module',
    ).toBe(true);

    const mod = (await import(pathToFileURL(ssoModPath).href)) as {
      SSO_DEFAULT_PROVISIONED_ROLE: string;
      validateSsoProviderRegistration: (input: {
        organizationId: string;
        providerId: string;
        protocol: 'oidc' | 'saml';
        issuer: string;
        domain: string;
        oidcConfig?: {
          clientId: string;
          clientSecret: string;
          authorizationEndpoint?: string;
          tokenEndpoint?: string;
        };
        samlConfig?: {
          entryPoint: string;
          cert: string;
          callbackUrl?: string;
        };
        existingProviders?: Array<{
          providerId: string;
          organizationId: string;
          domain: string;
        }>;
      }) =>
        | { ok: true; normalizedDomain: string; organizationId: string }
        | { ok: false; code: string; status: number; reason: string };
      resolveSsoProvisionedRole: (input: {
        claimedRole?: string | null;
        isVerifiedAccaReviewer: boolean;
      }) =>
        | { allowed: true; role: 'viewer' | 'reviewer' }
        | { allowed: false; code: string; role: 'viewer'; reason: string };
      assertSsoUserMatchesProviderOrg: (input: {
        userEmail: string;
        providerDomain: string;
        providerOrganizationId: string;
        targetOrganizationId: string;
      }) =>
        | { allowed: true }
        | { allowed: false; code: string; reason: string };
    };

    expect(mod.SSO_DEFAULT_PROVISIONED_ROLE).toBe('viewer');

    // Valid OIDC & SAML registrations succeed
    const oidcOk = mod.validateSsoProviderRegistration({
      organizationId: 'org_a_synth',
      providerId: 'oidc-org-a',
      protocol: 'oidc',
      issuer: 'https://idp.company-a.synth.test',
      domain: 'Company-A.Synth.Test',
      oidcConfig: {
        clientId: 'client-a-123',
        clientSecret: 'secret-a-1234567890',
      },
      existingProviders: [],
    });
    expect(oidcOk.ok).toBe(true);
    if (oidcOk.ok) {
      expect(oidcOk.normalizedDomain).toBe('company-a.synth.test');
    }

    const samlOk = mod.validateSsoProviderRegistration({
      organizationId: 'org_b_synth',
      providerId: 'saml-org-b',
      protocol: 'saml',
      issuer: 'https://saml.company-b.synth.test',
      domain: 'company-b.synth.test',
      samlConfig: {
        entryPoint: 'https://saml.company-b.synth.test/sso',
        cert: 'SYNTHETIC-X509-CERT-DATA',
      },
      existingProviders: [],
    });
    expect(samlOk.ok).toBe(true);

    // Cross-org domain hijack refused fail-closed (409)
    const hijack = mod.validateSsoProviderRegistration({
      organizationId: 'org_b_synth',
      providerId: 'hijack-a',
      protocol: 'oidc',
      issuer: 'https://evil.company-b.synth.test',
      domain: 'company-a.synth.test',
      oidcConfig: {
        clientId: 'evil-client',
        clientSecret: 'evil-secret-12345678',
      },
      existingProviders: [
        {
          providerId: 'oidc-org-a',
          organizationId: 'org_a_synth',
          domain: 'company-a.synth.test',
        },
      ],
    });
    expect(hijack.ok).toBe(false);
    if (!hijack.ok) {
      expect(hijack.status).toBe(409);
      expect(hijack.code).toBe('SSO_DOMAIN_ALREADY_CLAIMED');
    }

    // Default role is strictly viewer; never auto-owner; reviewer locked behind SEC-02
    const defaultRole = mod.resolveSsoProvisionedRole({
      isVerifiedAccaReviewer: false,
    });
    expect(defaultRole).toEqual({ allowed: true, role: 'viewer' });

    const ownerEscalation = mod.resolveSsoProvisionedRole({
      claimedRole: 'owner',
      isVerifiedAccaReviewer: false,
    });
    expect(ownerEscalation.allowed).toBe(false);
    expect(ownerEscalation.role).toBe('viewer');

    const unverifiedReviewer = mod.resolveSsoProvisionedRole({
      claimedRole: 'reviewer',
      isVerifiedAccaReviewer: false,
    });
    expect(unverifiedReviewer.allowed).toBe(false);
    if (!unverifiedReviewer.allowed) {
      expect(unverifiedReviewer.code).toBe(
        'SEC_02_UNVERIFIED_REVIEWER_BLOCKED',
      );
    }

    // Cross-org / cross-domain IdP join blocked fail-closed
    const crossOrg = mod.assertSsoUserMatchesProviderOrg({
      userEmail: 'staff@company-a.synth.test',
      providerDomain: 'company-a.synth.test',
      providerOrganizationId: 'org_a_synth',
      targetOrganizationId: 'org_b_synth',
    });
    expect(crossOrg.allowed).toBe(false);
    if (!crossOrg.allowed) {
      expect(crossOrg.code).toBe('SSO_ORG_BOUNDARY_DENIED');
    }

    const crossDomain = mod.assertSsoUserMatchesProviderOrg({
      userEmail: 'intruder@company-b.synth.test',
      providerDomain: 'company-a.synth.test',
      providerOrganizationId: 'org_a_synth',
      targetOrganizationId: 'org_a_synth',
    });
    expect(crossDomain.allowed).toBe(false);
  });

  it('ENT-CONTRACT-03: live Neon dev Forced-RLS isolates org_ledger_desk_sandbox from real/customer tenants bidirectionally', async () => {
    const dbUrl = normalizePgUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    const custOrgId = `org_synth_cust_47_${crypto.randomUUID().slice(0, 8)}`;
    const custEntryId = `ent_cust47_${crypto.randomUUID().slice(0, 8)}`;
    const resetRunId = `sbx_rst_${crypto.randomUUID().slice(0, 8)}`;

    try {
      // Seed throwaway customer org + ledger entry and a sandbox reset row
      const setup = await pool.connect();
      try {
        await setup.query('BEGIN');
        await setup.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [custOrgId],
        );
        await setup.query(
          `INSERT INTO companies (org_id, adapter_kind, tenant_kind)
           VALUES ($1, 'native-neon', 'customer')
           ON CONFLICT (org_id) DO NOTHING`,
          [custOrgId],
        );
        await setup.query(
          `INSERT INTO ledger_entries (
             entry_id, org_id, month, entry_date, direction,
             amount_minor, amount_pkr, currency, category, supplier, status, note, idempotency_key
           ) VALUES (
             $1, $2, '2026-12', '2026-12-10', 'out',
             9999900, '99999.00', 'PKR', 'supplier_stock_packaging',
             'Confidential Synth Customer Vendor', 'posted', 'Private customer note', $3
           )`,
          [custEntryId, custOrgId, `idem_${custEntryId}`],
        );
        await setup.query(
          `SELECT set_config('app.current_org_id', 'org_ledger_desk_sandbox', true)`,
        );
        await setup.query(
          `INSERT INTO sandbox_reset_runs (
             reset_run_id, org_id, triggered_by, seed_period,
             entries_seeded, open_suspense_seeded, status
           ) VALUES ($1, 'org_ledger_desk_sandbox', 'cron:0 4 * * *', '2026-12', 5, 2, 'completed')`,
          [resetRunId],
        );
        await setup.query('COMMIT');
      } finally {
        setup.release();
      }

      // 1. Sandbox under ledger_desk_app sees ZERO customer rows
      const sbxClient = await pool.connect();
      try {
        await sbxClient.query('BEGIN');
        await sbxClient.query('SET LOCAL ROLE ledger_desk_app');
        await sbxClient.query(
          `SELECT set_config('app.current_org_id', 'org_ledger_desk_sandbox', true)`,
        );
        const leakedLedger = await sbxClient.query(
          `SELECT entry_id FROM ledger_entries WHERE org_id = $1`,
          [custOrgId],
        );
        expect(leakedLedger.rows).toHaveLength(0);

        const ownResets = await sbxClient.query(
          `SELECT reset_run_id FROM sandbox_reset_runs WHERE reset_run_id = $1`,
          [resetRunId],
        );
        expect(ownResets.rows).toHaveLength(1);
        await sbxClient.query('COMMIT');
      } finally {
        sbxClient.release();
      }

      // 2. Customer under ledger_desk_app sees ZERO sandbox_reset_runs rows
      const custClient = await pool.connect();
      try {
        await custClient.query('BEGIN');
        await custClient.query('SET LOCAL ROLE ledger_desk_app');
        await custClient.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [custOrgId],
        );
        const leakedReset = await custClient.query(
          `SELECT reset_run_id FROM sandbox_reset_runs WHERE org_id = 'org_ledger_desk_sandbox'`,
        );
        expect(leakedReset.rows).toHaveLength(0);
        await custClient.query('COMMIT');
      } finally {
        custClient.release();
      }
    } finally {
      // Clean up throwaway synthetic rows
      const cleanup = await pool.connect();
      try {
        await cleanup.query('BEGIN');
        await cleanup.query(
          `SELECT set_config('app.current_org_id', 'org_ledger_desk_sandbox', true)`,
        );
        await cleanup.query(
          `DELETE FROM sandbox_reset_runs WHERE reset_run_id = $1`,
          [resetRunId],
        );
        await cleanup.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [custOrgId],
        );
        await cleanup.query(`DELETE FROM ledger_entries WHERE org_id = $1`, [
          custOrgId,
        ]);
        await cleanup.query(`DELETE FROM companies WHERE org_id = $1`, [
          custOrgId,
        ]);
        await cleanup.query('COMMIT');
      } catch {
        await cleanup.query('ROLLBACK');
      } finally {
        cleanup.release();
      }
      await pool.end();
    }
  });

  it('ENT-CONTRACT-04: src/sandbox/index.ts exports deterministic synthetic seed dataset, nightly 0 4 * * * schedule, and sandbox-only reset guard', async () => {
    const sandboxModPath = path.join(sandboxSrcDir, 'index.ts');
    expect(
      fs.existsSync(sandboxModPath),
      'Missing src/sandbox/index.ts module',
    ).toBe(true);

    const mod = (await import(pathToFileURL(sandboxModPath).href)) as {
      SANDBOX_TENANT_ORG_ID: string;
      SANDBOX_RESET_CRON_EXPRESSION: string;
      SANDBOX_ACTIVE_PERIOD: string;
      buildSandboxSeedDataset: () => {
        orgId: string;
        companyName: string;
        syntheticOnly: boolean;
        periodMonth: string;
        demoAccounts: Array<{ email: string; role: 'owner' | 'viewer' }>;
        entries: Array<{
          entryId: string;
          category: string;
          amountMinor: number;
          currency: string;
          flag?: string;
        }>;
      };
      assertSandboxResetAllowed: (orgId: string) =>
        | { allowed: true }
        | { allowed: false; code: string; reason: string };
    };

    expect(mod.SANDBOX_TENANT_ORG_ID).toBe('org_ledger_desk_sandbox');
    expect(mod.SANDBOX_RESET_CRON_EXPRESSION).toBe('0 4 * * *');
    expect(mod.SANDBOX_ACTIVE_PERIOD).toBe('2026-12');

    const seed = mod.buildSandboxSeedDataset();
    expect(seed.orgId).toBe('org_ledger_desk_sandbox');
    expect(seed.syntheticOnly).toBe(true);
    expect(seed.entries).toHaveLength(5);
    const openSuspense = seed.entries.filter((e) => e.category === 'suspense');
    expect(openSuspense).toHaveLength(2);
    for (const acct of seed.demoAccounts) {
      expect(acct.email).toMatch(/@sandbox\.ledgerdesk\.test$/);
    }

    const seedJson = JSON.stringify(seed);
    expect(PHONE_RE.test(seedJson)).toBe(false);
    expect(CNIC_RE.test(seedJson)).toBe(false);
    expect(REAL_EMAIL_RE.test(seedJson)).toBe(false);

    expect(mod.assertSandboxResetAllowed('org_ledger_desk_sandbox')).toEqual({
      allowed: true,
    });
    const refusedCust = mod.assertSandboxResetAllowed('org_synth_alpha');
    expect(refusedCust.allowed).toBe(false);
    const refusedInternal = mod.assertSandboxResetAllowed(
      'org_ledger_desk_internal',
    );
    expect(refusedInternal.allowed).toBe(false);
  });

  it('ENT-CONTRACT-05: src/auth/index.ts wires @better-auth/sso plugin with viewer default provisioning and ssoProvider store', () => {
    const authIndexPath = path.join(authSrcDir, 'index.ts');
    const src = fs.readFileSync(authIndexPath, 'utf8');
    expect(src).toMatch(/@better-auth\/sso/);
    expect(src).toMatch(/\bsso\(/);
    expect(src).toMatch(/ssoProvider/);
    expect(src).toMatch(/organizationProvisioning/);
    expect(src).toMatch(/defaultRole:\s*['"]viewer['"]/);
  });

  it('ENT-CONTRACT-06: Step 47 enterprise/product docs exist with zero PII, and stores.md, delete-company.ts & ci.yml are wired for migration 019', () => {
    const requiredDocs = [
      path.join(ventureRoot, 'docs', 'enterprise', 'gap-analysis.md'),
      path.join(ventureRoot, 'docs', 'enterprise', 'support-playbook.md'),
      path.join(ventureRoot, 'docs', 'enterprise', 'service-levels.md'),
      path.join(ventureRoot, 'docs', 'enterprise', 'demo.md'),
      path.join(ventureRoot, 'docs', 'product', 'getting-started.md'),
      path.join(ventureRoot, 'docs', 'product', 'roles-and-permissions.md'),
      path.join(ventureRoot, 'docs', 'product', 'review-screens.md'),
      path.join(ventureRoot, 'docs', 'product', 'connector-and-plugin.md'),
      path.join(ventureRoot, 'docs', 'product', 'api-and-integrations.md'),
      path.join(ventureRoot, 'docs', 'product', 'data-and-deletion.md'),
      path.join(ventureRoot, 'docs', 'product', 'data-protection.md'),
      path.join(ventureRoot, 'docs', 'product', 'faq.md'),
    ];

    for (const docPath of requiredDocs) {
      expect(fs.existsSync(docPath), `Missing doc ${docPath}`).toBe(true);
      const body = fs.readFileSync(docPath, 'utf8');
      expect(body.length).toBeGreaterThan(400);
      expect(PHONE_RE.test(body), `Phone PII in ${docPath}`).toBe(false);
      expect(CNIC_RE.test(body), `CNIC PII in ${docPath}`).toBe(false);
      expect(REAL_EMAIL_RE.test(body), `Real email PII in ${docPath}`).toBe(
        false,
      );
    }

    const gapDoc = fs.readFileSync(requiredDocs[0]!, 'utf8');
    expect(gapDoc).toMatch(/Account 1/);
    expect(gapDoc).toMatch(/Account 2/);
    expect(gapDoc).toMatch(/Account 3/);
    expect(gapDoc).toMatch(/REM-01/);
    expect(gapDoc).toMatch(/REM-04/);
    expect(gapDoc).toMatch(/CMEK/);

    const slaDoc = fs.readFileSync(requiredDocs[2]!, 'utf8');
    expect(slaDoc).toMatch(/99\.0%/);
    expect(slaDoc).toMatch(/99\.5%/);
    expect(slaDoc).toMatch(/25%/);
    expect(slaDoc).toMatch(/100%/);
    expect(slaDoc).toMatch(/ops_backup_delegate/);

    const dpDoc = fs.readFileSync(requiredDocs[10]!, 'utf8');
    expect(dpDoc).toMatch(/90\.7%/);
    expect(dpDoc).toMatch(/85\.0%/);
    expect(dpDoc).toMatch(/11 \/ 18/);
    expect(dpDoc).toMatch(/9 \/ 12/);

    // Phase 2 wiring checks (RED in Phase 1 until stores.md, delete-company.ts, ci.yml are updated)
    const storesMd = fs.readFileSync(
      path.join(productRoot, 'docs', 'stores.md'),
      'utf8',
    );
    expect(storesMd).toMatch(/ssoProvider/);
    expect(storesMd).toMatch(/sandbox_reset_runs/);

    const deleteCompanyTs = fs.readFileSync(
      path.join(productRoot, 'scripts', 'delete-company.ts'),
      'utf8',
    );
    expect(deleteCompanyTs).toMatch(/ssoProvider/);
    expect(deleteCompanyTs).toMatch(/sandbox_reset_runs/);

    const ciYml = fs.readFileSync(
      path.join(repoRoot, '.github', 'workflows', 'ci.yml'),
      'utf8',
    );
    expect(ciYml).toMatch(/001-019\+/);
  });

  it('ENT-CONTRACT-07 (Phase 3 Option C): enforces DNS TXT domain verification, production unsigned-callback refusal, and procurement-hardened docs', async () => {
    const ssoModPath = path.join(authSrcDir, 'sso.ts');
    const mod = (await import(pathToFileURL(ssoModPath).href)) as {
      buildSsoDomainVerificationToken: (input: {
        organizationId: string;
        providerId: string;
        domain: string;
        secret: string;
      }) => Promise<string>;
      assertSsoDomainVerified: (input: {
        domainVerified: boolean;
        domain: string;
        providerId: string;
      }) =>
        | { allowed: true }
        | { allowed: false; status: number; code: string; reason: string };
      assertSsoCallbackTransportAllowed: (input: {
        allowLocalDevOauth: boolean;
        hasSignedAssertionHeader?: boolean;
      }) =>
        | { allowed: true }
        | { allowed: false; status: number; code: string; reason: string };
    };

    const tok1 = await mod.buildSsoDomainVerificationToken({
      organizationId: 'org_a',
      providerId: 'oidc-a',
      domain: 'Firm-A.Synth.Test',
      secret: 'unit-test-secret-32-characters-minimum',
    });
    const tok2 = await mod.buildSsoDomainVerificationToken({
      organizationId: 'org_a',
      providerId: 'oidc-a',
      domain: 'firm-a.synth.test',
      secret: 'unit-test-secret-32-characters-minimum',
    });
    expect(tok1).toMatch(/^ledger-desk-sso-verify=[a-f0-9]{32}$/);
    expect(tok1).toBe(tok2);

    const unverified = mod.assertSsoDomainVerified({
      domainVerified: false,
      domain: 'firm-a.synth.test',
      providerId: 'oidc-a',
    });
    expect(unverified.allowed).toBe(false);
    if (!unverified.allowed) {
      expect(unverified.status).toBe(403);
      expect(unverified.code).toBe('SSO_DOMAIN_UNVERIFIED');
    }
    expect(
      mod.assertSsoDomainVerified({
        domainVerified: true,
        domain: 'firm-a.synth.test',
        providerId: 'oidc-a',
      }),
    ).toEqual({ allowed: true });

    const prodUnsigned = mod.assertSsoCallbackTransportAllowed({
      allowLocalDevOauth: false,
    });
    expect(prodUnsigned.allowed).toBe(false);
    if (!prodUnsigned.allowed) {
      expect(prodUnsigned.status).toBe(403);
      expect(prodUnsigned.code).toBe('SSO_UNSIGNED_CALLBACK_FORBIDDEN');
    }
    expect(
      mod.assertSsoCallbackTransportAllowed({ allowLocalDevOauth: true }),
    ).toEqual({ allowed: true });

    // Verify all 5 procurement-hardened docs reflect Option C terms cleanly
    const slaDoc = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'enterprise', 'service-levels.md'),
      'utf8',
    );
    expect(slaDoc).toMatch(/2 consecutive calendar months/i);
    expect(slaDoc).toMatch(/3×–6×/);
    expect(slaDoc).toMatch(/12-Month Price Lock/i);
    expect(slaDoc).toMatch(/90 calendar days/i);
    expect(slaDoc).toMatch(/48 hours/i);

    const rolesDoc = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'product', 'roles-and-permissions.md'),
      'utf8',
    );
    expect(rolesDoc).toMatch(/SSO_DOMAIN_UNVERIFIED/);
    expect(rolesDoc).toMatch(/SSO_UNSIGNED_CALLBACK_FORBIDDEN/);

    const deletionDoc = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'product', 'data-and-deletion.md'),
      'utf8',
    );
    expect(deletionDoc).toMatch(/data controller/i);
  });
});
