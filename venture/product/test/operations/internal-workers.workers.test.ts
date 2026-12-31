/**
 * Step 46 Phase 1 — Failing-First Internal Operations Workers Cloudflare Workers Runtime Suite.
 *
 * Written BEFORE any `/api/v1/admin/internal-ops/*` routes exist in `src/index.ts`.
 * Proves against the REAL Cloudflare Worker (`SELF.fetch`) at $0.00 cost with 100% synthetic data:
 * - INTW-WORKER-01: Control-plane bootstrap (`POST /api/v1/admin/internal-ops/bootstrap`) rejects
 *   unauthenticated (`401`) and customer tenant cookies (`403`), registers `org_ledger_desk_internal`,
 *   and seeds both `internal-support-triage` and `internal-renewal-tracker` worker definitions
 *   (`GET /api/v1/admin/internal-ops/workers`).
 * - INTW-WORKER-02: Support Triage Worker (`POST /api/v1/admin/internal-ops/support-triage`) handles
 *   routine KSoR/docs questions & `Sev-2` bugs autonomously with idempotent replay (`duplicate: true`),
 *   enforces fail-closed `403` on forbidden tools/data classes and `400` on PII, and creates signed-link
 *   escalations to `founder_emergency_only` (`30m`), `acca_domain_reviewer` (`240m`), and
 *   `ops_backup_delegate` (`1440m`).
 * - INTW-WORKER-03: Renewal & Contract-of-Success Tracker (`POST /api/v1/admin/internal-ops/renewal-tracker`)
 *   evaluates `<= 30`-day renewals & pilot transitions, generates `draft_only` reminders & review packs
 *   idempotently, escalates pricing concessions & churn risks (`ops_backup_delegate`, `1440m`) and SLA
 *   breaches (`acca_domain_reviewer`, `240m`), and returns `403` on forbidden tools.
 * - INTW-WORKER-04: Signed-link escalation resolution (`POST /api/v1/admin/internal-ops/escalations/:id/resolve`)
 *   fails closed on tampered tokens (`403`), wrong target role (`403`), and expired SLA windows via
 *   test clock header (`409 ESCALATION_SLA_EXPIRED` -> `sla_breached`), while approving valid in-SLA tokens.
 * - INTW-WORKER-05: Strict Tenant Isolation (Internal Tenant vs. Customer Tenant) — customer company A's
 *   recorded expenses cannot be queried by internal workers (`403 CROSS_TENANT_DENIED`), and customer
 *   company A's owner/viewer receive `403` on `/api/v1/admin/internal-ops/*`.
 * - INTW-WORKER-06: Deterministic 5-working-day synthetic week-away rehearsal
 *   (`POST /api/v1/admin/internal-ops/week-away-rehearsal`) runs `Day 1`..`Day 5` through both workers,
 *   returns `mode: 'SYNTHETIC_REHEARSAL_PRE_DEPLOY'`, zero unapproved actions, surfaced stalls + fixes,
 *   and zero PII.
 *
 * PRIVACY RAIL: 100% synthetic companies (`@synth.ledgerdesk.test`), zero PII, zero real customer
 * data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';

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
  const password = `SynthIntW!2026_${suffix}`;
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
        name: `Synthetic Cust Org ${tag.toUpperCase()}`,
        slug: `synth-cust-${suffix}`,
      }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const org = z.object({ id: z.string().min(1) }).parse(await createOrgRes.json());
  let ownerCookie = mergeCookies(ownerRaw.cookie, createOrgRes);

  const setActiveOwner = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerCookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveOwner.status).toBe(200);
  ownerCookie = mergeCookies(ownerCookie, setActiveOwner);

  const inviteRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/invite-member',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: ownerCookie },
      body: JSON.stringify({
        email: viewerRaw.email,
        role: 'viewer',
        organizationId: org.id,
      }),
    },
  );
  expect(inviteRes.status).toBe(200);
  const inv = z.object({ id: z.string().min(1) }).parse(await inviteRes.json());

  const acceptRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/accept-invitation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerRaw.cookie },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(acceptRes.status).toBe(200);
  let viewerCookie = mergeCookies(viewerRaw.cookie, acceptRes);

  const setActiveViewer = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: viewerCookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveViewer.status).toBe(200);
  viewerCookie = mergeCookies(viewerCookie, setActiveViewer);

  return {
    orgId: org.id,
    owner: { ...ownerRaw, cookie: ownerCookie },
    viewer: { ...viewerRaw, cookie: viewerCookie },
  };
}

function adminHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-platform-admin-secret': DEV_PLATFORM_ADMIN_SECRET,
    ...(extra ?? {}),
  };
}

describe('Step 46: Internal Operations Workers — Cloudflare Workers Runtime Suite', () => {
  it('INTW-WORKER-01: bootstrap registers org_ledger_desk_internal & both internal workers and blocks unauthenticated/tenant callers', async () => {
    const unauth = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
    );
    expect(unauth.status).toBe(401);

    const cust = await createSynthCompany('w46-auth');
    const tenantBlocked = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: cust.owner.cookie },
        body: '{}',
      },
    );
    expect(tenantBlocked.status).toBe(403);

    const boot = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap',
      { method: 'POST', headers: adminHeaders(), body: '{}' },
    );
    expect(boot.status).toBe(200);
    const bootBody = (await boot.json()) as {
      ok: boolean;
      internalOrgId: string;
      workers: Array<{ workerKey: string; allowedDataClasses: string[] }>;
    };
    expect(bootBody.ok).toBe(true);
    expect(bootBody.internalOrgId).toBe('org_ledger_desk_internal');
    expect(bootBody.workers.map((w) => w.workerKey).sort()).toEqual([
      'internal-renewal-tracker',
      'internal-support-triage',
    ]);

    const listRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/workers',
      { headers: adminHeaders() },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      internalOrgId: string;
      workers: Array<{ workerKey: string; status: string }>;
    };
    expect(listBody.internalOrgId).toBe('org_ledger_desk_internal');
    expect(listBody.workers.map((w) => w.workerKey).sort()).toEqual([
      'internal-renewal-tracker',
      'internal-support-triage',
    ]);
  });

  it('INTW-WORKER-02: Support Triage worker executes autonomously with idempotency, refuses out-of-contract actions 403, and creates signed SLA escalations', async () => {
    await SELF.fetch('https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap', {
      method: 'POST',
      headers: adminHeaders(),
      body: '{}',
    });

    const idemKey = `sup-worker-idem-${crypto.randomUUID().slice(0, 8)}`;
    const first = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: idemKey,
          category: 'docs_or_ksor',
          summary: 'How does Ledger Desk treat internal Easypaisa to bank transfers?',
        }),
      },
    );
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      runId: string;
      duplicate: boolean;
      decisionOutcome: string;
      escalation: unknown;
    };
    expect(firstBody.duplicate).toBe(false);
    expect(firstBody.decisionOutcome).toBe('handled_autonomously');
    expect(firstBody.escalation).toBeNull();

    // Replay returns identical runId with duplicate: true
    const replay = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: idemKey,
          category: 'docs_or_ksor',
          summary: 'How does Ledger Desk treat internal Easypaisa to bank transfers?',
        }),
      },
    );
    expect(replay.status).toBe(200);
    const replayBody = (await replay.json()) as {
      runId: string;
      duplicate: boolean;
    };
    expect(replayBody.duplicate).toBe(true);
    expect(replayBody.runId).toBe(firstBody.runId);

    // Forbidden tool -> 403
    const forbidden = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: `sup-forbid-${crypto.randomUUID().slice(0, 8)}`,
          category: 'billing_or_refund',
          summary: 'Issue refund directly',
          requestedTool: 'issue_refund',
        }),
      },
    );
    expect(forbidden.status).toBe(403);

    // PII rejected fail closed -> 400
    const pii = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: `sup-pii-${crypto.randomUUID().slice(0, 8)}`,
          category: 'docs_or_ksor',
          summary: 'Please call 0300-1234567 about this ticket',
        }),
      },
    );
    expect(pii.status).toBe(400);

    // Sev-0 escalates to founder_emergency_only (30m)
    const sev0 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: `sup-sev0-${crypto.randomUUID().slice(0, 8)}`,
          category: 'bug_report',
          summary: 'Cross-tenant isolation alert triggered by canary probe',
          bugFlags: { crossTenantLeak: true },
          isOvernightPkt: false,
        }),
      },
    );
    expect(sev0.status).toBe(200);
    const sev0Body = (await sev0.json()) as {
      decisionOutcome: string;
      escalation: { targetRole: string; slaMinutes: number; signedToken: string };
    };
    expect(sev0Body.decisionOutcome).toBe('escalated');
    expect(sev0Body.escalation.targetRole).toBe('founder_emergency_only');
    expect(sev0Body.escalation.slaMinutes).toBe(30);
    expect(sev0Body.escalation.signedToken).toMatch(/\./);
  });

  it('INTW-WORKER-03: Renewal & Contract-of-Success worker drafts compliant renewals idempotently, escalates concessions/SLA breaches, and blocks forbidden tools 403', async () => {
    await SELF.fetch('https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap', {
      method: 'POST',
      headers: adminHeaders(),
      body: '{}',
    });

    const idemKey = `ren-worker-ok-${crypto.randomUUID().slice(0, 8)}`;
    const okRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/renewal-tracker',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: idemKey,
          accountRef: 'ACCT-SYNTH-W01',
          stage: 'pilot_month_1',
          daysUntilRenewal: 12,
          monthlyFeePkr: 3500,
          onTimeCloseMet: true,
          clarifyingQuestionsCount: 3,
          accaReviewMinutes: 25,
          founderPrepMinutes: 28,
          pricingConcessionRequested: false,
          churnRiskSignal: false,
        }),
      },
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as {
      runId: string;
      duplicate: boolean;
      decisionOutcome: string;
      deliveryMode: string;
      escalation: unknown;
    };
    expect(okBody.duplicate).toBe(false);
    expect(okBody.decisionOutcome).toBe('handled_autonomously');
    expect(okBody.deliveryMode).toBe('draft_only');
    expect(okBody.escalation).toBeNull();

    // Replay returns duplicate: true with same runId
    const replay = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/renewal-tracker',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: idemKey,
          accountRef: 'ACCT-SYNTH-W01',
          stage: 'pilot_month_1',
          daysUntilRenewal: 12,
          monthlyFeePkr: 3500,
          onTimeCloseMet: true,
          clarifyingQuestionsCount: 3,
          accaReviewMinutes: 25,
          founderPrepMinutes: 28,
          pricingConcessionRequested: false,
          churnRiskSignal: false,
        }),
      },
    );
    expect(replay.status).toBe(200);
    const replayBody = (await replay.json()) as { runId: string; duplicate: boolean };
    expect(replayBody.duplicate).toBe(true);
    expect(replayBody.runId).toBe(okBody.runId);

    // SLA breach escalates to acca_domain_reviewer (Phase 3 Q2: 48h batched = 2880m)
    const sla = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/renewal-tracker',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: `ren-sla-${crypto.randomUUID().slice(0, 8)}`,
          accountRef: 'ACCT-SYNTH-W02',
          stage: 'pilot_month_1',
          daysUntilRenewal: 6,
          monthlyFeePkr: 3500,
          onTimeCloseMet: true,
          clarifyingQuestionsCount: 11,
          accaReviewMinutes: 41,
          founderPrepMinutes: 30,
          pricingConcessionRequested: false,
          churnRiskSignal: false,
        }),
      },
    );
    expect(sla.status).toBe(200);
    const slaBody = (await sla.json()) as {
      decisionOutcome: string;
      escalation: { targetRole: string; slaMinutes: number };
    };
    expect(slaBody.decisionOutcome).toBe('escalated');
    expect(slaBody.escalation.targetRole).toBe('acca_domain_reviewer');
    expect(slaBody.escalation.slaMinutes).toBe(2880);

    // Forbidden tool change_pricing_tier -> 403
    const forbid = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/renewal-tracker',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: `ren-forbid-${crypto.randomUUID().slice(0, 8)}`,
          accountRef: 'ACCT-SYNTH-W03',
          stage: 'active_monthly',
          daysUntilRenewal: 8,
          monthlyFeePkr: 3500,
          onTimeCloseMet: true,
          clarifyingQuestionsCount: 2,
          accaReviewMinutes: 20,
          founderPrepMinutes: 20,
          requestedTool: 'change_pricing_tier',
        }),
      },
    );
    expect(forbid.status).toBe(403);
  });

  it('INTW-WORKER-04: escalation resolution verifies signed link & targetRole and fails closed on tampering, role mismatch, or SLA expiry', async () => {
    await SELF.fetch('https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap', {
      method: 'POST',
      headers: adminHeaders(),
      body: '{}',
    });

    const t0 = '2026-12-31T08:00:00.000Z';
    const created = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': t0 }),
        body: JSON.stringify({
          idempotencyKey: `sup-resolve-${crypto.randomUUID().slice(0, 8)}`,
          category: 'accounting_advice',
          summary: 'Disputed FBR withholding classification requires ACCA decision',
        }),
      },
    );
    expect(created.status).toBe(200);
    const esc = (
      (await created.json()) as {
        escalation: {
          escalationId: string;
          targetRole: string;
          signedToken: string;
        };
      }
    ).escalation;

    // 1. Wrong role -> 403
    const wrongRole = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${esc.escalationId}/resolve`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2026-12-31T09:00:00.000Z' }),
        body: JSON.stringify({
          token: esc.signedToken,
          actingRole: 'ops_backup_delegate',
          decision: 'approved',
          note: 'Attempt by wrong role',
        }),
      },
    );
    expect(wrongRole.status).toBe(403);

    // 2. Tampered signature -> 403
    const tampered = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${esc.escalationId}/resolve`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2026-12-31T09:00:00.000Z' }),
        body: JSON.stringify({
          token: `${esc.signedToken}tamper`,
          actingRole: 'acca_domain_reviewer',
          decision: 'approved',
          note: 'Tampered token attempt',
        }),
      },
    );
    expect(tampered.status).toBe(403);

    // 3. Valid token within 4h SLA -> 200 approved
    const approved = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${esc.escalationId}/resolve`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2026-12-31T10:00:00.000Z' }),
        body: JSON.stringify({
          token: esc.signedToken,
          actingRole: 'acca_domain_reviewer',
          decision: 'approved',
          note: 'Clarified per KSoR Rule 18 scope boundary',
        }),
      },
    );
    expect(approved.status).toBe(200);
    const approvedBody = (await approved.json()) as { status: string };
    expect(approvedBody.status).toBe('approved');

    // 4. Separate urgent Sev-1 KSoR escalation resolved AFTER 240m SLA -> 409 ESCALATION_SLA_EXPIRED
    const created2 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': t0 }),
        body: JSON.stringify({
          idempotencyKey: `sup-expire-${crypto.randomUUID().slice(0, 8)}`,
          category: 'bug_report',
          summary: 'Urgent Sev-1 KSoR Rule 10 accuracy issue for 4h expiry test',
          bugFlags: {
            blocksMonthlyCloseOrApproval: true,
            ksorAccuracyImplicated: true,
          },
        }),
      },
    );
    const esc2 = (
      (await created2.json()) as {
        escalation: { escalationId: string; signedToken: string };
      }
    ).escalation;

    const expired = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${esc2.escalationId}/resolve`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2026-12-31T12:30:00.000Z' }),
        body: JSON.stringify({
          token: esc2.signedToken,
          actingRole: 'acca_domain_reviewer',
          decision: 'approved',
          note: 'Late approval after 4h SLA expired',
        }),
      },
    );
    expect(expired.status).toBe(409);
    const expiredBody = (await expired.json()) as { code: string; status: string };
    expect(expiredBody.code).toBe('ESCALATION_SLA_EXPIRED');
    expect(expiredBody.status).toBe('sla_breached');
  });

  it('INTW-WORKER-05: strict tenant isolation blocks internal workers from customer org data and blocks customers from internal-ops endpoints', async () => {
    await SELF.fetch('https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap', {
      method: 'POST',
      headers: adminHeaders(),
      body: '{}',
    });

    const cust = await createSynthCompany('w46-iso');
    // Seed a real synthetic expense in Customer A
    const expRes = await SELF.fetch('https://ledger-desk.test/api/v1/expenses', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cust.owner.cookie },
      body: JSON.stringify({
        requestId: `req_w46_iso_${crypto.randomUUID().slice(0, 8)}`,
        month: '2026-12',
        date: '2026-12-18',
        amountPkr: '3200.00',
        currency: 'PKR',
        category: 'supplier_stock_packaging',
        supplier: 'SYNTH_POWER_CO',
        note: 'Private customer expense never visible to internal workers',
      }),
    });
    expect([200, 201]).toContain(expRes.status);

    // Internal worker attempting to target Customer A's orgId -> 403 CROSS_TENANT_DENIED
    const crossRead = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          idempotencyKey: `sup-xten-${crypto.randomUUID().slice(0, 8)}`,
          category: 'docs_or_ksor',
          summary: 'Inspect customer ledger entries',
          targetOrgId: cust.orgId,
        }),
      },
    );
    expect(crossRead.status).toBe(403);

    // Customer owner and viewer blocked from reading internal escalations -> 403
    const custOwnerEsc = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/escalations',
      { headers: { cookie: cust.owner.cookie } },
    );
    expect(custOwnerEsc.status).toBe(403);

    const custViewerEsc = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/escalations',
      { headers: { cookie: cust.viewer.cookie } },
    );
    expect(custViewerEsc.status).toBe(403);
  });

  it('INTW-WORKER-06: deterministic 5-working-day synthetic week-away rehearsal runs Day 1-Day 5 cleanly with zero unapproved actions and zero PII', async () => {
    await SELF.fetch('https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap', {
      method: 'POST',
      headers: adminHeaders(),
      body: '{}',
    });

    const res = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/week-away-rehearsal',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          startDate: '2027-01-04',
        }),
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      mode: string;
      internalOrgId: string;
      unapprovedActionsExecuted: number;
      days: Array<{
        dayLabel: string;
        eventsProcessed: number;
        escalationsCreated: number;
      }>;
      stallsIdentified: Array<{
        dayLabel: string;
        whatStalled: string;
        cause: string;
        fix: string;
      }>;
    };
    expect(body.mode).toBe('SYNTHETIC_REHEARSAL_PRE_DEPLOY');
    expect(body.internalOrgId).toBe('org_ledger_desk_internal');
    expect(body.unapprovedActionsExecuted).toBe(0);
    expect(body.days).toHaveLength(5);
    expect(body.days.map((d) => d.dayLabel)).toEqual([
      'Day 1',
      'Day 2',
      'Day 3',
      'Day 4',
      'Day 5',
    ]);
    expect(body.stallsIdentified.length).toBeGreaterThanOrEqual(2);
  });

  it('INTW-WORKER-07 (Phase 3 Q1-Q3 Option C): surfaces pendingSendDrafts on /escalations, re-issues expired tokens cleanly, auto-detects PKT overnight SLA, and hydrates INTERNAL_ESCALATION_SLA_BREACHED into Monday Weekly Brief', async () => {
    await SELF.fetch('https://ledger-desk.test/api/v1/admin/internal-ops/bootstrap', {
      method: 'POST',
      headers: adminHeaders(),
      body: '{}',
    });

    // 1. Q1: Compliant draft_only renewal reminder appears explicitly in `pendingSendDrafts` on GET /escalations
    const acctRef = `ACCT-P3-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const renRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/renewal-tracker',
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2027-01-04T06:00:00.000Z' }),
        body: JSON.stringify({
          idempotencyKey: `ren-p3-draft-${crypto.randomUUID().slice(0, 8)}`,
          accountRef: acctRef,
          stage: 'pilot_month_1',
          daysUntilRenewal: 10,
          monthlyFeePkr: 3500,
          onTimeCloseMet: true,
          clarifyingQuestionsCount: 3,
          accaReviewMinutes: 22,
          founderPrepMinutes: 25,
        }),
      },
    );
    expect(renRes.status).toBe(200);

    const escListRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/escalations',
      { headers: adminHeaders() },
    );
    expect(escListRes.status).toBe(200);
    const escListBody = (await escListRes.json()) as {
      pendingSendDrafts: Array<{
        accountRef: string;
        reviewRole: string;
        slaMinutes: number;
      }>;
    };
    const foundDraft = escListBody.pendingSendDrafts.find(
      (d) => d.accountRef === acctRef,
    );
    expect(foundDraft).toBeTruthy();
    expect(foundDraft?.reviewRole).toBe('ops_backup_delegate');
    expect(foundDraft?.slaMinutes).toBe(1440);

    // 2. Q3a: Sev-0 at 20:00 UTC (= 01:00 PKT) auto-selects 240m overnight SLA with NO manual isOvernightPkt flag
    const nightSev0 = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2027-01-08T20:00:00.000Z' }),
        body: JSON.stringify({
          idempotencyKey: `sup-p3-night-${crypto.randomUUID().slice(0, 8)}`,
          category: 'bug_report',
          summary: 'Automatic UTC+5 overnight Sev-0 probe',
          bugFlags: { crossTenantLeak: true },
        }),
      },
    );
    expect(nightSev0.status).toBe(200);
    const nightBody = (await nightSev0.json()) as {
      escalation: { slaMinutes: number; targetRole: string };
    };
    expect(nightBody.escalation.targetRole).toBe('founder_emergency_only');
    expect(nightBody.escalation.slaMinutes).toBe(240);

    // 3. Q2 + Q3b: Expire an urgent Sev-1 KSoR escalation -> Monday Weekly Brief hydrates INTERNAL_ESCALATION_SLA_BREACHED -> re-issue reopens & approves cleanly
    const urgent = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/internal-ops/support-triage',
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2027-01-06T08:00:00.000Z' }),
        body: JSON.stringify({
          idempotencyKey: `sup-p3-reissue-${crypto.randomUUID().slice(0, 8)}`,
          category: 'bug_report',
          summary: 'Urgent Sev-1 KSoR tie-out alert for re-issue and brief test',
          bugFlags: {
            blocksMonthlyCloseOrApproval: true,
            ksorAccuracyImplicated: true,
          },
        }),
      },
    );
    expect(urgent.status).toBe(200);
    const urgentEsc = (
      (await urgent.json()) as {
        escalation: { escalationId: string; signedToken: string; slaMinutes: number };
      }
    ).escalation;
    expect(urgentEsc.slaMinutes).toBe(240);

    // Expire past 4h -> sla_breached
    const late = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${urgentEsc.escalationId}/resolve`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2027-01-06T13:00:00.000Z' }),
        body: JSON.stringify({
          token: urgentEsc.signedToken,
          actingRole: 'acca_domain_reviewer',
          decision: 'approved',
          note: 'Expired attempt',
        }),
      },
    );
    expect(late.status).toBe(409);

    // Trigger Monday Weekly Brief Cron for org_ledger_desk_internal -> sees INTERNAL_ESCALATION_SLA_BREACHED Sev-1 alert
    const briefCron = await SELF.fetch(
      'https://ledger-desk.test/api/v1/admin/operations/weekly-brief/cron-run',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          orgIds: ['org_ledger_desk_internal'],
          isoWeek: '2027-W02',
          generatedAt: '2027-01-11T03:00:00.000Z',
          datasetLabel: 'SYNTHETIC',
        }),
      },
    );
    expect(briefCron.status).toBe(200);
    const briefBody = (await briefCron.json()) as {
      results: Array<{
        orgId: string;
        summary: { slaBreachedEscalationsCount: number };
        alerts: Array<{ code: string; severity: string }>;
      }>;
    };
    expect(briefBody.results[0]?.summary.slaBreachedEscalationsCount).toBeGreaterThanOrEqual(1);
    expect(
      briefBody.results[0]?.alerts.some(
        (a) => a.code === 'INTERNAL_ESCALATION_SLA_BREACHED' && a.severity === 'Sev-1',
      ),
    ).toBe(true);

    // Re-issue expired escalation -> fresh signed token approves cleanly within new SLA
    const reissue = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${urgentEsc.escalationId}/reissue`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2027-01-06T14:00:00.000Z' }),
        body: '{}',
      },
    );
    expect(reissue.status).toBe(200);
    const reissued = (await reissue.json()) as {
      status: string;
      signedToken: string;
    };
    expect(reissued.status).toBe('pending');

    const approvedAfterReissue = await SELF.fetch(
      `https://ledger-desk.test/api/v1/admin/internal-ops/escalations/${urgentEsc.escalationId}/resolve`,
      {
        method: 'POST',
        headers: adminHeaders({ 'x-test-now-iso': '2027-01-06T15:00:00.000Z' }),
        body: JSON.stringify({
          token: reissued.signedToken,
          actingRole: 'acca_domain_reviewer',
          decision: 'approved',
          note: 'Cleared cleanly after re-issue',
        }),
      },
    );
    expect(approvedAfterReissue.status).toBe(200);
    expect(((await approvedAfterReissue.json()) as { status: string }).status).toBe('approved');
  });
});
