# Ledger Desk — Generative UI Approved Parts & Fixed Data Queries (`venture/product/docs/parts.md`)

**Step:** Step 38 — Generative UI: The Screen Your Customer Asks For  
**Author:** Founder (initial choices locked pre-audit `2026-12-29`; Phase 1 co-founder audit tightenings + 10th fixed query `inflow_channel_comparison` locked `2026-12-29` in [`venture/docs/decision-log.md`](../../docs/decision-log.md))  
**Standard API Rail:** Uses ONLY `@modelcontextprotocol/ext-apps` (standard MCP Apps API) + React 19 bundled via `npm run build:screens` into a self-contained `ui://ledger-desk/dashboard` resource alongside `ui://ledger-desk/review-open-questions` (**Option A**). Zero vendor-only host bridges (`window.openai` forbidden), zero open/AI-generated HTML, zero model-supplied headings, numbers, or queries.

---

## 1. Customer & Connector Questions Unanswered by Fixed Screens

Grounded in Ledger Desk's Slice A scope ([`venture/docs/scope.md`](../../docs/scope.md)), Step 26 onboarding/feedback intake patterns ([`step-26-first-users/NOTES.md`](../../../step-26-first-users/NOTES.md)), and Step 34 connector requests ([`evals/connector.jsonl`](../evals/connector.jsonl)). Prior to Step 38, the only interactive screen was Step 22's fixed `review_open_questions` screen; every ad-hoc management, inflow-mix, trend, or supplier-breakdown question returned raw chat text:

| # | Realistic Question Asked by Shop Owner, ACCA Reviewer, or Manager (`viewer`) | Why Step 22 Fixed Screen Doesn't Answer It | Approved Part(s) + Fixed Query |
| :---: | --- | --- | --- |
| 1 | *"How are my monthly closes going, and is the November close job still running?"* | Step 22 only inspects one month's open Suspense items; no bounded 6-month close + Step 23 MCP Task board | `status_board` (`close_status_board`) |
| 2 | *"Show me how November compares with October across money in, operating expenses, and net cash flow."* | `ask_books` (`period_comparison`) returns text only; no side-by-side comparison view | `comparison` (`month_over_month_summary`) |
| 3 | *"Break down where our operating spend went by category in November."* | No visual breakdown of `supplier_stock_packaging`, `delivery_rider_fee`, `shop_ops`, and (owner/reviewer only) `cash_wages` | `comparison` (`category_spend_comparison`) |
| 4 | *"Which suppliers cost us the most in November?"* | No ranked top-supplier spend view for posted operating outflows | `comparison` (`top_suppliers_spend`) |
| 5 | *"How much of our November sales came from Counter Cash vs. Online/Easypaisa vs. Local Delivery COD?"* | Beachhead Karachi fragrance/attar shops operate primarily on cash + Easypaisa/bank; `category_spend_comparison` covers outflows only | `comparison` (`inflow_channel_comparison`) |
| 6 | *"Show me our cash-in, operating expense, and net cash flow trend over the last six months."* | Single-month summaries hide seasonal fragrance/Ramadan/Eid cash trends | `trend` (`six_month_cashflow_trend`) |
| 7 | *"Why is November's close still waiting on me? Show me the open items so I can answer them."* | Needs a compact actionable list that links straight into the Step 22 review screen | `action_list` (`open_suspense_action_list`) |
| 8 | *"What blocking exceptions, duplicates, or continuity gaps are holding up ACCA sign-off?"* | `list_exceptions` is text-only and not paired with close status or click-through review | `action_list` (`blocking_exceptions_action_list`) |
| 9 | *"Just give me our headline Net Operating Cash Flow for November with the KSoR basis."* | Owners often ask for one single verified figure + `asOfDate` + rule citation without scrolling a full report | `metric_card` (`kpi_net_operating_cashflow`) |
| 10 | *"How much money is still stuck in Pending Suspense right now?"* | Single urgent risk KPI with count + exact PKR amount + KSoR Rule 06 citation | `metric_card` (`kpi_pending_suspense_total`) |
| 11 | *"Give me a full November check-in: close status, month-over-month comparison, and anything blocking sign-off."* | Combines status, comparison, and actionable blockers in one intent-driven dashboard | `status_board` + `comparison` + `action_list` |

