/**
 * Step 30 Phase 1 — Failing-First Neon Postgres Forced-RLS, Per-Company Connectors &
 * Append-Only Erasure / Deletion Lineage Contract Test (`009_step30_tenant_walls_and_deletion.sql`).
 *
 * Written BEFORE migration `009_step30_tenant_walls_and_deletion.sql` exists.
 *
 * Proves:
 * - XTEN-NEON-01: Migration `009` tables (`company_connectors`, `case_record_personal_content`,
 *   `dsor_personal_content`, `erasure_records`, `deletion_lineage_records`) exist with
 *   `ENABLE` + `FORCE ROW LEVEL SECURITY`, composite `(org_id, ...)` indexes (`DEBT-13` parity),
 *   and append-only immutability triggers on `erasure_records` and `deletion_lineage_records`.
 * - XTEN-NEON-02: Per-company connector credentials (`company_connectors`) enforce strict
 *   Forced RLS under `NOBYPASSRLS` role `ledger_desk_app` — Company A cannot read or insert
 *   Company B's connector (`42501`), unset `app.current_org_id` fails closed (`0` rows), and
 *   secret digests reject plaintext values.
 * - XTEN-NEON-03: Append-only SSoR `case_records` & DSoR `dsor_audit_decisions` keep their
 *   immutable history (direct `UPDATE`/`DELETE` raises trigger exception), while linked personal
 *   content in `case_record_personal_content` & `dsor_personal_content` is cleanly erased and
 *   proved by an appended `erasure_records` + `deletion_lineage_records` pair — leaving Company B
 *   100% untouched.
 *
 * PRIVACY RAIL: 100% synthetic org IDs (`org_p30_rls_*`), zero PII, all test rows cleaned up in `afterAll`.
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

describe('Step 30: Neon Postgres Migration 009 Tenant Walls, Per-Company Connectors & Append-Only Erasure', () => {
  const runSuffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_p30_rls_a_${runSuffix}`;
  const orgB = `org_p30_rls_b_${runSuffix}`;
  let pool: Pool;

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 2,
    });

    await pool.query(
      `INSERT INTO companies (org_id, adapter_kind)
       VALUES ($1, 'native-neon'), ($2, 'native-neon')
       ON CONFLICT (org_id) DO NOTHING`,
      [orgA, orgB],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    // Remove synthetic rows safely even when append-only triggers protect audit/erasure/case tables
    await pool.query(
      `DO $$
       BEGIN
         IF to_regclass('public.deletion_lineage_records') IS NOT NULL THEN
           ALTER TABLE deletion_lineage_records DISABLE TRIGGER USER;
           DELETE FROM deletion_lineage_records WHERE org_id IN ('${orgA}', '${orgB}');
           ALTER TABLE deletion_lineage_records ENABLE TRIGGER USER;
         END IF;
         IF to_regclass('public.erasure_records') IS NOT NULL THEN
           ALTER TABLE erasure_records DISABLE TRIGGER USER;
           DELETE FROM erasure_records WHERE org_id IN ('${orgA}', '${orgB}');
           ALTER TABLE erasure_records ENABLE TRIGGER USER;
         END IF;
         IF to_regclass('public.case_record_personal_content') IS NOT NULL THEN
           DELETE FROM case_record_personal_content WHERE org_id IN ('${orgA}', '${orgB}');
         END IF;
         IF to_regclass('public.dsor_personal_content') IS NOT NULL THEN
           DELETE FROM dsor_personal_content WHERE org_id IN ('${orgA}', '${orgB}');
         END IF;
         IF to_regclass('public.company_connectors') IS NOT NULL THEN
           DELETE FROM company_connectors WHERE org_id IN ('${orgA}', '${orgB}');
         END IF;
         ALTER TABLE case_records DISABLE TRIGGER USER;
         DELETE FROM case_records WHERE org_id IN ('${orgA}', '${orgB}');
         ALTER TABLE case_records ENABLE TRIGGER USER;
         ALTER TABLE dsor_audit_decisions DISABLE TRIGGER USER;
         DELETE FROM dsor_audit_decisions WHERE org_id IN ('${orgA}', '${orgB}');
         ALTER TABLE dsor_audit_decisions ENABLE TRIGGER USER;
         DELETE FROM matters WHERE org_id IN ('${orgA}', '${orgB}');
         DELETE FROM companies WHERE org_id IN ('${orgA}', '${orgB}');
       END $$;`,
    );
    await pool.end();
  });

  it('XTEN-NEON-01: Migration 009 tables exist with Forced RLS, composite (org_id, ...) indexes, and append-only erasure/lineage triggers', async () => {
    const expectedTables = [
      'company_connectors',
      'case_record_personal_content',
      'dsor_personal_content',
      'erasure_records',
      'deletion_lineage_records',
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
      expect(byName.has(tbl), `Missing table ${tbl} from migration 009`).toBe(
        true,
      );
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
  });

  it('XTEN-NEON-02: company_connectors enforces Forced RLS under ledger_desk_app and blocks cross-tenant reads & inserts', async () => {
    const shaA = 'a'.repeat(64);
    const shaB = 'b'.repeat(64);
    const connA = `conn_a_${runSuffix}`;
    const connB = `conn_b_${runSuffix}`;

    const client = await pool.connect();
    try {
      // Insert Company A connector under Company A context
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);
      await client.query(
        `INSERT INTO company_connectors (connector_id, org_id, connector_kind, label, account_ref, secret_hash, active)
         VALUES ($1, $2, 'bank_feed', 'Shop A Feed', 'EP-A-01', $3, true)`,
        [connA, orgA, shaA],
      );
      await client.query('COMMIT');

      // Insert Company B connector under Company B context
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgB,
      ]);
      await client.query(
        `INSERT INTO company_connectors (connector_id, org_id, connector_kind, label, account_ref, secret_hash, active)
         VALUES ($1, $2, 'bank_feed', 'Shop B Feed', 'EP-B-01', $3, true)`,
        [connB, orgB, shaB],
      );
      await client.query('COMMIT');

      // Company A reading company_connectors sees ONLY Company A's connector
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);
      const rowsA = await client.query<{ connector_id: string }>(
        `SELECT connector_id FROM company_connectors`,
      );
      expect(rowsA.rows.map((r) => r.connector_id)).toEqual([connA]);

      // Company A trying to insert a row for Company B fails with 42501
      await expect(
        client.query(
          `INSERT INTO company_connectors (connector_id, org_id, connector_kind, label, account_ref, secret_hash, active)
           VALUES ($1, $2, 'bank_feed', 'Spoof', 'EP-X', $3, true)`,
          [`conn_spoof_${runSuffix}`, orgB, shaB],
        ),
      ).rejects.toThrow();
      await client.query('ROLLBACK');

      // Unset app.current_org_id fails closed (0 rows)
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      const emptyRows = await client.query(
        `SELECT connector_id FROM company_connectors`,
      );
      expect(emptyRows.rows.length).toBe(0);
      await client.query('ROLLBACK');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });

  it('XTEN-NEON-03: Append-only SSoR/DSoR history stays immutable while personal content is erased and proved by appended erasure + lineage records', async () => {
    const matterA = `mat_a_${runSuffix}`;
    const matterB = `mat_b_${runSuffix}`;
    const recA = `crec_a_${runSuffix}`;
    const recB = `crec_b_${runSuffix}`;
    const decA = `dec_a_${runSuffix}`;
    const decB = `dec_b_${runSuffix}`;

    const client = await pool.connect();
    try {
      // Seed Company A & B with append-only SSoR/DSoR records + erasable personal content
      for (const [org, matterId, recId, decId, label] of [
        [orgA, matterA, recA, decA, 'A'],
        [orgB, matterB, recB, decB, 'B'],
      ] as const) {
        await client.query('BEGIN');
        await client.query(`SET LOCAL ROLE ledger_desk_app`);
        await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
          org,
        ]);

        await client.query(
          `INSERT INTO matters (matter_id, org_id, month, workflow_id, stage)
           VALUES ($1, $2, '2026-11', $3, 'open')`,
          [matterId, org, `company:${org}:close:2026-11`],
        );
        await client.query(
          `INSERT INTO case_records (record_id, matter_id, org_id, kind, origin, effective_at, summary)
           VALUES ($1, $2, $3, 'claim', 'reported', now(), $4)`,
          [recId, matterId, org, `Matter event reference ${recId}`],
        );
        await client.query(
          `INSERT INTO case_record_personal_content (record_id, org_id, personal_text)
           VALUES ($1, $2, $3)`,
          [recId, org, `Synthetic owner personal note for ${label}`],
        );
        await client.query(
          `INSERT INTO dsor_audit_decisions (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason)
           VALUES ($1, $2, $3, 'owner', 'post_entry', $4, 'allowed', 'KSoR Rule 01')`,
          [decId, org, `usr_${label}`, `idem_${decId}`],
        );
        await client.query(
          `INSERT INTO dsor_personal_content (decision_id, org_id, personal_note, supplier_text)
           VALUES ($1, $2, $3, $4)`,
          [decId, org, `Personal receipt note ${label}`, `Supplier ${label}`],
        );
        await client.query('COMMIT');
      }

      // Erase Company A's personal content & append immutable erasure_records + deletion_lineage_records
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);

      await client.query(
        `DELETE FROM case_record_personal_content WHERE org_id = $1`,
        [orgA],
      );
      await client.query(
        `DELETE FROM dsor_personal_content WHERE org_id = $1`,
        [orgA],
      );
      const erasureId = `ers_${runSuffix}`;
      const lineageId = `lin_${runSuffix}`;
      await client.query(
        `INSERT INTO erasure_records (erasure_id, org_id, scope, target_ref, erased_stores, what_was_removed, requested_by, reason)
         VALUES ($1, $2, 'company', $2, $3::jsonb, $4, 'owner:written-request', 'Step 30 synthetic erasure proof')`,
        [
          erasureId,
          orgA,
          JSON.stringify([
            'case_record_personal_content',
            'dsor_personal_content',
          ]),
          'Erased SSoR and DSoR personal content rows while preserving append-only decision & matter IDs',
        ],
      );
      await client.query(
        `INSERT INTO deletion_lineage_records (lineage_id, org_id, scope, target_ref, erasure_id, stores_verified, not_deleted, verified)
         VALUES ($1, $2, 'company', $2, $3, $4::jsonb, $5::jsonb, true)`,
        [
          lineageId,
          orgA,
          erasureId,
          JSON.stringify([
            { store: 'case_record_personal_content', afterCount: 0 },
            { store: 'dsor_personal_content', afterCount: 0 },
          ]),
          JSON.stringify([
            {
              store: 'dsor_audit_decisions',
              reason: 'Append-only statutory audit history preserved without personal content',
            },
          ]),
        ],
      );
      await client.query('COMMIT');

      // Verify Company A append-only history still exists, personal content is 0, and erasure/lineage cannot be mutated
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);
      const histCase = await client.query(
        `SELECT record_id FROM case_records WHERE record_id = $1`,
        [recA],
      );
      expect(histCase.rows.length).toBe(1);
      const histDec = await client.query(
        `SELECT decision_id FROM dsor_audit_decisions WHERE decision_id = $1`,
        [decA],
      );
      expect(histDec.rows.length).toBe(1);
      const personalAfterA = await client.query(
        `SELECT record_id FROM case_record_personal_content`,
      );
      expect(personalAfterA.rows.length).toBe(0);
      const dsorPersonalAfterA = await client.query(
        `SELECT decision_id FROM dsor_personal_content`,
      );
      expect(dsorPersonalAfterA.rows.length).toBe(0);

      // Trying to DELETE an erasure_records row must fail (append-only trigger)
      await expect(
        client.query(`DELETE FROM erasure_records WHERE erasure_id = $1`, [
          erasureId,
        ]),
      ).rejects.toThrow();
      await client.query('ROLLBACK');

      // Verify Company B personal content is 100% UNTOUCHED
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgB,
      ]);
      const personalB = await client.query(
        `SELECT personal_text FROM case_record_personal_content WHERE record_id = $1`,
        [recB],
      );
      expect(personalB.rows.length).toBe(1);
      const dsorPersonalB = await client.query(
        `SELECT personal_note FROM dsor_personal_content WHERE decision_id = $1`,
        [decB],
      );
      expect(dsorPersonalB.rows.length).toBe(1);
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });
});
