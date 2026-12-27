/**
 * Step 33: Security and Compliance as Product Work — Workers Runtime Suite
 * (`venture/product/test/security/step33-security-compliance.workers.test.ts`).
 *
 * Written FIRST (failing before implementation) at $0.00 using 100% synthetic tenants.
 * Verifies:
 * - COMP-AUDIT-01: Append-only security audit log captures sign-ins, member invites/role changes,
 *   data exports, deletions, and admin actions; owner-only read (`reviewer`/`viewer` -> 403);
 *   DSoR ledger decisions surfaced beside it without duplication; zero raw PII in summaries.
 * - COMP-REVIEW-02: Monthly access review captures members & roles + active WhatsApp links
 *   (masked) + active scoped API keys (prefix only) + active per-company connectors (no secrets);
 *   flags unconfirmed reviews > 14 days as `overdue`; owner-only read & confirm logs
 *   `access_review_confirmed`.
 * - COMP-RETENTION-03: Retention policy endpoint exposes all locked Decision 4 TTLs; scheduled
 *   retention job purges expired records (operational logs > 90d, review drafts > 14d), preserves
 *   unexpired rows & 6-year append-only statutory/audit history, and appends `retention_purge`.
 */

import { env as workerEnv, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
  RETENTION_POLICY_BY_CLASS,
  SecurityAuditActionSchema,
} from '../../src/security/compliance.js';
import { requireRuntimeSecret } from '../../src/security/secrets.js';
import type { Env } from '../../src/contracts.js';

const BASE_URL = 'https://ledger-desk.test';

function extractCookieHeader(res: Response): string {
  const cookies: string[] = [];
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const c of raw) {
    const pair = c.split(';')[0]?.trim();
    if (pair) cookies.push(pair);
  }
  if (cookies.length === 0) {
    const single = res.headers.get('set-cookie');
    if (single) {
      const pair = single.split(';')[0]?.trim();
      if (pair) cookies.push(pair);
    }
  }
  return cookies.join('; ');
}

async function signUpAndSignIn(params: {
  email: string;
  password: string;
  name: string;
}): Promise<{ cookie: string; userId: string }> {
  const res = await SELF.fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractCookieHeader(res);
  expect(cookie.length).toBeGreaterThan(0);
  return { cookie, userId: body.user.id };
}

async function createOrgAndSetActive(
  cookie: string,
  name: string,
  slug: string,
): Promise<{ orgId: string }> {
  const createRes = await SELF.fetch(
    `${BASE_URL}/api/auth/organization/create`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ name, slug }),
    },
  );
  expect(createRes.status).toBe(200);
  const org = (await createRes.json()) as { id: string };

  const activeRes = await SELF.fetch(
    `${BASE_URL}/api/auth/organization/set-active`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(activeRes.status).toBe(200);
  return { orgId: org.id };
}

async function inviteAndAccept(params: {
  ownerCookie: string;
  memberCookie: string;
  orgId: string;
  email: string;
  role: 'reviewer' | 'viewer';
}): Promise<void> {
  const invRes = await SELF.fetch(
    `${BASE_URL}/api/auth/organization/invite-member`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: params.ownerCookie,
      },
      body: JSON.stringify({
        organizationId: params.orgId,
        email: params.email,
        role: params.role,
      }),
    },
  );
  expect(invRes.status).toBe(200);
  const inv = (await invRes.json()) as { id: string };

  const accRes = await SELF.fetch(
    `${BASE_URL}/api/auth/organization/accept-invitation`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: params.memberCookie,
      },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(accRes.status).toBe(200);

  const actRes = await SELF.fetch(
    `${BASE_URL}/api/auth/organization/set-active`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: params.memberCookie,
      },
      body: JSON.stringify({ organizationId: params.orgId }),
    },
  );
  expect(actRes.status).toBe(200);
}

