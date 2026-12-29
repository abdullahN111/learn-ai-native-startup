/**
 * Shared React 19 ReviewScreen Component — One Screen, Two Faces (Step 22).
 *
 * Rendered identically in:
 * 1. Face 2 (In-Chat MCP App): interactive `<ReviewScreen />` bundled into
 *    `ui://ledger-desk/review-open-questions` via `src/screens/app-entry.tsx` + `npm run build:screens`.
 * 2. Face 1 (Signed Approval Link Page): pure `<ReviewScreenView />` SSR-rendered at
 *    `GET /approvals/:approvalId` via `src/screens/render-approval-page.ts` (zero server hooks,
 *    exact same JSX markup and React text escaping).
 *
 * Security & Accessibility Rails:
 * - Zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `eval`. Every customer string
 *   (`supplier`, `note`, `suggestedAnswer`) renders strictly as escaped React text.
 * - Full keyboard navigation, visible `:focus-visible`, semantic `role="main"`, `<label>`s,
 *   `aria-label`s, and `aria-live="polite"` status feedback.
 */

import React, { useState } from 'react';
import { MetricCardPart } from './DashboardParts.js';
import type { ReviewScreenPayload } from './types.js';

export type DraftEditMap = Record<
  string,
  { readonly mode: 'accept' | 'correct'; readonly answer: string }
>;

export interface ReviewScreenViewProps {
  readonly data: ReviewScreenPayload;
  readonly edits: DraftEditMap;
  readonly reviewerNote: string;
  readonly statusMessage: string;
  readonly busy: boolean;
  readonly onEditChange?: (itemId: string, value: string) => void;
  readonly onEditBlur?: (itemId: string, value: string) => void;
  readonly onAcceptSuggestion?: (itemId: string, suggestedAnswer: string) => void;
  readonly onSubmitAllAnswers?: () => void;
  readonly onReviewerNoteChange?: (value: string) => void;
  readonly onApprovalClick?: (decision: 'approve' | 'reject') => void;
  readonly approvalFormAction?: {
    readonly endpoint: string;
    readonly token: string;
  };
}

/**
 * Pure presentation React component shared directly by both faces (MCP App & Signed Approval Page).
 */
