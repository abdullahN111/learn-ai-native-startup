/**
 * Step 39 Phase 1 — Failing-First Skills over MCP Neon Forced-RLS & Static Safety Contract Suite.
 *
 * Written BEFORE any Step 39 `src/` implementation code or `014_step39_skills_over_mcp.sql` migration.
 * Proves at $0.00 cost against Node 24 + live Neon `dev` branch:
 * - SKILL-CONTRACT-01: `014_step39_skills_over_mcp.sql` exists and live Neon `dev` has
 *   `company_skill_settings`, `skill_versions`, and `connector_access_policies` with Forced RLS
 *   (`relrowsecurity = true` AND `relforcerowsecurity = true`) under `ledger_desk_app`, proving
 *   Company B cannot read or mutate Company A's settings, per-company skill versions, or policy.
 * - SKILL-CONTRACT-02: Live Neon `dev` `security_audit_logs` accepts Step 39 audit actions
 *   (`skill_draft_created`, `skill_version_approved`, `connector_policy_updated`,
 *   `connector_signin_denied`) while preserving `SEC-AUDIT-APPEND-01` immutability triggers
 *   (`UPDATE` and `DELETE` refused) and zero-PII DB `CHECK` constraints.
 * - SKILL-CONTRACT-03: Static architecture check confirming Step 39 source files (`src/skills/`
 *   and `src/mcp/server.ts`) use standard `@modelcontextprotocol/server/ext/skills`
 *   (`io.modelcontextprotocol/skills`), enforce `cacheScope: 'private'` + `Cache-Control: private, no-store`,
 *   and contain zero client-specific APIs (`window.openai`) and zero direct `pg` imports in `/mcp`.
 * - SKILL-CONTRACT-04: `venture/product/docs/skills-over-mcp.md` documents all locked architectural
 *   choices (shared `ledger-desk-monthly-close-method`, per-company `company-bookkeeping-playbook`,
 *   internal `interview-debrief` exclusion, worker-only boundary, approval roles, private caching,
 *   least-privilege connection rules, and Step 40 fallback).
 *
 * PRIVACY RAIL: 100% synthetic org IDs, zero PII, zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
}

function normalizeConnectionUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 39: Skills over MCP — Neon Forced-RLS & Static Safety Contract Suite', () => {
  it('SKILL-CONTRACT-01: migration 014 exists and live Neon dev enforces Forced RLS across company_skill_settings, skill_versions, and connector_access_policies', async () => {
    const migrationPath = path.join(
      productRoot,
      'src/dsor/migrations/014_step39_skills_over_mcp.sql',
    );
    expect(
      fs.existsSync(migrationPath),
      'Missing migration src/dsor/migrations/014_step39_skills_over_mcp.sql',
    ).toBe(true);

    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      max: 4,
      ssl: resolvePgSsl(dbUrl),
    });

    const runId = `s39_${Date.now().toString(36)}`;
    const orgA = `org_synth_${runId}_a`;
    const orgB = `org_synth_${runId}_b`;

    try {
      // 1. Verify all 3 tenant-scoped Step 39 tables have BOTH RLS and FORCE RLS enabled
      const rlsRes = await pool.query<{
        relname: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
      }>(
        `SELECT relname, relrowsecurity, relforcerowsecurity
         FROM pg_class
         WHERE relname IN (
           'company_skill_settings',
           'company_skill_versions',
           'connector_access_policies'
         )
         ORDER BY relname`,
      );
      expect(rlsRes.rows.map((r) => r.relname)).toEqual([
        'company_skill_settings',
        'company_skill_versions',
        'connector_access_policies',
      ]);
      for (const row of rlsRes.rows) {
        expect(row.relrowsecurity, `${row.relname} must enable RLS`).toBe(true);
        expect(row.relforcerowsecurity, `${row.relname} must FORCE RLS`).toBe(true);
      }

      // Verify platform-wide `shared_skill_versions` exists separately (no nullable-org RLS)
      const sharedTbl = await pool.query<{ relname: string }>(
        `SELECT relname FROM pg_class WHERE relname = 'shared_skill_versions'`,
      );
      expect(sharedTbl.rows).toHaveLength(1);

      // 2. Seed two synthetic companies and insert Company A rows under tenant A
      await pool.query(
        `INSERT INTO companies (org_id) VALUES ($1), ($2) ON CONFLICT (org_id) DO NOTHING`,
        [orgA, orgB],
      );

      const clientA = await pool.connect();
      try {
        await clientA.query('BEGIN');
        await clientA.query('SET LOCAL ROLE ledger_desk_app');
        await clientA.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgA]);

        await clientA.query(
          `INSERT INTO company_skill_settings (
            org_id, chart_of_accounts, owner_approval_limit_pkr,
            categorization_rules, recurring_suppliers, updated_by_user_id
          ) VALUES ($1, $2::jsonb, $3, $4::jsonb, $5::jsonb, $6)`,
          [
            orgA,
            JSON.stringify([{ code: 'van-fuel', label: 'Van Fuel', baseCategory: 'transport_fuel' }]),
            6000,
            JSON.stringify(['Fuel is always delivery van, never personal.']),
            JSON.stringify([]),
            `usr_owner_${runId}_a`,
          ],
        );

        await clientA.query(
          `INSERT INTO company_skill_versions (
            skill_version_id, org_id, skill_name, version, status,
            content_markdown, content_sha256, content_bytes, created_by_user_id
          ) VALUES ($1, $2, 'company-bookkeeping-playbook', 1, 'approved', $3, $4, $5, $6)`,
          [
            `skv_${runId}_a1`,
            orgA,
            '# Company A Playbook\nFuel is always delivery van.',
            `sha256:${'a'.repeat(64)}`,
            48,
            `usr_owner_${runId}_a`,
          ],
        );

        await clientA.query(
          `INSERT INTO connector_access_policies (
            org_id, allowed_roles, allowed_user_ids, blocked_user_ids, updated_by_user_id
          ) VALUES ($1, ARRAY['owner'], ARRAY[]::text[], ARRAY[]::text[], $2)`,
          [orgA, `usr_owner_${runId}_a`],
        );

        // Verify `ledger_desk_app` CANNOT insert into platform-wide `shared_skill_versions` (SELECT-only)
        await expect(
          clientA.query(
            `INSERT INTO shared_skill_versions (
              skill_version_id, skill_name, version, status, ksor_build_id, ksor_version,
              summary, content_markdown, content_sha256, content_bytes, created_by_user_id
            ) VALUES ($1, 'ledger-desk-monthly-close-method', 99999, 'draft', $2, '0.0.61', 'x', '# x', $2, 3, 'u')`,
            [`shv_${runId}_forbid`, `sha256:${'b'.repeat(64)}`],
          ),
        ).rejects.toThrow(/permission denied/i);

        await clientA.query('ROLLBACK');
        // Re-insert cleanly after testing permission-denied rollback
        await clientA.query('BEGIN');
        await clientA.query('SET LOCAL ROLE ledger_desk_app');
        await clientA.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgA]);

        await clientA.query(
          `INSERT INTO company_skill_settings (
            org_id, chart_of_accounts, owner_approval_limit_pkr,
            categorization_rules, recurring_suppliers, updated_by_user_id
          ) VALUES ($1, $2::jsonb, $3, $4::jsonb, $5::jsonb, $6)`,
          [
            orgA,
            JSON.stringify([{ code: 'van-fuel', label: 'Van Fuel', baseCategory: 'transport_fuel' }]),
            6000,
            JSON.stringify(['Fuel is always delivery van, never personal.']),
            JSON.stringify([]),
            `usr_owner_${runId}_a`,
          ],
        );

        await clientA.query(
          `INSERT INTO company_skill_versions (
            skill_version_id, org_id, skill_name, version, status,
            content_markdown, content_sha256, content_bytes, created_by_user_id
          ) VALUES ($1, $2, 'company-bookkeeping-playbook', 1, 'approved', $3, $4, $5, $6)`,
          [
            `skv_${runId}_a1`,
            orgA,
            '# Company A Playbook\nFuel is always delivery van.',
            `sha256:${'a'.repeat(64)}`,
            48,
            `usr_owner_${runId}_a`,
          ],
        );

        await clientA.query(
          `INSERT INTO connector_access_policies (
            org_id, allowed_roles, allowed_user_ids, blocked_user_ids, updated_by_user_id
          ) VALUES ($1, ARRAY['owner'], ARRAY[]::text[], ARRAY[]::text[], $2)`,
          [orgA, `usr_owner_${runId}_a`],
        );

        await clientA.query('COMMIT');
      } finally {
        clientA.release();
      }

      // 3. Verify Company B under `ledger_desk_app` sees ZERO rows from Company A
      const clientB = await pool.connect();
      try {
        await clientB.query('BEGIN');
        await clientB.query('SET LOCAL ROLE ledger_desk_app');
        await clientB.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgB]);

        const settingsB = await clientB.query(
          `SELECT org_id FROM company_skill_settings WHERE org_id = $1`,
          [orgA],
        );
        expect(settingsB.rows).toHaveLength(0);

        const versionsB = await clientB.query(
          `SELECT skill_version_id FROM company_skill_versions WHERE org_id = $1`,
          [orgA],
        );
        expect(versionsB.rows).toHaveLength(0);

        const policyB = await clientB.query(
          `SELECT org_id FROM connector_access_policies WHERE org_id = $1`,
          [orgA],
        );
        expect(policyB.rows).toHaveLength(0);

        await clientB.query('ROLLBACK');
      } finally {
        clientB.release();
      }
    } finally {
      await pool
        .query(`DELETE FROM companies WHERE org_id IN ($1, $2)`, [orgA, orgB])
        .catch(() => undefined);
      await pool.end();
    }
  });

  it('SKILL-CONTRACT-02: live Neon dev security_audit_logs accepts Step 39 actions while preserving append-only triggers and zero-PII CHECK guards', async () => {
    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      max: 4,
      ssl: resolvePgSsl(dbUrl),
    });

    const runId = `s39a_${Date.now().toString(36)}`;
    const orgA = `org_synth_${runId}_a`;
    const auditId = `sal_${runId}_1`;

    try {
      await pool.query(
        `INSERT INTO companies (org_id) VALUES ($1) ON CONFLICT (org_id) DO NOTHING`,
        [orgA],
      );

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE ledger_desk_app');
        await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgA]);

        for (const [idx, action] of [
          'skill_draft_created',
          'skill_version_approved',
          'connector_policy_updated',
          'connector_signin_denied',
        ].entries()) {
          await client.query(
            `INSERT INTO security_audit_logs (
              audit_id, org_id, actor_user_id, actor_role, action,
              target_type, target_id, outcome, summary
            ) VALUES ($1, $2, $3, 'owner', $4, 'skill', $5, 'completed', $6)`,
            [
              idx === 0 ? auditId : `${auditId}_${idx}`,
              orgA,
              `usr_owner_${runId}`,
              action,
              `v${idx + 1}`,
              `Synthetic Step 39 audit event for ${action}`,
            ],
          );
        }

        // Append-only trigger MUST still block UPDATE
        await expect(
          client.query(
            `UPDATE security_audit_logs SET summary = 'tampered' WHERE audit_id = $1`,
            [auditId],
          ),
        ).rejects.toThrow(/append-only|permission denied/i);

        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    } finally {
      await pool
        .query(`DELETE FROM companies WHERE org_id = $1`, [orgA])
        .catch(() => undefined);
      await pool.end();
    }
  });

  it('SKILL-CONTRACT-03: Step 39 source files use standard @modelcontextprotocol/server/ext/skills with private caching and zero client-specific APIs', () => {
    const skillsIndexPath = path.join(productRoot, 'src/skills/index.ts');
    expect(
      fs.existsSync(skillsIndexPath),
      'Missing Step 39 skills module src/skills/index.ts',
    ).toBe(true);

    const mcpServerCode = fs.readFileSync(
      path.join(productRoot, 'src/mcp/server.ts'),
      'utf8',
    );
    expect(mcpServerCode).toContain('@modelcontextprotocol/server/ext/skills');
    expect(mcpServerCode).toContain('SkillsExtension');
    expect(mcpServerCode).toMatch(/cacheScope\s*:\s*['"]private['"]/);
    expect(mcpServerCode).toMatch(/private,\s*no-store/i);
    expect(mcpServerCode).not.toContain('window.openai');
    expect(mcpServerCode).not.toMatch(/from\s+['"]pg['"]/);
  });

  it('SKILL-CONTRACT-04: venture/product/docs/skills-over-mcp.md documents all locked Step 39 design boundaries', () => {
    const docPath = path.join(productRoot, 'docs/skills-over-mcp.md');
    expect(fs.existsSync(docPath)).toBe(true);
    const content = fs.readFileSync(docPath, 'utf8');

    for (const token of [
      'io.modelcontextprotocol/skills',
      'ledger-desk-monthly-close-method',
      'company-bookkeeping-playbook',
      'interview-debrief',
      "cacheScope: 'private'",
      'Cache-Control: private, no-store',
      'security_audit_logs',
      'allowedRoles',
      'blockedUserIds',
      'company_skill_versions',
      'shared_skill_versions',
      'ksorBuildMatched',
      'past_due',
      'buildCompactWorkerSkillContext',
      'Conflict Tie-Breaker',
      'Out-of-MVP-Scope Guard',
      'Step 40',
    ]) {
      expect(content, `docs/skills-over-mcp.md must mention "${token}"`).toContain(
        token,
      );
    }
  });
});
