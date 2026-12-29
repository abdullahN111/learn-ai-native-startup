/**
 * Step 38 Approved Screen Parts Library (`src/screens/DashboardParts.tsx`).
 *
 * The 5 approved, pure React 19 components that the model may compose via `show_dashboard`:
 * 1. `StatusBoardPart`  (`status_board`)  — bounded 6-month close board + Step 23 MCP Task status
 * 2. `ComparisonPart`   (`comparison`)    — MoM, category, posted top-suppliers, and inflow channels
 * 3. `TrendPart`        (`trend`)         — bounded 6-month chronological cash flow trend
 * 4. `ActionListPart`   (`action_list`)   — Suspense & blocking exceptions linking to Step 22 review
 * 5. `MetricCardPart`   (`metric_card`)   — single reconciled PKR KPI + reused to rebuild Step 22 status header
 *
 * Security & Accessibility Rails:
 * - Never injects raw HTML or evaluates dynamic code. Every customer string renders
 *   strictly as escaped React text.
 * - Full keyboard navigation, `:focus-visible`, semantic landmarks (`role="main"`, `role="region"`),
 *   `aria-live="polite"` status announcements, and accessible `role="alertdialog"` confirmation handoff.
 */

import React, { useRef, useState } from 'react';
import type {
  ActionListItem,
  ActionListPartData,
  ComparisonPartData,
  DashboardPayload,
  MetricCardPartData,
  RenderedDashboardPart,
  StatusBoardPartData,
  TrendPartData,
} from './dashboard-types.js';

export interface MetricCardPartProps {
  readonly heading?: string;
  readonly data: MetricCardPartData;
  readonly compact?: boolean;
}

export function MetricCardPart({
  heading,
  data,
  compact = false,
}: MetricCardPartProps): React.ReactElement {
  const headingId = `ld-metric-${data.metricKey}`;
  const isMonetary =
    !data.metricKey.startsWith('summary_pending') &&
    !data.metricKey.startsWith('summary_blocking') &&
    data.metricKey !== 'summary_as_of_date';
  const displayValue = isMonetary ? `PKR ${data.valuePkr}` : data.valuePkr;

  if (compact) {
    return (
      <div
        className="ld-stat"
        data-part="metric_card"
        data-metric-key={data.metricKey}
        aria-label={`${data.label}: ${displayValue}`}
      >
        <span className="ld-stat-label">{data.label}</span>
        <span className="ld-stat-value">{displayValue}</span>
      </div>
    );
  }

  return (
    <section
      className="ld-card ld-metric-card"
      role="region"
      data-part="metric_card"
      aria-labelledby={headingId}
    >
      <div className="ld-card-top">
        <h2 id={headingId} className="ld-part-title">
          {heading ?? data.label}
        </h2>
        <span className="ld-badge">{data.closeStatus}</span>
      </div>
      <div className="ld-kpi-value">{displayValue}</div>
      {data.secondaryText ? (
        <div className="ld-meta">{data.secondaryText}</div>
      ) : null}
      <div className="ld-meta">
        As of {data.asOfDate}
        {data.citations.length > 0
          ? ` · Basis: ${data.citations.map((c) => c.ruleId).join(', ')}`
          : ''}
      </div>
    </section>
  );
}

export interface StatusBoardPartProps {
  readonly heading: string;
  readonly data: StatusBoardPartData;
  readonly onOpenMonthReview?: (month: string) => void;
}

