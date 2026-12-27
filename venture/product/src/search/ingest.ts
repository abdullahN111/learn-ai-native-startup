/**
 * Step 32: Privacy-Gated, Idempotent Shop Document Ingest (`FLOW-13`).
 *
 * Every uploaded shop document passes through Step 31's `enforceFlowPrivacy('FLOW-13', ...)`
 * (`mask` + `broad` + fail-closed `refuse_indexing`) BEFORE splitting into passages and
 * embedding on `bge-m3` (or F4 test embedder in CI).
 */

import {
  enforceFlowPrivacy,
  type PrivacyFilterClient,
} from '../privacy/index.js';
import { splitDocumentIntoPassages } from './chunker.js';
import type {
  Embedder,
  SearchStore,
  StoredPassageInput,
} from './types.js';

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface IngestShopDocumentParams {
  readonly orgId: string;
  readonly docName: string;
  readonly title: string;
  readonly content: string;
  readonly uploadedBy: string;
  readonly embedder: Embedder;
  readonly store: SearchStore;
  readonly privacyClient: PrivacyFilterClient;
}

export interface IngestShopDocumentResult {
  readonly documentId: string;
  readonly orgId: string;
  readonly docName: string;
  readonly contentSha256: string;
  readonly privacyFlowId: 'FLOW-13';
  readonly maskedSpanCount: number;
  readonly deduplicated: boolean;
  readonly passagesStored: number;
}

export async function ingestShopDocument(
  params: IngestShopDocumentParams,
): Promise<IngestShopDocumentResult> {
  if (!params.orgId || !params.orgId.trim()) {
    throw new Error('ingestShopDocument requires a verified orgId.');
  }
  if (!params.content || !params.content.trim()) {
    throw new Error('Document content cannot be empty.');
  }

  // Step 31 Privacy Gate (`FLOW-13`: `mask`, `broad`, fail-closed `refuse_indexing`)
  // Runs BEFORE splitting and BEFORE any embedding call.
  const privacyDecision = await enforceFlowPrivacy({
    flowId: 'FLOW-13',
    orgId: params.orgId,
    conversationId: `doc-ingest:${params.docName}`,
    text: params.content,
    client: params.privacyClient,
  });

  if (!privacyDecision.allowed) {
    throw new Error(
      `Document indexing refused fail-closed (${privacyDecision.failClosedAction ?? 'refuse_indexing'}): ${privacyDecision.reason}`,
    );
  }

  const sanitizedContent = privacyDecision.text;
  const contentSha256 = await sha256Hex(sanitizedContent);
  const docHash12 = (await sha256Hex(`${params.orgId}:${params.docName}`)).slice(
    0,
    12,
  );
  const documentId = `doc_${docHash12}`;

  const chunks = splitDocumentIntoPassages(sanitizedContent);
  if (chunks.length === 0) {
    throw new Error(
      `Document "${params.docName}" produced zero indexable passages after splitting.`,
    );
  }

  const embeddings = await params.embedder.embed(
    chunks.map((c) => (c.heading ? `${c.heading}\n${c.text}` : c.text)),
  );

  const passages: StoredPassageInput[] = await Promise.all(
    chunks.map(async (chunk, idx) => ({
      passageId: `psg_${docHash12}_${chunk.chunkIndex}`,
      chunkIndex: chunk.chunkIndex,
      startLine: chunk.startLine,
      endLine: chunk.endLine,
      heading: chunk.heading,
      passageText: chunk.text,
      contentSha256: await sha256Hex(chunk.text),
      embedding: embeddings[idx] ?? [],
    })),
  );

  const upserted = await params.store.upsertDocumentAndPassages({
    orgId: params.orgId,
    documentId,
    docName: params.docName,
    title: params.title,
    contentSha256,
    uploadedBy: params.uploadedBy,
    privacyFlowId: 'FLOW-13',
    privacyMaskedCount: privacyDecision.spans.length,
    passages,
  });

  return {
    documentId: upserted.documentId,
    orgId: params.orgId,
    docName: params.docName,
    contentSha256,
    privacyFlowId: 'FLOW-13',
    maskedSpanCount: privacyDecision.spans.length,
    deduplicated: upserted.deduplicated,
    passagesStored: upserted.passagesStored,
  };
}
