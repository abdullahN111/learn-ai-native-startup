/**
 * Step 32: Search by Meaning — Shared Types & Constants.
 */

export const EMBEDDING_DIMENSIONS = 1024 as const;
export const BGE_M3_MODEL_ID = '@cf/baai/bge-m3' as const;

/**
 * Founder-locked conservative cite-or-abstain threshold (`2026-12-27`, `Who Decided: Me`).
 * Prefers plain abstention + reviewer escalation over confident overreach on bookkeeping policies.
 */
export const CONSERVATIVE_MIN_HYBRID_SCORE = 0.52 as const;
export const CONSERVATIVE_MIN_VECTOR_SIMILARITY = 0.38 as const;

export interface Embedder {
  readonly modelId: string;
  readonly dimensions: number;
  embed(texts: readonly string[]): Promise<number[][]>;
}

export interface DocumentChunk {
  readonly chunkIndex: number;
  readonly startLine: number;
  readonly endLine: number;
  readonly heading: string;
  readonly text: string;
}

export interface StoredPassageInput {
  readonly passageId: string;
  readonly chunkIndex: number;
  readonly startLine: number;
  readonly endLine: number;
  readonly heading: string;
  readonly passageText: string;
  readonly contentSha256: string;
  readonly embedding: readonly number[];
}

export interface UpsertDocumentInput {
  readonly orgId: string;
  readonly documentId: string;
  readonly docName: string;
  readonly title: string;
  readonly contentSha256: string;
  readonly uploadedBy: string;
  readonly privacyFlowId: 'FLOW-13';
  readonly privacyMaskedCount: number;
  readonly passages: readonly StoredPassageInput[];
}

export interface UpsertDocumentResult {
  readonly documentId: string;
  readonly deduplicated: boolean;
  readonly passagesStored: number;
}

export interface KnowledgePassageInput {
  readonly knowledgePassageId: string;
  readonly docPath: string;
  readonly docSha256: string;
  readonly ksorBuildId: string;
  readonly ruleNumber: number;
  readonly title: string;
  readonly chunkIndex: number;
  readonly startLine: number;
  readonly endLine: number;
  readonly passageText: string;
  readonly embedding: readonly number[];
}

export interface RawHybridCandidate {
  readonly sourceType: 'company_policy' | 'ksor_rule';
  readonly orgId: string | null;
  readonly document: string;
  readonly version: string | null;
  readonly heading: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly passageText: string;
  readonly vectorScore: number;
  readonly ftsScore: number;
}

export interface SearchStore {
  upsertDocumentAndPassages(input: UpsertDocumentInput): Promise<UpsertDocumentResult>;
  publishKnowledgePassages(entries: readonly KnowledgePassageInput[]): Promise<{
    readonly publishedCount: number;
  }>;
  queryHybridCandidates(params: {
    readonly orgId: string;
    readonly query: string;
    readonly queryEmbedding: readonly number[];
    readonly limit: number;
    readonly includeKsor: boolean;
  }): Promise<RawHybridCandidate[]>;
  deleteCompanyDocuments(orgId: string): Promise<{
    readonly documentsDeleted: number;
    readonly passagesDeleted: number;
  }>;
}

export interface SearchCitation {
  readonly sourceType: 'company_policy' | 'ksor_rule';
  readonly sourceLabel: string;
  readonly document: string;
  readonly version?: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly quote: string;
  readonly score: number;
  readonly vectorScore: number;
  readonly ftsScore: number;
}

export interface SearchDocumentsResponse {
  readonly status: 'cited' | 'conflict' | 'abstained';
  readonly query: string;
  readonly thresholdUsed: number;
  readonly message: string;
  readonly conflictDetected: boolean;
  readonly escalateToReviewer: boolean;
  readonly offerReviewerEscalation: boolean;
  readonly citations: readonly SearchCitation[];
}
