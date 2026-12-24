/**
 * Step 26 Phase 2 — Failing-First Workers Tests for Governed Existing-Records Import
 * (`POST /api/v1/imports/records`) & Zero-PII Structured Feedback Intake (`/api/v1/feedback`).
 *
 * Written BEFORE any Step 26 implementation code or migration `007_step26_feedback_and_import.sql`.
 * Exercises the real Cloudflare Worker (`SELF.fetch`), Better Auth sessions, `OrgProcessStoreDO`,
 * and `DsorDoor` across TWO synthetic companies (Company A & Company B).
 *
 * Step 26 Requirements Proved Here:
 * - IMP-VALID-01: Valid Native-First CSV & JSON bank/wallet statement + Chart of Accounts import
 *   passes through `src/dsor/` (DSoR Section 21), computes exact PKR minor units, enforces
 *   idempotency on replay, and records Option A usage telemetry under `x-correlation-id`.
 * - IMP-MALFORMED-02: Malformed imports (broken CSV columns/bad date/non-numeric amount,
 *   unsupported non-PKR currency, opening/closing balance mismatch, out-of-scope COA category)
 *   are refused fail-closed with 0 partial rows written and a DSoR refusal decision logged.
 * - IMP-AUTH-03: Only verified `owner` may import (`reviewer` -> 403, `viewer` -> 403,
 *   cross-tenant spoof -> 403), and Company B can never read Company A's imported records.
 * - FBK-INTAKE-04: Structured feedback intake (`POST`/`GET /api/v1/feedback`) stores only
 *   `(orgId, kind, correlationId, scrubbed description)`, rejects raw PII (emails, phone numbers,
 *   CNICs, or extra contact fields), restricts reads from `viewer` (403), and enforces strict
 *   cross-tenant isolation between Company A and Company B.
 *
 * PRIVACY RAIL: 100% synthetic companies (@synth.ledgerdesk.test), zero PII, zero real PILOT-01
 * data, zero live LLM calls ($0.00).
 */

import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';

interface AuthedUser {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
}

interface SynthCompanyFixture {
  readonly orgId: string;
  readonly slug: string;
  readonly owner: AuthedUser;
  readonly reviewer: AuthedUser;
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
  const password = `SynthP26!2026_${suffix}`;
  const res = await SELF.fetch('https://ledger-desk.test/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      name: `Pilot26 ${label} ${suffix}`,
    }),
  });
  expect(res.status, `sign-up failed for ${email}`).toBe(200);
  const cookie = mergeCookies('', res);
  const body = z
    .object({
      user: z.object({ id: z.string().min(1), email: z.string().email() }),
    })
    .parse(await res.json());
  return { userId: body.user.id, email: body.user.email, cookie };
}

async function inviteAndAccept(
  owner: AuthedUser,
  orgId: string,
  invitee: AuthedUser,
  role: 'reviewer' | 'viewer',
): Promise<AuthedUser> {
  const inviteRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/invite-member',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({
        email: invitee.email,
        role,
        organizationId: orgId,
      }),
    },
  );
  expect(inviteRes.status).toBe(200);
  const inv = z.object({ id: z.string().min(1) }).parse(await inviteRes.json());

  const acceptRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/accept-invitation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: invitee.cookie },
      body: JSON.stringify({ invitationId: inv.id }),
    },
  );
  expect(acceptRes.status).toBe(200);
  let updatedCookie = mergeCookies(invitee.cookie, acceptRes);

  const setActiveRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: updatedCookie },
      body: JSON.stringify({ organizationId: orgId }),
    },
  );
  expect(setActiveRes.status).toBe(200);
  updatedCookie = mergeCookies(updatedCookie, setActiveRes);

  return { ...invitee, cookie: updatedCookie };
}

