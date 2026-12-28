/**
 * Step 35: Neon Backup Restore-Drill Verification Helper.
 *
 * Captures row counts and a deterministic SHA-256 content checksum for ONE synthetic
 * company's month across all four governed Postgres tables:
 *   1. `ledger_entries` (DSoR books)
 *   2. `dsor_audit_decisions` (DSoR append-only audit trail)
 *   3. `usage` (telemetry & SLO source rows)
 *   4. `case_records` (SSoR append-only matter records)
 *
 * Executes strictly inside `SET LOCAL ROLE ledger_desk_app` + Forced RLS tenant context
 * so the restore verification itself proves tenant isolation survived the restore.
 */

import type { Client, PoolClient } from 'pg';

export interface CompanyMonthRestoreSnapshot {
  readonly orgId: string;
  readonly month: string;
  readonly capturedAt: string;
  readonly counts: {
    readonly ledgerEntries: number;
    readonly dsorAuditDecisions: number;
    readonly usageRows: number;
    readonly caseRecords: number;
  };
  readonly ledgerNetMinorSum: string;
  readonly checksumSha256: string;
}

export interface RestoreComparisonResult {
  readonly ok: boolean;
  readonly mismatches: readonly string[];
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function captureCompanyMonthSnapshot(
  client: Client | PoolClient,
  orgId: string,
  month: string,
): Promise<CompanyMonthRestoreSnapshot> {
  await client.query('BEGIN');
  try {
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);

    const entriesRes = await client.query<{
      entry_id: string;
      direction: string;
      amount_minor: string;
      status: string;
    }>(
      `SELECT entry_id, direction, amount_minor::text AS amount_minor, status
       FROM ledger_entries
       WHERE month = $1
       ORDER BY entry_id ASC`,
      [month],
    );

    const auditRes = await client.query<{
      decision_id: string;
      operation: string;
      outcome: string;
    }>(
      `SELECT decision_id, operation, outcome
       FROM dsor_audit_decisions
       ORDER BY decision_id ASC`,
    );

    const usageRes = await client.query<{
      usage_id: string;
      job_id: string;
      cost_pkr: string;
    }>(
      `SELECT usage_id, job_id, cost_pkr::text AS cost_pkr
       FROM usage
       ORDER BY usage_id ASC`,
    );

    const caseRes = await client.query<{
      record_id: string;
      matter_id: string;
      kind: string;
    }>(
      `SELECT cr.record_id, cr.matter_id, cr.kind
       FROM case_records cr
       JOIN matters m ON m.matter_id = cr.matter_id
       WHERE m.month = $1
       ORDER BY cr.record_id ASC`,
      [month],
    );

    await client.query('COMMIT');

    let netMinor = 0n;
    for (const row of entriesRes.rows) {
      const amt = BigInt(row.amount_minor);
      netMinor += row.direction === 'in' ? amt : -amt;
    }

    const canonical = JSON.stringify({
      orgId,
      month,
      entries: entriesRes.rows,
      audits: auditRes.rows,
      usage: usageRes.rows,
      caseRecords: caseRes.rows,
    });
    const checksumSha256 = await sha256Hex(canonical);

    return {
      orgId,
      month,
      capturedAt: new Date().toISOString(),
      counts: {
        ledgerEntries: entriesRes.rows.length,
        dsorAuditDecisions: auditRes.rows.length,
        usageRows: usageRes.rows.length,
        caseRecords: caseRes.rows.length,
      },
      ledgerNetMinorSum: netMinor.toString(),
      checksumSha256,
    };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function compareRestoreSnapshots(
  expected: CompanyMonthRestoreSnapshot,
  restored: CompanyMonthRestoreSnapshot,
): RestoreComparisonResult {
  const mismatches: string[] = [];

  if (expected.orgId !== restored.orgId) {
    mismatches.push(`orgId mismatch: expected=${expected.orgId}, got=${restored.orgId}`);
  }
  if (expected.month !== restored.month) {
    mismatches.push(`month mismatch: expected=${expected.month}, got=${restored.month}`);
  }
  if (expected.counts.ledgerEntries !== restored.counts.ledgerEntries) {
    mismatches.push(
      `ledger_entries count mismatch: expected=${expected.counts.ledgerEntries}, got=${restored.counts.ledgerEntries}`,
    );
  }
  if (expected.counts.dsorAuditDecisions !== restored.counts.dsorAuditDecisions) {
    mismatches.push(
      `dsor_audit_decisions count mismatch: expected=${expected.counts.dsorAuditDecisions}, got=${restored.counts.dsorAuditDecisions}`,
    );
  }
  if (expected.counts.usageRows !== restored.counts.usageRows) {
    mismatches.push(
      `usage count mismatch: expected=${expected.counts.usageRows}, got=${restored.counts.usageRows}`,
    );
  }
  if (expected.counts.caseRecords !== restored.counts.caseRecords) {
    mismatches.push(
      `case_records count mismatch: expected=${expected.counts.caseRecords}, got=${restored.counts.caseRecords}`,
    );
  }
  if (expected.ledgerNetMinorSum !== restored.ledgerNetMinorSum) {
    mismatches.push(
      `ledgerNetMinorSum mismatch: expected=${expected.ledgerNetMinorSum}, got=${restored.ledgerNetMinorSum}`,
    );
  }
  if (expected.checksumSha256 !== restored.checksumSha256) {
    mismatches.push(
      `checksumSha256 mismatch: expected=${expected.checksumSha256}, got=${restored.checksumSha256}`,
    );
  }

  return {
    ok: mismatches.length === 0,
    mismatches,
  };
}
