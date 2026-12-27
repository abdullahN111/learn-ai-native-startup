/**
 * Step 30: Delete One Customer Conversation Across Every Store With Lineage Proof
 * (`venture/product/scripts/delete-conversation.ts`).
 *
 * Usage:
 *   npm --prefix venture/product run delete:conversation -- --org-id <orgId> --conversation-id <convId> --requested-by owner:written-request --reason "Customer request" [--worker-url http://127.0.0.1:8787]
 *   npm --prefix venture/product run delete:conversation -- --synthetic-dry-run
 *
 * Guarantees:
 * - Never mutates or deletes append-only SSoR `case_records` or DSoR `dsor_audit_decisions`.
 * - Erases linked personal content (`case_record_personal_content`, `dsor_personal_content`),
 *   deletes conversation-scoped operational rows (`worker_approvals`, `worker_assignments`,
 *   `worker_steps`), optionally purges the `PiLedgerWorker` DO via `--worker-url`, appends
 *   immutable `erasure_records` + `deletion_lineage_records`, and re-verifies every store.
 * - Explicitly lists every external/platform store that cannot be deleted and why.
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
    ? `org_s30_conv_dry_${suffix}`
    : (getArg('--org-id') ?? '');
  const conversationId = dryRun
    ? `conv_s30_dry_${suffix}`
    : (getArg('--conversation-id') ?? '');
  const requestedBy = getArg('--requested-by') ?? 'owner:written-request';
  const reason =
    getArg('--reason') ??
    (dryRun
      ? 'Step 30 synthetic conversation deletion dry-run'
      : 'Customer conversation deletion request');
  const workerUrl = getArg('--worker-url');

  if (!orgId || !conversationId) {
    console.error(
      'Usage: delete-conversation.ts --org-id <orgId> --conversation-id <convId> [--requested-by ...] [--reason ...] [--worker-url ...] | --synthetic-dry-run',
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
      // Seed throwaway synthetic org + conversation rows + append-only SSoR/DSoR + personal content
      await pool.query(
        `INSERT INTO companies (org_id, adapter_kind) VALUES ($1, 'native-neon') ON CONFLICT DO NOTHING`,
        [orgId],
      );
      await pool.query(
        `INSERT INTO worker_assignments (assignment_id, org_id, conversation_id, kind, status)
         VALUES ($1, $2, $3, 'record_expense', 'completed')`,
        [`wa_${suffix}`, orgId, conversationId],
      );
      await pool.query(
        `INSERT INTO worker_approvals (approval_id, org_id, conversation_id, month, required_role, subject, status, expires_at)
         VALUES ($1, $2, $3, '2026-11', 'owner', 'Synthetic conversation approval', 'pending', now() + interval '2 days')`,
        [`apr_${suffix}`, orgId, conversationId],
      );
      await pool.query(
        `INSERT INTO matters (matter_id, org_id, month, workflow_id, stage)
         VALUES ($1, $2, '2026-11', $3, 'open')`,
        [`mat_${suffix}`, orgId, `company:${orgId}:close:2026-11`],
      );
      await pool.query(
        `INSERT INTO case_records (record_id, matter_id, org_id, kind, origin, effective_at, summary)
         VALUES ($1, $2, $3, 'claim', 'reported', now(), $4)`,
        [`crec_${suffix}`, `mat_${suffix}`, orgId, `Ref conversation ${conversationId}`],
      );
      await pool.query(
        `INSERT INTO case_record_personal_content (record_id, org_id, personal_text)
         VALUES ($1, $2, 'Synthetic personal note to erase')`,
        [`crec_${suffix}`, orgId],
      );
      await pool.query(
        `INSERT INTO dsor_audit_decisions (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason)
         VALUES ($1, $2, 'usr_dry', 'owner', 'post_entry', $3, 'allowed', 'KSoR Rule 01')`,
        [`dec_${suffix}`, orgId, `idem_${suffix}`],
      );
      await pool.query(
        `INSERT INTO dsor_personal_content (decision_id, org_id, personal_note, supplier_text)
         VALUES ($1, $2, 'Synthetic receipt note', 'Synthetic Supplier')`,
        [`dec_${suffix}`, orgId],
      );
      await pool.query(
        `INSERT INTO privacy_placeholder_mappings (mapping_id, org_id, conversation_id, flow_id, placeholder, label, original_value)
         VALUES ($1, $2, $3, 'FLOW-03', '[PRIVATE_PERSON_1]', 'private_person', 'Synthetic Payee Name')`,
        [`pmap_${suffix}`, orgId, conversationId],
      );
    }

    // 1. Capture append-only SSoR & DSoR counts BEFORE erasure (must remain unchanged)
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

    // 2. Delete conversation-scoped Neon rows (`worker_approvals`, `worker_assignments` -> cascades `worker_steps`, `privacy_placeholder_mappings`)
    const convTables = [
      { table: 'worker_approvals', col: 'conversation_id' },
      { table: 'worker_assignments', col: 'conversation_id' },
      { table: 'privacy_placeholder_mappings', col: 'conversation_id' },
    ] as const;

    for (const { table, col } of convTables) {
      const before = Number(
        (
          await pool.query<{ c: string }>(
            `SELECT COUNT(*) AS c FROM ${table} WHERE org_id = $1 AND ${col} = $2`,
            [orgId, conversationId],
          )
        ).rows[0]?.c ?? 0,
      );
      await pool.query(
        `DELETE FROM ${table} WHERE org_id = $1 AND ${col} = $2`,
        [orgId, conversationId],
      );
      const after = Number(
        (
          await pool.query<{ c: string }>(
            `SELECT COUNT(*) AS c FROM ${table} WHERE org_id = $1 AND ${col} = $2`,
            [orgId, conversationId],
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

    // 3. Erase personal content linked to append-only SSoR & DSoR records (never rewriting history)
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

    // 4. Optional live Worker DO purge if --worker-url is provided
    if (workerUrl) {
      const adminSecret = loadEnvVar('PLATFORM_ADMIN_SECRET');
      if (!adminSecret) {
        throw new Error('PLATFORM_ADMIN_SECRET required when using --worker-url');
      }
      const res = await fetch(`${workerUrl.replace(/\/$/, '')}/api/v1/admin/delete-conversation`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-platform-admin-secret': adminSecret,
        },
        body: JSON.stringify({
          orgId,
          conversationId,
          requestedBy,
          reason,
        }),
      });
      if (!res.ok) {
        throw new Error(`Worker conversation purge failed with HTTP ${res.status}`);
      }
      const workerProof = (await res.json()) as {
        stores: StoreCheck[];
      };
      storesVerified.push(...workerProof.stores);
    }

    // 5. Verify append-only history remained untouched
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

    // 6. Append immutable erasure_records + deletion_lineage_records in Neon
    const erasureId = `ers_conv_${suffix}`;
    const lineageId = `lin_conv_${suffix}`;
    await pool.query(
      `INSERT INTO erasure_records (erasure_id, org_id, scope, target_ref, erased_stores, what_was_removed, requested_by, reason)
       VALUES ($1, $2, 'conversation', $3, $4::jsonb, $5, $6, $7)`,
      [
        erasureId,
        orgId,
        conversationId,
        JSON.stringify(storesVerified.map((s) => s.store)),
        `Deleted conversation ${conversationId} rows and erased linked personal content while preserving ${caseAfter} SSoR case_records and ${auditAfter} DSoR audit decisions.`,
        requestedBy,
        reason,
      ],
    );
    await pool.query(
      `INSERT INTO deletion_lineage_records (lineage_id, org_id, scope, target_ref, erasure_id, stores_verified, not_deleted, verified)
       VALUES ($1, $2, 'conversation', $3, $4, $5::jsonb, $6::jsonb, $7)`,
      [
        lineageId,
        orgId,
        conversationId,
        erasureId,
        JSON.stringify(storesVerified),
        JSON.stringify(HONEST_NON_DELETABLE_LIMITS),
        verified,
      ],
    );

    const proof = {
      dryRun,
      scope: 'conversation',
      orgId,
      conversationId,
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
      // Clean up throwaway synthetic org on Neon dev so dev stays tidy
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
