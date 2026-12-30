/**
 * Step 43: Portable Company Memory in Neon Postgres + pgvector (`venture/product/src/learning/memory.ts`).
 *
 * Guarantees:
 * - Lives on Ledger Desk's own Neon Postgres platform (`vector(1024)` + HNSW), outside any
 *   model provider so approved lessons survive a change of model or provider.
 * - Every lesson passes Step 31 `FLOW-14` privacy masking (`mask`, `broad`, fail-closed
 *   `refuse_memory_write`) BEFORE embedding or persistence.
 * - Automated `shared` promotion is blocked (`scope = 'company'` strictly enforced).
 * - Search ALWAYS filters by verified `org_id` under Forced RLS (`ledger_desk_app`) BEFORE
 *   cosine similarity so Company A never receives Company B's lesson even on an identical query.
 */

import type { Pool } from 'pg';
import {
  enforceFlowPrivacy,
  type PrivacyFilterClient,
} from '../privacy/index.js';
import {
  EMBEDDING_DIMENSIONS,
  type Embedder,
} from '../search/types.js';
import {
  ApproveMemoryRequestSchema,
  type MemoryRecord,
  type MemorySearchHit,
  type MemoryStatus,
} from './types.js';

export function vectorToPgLiteral(vec: readonly number[]): string {
  if (vec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Expected ${EMBEDDING_DIMENSIONS}-dim embedding vector, got ${vec.length}`,
    );
  }
  return `[${vec.map((n) => (Number.isFinite(n) ? n.toFixed(6) : '0')).join(',')}]`;
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export interface UpsertApprovedMemoryParams {
  readonly orgId: string;
  readonly lessonKey: string;
  readonly lessonText: string;
  readonly scope: 'company';
  readonly provenanceExperienceIds: readonly string[];
  readonly version: number;
  readonly status: MemoryStatus;
  readonly approvedByGateId?: string | undefined;
  readonly embedder: Embedder;
  readonly privacyClient: PrivacyFilterClient;
}

export async function preparePrivacyFilteredMemory(
  params: UpsertApprovedMemoryParams,
): Promise<{
  readonly record: MemoryRecord;
  readonly embedding: readonly number[];
}> {
  const parsed = ApproveMemoryRequestSchema.parse({
    orgId: params.orgId,
    lessonKey: params.lessonKey,
    lessonText: params.lessonText,
    scope: params.scope,
    provenanceExperienceIds: [...params.provenanceExperienceIds],
    version: params.version,
    status: params.status,
    ...(params.approvedByGateId
      ? { approvedByGateId: params.approvedByGateId }
      : {}),
  });

  const priv = await enforceFlowPrivacy({
    flowId: 'FLOW-14',
    orgId: parsed.orgId,
    conversationId: `memory:${parsed.lessonKey}:v${parsed.version}`,
    text: parsed.lessonText,
    client: params.privacyClient,
  });
  if (!priv.allowed) {
    throw new Error(
      `FLOW-14 failed closed (${priv.failClosedAction}) while masking memory lesson: ${priv.reason}`,
    );
  }

  const [embedding] = await params.embedder.embed([priv.text]);
  if (!embedding || embedding.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Memory embedder failed to return a ${EMBEDDING_DIMENSIONS}-dim vector.`,
    );
  }

  return {
    record: {
      memoryId: `mem_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      orgId: parsed.orgId,
      lessonKey: parsed.lessonKey,
      lessonText: priv.text,
      scope: 'company',
      provenanceExperienceIds: parsed.provenanceExperienceIds,
      version: parsed.version,
      status: parsed.status,
      privacyFlowId: 'FLOW-14',
      privacyMaskedCount: priv.spans.length,
      approvedByGateId: parsed.approvedByGateId ?? null,
      createdAt: new Date().toISOString(),
    },
    embedding,
  };
}

/**
 * Upserts a gate-approved company memory lesson into Neon Postgres `memory` under
 * Forced RLS (`SET LOCAL ROLE ledger_desk_app` + `app.current_org_id`).
 * Never called by `DreamWorkflow`.
 */
export async function upsertApprovedMemoryUnderRls(
  params: UpsertApprovedMemoryParams & { readonly pool: Pool },
): Promise<MemoryRecord> {
  const { record, embedding } = await preparePrivacyFilteredMemory(params);
  const vecLiteral = vectorToPgLiteral(embedding);

  const client = await params.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      record.orgId,
    ]);

    const res = await client.query<{
      memory_id: string;
      org_id: string;
      lesson_key: string;
      lesson_text: string;
      scope: 'company';
      provenance_experience_ids: string[];
      version: number;
      status: MemoryStatus;
      privacy_flow_id: 'FLOW-14';
      privacy_masked_count: number;
      approved_by_gate_id: string | null;
      created_at: Date;
    }>(
      `INSERT INTO memory (
         memory_id, org_id, lesson_key, lesson_text, embedding,
         scope, provenance_experience_ids, version, status,
         privacy_flow_id, privacy_masked_count, approved_by_gate_id
       ) VALUES (
         $1, $2, $3, $4, $5::vector,
         'company', $6::text[], $7, $8,
         'FLOW-14', $9, $10
       )
       ON CONFLICT (org_id, lesson_key, version) DO UPDATE SET
         lesson_text = EXCLUDED.lesson_text,
         embedding = EXCLUDED.embedding,
         provenance_experience_ids = EXCLUDED.provenance_experience_ids,
         status = EXCLUDED.status,
         privacy_masked_count = EXCLUDED.privacy_masked_count,
         approved_by_gate_id = EXCLUDED.approved_by_gate_id,
         updated_at = now()
       RETURNING memory_id, org_id, lesson_key, lesson_text, scope,
                 provenance_experience_ids, version, status,
                 privacy_flow_id, privacy_masked_count, approved_by_gate_id, created_at`,
      [
        record.memoryId,
        record.orgId,
        record.lessonKey,
        record.lessonText,
        vecLiteral,
        record.provenanceExperienceIds,
        record.version,
        record.status,
        record.privacyMaskedCount,
        record.approvedByGateId,
      ],
    );

    await client.query('COMMIT');
    const row = res.rows[0];
    if (!row) {
      throw new Error('Failed to upsert memory lesson under RLS.');
    }
    return {
      memoryId: row.memory_id,
      orgId: row.org_id,
      lessonKey: row.lesson_key,
      lessonText: row.lesson_text,
      scope: row.scope,
      provenanceExperienceIds: row.provenance_experience_ids,
      version: Number(row.version),
      status: row.status,
      privacyFlowId: row.privacy_flow_id,
      privacyMaskedCount: Number(row.privacy_masked_count),
      approvedByGateId: row.approved_by_gate_id,
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Searches Neon `memory` strictly under Forced RLS (`ledger_desk_app`) filtering by
 * `org_id` BEFORE cosine similarity ranking.
 */
export async function searchMemoryUnderRls(params: {
  readonly pool: Pool;
  readonly orgId: string;
  readonly query: string;
  readonly topK?: number | undefined;
  readonly embedder: Embedder;
}): Promise<MemorySearchHit[]> {
  const topK = Math.max(1, Math.min(20, params.topK ?? 5));
  const [queryVec] = await params.embedder.embed([params.query]);
  if (!queryVec || queryVec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Query embedder failed to return a ${EMBEDDING_DIMENSIONS}-dim vector.`,
    );
  }
  const vecLiteral = vectorToPgLiteral(queryVec);

  const client = await params.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      params.orgId,
    ]);

    // Filter strictly by verified org_id and active status BEFORE similarity ordering.
    const res = await client.query<{
      memory_id: string;
      org_id: string;
      lesson_key: string;
      lesson_text: string;
      scope: 'company';
      provenance_experience_ids: string[];
      version: number;
      score: number;
    }>(
      `WITH tenant_memory AS (
         SELECT memory_id, org_id, lesson_key, lesson_text, scope,
                provenance_experience_ids, version, embedding
           FROM memory
          WHERE org_id = $1
            AND status = 'active'
       )
       SELECT memory_id, org_id, lesson_key, lesson_text, scope,
              provenance_experience_ids, version,
              (1 - (embedding <=> $2::vector))::double precision AS score
         FROM tenant_memory
        ORDER BY embedding <=> $2::vector ASC
        LIMIT $3`,
      [params.orgId, vecLiteral, topK],
    );

    await client.query('COMMIT');
    return res.rows.map((row) => ({
      memoryId: row.memory_id,
      orgId: row.org_id,
      lessonKey: row.lesson_key,
      lessonText: row.lesson_text,
      scope: row.scope,
      provenanceExperienceIds: row.provenance_experience_ids,
      version: Number(row.version),
      score: Number(row.score),
    }));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
