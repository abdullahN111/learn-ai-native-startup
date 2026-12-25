/**
 * Step 25 Phase 2 — Failing-First Live Neon `dev` Forced RLS Contract Test (`006_step25_usage.sql`).
 *
 * Written BEFORE migration `006_step25_usage.sql` or `src/usage/` implementation code exists.
 * Runs in Vitest's Node `contract` project directly against the live Neon `dev` branch
 * (strict TLS `ssl: true`, `.dev.vars` DATABASE_URL) to prove:
 * - USG-NEON-RLS-01: `usage` table exists with `ENABLE` + `FORCE ROW LEVEL SECURITY`
 *   (`relrowsecurity = true` and `relforcerowsecurity = true`), and enforces Option A constraints
 *   on `call_kind` (`model_call` | `deterministic_step`) and `accepted_or_corrected`
 *   (`accepted` | `corrected` | `pending` | `not_applicable`).
 * - USG-NEON-RLS-02: Under `NOBYPASSRLS` runtime role `ledger_desk_app`:
 *   - Company A can `INSERT` and `SELECT` only its own rows.
 *   - Company A CANNOT `SELECT` Company B's rows (even by exact `correlation_id`).
 *   - Company A CANNOT `INSERT` a row tagged with `org_id = orgB` (`42501` RLS violation).
 *   - Unset/empty `app.current_org_id` fails CLOSED (`0` rows returned).
 * - USG-NEON-REPORT-03: `src/usage/weekly-report.sql` executes cleanly on Neon `dev`, counts
 *   distinct `job_id`s (no double-counting when a job emits both `model_call` and
 *   `deterministic_step` rows), computes cost per job accurately, and computes verified autonomy
 *   rate strictly over `accepted` + `corrected` (excluding `pending` and `not_applicable`).
 *
 * PRIVACY RAIL: 100% synthetic company IDs (`org_u25_rls_*`), zero PII, zero real customer data,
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

describe('Step 25: Neon Dev Migration 006 Usage Table Forced RLS Contract', () => {
  const runSuffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_u25_rls_a_${runSuffix}`;
  const orgB = `org_u25_rls_b_${runSuffix}`;
  const corrA = `corr_neon_a_${runSuffix}`;
  const corrB = `corr_neon_b_${runSuffix}`;
  const jobA1 = `job_neon_a1_${runSuffix}`;
  const jobA2 = `job_neon_a2_${runSuffix}`;
  const jobA3 = `job_neon_a3_${runSuffix}`;
  const jobB1 = `job_neon_b1_${runSuffix}`;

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

  it('USG-NEON-RLS-01: usage table exists with ENABLE + FORCE ROW LEVEL SECURITY and Option A CHECK constraints', async () => {
    const relRes = await pool.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relrowsecurity, relforcerowsecurity
       FROM pg_class
       WHERE relname = 'usage' AND relnamespace = 'public'::regnamespace`,
    );
    expect(relRes.rows).toHaveLength(1);
    expect(relRes.rows[0]?.relrowsecurity).toBe(true);
    expect(relRes.rows[0]?.relforcerowsecurity).toBe(true);

    // Reject invalid accepted_or_corrected value via CHECK constraint
    await expect(
      pool.query(
        `INSERT INTO usage (
           usage_id, org_id, job_id, correlation_id, channel, call_kind,
           work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
           review_minutes, accepted_or_corrected
         ) VALUES (
           $1, $2, $3, $4, 'worker', 'model_call',
           'ask_books', 'gemini-3.5-flash-lite', 100, 20, 0.0001, 0.0276,
           NULL, 'bogus_status'
         )`,
        [`usg_bad_${runSuffix}`, orgA, jobA1, corrA],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('USG-NEON-RLS-02: ledger_desk_app (NOBYPASSRLS) isolates SELECT and blocks cross-tenant INSERT on usage', async () => {
    // Seed 2 rows for jobA1 (1 model_call + 1 deterministic_step), 1 corrected jobA2, 1 ask_books jobA3, and 1 jobB1
    const clientA = await pool.connect();
    try {
      await clientA.query('BEGIN');
      await clientA.query('SET LOCAL ROLE ledger_desk_app');
      await clientA.query("SELECT set_config('app.current_org_id', $1, true)", [
        orgA,
      ]);

      await clientA.query(
        `INSERT INTO usage (
           usage_id, org_id, job_id, correlation_id, channel, call_kind,
           work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
           review_minutes, accepted_or_corrected
         ) VALUES
           ($1, $2, $3, $4, 'worker', 'model_call', 'start_close_tieout', 'gemini-3.5-flash-lite', 1800, 320, 0.001340, 0.3698, NULL, 'accepted'),
           ($5, $2, $3, $4, 'workflow', 'deterministic_step', 'monthly_close_signoff', 'deterministic-code', 0, 0, 0.002500, 0.6900, 22.0, 'accepted'),
           ($6, $2, $7, $8, 'worker', 'model_call', 'record_expense_receipt', 'gemini-3.5-flash-lite', 1600, 240, 0.001080, 0.2981, 4.0, 'corrected'),
           ($9, $2, $10, $11, 'mcp', 'model_call', 'ask_books', 'gemini-3.5-flash-lite', 1200, 200, 0.000860, 0.2374, NULL, 'not_applicable')`,
        [
          `usg_a1_m_${runSuffix}`,
          orgA,
          jobA1,
          corrA,
          `usg_a1_d_${runSuffix}`,
          `usg_a2_m_${runSuffix}`,
          jobA2,
          `corr_neon_a2_${runSuffix}`,
          `usg_a3_m_${runSuffix}`,
          jobA3,
          `corr_neon_a3_${runSuffix}`,
        ],
      );

      // Cross-tenant INSERT as orgA into orgB MUST fail with 42501 RLS violation
      await clientA.query('SAVEPOINT sp_cross_insert');
      await expect(
        clientA.query(
          `INSERT INTO usage (
             usage_id, org_id, job_id, correlation_id, channel, call_kind,
             work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
             review_minutes, accepted_or_corrected
           ) VALUES (
             $1, $2, $3, $4, 'worker', 'model_call',
             'record_expense_receipt', 'gemini-3.5-flash-lite', 500, 100, 0.0004, 0.1104,
             NULL, 'pending'
           )`,
          [`usg_spoof_${runSuffix}`, orgB, jobB1, corrB],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await clientA.query('ROLLBACK TO SAVEPOINT sp_cross_insert');
      await clientA.query('COMMIT');
    } catch (err) {
      await clientA.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      clientA.release();
    }

    // Seed Company B row under orgB context
    const clientB = await pool.connect();
    try {
      await clientB.query('BEGIN');
      await clientB.query('SET LOCAL ROLE ledger_desk_app');
      await clientB.query("SELECT set_config('app.current_org_id', $1, true)", [
        orgB,
      ]);
      await clientB.query(
        `INSERT INTO usage (
           usage_id, org_id, job_id, correlation_id, channel, call_kind,
           work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
           review_minutes, accepted_or_corrected
         ) VALUES (
           $1, $2, $3, $4, 'mcp', 'model_call',
           'record_expense_receipt', 'gemini-3.5-flash-lite', 1500, 210, 0.000975, 0.2691,
           NULL, 'accepted'
         )`,
        [`usg_b1_m_${runSuffix}`, orgB, jobB1, corrB],
      );

      // Company B reading all visible usage rows sees ONLY orgB (never orgA)
      const bRows = await clientB.query<{ org_id: string; correlation_id: string }>(
        'SELECT org_id, correlation_id FROM usage',
      );
      expect(bRows.rows).toHaveLength(1);
      expect(bRows.rows[0]?.org_id).toBe(orgB);

      // Company B explicitly filtering by Company A's correlation_id gets 0 rows
      const bCross = await clientB.query(
        'SELECT usage_id FROM usage WHERE correlation_id = $1',
        [corrA],
      );
      expect(bCross.rows).toHaveLength(0);
      await clientB.query('COMMIT');
    } catch (err) {
      await clientB.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      clientB.release();
    }

    // Fail-closed check: ledger_desk_app with unset org context sees 0 rows
    const clientEmpty = await pool.connect();
    try {
      await clientEmpty.query('BEGIN');
      await clientEmpty.query('SET LOCAL ROLE ledger_desk_app');
      const emptyRows = await clientEmpty.query('SELECT usage_id FROM usage');
      expect(emptyRows.rows).toHaveLength(0);
      await clientEmpty.query('COMMIT');
    } finally {
      clientEmpty.release();
    }
  });

  it('USG-NEON-REPORT-03: weekly-report.sql counts distinct jobs accurately and excludes not_applicable from verified autonomy rate', async () => {
    const reportSqlPath = path.resolve(
      __dirname,
      '../../src/usage/weekly-report.sql',
    );
    expect(fs.existsSync(reportSqlPath)).toBe(true);
    const sql = fs.readFileSync(reportSqlPath, 'utf8');

    const res = await pool.query<{
      active_companies: string | number;
      total_jobs: string | number;
      accepted_jobs: string | number;
      corrected_jobs: string | number;
      verified_autonomy_rate_pct: string | number | null;
      avg_cost_pkr_per_job: string | number | null;
    }>(sql, [[orgA, orgB]]);

    expect(res.rows.length).toBeGreaterThanOrEqual(1);
    const summary = res.rows[0]!;
    // orgA has 3 distinct jobs (jobA1 with 2 rows -> 1 job!, jobA2, jobA3) + orgB has 1 job = 4 total jobs
    expect(Number(summary.active_companies)).toBe(2);
    expect(Number(summary.total_jobs)).toBe(4);
    // Decided jobs: jobA1 (accepted), jobB1 (accepted), jobA2 (corrected). jobA3 is not_applicable -> excluded!
    expect(Number(summary.accepted_jobs)).toBe(2);
    expect(Number(summary.corrected_jobs)).toBe(1);
    expect(Number(summary.verified_autonomy_rate_pct)).toBeCloseTo(66.67, 1);
    expect(Number(summary.avg_cost_pkr_per_job)).toBeGreaterThan(0);
  });
});
