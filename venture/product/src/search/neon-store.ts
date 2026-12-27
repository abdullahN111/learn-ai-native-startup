/**
 * Step 32: Neon Postgres `pgvector` + Full-Text Search Store (`NeonSearchStore`).
 *
 * Every tenant read/write runs strictly inside a transaction with:
 *   `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`)
 *   `SELECT set_config('app.current_org_id', $1, true)`
 * so Postgres Forced Row-Level Security physically prevents cross-tenant passage leaks.
 *
 * `knowledge_passages` is strictly `SELECT`-only for `ledger_desk_app`; only the privileged
 * KSoR publish job (`publishKnowledgePassages`) writes admitted rules using the owner pool.
 */

import type { Pool, PoolClient } from 'pg';
import { formatVectorLiteral } from './embedder.js';
import type {
  KnowledgePassageInput,
  RawHybridCandidate,
  SearchStore,
  UpsertDocumentInput,
  UpsertDocumentResult,
} from './types.js';

export class NeonSearchStore implements SearchStore {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async #withTenantTransaction<T>(
    orgId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (!orgId || orgId.trim().length === 0) {
      throw new Error('NeonSearchStore requires a verified non-empty orgId.');
    }
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
        orgId,
      ]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async upsertDocumentAndPassages(
    input: UpsertDocumentInput,
  ): Promise<UpsertDocumentResult> {
    return this.#withTenantTransaction(input.orgId, async (client) => {
      const existing = await client.query<{
        document_id: string;
        content_sha256: string;
      }>(
        `SELECT document_id, content_sha256
           FROM documents
          WHERE org_id = $1 AND doc_name = $2`,
        [input.orgId, input.docName],
      );

      const row = existing.rows[0];
      if (row && row.content_sha256 === input.contentSha256) {
        const cnt = await client.query<{ c: string }>(
          `SELECT count(*)::text AS c FROM passages WHERE org_id = $1 AND document_id = $2`,
          [input.orgId, row.document_id],
        );
        return {
          documentId: row.document_id,
          deduplicated: true,
          passagesStored: Number(cnt.rows[0]?.c ?? '0'),
        };
      }

      const documentId = row?.document_id ?? input.documentId;

      if (row) {
        await client.query(
          `UPDATE documents
              SET title = $3,
                  content_sha256 = $4,
                  uploaded_by = $5,
                  privacy_flow_id = $6,
                  privacy_masked_count = $7,
                  updated_at = now()
            WHERE org_id = $1 AND document_id = $2`,
          [
            input.orgId,
            documentId,
            input.title,
            input.contentSha256,
            input.uploadedBy,
            input.privacyFlowId,
            input.privacyMaskedCount,
          ],
        );
        await client.query(
          `DELETE FROM passages WHERE org_id = $1 AND document_id = $2`,
          [input.orgId, documentId],
        );
      } else {
        await client.query(
          `INSERT INTO documents (
             document_id, org_id, doc_name, title, content_sha256,
             uploaded_by, privacy_flow_id, privacy_masked_count
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            documentId,
            input.orgId,
            input.docName,
            input.title,
            input.contentSha256,
            input.uploadedBy,
            input.privacyFlowId,
            input.privacyMaskedCount,
          ],
        );
      }

      if (input.passages.length > 0) {
        const values: unknown[] = [];
        const placeholders: string[] = [];
        let pIdx = 1;
        for (const p of input.passages) {
          placeholders.push(
            `($${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}::vector)`,
          );
          values.push(
            p.passageId,
            input.orgId,
            documentId,
            input.docName,
            p.chunkIndex,
            p.startLine,
            p.endLine,
            p.heading,
            p.passageText,
            p.contentSha256,
            formatVectorLiteral(p.embedding),
          );
        }
        await client.query(
          `INSERT INTO passages (
             passage_id, org_id, document_id, doc_name, chunk_index,
             start_line, end_line, heading, passage_text, content_sha256, embedding
           ) VALUES ${placeholders.join(', ')}
           ON CONFLICT (org_id, document_id, chunk_index) DO UPDATE SET
             start_line = EXCLUDED.start_line,
             end_line = EXCLUDED.end_line,
             heading = EXCLUDED.heading,
             passage_text = EXCLUDED.passage_text,
             content_sha256 = EXCLUDED.content_sha256,
             embedding = EXCLUDED.embedding`,
          values,
        );
      }

      return {
        documentId,
        deduplicated: false,
        passagesStored: input.passages.length,
      };
    });
  }

  /**
   * Privileged KSoR publish job — runs as DB owner role (NOT `ledger_desk_app`, which is
   * strictly `SELECT`-only on `knowledge_passages`) and replaces admitted rules atomically.
   */
  async publishKnowledgePassages(
    entries: readonly KnowledgePassageInput[],
  ): Promise<{ readonly publishedCount: number }> {
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM knowledge_passages');
      if (entries.length > 0) {
        const values: unknown[] = [];
        const placeholders: string[] = [];
        let pIdx = 1;
        for (const e of entries) {
          placeholders.push(
            `($${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}::vector)`,
          );
          values.push(
            e.knowledgePassageId,
            e.docPath,
            e.docSha256,
            e.ksorBuildId,
            e.ruleNumber,
            e.title,
            e.chunkIndex,
            e.startLine,
            e.endLine,
            e.passageText,
            formatVectorLiteral(e.embedding),
          );
        }
        await client.query(
          `INSERT INTO knowledge_passages (
             knowledge_passage_id, doc_path, doc_sha256, ksor_build_id, rule_number,
             title, chunk_index, start_line, end_line, passage_text, embedding
           ) VALUES ${placeholders.join(', ')}
           ON CONFLICT (doc_path, doc_sha256, chunk_index) DO UPDATE SET
             ksor_build_id = EXCLUDED.ksor_build_id,
             title = EXCLUDED.title,
             start_line = EXCLUDED.start_line,
             end_line = EXCLUDED.end_line,
             passage_text = EXCLUDED.passage_text,
             embedding = EXCLUDED.embedding`,
          values,
        );
      }
      await client.query('COMMIT');
      return { publishedCount: entries.length };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async queryHybridCandidates(params: {
    readonly orgId: string;
    readonly query: string;
    readonly queryEmbedding: readonly number[];
    readonly limit: number;
    readonly includeKsor: boolean;
  }): Promise<RawHybridCandidate[]> {
    const vecLiteral = formatVectorLiteral(params.queryEmbedding);
    const candidateLimit = Math.max(params.limit * 3, 12);

    return this.#withTenantTransaction(params.orgId, async (client) => {
      // Single-query hybrid search inside Forced-RLS transaction (`ledger_desk_app`):
      // Combines tenant-scoped `passages` (Forced RLS) and read-only `knowledge_passages`
      // in one round-trip to minimize remote Postgres latency.
      const sql = params.includeKsor
        ? `WITH q AS (
             SELECT $1::vector AS qvec,
                    websearch_to_tsquery('english', $2) AS tsq
           ),
           company_hits AS (
             SELECT
               'company_policy'::text AS source_type,
               p.org_id,
               p.doc_name AS document,
               NULL::text AS version,
               p.heading,
               p.start_line,
               p.end_line,
               p.passage_text,
               GREATEST(0.0, 1.0 - (p.embedding <=> q.qvec))::float8 AS vector_score,
               LEAST(1.0, COALESCE(ts_rank_cd(p.search_tsv, q.tsq), 0.0) * 4.0)::float8 AS fts_score
             FROM passages p, q
             ORDER BY (GREATEST(0.0, 1.0 - (p.embedding <=> q.qvec))
                       + LEAST(1.0, COALESCE(ts_rank_cd(p.search_tsv, q.tsq), 0.0) * 4.0) * 0.22) DESC
             LIMIT $3
           ),
           ksor_hits AS (
             SELECT
               'ksor_rule'::text AS source_type,
               NULL::text AS org_id,
               k.doc_path AS document,
               k.doc_sha256 AS version,
               k.title AS heading,
               k.start_line,
               k.end_line,
               k.passage_text,
               GREATEST(0.0, 1.0 - (k.embedding <=> q.qvec))::float8 AS vector_score,
               LEAST(1.0, COALESCE(ts_rank_cd(k.search_tsv, q.tsq), 0.0) * 4.0)::float8 AS fts_score
             FROM knowledge_passages k, q
             ORDER BY (GREATEST(0.0, 1.0 - (k.embedding <=> q.qvec))
                       + LEAST(1.0, COALESCE(ts_rank_cd(k.search_tsv, q.tsq), 0.0) * 4.0) * 0.22) DESC
             LIMIT $3
           )
           SELECT * FROM company_hits
           UNION ALL
           SELECT * FROM ksor_hits`
        : `WITH q AS (
             SELECT $1::vector AS qvec,
                    websearch_to_tsquery('english', $2) AS tsq
           )
           SELECT
             'company_policy'::text AS source_type,
             p.org_id,
             p.doc_name AS document,
             NULL::text AS version,
             p.heading,
             p.start_line,
             p.end_line,
             p.passage_text,
             GREATEST(0.0, 1.0 - (p.embedding <=> q.qvec))::float8 AS vector_score,
             LEAST(1.0, COALESCE(ts_rank_cd(p.search_tsv, q.tsq), 0.0) * 4.0)::float8 AS fts_score
           FROM passages p, q
           ORDER BY (GREATEST(0.0, 1.0 - (p.embedding <=> q.qvec))
                     + LEAST(1.0, COALESCE(ts_rank_cd(p.search_tsv, q.tsq), 0.0) * 4.0) * 0.22) DESC
           LIMIT $3`;

      const res = await client.query<{
        source_type: 'company_policy' | 'ksor_rule';
        org_id: string | null;
        document: string;
        version: string | null;
        heading: string;
        start_line: number;
        end_line: number;
        passage_text: string;
        vector_score: number;
        fts_score: number;
      }>(sql, [vecLiteral, params.query, candidateLimit]);

      return res.rows.map((r) => ({
        sourceType: r.source_type,
        orgId: r.org_id,
        document: r.document,
        version: r.version,
        heading: r.heading,
        startLine: r.start_line,
        endLine: r.end_line,
        passageText: r.passage_text,
        vectorScore: Number(r.vector_score),
        ftsScore: Number(r.fts_score),
      }));
    });
  }

  async deleteCompanyDocuments(orgId: string): Promise<{
    readonly documentsDeleted: number;
    readonly passagesDeleted: number;
  }> {
    return this.#withTenantTransaction(orgId, async (client) => {
      const pDel = await client.query(
        `DELETE FROM passages WHERE org_id = $1`,
        [orgId],
      );
      const dDel = await client.query(
        `DELETE FROM documents WHERE org_id = $1`,
        [orgId],
      );
      return {
        documentsDeleted: dDel.rowCount ?? 0,
        passagesDeleted: pDel.rowCount ?? 0,
      };
    });
  }
}
