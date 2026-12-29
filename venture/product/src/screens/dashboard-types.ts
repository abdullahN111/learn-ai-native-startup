/**
 * Shared Runtime-Agnostic Types & Approved Catalogs for Step 38 Generative UI Dashboard.
 *
 * Consumed identically by:
 * - `src/tools/show-dashboard.ts` (server-side validation, Forced-RLS data fetching, plain-text fallback)
 * - `src/screens/DashboardParts.tsx` (5 approved React 19 parts + rebuilt Step 22 status view)
 * - `src/screens/dashboard-app-entry.tsx` (bundled `ui://ledger-desk/dashboard` MCP App client)
 * - `src/mcp/intent-eval.ts` (20-intent eval harness)
 *
 * Zero `cloudflare:workers` or `pg` imports so Node 24 scripts & evals import cleanly.
 */

import type { KsorCitation } from '../ksor/admitted-rules.js';
import type { UntrustedDataEnvelope } from '../tools/untrusted.js';

export const DASHBOARD_RESOURCE_URI = 'ui://ledger-desk/dashboard';
export const DASHBOARD_PAYLOAD_BUDGET_BYTES = 32 * 1024; // 32 KB hard ceiling
export const DASHBOARD_ACTION_LIST_MAX_ITEMS = 10;
export const DASHBOARD_TOP_SUPPLIERS_MAX_ROWS = 10;

export const APPROVED_DASHBOARD_PARTS = [
  'status_board',
  'comparison',
  'trend',
  'action_list',
  'metric_card',
] as const;

export type ApprovedDashboardPart = (typeof APPROVED_DASHBOARD_PARTS)[number];

export const APPROVED_DASHBOARD_QUERIES = [
  'close_status_board',
  'month_over_month_summary',
  'category_spend_comparison',
  'top_suppliers_spend',
  'inflow_channel_comparison',
  'six_month_cashflow_trend',
  'open_suspense_action_list',
  'blocking_exceptions_action_list',
  'kpi_net_operating_cashflow',
  'kpi_pending_suspense_total',
] as const;

export type ApprovedDashboardQuery = (typeof APPROVED_DASHBOARD_QUERIES)[number];

/**
 * Exact 1-to-1 compatibility map: every fixed query binds to exactly one approved part.
 */
export const QUERY_TO_PART_MAP: Readonly<
  Record<ApprovedDashboardQuery, ApprovedDashboardPart>
> = {
  close_status_board: 'status_board',
  month_over_month_summary: 'comparison',
  category_spend_comparison: 'comparison',
  top_suppliers_spend: 'comparison',
  inflow_channel_comparison: 'comparison',
  six_month_cashflow_trend: 'trend',
  open_suspense_action_list: 'action_list',
  blocking_exceptions_action_list: 'action_list',
  kpi_net_operating_cashflow: 'metric_card',
  kpi_pending_suspense_total: 'metric_card',
};

/**
 * Audit Tightening (a): Server-derived headings only.
 * The model NEVER supplies free-text titles, eliminating status-spoofing under prompt injection.
 */
export const QUERY_SERVER_HEADINGS: Readonly<
  Record<ApprovedDashboardQuery, string>
> = {
  close_status_board: 'Monthly Close & Task Status Board',
  month_over_month_summary: 'Month-over-Month Cash Summary',
  category_spend_comparison: 'Operating Spend by Category',
  top_suppliers_spend: 'Top Suppliers (Posted Operating Outflows)',
  inflow_channel_comparison: 'Money In by Payment Channel',
  six_month_cashflow_trend: '6-Month Cash Flow Trend',
  open_suspense_action_list: 'Open Suspense Questions to Resolve',
  blocking_exceptions_action_list: 'Close Blockers & Audit Exceptions',
  kpi_net_operating_cashflow: 'Net Operating Cash Flow',
  kpi_pending_suspense_total: 'Pending Suspense Exposure',
};

export interface DashboardPartCatalogEntry {
  readonly part: ApprovedDashboardPart;
  readonly description: string;
  readonly allowedQueries: readonly ApprovedDashboardQuery[];
}

export const DASHBOARD_PARTS_CATALOG: readonly DashboardPartCatalogEntry[] = [
  {
    part: 'status_board',
    description:
      'Multi-month close status board showing monthly close readiness, pending Suspense counts, blocking exceptions, and live Step 23 MCP Task / workflow job state across the bounded 6-month window.',
    allowedQueries: ['close_status_board'],
  },
  {
    part: 'comparison',
    description:
      'Side-by-side comparison table and proportion bars for month-over-month summaries, operating spend by category, ranked top suppliers (posted operating outflows), and money-in payment channels (counter cash, online/Easypaisa, local delivery COD).',
    allowedQueries: [
      'month_over_month_summary',
      'category_spend_comparison',
      'top_suppliers_spend',
      'inflow_channel_comparison',
    ],
  },
  {
    part: 'trend',
    description:
      'Six-month chronological cash-basis trend chart and table showing Money In, Operating Expenses, and Net Operating Cash Flow across the bounded 6-month window ending at the target month.',
    allowedQueries: ['six_month_cashflow_trend'],
  },
  {
    part: 'action_list',
    description:
      'Prioritized actionable list of open Suspense questions or blocking close exceptions where clicking an item opens the Step 22 interactive review screen via a server-checked review_open_questions tool call.',
    allowedQueries: [
      'open_suspense_action_list',
      'blocking_exceptions_action_list',
    ],
  },
  {
    part: 'metric_card',
    description:
      'Single reconciled headline PKR figure with asOfDate, close status badge, and KSoR rule citation for Net Operating Cash Flow or how much is stuck or held in Pending Suspense exposure. Reserved for explicit KPI-card or visual dashboard requests, multi-part dashboard headers, and Step 22 summary cards — casual one-number chat questions without a visual/card/dashboard cue stay plain text via ask_books or query_monthly_close_summary.',
    allowedQueries: [
      'kpi_net_operating_cashflow',
      'kpi_pending_suspense_total',
    ],
  },
];

