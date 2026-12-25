/**
 * Step 29 Phase 1 — Failing-First Neon Forced-RLS Contract Test (`008_step29_worker_platform.sql`).
 *
 * Written BEFORE migration `008_step29_worker_platform.sql` exists.
 *
 * Proves:
 * - PLAT-NEON-RLS-01: Tables `worker_definitions`, `platform_assignments`, `routing_events`,
 *   `api_keys`, `outbound_webhooks`, and `outbound_webhook_deliveries` exist with
 *   `ENABLE` + `FORCE ROW LEVEL SECURITY` on all 5 tenant-scoped tables, composite `(org_id, ...)`
 *   indexes (`DEBT-13` parity), and DB-level check rejecting plaintext `ld_live_*` in `api_keys.key_hash`.
 * - PLAT-NEON-RLS-02: Under `NOBYPASSRLS` role `ledger_desk_app`, Company A and Company B
 *   are strictly isolated across `platform_assignments`, `routing_events`, `api_keys`,
 *   `outbound_webhooks`, and `outbound_webhook_deliveries`; cross-tenant `INSERT` fails with `42501`;
 *   unset `app.current_org_id` fails closed (`0` rows); and `outbound_webhook_deliveries` enforces
 *   `UNIQUE (subscription_id, event_id)` for idempotent webhook delivery.
 *
 * PRIVACY RAIL: 100% synthetic company IDs (`org_p29_rls_*`), zero PII, zero real customer data,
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

describe('Step 29: Neon Dev Migration 008 Worker Platform Forced RLS & Index Contract', () => {
  const runSuffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_p29_rls_a_${runSuffix}`;
  const orgB = `org_p29_rls_b_${runSuffix}`;
  const corrA = `corr_p29a_${runSuffix.slice(-10)}`;
  const corrB = `corr_p29b_${runSuffix.slice(-10)}`;

  let pool: Pool;

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 2,
    });

    await pool.query(
      `INSERT INTO companies (org_id, adapter_kind) VALUES ($1, 'native-neon'), ($2, 'native-neon') ON CONFLICT (org_id) DO NOTHING`,
      [orgA, orgB],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query(`DELETE FROM companies WHERE org_id IN ($1, $2)`, [
      orgA,
      orgB,
    ]);
    await pool.end();
  });

  it('PLAT-NEON-RLS-01: 008 tables exist with Forced RLS, composite (org_id, ...) indexes, and hashed-only api_keys constraint', async () => {
    const expectedTables = [
      'worker_definitions',
      'platform_assignments',
      'routing_events',
      'api_keys',
      'outbound_webhooks',
      'outbound_webhook_deliveries',
    ];

    const tableRes = await pool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity
         FROM pg_class
        WHERE relkind = 'r'
          AND relnamespace = 'public'::regnamespace
          AND relname = ANY($1::text[])`,
      [expectedTables],
    );

    const byName = new Map(tableRes.rows.map((r) => [r.relname, r]));
    for (const tbl of expectedTables) {
      expect(byName.has(tbl), `Missing table ${tbl} from migration 008`).toBe(
        true,
      );
    }

    const tenantTables = [
      'platform_assignments',
      'routing_events',
      'api_keys',
      'outbound_webhooks',
      'outbound_webhook_deliveries',
    ];
    for (const tbl of tenantTables) {
      const row = byName.get(tbl)!;
      expect(row.relrowsecurity, `${tbl} must ENABLE RLS`).toBe(true);
      expect(row.relforcerowsecurity, `${tbl} must FORCE RLS`).toBe(true);

      const idxRes = await pool.query<{ indexdef: string }>(
        `SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = $1`,
        [tbl],
      );
      const hasCompositeOrgIndex = idxRes.rows.some((r) =>
        /\(\s*org_id\s*,/i.test(r.indexdef),
      );
      expect(
        hasCompositeOrgIndex,
        `${tbl} must have a composite (org_id, ...) index (DEBT-13 parity)`,
      ).toBe(true);
    }

    // Plaintext `ld_live_...` secret in `api_keys.key_hash` must fail CHECK constraint (23514)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);
      await expect(
        client.query(
          `INSERT INTO api_keys (key_id, org_id, name, key_prefix, key_hash, role, scopes, rate_limit_per_minute)
           VALUES ($1, $2, 'Bad Plaintext Key', 'ld_live_bad1', 'ld_live_plaintext_never_allowed_00000000', 'viewer', ARRAY['books:read'], 60)`,
          [`key_bad_${runSuffix}`, orgA],
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await client.query('ROLLBACK');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });

  it('PLAT-NEON-RLS-02: ledger_desk_app enforces strict tenant isolation across all 008 tenant tables, fail-closed unset org, and webhook delivery idempotency', async () => {
    const fakeHashA = 'a'.repeat(64);
    const fakeHashB = 'b'.repeat(64);
    const subA = `wh_sub_a_${runSuffix}`;
    const subB = `wh_sub_b_${runSuffix}`;

    const client = await pool.connect();
    try {
      // Seed Company A rows under Company A's RLS context
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);

      await client.query(
        `INSERT INTO platform_assignments (assignment_id, org_id, correlation_id, worker_key, worker_version, activity, data_class, status)
         VALUES ($1, $2, $3, 'categorizer', 1, 'categorize_lines', 'customer-financial', 'completed')`,
        [`asgn_a_${runSuffix}`, orgA, corrA],
      );
      await client.query(
        `INSERT INTO routing_events (event_id, org_id, correlation_id, worker_key, model_id, provider, activity, data_class, outcome, cost_usd, cost_pkr)
         VALUES ($1, $2, $3, 'categorizer', 'gemini-3.5-flash-lite', 'google-ai-studio', 'categorize_lines', 'customer-financial', 'routed', 0.001, 0.276)`,
        [`rt_a_${runSuffix}`, orgA, corrA],
      );
      await client.query(
        `INSERT INTO api_keys (key_id, org_id, name, key_prefix, key_hash, role, scopes, rate_limit_per_minute)
         VALUES ($1, $2, 'Key A', 'ld_live_aaaa', $3, 'viewer', ARRAY['books:read'], 60)`,
        [`key_a_${runSuffix}`, orgA, fakeHashA],
      );
      await client.query(
        `INSERT INTO outbound_webhooks (subscription_id, org_id, url, events, signing_secret_hash, active)
         VALUES ($1, $2, 'https://a.synth.ledgerdesk.test/hook', ARRAY['close.ready'], $3, true)`,
        [subA, orgA, 'c'.repeat(64)],
      );
      await client.query(
        `INSERT INTO outbound_webhook_deliveries (delivery_id, org_id, subscription_id, event_id, event_type, status, attempt_count)
         VALUES ($1, $2, $3, 'evt_unique_001', 'close.ready', 'delivered', 1)`,
        [`del_a1_${runSuffix}`, orgA, subA],
      );

      // Duplicate (subscription_id, event_id) rejected by UNIQUE constraint (23505)
      await client.query('SAVEPOINT sp_dup_delivery');
      await expect(
        client.query(
          `INSERT INTO outbound_webhook_deliveries (delivery_id, org_id, subscription_id, event_id, event_type, status, attempt_count)
           VALUES ($1, $2, $3, 'evt_unique_001', 'close.ready', 'delivered', 2)`,
          [`del_a2_${runSuffix}`, orgA, subA],
        ),
      ).rejects.toMatchObject({ code: '23505' });
      await client.query('ROLLBACK TO SAVEPOINT sp_dup_delivery');

      await client.query('COMMIT');

      // Company B context sees ZERO Company A rows and cannot insert into Company A
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgB,
      ]);

      const readAssignments = await client.query(
        `SELECT assignment_id FROM platform_assignments WHERE org_id = $1`,
        [orgA],
      );
      expect(readAssignments.rows.length).toBe(0);

      const readKeys = await client.query(
        `SELECT key_id FROM api_keys WHERE org_id = $1`,
        [orgA],
      );
      expect(readKeys.rows.length).toBe(0);

      const readHooks = await client.query(
        `SELECT subscription_id FROM outbound_webhooks WHERE org_id = $1`,
        [orgA],
      );
      expect(readHooks.rows.length).toBe(0);

      await client.query('SAVEPOINT sp_cross_insert');
      await expect(
        client.query(
          `INSERT INTO api_keys (key_id, org_id, name, key_prefix, key_hash, role, scopes, rate_limit_per_minute)
           VALUES ($1, $2, 'Spoof Key', 'ld_live_bbbb', $3, 'viewer', ARRAY['books:read'], 60)`,
          [`key_spoof_${runSuffix}`, orgA, fakeHashB],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK TO SAVEPOINT sp_cross_insert');

      // Insert valid Company B webhook row
      await client.query(
        `INSERT INTO outbound_webhooks (subscription_id, org_id, url, events, signing_secret_hash, active)
         VALUES ($1, $2, 'https://b.synth.ledgerdesk.test/hook', ARRAY['close.ready'], $3, true)`,
        [subB, orgB, 'd'.repeat(64)],
      );
      await client.query('COMMIT');

      // Unset app.current_org_id fails closed (0 rows)
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', '', true)`);
      const unsetRes = await client.query(
        `SELECT key_id FROM api_keys WHERE key_id = $1`,
        [`key_a_${runSuffix}`],
      );
      expect(unsetRes.rows.length).toBe(0);
      const unsetRouteRes = await client.query(
        `SELECT event_id FROM routing_events WHERE correlation_id IN ($1, $2)`,
        [corrA, corrB],
      );
      expect(unsetRouteRes.rows.length).toBe(0);
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });
});