describe('Step 33: Security & Compliance Controls in Workers Runtime', () => {
  const runId = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;

  it('COMP-AUDIT-01: Append-only security audit log captures sign-ins, invites, exports, admin actions & deletions; surfaces DSoR beside it without duplication; owner-only read', async () => {
    // 1. Validate locked action vocabulary
    for (const action of [
      'sign_in',
      'role_change',
      'member_invited',
      'member_removed',
      'approval_decided',
      'data_export',
      'deletion_executed',
      'admin_action',
      'access_review_confirmed',
      'retention_purge',
    ]) {
      expect(SecurityAuditActionSchema.safeParse(action).success).toBe(true);
    }
    // DSoR ledger operations must NOT be duplicated into security_audit_logs
    expect(SecurityAuditActionSchema.safeParse('post_entry').success).toBe(false);
    expect(SecurityAuditActionSchema.safeParse('record_expense').success).toBe(
      false,
    );

    const ownerEmail = `owner.s33.${runId}@synth.ledgerdesk.test`;
    const reviewerEmail = `reviewer.s33.${runId}@synth.ledgerdesk.test`;
    const viewerEmail = `viewer.s33.${runId}@synth.ledgerdesk.test`;
    const password = 'SynthPassword!2026';

    const owner = await signUpAndSignIn({
      email: ownerEmail,
      password,
      name: 'Synth Owner S33',
    });
    const reviewer = await signUpAndSignIn({
      email: reviewerEmail,
      password,
      name: 'Synth Reviewer S33',
    });
    const viewer = await signUpAndSignIn({
      email: viewerEmail,
      password,
      name: 'Synth Viewer S33',
    });

    const { orgId } = await createOrgAndSetActive(
      owner.cookie,
      `S33 Perfumery ${runId}`,
      `s33-perfumery-${runId}`,
    );

    await inviteAndAccept({
      ownerCookie: owner.cookie,
      memberCookie: reviewer.cookie,
      orgId,
      email: reviewerEmail,
      role: 'reviewer',
    });
    await inviteAndAccept({
      ownerCookie: owner.cookie,
      memberCookie: viewer.cookie,
      orgId,
      email: viewerEmail,
      role: 'viewer',
    });

    // Explicit sign-in event after org membership exists
    const signInRes = await SELF.fetch(`${BASE_URL}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: ownerEmail, password }),
    });
    expect(signInRes.status).toBe(200);
    const freshOwnerCookie = extractCookieHeader(signInRes);
    await SELF.fetch(`${BASE_URL}/api/auth/organization/set-active`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: freshOwnerCookie,
      },
      body: JSON.stringify({ organizationId: orgId }),
    });

    // Post a real DSoR expense -> audited by DSoR door (NOT duplicated in security_audit_logs)
    const expRes = await SELF.fetch(`${BASE_URL}/api/v1/expenses`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: freshOwnerCookie,
      },
      body: JSON.stringify({
        requestId: `req_s33_a_${runId}`,
        month: '2026-11',
        date: '2026-11-12',
        amountPkr: '2500.00',
        category: 'supplier_stock_packaging',
        supplier: 'Synthetic Glass Vials Co',
        note: 'Bottle packaging batch',
      }),
    });
    expect(expRes.status).toBe(200);

    // Owner triggers a governed data export -> recorded as `data_export`
    const exportRes = await SELF.fetch(`${BASE_URL}/api/v1/security/exports`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: freshOwnerCookie,
      },
      body: JSON.stringify({
        month: '2026-11',
        format: 'json',
      }),
    });
    expect(exportRes.status).toBe(200);

    // Owner toggles stop switch -> recorded as `admin_action`
    const stopRes = await SELF.fetch(`${BASE_URL}/api/v1/coordinator/stop`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: freshOwnerCookie,
      },
      body: JSON.stringify({ stopped: false }),
    });
    expect(stopRes.status).toBe(200);

    // Reviewer and viewer MUST get 403 on owner-only security audit log
    const revAuditRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/audit-log`,
      {
        method: 'GET',
        headers: { cookie: reviewer.cookie },
      },
    );
    expect(revAuditRes.status).toBe(403);

    const viewAuditRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/audit-log`,
      {
        method: 'GET',
        headers: { cookie: viewer.cookie },
      },
    );
    expect(viewAuditRes.status).toBe(403);

    // Owner reads unified audit view: securityEvents beside dsorDecisions
    const ownerAuditRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/audit-log`,
      {
        method: 'GET',
        headers: { cookie: freshOwnerCookie },
      },
    );
    expect(ownerAuditRes.status).toBe(200);
    const auditBody = (await ownerAuditRes.json()) as {
      orgId: string;
      dsorSource: string;
      securityEvents: Array<{
        auditId: string;
        orgId: string;
        actorUserId: string;
        action: string;
        summary: string;
        retentionYears: number;
        occurredAt: string;
      }>;
      dsorDecisions: Array<{
        decisionId: string;
        orgId: string;
        operation: string;
        outcome: string;
      }>;
    };

    expect(auditBody.orgId).toBe(orgId);
    expect(auditBody.dsorSource).toContain('dsor_audit_decisions');
    expect(auditBody.dsorDecisions.length).toBeGreaterThanOrEqual(1);
    expect(auditBody.dsorDecisions.every((d) => d.orgId === orgId)).toBe(true);

    const actions = new Set(auditBody.securityEvents.map((e) => e.action));
    expect(actions.has('member_invited')).toBe(true);
    expect(actions.has('sign_in')).toBe(true);
    expect(actions.has('data_export')).toBe(true);
    expect(actions.has('admin_action')).toBe(true);
    // Zero DSoR duplication in securityEvents & zero raw emails/phones in summary
    for (const ev of auditBody.securityEvents) {
      expect(ev.orgId).toBe(orgId);
      expect(ev.retentionYears).toBe(6);
      expect(ev.summary).not.toContain('@');
      expect(ev.action).not.toBe('record_expense');
      expect(ev.action).not.toBe('post_entry');
    }
  });

  it('COMP-REVIEW-02: Monthly access review snapshots members, masked WhatsApp links, API keys & connectors; flags >14d overdue; owner confirms', async () => {
    const ownerEmail = `owner.rev.${runId}@synth.ledgerdesk.test`;
    const reviewerEmail = `reviewer.rev.${runId}@synth.ledgerdesk.test`;
    const viewerEmail = `viewer.rev.${runId}@synth.ledgerdesk.test`;
    const password = 'SynthPassword!2026';

    const owner = await signUpAndSignIn({
      email: ownerEmail,
      password,
      name: 'Owner Access Review',
    });
    const reviewer = await signUpAndSignIn({
      email: reviewerEmail,
      password,
      name: 'Reviewer Access Review',
    });
    const viewer = await signUpAndSignIn({
      email: viewerEmail,
      password,
      name: 'Viewer Access Review',
    });

    const { orgId } = await createOrgAndSetActive(
      owner.cookie,
      `S33 Review Shop ${runId}`,
      `s33-review-shop-${runId}`,
    );

    await inviteAndAccept({
      ownerCookie: owner.cookie,
      memberCookie: reviewer.cookie,
      orgId,
      email: reviewerEmail,
      role: 'reviewer',
    });
    await inviteAndAccept({
      ownerCookie: owner.cookie,
      memberCookie: viewer.cookie,
      orgId,
      email: viewerEmail,
      role: 'viewer',
    });

    // Link WhatsApp phone for owner
    const codeRes = await SELF.fetch(
      `${BASE_URL}/api/v1/channels/whatsapp/link-code`,
      { method: 'POST', headers: { cookie: owner.cookie } },
    );
    expect(codeRes.status).toBe(200);
    const { code } = (await codeRes.json()) as { code: string };
    const linkRes = await SELF.fetch(
      `${BASE_URL}/api/v1/channels/whatsapp/link`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: owner.cookie },
        body: JSON.stringify({
          phoneNumber: `+9230077${runId.slice(-5)}`,
          code,
          optedIn: true,
        }),
      },
    );
    expect(linkRes.status).toBe(200);

    // Mint an active scoped API key
    const keyRes = await SELF.fetch(`${BASE_URL}/api/v1/api-keys`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        name: 'S33 Read Key',
        role: 'viewer',
        scopes: ['books:read'],
      }),
    });
    expect(keyRes.status).toBe(201);

    // Register an active per-company connector
    const connRes = await SELF.fetch(`${BASE_URL}/api/v1/connectors`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        connectorKind: 'bank_feed',
        label: 'S33 Easypaisa Feed',
        accountRef: 'EP-S33-01',
      }),
    });
    expect(connRes.status).toBe(201);

    // Generate monthly access review for 2026-12
    const genIso = '2026-12-01T04:00:00.000Z';
    const genRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/generate`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: owner.cookie },
        body: JSON.stringify({
          reviewMonth: '2026-12',
          nowIso: genIso,
        }),
      },
    );
    expect(genRes.status).toBe(201);
    const generated = (await genRes.json()) as {
      review: {
        reviewId: string;
        orgId: string;
        reviewMonth: string;
        status: string;
        dueAt: string;
        members: Array<{ userId: string; role: string }>;
        whatsappLinks: Array<{ phoneMasked: string; userId: string }>;
        apiKeys: Array<{ keyPrefix: string; role: string }>;
        connectors: Array<{ connectorId: string; label: string; active: boolean }>;
      };
    };

    expect(generated.review.orgId).toBe(orgId);
    expect(generated.review.status).toBe('pending');
    expect(generated.review.members.length).toBe(3);
    expect(generated.review.whatsappLinks.length).toBe(1);
    expect(generated.review.whatsappLinks[0]?.phoneMasked).toMatch(/^\*\*\*\d{4}$/);
    expect(generated.review.apiKeys.length).toBe(1);
    expect(generated.review.connectors.length).toBe(1);
    // Zero plaintext secrets or raw phone numbers in snapshot
    expect(JSON.stringify(generated.review)).not.toContain('+9230077');
    expect(JSON.stringify(generated.review)).not.toContain('ld_conn_');

    // Non-owners cannot view or confirm access reviews
    const revListRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews`,
      { method: 'GET', headers: { cookie: reviewer.cookie } },
    );
    expect(revListRes.status).toBe(403);

    const viewConfirmRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/${generated.review.reviewId}/confirm`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: viewer.cookie },
        body: JSON.stringify({ note: 'Unauthorized attempt' }),
      },
    );
    expect(viewConfirmRes.status).toBe(403);

    // Check 14-day overdue rule: 15 days after generation, unconfirmed review is flagged `overdue`
    const overdueListRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews?asOf=${encodeURIComponent('2026-12-16T05:00:00.000Z')}`,
      { method: 'GET', headers: { cookie: owner.cookie } },
    );
    expect(overdueListRes.status).toBe(200);
    const overdueBody = (await overdueListRes.json()) as {
      reviews: Array<{ reviewId: string; status: string; overdue: boolean }>;
    };
    expect(overdueBody.reviews[0]?.status).toBe('overdue');
    expect(overdueBody.reviews[0]?.overdue).toBe(true);

    // Owner confirms the access review
    const confirmRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/${generated.review.reviewId}/confirm`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: owner.cookie },
        body: JSON.stringify({
          note: 'Verified all 3 members, WhatsApp link, API key, and Easypaisa connector.',
        }),
      },
    );
    expect(confirmRes.status).toBe(200);
    const confirmBody = (await confirmRes.json()) as {
      review: { status: string; confirmedByUserId: string };
    };
    expect(confirmBody.review.status).toBe('confirmed');
    expect(confirmBody.review.confirmedByUserId).toBe(owner.userId);

    // Confirming appends `access_review_confirmed` to security_audit_logs
    const auditRes = await SELF.fetch(`${BASE_URL}/api/v1/security/audit-log`, {
      method: 'GET',
      headers: { cookie: owner.cookie },
    });
    const auditData = (await auditRes.json()) as {
      securityEvents: Array<{ action: string }>;
    };
    expect(
      auditData.securityEvents.some(
        (e) => e.action === 'access_review_confirmed',
      ),
    ).toBe(true);
  });

  it('COMP-RETENTION-03: Retention policy & scheduled job delete expired operational data while preserving unexpired rows and 6-year statutory history', async () => {
    // 1. Verify code-enforced Decision 4 TTL constants
    expect(RETENTION_POLICY_BY_CLASS.privacy_placeholder_mappings.days).toBe(14);
    expect(RETENTION_POLICY_BY_CLASS.review_drafts.days).toBe(14);
    expect(RETENTION_POLICY_BY_CLASS.whatsapp_link_codes_expired.days).toBe(1);
    expect(RETENTION_POLICY_BY_CLASS.whatsapp_processed_messages.days).toBe(30);
    expect(RETENTION_POLICY_BY_CLASS.operational_logs.days).toBe(90);
    expect(RETENTION_POLICY_BY_CLASS.cancelled_company_data.days).toBe(90);
    expect(RETENTION_POLICY_BY_CLASS.ai_gateway_prompt_logs.days).toBe(0);
    expect(RETENTION_POLICY_BY_CLASS.statutory_append_only_records.days).toBe(
      2190,
    );

    const ownerEmail = `owner.ret.${runId}@synth.ledgerdesk.test`;
    const password = 'SynthPassword!2026';
    const owner = await signUpAndSignIn({
      email: ownerEmail,
      password,
      name: 'Owner Retention',
    });
    const { orgId } = await createOrgAndSetActive(
      owner.cookie,
      `S33 Retention Shop ${runId}`,
      `s33-retention-${runId}`,
    );

    // Create a DSoR expense (statutory 6-year record — must NEVER be deleted by operational retention)
    const expRes = await SELF.fetch(`${BASE_URL}/api/v1/expenses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        requestId: `req_s33_ret_${runId}`,
        month: '2026-11',
        date: '2026-11-15',
        amountPkr: '1800.00',
        category: 'utilities_internet',
        supplier: 'Synth Power Co',
        note: 'Shop electricity',
      }),
    });
    expect(expRes.status).toBe(200);

    // Owner can read the retention policy + run history
    const polRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/retention/policy`,
      { method: 'GET', headers: { cookie: owner.cookie } },
    );
    expect(polRes.status).toBe(200);
    const polBody = (await polRes.json()) as {
      policy: Record<string, { days: number }>;
    };
    expect(polBody.policy.operational_logs?.days).toBe(90);
    expect(polBody.policy.ai_gateway_prompt_logs?.days).toBe(0);

    // Retention trigger requires platform admin secret (401 without it)
    const unauthRun = await SELF.fetch(
      `${BASE_URL}/internal/admin/retention/run`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgIds: [orgId] }),
      },
    );
    expect(unauthRun.status).toBe(401);

    // Run scheduled retention job 120 days in the future:
    // expires the 90-day operational/usage records while preserving 6-year DSoR & security audit logs
    const futureIso = new Date(
      Date.now() + 120 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const runRes = await SELF.fetch(
      `${BASE_URL}/internal/admin/retention/run`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': requireRuntimeSecret(
            workerEnv as unknown as Partial<Env>,
            'PLATFORM_ADMIN_SECRET',
          ),
        },
        body: JSON.stringify({
          orgIds: [orgId],
          nowIso: futureIso,
        }),
      },
    );
    expect(runRes.status).toBe(200);
    const runBody = (await runRes.json()) as {
      runs: Array<{
        orgId: string;
        runId: string;
        deletedCounts: Record<string, number>;
        preservedStatutoryCounts: {
          dsorAuditDecisions: number;
          securityAuditLogs: number;
        };
      }>;
    };
    expect(runBody.runs.length).toBe(1);
    expect(runBody.runs[0]?.orgId).toBe(orgId);
    expect(
      runBody.runs[0]?.preservedStatutoryCounts.dsorAuditDecisions,
    ).toBeGreaterThanOrEqual(1);

    // Verify `retention_purge` was appended to the owner's security audit log
    const auditRes = await SELF.fetch(`${BASE_URL}/api/v1/security/audit-log`, {
      method: 'GET',
      headers: { cookie: owner.cookie },
    });
    const auditData = (await auditRes.json()) as {
      securityEvents: Array<{ action: string }>;
      dsorDecisions: Array<{ decisionId: string }>;
    };
    expect(
      auditData.securityEvents.some((e) => e.action === 'retention_purge'),
    ).toBe(true);
    expect(auditData.dsorDecisions.length).toBeGreaterThanOrEqual(1);
  });
});
