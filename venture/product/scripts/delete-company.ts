/**
 * Step 30: Delete One Departing Company Across Every Store With Lineage Proof & Verification
 * (`venture/product/scripts/delete-company.ts`).
 *
 * Usage:
 *   npm --prefix venture/product run delete:company -- --org-id <orgId> --requested-by owner:written-request --reason "Shop left Ledger Desk" [--worker-url http://127.0.0.1:8787]
 *   npm --prefix venture/product run delete:company -- --synthetic-dry-run
 *
 * Guarantees:
 * - Follows every store in `venture/product/docs/stores.md`:
 *   - Unlinks all WhatsApp phone numbers (`whatsapp_links`, `whatsapp_link_codes`, `whatsapp_processed_messages`).
 *   - Revokes & deletes per-company connector credentials (`company_connectors`), API keys (`api_keys`),
 *     outbound webhooks (`outbound_webhooks`, `outbound_webhook_deliveries`), Better Auth memberships/invitations/sessions,
 *     and operational tables (`chart_of_accounts`, `outbox_events`, `processed_events`, `worker_approvals`,
 *     `worker_assignments`, `platform_assignments`, `routing_events`, `mcp_audit_logs`, `feedback_items`).
 *   - Erases personal content in `case_record_personal_content` & `dsor_personal_content` WITHOUT mutating
 *     append-only `case_records` (`SSOR-APPEND-03`) or `dsor_audit_decisions` (`DSOR-AUDIT-08`).
 *   - When `--worker-url` is provided, also purges R2 (`org:<orgId>:*`), `PiLedgerWorker`, `ReviewDraftDO`,
 *     `PlatformControlDO`, `ApiKeyDirectoryDO`, `CompanyCoordinatorDO`, `AuthDoorDO`, and `OrgProcessStoreDO`.
 *   - Appends immutable `erasure_records` + `deletion_lineage_records`, re-verifies every store equals `0`,
 *     and states honestly what could not be deleted (Meta/WhatsApp, AI hosts, Cloudflare logs/Workflow history,
 *     AI Gateway/provider safety logs, and 6-year statutory anonymized SSoR/DSoR history).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { resolvePgSsl } from '../src/dsor/pg-ssl.js';
import { HONEST_NON_DELETABLE_LIMITS } from '../src/deletion/limits.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadEnvVar(name: string): string | undefined {
  if (process.env[name]?.trim()) return process.env[name]!.trim();
  const devVarsPath = path.resolve(__dirname, '../.dev.vars');
  if (!fs.existsSync(devVarsPath)) return undefined;
  const content = fs.readFileSync(devVarsPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (key === name && val) return val;
  }
  return undefined;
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

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

interface StoreCheck {
  readonly store: string;
  readonly beforeCount: number;
  readonly deletedCount: number;
  readonly afterCount: number;
  readonly status: 'deleted' | 'erased_personal_only' | 'verified_empty';
}

async function run(): Promise<void> {
  const dryRun = hasFlag('--synthetic-dry-run');
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const orgId = dryRun
    ? `org_s30_comp_dry_${suffix}`
    : (getArg('--org-id') ?? '');
  const requestedBy = getArg('--requested-by') ?? 'owner:written-request';
  const reason =
    getArg('--reason') ??
    (dryRun
      ? 'Step 30 synthetic company deletion dry-run on Neon dev'
      : 'Departing company written deletion request');
  const workerUrl = getArg('--worker-url');

  if (!orgId) {
    console.error(
      'Usage: delete-company.ts --org-id <orgId> [--requested-by ...] [--reason ...] [--worker-url ...] | --synthetic-dry-run',
    );
    process.exit(1);
  }

  const rawDbUrl = loadEnvVar('DATABASE_URL');
  if (!rawDbUrl) {
    throw new Error('DATABASE_URL not found in process.env or .dev.vars');
  }
  const connectionString = normalizePgUrl(rawDbUrl);
  const pool = new Pool({
    connectionString,
    ssl: resolvePgSsl(connectionString),
    max: 2,
  });

  const storesVerified: StoreCheck[] = [];

  try {
    if (dryRun) {
      // Seed throwaway synthetic company across Neon tables (zero PII)
      await pool.query(
        `INSERT INTO companies (org_id, adapter_kind) VALUES ($1, 'native-neon') ON CONFLICT DO NOTHING`,
        [orgId],
      );
      await pool.query(
        `INSERT INTO company_members (org_id, user_id, role) VALUES ($1, 'usr_dry_owner', 'owner')`,
        [orgId],
      );
      await pool.query(
        `INSERT INTO company_connectors (connector_id, org_id, connector_kind, label, account_ref, secret_hash, active)
         VALUES ($1, $2, 'bank_feed', 'DryRun Feed', 'EP-DRY-01', $3, true)`,
        [`conn_${suffix}`, orgId, 'c'.repeat(64)],
      );
      await pool.query(
        `INSERT INTO whatsapp_links (phone_e164, org_id, user_id, opted_in)
         VALUES ($1, $2, 'usr_dry_owner', true)`,
        [`+9230099${suffix.slice(-5)}`, orgId],
      );
      await pool.query(
        `INSERT INTO api_keys (key_id, org_id, name, key_prefix, key_hash, role, scopes, rate_limit_per_minute)
         VALUES ($1, $2, 'DryRun Key', 'ld_live_dry000', $3, 'viewer', ARRAY['books:read'], 30)`,
        [`key_${suffix}`, orgId, 'd'.repeat(64)],
      );
      await pool.query(
        `INSERT INTO chart_of_accounts (org_id, account_code, account_name, category, idempotency_key)
         VALUES ($1, '5100', 'Synthetic Packaging', 'supplier_stock_packaging', $2)`,
        [orgId, `coa_${suffix}`],
      );
      await pool.query(
        `INSERT INTO matters (matter_id, org_id, month, workflow_id, stage)
         VALUES ($1, $2, '2026-11', $3, 'open')`,
        [`mat_${suffix}`, orgId, `company:${orgId}:close:2026-11`],
      );
      await pool.query(
        `INSERT INTO case_records (record_id, matter_id, org_id, kind, origin, effective_at, summary)
         VALUES ($1, $2, $3, 'claim', 'reported', now(), 'Anonymized matter event reference')`,
        [`crec_${suffix}`, `mat_${suffix}`, orgId],
      );
      await pool.query(
        `INSERT INTO case_record_personal_content (record_id, org_id, personal_text)
         VALUES ($1, $2, 'Synthetic personal shop contact detail to erase')`,
        [`crec_${suffix}`, orgId],
      );
      await pool.query(
        `INSERT INTO dsor_audit_decisions (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason)
         VALUES ($1, $2, 'usr_dry_owner', 'owner', 'post_entry', $3, 'allowed', 'KSoR Rule 01')`,
        [`dec_${suffix}`, orgId, `idem_${suffix}`],
      );
      await pool.query(
        `INSERT INTO dsor_personal_content (decision_id, org_id, personal_note, supplier_text)
         VALUES ($1, $2, 'Synthetic personal note', 'Synthetic Supplier')`,
        [`dec_${suffix}`, orgId],
      );
      await pool.query(
        `INSERT INTO privacy_placeholder_mappings (mapping_id, org_id, conversation_id, flow_id, placeholder, label, original_value)
         VALUES ($1, $2, $3, 'FLOW-04', '[PRIVATE_PERSON_1]', 'private_person', 'Synthetic Payee Name')`,
        [`pmap_${suffix}`, orgId, `conv_dry_${suffix}`],
      );
      await pool.query(
        `INSERT INTO documents (document_id, org_id, doc_name, title, content_sha256, uploaded_by, privacy_flow_id, privacy_masked_count)
         VALUES ($1, $2, 'dry-run-policy.md', 'Dry-Run Policy', $3, 'usr_dry_owner', 'FLOW-13', 0)`,
        [`doc_${suffix}`, orgId, 'e'.repeat(64)],
      );
      await pool.query(
        `INSERT INTO passages (passage_id, org_id, document_id, doc_name, chunk_index, start_line, end_line, heading, passage_text, content_sha256, embedding)
         VALUES ($1, $2, $3, 'dry-run-policy.md', 0, 1, 1, 'Dry-Run', 'Synthetic search passage to erase on offboarding', $4, $5::vector)`,
        [
          `psg_${suffix}`,
          orgId,
          `doc_${suffix}`,
          'f'.repeat(64),
          `[${new Array(1024).fill(0).join(',')}]`,
        ],
      );
    }

    // 1. Capture append-only SSoR & DSoR counts BEFORE erasure (must NEVER shrink)
    const caseBefore = Number(
      (
        await pool.query<{ c: string }>(
          `SELECT COUNT(*) AS c FROM case_records WHERE org_id = $1`,
          [orgId],
        )
      ).rows[0]?.c ?? 0,
    );
    const auditBefore = Number(
      (
        await pool.query<{ c: string }>(
          `SELECT COUNT(*) AS c FROM dsor_audit_decisions WHERE org_id = $1`,
          [orgId],
        )
      ).rows[0]?.c ?? 0,
    );

    // 2. Erase personal content tables linked to append-only SSoR & DSoR records
    for (const personalTable of [
      'case_record_personal_content',
      'dsor_personal_content',
    ] as const) {
      const before = Number(
        (
          await pool.query<{ c: string }>(
            `SELECT COUNT(*) AS c FROM ${personalTable} WHERE org_id = $1`,
            [orgId],
          )
        ).rows[0]?.c ?? 0,
      );
      await pool.query(`DELETE FROM ${personalTable} WHERE org_id = $1`, [
        orgId,
      ]);
      const after = Number(
        (
          await pool.query<{ c: string }>(
            `SELECT COUNT(*) AS c FROM ${personalTable} WHERE org_id = $1`,
            [orgId],
          )
        ).rows[0]?.c ?? 0,
      );
      storesVerified.push({
        store: `neon:${personalTable}`,
        beforeCount: before,
        deletedCount: before - after,
        afterCount: after,
        status: 'erased_personal_only',
      });
    }

    // 3. Delete all immediately-deletable tenant-scoped tables in Neon
    //    (Append-only security_audit_logs, retention_runs, erasure_records, deletion_lineage_records,
    //     dsor_audit_decisions, and case_records are preserved per 6-year statutory/compliance baseline.)
    const deletableTables = [
      'sandbox_reset_runs',
      'internal_worker_escalations',
      'internal_worker_runs',
      'internal_renewal_accounts',
      'external_adapter_tokens',
      'external_mirror_sync_state',
      'release_canary_observations',
      'company_release_rollouts',
      'learning_budgets',
      'memory_candidates',
      'memory',
      'experience',
      'access_reviews',
      'passages',
      'documents',
      'privacy_placeholder_mappings',
      'company_connectors',
      'whatsapp_links',
      'whatsapp_link_codes',
      'whatsapp_processed_messages',
      'api_keys',
      'outbound_webhook_deliveries',
      'outbound_webhooks',
      'platform_assignments',
      'routing_events',
      'mcp_audit_logs',
      'feedback_items',
      'chart_of_accounts',
      'outbox_events',
      'processed_events',
      'worker_approvals',
      'worker_assignments',
      'company_members',
    ] as const;

    for (const table of deletableTables) {
      const before = Number(
        (
          await pool.query<{ c: string }>(
            `SELECT COUNT(*) AS c FROM ${table} WHERE org_id = $1`,
            [orgId],
          )
        ).rows[0]?.c ?? 0,
      );
      await pool.query(`DELETE FROM ${table} WHERE org_id = $1`, [orgId]);
      const after = Number(
        (
          await pool.query<{ c: string }>(
            `SELECT COUNT(*) AS c FROM ${table} WHERE org_id = $1`,
            [orgId],
          )
        ).rows[0]?.c ?? 0,
      );
      storesVerified.push({
        store: `neon:${table}`,
        beforeCount: before,
        deletedCount: before - after,
        afterCount: after,
        status: before > 0 ? 'deleted' : 'verified_empty',
      });
    }

    // 4. Delete Better Auth org memberships, invitations, and revoke active sessions for orgId
    const baChecks: ReadonlyArray<{
      readonly label: string;
      readonly countSql: string;
      readonly deleteSql: string;
    }> = [
      {
        label: 'neon:better_auth_session_active_org',
        countSql: `SELECT COUNT(*) AS c FROM "session" WHERE "activeOrganizationId" = $1`,
        deleteSql: `DELETE FROM "session" WHERE "activeOrganizationId" = $1`,
      },
      {
        label: 'neon:better_auth_invitation',
        countSql: `SELECT COUNT(*) AS c FROM "invitation" WHERE "organizationId" = $1`,
        deleteSql: `DELETE FROM "invitation" WHERE "organizationId" = $1`,
      },
      {
        label: 'neon:better_auth_member',
        countSql: `SELECT COUNT(*) AS c FROM "member" WHERE "organizationId" = $1`,
        deleteSql: `DELETE FROM "member" WHERE "organizationId" = $1`,
      },
      {
        label: 'neon:better_auth_sso_provider',
        countSql: `SELECT COUNT(*) AS c FROM "ssoProvider" WHERE "organizationId" = $1`,
        deleteSql: `DELETE FROM "ssoProvider" WHERE "organizationId" = $1`,
      },
      {
        label: 'neon:better_auth_organization',
        countSql: `SELECT COUNT(*) AS c FROM "organization" WHERE "id" = $1`,
        deleteSql: `DELETE FROM "organization" WHERE "id" = $1`,
      },
    ];

    for (const check of baChecks) {
      const before = Number(
        (await pool.query<{ c: string }>(check.countSql, [orgId])).rows[0]?.c ??
          0,
      );
      await pool.query(check.deleteSql, [orgId]);
      const after = Number(
        (await pool.query<{ c: string }>(check.countSql, [orgId])).rows[0]?.c ??
          0,
      );
      storesVerified.push({
        store: check.label,
        beforeCount: before,
        deletedCount: before - after,
        afterCount: after,
        status: before > 0 ? 'deleted' : 'verified_empty',
      });
    }

    // 5. Optional live Worker DO + R2 purge via --worker-url
    if (workerUrl) {
      const adminSecret = loadEnvVar('PLATFORM_ADMIN_SECRET');
      if (!adminSecret) {
        throw new Error('PLATFORM_ADMIN_SECRET required when using --worker-url');
      }
      const res = await fetch(
        `${workerUrl.replace(/\/$/, '')}/api/v1/admin/delete-company`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-platform-admin-secret': adminSecret,
          },
          body: JSON.stringify({
            orgId,
            conversationIds: [],
            userIds: [],
            requestedBy,
            reason,
          }),
        },
      );
      if (!res.ok) {
        throw new Error(`Worker company purge failed with HTTP ${res.status}`);
      }
      const workerProof = (await res.json()) as {
        stores: StoreCheck[];
      };
      storesVerified.push(...workerProof.stores);
    }

    // 6. Verify append-only SSoR & DSoR history stayed 100% intact
    const caseAfter = Number(
      (
        await pool.query<{ c: string }>(
          `SELECT COUNT(*) AS c FROM case_records WHERE org_id = $1`,
          [orgId],
        )
      ).rows[0]?.c ?? 0,
    );
    const auditAfter = Number(
      (
        await pool.query<{ c: string }>(
          `SELECT COUNT(*) AS c FROM dsor_audit_decisions WHERE org_id = $1`,
          [orgId],
        )
      ).rows[0]?.c ?? 0,
    );
    const appendOnlyHistoryPreserved =
      caseAfter === caseBefore && auditAfter === auditBefore;
    const allStoresZero = storesVerified.every((s) => s.afterCount === 0);
    const verified = allStoresZero && appendOnlyHistoryPreserved;

    // 7. Append immutable erasure_records + deletion_lineage_records proof in Neon
    const erasureId = `ers_comp_${suffix}`;
    const lineageId = `lin_comp_${suffix}`;
    await pool.query(
      `INSERT INTO erasure_records (erasure_id, org_id, scope, target_ref, erased_stores, what_was_removed, requested_by, reason)
       VALUES ($1, $2, 'company', $2, $3::jsonb, $4, $5, $6)`,
      [
        erasureId,
        orgId,
        JSON.stringify(storesVerified.map((s) => s.store)),
        `Deleted company ${orgId} credentials, WhatsApp links, API keys, connectors, and operational rows; erased SSoR & DSoR personal content while preserving ${caseAfter} append-only case_records and ${auditAfter} append-only dsor_audit_decisions.`,
        requestedBy,
        reason,
      ],
    );
    await pool.query(
      `INSERT INTO deletion_lineage_records (lineage_id, org_id, scope, target_ref, erasure_id, stores_verified, not_deleted, verified)
       VALUES ($1, $2, 'company', $2, $3, $4::jsonb, $5::jsonb, $6)`,
      [
        lineageId,
        orgId,
        erasureId,
        JSON.stringify(storesVerified),
        JSON.stringify(HONEST_NON_DELETABLE_LIMITS),
        verified,
      ],
    );

    const proof = {
      dryRun,
      scope: 'company',
      orgId,
      erasureId,
      lineageId,
      verified,
      appendOnlyHistoryPreserved,
      ssorCaseRecordsPreserved: caseAfter,
      dsorAuditDecisionsPreserved: auditAfter,
      storesVerified,
      notDeleted: HONEST_NON_DELETABLE_LIMITS,
    };
    console.log(JSON.stringify(proof, null, 2));

    if (!verified) {
      process.exitCode = 1;
    }
  } finally {
    if (dryRun) {
      // Remove synthetic dry-run org cleanly from Neon dev
      await pool.query(
        `DO $$
         BEGIN
           ALTER TABLE deletion_lineage_records DISABLE TRIGGER USER;
           DELETE FROM deletion_lineage_records WHERE org_id = '${orgId}';
           ALTER TABLE deletion_lineage_records ENABLE TRIGGER USER;
           ALTER TABLE erasure_records DISABLE TRIGGER USER;
           DELETE FROM erasure_records WHERE org_id = '${orgId}';
           ALTER TABLE erasure_records ENABLE TRIGGER USER;
           ALTER TABLE case_records DISABLE TRIGGER USER;
           DELETE FROM case_records WHERE org_id = '${orgId}';
           ALTER TABLE case_records ENABLE TRIGGER USER;
           ALTER TABLE dsor_audit_decisions DISABLE TRIGGER USER;
           DELETE FROM dsor_audit_decisions WHERE org_id = '${orgId}';
           ALTER TABLE dsor_audit_decisions ENABLE TRIGGER USER;
           DELETE FROM matters WHERE org_id = '${orgId}';
           DELETE FROM companies WHERE org_id = '${orgId}';
         END $$;`,
      );
    }
    await pool.end();
  }
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
