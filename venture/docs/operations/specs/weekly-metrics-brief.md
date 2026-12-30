# Feature Spec: Scheduled Weekly Metrics Brief (`SPEC-042`)

*Completed using [`venture/docs/operations/spec-template.md`](../spec-template.md) BEFORE writing any `venture/product/src/operations/` code (satisfies Step 42 checklist: "one feature this week went through the template").*

---

## Header
- **Feature ID & Name:** `SPEC-042 — Scheduled Monday Weekly Metrics Brief`
- **Author & Approver:** Founder (`Me`) · **Date:** `2026-12-30` · **Decision Log Link:** [`venture/docs/decision-log.md`](../../decision-log.md) (`Step 42 Phase 1 Founder Decisions`)
- **Faces Touched:** `[x] Standalone Worker / HTTP API` · `[ ] MCP Connector / App` · `[x] Scheduled Cron / Workflow` · `[x] Internal Ops Only`

## 1. Problem & User Evidence (`scope.md` §3 4-Gate Evidence Rule)
- **Problem:** Checking close SLA adherence, open Suspense exceptions, unit costs, contribution margin, and channel funnel/CAC currently requires manually running separate scripts and reading multiple Markdown docs. Without an automated Monday brief, the founder remains the manual reporting bottleneck and risks missing silent cost or exception spikes.
- **Evidence Gate Check:**
  1. **Mandatory Operational Rail (Step 42 Launch Exit Test):** Required by Step 42 ("operations that run without the founder") and `founder-audit.md` to eliminate recurring weekly reporting assembly without waiting on manual founder prompts.
  2. **Governance & KSoR Rail:** Read-only reporting over existing `usage` rows, contribution calculations (`reports/contribution.ts`), and funnel math (`src/channel/funnel.ts`); touches zero KSoR accounting rules and never alters customer books or approvals.
  3. **Unit-Economics Cap:** `$0.00` marginal LLM spend (100% deterministic TypeScript); removes ~30–45 min/week of manual founder metrics assembly and surfaces ACCA review-minute (`> 35 min`) and AI-cost (`> PKR 380.60/close`) breaches automatically.
  4. **Core-First Architecture Fit:** Single shared module in `venture/product/src/operations/weekly-brief.ts` invoked by the Cloudflare Cron Trigger (`"0 3 * * 1"`), owner-authenticated `/api/v1/operations/weekly-brief*`, and `PLATFORM_ADMIN_SECRET`-gated `/api/v1/admin/operations/weekly-brief/cron-run`.

## 2. Outcome & "Done When" Sentence
- **Done when:** Every Monday at `08:00 PKT` (`"0 3 * * 1"` UTC) — and on deterministic test runs — the Worker generates and persists one replay-safe, zero-PII, one-page Weekly Metrics Brief per tenant (combining Forced-RLS `usage` metrics, Step 36 contribution figures, Step 41 funnel/CAC, week-over-week biggest mover, and threshold alerts) with all contract, Neon Forced-RLS, and Workers runtime tests passing at `$0.00`.

## 3. Inputs, Outputs, Approvals & Explicit Refusals (Lesson 33.2)
- **Inputs (Zod 4 `.strict()` schema):**
  - `isoWeek` (`YYYY-Www`, e.g. `2027-W01`), `generatedAt` (ISO timestamp), `datasetLabel` (`SYNTHETIC` or `LIVE`),
  - `operations`: `shopsScheduled`, `shopsClosedOnTime`, `openExceptionsCount`, `acceptedJobs`, `correctedJobs`, `avgCostPerClosePkr`, `avgAccaReviewMinutes`,
  - `economics`: `revenuePkr`, `totalDirectCostPkr`, `contribution1Pkr`, `contribution1MarginPct`, `contribution2Pkr`,
  - `funnel`: `channel`, `firstContact`, `replied`, `callBooked`, `pilotStarted`, `paying`, `cacPkr` (`number | null`), `ltvToCacRatio` (`number | null`),
  - optional `previousWeek` metrics snapshot for deterministic week-over-week delta & biggest-mover calculation.
  - **Identity & Tenant Source:** `orgId` and `role` come strictly from verified Better Auth session + DB membership re-check on `/api/v1/operations/weekly-brief*`, or from `PLATFORM_ADMIN_SECRET` audited service identity on `/api/v1/admin/operations/weekly-brief/cron-run` and `scheduled()` — never from untrusted client body or spoofed `x-org-id`.
