/**
 * Step 26 Phase 2 — Failing-First Live Neon `dev` Forced RLS Contract Test
 * (`007_step26_feedback_and_import.sql`) & `wrangler.jsonc` Env Scaffolding Check.
 *
 * Written BEFORE migration `007_step26_feedback_and_import.sql`, `src/feedback/`,
 * or `wrangler.jsonc` staging/prod scaffolding exists.
 *
 * Proves:
 * - FBK-NEON-RLS-01: `feedback_items` and `chart_of_accounts` exist on Neon `dev` with
 *   `ENABLE` + `FORCE ROW LEVEL SECURITY`, strict `kind` CHECK constraint, and DB-level
 *   PII rejection (emails & phone numbers rejected with `23514`).
 * - FBK-NEON-RLS-02: Under `NOBYPASSRLS` role `ledger_desk_app`, Company A and Company B
 *   are strictly isolated on `feedback_items` and `chart_of_accounts`, cross-tenant `INSERT`
 *   fails with `42501`, `feedback_items` is append-only (`UPDATE`/`DELETE` refused `42501`),
 *   and unset `app.current_org_id` fails closed (`0` rows).
 * - CFG-WRANGLER-03: `venture/product/wrangler.jsonc` defines `env.staging` (`ledger-desk-staging`)
 *   and `env.production` (`ledger-desk-prod`) with fixed `BETTER_AUTH_BASE_URL` &
 *   `TRUSTED_ORIGINS`, isolated R2 buckets and queues, and ZERO test-only bypass flags or
 *   `DATABASE_URL`.
 *
 * PRIVACY RAIL: 100% synthetic company IDs (`org_p26_rls_*`), zero PII, zero real customer data,
 * all synthetic rows cleaned up in `afterAll`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadNeonDevUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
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

function stripJsoncComments(raw: string): string {
  // Strip single-line // comments outside double-quoted strings and /* */ block comments
  let out = '';
  let inString = false;
  let escape = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    const next = raw[i + 1];
    if (inString) {
      out += ch;
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < raw.length && raw[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

describe('Step 26: Neon Dev Migration 007 Forced RLS & Wrangler Env Scaffolding Contract', () => {
  const runSuffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_p26_rls_a_${runSuffix}`;
  const orgB = `org_p26_rls_b_${runSuffix}`;
  const corrA = `corr_p26_a_${runSuffix}`;
  const corrB = `corr_p26_b_${runSuffix}`;

  let pool: Pool;

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
    });
    await pool.query(
      'INSERT INTO companies (org_id) VALUES ($1), ($2) ON CONFLICT DO NOTHING',
      [orgA, orgB],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    try {
      await pool.query('DELETE FROM companies WHERE org_id = ANY($1)', [
        [orgA, orgB],
      ]);
    } finally {
      await pool.end();
    }
  });

  it('FBK-NEON-RLS-01: feedback_items & chart_of_accounts exist with Forced RLS, kind CHECK, and DB-level PII CHECK guards', async () => {
    const relRes = await pool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
       WHERE relname IN ('feedback_items', 'chart_of_accounts')
         AND relnamespace = 'public'::regnamespace
       ORDER BY relname`,
    );
    expect(relRes.rows).toHaveLength(2);
    for (const row of relRes.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }

    // Invalid feedback kind rejected by CHECK constraint (23514)
    await expect(
      pool.query(
        `INSERT INTO feedback_items (feedback_id, org_id, kind, correlation_id, description)
         VALUES ($1, $2, 'complaint', $3, 'Invalid kind check')`,
        [`fbk_bad_kind_${runSuffix}`, orgA, corrA],
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // Email PII in description rejected by DB CHECK constraint (23514)
    await expect(
      pool.query(
        `INSERT INTO feedback_items (feedback_id, org_id, kind, correlation_id, description)
         VALUES ($1, $2, 'bug', $3, 'Email me at founder@example.com for details')`,
        [`fbk_bad_email_${runSuffix}`, orgA, corrA],
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // Phone PII in description rejected by DB CHECK constraint (23514)
    await expect(
      pool.query(
        `INSERT INTO feedback_items (feedback_id, org_id, kind, correlation_id, description)
         VALUES ($1, $2, 'bug', $3, 'Reach me on +92 300 1234567 tomorrow')`,
        [`fbk_bad_phone_${runSuffix}`, orgA, corrA],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('FBK-NEON-RLS-02: ledger_desk_app (NOBYPASSRLS) enforces tenant isolation, append-only feedback_items, and fail-closed unset org', async () => {
    const fbkIdA = `fbk_a_${runSuffix}`;
    const fbkIdB = `fbk_b_${runSuffix}`;

    // Company A inserts own feedback + COA, and attempts cross-tenant INSERT + UPDATE/DELETE
    const clientA = await pool.connect();
    try {
      await clientA.query('BEGIN');
      await clientA.query('SET LOCAL ROLE ledger_desk_app');
      await clientA.query("SELECT set_config('app.current_org_id', $1, true)", [
        orgA,
      ]);

      await clientA.query(
        `INSERT INTO feedback_items (feedback_id, org_id, kind, correlation_id, description)
         VALUES ($1, $2, 'confusion', $3, 'Suspense prompt needed clearer tie-out note.')`,
        [fbkIdA, orgA, corrA],
      );

      await clientA.query(
        `INSERT INTO chart_of_accounts (org_id, account_code, account_name, category, idempotency_key)
         VALUES ($1, '4010', 'Easypaisa Sales', 'online_transfer', $2)`,
        [orgA, `coa_a_${runSuffix}`],
      );

      // Cross-tenant INSERT into orgB blocked by RLS (42501)
      await clientA.query('SAVEPOINT sp_cross_fbk');
      await expect(
        clientA.query(
          `INSERT INTO feedback_items (feedback_id, org_id, kind, correlation_id, description)
           VALUES ($1, $2, 'bug', $3, 'Spoofed cross-tenant insert')`,
          [`fbk_spoof_${runSuffix}`, orgB, corrB],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await clientA.query('ROLLBACK TO SAVEPOINT sp_cross_fbk');

      // Append-only: UPDATE & DELETE revoked on feedback_items (42501)
      await clientA.query('SAVEPOINT sp_no_upd');
      await expect(
        clientA.query(
          `UPDATE feedback_items SET description = 'Tampered' WHERE feedback_id = $1`,
          [fbkIdA],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await clientA.query('ROLLBACK TO SAVEPOINT sp_no_upd');

      await clientA.query('SAVEPOINT sp_no_del');
      await expect(
        clientA.query(`DELETE FROM feedback_items WHERE feedback_id = $1`, [
          fbkIdA,
        ]),
      ).rejects.toMatchObject({ code: '42501' });
      await clientA.query('ROLLBACK TO SAVEPOINT sp_no_del');

      await clientA.query('COMMIT');
    } catch (err) {
      await clientA.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      clientA.release();
    }

    // Company B inserts own row and verifies it CANNOT see Company A's feedback or COA
    const clientB = await pool.connect();
    try {
      await clientB.query('BEGIN');
      await clientB.query('SET LOCAL ROLE ledger_desk_app');
      await clientB.query("SELECT set_config('app.current_org_id', $1, true)", [
        orgB,
      ]);

      await clientB.query(
        `INSERT INTO feedback_items (feedback_id, org_id, kind, correlation_id, description)
         VALUES ($1, $2, 'praise', $3, 'Close pack summary was quick to read.')`,
        [fbkIdB, orgB, corrB],
      );

      const bFbk = await clientB.query<{ org_id: string; feedback_id: string }>(
        'SELECT org_id, feedback_id FROM feedback_items',
      );
      expect(bFbk.rows).toHaveLength(1);
      expect(bFbk.rows[0]?.org_id).toBe(orgB);
      expect(bFbk.rows[0]?.feedback_id).toBe(fbkIdB);

      const bCoa = await clientB.query(
        'SELECT account_code FROM chart_of_accounts',
      );
      expect(bCoa.rows).toHaveLength(0);

      await clientB.query('COMMIT');
    } catch (err) {
      await clientB.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      clientB.release();
    }

    // Fail-closed: unset org sees 0 rows
    const clientEmpty = await pool.connect();
    try {
      await clientEmpty.query('BEGIN');
      await clientEmpty.query('SET LOCAL ROLE ledger_desk_app');
      const fbkEmpty = await clientEmpty.query(
        'SELECT feedback_id FROM feedback_items',
      );
      const coaEmpty = await clientEmpty.query(
        'SELECT account_code FROM chart_of_accounts',
      );
      expect(fbkEmpty.rows).toHaveLength(0);
      expect(coaEmpty.rows).toHaveLength(0);
      await clientEmpty.query('COMMIT');
    } finally {
      clientEmpty.release();
    }
  });

  it('CFG-WRANGLER-03: wrangler.jsonc scaffolds staging & production envs with fixed baseURL and zero test-only flags or DATABASE_URL', () => {
    const wranglerPath = path.resolve(__dirname, '../../wrangler.jsonc');
    const raw = fs.readFileSync(wranglerPath, 'utf8');
    const cfg = JSON.parse(stripJsoncComments(raw)) as {
      env?: Record<
        string,
        {
          name?: string;
          vars?: Record<string, string>;
          r2_buckets?: Array<{ bucket_name?: string }>;
          queues?: {
            producers?: Array<{ queue?: string }>;
            consumers?: Array<{ queue?: string }>;
          };
        }
      >;
    };

    expect(cfg.env?.staging?.name).toBe('ledger-desk-staging');
    expect(cfg.env?.production?.name).toBe('ledger-desk-prod');

    for (const envName of ['staging', 'production'] as const) {
      const envCfg = cfg.env?.[envName];
      expect(envCfg?.vars?.APP_ENV).toBe(envName);
      expect(envCfg?.vars?.BETTER_AUTH_BASE_URL).toMatch(/^https:\/\//);
      expect(envCfg?.vars?.TRUSTED_ORIGINS).toMatch(/^https:\/\//);

      // Forbidden test flags & secrets must NEVER appear in wrangler.jsonc
      const forbiddenKeys = [
        'ENABLE_LEGACY_TEST_ROUTES',
        'ALLOW_TEST_CLOCK_HEADER',
        'ALLOW_DEV_FALLBACK_SECRETS',
        'ALLOW_LOCAL_DEV_OAUTH',
        'ALLOW_SYNTHETIC_RECEIPT_BYTES',
        'DATABASE_URL',
        'BETTER_AUTH_SECRET',
        'APPROVAL_SIGNING_SECRET',
        'PLATFORM_ADMIN_SECRET',
      ];
      for (const k of forbiddenKeys) {
        expect(envCfg?.vars?.[k]).toBeUndefined();
      }
    }

    expect(cfg.env?.staging?.r2_buckets?.[0]?.bucket_name).toBe(
      'ledger-desk-receipts-staging',
    );
    expect(cfg.env?.production?.r2_buckets?.[0]?.bucket_name).toBe(
      'ledger-desk-receipts-prod',
    );
    expect(cfg.env?.staging?.queues?.producers?.[0]?.queue).toBe(
      'ledger-desk-events-staging',
    );
    expect(cfg.env?.production?.queues?.producers?.[0]?.queue).toBe(
      'ledger-desk-events-prod',
    );
  });
});
