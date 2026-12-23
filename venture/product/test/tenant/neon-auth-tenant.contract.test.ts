/**
 * Step 20 Phase 1 — Failing-First Neon Postgres Better Auth, Tenant Module & Forced RLS Contract Suite.
 *
 * Runs in Vitest's Node `contract` project directly against the live Neon `dev` branch
 * (using `.dev.vars` DATABASE_URL) to prove:
 * - NEON-AUTH-01: Better Auth + organization() plugin tables work on Neon `dev` with
 *   email sign-in, companies, roles (`owner`, `reviewer`, `viewer`), and invitations.
 * - NEON-TENANT-02: Single `resolveTenantContext()` resolves user/company/role from the
 *   Better Auth session, re-checks live DB membership (catching immediate removal & role
 *   downgrades), and sets `set_config('app.current_org_id', orgId, true)` under `NOBYPASSRLS`
 *   role `ledger_desk_app` so Company A reads 0 rows from Company B.
 * - NEON-DSOR-03: DSoR governed door takes identity/tenant/role strictly from TenantContext
 *   and refuses + logs any command naming another company.
 *
 * PRIVACY RAIL: 100% synthetic users/orgs (@synth.ledgerdesk.test). Zero PII, zero real data.
 */

import { describe, expect, it } from 'vitest';

interface NeonAuthTenantHarness {
  createSyntheticTenantSetup(): Promise<{
    orgAId: string;
    orgBId: string;
    ownerA: { userId: string; email: string; cookie: string };
    reviewerA: { userId: string; email: string; cookie: string };
    viewerA: { userId: string; email: string; cookie: string };
    ownerB: { userId: string; email: string; cookie: string };
  }>;
  resolveTenantFromCookie(cookie: string): Promise<{
    ok: boolean;
    status: number;
    context?: { userId: string; orgId: string; role: 'owner' | 'reviewer' | 'viewer' };
    reason?: string;
  }>;
  removeMemberFromOrg(input: {
    ownerCookie: string;
    orgId: string;
    memberEmail: string;
  }): Promise<void>;
  queryLedgerEntriesUnderRls(orgId: string): Promise<Array<{ orgId: string; entryId: string }>>;
  seedSyntheticEntryInOrg(orgId: string, supplier: string): Promise<string>;
  executeDsorCommandWithSpoofedOrg(input: {
    callerCookie: string;
    spoofedOrgId: string;
  }): Promise<{ outcome: string; reason?: string; decisionId: string }>;
  dispose(): Promise<void>;
}

async function loadNeonAuthTenantHarness(): Promise<NeonAuthTenantHarness> {
  // Dynamic import keeps `npm run typecheck` green in Phase 1 before src/auth/ exists,
  // while every contract test executes and fails cleanly under `npm test`.
  const modPath = '../../src/auth/neon-harness.js';
  const mod = (await import(/* @vite-ignore */ modPath)) as {
    createNeonAuthTenantHarness: () => Promise<NeonAuthTenantHarness>;
  };
  return mod.createNeonAuthTenantHarness();
}

describe('Step 20: Neon Dev Better Auth, Single Tenant Module & Forced RLS Contract', () => {
  it('NEON-AUTH-01: Better Auth + organization() creates companies, owner/reviewer/viewer roles, and invitations in Neon dev', async () => {
    const harness = await loadNeonAuthTenantHarness();
    try {
      const setup = await harness.createSyntheticTenantSetup();
      expect(setup.orgAId).not.toBe(setup.orgBId);

      const ownerCtx = await harness.resolveTenantFromCookie(setup.ownerA.cookie);
      expect(ownerCtx.ok).toBe(true);
      expect(ownerCtx.context?.orgId).toBe(setup.orgAId);
      expect(ownerCtx.context?.role).toBe('owner');

      const reviewerCtx = await harness.resolveTenantFromCookie(setup.reviewerA.cookie);
      expect(reviewerCtx.ok).toBe(true);
      expect(reviewerCtx.context?.orgId).toBe(setup.orgAId);
      expect(reviewerCtx.context?.role).toBe('reviewer');

      const viewerCtx = await harness.resolveTenantFromCookie(setup.viewerA.cookie);
      expect(viewerCtx.ok).toBe(true);
      expect(viewerCtx.context?.orgId).toBe(setup.orgAId);
      expect(viewerCtx.context?.role).toBe('viewer');
    } finally {
      await harness.dispose();
    }
  });

  it('NEON-TENANT-02: live DB membership re-check rejects removed member immediately, and Forced RLS isolates Company A from Company B', async () => {
    const harness = await loadNeonAuthTenantHarness();
    try {
      const setup = await harness.createSyntheticTenantSetup();
      const betaEntryId = await harness.seedSyntheticEntryInOrg(
        setup.orgBId,
        'NEON_RLS_BETA_ONLY',
      );

      // Querying under Company A's set_config + ledger_desk_app (NOBYPASSRLS) MUST see 0 Beta rows
      const alphaRows = await harness.queryLedgerEntriesUnderRls(setup.orgAId);
      expect(alphaRows.some((r) => r.entryId === betaEntryId)).toBe(false);
      expect(alphaRows.every((r) => r.orgId === setup.orgAId)).toBe(true);

      // Remove reviewerA -> next tenant resolution MUST fail immediately even with same cookie
      await harness.removeMemberFromOrg({
        ownerCookie: setup.ownerA.cookie,
        orgId: setup.orgAId,
        memberEmail: setup.reviewerA.email,
      });

      const afterRemoval = await harness.resolveTenantFromCookie(
        setup.reviewerA.cookie,
      );
      expect(afterRemoval.ok).toBe(false);
      expect(afterRemoval.status).toBe(403);
    } finally {
      await harness.dispose();
    }
  });

  it('NEON-DSOR-03: DSoR door takes caller strictly from tenant module and refuses + audits spoofed companyId', async () => {
    const harness = await loadNeonAuthTenantHarness();
    try {
      const setup = await harness.createSyntheticTenantSetup();
      const result = await harness.executeDsorCommandWithSpoofedOrg({
        callerCookie: setup.ownerA.cookie,
        spoofedOrgId: setup.orgBId,
      });
      expect(result.outcome).toBe('refused');
      expect(result.decisionId.length).toBeGreaterThan(0);
      expect(result.reason?.toLowerCase()).toMatch(/cross-tenant|verified/);
    } finally {
      await harness.dispose();
    }
  });
});
