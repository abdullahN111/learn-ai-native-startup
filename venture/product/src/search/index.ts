/**
 * Step 32: Search by Meaning — Hybrid Search, Conservative Cite-or-Abstain & Conflict Escalation.
 */

import { extractIdentifierCodes } from './embedder.js';
import {
  CONSERVATIVE_MIN_HYBRID_SCORE,
  CONSERVATIVE_MIN_VECTOR_SIMILARITY,
  type Embedder,
  type RawHybridCandidate,
  type SearchCitation,
  type SearchDocumentsResponse,
  type SearchStore,
} from './types.js';

export * from './types.js';
export * from './embedder.js';
export * from './chunker.js';
export * from './in-memory-store.js';
export * from './neon-store.js';
export * from './ksor-publisher.js';
export * from './ingest.js';

function truncateQuote(text: string, maxChars = 380): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

function extractPkrThresholds(text: string): number[] {
  const matches = text.match(/Rs\.?\s*([\d,]+)/gi) ?? [];
  const nums: number[] = [];
  for (const m of matches) {
    const digits = m.replace(/[^0-9]/g, '');
    const parsed = Number.parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      nums.push(parsed);
    }
  }
  return nums;
}

function detectCompanyVsKsorConflict(
  companyCites: readonly SearchCitation[],
  ksorCites: readonly SearchCitation[],
): boolean {
  if (companyCites.length === 0 || ksorCites.length === 0) return false;
  const topCompany = companyCites[0]!;
  const topKsor = ksorCites[0]!;

  // Explicit conflict/draft escalation marker in shop policy
  if (/\bconflicts?\s+with\b|\bwithout routing to suspense\b/i.test(topCompany.quote)) {
    return true;
  }

  // Conflicting Rs. thresholds on the same topic (e.g., Shop A Rs. 2,500 vs KSoR Rule 07 Rs. 1,000)
  const companyNums = extractPkrThresholds(topCompany.quote);
  const ksorNums = extractPkrThresholds(topKsor.quote);
  if (companyNums.length > 0 && ksorNums.length > 0) {
    const cMax = Math.max(...companyNums);
    const kMin = Math.min(...ksorNums);
    const sharedTopic =
      /missing[- ]receipt|suspense|petty[- ]cash/i.test(topCompany.quote) &&
      /missing[- ]receipt|suspense|petty[- ]cash/i.test(topKsor.quote);
    if (sharedTopic && cMax !== kMin) {
      return true;
    }
  }
  return false;
}

function scoreCandidate(
  candidate: RawHybridCandidate,
  queryCodes: readonly string[],
): {
  readonly hybridScore: number;
  readonly exactCodeMatched: boolean;
} {
  const upperPassage = `${candidate.heading} ${candidate.passageText}`.toUpperCase();
  const exactCodeMatched =
    queryCodes.length > 0 && queryCodes.some((c) => upperPassage.includes(c));

  const baseHybrid = Math.min(1.0, candidate.vectorScore + candidate.ftsScore * 0.22);
  const boosted = exactCodeMatched ? Math.min(1.0, baseHybrid + 0.25) : baseHybrid;
  return {
    hybridScore: Number(boosted.toFixed(4)),
    exactCodeMatched,
  };
}

