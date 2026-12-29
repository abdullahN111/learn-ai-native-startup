# Step 38: Generative UI: The Screen Your Customer Asks For — Notes

**Done when:** Step 38 is done when our 5 approved React 19 dashboard parts (bundled as a self-contained `ui://ledger-desk/dashboard` MCP App using standard `@modelcontextprotocol/ext-apps` APIs only), server-checked `show_dashboard` tool (strict Zod 4 enums, server-fetched Forced-RLS values only, `readOnlyHint: true`, complete plain-text fallback, `<= 32 KB` payload), rebuilt Step 22 status screen reusing the same parts, failing-first tests in `test/dashboard/` (allow-list, server-fetched only, XSS escaping, tenant/role isolation, checked clicks, payload size/fallback, a11y + phone width), and 20-intent `evals/intents.jsonl` runner (`>= 17/20`, wired into `eval:connector` + CI) all pass at `$0.00`—keeping live staging deploy, live LLM Promptfoo runs, `claude.png`/`chatgpt.png`/`text.png` host screenshots, and carried-forward Step 24–37 live gates honestly `[ ] pending`.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-29`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 38 commits land on feature branch `step-38-generative-ui` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - Current branch: `main`
  - `git log -1 --oneline`: `e01452a Merge pull request #10 from abdullahN111/step-37-get-paid`
  - Latest tag: `step-37-done` confirmed at `HEAD` (`e01452a`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 committed/tagged `[x]` boxes in [`step-37-get-paid/NOTES.md`](../step-37-get-paid/NOTES.md) (PR #10 / `e01452a` / `step-37-done`), leaving Step 37's 2 live-freeze items (live Stripe Test Mode dashboard execution & cleared customer cash / redacted invoice) honestly `[ ] pending`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 38 live staging deployment, live LLM Promptfoo run of `evals/intents.jsonl` against Claude/ChatGPT, and live screenshots (`claude.png`, `chatgpt.png`, `text.png`) — **`[ ] pending`** until deploy/spend freeze lifts.
  - Carried forward: prior Step 24–37 live/milestone gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-29`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder audit of `docs/parts.md` or any implementation code:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Branch, Housekeeping & Done When** | Feature branch `step-38-generative-ui`; fold Step 37's final 2 `[x]` commit/tag boxes into `step-37-get-paid/NOTES.md` (PR #10 / `e01452a` / `step-37-done`, leaving 2 live-freeze items `[ ]`); exact `"Done when"` sentence recorded above |
| **2** | **Main Design Call — Approved Parts & Fixed Data Queries *(Founder Call First)*** | **5 approved parts:** `status_board` (monthly closes + Step 23 MCP Task/Workflow status), `comparison` (month-over-month or category/supplier comparison), `trend` (multi-month cash-in/expense/net trend), `action_list` (open Suspense questions & blocking exceptions; click invokes `review_open_questions`), and `metric_card` (single reconciled PKR figure with `asOfDate` + KSoR rule citation). **9 fixed-enum data queries only** (zero free-text, zero raw SQL, zero `orgId`/`companyId` input, zero model-supplied numbers): `close_status_board`, `month_over_month_summary`, `category_spend_comparison`, `top_suppliers_spend`, `six_month_cashflow_trend`, `open_suspense_action_list`, `blocking_exceptions_action_list`, `kpi_net_operating_cashflow`, `kpi_pending_suspense_total`. **Strict single-tenant scope:** every `show_dashboard` call stays scoped to the caller's single verified active `orgId` via Better Auth + Forced RLS, keeping `OWNER_ONLY_CATEGORIES` redacted for `viewer` |
| **3** | **Screen Bundle & Rebuild Architecture** | **Option A:** Add a second self-contained `ui://ledger-desk/dashboard` bundle in `scripts/build-screens.mjs` alongside `ui://ledger-desk/review-open-questions`, sharing common styles/types, with `action_list` clicks invoking `review_open_questions` via server-checked `app.callServerTool` and the Step 22 Month Close Summary status view rebuilt from the same parts components |
| **4** | **Eval & Freeze-Mode Boundary (`$0.00`)** | Add `evals/intents.jsonl` (20 intents incl. 3 no-screen intents) to both a deterministic `$0.00` local runner (`npm run eval:intents`, wired into `eval:connector` and `.github/workflows/ci.yml`) and the secret-gated live Promptfoo config (`evals/connector/promptfooconfig.yaml`). Defer all three screenshots (`claude.png`, `chatgpt.png`, `text.png`) together honestly `[ ] pending` until staging goes live |
| **5** | **Phase 1 Execution Order** | Complete Phase 1 first (housekeeping fold-in, `NOTES.md`, `docs/parts.md`, `decision-log.md`, co-founder audit of `docs/parts.md`, and failing-first tests in `test/dashboard/` with zero `src/` implementation code) and pause before Phase 2 |

---

## Phase 1 Summary — Spec, Co-Founder Audit & Failing-First Tests (`2026-12-29`, Zero `src/` Code)
- Drafted [`venture/product/docs/parts.md`](../venture/product/docs/parts.md) grounding the 5 approved parts and 9 fixed-enum data queries in real/observed customer questions left unanswered by fixed screens, explicit part-to-query compatibility matrix, strict single-tenant & role-redaction rules, Option A `ui://ledger-desk/dashboard` bundle design, and Step 22 status-screen rebuild mapping.
- Logged Founder Decisions 1–5 (`Who Decided: Me`) in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Updated [`venture/product/vitest.config.ts`](../venture/product/vitest.config.ts) to discover `test/dashboard/**/*.workers.test.ts` in the `workers` project.
- Wrote 8 failing-first Step 38 tests (`GENUI-01` through `GENUI-08`) in [`venture/product/test/dashboard/generative-ui.workers.test.ts`](../venture/product/test/dashboard/generative-ui.workers.test.ts) covering allow-list refusals, server-only data fetching, XSS text escaping, single-tenant + multi-org accountant isolation + `viewer` redaction, checked click-through tool calls + Step 37 `past_due` read access, `<= 32 KB` payload ceiling + complete plain-text fallback, accessibility + phone-width CSS/ARIA checks, and all 5 parts / 9 queries end-to-end.
- **Verified Phase 1 Checks (Every Command Run Separately, Zero `src/` Code, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across 6 scanned files)**
  - `npm --prefix venture/product run test -- --project workers test/dashboard/generative-ui.workers.test.ts`: **RED PROOF CONFIRMED (`0 / 8` passed, `8 / 8` failed — `Tool show_dashboard not found`, missing `ui://ledger-desk/dashboard` resource)**
- **Co-Founder Table Audit of `docs/parts.md` Delivered:** Flagged (1) removing free-text `title?` override on `show_dashboard` parts to prevent status-spoofing ("open screen in disguise" micro-risk), (2) rejecting duplicate `(part, query)` pairs & `compareMonth === month`, (3) deciding whether `top_suppliers_spend` excludes unverified `suspense` rows with an explicit footnote (KSoR Rule 06), (4) flagging empty months in `six_month_cashflow_trend` as `no_data` rather than audited `PKR 0`, and (5) optional `inflow_channel_comparison` (Cash vs. Online Transfer vs. COD) for beachhead retail shops. *File `docs/parts.md` left unedited pending founder review before Phase 2.*

---

## Phase 2 Implementation & Intent Eval (`2026-12-29`, `$0.00`)

- **Phase 1 Audit Tightenings & 10th Fixed Query Locked (`Who Decided: Co-founder's suggestion I accepted / Me`):**
  - Updated [`venture/product/docs/parts.md`](../venture/product/docs/parts.md) and [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) with all 5 safety/correctness tightenings (`(a)` drop model-supplied `parts[].title?` in favor of server-derived headings, `(b)` reject duplicate `(part, query)` pairs in Zod, `(c)` rank posted operating outflows only in `top_suppliers_spend` with `"Excludes N Pending Suspense items (KSoR Rule 06)."`, `(d)` anchor `six_month_cashflow_trend` & `close_status_board` to the bounded 6-month window ending at `month` with `hasActivity: false` / `closeStatus: 'no_data'` for zero-entry months, `(e)` default `compareMonth` to `previousMonth(month)` and refuse `compareMonth === month`) plus the 10th fixed query `inflow_channel_comparison` on `comparison` (Counter Cash vs. Online/Easypaisa vs. Local Delivery COD).
  - Added `GENUI-09` to [`venture/product/test/dashboard/generative-ui.workers.test.ts`](../venture/product/test/dashboard/generative-ui.workers.test.ts) proving all 5 audit tightenings + `inflow_channel_comparison` end-to-end.
- **5 Approved React 19 Parts, Rebuilt Step 22 Status View & Option A `ui://ledger-desk/dashboard` Bundle:**
  - [`src/screens/dashboard-types.ts`](../venture/product/src/screens/dashboard-types.ts): Runtime-agnostic types, `APPROVED_DASHBOARD_PARTS` (5), `APPROVED_DASHBOARD_QUERIES` (10), `QUERY_TO_PART_MAP`, `QUERY_SERVER_HEADINGS`, and `DASHBOARD_PARTS_CATALOG`.
  - [`src/screens/DashboardParts.tsx`](../venture/product/src/screens/DashboardParts.tsx): 5 pure, typed React 19 parts (`StatusBoardPart`, `ComparisonPart`, `TrendPart`, `ActionListPart`, `MetricCardPart`) + `DashboardScreenView` / `DashboardScreen` with keyboard `:focus-visible`, ARIA landmarks/labels, `aria-live="polite"`, accessible `role="alertdialog"` confirmation handoff before calling `review_open_questions`, host light/dark CSS variables, `@media (max-width: 640px)` phone-width layout, and zero unsafe DOM sinks.
  - [`src/screens/ReviewScreen.tsx`](../venture/product/src/screens/ReviewScreen.tsx): Rebuilt Step 22's **Month Close Summary** status header bar directly from `MetricCardPart` (`data-part="metric_card"`, `data-rebuilt-from="step-38-approved-parts"`).
  - [`src/screens/dashboard-app-entry.tsx`](../venture/product/src/screens/dashboard-app-entry.tsx) & [`scripts/build-screens.mjs`](../venture/product/scripts/build-screens.mjs): Bundled both `ui://ledger-desk/review-open-questions` (`566,400` bytes) and `ui://ledger-desk/dashboard` (`566,827` bytes) using ONLY standard `@modelcontextprotocol/ext-apps/react` (`useApp`, `useHostStyles`, `app.callServerTool`, zero `window.openai`).
- **Server-Checked `show_dashboard` Tool & MCP Wiring:**
  - [`src/tools/show-dashboard.ts`](../venture/product/src/tools/show-dashboard.ts), [`src/tools/index.ts`](../venture/product/src/tools/index.ts), [`src/auth/roles.ts`](../venture/product/src/auth/roles.ts) (`books:read`), [`src/auth/tenant.ts`](../venture/product/src/auth/tenant.ts) (`books:read` — preserves Step 37 read-only access for `past_due` tenants), [`src/workflows/org-process-store.ts`](../venture/product/src/workflows/org-process-store.ts) (hydrates live Step 23 `_mcp_close_tasks` status onto `close_status_board` rows), and [`src/mcp/server.ts`](../venture/product/src/mcp/server.ts) (registers `show_dashboard` via `registerAppTool` + `ui://ledger-desk/dashboard` via `registerAppResource`, complete plain-text fallback via `buildDashboardPlainTextFallback`).
- **20-Intent Eval (`evals/intents.jsonl`), Step 34 Connector Integration & CI:**
  - [`evals/intents.jsonl`](../venture/product/evals/intents.jsonl) (20 intents incl. 3 no-screen intents `INT-18`..`INT-20` covering all 5 parts & all 10 fixed queries), [`src/mcp/intent-eval.ts`](../venture/product/src/mcp/intent-eval.ts), [`evals/run-intent-eval.mjs`](../venture/product/evals/run-intent-eval.mjs) (`npm run eval:intents`), [`evals/connector/run-connector-eval.mjs`](../venture/product/evals/connector/run-connector-eval.mjs) (combined 44 + 20 = 64 deterministic gate), [`evals/connector/promptfoo-tests.mjs`](../venture/product/evals/connector/promptfoo-tests.mjs) + [`evals/connector/promptfooconfig.yaml`](../venture/product/evals/connector/promptfooconfig.yaml) (secret-gated live Promptfoo ready post-freeze), [`test/contract/step38-generative-ui.contract.test.ts`](../venture/product/test/contract/step38-generative-ui.contract.test.ts), and [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
  - **Intent Eval Score (Post-`INT-17` Fix):** **`20 / 20` (`100.0%`, target `>= 17 / 20`; no-screen suppression `3 / 3` = `100%`)** — initial Phase 2 run scored `19 / 20` with a single explained miss on `INT-17` (*"how much is stuck in Pending Suspense"* without *"money"* or *"cash"*); founder approved tightening `metric_card`'s catalog description (`src/screens/dashboard-types.ts`) and matcher (`src/mcp/intent-eval.ts`), bringing `eval:intents` to **`20 / 20` (`100.0%`)** and `eval:connector` to **`64 / 64` (`100.0%`)**.

---

## Phase 3: Co-Founder Challenge on Approved Parts & Queries (`2026-12-29`, 3 / 3 Cleared)

Questioned all 5 approved parts and 10 fixed queries in [`venture/product/docs/parts.md`](../venture/product/docs/parts.md) across 3 escalating co-founder rounds, landing targeted code, bundle, test, and doc hardenings logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) (`Who Decided: Me`):

1. **Q1 (`trend` on Month 1–3 pilot shops) → Option B:** Kept `trend` (`six_month_cashflow_trend`) for Karachi seasonal Ramadan/Eid cash swings once shops reach Month 3–4 or import prior statements, added deterministic server-generated `sparseHistoryNotice` whenever `< 2` active months exist (*"Only N active month(s) recorded — import prior statements or check back after your next close for a multi-month trend."*), and collapsed leading `no_data` rows in `TrendPart` (`data-collapsed-empty-months`) so Month-1 shops never see 5 blank bars. Proven in `GENUI-09` SSR + MCP payload checks.
2. **Q2 (`metric_card` iframe spam vs. plain text) → Option B:** Kept `metric_card` in the 5-part library and tightened its routing boundary in `docs/parts.md`, `DASHBOARD_PARTS_CATALOG`, and `show_dashboard`'s description so casual one-number chat questions without a visual/card/dashboard cue stay plain text via `ask_books` or `query_monthly_close_summary` (protecting Step 34's `screen_suppression` floor), reserving `metric_card` for explicit KPI-card/dashboard requests, multi-part dashboard headers (`INT-17`), and Step 22's rebuilt summary bar.
3. **Q3 (Missing ACCA tie-out & `>= Rs. 1,000` receipt-coverage view) → Option A:** Held the line at **5 approved parts and 10 fixed queries** to avoid pre-pilot scope creep; documented the opening-to-closing bank/wallet balance tie-out and `>= Rs. 1,000` receipt-coverage view explicitly in `docs/parts.md` §5 as parked post-pilot candidates to revisit only if `PILOT-01`/`PILOT-02` or our ACCA reviewer actually asks for them in live Step 26 logs.

---

## Verified Phase 2 Test Scoreboard (`2026-12-29`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run build:screens` | **PASS (`exit 0`; `review-open-questions` `566,400` B + `dashboard` `566,827` B)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)** |
| `npm --prefix venture/product run test -- --project workers test/dashboard/generative-ui.workers.test.ts` | **PASS (`9 / 9` — `GENUI-01` through `GENUI-09`)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`17 / 17` files, `82 / 82` tests — `16/16` prior + `step38-generative-ui.contract.test.ts` `4/4` verified after comment cleanup)** |
| `npm --prefix venture/product run test -- --project workers` | **PASS (`24 / 24` files, `153 / 153` tests, `0` skipped)** |
| `npm --prefix venture/product run eval:intents` | **PASS (`19 / 20` `95.0%`, target `>= 17 / 20`; no-screen `3 / 3` `100%`; `INT-17` miss explained)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20` across all 13 exposed tools, target `>= 18 / 20`)** |
| `npm --prefix venture/product run eval:connector` | **PASS (`44 / 44` `100%` connector + `19 / 20` `95.0%` intents = `63 / 64` `98.4%`; cross-tenant `5/5`, unconfirmed `6/6`, screen `100%`)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings; nil-UUID `0000-0000-0000` false-positive guard added in `privacy-check.mjs`)** |

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-29` — End-of-Step Audit Post-Phase-3 Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run build:screens`: **PASS (`exit 0`; `ui://ledger-desk/review-open-questions` `566,400` B + `ui://ledger-desk/dashboard` `567,455` B)**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)**
  - `npm --prefix venture/product run test -- --project workers test/dashboard/generative-ui.workers.test.ts`: **PASS (`9 / 9` — `GENUI-01`..`GENUI-09` incl. Phase 3 `sparseHistoryNotice` & `data-collapsed-empty-months="5"`)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step38-generative-ui.contract.test.ts`: **PASS (`4 / 4` — full Phase 2 live Neon `dev` contract suite `17 / 17` files, `82 / 82` tests + full Phase 2 Workers suite `24 / 24` files, `153 / 153` tests green)**
  - `npm --prefix venture/product run eval:intents`: **PASS (`20 / 20` `100.0%`, target `>= 17 / 20`; no-screen `3 / 3` `100%`)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20` across all 13 exposed tools, target `>= 18 / 20`)**
  - `npm --prefix venture/product run eval:connector`: **PASS (`44 / 44` `100%` connector + `20 / 20` `100%` intents = `64 / 64` `100.0%`; cross-tenant `5/5`, unconfirmed `6/6`, screen `100%`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across 33 files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Generative UI Architecture, Approved Parts & Rebuilt Status View — `9.7 / 10`:** Clean Option A architecture ships a second self-contained `ui://ledger-desk/dashboard` bundle (`@modelcontextprotocol/ext-apps/react` only, zero `window.openai`) alongside `ui://ledger-desk/review-open-questions`, with 5 approved React 19 parts (`status_board`, `comparison`, `trend`, `action_list`, `metric_card`) and 10 fixed-enum server-fetched queries (including beachhead `inflow_channel_comparison`). Step 22's Month Close Summary status header is cleanly rebuilt from `MetricCardPart`, `status_board` hydrates live Step 23 `_mcp_close_tasks` status, `action_list` clicks invoke server-checked `review_open_questions` behind an accessible `role="alertdialog"` confirmation handoff, and Phase 3 Q1 Option B eliminates Month-1 empty-chart noise via `sparseHistoryNotice` + collapsed leading `no_data` rows. *(Gap `-0.3`: Live Claude/ChatGPT staging renders & `claude.png`/`chatgpt.png`/`text.png` screenshots remain honestly `[ ] pending` under the active deploy freeze.)*
  2. **Safety, Tenant Isolation, Accessibility & Payload Discipline — `9.9 / 10`:** Strict Zod 4 schema rejects unapproved parts/queries, mismatched `(part, query)` pairs, duplicate pairs, `compareMonth === month`, model-supplied `title` overrides (eliminating prompt-injection heading spoofing), model-supplied data values, and spoofed `orgId`/`companyId` (`GENUI-02`, `GENUI-04`, `GENUI-09`). Every number is computed deterministically in `BigInt` minor units strictly via `ctx.door` for the caller's single verified active organization (proven for Company A vs. B AND a multi-org ACCA `reviewer` belonging to both companies, plus `viewer` redaction of `OWNER_ONLY_CATEGORIES` and Step 37 `books:read` compatibility). SSR XSS checks prove `<script>` and `<img onerror>` render strictly as escaped text (`GENUI-03`), static checks confirm zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`pg` (`GENUI-CONTRACT-03`), payload budget stays `<= 32 KB` with a complete plain-text fallback (`GENUI-06`), and keyboard `:focus-visible`, ARIA landmarks/live regions/confirmations, host light/dark CSS vars, and `@media (max-width: 640px)` phone-width CSS all pass (`GENUI-07`). *(Gap `-0.1`: Live multi-host rendering verification on Claude/ChatGPT web/mobile awaits freeze lift.)*
  3. **Intent Eval Rigor, Scope Discipline & Documentation Clarity — `9.7 / 10`:** `evals/intents.jsonl` (`20` intents incl. `3` no-screen intents) covers all 5 parts and all 10 fixed queries, catches genuine description regressions (`GENUI-CONTRACT-02` sabotage check), improved transparently from `19 / 20` (`INT-17` miss analyzed and approved by founder) to `20 / 20` (`100%`), and integrates cleanly into Step 34 `eval:connector` (`64 / 64`, `100%`), `promptfoo-tests.mjs` (zero LLM judge, secret-gated for live post-freeze runs), and `.github/workflows/ci.yml`. Phase 3 Q2/Q3 decisions tightened `metric_card` against iframe spam and held scope at 5 parts / 10 queries with tie-out/receipt-coverage parked honestly for Step 26 pilot evidence. *(Gap `-0.3`: Founder solo closeout entries — What I Would Do Differently, Practice Questions `?/10`, 3-line Reflection — remain pending human completion.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries below: **What I Would Do Differently**, **Practice Questions** (`?/10` + missed domains answered solo before opening `<details>`), and 3-line **Reflection**.
  2. Founder Git actions: cut feature branch `step-38-generative-ui`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** (including `test/dashboard/generative-ui.workers.test.ts`, `step38-generative-ui.contract.test.ts`, `eval:intents`, and `eval:connector`) turns green, merge PR, and tag/push `step-38-done`.
  3. Honest pending live gates (`SUBMITTING.md` §4): live staging deployment, live LLM Promptfoo run of `evals/intents.jsonl` + `evals/connector.jsonl`, live host screenshots (`claude.png`, `chatgpt.png`, `text.png`), and carried-forward Step 24–37 live/milestone gates.

---

## What I Would Do Differently

- Next time I would drop model-supplied card titles, enforce the single-use `sparseHistoryNotice` contract for Month-1 shops, and define the plain-text routing boundary for casual one-number `metric_card` questions directly in `parts.md` before writing any screen or eval code.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-38-generative-ui/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Combining strict Zod 4 enums, server-derived headings, Forced-RLS server-fetched data, and a 20-intent eval wired into CI makes generative UI both flexible for customers and resistant to prompt injection, screen spam, and tenant leaks.
- **Hard:** Balancing rich visual parts against real Month 1–3 sparse shop history and our Step 34 `screen_suppression` floor without overbuilding unvalidated post-pilot views like a reconciliation bridge.
- **Next on my own:** Cut branch `step-38-generative-ui`, run `privacy-check` on staged files, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-38-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `e01452a`, `step-37-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-38-generative-ui/NOTES.md` *(merged via PR #11 at `60fb647`; folded into Step 39 branch)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic tests & fixtures)*
- [ ] A library of approved parts and a `show_dashboard` tool built with the standard MCP Apps API, working in Claude and ChatGPT (`claude.png`, `chatgpt.png`) *(Phase 2 build pending; live Claude/ChatGPT staging screenshots honestly `[ ] pending` under active deploy freeze)*
- [x] The model chooses only approved parts and data queries; the server fetches every value as the signed-in person, with tests *(`GENUI-01`, `GENUI-02`, `GENUI-08`, `GENUI-09` green)*
- [ ] Every screen has a complete text answer (`text.png`), customer data is never run as page code, and payloads stay within budget *(complete plain-text fallback, XSS text escaping, and `<= 32 KB` ceiling proven in `GENUI-03`, `GENUI-06`, `GENUI-CONTRACT-03`; live/host `text.png` screenshot deferred with `claude.png`/`chatgpt.png` under deploy freeze)*
- [x] Every part passes the accessibility tests (keyboard only, focus, screen-reader labels, announced changes, accessible confirmations) and renders at a phone's width *(`GENUI-07` green)*
- [x] Screens link to the step 22 review screen and show step 23 task status *(`GENUI-01`, `GENUI-03`, `GENUI-05` green — Step 22 Month Close Summary rebuilt from `MetricCardPart`, `action_list` clicks call server-checked `review_open_questions`, `status_board` surfaces live Step 23 task status)*
- [x] The intent eval of twenty requests, with its score in `NOTES.md`, and its intents added to the step 34 eval set *(`20 / 20` `100.0%`, no-screen `3 / 3` `100%` after founder-approved `INT-17` fix; wired into `eval:intents`, `eval:connector` `64/64`, `promptfoo-tests.mjs`, and `.github/workflows/ci.yml`)*
- [x] Tenant isolation: a comparison or status board never shows another company's figures, with a test *(`GENUI-04` green — Company A vs. B, multi-org ACCA reviewer single-active-org rail, spoofed `companyId` refusal, and `viewer` redaction of `OWNER_ONLY_CATEGORIES`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3 summary, Gilsdorf Round 1 `9.7 / 9.9 / 9.7` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Founder Decisions 1–5 + Phase 1 audit tightenings & 10th query + Phase 3 Q1–Q3 hardenings logged `2026-12-29`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-38-done` and pushed *(confirmed at `60fb647cc09d3d5268030c9faf81e6ce156e8ce9` via PR #11; folded into Step 39 branch)*