async function createSyntheticCompany(
  label: string,
): Promise<SynthCompanyFixture> {
  const suffix = `${label}_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const owner = await signUpSyntheticUser('owner', suffix);
  const reviewerRaw = await signUpSyntheticUser('reviewer', suffix);
  const viewerRaw = await signUpSyntheticUser('viewer', suffix);

  const slug = `synth-p26-${suffix}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const createOrgRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/create',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: owner.cookie },
      body: JSON.stringify({ name: `Synthetic Pilot Shop ${label}`, slug }),
    },
  );
  expect(createOrgRes.status).toBe(200);
  const ownerCookieAfterCreate = mergeCookies(owner.cookie, createOrgRes);
  const org = z
    .object({ id: z.string().min(1) })
    .parse(await createOrgRes.json());

  const setActiveRes = await SELF.fetch(
    'https://ledger-desk.test/api/auth/organization/set-active',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: ownerCookieAfterCreate,
      },
      body: JSON.stringify({ organizationId: org.id }),
    },
  );
  expect(setActiveRes.status).toBe(200);
  const ownerFinal: AuthedUser = {
    ...owner,
    cookie: mergeCookies(ownerCookieAfterCreate, setActiveRes),
  };

  const reviewer = await inviteAndAccept(
    ownerFinal,
    org.id,
    reviewerRaw,
    'reviewer',
  );
  const viewer = await inviteAndAccept(ownerFinal, org.id, viewerRaw, 'viewer');

  return { orgId: org.id, slug, owner: ownerFinal, reviewer, viewer };
}

const ImportSuccessSchema = z.object({
  outcome: z.literal('committed'),
  duplicate: z.boolean(),
  decisionId: z.string().min(1),
  intentId: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  importedRowCount: z.number().int().nonnegative(),
  importedAccountCount: z.number().int().nonnegative(),
  computedClosingBalancePkr: z.string().min(1),
  citations: z.array(z.string()).min(1),
});

const FeedbackItemSchema = z.object({
  feedbackId: z.string().min(1),
  orgId: z.string().min(1),
  kind: z.enum(['bug', 'request', 'praise', 'confusion']),
  correlationId: z.string().nullable(),
  description: z.string().min(3),
  createdAt: z.string().min(1),
});

