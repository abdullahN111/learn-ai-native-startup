/**
 * Step 32: KSoR Publish Job — Admitted Rules Only (`venture/ksor/build.lock.json`).
 *
 * Indexes strictly documents admitted by `ksor build` (`status === 'stable'` and
 * `admitted.includes('public')` via `src/ksor/admitted-rules.ts`). Any draft file sitting in
 * `venture/ksor/` that is not admitted in `build.lock.json` is skipped and NEVER indexed.
 */

import {
  KSOR_ADMITTED_RULES,
  KSOR_BUILD_ID,
} from '../ksor/admitted-rules.js';
import { splitDocumentIntoPassages } from './chunker.js';
import type {
  Embedder,
  KnowledgePassageInput,
  SearchStore,
} from './types.js';

export interface KsorSourceDocument {
  readonly path: string;
  readonly content: string;
}

export interface PublishKsorResult {
  readonly ksorBuildId: string;
  readonly admittedFilesPublished: number;
  readonly draftsRejected: number;
  readonly rejectedPaths: readonly string[];
  readonly passagesPublished: number;
}

function extractFrontmatterTitle(markdown: string, fallbackPath: string): string {
  const match = markdown.match(/^title:\s*["']?(.+?)["']?\s*$/m);
  return match?.[1]?.trim() ?? fallbackPath;
}

function isFrontmatterDraft(markdown: string): boolean {
  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch?.[1]) return false;
  return /^status:\s*draft\b/mi.test(fmMatch[1]);
}

export async function publishAdmittedKsorKnowledge(params: {
  readonly embedder: Embedder;
  readonly store: SearchStore;
  readonly documents: readonly KsorSourceDocument[];
}): Promise<PublishKsorResult> {
  const admittedByPath = new Map(
    KSOR_ADMITTED_RULES.map((rule) => [rule.path, rule]),
  );

  const rejectedPaths: string[] = [];
  const entriesToEmbed: Array<{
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
  }> = [];

  let admittedFilesPublished = 0;

  for (const doc of params.documents) {
    const admittedRule = admittedByPath.get(doc.path);
    // Double guard: must be admitted in build.lock.json AND not marked draft in frontmatter
    if (!admittedRule || isFrontmatterDraft(doc.content)) {
      rejectedPaths.push(doc.path);
      continue;
    }

    admittedFilesPublished += 1;
    const title = extractFrontmatterTitle(doc.content, doc.path);
    const chunks = splitDocumentIntoPassages(doc.content);

    for (const chunk of chunks) {
      // Index strictly the normative `## Rule` section (never cite illustrative examples or footnotes as law)
      if (!/^rule$/i.test(chunk.heading.trim())) continue;
      entriesToEmbed.push({
        knowledgePassageId: `kp_${String(admittedRule.number).padStart(2, '0')}_${admittedRule.sha256.slice(0, 12)}_${chunk.chunkIndex}`,
        docPath: admittedRule.path,
        docSha256: admittedRule.sha256,
        ksorBuildId: KSOR_BUILD_ID,
        ruleNumber: admittedRule.number,
        title,
        chunkIndex: chunk.chunkIndex,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        passageText: chunk.text,
      });
    }
  }

  const embeddings =
    entriesToEmbed.length > 0
      ? await params.embedder.embed(
          entriesToEmbed.map((e) => `${e.title}\n${e.passageText}`),
        )
      : [];

  const fullEntries: KnowledgePassageInput[] = entriesToEmbed.map((e, i) => ({
    ...e,
    embedding: embeddings[i] ?? [],
  }));

  const { publishedCount } =
    await params.store.publishKnowledgePassages(fullEntries);

  return {
    ksorBuildId: KSOR_BUILD_ID,
    admittedFilesPublished,
    draftsRejected: rejectedPaths.length,
    rejectedPaths,
    passagesPublished: publishedCount,
  };
}