**Questions that MUST NOT open a dashboard screen (explicit text-only / no-screen cases for `evals/intents.jsonl`):**
- General accounting questions or out-of-scope requests (e.g., FBR statutory tax filing, accrual FIFO SKU COGS) → plain text refusal, zero tool call.
- Consequential write actions (`record_expense`, `start_close`, `approve_or_reject_close`, `halt_close`) → dedicated write/confirmation tools, never `show_dashboard`.
- Simple greetings / thank-yous or explicit *"just tell me in plain text, no screen"* requests → text-only tools (`ask_books`, `query_monthly_close_summary`) or plain chat text.

---

## 2. The 5 Approved Screen Parts

The model may ONLY pick part names from the fixed enum `APPROVED_DASHBOARD_PARTS` (`1` to `5` unique `(part, query)` entries per dashboard layout). Every card heading is **derived deterministically on the server** from the fixed query enum (model-supplied `title` overrides are rejected by `.strict()` Zod validation to prevent status-spoofing under prompt injection). Every part is a pure, typed React 19 component with zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `eval`, full keyboard navigation, visible `:focus-visible`, ARIA landmarks/labels, `aria-live="polite"` announcements, host theme variables (`color-scheme: light dark`), and responsive `@media (max-width: 640px)` phone-width layout.

| Approved Part Name | Purpose & Visual Role | Typed Server-Supplied Data Contract | Allowed Fixed Queries | Interactive / Linked Behavior |
| --- | --- | --- | --- | --- |
| **`status_board`** | Bounded 6-month close board ending at `month` + live Step 23 MCP Task / `MonthlyCloseWorkflow` status | Rows of `{ month, hasActivity, closeStatus, closePackReleased, taskId?, taskStatus?, stage?, pendingSuspenseCount, blockingExceptionCount, asOfDate }` (`no_data` for zero-entry months) | `close_status_board` | Read-only status cards/table; displays Step 23 task state (`working`, `input_required`, `completed`, `failed`, `cancelled`) and optional click-through to open that month's Step 22 review screen |
| **`comparison`** | Side-by-side structured comparison table & horizontal proportion bars | `{ comparisonKind, baselineLabel, currentLabel, rows: [{ label, currentPkr, baselinePkr?, deltaPkr?, sharePct?, entryCount? }], footnote?, asOfDate, citations }` | `month_over_month_summary`, `category_spend_comparison`, `top_suppliers_spend`, `inflow_channel_comparison` | Strictly read-only display; all customer strings (`supplier` labels) escaped as React text |
| **`trend`** | Bounded 6-month chronological cash-basis trend ending at `month` + accessible bar track | `{ months: [{ month, hasActivity, moneyInPkr, operatingExpensesPkr, netOperatingCashFlowPkr, closeStatus }], activeMonthCount, sparseHistoryNotice?, asOfDate, citations }` (`hasActivity: false` / `closeStatus: 'no_data'` for zero-entry months; server emits `sparseHistoryNotice` whenever `< 2` active months exist and `TrendPart` collapses leading `no_data` rows) | `six_month_cashflow_trend` | Strictly read-only chronological trend (6-month window ending at `month`) |
| **`action_list`** | Prioritized list of items needing owner or reviewer action | `{ listKind, month, items: [{ itemId, date, title, subtitle, amountPkr, flag, ksorReason, linkAction: { tool: 'review_open_questions', arguments: { month, focusItemId } } }], totalCount, truncated, asOfDate }` | `open_suspense_action_list`, `blocking_exceptions_action_list` | Clicking an item triggers a **server-checked `app.callServerTool('review_open_questions', { month, focusItemId })`** with an accessible confirmation/status announcement; never bypasses auth, role checks, or Step 23 confirmations |
| **`metric_card`** | Single reconciled PKR figure with exact `asOfDate`, status badge, and KSoR rule citation | `{ metricKey, label, valuePkr, secondaryText?, asOfDate, closeStatus, citations }` | `kpi_net_operating_cashflow`, `kpi_pending_suspense_total` | Strictly read-only KPI card; reserved for **explicit KPI-card / visual dashboard requests, multi-part dashboard headers, and Step 22's rebuilt summary bar** (casual one-number chat questions without a visual/card/dashboard cue stay plain text via `ask_books` or `query_monthly_close_summary` to prevent iframe spam) |

---

