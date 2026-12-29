/**
 * Tool: show_dashboard (Step 38 Generative UI MCP App Tool).
 *
 * - Linked to `ui://ledger-desk/dashboard` via `@modelcontextprotocol/ext-apps`.
 * - Accepts ONLY a layout of 1–5 approved part names + fixed-enum data queries
 *   (strict Zod 4 schema: zero free-text titles, zero raw SQL, zero orgId/companyId,
 *   zero model-supplied numbers, zero duplicate (part, query) pairs, compareMonth !== month).
 * - Fetches EVERY value strictly on the server via `ctx.door` for the caller's single
 *   verified active organization (`orgId` from Better Auth + Forced RLS), keeping
 *   `OWNER_ONLY_CATEGORIES` redacted for `viewer`.
 * - Enforces hard 32 KB UTF-8 JSON payload ceiling and returns a complete plain-text fallback.
 * - Read-only (`readOnlyHint: true`, `books:read`): remains accessible for `past_due` tenants
 *   under Step 37's read-vs-write split while linked mutating actions stay blocked.
 * - Calls ONLY `ctx.door` (zero direct `pg` or vendor imports).
 */

import { z } from 'zod';
import { normalizeOrganizationRole } from '../auth/roles.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import { formatExactMinorUnits, PKR_MINOR_50000 } from '../dsor/money.js';
import type { ClosePeriodRecord, LedgerEntryRecord } from '../dsor/types.js';
import { citeKsorRules } from '../ksor/admitted-rules.js';
import {
  APPROVED_DASHBOARD_PARTS,
  APPROVED_DASHBOARD_QUERIES,
  DASHBOARD_ACTION_LIST_MAX_ITEMS,
  DASHBOARD_PAYLOAD_BUDGET_BYTES,
  DASHBOARD_TOP_SUPPLIERS_MAX_ROWS,
  QUERY_SERVER_HEADINGS,
  QUERY_TO_PART_MAP,
  type ActionListItem,
  type ApprovedDashboardQuery,
  type ComparisonRow,
  type DashboardPayload,
  type McpTaskStatus,
  type RenderedDashboardPart,
  type StatusBoardRow,
  type TrendMonthPoint,
} from '../screens/dashboard-types.js';
import { OWNER_ONLY_CATEGORIES } from './ask-books.js';
import { createUntrustedEnvelope, wrapUntrustedTextSummary } from './untrusted.js';
import type { SliceAToolDefinition } from './types.js';

const MonthRegex = /^\d{4}-(?:0[1-9]|1[0-2])$/;

const DashboardPartRequestSchema = z
  .object({
    part: z.enum(APPROVED_DASHBOARD_PARTS),
    query: z.enum(APPROVED_DASHBOARD_QUERIES),
  })
  .strict();

export const ShowDashboardInputSchema = z
  .object({
    month: z
      .string()
      .regex(
        MonthRegex,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-11').",
      )
      .default('2026-11'),
    compareMonth: z
      .string()
      .regex(
        MonthRegex,
        "Invalid compareMonth format. Pass compareMonth as YYYY-MM (for example, '2026-10').",
      )
      .optional(),
    parts: z.array(DashboardPartRequestSchema).min(1).max(5),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.compareMonth && val.compareMonth === val.month) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['compareMonth'],
        message: 'compareMonth must be a different month from month.',
      });
    }

    const seen = new Set<string>();
    for (let i = 0; i < val.parts.length; i++) {
      const item = val.parts[i]!;
      const expectedPart = QUERY_TO_PART_MAP[item.query];
      if (expectedPart !== item.part) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parts', i, 'query'],
          message: `Query "${item.query}" is only allowed on approved part "${expectedPart}", not "${item.part}".`,
        });
      }
      const pairKey = `${item.part}:${item.query}`;
      if (seen.has(pairKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parts', i],
          message: `Duplicate dashboard part/query pair "${pairKey}" is not allowed.`,
        });
      }
      seen.add(pairKey);
    }
  });

