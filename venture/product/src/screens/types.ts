/**
 * Shared Types for Step 22 MCP App Review Screen (One Screen, Two Faces).
 *
 * Consumed identically by:
 * - `src/tools/review-open-questions.ts` (server payload + plain-text fallback)
 * - `src/screens/ReviewScreen.tsx` (shared React component)
 * - `src/screens/app-entry.tsx` (bundled `ui://` MCP App client)
 * - `src/screens/render-approval-page.ts` (Step 20 signed approval link HTML page)
 */

import type { KsorCitation } from '../ksor/admitted-rules.js';
import type { UntrustedDataEnvelope } from '../tools/untrusted.js';

export const DRAFT_TTL_DAYS = 14;
export const DRAFT_TTL_MS = DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000;

export interface DraftItemEdit {
  readonly mode: 'accept' | 'correct';
  readonly answer: string;
  readonly updatedAt: string;
}

export interface MonthlyReviewDraft {
  readonly month: string;
  readonly ttlDays: number;
  readonly expiresAt?: string;
  readonly items: Record<string, DraftItemEdit>;
}

export const REVIEW_SCREEN_RESOURCE_URI =
  'ui://ledger-desk/review-open-questions';
export const REVIEW_PAYLOAD_BUDGET_BYTES = 32 * 1024; // 32 KB hard ceiling
export const REVIEW_PAGE_MAX_ITEMS = 20;

export interface ReviewItemCard {
  readonly itemId: string;
  readonly date: string;
  readonly supplier: string;
  readonly amountPkr: string;
  readonly currency: string;
  readonly flag: string;
  readonly note: string;
  readonly suggestedAnswer: string;
  readonly ksorReason: string;
}

export interface ReviewCloseSummary {
  readonly moneyInPkr: string;
  readonly operatingExpensesPkr: string;
  readonly netOperatingCashFlowPkr: string;
  readonly pendingSuspenseCount: number;
  readonly blockingExceptionCount: number;
  readonly asOfDate: string;
  readonly closeStatus: string;
}

export interface ReviewPagination {
  readonly offset: number;
  readonly pageSize: number;
  readonly totalCount: number;
  readonly hasMore: boolean;
  readonly nextOffset: number | null;
  readonly truncated: boolean;
  readonly budgetBytes: number;
  readonly notice?: string;
}

export interface ReviewScreenPayload extends UntrustedDataEnvelope {
  readonly month: string;
  readonly asOfDate: string;
  readonly viewerRole: 'owner' | 'reviewer' | 'viewer';
  readonly canEditAnswers: boolean;
  readonly canApproveClose: boolean;
  readonly summary: ReviewCloseSummary;
  readonly items: readonly ReviewItemCard[];
  readonly pagination: ReviewPagination;
  readonly draft: MonthlyReviewDraft;
  readonly citations: readonly KsorCitation[];
  readonly dsorDecisionId: string;
  /** Present on signed approval link pages (`GET /approvals/:approvalId`) */
  readonly approvalContext?: {
    readonly approvalId: string;
    readonly staleSnapshot: boolean;
    readonly staleReason?: string;
  };
}