export type McpTaskStatus =
  | 'working'
  | 'input_required'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface StatusBoardRow {
  readonly month: string;
  readonly hasActivity: boolean;
  readonly closeStatus: string;
  readonly closePackReleased: boolean;
  readonly taskId?: string;
  readonly taskStatus?: McpTaskStatus;
  readonly stage?: string;
  readonly pendingSuspenseCount: number;
  readonly blockingExceptionCount: number;
  readonly asOfDate: string;
  readonly linkAction?: {
    readonly tool: 'review_open_questions';
    readonly arguments: { readonly month: string };
  };
}

export interface StatusBoardPartData {
  readonly rows: readonly StatusBoardRow[];
  readonly asOfDate: string;
}

export interface ComparisonRow {
  readonly label: string;
  readonly currentPkr: string;
  readonly baselinePkr?: string;
  readonly deltaPkr?: string;
  readonly sharePct?: number;
  readonly entryCount?: number;
}

export interface ComparisonPartData {
  readonly comparisonKind:
    | 'month_over_month_summary'
    | 'category_spend_comparison'
    | 'top_suppliers_spend'
    | 'inflow_channel_comparison';
  readonly currentLabel: string;
  readonly baselineLabel?: string;
  readonly rows: readonly ComparisonRow[];
  readonly footnote?: string;
  readonly asOfDate: string;
  readonly citations: readonly KsorCitation[];
}

export interface TrendMonthPoint {
  readonly month: string;
  readonly hasActivity: boolean;
  readonly moneyInPkr: string;
  readonly operatingExpensesPkr: string;
  readonly netOperatingCashFlowPkr: string;
  readonly closeStatus: string;
}

export interface TrendPartData {
  readonly months: readonly TrendMonthPoint[];
  readonly activeMonthCount: number;
  readonly sparseHistoryNotice?: string;
  readonly asOfDate: string;
  readonly citations: readonly KsorCitation[];
}

export interface ActionListItem {
  readonly itemId: string;
  readonly date: string;
  readonly title: string;
  readonly subtitle: string;
  readonly amountPkr: string;
  readonly flag: string;
  readonly ksorReason: string;
  readonly linkAction: {
    readonly tool: 'review_open_questions';
    readonly arguments: {
      readonly month: string;
      readonly focusItemId: string;
    };
  };
}

export interface ActionListPartData {
  readonly listKind:
    | 'open_suspense_action_list'
    | 'blocking_exceptions_action_list';
  readonly month: string;
  readonly items: readonly ActionListItem[];
  readonly totalCount: number;
  readonly truncated: boolean;
  readonly asOfDate: string;
}

export interface MetricCardPartData {
  readonly metricKey:
    | 'kpi_net_operating_cashflow'
    | 'kpi_pending_suspense_total'
    | 'summary_money_in'
    | 'summary_operating_expenses'
    | 'summary_net_operating_cashflow'
    | 'summary_pending_suspense'
    | 'summary_blocking_exceptions'
    | 'summary_as_of_date';
  readonly label: string;
  readonly valuePkr: string;
  readonly secondaryText?: string;
  readonly asOfDate: string;
  readonly closeStatus: string;
  readonly citations: readonly KsorCitation[];
}

export type RenderedDashboardPart =
  | {
      readonly part: 'status_board';
      readonly query: 'close_status_board';
      readonly heading: string;
      readonly data: StatusBoardPartData;
    }
  | {
      readonly part: 'comparison';
      readonly query:
        | 'month_over_month_summary'
        | 'category_spend_comparison'
        | 'top_suppliers_spend'
        | 'inflow_channel_comparison';
      readonly heading: string;
      readonly data: ComparisonPartData;
    }
  | {
      readonly part: 'trend';
      readonly query: 'six_month_cashflow_trend';
      readonly heading: string;
      readonly data: TrendPartData;
    }
  | {
      readonly part: 'action_list';
      readonly query:
        | 'open_suspense_action_list'
        | 'blocking_exceptions_action_list';
      readonly heading: string;
      readonly data: ActionListPartData;
    }
  | {
      readonly part: 'metric_card';
      readonly query:
        | 'kpi_net_operating_cashflow'
        | 'kpi_pending_suspense_total';
      readonly heading: string;
      readonly data: MetricCardPartData;
    };

export interface DashboardPayload extends UntrustedDataEnvelope {
  readonly month: string;
  readonly compareMonth: string;
  readonly asOfDate: string;
  readonly viewerRole: 'owner' | 'reviewer' | 'viewer';
  readonly redactedOwnerOnlyLines: boolean;
  readonly budgetBytes: number;
  readonly truncated: boolean;
  readonly parts: readonly RenderedDashboardPart[];
  readonly citations: readonly KsorCitation[];
  readonly dsorDecisionId: string;
}