export async function searchDocumentsWithPolicy(params: {
  readonly orgId: string;
  readonly query: string;
  readonly embedder: Embedder;
  readonly store: SearchStore;
  readonly topK?: number;
  readonly minScore?: number;
  readonly includeKsor?: boolean;
}): Promise<SearchDocumentsResponse> {
  const topK = Math.min(Math.max(params.topK ?? 3, 1), 8);
  const minScore = params.minScore ?? CONSERVATIVE_MIN_HYBRID_SCORE;
  const includeKsor = params.includeKsor ?? true;

  const trimmedQuery = params.query.trim();
  if (!trimmedQuery) {
    return {
      status: 'abstained',
      query: params.query,
      thresholdUsed: minScore,
      message:
        "The documents don't answer this. Would you like me to ask your accountant reviewer?",
      conflictDetected: false,
      escalateToReviewer: false,
      offerReviewerEscalation: true,
      citations: [],
    };
  }

  const [queryEmbedding] = await params.embedder.embed([trimmedQuery]);
  if (!queryEmbedding) {
    throw new Error('Failed to generate query embedding.');
  }

  const queryCodes = extractIdentifierCodes(trimmedQuery);
  const rawCandidates = await params.store.queryHybridCandidates({
    orgId: params.orgId,
    query: trimmedQuery,
    queryEmbedding,
    limit: topK,
    includeKsor,
  });

  // Strict code-specificity guard: if caller asked about a specific uppercase code
  // (e.g., MALL-K88, SUP-4471, DRAFT-CRYPTO-99), reject candidates that lack that code
  // so cross-tenant or draft code queries abstain cleanly instead of returning unrelated text.
  const scored = rawCandidates
    .map((candidate) => {
      const { hybridScore, exactCodeMatched } = scoreCandidate(
        candidate,
        queryCodes,
      );
      return { candidate, hybridScore, exactCodeMatched };
    })
    .filter(({ candidate, hybridScore, exactCodeMatched }) => {
      if (queryCodes.length > 0 && !exactCodeMatched) {
        return false;
      }
      if (exactCodeMatched) {
        return hybridScore >= minScore;
      }
      return (
        hybridScore >= minScore &&
        candidate.vectorScore >= CONSERVATIVE_MIN_VECTOR_SIMILARITY
      );
    })
    .sort((a, b) => b.hybridScore - a.hybridScore);

  if (scored.length === 0) {
    return {
      status: 'abstained',
      query: trimmedQuery,
      thresholdUsed: minScore,
      message:
        "The documents don't answer this. Would you like me to ask your accountant reviewer?",
      conflictDetected: false,
      escalateToReviewer: false,
      offerReviewerEscalation: true,
      citations: [],
    };
  }

  const toCitation = (item: (typeof scored)[number]): SearchCitation => ({
    sourceType: item.candidate.sourceType,
    sourceLabel:
      item.candidate.sourceType === 'ksor_rule'
        ? 'Ledger Desk Expert Rule (KSoR)'
        : 'Customer Shop Policy',
    document: item.candidate.document,
    ...(item.candidate.version ? { version: item.candidate.version } : {}),
    startLine: item.candidate.startLine,
    endLine: item.candidate.endLine,
    quote: truncateQuote(item.candidate.passageText),
    score: item.hybridScore,
    vectorScore: Number(item.candidate.vectorScore.toFixed(4)),
    ftsScore: Number(item.candidate.ftsScore.toFixed(4)),
  });

  const allCitations = scored.map(toCitation);
  const companyCites = allCitations.filter((c) => c.sourceType === 'company_policy');
  const ksorCites = allCitations.filter((c) => c.sourceType === 'ksor_rule');

  // Conflict check: if both customer shop policy and an admitted KSoR expert rule match
  // with conflicting treatment, surface BOTH citations and escalate to the reviewer.
  if (detectCompanyVsKsorConflict(companyCites, ksorCites)) {
    const conflictCitations = [companyCites[0]!, ksorCites[0]!];
    return {
      status: 'conflict',
      query: trimmedQuery,
      thresholdUsed: minScore,
      message:
        "Conflict detected between the customer's shop policy and Ledger Desk's expert-approved KSoR rule. Both sources are cited below; escalating to the accountant reviewer instead of choosing.",
      conflictDetected: true,
      escalateToReviewer: true,
      offerReviewerEscalation: true,
      citations: conflictCitations,
    };
  }

  const topCitations = allCitations.slice(0, topK);
  const lead = topCitations[0]!;
  const leadRef = lead.version
    ? `${lead.document} (version ${lead.version.slice(0, 12)}, lines ${lead.startLine}-${lead.endLine})`
    : `${lead.document} (lines ${lead.startLine}-${lead.endLine})`;

  return {
    status: 'cited',
    query: trimmedQuery,
    thresholdUsed: minScore,
    message: `Answered from ${lead.sourceLabel}: ${leadRef}.`,
    conflictDetected: false,
    escalateToReviewer: false,
    offerReviewerEscalation: false,
    citations: topCitations,
  };
}
