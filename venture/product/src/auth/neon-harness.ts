/**
 * Live Neon Dev Harness for Step 20 Better Auth + Single Tenant Module + Forced RLS Contract Tests.
 *
 * Runs directly against your Neon `dev` branch (DATABASE_URL from git-ignored `.dev.vars`)
 * using the real `better-auth` + `organization()` plugin, `resolveTenantFromNeonSession`,
 * `withTenantNeonTransaction` (`SET LOCAL ROLE ledger_desk_app` + `set_config`), and `DsorDoor`.
 *
 * PRIVACY RAIL: 100% synthetic tenants & users (@synth.ledgerdesk.test). Never logs DATABASE_URL.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { z } from 'zod';
import { NativeNeonLedgerAdapter } from '../dsor/adapters/native-neon.js';
import { resolvePgSsl } from '../dsor/pg-ssl.js';
import { DsorDoor } from '../dsor/pipeline.js';
import {
  createLedgerDeskAuth,
  DEFAULT_DEV_BETTER_AUTH_SECRET,
} from './index.js';
import {
  resolveTenantFromNeonSession,
  toDsorVerifiedCaller,
  withTenantNeonTransaction,
} from './tenant.js';

function loadNeonDevUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const devVarsPath = path.resolve(__dirname, '../../.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    const content = fs.readFileSync(devVarsPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) {
        return val;
      }
    }
  }
  throw new Error(
    'Neon dev DATABASE_URL not found in process.env or venture/product/.dev.vars.',
  );
}

function normalizePgUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.searchParams.delete('channel_binding');
    return u.toString();
  } catch {
    return raw;
  }
}

function mergeCookies(existing: string, res: Response): string {
  const jar = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');
      if (eq > 0) {
        jar.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
      }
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
    if (raw) {
      setCookies.push(...raw.split(/,(?=\s*[^;,\s]+=)/));
    }
  }
  for (const h of setCookies) {
    const seg = h.split(';')[0]?.trim() ?? '';
    const eq = seg.indexOf('=');
    if (eq > 0) {
      jar.set(seg.slice(0, eq).trim(), seg.slice(eq + 1).trim());
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export async function createNeonAuthTenantHarness() {
  const connectionString = normalizePgUrl(loadNeonDevUrl());
  const pool = new Pool({
    connectionString,
    max: 10,
    ssl: resolvePgSsl(connectionString),
  });

  const auth = await createLedgerDeskAuth({
    database: pool,
    secret:
      process.env.BETTER_AUTH_SECRET?.trim() || DEFAULT_DEV_BETTER_AUTH_SECRET,
    baseURL: 'https://ledger-desk.test',
  });

  const ledgerAdapter = new NativeNeonLedgerAdapter(connectionString);
  const door = new DsorDoor(ledgerAdapter);

  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  async function callAuth(
    pathname: string,
    body: Record<string, unknown>,
    cookie?: string,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      origin: 'https://ledger-desk.test',
    };
    if (cookie) headers.cookie = cookie;
    return auth.handler(
      new Request(`https://ledger-desk.test${pathname}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }),
    );
  }

  async function ensureCompanyRow(orgId: string): Promise<void> {
    await withTenantNeonTransaction(pool, { orgId }, async (client) => {
      await client.query(
        `INSERT INTO companies (org_id, adapter_kind) VALUES ($1, 'native-neon') ON CONFLICT (org_id) DO NOTHING`,
        [orgId],
      );
    });
  }

  async function signUp(label: string, suffix: string) {
    const email = `${label}.${suffix}@synth.ledgerdesk.test`;
    const res = await callAuth('/api/auth/sign-up/email', {
      email,
      password: `SynthNeon!2026_${suffix}`,
      name: `Synth ${label} ${suffix}`,
    });
    if (res.status !== 200) {
      throw new Error(`Better Auth sign-up failed (${res.status}): ${await res.text()}`);
    }
    const cookie = mergeCookies('', res);
    const parsed = z
      .object({ user: z.object({ id: z.string().min(1), email: z.string() }) })
      .parse(await res.json());
    createdUserIds.push(parsed.user.id);
    return { userId: parsed.user.id, email: parsed.user.email, cookie };
  }

  async function createOrg(
    ownerCookie: string,
    name: string,
    slug: string,
  ): Promise<{ orgId: string; ownerCookie: string }> {
    const res = await callAuth(
      '/api/auth/organization/create',
      { name, slug },
      ownerCookie,
    );
    if (res.status !== 200) {
      throw new Error(`Better Auth org create failed (${res.status}): ${await res.text()}`);
    }
    const parsed = z.object({ id: z.string().min(1) }).parse(await res.json());
    createdOrgIds.push(parsed.id);
    await ensureCompanyRow(parsed.id);

    const actRes = await callAuth(
      '/api/auth/organization/set-active',
      { organizationId: parsed.id },
      ownerCookie,
    );
    if (actRes.status !== 200) {
      throw new Error(`Better Auth set-active failed (${actRes.status}): ${await actRes.text()}`);
    }
    return { orgId: parsed.id, ownerCookie: mergeCookies(ownerCookie, actRes) };
  }

  async function inviteAndJoin(
    ownerCookie: string,
    orgId: string,
    invitee: { userId: string; email: string; cookie: string },
    role: 'reviewer' | 'viewer',
  ) {
    const invRes = await callAuth(
      '/api/auth/organization/invite-member',
      { email: invitee.email, role, organizationId: orgId },
      ownerCookie,
    );
    if (invRes.status !== 200) {
      throw new Error(`Invite failed (${invRes.status}): ${await invRes.text()}`);
    }
    const inv = z.object({ id: z.string().min(1) }).parse(await invRes.json());

    const accRes = await callAuth(
      '/api/auth/organization/accept-invitation',
      { invitationId: inv.id },
      invitee.cookie,
    );
    if (accRes.status !== 200) {
      throw new Error(`Accept invite failed (${accRes.status}): ${await accRes.text()}`);
    }
    let cookie = mergeCookies(invitee.cookie, accRes);

    const actRes = await callAuth(
      '/api/auth/organization/set-active',
      { organizationId: orgId },
      cookie,
    );
    if (actRes.status !== 200) {
      throw new Error(`Set active failed (${actRes.status}): ${await actRes.text()}`);
    }
    cookie = mergeCookies(cookie, actRes);
    return { ...invitee, cookie };
  }

  return {
    async createSyntheticTenantSetup() {
      const suffix = `neon-${crypto.randomUUID().slice(0, 8)}`;
      const [ownerA0, reviewerA0, viewerA0, ownerB0] = await Promise.all([
        signUp('ownerA', suffix),
        signUp('reviewerA', suffix),
        signUp('viewerA', suffix),
        signUp('ownerB', suffix),
      ]);

      const [orgA, orgB] = await Promise.all([
        createOrg(
          ownerA0.cookie,
          `Synth Neon Alpha ${suffix}`,
          `synth-neon-a-${suffix}`.toLowerCase(),
        ),
        createOrg(
          ownerB0.cookie,
          `Synth Neon Beta ${suffix}`,
          `synth-neon-b-${suffix}`.toLowerCase(),
        ),
      ]);

      const [reviewerA, viewerA] = await Promise.all([
        inviteAndJoin(orgA.ownerCookie, orgA.orgId, reviewerA0, 'reviewer'),
        inviteAndJoin(orgA.ownerCookie, orgA.orgId, viewerA0, 'viewer'),
      ]);

      return {
        orgAId: orgA.orgId,
        orgBId: orgB.orgId,
        ownerA: { ...ownerA0, cookie: orgA.ownerCookie },
        reviewerA,
        viewerA,
        ownerB: { ...ownerB0, cookie: orgB.ownerCookie },
      };
    },

    async resolveTenantFromCookie(cookie: string) {
      const res = await resolveTenantFromNeonSession(
        auth,
        pool,
        new Headers({ cookie }),
      );
      if (!res.ok) {
        return { ok: false, status: res.status, reason: res.error };
      }
      return { ok: true, status: 200, context: res.context };
    },

    async removeMemberFromOrg(input: {
      ownerCookie: string;
      orgId: string;
      memberEmail: string;
    }) {
      const res = await callAuth(
        '/api/auth/organization/remove-member',
        { memberIdOrEmail: input.memberEmail, organizationId: input.orgId },
        input.ownerCookie,
      );
      if (res.status !== 200) {
        throw new Error(`Remove member failed (${res.status}): ${await res.text()}`);
      }
    },

    async seedSyntheticEntryInOrg(orgId: string, supplier: string) {
      const entryId = `ent_neon_${crypto.randomUUID().slice(0, 10)}`;
      await withTenantNeonTransaction(pool, { orgId }, async (client) => {
        await client.query(
          `INSERT INTO ledger_entries
            (entry_id, org_id, month, entry_date, direction, amount_minor, amount_pkr, currency, category, supplier, status, note, idempotency_key)
           VALUES ($1, $2, '2026-11', '2026-11-15', 'out', 425000, '4250.00', 'PKR', 'shop_ops', $3, 'posted', 'Synthetic RLS probe', $4)`,
          [entryId, orgId, supplier, `idem:${entryId}`],
        );
      });
      return entryId;
    },

    async queryLedgerEntriesUnderRls(orgId: string) {
      return withTenantNeonTransaction(pool, { orgId }, async (client) => {
        const res = await client.query<{ org_id: string; entry_id: string }>(
          `SELECT org_id, entry_id FROM ledger_entries`,
        );
        return res.rows.map((r) => ({ orgId: r.org_id, entryId: r.entry_id }));
      });
    },

    async executeDsorCommandWithSpoofedOrg(input: {
      callerCookie: string;
      spoofedOrgId: string;
    }) {
      const tenant = await resolveTenantFromNeonSession(
        auth,
        pool,
        new Headers({ cookie: input.callerCookie }),
      );
      if (!tenant.ok) {
        throw new Error(`Tenant resolution failed: ${tenant.error}`);
      }
      const result = await door.executeCommand({
        verifiedCaller: toDsorVerifiedCaller(tenant.context),
        operation: 'post_entry',
        idempotencyKey: `neon-dsor-spoof:${crypto.randomUUID()}`,
        payload: {
          companyId: input.spoofedOrgId,
          month: '2026-11',
          date: '2026-11-15',
          amountPkr: '1500',
          currency: 'PKR',
          supplier: 'SPOOFED_NEON_VENDOR',
        },
      });
      return {
        outcome: result.outcome,
        decisionId: result.decisionId,
        ...(result.reason !== undefined ? { reason: result.reason } : {}),
      };
    },

    async dispose() {
      // Clean up synthetic test records from Neon dev (keeping append-only audit rows intact!)
      if (createdOrgIds.length > 0) {
        await pool
          .query(`DELETE FROM "organization" WHERE id = ANY($1::text[])`, [
            createdOrgIds,
          ])
          .catch(() => {});
      }
      if (createdUserIds.length > 0) {
        await pool
          .query(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [
            createdUserIds,
          ])
          .catch(() => {});
      }
      await ledgerAdapter.dispose();
      await pool.end();
    },
  };
}