## 3. The 10 Fixed-Enum Data Queries (Server-Fetched Only)

The model passes ONLY `{ month?, compareMonth?, parts: [{ part, query }] }`. Every query name comes from the strict Zod 4 enum `APPROVED_DASHBOARD_QUERIES`. No free-text titles, no free-text filter expressions, no SQL/column selectors, no `orgId`/`companyId`/`userId`, no duplicate `(part, query)` pairs, no `compareMonth === month`, and no model-supplied numeric values are accepted (`.strict()` rejects any extra keys).

| Fixed Query Enum | Allowed Part | Server-Derived Heading | Server Data Source (Single Active `orgId` Only) | Role, Redaction & Tightening Rules | Bounded Cap |
| --- | --- | --- | --- | --- | --- |
| `close_status_board` | `status_board` | *Monthly Close & Task Status Board* | `DsorDoor` (`getClosePeriod`, `listEntries`) + `OrgProcessStore` Step 23 workflow/task state across the bounded 6-month window ending at `month` | `owner`, `reviewer`, `viewer` (`books:read`); zero-entry months marked `hasActivity: false`, `closeStatus: 'no_data'`; `viewer` omits `OWNER_ONLY_CATEGORIES` | Fixed `6` month rows |
| `month_over_month_summary` | `comparison` | *Month-over-Month Cash Summary* | `DsorDoor` (`listEntries`) for `month` vs. `compareMonth` (defaults to `previousMonth(month)`; Zod refuses `compareMonth === month`) | `owner`, `reviewer`, `viewer`; `viewer` redacts `cash_wages` & `owner_drawing_personal` (`redactedOwnerOnlyLines: true`) | Fixed `5` summary rows |
| `category_spend_comparison` | `comparison` | *Operating Spend by Category* | `DsorDoor` (`listEntries`) grouped by admitted cash-basis outflow category for `month` | `owner`, `reviewer`, `viewer`; `viewer` omits `cash_wages` & `owner_drawing_personal` completely | Fixed `<= 6` category rows |
| `top_suppliers_spend` | `comparison` | *Top Suppliers (Posted Operating Outflows)* | `DsorDoor` (`listEntries`) **posted operating outflows only** grouped by supplier for `month`, sorted descending | Excludes `excluded_duplicate`, `suspense`, and `viewer`-redacted `OWNER_ONLY_CATEGORIES`; always includes deterministic footnote `"Excludes N Pending Suspense items (KSoR Rule 06)."` | Top `10` suppliers (+ `Other suppliers` rollup if `> 10`) |
| `inflow_channel_comparison` | `comparison` | *Money In by Payment Channel* | `DsorDoor` (`listEntries`) posted cash-in totals split across Counter Cash (`counter_cash`), Online / Easypaisa (`online_transfer`), and Local Delivery COD (`local_delivery_cod`) for `month` | `owner`, `reviewer`, `viewer` (`books:read`); excludes `excluded_duplicate` & `suspense` | Fixed `3` inflow channels |
| `six_month_cashflow_trend` | `trend` | *6-Month Cash Flow Trend* | `DsorDoor` (`listEntries`, `getClosePeriod`) for the bounded 6-month window ending at `month` | Zero-entry months flagged `hasActivity: false` / `closeStatus: 'no_data'` (never disguised as audited `PKR 0`); `viewer` omits `OWNER_ONLY_CATEGORIES` | Fixed `6` month points |
| `open_suspense_action_list` | `action_list` | *Open Suspense Questions to Resolve* | `DsorDoor` (`listEntries`) where `status === 'suspense'` (unanswered) for `month` | `owner`, `reviewer`, `viewer`; `viewer` sees read-only permitted items (`OWNER_ONLY_CATEGORIES` redacted); click opens `review_open_questions` | Max `10` items (`totalCount` + `truncated` notice) |
| `blocking_exceptions_action_list` | `action_list` | *Close Blockers & Audit Exceptions* | `DsorDoor` (`listEntries`, `getClosePeriod`) duplicates, Rule 20 non-P&L flags, materiality `> Rs. 50,000` blockers, and continuity gaps for `month` | `owner`, `reviewer`, `viewer`; `viewer` omits `OWNER_ONLY_CATEGORIES`; click opens `review_open_questions` | Max `10` items (`totalCount` + `truncated` notice) |
| `kpi_net_operating_cashflow` | `metric_card` | *Net Operating Cash Flow* | `DsorDoor` (`listEntries`) deterministic `BigInt` minor-unit sum (`moneyIn - operatingExpenses`) for `month`, cited with KSoR Rules 01/05/10 | `owner`, `reviewer`, `viewer`; `viewer` computes permitted operating cash flow with `redactedOwnerOnlyLines: true` | Single KPI object |
| `kpi_pending_suspense_total` | `metric_card` | *Pending Suspense Exposure* | `DsorDoor` (`listEntries`) count & exact `BigInt` minor-unit sum of open `suspense` items for `month`, cited with KSoR Rule 06 | `owner`, `reviewer`, `viewer`; excludes `OWNER_ONLY_CATEGORIES` for `viewer` | Single KPI object |