- **Outputs:** Structured `WeeklyMetricsBrief` JSON (`briefId`, `orgId`, `isoWeek`, `datasetLabel`, `summary`, `biggestMover`, `alerts`, `markdown`, `duplicate`, `deliveryMode: 'stored_local_freeze'`) plus a crisp one-page Markdown brief containing **zero customer names or PII**.
- **Approvals / Human Gates:** Read-only internal founder brief (zero customer-facing side effects or ledger writes); live outbound email/WhatsApp delivery remains gated behind the `$0.00` deploy freeze (`deliveryMode: 'stored_local_freeze'`).
- **Explicit Refusals:**
  - MUST refuse any payload containing customer names, emails, Pakistani/international phone numbers, CNICs, `@handles`, or unexpected keys (`.strict()` + PII regex fail-closed `400`).
  - MUST refuse `viewer` / unauthenticated access (`401`/`403`) and cross-tenant reads or spoofed `x-org-id` (`403`).
  - MUST never divide by zero or fake `PKR 0` CAC when `paying === 0` (`cacPkr: null` + `ZERO_CUSTOMERS_UNPROVEN` alert).

## 4. Failure Cases (Each Written as a Failing-First Test Before `src/` Code)
| # | Failure Case | Expected Behavior (Fail-Closed / Deterministic) | Test ID |
| :-: | --- | --- | --- |
| 1 | `viewer` or unauthenticated caller invokes brief generation | Return `401` / `403`, zero brief stored | `OPS-WORKER-01` |
| 2 | Payload embeds email, phone, CNIC, `@handle`, or `customerName` field | Fail closed (`400`), zero brief persisted | `OPS-CONTRACT-04`, `OPS-WORKER-01` |
| 3 | Cron or HTTP retry fires twice for same `(orgId, isoWeek)` | Return `duplicate: true` with identical `briefId`; zero duplicate rows/deliveries | `OPS-WORKER-02`, `OPS-WORKER-03` |
| 4 | Company B requests Company A's briefs (with or without spoofed `x-org-id`) | `403` on spoof; `0` Company A briefs visible on normal read; Neon Forced-RLS returns only target `orgId` rows | `OPS-CONTRACT-05`, `OPS-WORKER-04` |
| 5 | `paying === 0` or `shopsScheduled === 0` or `accepted + corrected === 0` | Return `null` rates/CAC (never `NaN`/`Infinity`/`PKR 0` CAC) + deterministic alerts (`CLOSE_SLA_BREACH`, `AI_COST_OVER_CEILING`, `ACCA_REVIEW_OVER_CAP`, `CONTRIBUTION_BELOW_FLOOR`, `ZERO_CUSTOMERS_UNPROVEN`) | `OPS-CONTRACT-04` |
| 6 | Non-admin / tenant token calls `/api/v1/admin/operations/weekly-brief/cron-run` | Fail closed (`401` / `403`); only constant-time `PLATFORM_ADMIN_SECRET` succeeds | `OPS-WORKER-03` |

## 5. Tenant Impact & Privacy Rail
- **Postgres Isolation:** `fetchWeeklyUsageMetricsUnderRls(pool, orgId, windowStartIso, windowEndIso)` runs strictly inside `BEGIN` → `SET LOCAL ROLE ledger_desk_app` → `SELECT set_config('app.current_org_id', $1, true)` → read-only aggregate query over `usage` → `COMMIT`.
- **DO Isolation:** Stored per company in existing `PlatformControlDO` (`company:<orgId>:platform`) SQLite table `_operations_weekly_briefs` (`UNIQUE (org_id, iso_week)`).
- **Privacy & Deletion:** Zero customer names or PII anywhere in brief records or Markdown output; `_operations_weekly_briefs` is wiped in `PlatformControlDO`'s `/internal/purge-org` handler (Step 30 deletion rail).

## 6. Cost Impact
- **AI / LLM Spend:** **`$0.00`** (100% deterministic TypeScript — zero LLM tokens).
- **Runtime / Migrations:** `1` lightweight Monday Cron invocation/week (`"0 3 * * 1"`), **`0` new Postgres migrations** (`001`–`014` unchanged), reuses existing `PlatformControlDO` SQLite.
- **Human Time Impact:** Saves ~30–45 min/week of manual founder reporting; zero added ACCA review minutes.

## 7. Verification Plan
- **Contract & Neon Forced-RLS suite:** `npm --prefix venture/product run test -- --project contract test/contract/step42-founder-os.contract.test.ts` (`OPS-CONTRACT-01`..`05`)
- **Workers runtime suite:** `npm --prefix venture/product run test -- --project workers test/operations/weekly-brief.workers.test.ts` (`OPS-WORKER-01`..`04`)
- **Static & privacy gates:** `npm --prefix venture/product run typecheck`, `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`, wired into `.github/workflows/ci.yml`.
