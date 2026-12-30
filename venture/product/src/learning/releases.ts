/**
 * Step 44: Candidate Lifecycle & Immutable Numbered Releases with Manifests
 * (`venture/product/src/learning/releases.ts`).
 *
 * Implements Founder Decisions 1 & 4 (`2026-12-30`):
 * - Candidate lifecycle state machine: `proposed -> gated -> approved -> released -> retired`.
 * - Immutable numbered releases (`worker_releases`) with deterministic SHA-256 `manifestHash`
 *   and deep `Object.freeze` in TypeScript paired with a Postgres `BEFORE UPDATE OR DELETE`
 *   trigger in migration `016_step44_releases_and_typed_tools.sql`.
 * - Shared-layer releases (`scope = 'shared'`) are strictly founder-approved non-tenant
 *   manifests (`orgId === null`, `memoryIds.length === 0`), preserving Step 43's ban on
 *   automated tenant -> shared memory promotion.
 * - Step 31 privacy canary gate (`privacyCanaryPassed === true`) required on every release.
 */

import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { z } from 'zod';

export const CandidateLifecycleStateSchema = z.enum([
  'proposed',
  'gated',
  'approved',
  'released',
  'retired',
]);
export type CandidateLifecycleState = z.infer<
  typeof CandidateLifecycleStateSchema
>;

const ALLOWED_CANDIDATE_TRANSITIONS: Readonly<
  Record<CandidateLifecycleState, ReadonlySet<CandidateLifecycleState>>
> = {
  proposed: new Set(['gated', 'retired']),
  gated: new Set(['approved', 'retired']),
  approved: new Set(['released', 'retired']),
  released: new Set(['retired']),
  retired: new Set([]),
};

export function assertValidCandidateTransition(
  from: CandidateLifecycleState,
  to: CandidateLifecycleState,
): void {
  const allowed = ALLOWED_CANDIDATE_TRANSITIONS[from];
  if (!allowed || !allowed.has(to)) {
    throw new Error(
      `INVALID_CANDIDATE_TRANSITION: cannot move candidate from "${from}" to "${to}".`,
    );
  }
}

export const ReleaseScopeSchema = z.enum(['company', 'shared']);
export type ReleaseScope = z.infer<typeof ReleaseScopeSchema>;

export const CreateReleaseInputSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128).nullable(),
    scope: ReleaseScopeSchema,
    releaseNumber: z.number().int().positive(),
    approvedBy: z.string().trim().min(1).max(128),
    candidateIds: z.array(z.string().trim().min(1).max(160)).default([]),
    memoryIds: z.array(z.string().trim().min(1).max(160)).default([]),
    toolVersions: z.array(z.string().trim().min(1).max(160)).default([]),
    ksorRuleRefs: z.array(z.string().trim().min(1).max(160)).default([]),
    gateSummary: z.string().trim().min(1).max(1_000),
    privacyCanaryPassed: z.boolean(),
    instructionsVersion: z.string().trim().min(1).max(64),
    createdAt: z.string().trim().min(1).optional(),
  })
  .strict();
export type CreateReleaseInput = z.infer<typeof CreateReleaseInputSchema>;

export interface ReleaseManifest {
  readonly schemaVersion: '1.0';
  readonly scope: ReleaseScope;
  readonly orgId: string | null;
  readonly releaseNumber: number;
  readonly instructionsVersion: string;
  readonly approvedBy: string;
  readonly candidateIds: readonly string[];
  readonly memoryIds: readonly string[];
  readonly toolVersions: readonly string[];
  readonly ksorRuleRefs: readonly string[];
  readonly gateSummary: string;
  readonly privacyCanaryPassed: true;
}

export interface ImmutableWorkerRelease {
  readonly releaseId: string;
  readonly orgId: string | null;
  readonly scope: ReleaseScope;
  readonly releaseNumber: number;
  readonly instructionsVersion: string;
  readonly approvedBy: string;
  readonly gateSummary: string;
  readonly privacyCanaryPassed: true;
  readonly manifest: Readonly<ReleaseManifest>;
  readonly manifestHash: string;
  readonly createdAt: string;
}

