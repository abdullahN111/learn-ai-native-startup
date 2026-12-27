/**
 * Step 31: Neon Postgres Forced-RLS, Cross-Tenant Isolation, 14-Day Retention Cleanup &
 * Deletion Contract Suite for `privacy_placeholder_mappings` (`010_step31_privacy_placeholders.sql`).
 *
 * Runs against Neon `dev` locally and ephemeral `postgres:16` in GitHub Actions CI ($0.00).
 * 100% synthetic org IDs (`org_p31_rls_*`), zero PII, clean `afterAll` teardown.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import { NeonPrivacyPlaceholderStore } from '../../src/privacy/placeholder-store.js';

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
      if (key === 'DATABASE_URL' && val) return val;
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

describe('Step 31: Neon Postgres Migration 010 Privacy Placeholder Mappings (Forced RLS, Retention & Deletion)', () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_p31_rls_a_${suffix}`;
  const orgB = `org_p31_rls_b_${suffix}`;
  let pool: Pool;
  let store: NeonPrivacyPlaceholderStore;

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 2,
    });
    store = new NeonPrivacyPlaceholderStore(pool);

    await pool.query(
      `INSERT INTO companies (org_id, adapter_kind)
       VALUES ($1, 'native-neon'), ($2, 'native-neon')
       ON CONFLICT (org_id) DO NOTHING`,
      [orgA, orgB],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query(
      `DO $$
       BEGIN
         IF to_regclass('public.privacy_placeholder_mappings') IS NOT NULL THEN
           DELETE FROM privacy_placeholder_mappings WHERE org_id IN ('${orgA}', '${orgB}');
         END IF;
         DELETE FROM companies WHERE org_id IN ('${orgA}', '${orgB}');
       END $$;`,
    );
    await pool.end();
  });

  it('PRIV-NEON-01: privacy_placeholder_mappings exists with ENABLE + FORCE RLS and composite (org_id, ...) indexes', async () => {
    const tblRes = await pool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity
         FROM pg_class
        WHERE relkind = 'r'
          AND relnamespace = 'public'::regnamespace
          AND relname = 'privacy_placeholder_mappings'`,
    );
    expect(tblRes.rows.length).toBe(1);
    expect(tblRes.rows[0]?.relrowsecurity).toBe(true);
    expect(tblRes.rows[0]?.relforcerowsecurity).toBe(true);

    const idxRes = await pool.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = 'privacy_placeholder_mappings'`,
    );
    expect(
      idxRes.rows.some((r) => /\(\s*org_id\s*,\s*conversation_id\s*\)/i.test(r.indexdef)),
    ).toBe(true);
    expect(
      idxRes.rows.some((r) => /\(\s*org_id\s*,\s*expires_at\s*\)/i.test(r.indexdef)),
    ).toBe(true);
  });

  it('PRIV-NEON-02: Enforces strict Forced RLS across Company A and Company B under ledger_desk_app', async () => {
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const convShared = `conv_shared_${suffix}`;

    await store.saveMappings(orgA, [
      {
        mappingId: `pmap_a_${suffix}`,
        orgId: orgA,
        conversationId: convShared,
        flowId: 'FLOW-03',
        placeholder: '[PRIVATE_PERSON_1]',
        label: 'private_person',
        originalValue: 'Synthetic Payee Alpha',
        createdAt: nowIso,
        expiresAt: expiresIso,
      },
    ]);
    await store.saveMappings(orgB, [
      {
        mappingId: `pmap_b_${suffix}`,
        orgId: orgB,
        conversationId: convShared,
        flowId: 'FLOW-03',
        placeholder: '[PRIVATE_PERSON_1]',
        label: 'private_person',
        originalValue: 'Synthetic Payee Beta',
        createdAt: nowIso,
        expiresAt: expiresIso,
      },
    ]);

    const rowsA = await store.listMappings(orgA, convShared, nowIso);
    expect(rowsA.map((r) => r.originalValue)).toEqual(['Synthetic Payee Alpha']);

    const rowsB = await store.listMappings(orgB, convShared, nowIso);
    expect(rowsB.map((r) => r.originalValue)).toEqual(['Synthetic Payee Beta']);

    // Direct SQL probe as NOBYPASSRLS ledger_desk_app without app.current_org_id -> 0 rows
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      const unsetRes = await client.query(
        `SELECT mapping_id FROM privacy_placeholder_mappings`,
      );
      expect(unsetRes.rows.length).toBe(0);
      await client.query('ROLLBACK');

      // Direct cross-tenant INSERT attempt by orgA into orgB fails with 42501
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ledger_desk_app`);
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgA,
      ]);
      await expect(
        client.query(
          `INSERT INTO privacy_placeholder_mappings
             (mapping_id, org_id, conversation_id, flow_id, placeholder, label, original_value)
           VALUES ($1, $2, 'conv_spoof', 'FLOW-03', '[PRIVATE_PERSON_9]', 'private_person', 'Spoofed')`,
          [`pmap_spoof_${suffix}`, orgB],
        ),
      ).rejects.toThrow();
      await client.query('ROLLBACK');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });

  it('PRIV-NEON-03: Scheduled 14-day retention cleanup purges expired rows only, and conversation/company deletion erases remaining rows cleanly', async () => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiredIso = new Date(nowMs - 60 * 60 * 1000).toISOString(); // 1 hour in the past
    const activeIso = new Date(nowMs + 14 * 24 * 60 * 60 * 1000).toISOString();
    const convRet = `conv_ret_${suffix}`;

    await store.saveMappings(orgA, [
      {
        mappingId: `pmap_exp_${suffix}`,
        orgId: orgA,
        conversationId: convRet,
        flowId: 'FLOW-04',
        placeholder: '[PRIVATE_PHONE_1]',
        label: 'private_phone',
        originalValue: '0300-5550101',
        createdAt: new Date(nowMs - 15 * 24 * 60 * 60 * 1000).toISOString(),
        expiresAt: expiredIso,
      },
      {
        mappingId: `pmap_act_${suffix}`,
        orgId: orgA,
        conversationId: convRet,
        flowId: 'FLOW-04',
        placeholder: '[PRIVATE_PHONE_2]',
        label: 'private_phone',
        originalValue: '0300-5550202',
        createdAt: nowIso,
        expiresAt: activeIso,
      },
    ]);

    // Scheduled cleanup purges ONLY the expired row
    const purged = await store.purgeExpiredForOrg(orgA, nowIso);
    expect(purged).toBe(1);

    const remaining = await store.listMappings(orgA, convRet, nowIso);
    expect(remaining.map((r) => r.placeholder)).toEqual(['[PRIVATE_PHONE_2]']);

    // Immediate conversation deletion erases active conversation mapping cleanly
    const deletedConv = await store.deleteByConversation(orgA, convRet);
    expect(deletedConv).toBe(1);
    expect((await store.listMappings(orgA, convRet, nowIso)).length).toBe(0);

    // Company deletion erases all remaining orgA rows while leaving orgB untouched
    const deletedOrgA = await store.deleteByOrg(orgA);
    expect(deletedOrgA).toBeGreaterThanOrEqual(1);

    const orgBStillIntact = await store.listMappings(
      orgB,
      `conv_shared_${suffix}`,
      nowIso,
    );
    expect(orgBStillIntact.length).toBe(1);
  });
});