export function previousMonth(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  let year = Number(yStr);
  let month = Number(mStr) - 1;
  if (month <= 0) {
    year -= 1;
    month = 12;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function buildSixMonthWindow(endMonth: string): readonly string[] {
  const result: string[] = [];
  let cursor = endMonth;
  for (let i = 0; i < 6; i++) {
    result.unshift(cursor);
    cursor = previousMonth(cursor);
  }
  return result;
}

function mapStageToTaskStatus(stage: string): McpTaskStatus {
  if (stage === 'approved') return 'completed';
  if (stage === 'awaiting_owner' || stage === 'awaiting_acca') {
    return 'input_required';
  }
  if (
    stage === 'needs_revision' ||
    stage === 'blocked_missing_pages' ||
    stage === 'blocked_materiality'
  ) {
    return 'failed';
  }
  if (stage === 'halted' || stage === 'cancelled') return 'cancelled';
  return 'working';
}

function clipText(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return `${value.slice(0, Math.max(0, maxLen - 3))}...`;
}

interface MonthComputation {
  readonly month: string;
  readonly hasActivity: boolean;
  readonly closePeriod: ClosePeriodRecord | null;
  readonly closeStatus: string;
  readonly moneyInMinor: bigint;
  readonly counterCashMinor: bigint;
  readonly onlineTransferMinor: bigint;
  readonly localDeliveryCodMinor: bigint;
  readonly opexMinor: bigint;
  readonly nonOpMinor: bigint;
  readonly pendingSuspenseMinor: bigint;
  readonly pendingSuspenseEntries: readonly LedgerEntryRecord[];
  readonly blockingExceptionCount: number;
  readonly categoryOutflowsMinor: Readonly<Record<string, bigint>>;
  readonly postedEntries: readonly LedgerEntryRecord[];
  readonly allVisibleEntries: readonly LedgerEntryRecord[];
}

function computeMonthTotals(
  month: string,
  entries: readonly LedgerEntryRecord[],
  closePeriod: ClosePeriodRecord | null,
  isViewer: boolean,
): MonthComputation {
  let counterCashMinor = 0n;
  let onlineTransferMinor = 0n;
  let localDeliveryCodMinor = 0n;
  let opexMinor = 0n;
  let nonOpMinor = 0n;
  let pendingSuspenseMinor = 0n;
  let blockingExceptionCount = 0;

  if (
    closePeriod?.status === 'blocked_missing_pages' ||
    closePeriod?.status === 'blocked_materiality' ||
    closePeriod?.status === 'needs_revision'
  ) {
    blockingExceptionCount += 1;
  }

  const categoryOutflowsMinor: Record<string, bigint> = {
    supplier_stock_packaging: 0n,
    delivery_rider_fee: 0n,
    shop_ops: 0n,
    ...(isViewer ? {} : { cash_wages: 0n, owner_drawing_personal: 0n }),
    own_account_raast_transfer: 0n,
  };

  const pendingSuspenseEntries: LedgerEntryRecord[] = [];
  const postedEntries: LedgerEntryRecord[] = [];
  const allVisibleEntries: LedgerEntryRecord[] = [];

  for (const e of entries) {
    if (isViewer && OWNER_ONLY_CATEGORIES.has(e.category)) {
      continue;
    }
    allVisibleEntries.push(e);

    if (e.status === 'excluded_duplicate') {
      continue;
    }

    if (e.status === 'suspense') {
      if (e.suspenseFlag !== 'owner_answered') {
        pendingSuspenseEntries.push(e);
        pendingSuspenseMinor += e.amountMinor;
      }
      continue;
    }

    if (
      e.status === 'awaiting_approval' ||
      e.status === 'flagged_reviewer' ||
      e.amountMinor > PKR_MINOR_50000
    ) {
      blockingExceptionCount += 1;
    }

    postedEntries.push(e);

    if (e.direction === 'in') {
      if (e.category === 'online_transfer') {
        onlineTransferMinor += e.amountMinor;
      } else if (e.category === 'local_delivery_cod') {
        localDeliveryCodMinor += e.amountMinor;
      } else {
        counterCashMinor += e.amountMinor;
      }
    } else {
      if (e.category in categoryOutflowsMinor) {
        categoryOutflowsMinor[e.category] =
          (categoryOutflowsMinor[e.category] ?? 0n) + e.amountMinor;
      }
      if (
        e.category === 'supplier_stock_packaging' ||
        e.category === 'delivery_rider_fee' ||
        e.category === 'shop_ops' ||
        (e.category === 'cash_wages' && !isViewer)
      ) {
        opexMinor += e.amountMinor;
      } else if (
        (e.category === 'owner_drawing_personal' && !isViewer) ||
        e.category === 'own_account_raast_transfer'
      ) {
        nonOpMinor += e.amountMinor;
      }
    }
  }

  const hasActivity = entries.length > 0 || Boolean(closePeriod);
  const closeStatus = hasActivity ? (closePeriod?.status ?? 'open') : 'no_data';

  return {
    month,
    hasActivity,
    closePeriod,
    closeStatus,
    moneyInMinor: counterCashMinor + onlineTransferMinor + localDeliveryCodMinor,
    counterCashMinor,
    onlineTransferMinor,
    localDeliveryCodMinor,
    opexMinor,
    nonOpMinor,
    pendingSuspenseMinor,
    pendingSuspenseEntries,
    blockingExceptionCount,
    categoryOutflowsMinor,
    postedEntries,
    allVisibleEntries,
  };
}

function formatSharePct(partMinor: bigint, totalMinor: bigint): number {
  if (totalMinor <= 0n || partMinor <= 0n) return 0;
  return Number(((Number(partMinor) / Number(totalMinor)) * 100).toFixed(1));
}

function formatSignedMinorDelta(currentMinor: bigint, baselineMinor: bigint): string {
  const diff = currentMinor - baselineMinor;
  if (diff > 0n) return `+${formatExactMinorUnits(diff)}`;
  return formatExactMinorUnits(diff);
}

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  supplier_stock_packaging: 'Supplier Stock & Packaging',
  delivery_rider_fee: 'Delivery & Rider Fees',
  shop_ops: 'Shop Operations',
  cash_wages: 'Staff Cash Wages',
  owner_drawing_personal: "Owner's Drawings (Non-Operating)",
  own_account_raast_transfer: 'Own-Account Raast Transfer (Non-Operating)',
};

/**
 * Enforces the hard 32 KB UTF-8 JSON payload ceiling deterministically.
 */
export function enforceDashboardPayloadBudget(
  payload: DashboardPayload,
): DashboardPayload {
  const encoder = new TextEncoder();
  const byteSize = (obj: unknown) => encoder.encode(JSON.stringify(obj)).length;

  if (byteSize(payload) <= DASHBOARD_PAYLOAD_BUDGET_BYTES) {
    return payload;
  }

  // Pass 1: clip long customer strings gently while keeping exact PKR values & IDs intact
  let parts: RenderedDashboardPart[] = payload.parts.map((p) => {
    if (p.part === 'action_list') {
      return {
        ...p,
        data: {
          ...p.data,
          items: p.data.items.map((item) => ({
            ...item,
            title: clipText(item.title, 72),
            subtitle: clipText(item.subtitle, 120),
            ksorReason: clipText(item.ksorReason, 100),
          })),
        },
      };
    }
    if (p.part === 'comparison') {
      return {
        ...p,
        data: {
          ...p.data,
          rows: p.data.rows.map((r) => ({
            ...r,
            label: clipText(r.label, 72),
          })),
        },
      };
    }
    return p;
  });

  let candidate: DashboardPayload = {
    ...payload,
    parts,
    truncated: true,
  };
  if (byteSize(candidate) <= DASHBOARD_PAYLOAD_BUDGET_BYTES) {
    return candidate;
  }

  // Pass 2: trim action_list items until strictly <= 32 KB
  let trimmed = true;
  while (trimmed && byteSize(candidate) > DASHBOARD_PAYLOAD_BUDGET_BYTES) {
    trimmed = false;
    parts = parts.map((p) => {
      if (p.part === 'action_list' && p.data.items.length > 1) {
        trimmed = true;
        return {
          ...p,
          data: {
            ...p.data,
            items: p.data.items.slice(0, p.data.items.length - 1),
            truncated: true,
          },
        };
      }
      return p;
    });
    candidate = {
      ...payload,
      parts,
      truncated: true,
    };
  }

  return candidate;
}

/**
 * Hydrates real Step 23 `_mcp_close_tasks` task statuses from `OrgProcessStoreDO`
 * onto any `close_status_board` part rows.
 */
export function hydrateDashboardTaskStatuses(
  payload: DashboardPayload,
  lookupTask: (month: string) => {
    readonly taskId: string;
    readonly status: McpTaskStatus;
    readonly stage: string;
  } | null,
): DashboardPayload {
  const hydratedParts = payload.parts.map((p): RenderedDashboardPart => {
    if (p.part !== 'status_board') return p;
    const rows = p.data.rows.map((row): StatusBoardRow => {
      const task = lookupTask(row.month);
      if (!task) return row;
      return {
        ...row,
        hasActivity: true,
        closeStatus:
          row.closeStatus === 'no_data' ? task.stage : row.closeStatus,
        taskId: task.taskId,
        taskStatus: task.status,
        stage: task.stage,
      };
    });
    return {
      ...p,
      data: {
        ...p.data,
        rows,
      },
    };
  });

  return enforceDashboardPayloadBudget({
    ...payload,
    parts: hydratedParts,
  });
}

/**
 * Builds the complete plain-text fallback behind `show_dashboard` so text-only AI apps
 * and users receive every figure, status, citation, and follow-up command without UI.
 */
export function buildDashboardPlainTextFallback(
  payload: DashboardPayload,
): string {
  const lines: string[] = [
    `Ledger Desk Dashboard — ${payload.month} (as of ${payload.asOfDate}, role: ${payload.viewerRole})`,
  ];

  if (payload.redactedOwnerOnlyLines) {
    lines.push(
      'Note: Owner-only lines (staff cash wages and personal drawings) are redacted for the viewer role.',
    );
  }

  for (const part of payload.parts) {
    lines.push(`\n## ${part.heading} [${part.part} / ${part.query}]`);
    switch (part.part) {
      case 'status_board':
        for (const r of part.data.rows) {
          const taskText = r.taskStatus
            ? `task=${r.taskStatus} (${r.stage ?? r.closeStatus})`
            : r.hasActivity
              ? 'task=not_started'
              : 'no_data';
          lines.push(
            `- ${r.month}: status=${r.closeStatus}, ${taskText}, suspense=${r.pendingSuspenseCount}, blockers=${r.blockingExceptionCount}`,
          );
        }
        break;
      case 'comparison':
        if (part.data.rows.length === 0) {
          lines.push('- No posted entries recorded for this period.');
        } else {
          for (const r of part.data.rows) {
            if (part.data.baselineLabel) {
              lines.push(
                `- ${r.label}: ${part.data.currentLabel} PKR ${r.currentPkr} vs ${part.data.baselineLabel} PKR ${r.baselinePkr ?? '0.00'} (delta ${r.deltaPkr ?? '0.00'})`,
              );
            } else {
              lines.push(
                `- ${r.label}: PKR ${r.currentPkr} (${(r.sharePct ?? 0).toFixed(1)}%)`,
              );
            }
          }
        }
        if (part.data.footnote) {
          lines.push(`  Note: ${part.data.footnote}`);
        }
        break;
      case 'trend':
        if (part.data.sparseHistoryNotice) {
          lines.push(`  Note: ${part.data.sparseHistoryNotice}`);
        }
        for (const pt of part.data.months) {
          if (!pt.hasActivity) {
            lines.push(`- ${pt.month}: no_data`);
          } else {
            lines.push(
              `- ${pt.month} (${pt.closeStatus}): Money In PKR ${pt.moneyInPkr} | Operating Expenses PKR ${pt.operatingExpensesPkr} | Net Operating Cash Flow PKR ${pt.netOperatingCashFlowPkr}`,
            );
          }
        }
        break;
      case 'action_list':
        if (part.data.items.length === 0) {
          lines.push(`- No open items requiring action for ${part.data.month}.`);
        } else {
          for (const item of part.data.items) {
            lines.push(
              `- [${item.itemId}] ${item.date} | ${item.title} | PKR ${item.amountPkr} | flag=${item.flag} | ${item.subtitle}`,
            );
          }
          if (part.data.truncated) {
            lines.push(
              `  (Showing ${part.data.items.length} of ${part.data.totalCount} items; call review_open_questions for full paginated list.)`,
            );
          }
        }
        break;
      case 'metric_card':
        lines.push(
          `- ${part.data.label}: PKR ${part.data.valuePkr} (${part.data.closeStatus}, as of ${part.data.asOfDate})${part.data.secondaryText ? ` — ${part.data.secondaryText}` : ''}`,
        );
        break;
    }
  }

  lines.push(
    `\nText-only next step: call review_open_questions (month="${payload.month}") or record_owner_answer / approve_or_reject_close to act on open items.`,
  );

  return wrapUntrustedTextSummary(lines.join('\n'));
}

export const showDashboardTool: SliceAToolDefinition<
  typeof ShowDashboardInputSchema,
  DashboardPayload
> = {
  name: 'show_dashboard',
  description:
    'Compose an interactive Generative UI dashboard screen from 5 approved parts (status_board, comparison, trend, action_list, metric_card) backed by 10 server-fetched fixed data queries (close_status_board, month_over_month_summary, category_spend_comparison, top_suppliers_spend, inflow_channel_comparison, six_month_cashflow_trend, open_suspense_action_list, blocking_exceptions_action_list, kpi_net_operating_cashflow, kpi_pending_suspense_total), with a complete plain-text fallback. Use when the customer asks for a visual dashboard, status board, trend chart, supplier/category/inflow-channel breakdown, multi-part overview, or explicit headline KPI card screen (use metric_card for explicit KPI-card/dashboard requests and multi-part dashboard headers). Do NOT use for casual one-number chat questions without a visual/card/dashboard cue (use ask_books), plain-text single-month status checks without a dashboard (use query_monthly_close_summary), plain-text Suspense or exception lists (use list_open_questions or list_exceptions), answering or approving Suspense items directly (use review_open_questions, record_owner_answer, or approve_or_reject_close), recording expenses (use record_expense), starting/polling/halting workflows (use start_close, get_job_status, or halt_close), or searching policy documents (use search_documents).',
  inputSchema: ShowDashboardInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    const targetMonth = input.month;
    const baselineMonth = input.compareMonth ?? previousMonth(targetMonth);
    const normalizedRole =
      normalizeOrganizationRole(ctx.caller.claimedRole) ?? 'viewer';
    const isViewer = normalizedRole === 'viewer';

    const queryCmd = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:show_dashboard:${targetMonth}`,
      payload: {
        month: targetMonth,
        compareMonth: baselineMonth,
        parts: input.parts,
        kind: 'show_dashboard',
      },
    });

    // Determine exact bounded set of months needed for the requested fixed queries
    const requestedQueries = new Set<ApprovedDashboardQuery>(
      input.parts.map((p) => p.query),
    );
    const monthsToFetch = new Set<string>([targetMonth]);
    if (requestedQueries.has('month_over_month_summary')) {
      monthsToFetch.add(baselineMonth);
    }
    if (
      requestedQueries.has('close_status_board') ||
      requestedQueries.has('six_month_cashflow_trend')
    ) {
      for (const m of buildSixMonthWindow(targetMonth)) {
        monthsToFetch.add(m);
      }
    }

    const monthDataMap = new Map<string, MonthComputation>();
    await Promise.all(
      Array.from(monthsToFetch).map(async (m) => {
        const [entries, closePeriod] = await Promise.all([
          ctx.door.port.listEntries(ctx.caller.orgId, m),
          ctx.door.port.getClosePeriod(ctx.caller.orgId, m),
        ]);
        monthDataMap.set(m, computeMonthTotals(m, entries, closePeriod, isViewer));
      }),
    );

    const current = monthDataMap.get(targetMonth)!;
    const asOfDate = endOfMonthIsoDate(targetMonth);
    const ksorBaseCitations = citeKsorRules([1, 5, 6, 7, 10, 20]);
    const sixMonths = buildSixMonthWindow(targetMonth);

    const renderedParts: RenderedDashboardPart[] = [];

    for (const req of input.parts) {
      const heading = QUERY_SERVER_HEADINGS[req.query];

      switch (req.query) {
        case 'close_status_board': {
          const rows: StatusBoardRow[] = sixMonths.map((m) => {
            const md = monthDataMap.get(m)!;
            const hasCloseTask = Boolean(md.closePeriod);
            return {
              month: m,
              hasActivity: md.hasActivity,
              closeStatus: md.closeStatus,
              closePackReleased: md.closePeriod?.closePackReleased ?? false,
              ...(hasCloseTask
                ? {
                    taskId: `company:${ctx.caller.orgId}:close:${m}`,
                    taskStatus: mapStageToTaskStatus(md.closePeriod!.status),
                    stage: md.closePeriod!.status,
                  }
                : {}),
              pendingSuspenseCount: md.pendingSuspenseEntries.length,
              blockingExceptionCount: md.blockingExceptionCount,
              asOfDate: endOfMonthIsoDate(m),
              ...(md.hasActivity
                ? {
                    linkAction: {
                      tool: 'review_open_questions' as const,
                      arguments: { month: m },
                    },
                  }
                : {}),
            };
          });
          renderedParts.push({
            part: 'status_board',
            query: 'close_status_board',
            heading,
            data: { rows, asOfDate },
          });
          break;
        }

        case 'month_over_month_summary': {
          const base = monthDataMap.get(baselineMonth)!;
          const curNet = current.moneyInMinor - current.opexMinor;
          const baseNet = base.moneyInMinor - base.opexMinor;
          const rows: ComparisonRow[] = [
            {
              label: 'Money In',
              currentPkr: formatExactMinorUnits(current.moneyInMinor),
              baselinePkr: formatExactMinorUnits(base.moneyInMinor),
              deltaPkr: formatSignedMinorDelta(
                current.moneyInMinor,
                base.moneyInMinor,
              ),
            },
            {
              label: 'Operating Expenses',
              currentPkr: formatExactMinorUnits(current.opexMinor),
              baselinePkr: formatExactMinorUnits(base.opexMinor),
              deltaPkr: formatSignedMinorDelta(current.opexMinor, base.opexMinor),
            },
            {
              label: 'Net Operating Cash Flow',
              currentPkr: formatExactMinorUnits(curNet),
              baselinePkr: formatExactMinorUnits(baseNet),
              deltaPkr: formatSignedMinorDelta(curNet, baseNet),
            },
            {
              label: 'Non-Operating Outflows',
              currentPkr: formatExactMinorUnits(current.nonOpMinor),
              baselinePkr: formatExactMinorUnits(base.nonOpMinor),
              deltaPkr: formatSignedMinorDelta(
                current.nonOpMinor,
                base.nonOpMinor,
              ),
            },
            {
              label: 'Pending Suspense',
              currentPkr: formatExactMinorUnits(current.pendingSuspenseMinor),
              baselinePkr: formatExactMinorUnits(base.pendingSuspenseMinor),
              deltaPkr: formatSignedMinorDelta(
                current.pendingSuspenseMinor,
                base.pendingSuspenseMinor,
              ),
            },
          ];
          renderedParts.push({
            part: 'comparison',
            query: 'month_over_month_summary',
            heading,
            data: {
              comparisonKind: 'month_over_month_summary',
              currentLabel: targetMonth,
              baselineLabel: baselineMonth,
              rows,
              ...(isViewer
                ? {
                    footnote:
                      'Owner-only lines (staff cash wages and personal drawings) are redacted for the viewer role.',
                  }
                : {}),
              asOfDate,
              citations: citeKsorRules([1, 5, 10]),
            },
          });
          break;
        }

        case 'category_spend_comparison': {
          const allowedCategories = isViewer
            ? ['supplier_stock_packaging', 'delivery_rider_fee', 'shop_ops']
            : [
                'supplier_stock_packaging',
                'delivery_rider_fee',
                'shop_ops',
                'cash_wages',
                'owner_drawing_personal',
                'own_account_raast_transfer',
              ];
          const totalMinor = allowedCategories.reduce(
            (acc, cat) => acc + (current.categoryOutflowsMinor[cat] ?? 0n),
            0n,
          );
          const rows: ComparisonRow[] = allowedCategories
            .map((cat) => {
              const minor = current.categoryOutflowsMinor[cat] ?? 0n;
              return {
                label: CATEGORY_LABELS[cat] ?? cat,
                currentPkr: formatExactMinorUnits(minor),
                sharePct: formatSharePct(minor, totalMinor),
              };
            })
            .filter((r) => r.currentPkr !== '0.00' || totalMinor === 0n);

          renderedParts.push({
            part: 'comparison',
            query: 'category_spend_comparison',
            heading,
            data: {
              comparisonKind: 'category_spend_comparison',
              currentLabel: targetMonth,
              rows,
              ...(isViewer
                ? {
                    footnote:
                      'Owner-only categories (staff cash wages and personal drawings) are omitted for the viewer role.',
                  }
                : {}),
              asOfDate,
              citations: citeKsorRules([1, 5, 14]),
            },
          });
          break;
        }

        case 'top_suppliers_spend': {
          // Audit Tightening (c): Posted operating outflows ONLY (excludes excluded_duplicate,
          // suspense, non-operating outflows, and viewer-redacted OWNER_ONLY_CATEGORIES).
          const operatingCategories = new Set<string>(
            isViewer
              ? ['supplier_stock_packaging', 'delivery_rider_fee', 'shop_ops']
              : [
                  'supplier_stock_packaging',
                  'delivery_rider_fee',
                  'shop_ops',
                  'cash_wages',
                ],
          );

          const bySupplier = new Map<
            string,
            { label: string; minor: bigint; count: number }
          >();
          let totalPostedOpexMinor = 0n;

          for (const e of current.postedEntries) {
            if (e.direction !== 'out') continue;
            if (!operatingCategories.has(e.category)) continue;
            const key = e.supplier.trim().toLowerCase();
            const existing = bySupplier.get(key);
            if (existing) {
              existing.minor += e.amountMinor;
              existing.count += 1;
            } else {
              bySupplier.set(key, {
                label: e.supplier.trim() || 'Unnamed Supplier',
                minor: e.amountMinor,
                count: 1,
              });
            }
            totalPostedOpexMinor += e.amountMinor;
          }

          const sorted = Array.from(bySupplier.values()).sort((a, b) =>
            b.minor > a.minor ? 1 : b.minor < a.minor ? -1 : 0,
          );
          const top = sorted.slice(0, DASHBOARD_TOP_SUPPLIERS_MAX_ROWS);
          const overflow = sorted.slice(DASHBOARD_TOP_SUPPLIERS_MAX_ROWS);

          const rows: ComparisonRow[] = top.map((s) => ({
            label: s.label,
            currentPkr: formatExactMinorUnits(s.minor),
            sharePct: formatSharePct(s.minor, totalPostedOpexMinor),
            entryCount: s.count,
          }));

          if (overflow.length > 0) {
            const overflowMinor = overflow.reduce((a, b) => a + b.minor, 0n);
            const overflowCount = overflow.reduce((a, b) => a + b.count, 0);
            rows.push({
              label: `Other suppliers (${overflow.length})`,
              currentPkr: formatExactMinorUnits(overflowMinor),
              sharePct: formatSharePct(overflowMinor, totalPostedOpexMinor),
              entryCount: overflowCount,
            });
          }

          renderedParts.push({
            part: 'comparison',
            query: 'top_suppliers_spend',
            heading,
            data: {
              comparisonKind: 'top_suppliers_spend',
              currentLabel: targetMonth,
              rows,
              footnote: `Excludes ${current.pendingSuspenseEntries.length} Pending Suspense items (KSoR Rule 06).`,
              asOfDate,
              citations: citeKsorRules([5, 6, 10]),
            },
          });
          break;
        }

        case 'inflow_channel_comparison': {
          // 10th Fixed Query: Counter Cash vs. Online / Easypaisa vs. Local Delivery COD
          const totalIn = current.moneyInMinor;
          const rows: ComparisonRow[] = [
            {
              label: 'Counter Cash',
              currentPkr: formatExactMinorUnits(current.counterCashMinor),
              sharePct: formatSharePct(current.counterCashMinor, totalIn),
            },
            {
              label: 'Online / Easypaisa',
              currentPkr: formatExactMinorUnits(current.onlineTransferMinor),
              sharePct: formatSharePct(current.onlineTransferMinor, totalIn),
            },
            {
              label: 'Local Delivery COD',
              currentPkr: formatExactMinorUnits(current.localDeliveryCodMinor),
              sharePct: formatSharePct(current.localDeliveryCodMinor, totalIn),
            },
          ];

          renderedParts.push({
            part: 'comparison',
            query: 'inflow_channel_comparison',
            heading,
            data: {
              comparisonKind: 'inflow_channel_comparison',
              currentLabel: targetMonth,
              rows,
              asOfDate,
              citations: citeKsorRules([1, 5, 10]),
            },
          });
          break;
        }

        case 'six_month_cashflow_trend': {
          const months: TrendMonthPoint[] = sixMonths.map((m) => {
            const md = monthDataMap.get(m)!;
            const netMinor = md.moneyInMinor - md.opexMinor;
            return {
              month: m,
              hasActivity: md.hasActivity,
              moneyInPkr: formatExactMinorUnits(md.moneyInMinor),
              operatingExpensesPkr: formatExactMinorUnits(md.opexMinor),
              netOperatingCashFlowPkr: formatExactMinorUnits(netMinor),
              closeStatus: md.closeStatus,
            };
          });
          const activeMonthCount = months.filter((m) => m.hasActivity).length;
          const sparseHistoryNotice =
            activeMonthCount < 2
              ? `Only ${activeMonthCount} active ${activeMonthCount === 1 ? 'month' : 'months'} recorded — import prior statements or check back after your next close for a multi-month trend.`
              : undefined;
          renderedParts.push({
            part: 'trend',
            query: 'six_month_cashflow_trend',
            heading,
            data: {
              months,
              activeMonthCount,
              ...(sparseHistoryNotice ? { sparseHistoryNotice } : {}),
              asOfDate,
              citations: citeKsorRules([1, 5, 10]),
            },
          });
          break;
        }

        case 'open_suspense_action_list': {
          const allItems: ActionListItem[] = current.pendingSuspenseEntries.map(
            (e) => ({
              itemId: e.entryId,
              date: e.date,
              title: e.supplier,
              subtitle: e.note,
              amountPkr: e.amountPkr,
              flag: e.suspenseFlag ?? 'unclassified_suspense',
              ksorReason:
                e.suspenseFlag === 'receipt_missing'
                  ? 'KSoR Rule 07: missing receipt stays in Suspense until clarified.'
                  : 'KSoR Rule 06: unresolved item stays in Suspense and is never auto-expensed.',
              linkAction: {
                tool: 'review_open_questions',
                arguments: {
                  month: targetMonth,
                  focusItemId: e.entryId,
                },
              },
            }),
          );
          const items = allItems.slice(0, DASHBOARD_ACTION_LIST_MAX_ITEMS);
          renderedParts.push({
            part: 'action_list',
            query: 'open_suspense_action_list',
            heading,
            data: {
              listKind: 'open_suspense_action_list',
              month: targetMonth,
              items,
              totalCount: allItems.length,
              truncated: allItems.length > items.length,
              asOfDate,
            },
          });
          break;
        }

        case 'blocking_exceptions_action_list': {
          const allItems: ActionListItem[] = [];
          if (current.closePeriod?.status === 'blocked_missing_pages') {
            allItems.push({
              itemId: `exc_pages_${current.closePeriod.closeId}`,
              date: asOfDate,
              title: 'Missing Statement Pages / Continuity Gap',
              subtitle:
                'Statement running balance continuity check failed (KSoR Rule 10 Check 3).',
              amountPkr: '0.00',
              flag: 'blocked_missing_pages',
              ksorReason: 'KSoR Rule 10: complete statement pages required before sign-off.',
              linkAction: {
                tool: 'review_open_questions',
                arguments: {
                  month: targetMonth,
                  focusItemId: `exc_pages_${current.closePeriod.closeId}`,
                },
              },
            });
          } else if (current.closePeriod?.status === 'blocked_materiality') {
            allItems.push({
              itemId: `exc_mat_${current.closePeriod.closeId}`,
              date: asOfDate,
              title: 'Materiality Cap Exceeded',
              subtitle:
                'Unexplained item exceeds min Rs. 50,000 or 5% of monthly expenses.',
              amountPkr: '0.00',
              flag: 'blocked_materiality',
              ksorReason: 'KSoR Rule 10: ACCA human:expert review required.',
              linkAction: {
                tool: 'review_open_questions',
                arguments: {
                  month: targetMonth,
                  focusItemId: `exc_mat_${current.closePeriod.closeId}`,
                },
              },
            });
          } else if (current.closePeriod?.status === 'needs_revision') {
            allItems.push({
              itemId: `exc_rev_${current.closePeriod.closeId}`,
              date: asOfDate,
              title: 'ACCA Reviewer Requested Revision',
              subtitle:
                current.closePeriod.reviewerNote ?? 'See reviewer note.',
              amountPkr: '0.00',
              flag: 'needs_revision',
              ksorReason: 'KSoR Rule 10: close returned for revision.',
              linkAction: {
                tool: 'review_open_questions',
                arguments: {
                  month: targetMonth,
                  focusItemId: `exc_rev_${current.closePeriod.closeId}`,
                },
              },
            });
          }

          for (const e of current.allVisibleEntries) {
            if (e.status === 'excluded_duplicate') {
              allItems.push({
                itemId: e.entryId,
                date: e.date,
                title: e.supplier,
                subtitle: `Excluded duplicate entry: ${e.note}`,
                amountPkr: e.amountPkr,
                flag: 'excluded_duplicate',
                ksorReason: 'KSoR Rule 10: matched duplicate excluded from totals.',
                linkAction: {
                  tool: 'review_open_questions',
                  arguments: { month: targetMonth, focusItemId: e.entryId },
                },
              });
            } else if (
              e.status === 'awaiting_approval' ||
              (e.status !== 'suspense' && e.amountMinor > PKR_MINOR_50000)
            ) {
              allItems.push({
                itemId: e.entryId,
                date: e.date,
                title: e.supplier,
                subtitle: `Exceeds Rs. 50,000 materiality threshold: ${e.note}`,
                amountPkr: e.amountPkr,
                flag: 'materiality_approval_required',
                ksorReason: 'KSoR Rule 10: awaits ACCA reviewer approval.',
                linkAction: {
                  tool: 'review_open_questions',
                  arguments: { month: targetMonth, focusItemId: e.entryId },
                },
              });
            } else if (e.status === 'flagged_reviewer') {
              allItems.push({
                itemId: e.entryId,
                date: e.date,
                title: e.supplier,
                subtitle: `Flagged non-P&L item (${e.category}): ${e.note}`,
                amountPkr: e.amountPkr,
                flag: 'reviewer_flagged_non_pnl',
                ksorReason: 'KSoR Rule 20: requires ACCA reviewer check.',
                linkAction: {
                  tool: 'review_open_questions',
                  arguments: { month: targetMonth, focusItemId: e.entryId },
                },
              });
            }
          }

          const items = allItems.slice(0, DASHBOARD_ACTION_LIST_MAX_ITEMS);
          renderedParts.push({
            part: 'action_list',
            query: 'blocking_exceptions_action_list',
            heading,
            data: {
              listKind: 'blocking_exceptions_action_list',
              month: targetMonth,
              items,
              totalCount: allItems.length,
              truncated: allItems.length > items.length,
              asOfDate,
            },
          });
          break;
        }

        case 'kpi_net_operating_cashflow': {
          const netMinor = current.moneyInMinor - current.opexMinor;
          renderedParts.push({
            part: 'metric_card',
            query: 'kpi_net_operating_cashflow',
            heading,
            data: {
              metricKey: 'kpi_net_operating_cashflow',
              label: 'Net Operating Cash Flow',
              valuePkr: formatExactMinorUnits(netMinor),
              secondaryText: `Money In PKR ${formatExactMinorUnits(current.moneyInMinor)} minus Operating Expenses PKR ${formatExactMinorUnits(current.opexMinor)}${isViewer ? ' (owner-only lines redacted)' : ''}`,
              asOfDate,
              closeStatus: current.closeStatus,
              citations: citeKsorRules([1, 5, 10]),
            },
          });
          break;
        }

        case 'kpi_pending_suspense_total': {
          const count = current.pendingSuspenseEntries.length;
          renderedParts.push({
            part: 'metric_card',
            query: 'kpi_pending_suspense_total',
            heading,
            data: {
              metricKey: 'kpi_pending_suspense_total',
              label: 'Pending Suspense Exposure',
              valuePkr: formatExactMinorUnits(current.pendingSuspenseMinor),
              secondaryText:
                count === 0
                  ? 'Pending: 0 open Suspense items'
                  : `Pending ${count} ${count === 1 ? 'Answer' : 'Answers'} Before Final Sign-Off (Held in Suspense)`,
              asOfDate,
              closeStatus: current.closeStatus,
              citations: citeKsorRules([6, 7]),
            },
          });
          break;
        }
      }
    }

    const basePayload: DashboardPayload = {
      ...createUntrustedEnvelope(),
      month: targetMonth,
      compareMonth: baselineMonth,
      asOfDate,
      viewerRole: normalizedRole,
      redactedOwnerOnlyLines: isViewer,
      budgetBytes: DASHBOARD_PAYLOAD_BUDGET_BYTES,
      truncated: false,
      parts: renderedParts,
      citations: ksorBaseCitations,
      dsorDecisionId: queryCmd.decisionId,
    };

    return enforceDashboardPayloadBudget(basePayload);
  },
};