export function createImmutableRelease(
  rawInput: CreateReleaseInput,
): Readonly<ImmutableWorkerRelease> {
  const input = CreateReleaseInputSchema.parse(rawInput);

  if (!input.privacyCanaryPassed) {
    throw new Error(
      'PRIVACY_CANARY_FAILED: Step 31 privacy canary suite (FLOW-01..FLOW-15) must pass before creating or promoting any release.',
    );
  }

  if (input.scope === 'shared') {
    if (input.orgId !== null) {
      throw new Error(
        'SHARED_RELEASE_ORG_FORBIDDEN: shared-layer releases must have orgId = null.',
      );
    }
    if (input.memoryIds.length > 0 || input.candidateIds.length > 0) {
      throw new Error(
        'SHARED_RELEASE_TENANT_MEMORY_FORBIDDEN: shared-layer releases cannot include tenant memory or candidate IDs (automated tenant -> shared promotion is banned).',
      );
    }
  } else if (!input.orgId) {
    throw new Error(
      'COMPANY_RELEASE_ORG_REQUIRED: company-scoped releases require a verified orgId.',
    );
  }

  const manifest: ReleaseManifest = Object.freeze({
    schemaVersion: '1.0' as const,
    scope: input.scope,
    orgId: input.orgId,
    releaseNumber: input.releaseNumber,
    instructionsVersion: input.instructionsVersion,
    approvedBy: input.approvedBy,
    candidateIds: Object.freeze([...input.candidateIds]),
    memoryIds: Object.freeze([...input.memoryIds]),
    toolVersions: Object.freeze([...input.toolVersions]),
    ksorRuleRefs: Object.freeze([...input.ksorRuleRefs]),
    gateSummary: input.gateSummary,
    privacyCanaryPassed: true as const,
  });

  const manifestHash = createHash('sha256')
    .update(JSON.stringify(manifest))
    .digest('hex');

  const idPrefix =
    input.scope === 'shared'
      ? `rel_shared_v${input.releaseNumber}`
      : `rel_${input.orgId!.slice(-8).replace(/[^a-zA-Z0-9]/g, '_')}_v${input.releaseNumber}`;
  const releaseId = `${idPrefix}_${manifestHash.slice(0, 8)}`;

  return Object.freeze({
    releaseId,
    orgId: input.orgId,
    scope: input.scope,
    releaseNumber: input.releaseNumber,
    instructionsVersion: input.instructionsVersion,
    approvedBy: input.approvedBy,
    gateSummary: input.gateSummary,
    privacyCanaryPassed: true as const,
    manifest,
    manifestHash,
    createdAt: input.createdAt ?? new Date().toISOString(),
  });
}

/**
 * Persists an immutable release into Neon Postgres `worker_releases` under Forced RLS
 * (`ledger_desk_app`, `NOBYPASSRLS`) for company-scoped releases.
 */
export async function persistImmutableReleaseUnderRls(
  pool: Pool,
  release: Readonly<ImmutableWorkerRelease>,
): Promise<{ readonly releaseId: string; readonly manifestHash: string }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (release.scope === 'company') {
      if (!release.orgId) {
        throw new Error('COMPANY_RELEASE_ORG_REQUIRED');
      }
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        release.orgId,
      ]);
    }
    await client.query(
      `INSERT INTO worker_releases (
         release_id, org_id, scope, release_number, instructions_version,
         approved_by, candidate_ids, memory_ids, tool_versions, ksor_rule_refs,
         gate_summary, privacy_canary_passed, manifest_json, manifest_hash, created_at
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7::text[], $8::text[], $9::text[], $10::text[],
         $11, $12, $13::jsonb, $14, $15::timestamptz
       )`,
      [
        release.releaseId,
        release.orgId,
        release.scope,
        release.releaseNumber,
        release.instructionsVersion,
        release.approvedBy,
        [...release.manifest.candidateIds],
        [...release.manifest.memoryIds],
        [...release.manifest.toolVersions],
        [...release.manifest.ksorRuleRefs],
        release.gateSummary,
        release.privacyCanaryPassed,
        JSON.stringify(release.manifest),
        release.manifestHash,
        release.createdAt,
      ],
    );
    await client.query('COMMIT');
    return {
      releaseId: release.releaseId,
      manifestHash: release.manifestHash,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function listCompanyReleasesUnderRls(
  pool: Pool,
  orgId: string,
): Promise<Array<{ readonly releaseId: string; readonly releaseNumber: number; readonly scope: ReleaseScope; readonly manifestHash: string }>> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);
    const res = await client.query<{
      release_id: string;
      release_number: number;
      scope: ReleaseScope;
      manifest_hash: string;
    }>(
      `SELECT release_id, release_number, scope, manifest_hash
         FROM worker_releases
        WHERE org_id = $1 OR scope = 'shared'
        ORDER BY scope ASC, release_number ASC`,
      [orgId],
    );
    await client.query('COMMIT');
    return res.rows.map((r) => ({
      releaseId: r.release_id,
      releaseNumber: Number(r.release_number),
      scope: r.scope,
      manifestHash: r.manifest_hash,
    }));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
