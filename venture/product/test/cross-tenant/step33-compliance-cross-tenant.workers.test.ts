/**
 * Step 33: Cross-Tenant Isolation Suite for Security Audit Logs & Monthly Access Reviews
 * (`venture/product/test/cross-tenant/step33-compliance-cross-tenant.workers.test.ts`).
 *
 * Written FIRST (failing before Step 33 implementation).
 * Proves inside Cloudflare Workers runtime ($0.00):
 * - XTEN-COMP-01: Company A's owner sees ONLY Company A's security audit log and DSoR
 *   decisions (never Company B's); spoofing `orgId` in query or headers returns 403.
 * - XTEN-COMP-02: Company A's owner sees ONLY Company A's monthly access review and
 *   CANNOT confirm or mutate Company B's access review (and vice versa).
 */

import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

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

async function createOwnerWithOrg(label: string): Promise<{
  cookie: string;
  userId: string;
  orgId: string;
}> {
  const res = await SELF.fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `owner.${label}@synth.ledgerdesk.test`,
      password: 'SynthPassword!2026',
      name: `Owner ${label}`,
    }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractCookieHeader(res);

  const orgRes = await SELF.fetch(`${BASE_URL}/api/auth/organization/create`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ name: `Shop ${label}`, slug: `shop-${label}` }),
  });
  expect(orgRes.status).toBe(200);
  const org = (await orgRes.json()) as { id: string };

  const activeRes = await SELF.fetch(
    `${BASE_URL}/api/auth/organization/set-active`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(activeRes.status).toBe(200);

  return { cookie, userId: body.user.id, orgId: org.id };
}

describe('Step 33: Cross-Tenant Isolation — Audit Logs & Monthly Access Reviews', () => {
  const runId = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;

  it('XTEN-COMP-01 & XTEN-COMP-02: Owners see strictly their own audit log and access reviews, and cannot read or confirm another company’s records', async () => {
    const compA = await createOwnerWithOrg(`xten-a-${runId}`);
    const compB = await createOwnerWithOrg(`xten-b-${runId}`);

    // Distinct actions in Company A and Company B
    const expA = await SELF.fetch(`${BASE_URL}/api/v1/expenses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: compA.cookie },
      body: JSON.stringify({
        requestId: `req_xten_a_${runId}`,
        month: '2026-11',
        date: '2026-11-10',
        amountPkr: '1500.00',
        category: 'supplier_stock_packaging',
        supplier: 'Alpha Exclusive Bottles',
        note: 'Alpha bottle stock',
      }),
    });
    expect(expA.status).toBe(200);

    const expB = await SELF.fetch(`${BASE_URL}/api/v1/expenses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: compB.cookie },
      body: JSON.stringify({
        requestId: `req_xten_b_${runId}`,
        month: '2026-11',
        date: '2026-11-11',
        amountPkr: '4200.00',
        category: 'utilities_internet',
        supplier: 'Beta Exclusive Utility',
        note: 'Beta internet bill',
      }),
    });
    expect(expB.status).toBe(200);

    await SELF.fetch(`${BASE_URL}/api/v1/security/exports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: compA.cookie },
      body: JSON.stringify({ month: '2026-11', format: 'json' }),
    });
    await SELF.fetch(`${BASE_URL}/api/v1/security/exports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: compB.cookie },
      body: JSON.stringify({ month: '2026-11', format: 'json' }),
    });

    // Generate monthly access reviews for both companies
    const genA = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/generate`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: compA.cookie },
        body: JSON.stringify({ reviewMonth: '2026-12' }),
      },
    );
    expect(genA.status).toBe(201);
    const revA = (
      (await genA.json()) as { review: { reviewId: string; orgId: string } }
    ).review;

    const genB = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/generate`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: compB.cookie },
        body: JSON.stringify({ reviewMonth: '2026-12' }),
      },
    );
    expect(genB.status).toBe(201);
    const revB = (
      (await genB.json()) as { review: { reviewId: string; orgId: string } }
    ).review;

    // 1. Company A owner sees ONLY Company A's audit log & DSoR decisions
    const auditARes = await SELF.fetch(`${BASE_URL}/api/v1/security/audit-log`, {
      method: 'GET',
      headers: { cookie: compA.cookie },
    });
    expect(auditARes.status).toBe(200);
    const auditA = (await auditARes.json()) as {
      orgId: string;
      securityEvents: Array<{ orgId: string }>;
      dsorDecisions: Array<{ orgId: string }>;
    };
    expect(auditA.orgId).toBe(compA.orgId);
    expect(auditA.securityEvents.length).toBeGreaterThanOrEqual(1);
    expect(auditA.securityEvents.every((e) => e.orgId === compA.orgId)).toBe(
      true,
    );
    expect(auditA.dsorDecisions.every((d) => d.orgId === compA.orgId)).toBe(
      true,
    );
    expect(JSON.stringify(auditA)).not.toContain(compB.orgId);

    // 2. Spoofing Company B's orgId in query or header returns 403
    const spoofQueryRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/audit-log?orgId=${encodeURIComponent(compB.orgId)}`,
      { method: 'GET', headers: { cookie: compA.cookie } },
    );
    expect(spoofQueryRes.status).toBe(403);

    const spoofHeaderRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews`,
      {
        method: 'GET',
        headers: { cookie: compA.cookie, 'x-org-id': compB.orgId },
      },
    );
    expect(spoofHeaderRes.status).toBe(403);

    // 3. Company A owner sees ONLY revA (never revB)
    const listARes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews`,
      { method: 'GET', headers: { cookie: compA.cookie } },
    );
    expect(listARes.status).toBe(200);
    const listA = (await listARes.json()) as {
      reviews: Array<{ reviewId: string; orgId: string }>;
    };
    expect(listA.reviews.map((r) => r.reviewId)).toEqual([revA.reviewId]);

    // 4. Company A owner CANNOT confirm Company B's access review
    const crossConfirmAtoB = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/${revB.reviewId}/confirm`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: compA.cookie },
        body: JSON.stringify({ note: 'Cross-tenant hijack attempt' }),
      },
    );
    expect([403, 404]).toContain(crossConfirmAtoB.status);

    // 5. Reverse direction: Company B owner CANNOT confirm Company A's review, and revB stays pending
    const crossConfirmBtoA = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews/${revA.reviewId}/confirm`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: compB.cookie },
        body: JSON.stringify({ note: 'Reverse cross-tenant hijack attempt' }),
      },
    );
    expect([403, 404]).toContain(crossConfirmBtoA.status);

    const listBRes = await SELF.fetch(
      `${BASE_URL}/api/v1/security/access-reviews`,
      { method: 'GET', headers: { cookie: compB.cookie } },
    );
    expect(listBRes.status).toBe(200);
    const listB = (await listBRes.json()) as {
      reviews: Array<{ reviewId: string; status: string }>;
    };
    expect(listB.reviews).toHaveLength(1);
    expect(listB.reviews[0]?.reviewId).toBe(revB.reviewId);
    expect(listB.reviews[0]?.status).toBe('pending');
  });
});
