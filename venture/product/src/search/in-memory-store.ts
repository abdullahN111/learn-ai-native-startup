/**
 * Step 32: In-Memory Search Store (Cloudflare Workers Vitest Runtime / Local Dev).
 *
 * Enforces identical tenant scoping (`orgId` filter), idempotent re-ingest,
 * read-only `knowledge_passages` separation, and hybrid cosine + lexical FTS scoring.
 */

import { cosineSimilarity, tokenizeForSearch } from './embedder.js';
import type {
  KnowledgePassageInput,
  RawHybridCandidate,
  SearchStore,
  StoredPassageInput,
  UpsertDocumentInput,
  UpsertDocumentResult,
} from './types.js';

interface StoredDocumentRow {
  readonly documentId: string;
  readonly orgId: string;
  readonly docName: string;
  readonly title: string;
  readonly contentSha256: string;
  readonly uploadedBy: string;
  readonly privacyFlowId: 'FLOW-13';
  readonly privacyMaskedCount: number;
}

interface StoredPassageRow extends StoredPassageInput {
  readonly orgId: string;
  readonly documentId: string;
  readonly docName: string;
}

function computeLexicalFtsScore(query: string, docText: string): number {
  const qTokens = tokenizeForSearch(query);
  if (qTokens.length === 0) return 0;
  const docTokens = new Set(tokenizeForSearch(docText));
  let hits = 0;
  for (const qt of qTokens) {
    if (docTokens.has(qt)) hits += 1;
  }
  return hits / qTokens.length;
}

export class InMemorySearchStore implements SearchStore {
  readonly #documents = new Map<string, StoredDocumentRow>();
  readonly #passages: StoredPassageRow[] = [];
  readonly #knowledgePassages = new Map<string, KnowledgePassageInput>();

  async upsertDocumentAndPassages(
    input: UpsertDocumentInput,
  ): Promise<UpsertDocumentResult> {
    const key = `${input.orgId}::${input.docName}`;
    const existing = this.#documents.get(key);
    if (existing && existing.contentSha256 === input.contentSha256) {
      const existingCount = this.#passages.filter(
        (p) => p.orgId === input.orgId && p.documentId === existing.documentId,
      ).length;
      return {
        documentId: existing.documentId,
        deduplicated: true,
        passagesStored: existingCount,
      };
    }

    const docId = existing?.documentId ?? input.documentId;
    this.#documents.set(key, {
      documentId: docId,
      orgId: input.orgId,
      docName: input.docName,
      title: input.title,
      contentSha256: input.contentSha256,
      uploadedBy: input.uploadedBy,
      privacyFlowId: input.privacyFlowId,
      privacyMaskedCount: input.privacyMaskedCount,
    });

    // Replace previous passages for this (orgId, documentId) idempotently
    for (let i = this.#passages.length - 1; i >= 0; i--) {
      const p = this.#passages[i];
      if (p && p.orgId === input.orgId && p.documentId === docId) {
        this.#passages.splice(i, 1);
      }
    }

    for (const p of input.passages) {
      this.#passages.push({
        ...p,
        orgId: input.orgId,
        documentId: docId,
        docName: input.docName,
      });
    }

    return {
      documentId: docId,
      deduplicated: false,
      passagesStored: input.passages.length,
    };
  }

  async publishKnowledgePassages(
    entries: readonly KnowledgePassageInput[],
  ): Promise<{ readonly publishedCount: number }> {
    this.#knowledgePassages.clear();
    for (const entry of entries) {
      this.#knowledgePassages.set(entry.knowledgePassageId, entry);
    }
    return { publishedCount: this.#knowledgePassages.size };
  }

  async queryHybridCandidates(params: {
    readonly orgId: string;
    readonly query: string;
    readonly queryEmbedding: readonly number[];
    readonly limit: number;
    readonly includeKsor: boolean;
  }): Promise<RawHybridCandidate[]> {
    const out: RawHybridCandidate[] = [];

    // Tenant wall: strictly this orgId only
    for (const p of this.#passages) {
      if (p.orgId !== params.orgId) continue;
      const vectorScore = cosineSimilarity(params.queryEmbedding, p.embedding);
      const ftsScore = computeLexicalFtsScore(
        params.query,
        `${p.heading} ${p.passageText}`,
      );
      out.push({
        sourceType: 'company_policy',
        orgId: p.orgId,
        document: p.docName,
        version: null,
        heading: p.heading,
        startLine: p.startLine,
        endLine: p.endLine,
        passageText: p.passageText,
        vectorScore,
        ftsScore,
      });
    }

    if (params.includeKsor) {
      for (const kp of this.#knowledgePassages.values()) {
        const vectorScore = cosineSimilarity(params.queryEmbedding, kp.embedding);
        const ftsScore = computeLexicalFtsScore(
          params.query,
          `${kp.title} ${kp.passageText}`,
        );
        out.push({
          sourceType: 'ksor_rule',
          orgId: null,
          document: kp.docPath,
          version: kp.docSha256,
          heading: kp.title,
          startLine: kp.startLine,
          endLine: kp.endLine,
          passageText: kp.passageText,
          vectorScore,
          ftsScore,
        });
      }
    }

    out.sort(
      (a, b) =>
        b.vectorScore * 0.68 +
        b.ftsScore * 0.32 -
        (a.vectorScore * 0.68 + a.ftsScore * 0.32),
    );
    return out.slice(0, Math.max(params.limit * 2, 12));
  }

  async deleteCompanyDocuments(orgId: string): Promise<{
    readonly documentsDeleted: number;
    readonly passagesDeleted: number;
  }> {
    let documentsDeleted = 0;
    for (const [k, doc] of this.#documents.entries()) {
      if (doc.orgId === orgId) {
        this.#documents.delete(k);
        documentsDeleted += 1;
      }
    }
    let passagesDeleted = 0;
    for (let i = this.#passages.length - 1; i >= 0; i--) {
      if (this.#passages[i]?.orgId === orgId) {
        this.#passages.splice(i, 1);
        passagesDeleted += 1;
      }
    }
    return { documentsDeleted, passagesDeleted };
  }

  countDocuments(orgId: string): number {
    let count = 0;
    for (const doc of this.#documents.values()) {
      if (doc.orgId === orgId) count += 1;
    }
    return count;
  }

  countPassages(orgId: string): number {
    return this.#passages.filter((p) => p.orgId === orgId).length;
  }

  dumpPassages(orgId: string): readonly StoredPassageRow[] {
    return this.#passages.filter((p) => p.orgId === orgId);
  }
}