export function ReviewScreenView({
  data,
  edits,
  reviewerNote,
  statusMessage,
  busy,
  onEditChange,
  onEditBlur,
  onAcceptSuggestion,
  onSubmitAllAnswers,
  onReviewerNoteChange,
  onApprovalClick,
  approvalFormAction,
}: ReviewScreenViewProps): React.ReactElement {
  const hasBlockers =
    data.summary.pendingSuspenseCount > 0 ||
    data.summary.blockingExceptionCount > 0;

  return (
    <main
      className="ld-root"
      role="main"
      data-component="ledger-desk-review-screen"
      aria-label={`Ledger Desk Monthly Close Review for ${data.month}`}
    >
      <header className="ld-header">
        <h1>Ledger Desk — Monthly Close Review ({data.month})</h1>
        <span className="ld-meta">
          Role: {data.viewerRole} · Status: {data.summary.closeStatus} · As of{' '}
          {data.summary.asOfDate}
        </span>
      </header>

      {/* Compact Month Close Summary Header Bar — Rebuilt from Step 38 Approved MetricCardPart */}
      <section
        className="ld-summary-bar"
        role="region"
        aria-label="Month Close Summary"
        data-rebuilt-from="step-38-approved-parts"
      >
        <MetricCardPart
          compact
          data={{
            metricKey: 'summary_money_in',
            label: 'Money In',
            valuePkr: data.summary.moneyInPkr,
            asOfDate: data.summary.asOfDate,
            closeStatus: data.summary.closeStatus,
            citations: data.citations,
          }}
        />
        <MetricCardPart
          compact
          data={{
            metricKey: 'summary_operating_expenses',
            label: 'Operating Expenses',
            valuePkr: data.summary.operatingExpensesPkr,
            asOfDate: data.summary.asOfDate,
            closeStatus: data.summary.closeStatus,
            citations: data.citations,
          }}
        />
        <MetricCardPart
          compact
          data={{
            metricKey: 'summary_net_operating_cashflow',
            label: 'Net Operating Cash Flow',
            valuePkr: data.summary.netOperatingCashFlowPkr,
            asOfDate: data.summary.asOfDate,
            closeStatus: data.summary.closeStatus,
            citations: data.citations,
          }}
        />
        <MetricCardPart
          compact
          data={{
            metricKey: 'summary_pending_suspense',
            label: 'Pending Suspense',
            valuePkr: String(data.summary.pendingSuspenseCount),
            asOfDate: data.summary.asOfDate,
            closeStatus: data.summary.closeStatus,
            citations: data.citations,
          }}
        />
        <MetricCardPart
          compact
          data={{
            metricKey: 'summary_blocking_exceptions',
            label: 'Blocking Exceptions',
            valuePkr: String(data.summary.blockingExceptionCount),
            asOfDate: data.summary.asOfDate,
            closeStatus: data.summary.closeStatus,
            citations: data.citations,
          }}
        />
        <MetricCardPart
          compact
          data={{
            metricKey: 'summary_as_of_date',
            label: 'As Of Date',
            valuePkr: data.summary.asOfDate,
            asOfDate: data.summary.asOfDate,
            closeStatus: data.summary.closeStatus,
            citations: data.citations,
          }}
        />
      </section>

      {/* Untrusted Customer Data Notice */}
      <div className="ld-banner ld-banner-info" role="note">
        {data.dataBoundaryNotice}
      </div>

      {/* Stale Signed-Link Snapshot Warning (GET /approvals/:approvalId) */}
      {data.approvalContext?.staleSnapshot ? (
        <div className="ld-banner ld-banner-danger" role="alert">
          <strong>Stale approval link:</strong>{' '}
          {data.approvalContext.staleReason ??
            'The ledger changed after this approval link was signed. Request a fresh approval link before signing off.'}
        </div>
      ) : null}

      {/* Pagination / 32 KB Budget Notice */}
      {data.pagination.hasMore || data.pagination.truncated ? (
        <div className="ld-banner ld-banner-warn" role="note">
          {data.pagination.notice ??
            `Showing ${data.items.length} of ${data.pagination.totalCount} open items (max 20 per page, 32 KB payload budget).`}
        </div>
      ) : null}

      {/* Open Suspense Item Cards */}
      <section aria-label="Open Suspense Questions">
        {data.items.length === 0 ? (
          <div className="ld-card">
            <p>No open Suspense questions for {data.month}.</p>
          </div>
        ) : (
          data.items.map((item) => {
            const edit = edits[item.itemId];
            const isSavedDraft = Boolean(data.draft.items[item.itemId] || edit);
            const inputId = `answer-${item.itemId}`;
            return (
              <article
                key={item.itemId}
                className="ld-card"
                aria-label={`Open item ${item.itemId}`}
              >
                <div className="ld-card-top">
                  <span className="ld-supplier">{item.supplier}</span>
                  <span className="ld-amount">
                    {item.currency} {item.amountPkr}
                  </span>
                </div>
                <div className="ld-meta">
                  ID: {item.itemId} · Date: {item.date} · Flag: {item.flag}
                </div>
                {isSavedDraft ? (
                  <div>
                    <span className="ld-badge">
                      Saved draft — resumed (expires in {data.draft.ttlDays}{' '}
                      days)
                    </span>
                  </div>
                ) : null}
                <div>
                  <strong>Record note:</strong> {item.note}
                </div>
                <div>
                  <strong>Worker suggestion:</strong> {item.suggestedAnswer}
                </div>
                <div className="ld-meta">
                  <strong>Reason:</strong> {item.ksorReason}
                </div>

                {data.canEditAnswers ? (
                  <div>
                    <label className="ld-label" htmlFor={inputId}>
                      Owner clarification for {item.itemId}
                    </label>
                    <input
                      id={inputId}
                      className="ld-input"
                      type="text"
                      defaultValue={onEditChange ? undefined : (edit?.answer ?? '')}
                      value={onEditChange ? (edit?.answer ?? '') : undefined}
                      placeholder="Accept suggestion or enter correction..."
                      aria-label={`Clarification answer for ${item.itemId}`}
                      onChange={
                        onEditChange
                          ? (ev) => onEditChange(item.itemId, ev.target.value)
                          : undefined
                      }
                      onBlur={
                        onEditBlur
                          ? (ev) => onEditBlur(item.itemId, ev.target.value)
                          : undefined
                      }
                    />
                    <div className="ld-controls" style={{ marginTop: '8px' }}>
                      <button
                        type="button"
                        className="ld-btn"
                        disabled={busy}
                        aria-label={`Accept suggestion for ${item.itemId}`}
                        onClick={
                          onAcceptSuggestion
                            ? () =>
                                onAcceptSuggestion(
                                  item.itemId,
                                  item.suggestedAnswer,
                                )
                            : undefined
                        }
                      >
                        Accept Suggestion
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </section>

      {/* Owner Submit Answers Bar */}
      {data.canEditAnswers && data.items.length > 0 ? (
        <section className="ld-controls" aria-label="Submit Owner Answers">
          <button
            type="button"
            className="ld-btn ld-btn-primary"
            disabled={busy}
            aria-label="Submit Answers"
            onClick={onSubmitAllAnswers}
          >
            Submit Answers
          </button>
        </section>
      ) : null}

      {/* ACCA Reviewer Approve / Reject Close Section */}
      {data.canApproveClose ? (
        <section className="ld-card" aria-label="ACCA Close Approval">
          {hasBlockers ? (
            <div className="ld-banner ld-banner-warn" role="alert">
              Unresolved items warning: {data.summary.pendingSuspenseCount} open
              Suspense item(s) and {data.summary.blockingExceptionCount}{' '}
              blocking exception(s) remain — verify before sign-off.
            </div>
          ) : null}

          <label className="ld-label" htmlFor="ld-reviewer-note">
            ACCA Reviewer Note (required when rejecting)
          </label>
          <textarea
            id="ld-reviewer-note"
            name="note"
            className="ld-textarea"
            rows={3}
            defaultValue={onReviewerNoteChange ? undefined : reviewerNote}
            value={onReviewerNoteChange ? reviewerNote : undefined}
            aria-label="ACCA Reviewer Note"
            placeholder="Add sign-off confirmation or required revision notes..."
            onChange={
              onReviewerNoteChange
                ? (ev) => onReviewerNoteChange(ev.target.value)
                : undefined
            }
          />
          <div className="ld-controls">
            <button
              type="button"
              className="ld-btn ld-btn-primary"
              disabled={busy || Boolean(data.approvalContext?.staleSnapshot)}
              data-decision="approve"
              data-endpoint={approvalFormAction?.endpoint}
              aria-label="Approve Close"
              onClick={
                onApprovalClick ? () => onApprovalClick('approve') : undefined
              }
            >
              Approve Close
            </button>
            <button
              type="button"
              className="ld-btn ld-btn-danger"
              disabled={busy || Boolean(data.approvalContext?.staleSnapshot)}
              data-decision="reject"
              data-endpoint={approvalFormAction?.endpoint}
              aria-label="Reject Close"
              onClick={
                onApprovalClick ? () => onApprovalClick('reject') : undefined
              }
            >
              Reject Close
            </button>
          </div>
        </section>
      ) : null}

      {/* Read-Only Viewer Notice */}
      {!data.canEditAnswers && !data.canApproveClose ? (
        <div className="ld-banner ld-banner-info" role="note">
          Read-only view ({data.viewerRole}): only the shop owner may submit
          Suspense answers and only the verified ACCA reviewer may approve or
          reject the close.
        </div>
      ) : null}

      {/* Screen-Reader Live Status Region */}
      <div
        id="ld-live-status"
        className="ld-status-live"
        role="status"
        aria-live="polite"
      >
        {statusMessage}
      </div>
    </main>
  );
}

export interface ReviewScreenProps {
  readonly data: ReviewScreenPayload;
  readonly onSaveDraft?: (params: {
    itemId: string;
    mode: 'accept' | 'correct';
    answer: string;
  }) => Promise<void>;
  readonly onSubmitAnswers?: (
    answers: Array<{ itemId: string; answer: string }>,
  ) => Promise<void>;
  readonly onSubmitApproval?: (params: {
    decision: 'approve' | 'reject';
    note?: string;
  }) => Promise<void>;
  readonly approvalFormAction?: {
    readonly endpoint: string;
    readonly token: string;
  };
}

/**
 * Interactive stateful wrapper used inside the client MCP App (`app-entry.tsx`).
 */
export function ReviewScreen({
  data,
  onSaveDraft,
  onSubmitAnswers,
  onSubmitApproval,
  approvalFormAction,
}: ReviewScreenProps): React.ReactElement {
  const initialDraftMap: DraftEditMap = {};
  for (const [k, v] of Object.entries(data.draft.items)) {
    initialDraftMap[k] = { mode: v.mode, answer: v.answer };
  }

  const [edits, setEdits] = useState<DraftEditMap>(initialDraftMap);
  const [reviewerNote, setReviewerNote] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAccept(itemId: string, suggestedAnswer: string) {
    setEdits((prev) => ({
      ...prev,
      [itemId]: { mode: 'accept', answer: suggestedAnswer },
    }));
    if (onSaveDraft) {
      setBusy(true);
      try {
        await onSaveDraft({ itemId, mode: 'accept', answer: suggestedAnswer });
        setStatusMessage(`Draft saved for ${itemId}.`);
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? err.message : 'Could not save draft.',
        );
      } finally {
        setBusy(false);
      }
    }
  }

  async function handleCorrectBlur(itemId: string, value: string) {
    const trimmed = value.trim();
    if (!trimmed || !onSaveDraft) return;
    setBusy(true);
    try {
      await onSaveDraft({ itemId, mode: 'correct', answer: trimmed });
      setStatusMessage(`Draft saved for ${itemId}.`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Could not save draft.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitAllAnswers() {
    const answers = Object.entries(edits)
      .map(([itemId, edit]) => ({ itemId, answer: edit.answer.trim() }))
      .filter((a) => a.answer.length > 0);
    if (answers.length === 0) {
      setStatusMessage('Accept or enter at least one answer before submitting.');
      return;
    }
    if (!onSubmitAnswers) return;
    setBusy(true);
    try {
      await onSubmitAnswers(answers);
      setEdits({});
      setStatusMessage(
        `Submitted ${answers.length} owner answer(s) for ACCA review. Saved draft cleared.`,
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Submission refused by server.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovalClick(decision: 'approve' | 'reject') {
    const trimmedNote = reviewerNote.trim();
    if (decision === 'reject' && !trimmedNote) {
      setStatusMessage(
        'Provide a non-empty reviewer note explaining what must be revised before rejecting.',
      );
      return;
    }
    if (!onSubmitApproval) return;
    setBusy(true);
    try {
      await onSubmitApproval({
        decision,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      setStatusMessage(
        decision === 'approve'
          ? `Monthly close ${data.month} approved.`
          : `Monthly close ${data.month} returned for revision.`,
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Approval action refused by server.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReviewScreenView
      data={data}
      edits={edits}
      reviewerNote={reviewerNote}
      statusMessage={statusMessage}
      busy={busy}
      onEditChange={(itemId, value) =>
        setEdits((prev) => ({
          ...prev,
          [itemId]: { mode: 'correct', answer: value },
        }))
      }
      onEditBlur={(itemId, value) => void handleCorrectBlur(itemId, value)}
      onAcceptSuggestion={(itemId, suggested) =>
        void handleAccept(itemId, suggested)
      }
      onSubmitAllAnswers={() => void handleSubmitAllAnswers()}
      onReviewerNoteChange={setReviewerNote}
      onApprovalClick={(decision) => void handleApprovalClick(decision)}
      {...(approvalFormAction ? { approvalFormAction } : {})}
    />
  );
}
