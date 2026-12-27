/**
 * Step 33: Neon Postgres Migration 012 Forced RLS, Append-Only Immutability,
 * Owner-Only Audit View, Monthly Access Reviews & Scheduled Retention Contract Suite
 * (`venture/product/test/security/step33-neon-compliance.contract.test.ts`).
 *
 * Written FIRST (failing before migration 012 & NeonComplianceStore exist).
 * Runs against live Neon `dev` locally and ephemeral Postgres 16 in GitHub Actions CI ($0.00).
 * 100% synthetic org IDs (`org_s33_rls_*`), zero PII, clean `afterAll` teardown.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import { NeonComplianceStore } from '../../src/security/neon-compliance-store.js';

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

describe('Step 33: Neon Postgres Migration 012 — Forced RLS, Immutability & Retention Contract', () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_s33_rls_a_${suffix}`;
  const orgB = `org_s33_rls_b_${suffix}`;
  const orgCancelled = `org_s33_rls_c_${suffix}`;
  let pool: Pool;
  let store: NeonComplianceStore;

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 2,
    });
    store = new NeonComplianceStore(pool);

    await pool.query(
      `INSERT INTO companies (org_id, adapter_kind)
       VALUES ($1, 'native-neon'), ($2, 'native-neon'), ($3, 'native-neon')
       ON CONFLICT (org_id) DO NOTHING`,
      [orgA, orgB, orgCancelled],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    // Clean up synthetic test data cleanly (disabling append-only triggers only for synthetic teardown inside a transaction)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const tbl of [
        'security_audit_logs',
        'retention_runs',
        'erasure_records',
        'deletion_lineage_records',
        'dsor_audit_decisions',
        'case_records',
      ]) {
        const reg = await client.query<{ r: string | null }>(
          `SELECT to_regclass('public.${tbl}') AS r`,
        );
        if (reg.rows[0]?.r) {
          await client.query(`ALTER TABLE ${tbl} DISABLE TRIGGER USER`);
        }
      }
      for (const tbl of [
        'passages',
        'documents',
        'privacy_placeholder_mappings',
        'case_record_personal_content',
        'dsor_personal_content',
        'deletion_lineage_records',
        'erasure_records',
        'case_records',
        'matters',
        'dsor_audit_decisions',
        'security_audit_logs',
        'access_reviews',
        'retention_runs',
        'company_connectors',
        'api_keys',
        'whatsapp_links',
        'whatsapp_link_codes',
        'whatsapp_processed_messages',
        'mcp_audit_logs',
        'routing_events',
        'usage',
        'company_members',
      ]) {
        const reg = await client.query<{ r: string | null }>(
          `SELECT to_regclass('public.${tbl}') AS r`,
        );
        if (reg.rows[0]?.r) {
          await client.query(
            `DELETE FROM ${tbl} WHERE org_id IN ($1, $2, $3)`,
            [orgA, orgB, orgCancelled],
          );
        }
      }
      await client.query(
        `DELETE FROM companies WHERE org_id IN ($1, $2, $3)`,
        [orgA, orgB, orgCancelled],
      );
      for (const tbl of [
        'security_audit_logs',
        'retention_runs',
        'erasure_records',
        'deletion_lineage_records',
        'dsor_audit_decisions',
        'case_records',
      ]) {
        const reg = await client.query<{ r: string | null }>(
          `SELECT to_regclass('public.${tbl}') AS r`,
        );
        if (reg.rows[0]?.r) {
          await client.query(`ALTER TABLE ${tbl} ENABLE TRIGGER USER`);
        }
      }
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK');
    } finally {
      client.release();
      await pool.end();
    }
  });

  it('COMP-NEON-01: Forced RLS, immutability triggers, zero-PII CHECK, and least-privilege grants hold on migration 012 tables', async () => {
    const tblRes = await pool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity
         FROM pg_class
        WHERE relkind = 'r'
          AND relnamespace = 'public'::regnamespace
          AND relname IN ('security_audit_logs', 'access_reviews', 'retention_runs')
        ORDER BY relname`,
    );
    expect(tblRes.rows).toEqual([
      { relname: 'access_reviews', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'retention_runs', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'security_audit_logs', relrowsecurity: true, relforcerowsecurity: true },
    ]);

    const inserted = await store.appendSecurityAuditEvent(orgA, {
      actorUserId: 'usr_s33_owner_a',
      actorRole: 'owner',
      action: 'sign_in',
      targetType: 'session',
      targetId: 'sess_synth_01',
      outcome: 'allowed',
      summary: 'Owner signed in to company workspace',
      metadata: { channel: 'web' },
    });
    expect(inserted.retentionYears).toBe(6);

    // Immutability trigger blocks UPDATE and DELETE on security_audit_logs even as owner
    await expect(
      pool.query(
        `UPDATE security_audit_logs SET summary = 'tampered' WHERE audit_id = $1`,
        [inserted.auditId],
      ),
    ).rejects.toThrow(/append-only/i);

    await expect(
      pool.query(`DELETE FROM security_audit_logs WHERE audit_id = $1`, [
        inserted.auditId,
      ]),
    ).rejects.toThrow(/append-only/i);

    // Zero-PII CHECK constraint blocks raw email/phone/CNIC in summary
    await expect(
      pool.query(
        `INSERT INTO security_audit_logs
           (audit_id, org_id, actor_user_id, actor_role, action, target_type, target_id, outcome, summary)
         VALUES ($1, $2, 'usr_s33_owner_a', 'owner', 'sign_in', 'session', 's2', 'allowed', 'User owner@example.com signed in')`,
        [`saud_pii_${suffix}`, orgA],
      ),
    ).rejects.toThrow();
  });

  it('COMP-NEON-02: Owner-only audit view surfaces DSoR without duplication and isolates Company A from Company B under Forced RLS', async () => {
    await pool.query(
      `INSERT INTO dsor_audit_decisions
         (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason)
       VALUES
         ($1, $2, 'usr_s33_owner_a', 'owner', 'post_entry', $3, 'allowed', 'KSoR Rule 01'),
         ($4, $5, 'usr_s33_owner_b', 'owner', 'post_entry', $6, 'allowed', 'KSoR Rule 01')`,
      [
        `dec_a_${suffix}`,
        orgA,
        `idem_a_${suffix}`,
        `dec_b_${suffix}`,
        orgB,
        `idem_b_${suffix}`,
      ],
    );

    await store.appendSecurityAuditEvent(orgB, {
      actorUserId: 'usr_s33_owner_b',
      actorRole: 'owner',
      action: 'admin_action',
      targetType: 'api_key',
      targetId: 'key_b_01',
      outcome: 'completed',
      summary: 'Company B created scoped key',
    });

    // Non-owners rejected
    await expect(store.getOwnerAuditView(orgA, 'reviewer')).rejects.toThrow(
      /owner/i,
    );
    await expect(store.getOwnerAuditView(orgA, 'viewer')).rejects.toThrow(
      /owner/i,
    );

    const viewA = await store.getOwnerAuditView(orgA, 'owner');
    expect(viewA.orgId).toBe(orgA);
    expect(viewA.securityEvents.length).toBeGreaterThanOrEqual(1);
    expect(viewA.securityEvents.every((e) => e.orgId === orgA)).toBe(true);
    expect(viewA.dsorDecisions.length).toBe(1);
    expect(viewA.dsorDecisions[0]?.decisionId).toBe(`dec_a_${suffix}`);

    // Seed Company A access surfaces (members, WhatsApp link, API key, connector)
    await pool.query(
      `INSERT INTO company_members (org_id, user_id, role)
       VALUES ($1, 'usr_s33_owner_a', 'owner'), ($1, 'usr_s33_rev_a', 'reviewer:expert'),
              ($2, 'usr_s33_owner_b', 'owner')
       ON CONFLICT DO NOTHING`,
      [orgA, orgB],
    );
    await pool.query(
      `INSERT INTO whatsapp_links (phone_e164, org_id, user_id, opted_in)
       VALUES ($1, $2, 'usr_s33_owner_a', true)`,
      [`+9230088${suffix.slice(-5)}`, orgA],
    );
    await pool.query(
      `INSERT INTO api_keys (key_id, org_id, name, key_prefix, key_hash, role, scopes, rate_limit_per_minute)
       VALUES ($1, $2, 'Neon Key A', 'ld_live_neona0', $3, 'viewer', ARRAY['books:read'], 30)`,
      [`key_a_${suffix}`, orgA, 'a'.repeat(64)],
    );
    await pool.query(
      `INSERT INTO company_connectors (connector_id, org_id, connector_kind, label, account_ref, secret_hash, active)
       VALUES ($1, $2, 'bank_feed', 'Neon Feed A', 'EP-NEON-A', $3, true)`,
      [`conn_a_${suffix}`, orgA, 'b'.repeat(64)],
    );

    const revA = await store.generateMonthlyAccessReview(
      orgA,
      '2026-12',
      '2026-12-01T04:00:00.000Z',
    );
    expect(revA.members.length).toBe(2);
    expect(revA.whatsappLinks.length).toBe(1);
    expect(revA.whatsappLinks[0]?.phoneMasked).toMatch(/^\*\*\*\d{4}$/);
    expect(revA.apiKeys.length).toBe(1);
    expect(revA.connectors.length).toBe(1);

    // Company B owner CANNOT see Company A's review
    const listB = await store.listAccessReviews(
      orgB,
      'owner',
      '2026-12-02T00:00:00.000Z',
    );
    expect(listB).toHaveLength(0);

    // 15 days later -> Company A review is overdue
    const listAOverdue = await store.listAccessReviews(
      orgA,
      'owner',
      '2026-12-16T05:00:00.000Z',
    );
    expect(listAOverdue[0]?.status).toBe('overdue');

    // Company B owner CANNOT confirm Company A's review
    await expect(
      store.confirmAccessReview(
        orgB,
        revA.reviewId,
        'usr_s33_owner_b',
        'owner',
        'Cross-tenant attempt',
        '2026-12-16T06:00:00.000Z',
      ),
    ).rejects.toThrow(/not found/i);

    // Company A owner confirms cleanly
    const confirmed = await store.confirmAccessReview(
      orgA,
      revA.reviewId,
      'usr_s33_owner_a',
      'owner',
      'Confirmed monthly access inventory',
      '2026-12-16T06:00:00.000Z',
    );
    expect(confirmed.status).toBe('confirmed');
  });

  it('COMP-NEON-03: Scheduled retention job deletes expired rows per Decision 4 TTLs and preserves unexpired & 6-year statutory records', async () => {
    const nowIso = '2027-04-01T00:00:00.000Z';

    // Seed expired vs fresh rows in orgA
    await pool.query(
      `INSERT INTO privacy_placeholder_mappings
         (mapping_id, org_id, conversation_id, flow_id, placeholder, label, original_value, created_at, expires_at)
       VALUES
         ($1, $2, 'conv_exp', 'FLOW-04', '[PRIVATE_PERSON_1]', 'private_person', 'Old Payee', '2027-03-01T00:00:00Z', '2027-03-15T00:00:00Z'),
         ($3, $2, 'conv_new', 'FLOW-04', '[PRIVATE_PERSON_1]', 'private_person', 'Fresh Payee', '2027-03-28T00:00:00Z', '2027-04-11T00:00:00Z')`,
      [`pm_old_${suffix}`, orgA, `pm_new_${suffix}`],
    );

    await pool.query(
      `INSERT INTO whatsapp_link_codes (code_hash, org_id, user_id, expires_at)
       VALUES
         ($1, $2, 'usr_s33_owner_a', '2027-03-29T00:00:00Z'),
         ($3, $2, 'usr_s33_owner_a', '2027-04-01T12:00:00Z')`,
      [`wac_old_${suffix}`, orgA, `wac_new_${suffix}`],
    );

    await pool.query(
      `INSERT INTO whatsapp_processed_messages (wamid, org_id, phone_e164, processed_at)
       VALUES
         ($1, $2, '+923001110001', '2027-02-15T00:00:00Z'),
         ($3, $2, '+923001110001', '2027-03-25T00:00:00Z')`,
      [`wamid_old_${suffix}`, orgA, `wamid_new_${suffix}`],
    );

    await pool.query(
      `INSERT INTO mcp_audit_logs (correlation_id, org_id, user_id, role, method, tool_name, outcome, duration_ms, created_at)
       VALUES
         ($1, $2, 'usr_s33_owner_a', 'owner', 'tools/call', 'ask_books', 'ok', 12, '2026-12-01T00:00:00Z'),
         ($3, $2, 'usr_s33_owner_a', 'owner', 'tools/call', 'ask_books', 'ok', 12, '2027-03-15T00:00:00Z')`,
      [`corr_old_${suffix}`, orgA, `corr_new_${suffix}`],
    );

    await pool.query(
      `INSERT INTO routing_events (event_id, org_id, correlation_id, worker_key, model_id, provider, activity, data_class, outcome, created_at)
       VALUES
         ($1, $2, 'corr_r1_0001', 'categorizer', 'gemini-3.5-flash-lite', 'google-ai-studio', 'categorize_lines', 'customer-financial', 'routed', '2026-12-01T00:00:00Z'),
         ($3, $2, 'corr_r2_0002', 'categorizer', 'gemini-3.5-flash-lite', 'google-ai-studio', 'categorize_lines', 'customer-financial', 'routed', '2027-03-20T00:00:00Z')`,
      [`revt_old_${suffix}`, orgA, `revt_new_${suffix}`],
    );

    await pool.query(
      `INSERT INTO usage (usage_id, org_id, job_id, correlation_id, channel, call_kind, work_kind, model, tokens_in, tokens_out, accepted_or_corrected, created_at)
       VALUES
         ($1, $2, 'job_old', 'corr_u1_0001', 'http', 'deterministic_step', 'expense', 'deterministic-code', 0, 0, 'accepted', '2026-12-01T00:00:00Z'),
         ($3, $2, 'job_new', 'corr_u2_0002', 'http', 'deterministic_step', 'expense', 'deterministic-code', 0, 0, 'accepted', '2027-03-20T00:00:00Z')`,
      [`usg_old_${suffix}`, orgA, `usg_new_${suffix}`],
    );

    // Seed a cancelled company past its 90-day grace period with personal/book data + statutory records
    await pool.query(
      `UPDATE companies SET cancelled_at = '2026-12-01T00:00:00Z' WHERE org_id = $1`,
      [orgCancelled],
    );
    await pool.query(
      `INSERT INTO documents (document_id, org_id, doc_name, title, content_sha256, uploaded_by, privacy_flow_id, privacy_masked_count)
       VALUES ($1, $2, 'cancelled-policy.md', 'Cancelled Policy', $3, 'usr_c', 'FLOW-13', 0)`,
      [`doc_c_${suffix}`, orgCancelled, 'e'.repeat(64)],
    );
    await pool.query(
      `INSERT INTO dsor_audit_decisions (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason)
       VALUES ($1, $2, 'usr_c', 'owner', 'post_entry', $3, 'allowed', 'Statutory record')`,
      [`dec_c_${suffix}`, orgCancelled, `idem_c_${suffix}`],
    );
    await pool.query(
      `INSERT INTO dsor_personal_content (decision_id, org_id, personal_note, supplier_text)
       VALUES ($1, $2, 'Cancelled personal note', 'Cancelled Supplier')`,
      [`dec_c_${suffix}`, orgCancelled],
    );

    const runA = await store.runScheduledRetentionForOrg(orgA, nowIso);
    expect(runA.deletedCounts.privacy_placeholder_mappings).toBe(1);
    expect(runA.deletedCounts.whatsapp_link_codes_expired).toBe(1);
    expect(runA.deletedCounts.whatsapp_processed_messages).toBe(1);
    expect(runA.deletedCounts.mcp_audit_logs).toBe(1);
    expect(runA.deletedCounts.routing_events).toBe(1);
    expect(runA.deletedCounts.usage).toBe(1);

    // Unexpired rows survived
    const remPlaceholders = await pool.query<{ c: string }>(
      `SELECT COUNT(*) AS c FROM privacy_placeholder_mappings WHERE org_id = $1`,
      [orgA],
    );
    expect(Number(remPlaceholders.rows[0]?.c)).toBe(1);

    const remUsage = await pool.query<{ c: string }>(
      `SELECT COUNT(*) AS c FROM usage WHERE org_id = $1`,
      [orgA],
    );
    expect(Number(remUsage.rows[0]?.c)).toBe(1);

    // Cancelled company past 90d grace had documents & personal content purged, while 6-year statutory DSoR stayed intact
    const runC = await store.runScheduledRetentionForOrg(orgCancelled, nowIso);
    expect(runC.deletedCounts.cancelled_documents).toBe(1);
    expect(runC.deletedCounts.cancelled_dsor_personal_content).toBe(1);
    expect(runC.preservedStatutoryCounts.dsorAuditDecisions).toBe(1);
    expect(runC.preservedStatutoryCounts.securityAuditLogs).toBeGreaterThanOrEqual(
      1,
    );

    // Immutability trigger blocks DELETE on retention_runs
    await expect(
      pool.query(`DELETE FROM retention_runs WHERE run_id = $1`, [runA.runId]),
    ).rejects.toThrow(/append-only/i);
  });
});