describe('Step 26: Governed Existing-Records Import & Zero-PII Feedback Intake', () => {
  it('IMP-VALID-01: imports valid CSV statement batch + Chart of Accounts through DSoR, enforces idempotent replay, and records usage telemetry', async () => {
    const companyA = await createSyntheticCompany('impValidA');
    const corrId = 'corr_imp_valid_2601';

    const validCsv = [
      'externalId,date,direction,amountPkr,currency,counterparty,category,note',
      'EP-001,2026-11-02,in,15000.00,PKR,CUSTOMER_01,online_transfer,Easypaisa transfer',
      'EP-002,2026-11-05,out,4250.50,PKR,SUPPLIER_01,supplier_stock_packaging,Glass bottles order',
      'EP-003,2026-11-10,out,1200.00,PKR,RIDER_01,delivery_rider_fee,Local rider dispatch',
    ].join('\n');

    const payload = {
      requestId: 'req_imp_valid_01',
      month: '2026-11',
      sourceChannel: 'easypaisa',
      format: 'csv',
      openingBalancePkr: '10000.00',
      reportedClosingBalancePkr: '19549.50', // 10000 + 15000 - 4250.50 - 1200 = 19549.50
      csvText: validCsv,
      chartOfAccounts: [
        { code: '4010', name: 'Easypaisa Online Sales', category: 'online_transfer' },
        { code: '5010', name: 'Bottles & Packaging', category: 'supplier_stock_packaging' },
        { code: '5020', name: 'Local Rider Fees', category: 'delivery_rider_fee' },
      ],
    };

    const res1 = await SELF.fetch('https://ledger-desk.test/api/v1/imports/records', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
        'x-correlation-id': corrId,
      },
      body: JSON.stringify(payload),
    });
    expect(res1.status).toBe(201);
    expect(res1.headers.get('x-correlation-id')).toBe(corrId);
    const body1 = ImportSuccessSchema.parse(await res1.json());
    expect(body1.duplicate).toBe(false);
    expect(body1.importedRowCount).toBe(3);
    expect(body1.importedAccountCount).toBe(3);
    expect(body1.computedClosingBalancePkr).toBe('19549.50');

    // Verify idempotent replay with exact same requestId inserts 0 duplicate rows
    const res2 = await SELF.fetch('https://ledger-desk.test/api/v1/imports/records', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
        'x-correlation-id': corrId,
      },
      body: JSON.stringify(payload),
    });
    expect(res2.status).toBe(200);
    const body2 = ImportSuccessSchema.parse(await res2.json());
    expect(body2.duplicate).toBe(true);
    expect(body2.decisionId).toBe(body1.decisionId);
    expect(body2.intentId).toBe(body1.intentId);

    // Verify imported ledger rows appear exactly once (3 rows, not 6)
    const expRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-11',
      { method: 'GET', headers: { cookie: companyA.owner.cookie } },
    );
    expect(expRes.status).toBe(200);
    const expBody = z
      .object({ entries: z.array(z.object({ entryId: z.string() })) })
      .parse(await expRes.json());
    expect(expBody.entries).toHaveLength(3);

    // Verify usage telemetry recorded under corrId
    const usageRes = await SELF.fetch(
      `https://ledger-desk.test/api/v1/usage?correlationId=${encodeURIComponent(corrId)}`,
      { method: 'GET', headers: { cookie: companyA.owner.cookie } },
    );
    expect(usageRes.status).toBe(200);
    const usageBody = z
      .object({
        rows: z.array(
          z.object({
            correlationId: z.string(),
            workKind: z.string(),
            callKind: z.string(),
          }),
        ),
      })
      .parse(await usageRes.json());
    expect(
      usageBody.rows.some(
        (r) =>
          r.correlationId === corrId &&
          r.workKind === 'import_records' &&
          r.callKind === 'deterministic_step',
      ),
    ).toBe(true);
  });

  it('IMP-MALFORMED-02: refuses malformed CSV, bad currency, balance mismatch, and out-of-scope COA fail-closed with 0 partial rows written', async () => {
    const companyA = await createSyntheticCompany('impBadA');

    // (a) Malformed CSV (missing columns + non-numeric amount + wrong month date)
    const badCsvRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: 'req_imp_bad_csv',
          month: '2026-11',
          sourceChannel: 'bank',
          format: 'csv',
          openingBalancePkr: '5000.00',
          reportedClosingBalancePkr: '6000.00',
          csvText: [
            'externalId,date,direction,amountPkr,currency,counterparty,category,note',
            'BK-1,2026-11-01,in,1000.00,PKR,CUST_01,online_transfer,Good row',
            'BK-2,not-a-date,out,NOT_A_NUMBER,PKR,SUP_01', // malformed row!
          ].join('\n'),
        }),
      },
    );
    expect(badCsvRes.status).toBe(422);
    const badCsvJson = z
      .object({
        outcome: z.literal('refused'),
        decisionId: z.string().min(1),
        reason: z.string().min(1),
      })
      .parse(await badCsvRes.json());
    expect(badCsvJson.reason.toLowerCase()).toMatch(/malformed|column|invalid|row/);

    // (b) Bad / non-PKR currency (USD refused fail-closed — no silent FX guess)
    const badCurrencyRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: 'req_imp_bad_ccy',
          month: '2026-11',
          sourceChannel: 'jazzcash',
          format: 'json',
          openingBalancePkr: '1000.00',
          reportedClosingBalancePkr: '1500.00',
          rows: [
            {
              externalId: 'JC-01',
              date: '2026-11-04',
              direction: 'in',
              amountPkr: '500.00',
              currency: 'USD',
              counterparty: 'CUST_FX',
              category: 'online_transfer',
              note: 'Foreign currency line',
            },
          ],
        }),
      },
    );
    expect(badCurrencyRes.status).toBe(422);
    const badCcyJson = z
      .object({
        outcome: z.literal('refused'),
        decisionId: z.string().min(1),
        reason: z.string().min(1),
      })
      .parse(await badCurrencyRes.json());
    expect(badCcyJson.reason.toLowerCase()).toMatch(/currency|pkr/);

    // (c) Balance mismatch (KSoR Rule 10 tie-out fails: 1000 + 2000 = 3000 != 9999.00)
    const mismatchRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: 'req_imp_mismatch',
          month: '2026-11',
          sourceChannel: 'bank',
          format: 'json',
          openingBalancePkr: '1000.00',
          reportedClosingBalancePkr: '9999.00',
          rows: [
            {
              externalId: 'BK-M1',
              date: '2026-11-05',
              direction: 'in',
              amountPkr: '2000.00',
              currency: 'PKR',
              counterparty: 'CUST_02',
              category: 'online_transfer',
              note: 'Tie-out test',
            },
          ],
        }),
      },
    );
    expect(mismatchRes.status).toBe(422);
    const mismatchJson = z
      .object({
        outcome: z.literal('refused'),
        decisionId: z.string().min(1),
        reason: z.string().min(1),
      })
      .parse(await mismatchRes.json());
    expect(mismatchJson.reason.toLowerCase()).toMatch(/balance|tie-out|mismatch/);

    // (d) Out-of-scope Chart of Accounts category (e.g., FBR tax filing / accrual COGS)
    const badCoaRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          requestId: 'req_imp_bad_coa',
          month: '2026-11',
          sourceChannel: 'bank',
          format: 'json',
          openingBalancePkr: '1000.00',
          reportedClosingBalancePkr: '1500.00',
          rows: [
            {
              externalId: 'BK-C1',
              date: '2026-11-06',
              direction: 'in',
              amountPkr: '500.00',
              currency: 'PKR',
              counterparty: 'CUST_03',
              category: 'online_transfer',
              note: 'Valid row',
            },
          ],
          chartOfAccounts: [
            {
              code: '9999',
              name: 'FBR Statutory Filing',
              category: 'fbr_tax_filing',
            },
          ],
        }),
      },
    );
    expect([400, 422]).toContain(badCoaRes.status);

    // Prove ZERO partial rows leaked into Company A's ledger across all 4 refused batches!
    const expRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-11',
      { method: 'GET', headers: { cookie: companyA.owner.cookie } },
    );
    expect(expRes.status).toBe(200);
    const expBody = z
      .object({ entries: z.array(z.unknown()) })
      .parse(await expRes.json());
    expect(expBody.entries).toHaveLength(0);
  });

  it('IMP-AUTH-03: restricts imports strictly to verified owner (reviewer/viewer -> 403), blocks orgId spoof (403), and isolates tenants', async () => {
    const companyA = await createSyntheticCompany('impAuthA');
    const companyB = await createSyntheticCompany('impAuthB');

    const validBody = {
      requestId: 'req_imp_auth_01',
      month: '2026-11',
      sourceChannel: 'bank',
      format: 'json',
      openingBalancePkr: '1000.00',
      reportedClosingBalancePkr: '1500.00',
      rows: [
        {
          externalId: 'BK-A1',
          date: '2026-11-08',
          direction: 'in',
          amountPkr: '500.00',
          currency: 'PKR',
          counterparty: 'CUST_A',
          category: 'online_transfer',
          note: 'Alpha transfer',
        },
      ],
    };

    // Reviewer refused
    const revRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.reviewer.cookie,
        },
        body: JSON.stringify(validBody),
      },
    );
    expect(revRes.status).toBe(403);

    // Viewer refused
    const viewRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.viewer.cookie,
        },
        body: JSON.stringify(validBody),
      },
    );
    expect(viewRes.status).toBe(403);

    // Cross-tenant orgId spoof in body refused
    const spoofRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({ ...validBody, orgId: companyB.orgId }),
      },
    );
    expect(spoofRes.status).toBe(403);

    // Company A owner succeeds
    const okRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/imports/records',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify(validBody),
      },
    );
    expect(okRes.status).toBe(201);

    // Company B sees 0 of Company A's imported rows
    const bExpRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/expenses?month=2026-11',
      { method: 'GET', headers: { cookie: companyB.owner.cookie } },
    );
    expect(bExpRes.status).toBe(200);
    const bExp = z
      .object({ entries: z.array(z.unknown()) })
      .parse(await bExpRes.json());
    expect(bExp.entries).toHaveLength(0);
  });

  it('FBK-INTAKE-04: records structured feedback without PII, rejects contact details/extra fields, blocks viewer reads, and isolates tenants', async () => {
    const companyA = await createSyntheticCompany('fbkA');
    const companyB = await createSyntheticCompany('fbkB');
    const corrA = 'corr_fbk_job_2604';

    // 1. Valid feedback item (bug + job correlationId, zero PII)
    const createA = await SELF.fetch('https://ledger-desk.test/api/v1/feedback', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: companyA.owner.cookie,
        'x-correlation-id': corrA,
      },
      body: JSON.stringify({
        kind: 'confusion',
        correlationId: corrA,
        description:
          'Suspense badge wording was unclear on a mixed supplier receipt.',
      }),
    });
    expect(createA.status).toBe(201);
    expect(createA.headers.get('x-correlation-id')).toBe(corrA);
    const itemA = FeedbackItemSchema.parse(await createA.json());
    expect(itemA.orgId).toBe(companyA.orgId);
    expect(itemA.kind).toBe('confusion');
    expect(itemA.correlationId).toBe(corrA);

    // 2. Reject raw email PII in description
    const emailPiiRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/feedback',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          kind: 'bug',
          description: 'Please reply to owner.personal@example.com about this bug.',
        }),
      },
    );
    expect(emailPiiRes.status).toBe(400);

    // 3. Reject raw phone number PII in description
    const phonePiiRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/feedback',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          kind: 'request',
          description: 'Call +92 300 1234567 to discuss the monthly report.',
        }),
      },
    );
    expect(phonePiiRes.status).toBe(400);

    // 4. Reject extra contact fields (e.g., `name`, `phone`, `email`) via strict schema
    const extraFieldRes = await SELF.fetch(
      'https://ledger-desk.test/api/v1/feedback',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: companyA.owner.cookie,
        },
        body: JSON.stringify({
          kind: 'praise',
          description: 'Clean 1-page close pack summary.',
          contactName: 'Should Be Rejected',
        }),
      },
    );
    expect(extraFieldRes.status).toBe(400);

    // 5. Viewer cannot read feedback intake (403)
    const viewerList = await SELF.fetch(
      'https://ledger-desk.test/api/v1/feedback',
      { method: 'GET', headers: { cookie: companyA.viewer.cookie } },
    );
    expect(viewerList.status).toBe(403);

    // 6. Company A owner & reviewer read ONLY Company A items
    const listA = await SELF.fetch('https://ledger-desk.test/api/v1/feedback', {
      method: 'GET',
      headers: { cookie: companyA.reviewer.cookie },
    });
    expect(listA.status).toBe(200);
    const parsedA = z
      .object({
        orgId: z.string(),
        items: z.array(FeedbackItemSchema),
      })
      .parse(await listA.json());
    expect(parsedA.orgId).toBe(companyA.orgId);
    expect(parsedA.items).toHaveLength(1);
    expect(parsedA.items[0]?.feedbackId).toBe(itemA.feedbackId);

    // 7. Company B sees 0 of Company A's feedback items (even when filtering by corrA)
    const listB = await SELF.fetch(
      `https://ledger-desk.test/api/v1/feedback?correlationId=${encodeURIComponent(corrA)}`,
      { method: 'GET', headers: { cookie: companyB.owner.cookie } },
    );
    expect(listB.status).toBe(200);
    const parsedB = z
      .object({
        orgId: z.string(),
        items: z.array(FeedbackItemSchema),
      })
      .parse(await listB.json());
    expect(parsedB.orgId).toBe(companyB.orgId);
    expect(parsedB.items).toHaveLength(0);
  });
});
