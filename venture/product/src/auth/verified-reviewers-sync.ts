/**
 * Authoritative Neon -> AuthDoorDO Verified ACCA Reviewer Sync (Step 24 — SEC-R01 / SEC-02 Option A).
 *
 * Neon `verified_reviewers` (migration `005_step24_security_hardening.sql`) is the durable
 * platform source of truth; runtime role `ledger_desk_app` holds strictly `SELECT`-only access.
 * This helper reads the authoritative registry from Neon under `SET LOCAL ROLE ledger_desk_app`
 * and pushes the full snapshot to `AuthDoorDO /internal/verified-reviewers/sync` authenticated
 * with `x-platform-admin-secret`, propagating both new approvals and revocations (`active = false`)
 * immediately into the Workers edge mirror.
 */

import type { Pool } from 'pg';

export interface AuthoritativeVerifiedReviewer {
  readonly email: string;
  readonly credentialRef: string;
  readonly active: boolean;
  readonly verifiedAt: string;
}

export interface VerifiedReviewerSyncSummary {
  readonly synced: boolean;
  readonly syncedCount: number;
  readonly activeCount: number;
  readonly deactivatedCount: number;
}

/**
 * Queries Neon `verified_reviewers` strictly under least-privilege `ledger_desk_app` (`SELECT`-only).
 */
export async function fetchAuthoritativeVerifiedReviewersFromNeon(
  pool: Pool,
): Promise<AuthoritativeVerifiedReviewer[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    const result = await client.query<{
      email: string;
      credential_ref: string;
      active: boolean;
      verified_at: Date | string;
    }>(
      `SELECT email, credential_ref, active, verified_at
       FROM verified_reviewers
       ORDER BY email ASC`,
    );
    await client.query('COMMIT');
    return result.rows.map((row) => ({
      email: row.email.trim().toLowerCase(),
      credentialRef: row.credential_ref,
      active: Boolean(row.active),
      verifiedAt:
        row.verified_at instanceof Date
          ? row.verified_at.toISOString()
          : String(row.verified_at),
    }));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Syncs the authoritative Neon `verified_reviewers` snapshot into `AuthDoorDO._verified_reviewers`,
 * propagating additions, updates, and deactivations (`active = false` or removals).
 */
export async function syncVerifiedReviewersFromNeonToAuthDoor(params: {
  readonly pool: Pool;
  readonly authDoorFetch: (input: string, init: RequestInit) => Promise<Response>;
  readonly platformAdminSecret: string;
}): Promise<VerifiedReviewerSyncSummary> {
  const reviewers = await fetchAuthoritativeVerifiedReviewersFromNeon(
    params.pool,
  );
  const res = await params.authDoorFetch(
    'https://ledger-desk.internal/internal/verified-reviewers/sync',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-platform-admin-secret': params.platformAdminSecret,
      },
      body: JSON.stringify({ reviewers }),
    },
  );
  if (!res.ok) {
    throw new Error(
      `AuthDoorDO verified_reviewers sync failed (${res.status}): ${await res.text()}`,
    );
  }
  return (await res.json()) as VerifiedReviewerSyncSummary;
}
