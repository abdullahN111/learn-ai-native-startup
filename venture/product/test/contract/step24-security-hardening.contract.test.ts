/**
 * Step 24 — Live Neon `dev` Security Hardening Contract Suite (`005_step24_security_hardening.sql`).
 *
 * Runs in Vitest's Node `contract` project directly against the live Neon `dev` branch
 * (with strict TLS `ssl: true` and `.dev.vars` DATABASE_URL) to prove:
 * - SEC-02-NEON-01: `verified_reviewers` is strictly `SELECT`-only for runtime role
 *   `ledger_desk_app` (`INSERT`, `UPDATE`, and `DELETE` fail with PostgreSQL `42501`
 *   insufficient_privilege), while `SELECT` returns active platform-verified ACCA reviewers.
 * - SEC-19-NEON-02: `whatsapp_links` enforces `ENABLE` + `FORCE ROW LEVEL SECURITY`
 *   (`relrowsecurity = true` and `relforcerowsecurity = true`), isolates cross-tenant
 *   `SELECT` and `DELETE` under `NOBYPASSRLS` role `ledger_desk_app`, allows same-tenant
 *   `DELETE` (lost/SIM-swapped phone unlink), and resolves active phone links narrowly via
 *   `resolve_whatsapp_link_by_phone(TEXT)`.
 *
 * PRIVACY RAIL: 100% synthetic IDs/emails/phones (@synth.ledgerdesk.test, +92300999xxxx).
 * Zero PII, zero real customer data, all synthetic rows cleaned up in `finally`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fetchAuthoritativeVerifiedReviewersFromNeon } from '../../src/auth/verified-reviewers-sync.js';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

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

describe('Step 24: Neon Dev Migration 005 Security Hardening Contract', () => {
  const runSuffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_sec24_a_${runSuffix}`;
  const orgB = `org_sec24_b_${runSuffix}`;
  const verifiedEmail = `acca.sec24.${runSuffix}@synth.ledgerdesk.test`;
  const fakeEmail = `attacker.sec24.${runSuffix}@synth.ledgerdesk.test`;
  const phoneA = `+92300990${String(Date.now()).slice(-4)}`;
  const phoneB = `+92300991${String(Date.now()).slice(-4)}`;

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
      await pool.query('DELETE FROM verified_reviewers WHERE email = ANY($1)', [
        [verifiedEmail, fakeEmail],
      ]);
      await pool.query('DELETE FROM companies WHERE org_id = ANY($1)', [
        [orgA, orgB],
      ]);
    } finally {
      await pool.end();
    }
  });

  it('SEC-02-NEON-01: verified_reviewers is SELECT-only for ledger_desk_app (INSERT/UPDATE/DELETE refused with 42501)', async () => {
    // Platform operator (DB owner) registers an approved synthetic ACCA reviewer
    await pool.query(
      `INSERT INTO verified_reviewers (email, credential_ref, verified_by, active)
       VALUES ($1, $2, 'platform:operator', true)`,
      [verifiedEmail, `ACCA-SYNTH-${runSuffix}`],
    );

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');

      // 1. Runtime role CAN verify an approved reviewer via SELECT
      const selected = await client.query<{
        email: string;
        active: boolean;
        credential_ref: string;
      }>(
        'SELECT email, active, credential_ref FROM verified_reviewers WHERE email = $1',
        [verifiedEmail],
      );
      expect(selected.rows).toHaveLength(1);
      expect(selected.rows[0]?.active).toBe(true);

      // 2. Runtime role MUST NOT be able to INSERT a self-registered reviewer
      await client.query('SAVEPOINT sp_insert');
      await expect(
        client.query(
          `INSERT INTO verified_reviewers (email, credential_ref) VALUES ($1, 'FAKE-999')`,
          [fakeEmail],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK TO SAVEPOINT sp_insert');

      // 3. Runtime role MUST NOT be able to UPDATE an existing reviewer row
      await client.query('SAVEPOINT sp_update');
      await expect(
        client.query(
          'UPDATE verified_reviewers SET active = false WHERE email = $1',
          [verifiedEmail],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK TO SAVEPOINT sp_update');

      // 4. Runtime role MUST NOT be able to DELETE from verified_reviewers
      await client.query('SAVEPOINT sp_delete');
      await expect(
        client.query('DELETE FROM verified_reviewers WHERE email = $1', [
          verifiedEmail,
        ]),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK TO SAVEPOINT sp_delete');

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });

  it('SEC-19-NEON-02: whatsapp_links enforces Forced RLS (SELECT & DELETE isolation) and narrow resolve_whatsapp_link_by_phone lookup', async () => {
    // 1. Verify catalog metadata confirms BOTH ENABLE and FORCE ROW LEVEL SECURITY
    const rlsMeta = await pool.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relrowsecurity, relforcerowsecurity
       FROM pg_class
       WHERE relname = 'whatsapp_links'
         AND relnamespace = 'public'::regnamespace`,
    );
    expect(rlsMeta.rows).toHaveLength(1);
    expect(rlsMeta.rows[0]?.relrowsecurity).toBe(true);
    expect(rlsMeta.rows[0]?.relforcerowsecurity).toBe(true);

    // 2. Insert orgA and orgB links under their own tenant-scoped ledger_desk_app sessions
    const runAsTenant = async <T>(
      orgId: string,
      fn: (c: import('pg').PoolClient) => Promise<T>,
    ): Promise<T> => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE ledger_desk_app');
        await client.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [orgId],
        );
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    };

    await runAsTenant(orgA, async (c) => {
      await c.query(
        `INSERT INTO whatsapp_links (phone_e164, org_id, user_id, opted_in)
         VALUES ($1, $2, 'user_owner_a', true)`,
        [phoneA, orgA],
      );
    });

    await runAsTenant(orgB, async (c) => {
      await c.query(
        `INSERT INTO whatsapp_links (phone_e164, org_id, user_id, opted_in)
         VALUES ($1, $2, 'user_owner_b', true)`,
        [phoneB, orgB],
      );
    });

    // 3. Cross-tenant SELECT under orgA MUST return 0 rows for orgB's phone
    await runAsTenant(orgA, async (c) => {
      const crossSelect = await c.query(
        'SELECT phone_e164, org_id FROM whatsapp_links WHERE phone_e164 = $1',
        [phoneB],
      );
      expect(crossSelect.rows).toHaveLength(0);

      // 4. Cross-tenant INSERT spoofing orgB while scoped to orgA MUST fail WITH CHECK (42501)
      await c.query('SAVEPOINT sp_spoof_ins');
      await expect(
        c.query(
          `INSERT INTO whatsapp_links (phone_e164, org_id, user_id, opted_in)
           VALUES ('+923009990000', $1, 'user_spoof', true)`,
          [orgB],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await c.query('ROLLBACK TO SAVEPOINT sp_spoof_ins');

      // 5. Cross-tenant DELETE attempting to unlink orgB's phone MUST affect 0 rows
      const crossDel = await c.query(
        'DELETE FROM whatsapp_links WHERE phone_e164 = $1',
        [phoneB],
      );
      expect(crossDel.rowCount).toBe(0);
    });

    // 6. Narrow SECURITY DEFINER resolve_whatsapp_link_by_phone works for inbound webhook routing
    const lookupClient = await pool.connect();
    try {
      await lookupClient.query('BEGIN');
      await lookupClient.query('SET LOCAL ROLE ledger_desk_app');
      const resolved = await lookupClient.query<{
        org_id: string;
        user_id: string;
        opted_in: boolean;
      }>('SELECT org_id, user_id, opted_in FROM resolve_whatsapp_link_by_phone($1)', [
        phoneB,
      ]);
      expect(resolved.rows).toHaveLength(1);
      expect(resolved.rows[0]).toMatchObject({
        org_id: orgB,
        user_id: 'user_owner_b',
        opted_in: true,
      });
      await lookupClient.query('COMMIT');
    } finally {
      lookupClient.release();
    }

    // 7. Same-tenant DELETE (owner unlinking own lost/SIM-swapped phone) succeeds
    await runAsTenant(orgB, async (c) => {
      const ownDel = await c.query(
        'DELETE FROM whatsapp_links WHERE phone_e164 = $1',
        [phoneB],
      );
      expect(ownDel.rowCount).toBe(1);
    });

    // 8. After unlink, resolve_whatsapp_link_by_phone returns 0 rows
    const postUnlink = await pool.connect();
    try {
      await postUnlink.query('BEGIN');
      await postUnlink.query('SET LOCAL ROLE ledger_desk_app');
      const resolvedAfter = await postUnlink.query(
        'SELECT org_id FROM resolve_whatsapp_link_by_phone($1)',
        [phoneB],
      );
      expect(resolvedAfter.rows).toHaveLength(0);
      await postUnlink.query('COMMIT');
    } finally {
      postUnlink.release();
    }
  });

  it('SEC-R01-NEON-03: fetchAuthoritativeVerifiedReviewersFromNeon reads Neon verified_reviewers as ledger_desk_app and propagates active=false deactivation', async () => {
    const syncEmail = `acca.sync.${runSuffix}@synth.ledgerdesk.test`;
    try {
      await pool.query(
        `INSERT INTO verified_reviewers (email, credential_ref, verified_by, active)
         VALUES ($1, $2, 'platform:operator', true)`,
        [syncEmail, `ACCA-SYNC-${runSuffix}`],
      );

      const snapshotActive = await fetchAuthoritativeVerifiedReviewersFromNeon(pool);
      const foundActive = snapshotActive.find((r) => r.email === syncEmail);
      expect(foundActive).toBeDefined();
      expect(foundActive?.active).toBe(true);

      // Deactivate in Neon -> authoritative snapshot immediately reflects active=false
      await pool.query(
        `UPDATE verified_reviewers SET active = false, revoked_at = now() WHERE email = $1`,
        [syncEmail],
      );
      const snapshotRevoked = await fetchAuthoritativeVerifiedReviewersFromNeon(pool);
      const foundRevoked = snapshotRevoked.find((r) => r.email === syncEmail);
      expect(foundRevoked).toBeDefined();
      expect(foundRevoked?.active).toBe(false);
    } finally {
      await pool.query('DELETE FROM verified_reviewers WHERE email = $1', [syncEmail]);
    }
  });
});