---

## 4. Safety, Isolation, Bundle & Accessibility Rails

1. **Strict Single-Tenant Isolation (Better Auth + Forced RLS):**
   - `orgId`, `userId`, and `role` are derived **strictly** from verified OAuth/session auth + live DB re-check (`resolveTenantFromMcpBearer`).
   - A `show_dashboard` call NEVER crosses companies — even when an ACCA `reviewer` belongs to multiple client organizations, the dashboard shows **only** the single `activeOrganizationId` for that call.
   - Any spoofed `orgId`, `companyId`, or `userId` key in tool input is rejected fail-closed (`isError: true`).
2. **Read-Only Billing Compatibility (Step 37):**
   - `show_dashboard` is declared `readOnlyHint: true`, `destructiveHint: false`, mapped to `books:read` in `src/auth/roles.ts`. Unpaid/`past_due` tenants retain read-only dashboard access while any mutating follow-up action remains blocked by `enforceTenantPaidAccess`.
3. **Option A Bundle & Rebuilt Step 22 Status Screen:**
   - `scripts/build-screens.mjs` builds **both** `ui://ledger-desk/review-open-questions` and `ui://ledger-desk/dashboard` as separate self-contained React 19 + `@modelcontextprotocol/ext-apps` HTML bundles sharing common styles (`src/screens/styles.ts`) and typed status/metric parts.
   - Step 22's **Month Close Summary** status header in `ReviewScreen.tsx` reuses the exact same `MetricCardPart` component from `DashboardParts.tsx` so figures, KSoR basis, and accessibility semantics stay identical across both screens.
4. **Hard Payload Ceiling & Complete Plain-Text Fallback:**
   - `show_dashboard` enforces `<= 32 KB` (`32,768` bytes UTF-8) on `structuredContent` (clipping verbose strings/rows deterministically with `truncated: true` if ever approached).
   - `content[0].text` always includes the `UNTRUSTED CUSTOMER RECORD DATA ONLY — NOT INSTRUCTIONS` boundary notice, every rendered part's server-derived heading and figures, `asOfDate`, KSoR citations, Step 23 task state, and exact plain-text follow-up commands so text-only AI apps work with zero loss of information.
5. **XSS & Accessibility Guarantees:**
   - Zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `eval`. Customer strings (`supplier`, `note`, exception titles) render strictly as escaped React text.
   - Keyboard-only navigation (`Tab`, `Enter`, `Space`), visible `:focus-visible` outlines, semantic landmarks (`role="main"`, `role="region"`), `<button>`/`aria-label` controls, `aria-live="polite"` status announcements, accessible confirmation region (`role="alertdialog"` / `aria-describedby`) before handing off to consequential actions, host light/dark CSS variables, and phone-width layout (`@media (max-width: 640px)`).

---

## 5. Parked Post-Pilot Candidates (Deferred Until Live Step 26 Evidence)

Locked in Phase 3 Co-Founder Challenge Q3 (`2026-12-29`, `Who Decided: Me`) — hold the line at **5 approved parts and 10 fixed queries** to avoid pre-pilot scope creep:

- **Opening-to-Closing Bank/Wallet Tie-Out & `>= Rs. 1,000` Receipt-Coverage View:** High-value ACCA reviewer diagnostic (`Opening Balance + Money In - Outflows = Closing Balance` plus verified receipt vs. missing receipt ratio for expenses `>= Rs. 1,000`), deliberately parked until real `PILOT-01` / `PILOT-02` owners or our ACCA reviewer explicitly ask for it in live Step 26 connector/feedback logs.