export function StatusBoardPart({
  heading,
  data,
  onOpenMonthReview,
}: StatusBoardPartProps): React.ReactElement {
  const headingId = 'ld-part-status-board';
  return (
    <section
      className="ld-card"
      role="region"
      data-part="status_board"
      aria-labelledby={headingId}
    >
      <div className="ld-card-top">
        <h2 id={headingId} className="ld-part-title">
          {heading}
        </h2>
        <span className="ld-meta">As of {data.asOfDate}</span>
      </div>
      <div className="ld-table-wrap">
        <table className="ld-table" aria-label={heading}>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Close Status</th>
              <th scope="col">Task State</th>
              <th scope="col">Suspense</th>
              <th scope="col">Blockers</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.month} data-has-activity={String(row.hasActivity)}>
                <td>{row.month}</td>
                <td>
                  <span className="ld-badge">{row.closeStatus}</span>
                </td>
                <td>
                  {row.taskStatus
                    ? `${row.taskStatus}${row.stage ? ` (${row.stage})` : ''}`
                    : row.hasActivity
                      ? 'not_started'
                      : 'no_data'}
                </td>
                <td className="ld-num">{row.pendingSuspenseCount}</td>
                <td className="ld-num">{row.blockingExceptionCount}</td>
                <td>
                  {row.hasActivity && onOpenMonthReview ? (
                    <button
                      type="button"
                      className="ld-btn ld-btn-sm"
                      aria-label={`Open review screen for ${row.month}`}
                      onClick={() => onOpenMonthReview(row.month)}
                    >
                      Review {row.month}
                    </button>
                  ) : (
                    <span className="ld-meta">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export interface ComparisonPartProps {
  readonly heading: string;
  readonly data: ComparisonPartData;
}

export function ComparisonPart({
  heading,
  data,
}: ComparisonPartProps): React.ReactElement {
  const headingId = `ld-part-comparison-${data.comparisonKind}`;
  return (
    <section
      className="ld-card"
      role="region"
      data-part="comparison"
      data-query={data.comparisonKind}
      aria-labelledby={headingId}
    >
      <div className="ld-card-top">
        <h2 id={headingId} className="ld-part-title">
          {heading}
        </h2>
        <span className="ld-meta">
          {data.baselineLabel
            ? `${data.currentLabel} vs ${data.baselineLabel}`
            : data.currentLabel}{' '}
          · As of {data.asOfDate}
        </span>
      </div>
      {data.rows.length === 0 ? (
        <div className="ld-meta">No posted entries recorded for this period.</div>
      ) : (
        <div className="ld-table-wrap">
          <table className="ld-table" aria-label={heading}>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">{data.currentLabel} (PKR)</th>
                {data.baselineLabel ? (
                  <th scope="col">{data.baselineLabel} (PKR)</th>
                ) : null}
                {data.baselineLabel ? (
                  <th scope="col">Change (PKR)</th>
                ) : (
                  <th scope="col">Share</th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td className="ld-num">{row.currentPkr}</td>
                  {data.baselineLabel ? (
                    <td className="ld-num">{row.baselinePkr ?? '0.00'}</td>
                  ) : null}
                  {data.baselineLabel ? (
                    <td className="ld-num">{row.deltaPkr ?? '0.00'}</td>
                  ) : (
                    <td>
                      <div className="ld-bar-cell">
                        <div className="ld-bar-track" aria-hidden="true">
                          <div
                            className="ld-bar-fill"
                            style={{
                              width: `${Math.min(100, Math.max(0, row.sharePct ?? 0))}%`,
                            }}
                          />
                        </div>
                        <span className="ld-num">
                          {(row.sharePct ?? 0).toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.footnote ? (
        <div className="ld-meta" role="note">
          {data.footnote}
        </div>
      ) : null}
    </section>
  );
}

export interface TrendPartProps {
  readonly heading: string;
  readonly data: TrendPartData;
}

export function TrendPart({
  heading,
  data,
}: TrendPartProps): React.ReactElement {
  const headingId = 'ld-part-trend';
  const firstActiveIdx = data.months.findIndex((m) => m.hasActivity);
  const leadingEmptyMonths =
    firstActiveIdx > 0
      ? data.months.slice(0, firstActiveIdx)
      : firstActiveIdx === -1
        ? data.months
        : [];
  const displayedMonths =
    firstActiveIdx > 0
      ? data.months.slice(firstActiveIdx)
      : firstActiveIdx === -1
        ? []
        : data.months;

  const maxMagnitude = Math.max(
    1,
    ...displayedMonths.map((m) =>
      Math.max(
        Math.abs(Number(m.moneyInPkr) || 0),
        Math.abs(Number(m.operatingExpensesPkr) || 0),
      ),
    ),
  );

  return (
    <section
      className="ld-card"
      role="region"
      data-part="trend"
      aria-labelledby={headingId}
    >
      <div className="ld-card-top">
        <h2 id={headingId} className="ld-part-title">
          {heading}
        </h2>
        <span className="ld-meta">6-month window ending {data.asOfDate}</span>
      </div>
      {data.sparseHistoryNotice ? (
        <div className="ld-banner ld-banner-info" role="note">
          {data.sparseHistoryNotice}
        </div>
      ) : null}
      {leadingEmptyMonths.length > 0 ? (
        <div className="ld-meta" role="note" data-collapsed-empty-months={String(leadingEmptyMonths.length)}>
          {leadingEmptyMonths.length} earlier empty{' '}
          {leadingEmptyMonths.length === 1 ? 'month' : 'months'} (
          {leadingEmptyMonths[0]?.month}–
          {leadingEmptyMonths[leadingEmptyMonths.length - 1]?.month}) collapsed —
          no_data recorded.
        </div>
      ) : null}
      {displayedMonths.length === 0 ? (
        <div className="ld-meta">No active months recorded in this 6-month window yet.</div>
      ) : (
        <div className="ld-table-wrap">
          <table className="ld-table" aria-label={heading}>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Status</th>
                <th scope="col">Money In (PKR)</th>
                <th scope="col">Operating Exp (PKR)</th>
                <th scope="col">Net Cash Flow (PKR)</th>
                <th scope="col">Relative Volume</th>
              </tr>
            </thead>
            <tbody>
              {displayedMonths.map((pt) => {
                const pct = pt.hasActivity
                  ? Math.min(
                      100,
                      Math.round(
                        (Math.max(
                          Math.abs(Number(pt.moneyInPkr) || 0),
                          Math.abs(Number(pt.operatingExpensesPkr) || 0),
                        ) /
                          maxMagnitude) *
                          100,
                      ),
                    )
                  : 0;
                return (
                  <tr key={pt.month} data-has-activity={String(pt.hasActivity)}>
                    <td>{pt.month}</td>
                    <td>
                      <span className="ld-badge">{pt.closeStatus}</span>
                    </td>
                    <td className="ld-num">
                      {pt.hasActivity ? pt.moneyInPkr : '—'}
                    </td>
                    <td className="ld-num">
                      {pt.hasActivity ? pt.operatingExpensesPkr : '—'}
                    </td>
                    <td className="ld-num">
                      {pt.hasActivity ? pt.netOperatingCashFlowPkr : '—'}
                    </td>
                    <td>
                      <div className="ld-bar-track" aria-hidden="true">
                        <div className="ld-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export interface ActionListPartProps {
  readonly heading: string;
  readonly data: ActionListPartData;
  readonly busy: boolean;
  readonly onSelectItem?: (item: ActionListItem) => void;
}

export function ActionListPart({
  heading,
  data,
  busy,
  onSelectItem,
}: ActionListPartProps): React.ReactElement {
  const headingId = `ld-part-action-list-${data.listKind}`;
  return (
    <section
      className="ld-card"
      role="region"
      data-part="action_list"
      data-query={data.listKind}
      aria-labelledby={headingId}
    >
      <div className="ld-card-top">
        <h2 id={headingId} className="ld-part-title">
          {heading}
        </h2>
        <span className="ld-meta">
          Showing {data.items.length} of {data.totalCount} · As of {data.asOfDate}
        </span>
      </div>
      {data.truncated ? (
        <div className="ld-banner ld-banner-info" role="note">
          Showing top {data.items.length} of {data.totalCount} items to stay within
          the 32 KB dashboard budget. Open the Step 22 review screen for full
          paginated triage.
        </div>
      ) : null}
      {data.items.length === 0 ? (
        <div className="ld-meta">No open items requiring action for {data.month}.</div>
      ) : (
        <ul className="ld-action-list" aria-label={heading}>
          {data.items.map((item) => (
            <li key={item.itemId} className="ld-action-item">
              <div className="ld-card-top">
                <span className="ld-supplier">{item.title}</span>
                <span className="ld-amount">PKR {item.amountPkr}</span>
              </div>
              <div className="ld-meta">
                {item.date} · {item.flag} · ID: {item.itemId}
              </div>
              <div className="ld-meta">{item.subtitle}</div>
              <div className="ld-meta">{item.ksorReason}</div>
              <div className="ld-controls">
                <button
                  type="button"
                  className="ld-btn ld-btn-primary ld-btn-sm"
                  disabled={busy}
                  aria-label={`Open review screen for ${item.title} (${item.itemId})`}
                  onClick={() => onSelectItem?.(item)}
                >
                  Open in Review Screen
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export interface DashboardScreenViewProps {
  readonly data: DashboardPayload;
  readonly statusMessage: string;
  readonly busy: boolean;
  readonly pendingConfirmation: {
    readonly month: string;
    readonly label: string;
    readonly focusItemId?: string;
  } | null;
  readonly onRequestOpenReview?: (params: {
    readonly month: string;
    readonly label: string;
    readonly focusItemId?: string;
  }) => void;
  readonly onConfirmOpenReview?: () => void;
  readonly onCancelConfirmation?: () => void;
}

/**
 * Pure SSR-safe dashboard view rendering the model's approved layout from server-fetched data.
 */
export function DashboardScreenView({
  data,
  statusMessage,
  busy,
  pendingConfirmation,
  onRequestOpenReview,
  onConfirmOpenReview,
  onCancelConfirmation,
}: DashboardScreenViewProps): React.ReactElement {
  const renderPart = (p: RenderedDashboardPart, idx: number) => {
    const key = `${p.part}:${p.query}:${idx}`;
    switch (p.part) {
      case 'status_board':
        return (
          <StatusBoardPart
            key={key}
            heading={p.heading}
            data={p.data}
            onOpenMonthReview={(m) =>
              onRequestOpenReview?.({
                month: m,
                label: `Monthly close review for ${m}`,
              })
            }
          />
        );
      case 'comparison':
        return <ComparisonPart key={key} heading={p.heading} data={p.data} />;
      case 'trend':
        return <TrendPart key={key} heading={p.heading} data={p.data} />;
      case 'action_list':
        return (
          <ActionListPart
            key={key}
            heading={p.heading}
            data={p.data}
            busy={busy}
            onSelectItem={(item) =>
              onRequestOpenReview?.({
                month: item.linkAction.arguments.month,
                focusItemId: item.linkAction.arguments.focusItemId,
                label: `${item.title} (${item.itemId})`,
              })
            }
          />
        );
      case 'metric_card':
        return <MetricCardPart key={key} heading={p.heading} data={p.data} />;
    }
  };

  return (
    <main
      className="ld-root"
      role="main"
      data-component="ledger-desk-dashboard"
      aria-label={`Ledger Desk Generative Dashboard for ${data.month}`}
    >
      <header className="ld-header">
        <h1>Ledger Desk — Dashboard ({data.month})</h1>
        <span className="ld-meta">
          Role: {data.viewerRole} · As of {data.asOfDate}
          {data.redactedOwnerOnlyLines
            ? ' · Owner-only lines redacted'
            : ''}
        </span>
      </header>

      <div className="ld-banner ld-banner-info" role="note">
        {data.dataBoundaryNotice}
      </div>

      {pendingConfirmation ? (
        <section
          className="ld-banner ld-banner-warn"
          role="alertdialog"
          aria-labelledby="ld-confirm-title"
          aria-describedby="ld-confirm-desc"
        >
          <strong id="ld-confirm-title">Open Step 22 Review Screen?</strong>
          <p id="ld-confirm-desc" className="ld-confirm-desc">
            Call server-checked tool <code>review_open_questions</code> for{' '}
            {pendingConfirmation.label} ({pendingConfirmation.month})?
          </p>
          <div className="ld-controls">
            <button
              type="button"
              className="ld-btn ld-btn-primary ld-btn-sm"
              disabled={busy}
              onClick={onConfirmOpenReview}
            >
              Confirm &amp; Open Review Screen
            </button>
            <button
              type="button"
              className="ld-btn ld-btn-sm"
              disabled={busy}
              onClick={onCancelConfirmation}
            >
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      <div className="ld-parts-stack">
        {data.parts.map((part, idx) => renderPart(part, idx))}
      </div>

      <div
        id="ld-dashboard-live-status"
        className="ld-status-live"
        role="status"
        aria-live="polite"
      >
        {statusMessage}
      </div>
    </main>
  );
}

export interface DashboardScreenProps {
  readonly data: DashboardPayload;
  readonly onOpenReviewScreen: (params: {
    readonly month: string;
    readonly focusItemId?: string;
  }) => Promise<string>;
}

/**
 * Stateful interactive wrapper used inside `ui://ledger-desk/dashboard`.
 */
export function DashboardScreen({
  data,
  onOpenReviewScreen,
}: DashboardScreenProps): React.ReactElement {
  const [statusMessage, setStatusMessage] = useState<string>(
    `Loaded ${data.parts.length} approved dashboard part(s) for ${data.month}.`,
  );
  const [busy, setBusy] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    readonly month: string;
    readonly label: string;
    readonly focusItemId?: string;
  } | null>(null);
  const liveRef = useRef<HTMLDivElement | null>(null);

  const handleConfirm = async () => {
    if (!pendingConfirmation) return;
    const target = pendingConfirmation;
    setBusy(true);
    setStatusMessage(
      `Calling server-checked review_open_questions for ${target.month}...`,
    );
    try {
      const summary = await onOpenReviewScreen({
        month: target.month,
        ...(target.focusItemId ? { focusItemId: target.focusItemId } : {}),
      });
      setPendingConfirmation(null);
      setStatusMessage(summary);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to open review screen.',
      );
    } finally {
      setBusy(false);
      liveRef.current?.focus();
    }
  };

  return (
    <div ref={liveRef} tabIndex={-1}>
      <DashboardScreenView
        data={data}
        statusMessage={statusMessage}
        busy={busy}
        pendingConfirmation={pendingConfirmation}
        onRequestOpenReview={(target) => {
          setPendingConfirmation(target);
          setStatusMessage(
            `Confirmation requested to open review_open_questions for ${target.label}.`,
          );
        }}
        onConfirmOpenReview={handleConfirm}
        onCancelConfirmation={() => {
          setPendingConfirmation(null);
          setStatusMessage('Cancelled opening review screen.');
        }}
      />
    </div>
  );
}
