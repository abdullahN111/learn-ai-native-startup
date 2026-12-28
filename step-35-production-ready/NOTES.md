# Step 35: Production Ready — Notes

**Defence 5 video:** `[ ] PENDING` *(founder to record up to 5 minutes per `SUBMITTING.md` §10 and paste public link here before tagging `step-35-done`)*

**Done when:** Step 35 is done when our 10× pilot load test (20 concurrent synthetic shops, real bottleneck measured and fixed), OpenTelemetry correlation-ID tracing across all layers (zero PII), usage-backed SLOs and symptom-only alerts, public zero-PII `/status` page linked from `security-page.md`, `runbook.md` (covering both `CompanyCoordinatorDO` and `GlobalCoordinatorDO` stop switches), restore-drill verification script, and incident-drill notes pass all local suites at `$0.00`—keeping live staging 10× load, production PITR restore, external partner drill, Defence 5 video, independent Second-AI review, and prior Step 24/26/27/29/31/32/33/34 live gates honestly `[ ] pending` until executed.

**By the end I want to understand:** how real load testing finds the first hidden bottleneck before month-end traffic does, how OpenTelemetry traces joined by `correlationId` let an operator follow one job across Workers/DOs/Workflows/MCP/AI Gateway without logging customer content, and how symptom-only SLOs, tested restore scripts, a public status page, and a practiced runbook turn a 2 a.m. outage into a calm recovery.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-28`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze active, zero new SQL migrations beyond `001`–`012`, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 35 commits land on feature branch `step-35-production-ready` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main`
  - `git rev-parse --short HEAD`: `785f357` (`Merge pull request #7 from abdullahN111/step-34-every-client-every-release`)
  - `git describe --tags --abbrev=0`: `step-34-done` *(confirmed at `HEAD`)*
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 committed/tagged `[x]` boxes in [`step-34-every-client-every-release/NOTES.md`](../step-34-every-client-every-release/NOTES.md) (verified PR #7 / commit `785f357` / tag `step-34-done`), leaving Step 34's 3 live-freeze items honestly `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 35 live Cloudflare staging 10× load run, live Neon production PITR branch restore execution, external hosted status page URL, external partner/friend live incident drill, Defence 5 video, and independent Second-AI review — **`[ ] pending`** until executed.
  - Carried forward: Step 24/26/27 live-pilot gates, Step 29 live open-weight model trial, Step 31 Cloudflare Container `standard-1` staging deploy + live paid-LLM Promptfoo rerun, Step 32 staging deploy + live `claude.png`/`chatgpt.png` + live `@cf/baai/bge-m3` calibration gate + Rule 05/11 conflict-hardening rails, Step 33 P0 pre-Client-#1 gates (`REM-01` DPAs/legal, `REM-04` privileged MFA, `REM-02` live active-org Cron enumeration, `REM-06` live outbound dispatch), and Step 34 live Promptfoo runs + client screenshots + weekly live run remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-28`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before running Phase 2 implementation:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Branch, Housekeeping & Done When** | Feature branch `step-35-production-ready`; fold Step 34's final 2 `[x]` commit/tag boxes into `step-34-every-client-every-release/NOTES.md` (PR #7 / `785f357` / `step-34-done`); exact `"Done when"` recorded above |
| **2** | **10× Pilot Volume** | **20 concurrent synthetic shops** (`10×` our 2-shop Founding Pilot cap) bursting `start_close` on the 1st working day plus concurrent `record_expense`, `ask_books`, `/mcp`, and cross-tenant isolation probes locally at `$0.00` (recorded answers); live staging 10× run stays honestly `[ ] pending` |
| **3** | **Neon Restore Drill Scope** | **Option B:** automated Forced-RLS restore-verification script (`npm run restore:verify`) tested locally against Neon `dev` (checking row counts + SHA-256 checksum across `ledger_entries`, `dsor_audit_decisions`, `usage`, and `case_records`) + exact Neon CLI/Console PITR steps in [`venture/product/docs/restore-drill.md`](../venture/product/docs/restore-drill.md); live PITR branch restore execution stays honestly `[ ] pending` |
| **4** | **SLOs & Schema Choice** | **3 customer-facing SLOs** measured strictly from existing `usage` + `dsor_audit_decisions` + `case_records` with **zero new migrations** (`001`–`012`): (1) Monthly Close Delivery `>= 99.0%` within 3 business days (Month 2+; 5–7 business days Month 1), (2) Approval & Stop-Switch Availability `>= 99.5%` valid actions without `5xx`/timeout, (3) Unit-Cost Guardrail `<= PKR 380.60/close` AI+runtime ceiling & rolling 24h mean job cost `<= 2×` baseline (`PKR 0.527/job` → alert `> PKR 1.054/job`) |
| **5** | **Status Page, Runbook, Drills, Defence 5 & Second-AI Review** | Public zero-PII in-Worker `GET /status` (HTML) + `GET /api/v1/status.json` covering 5 components (`worker_api`, `mcp_connector`, `monthly_close_workflows`, `approvals_and_controls`, `privacy_filter`) linked from [`venture/docs/security/security-page.md`](../venture/docs/security/security-page.md) (external hosted URL `[ ] pending`); [`venture/product/docs/runbook.md`](../venture/product/docs/runbook.md) (5 most likely incidents + both `CompanyCoordinatorDO` and `GlobalCoordinatorDO` stop switches); [`venture/product/docs/incident-drill.md`](../venture/product/docs/incident-drill.md) scaffolded for Phase 3 co-founder 2 a.m. tabletop drill (external partner drill `[ ] pending`); Defence 5 video & independent Second-AI review honestly `[ ] pending` until founder runs them |

---

## Phase 1 & Phase 2 Summary (`2026-12-28`, `$0.00`, Failing Tests First → Implementation → Green Verification)

- **Failing Tests Written & Verified First (Before Any Implementation):**
  - [`venture/product/test/contract/step35-production-ready.contract.test.ts`](../venture/product/test/contract/step35-production-ready.contract.test.ts) (`PROD-OTEL-01` through `PROD-DOCS-04`) — failed cleanly (`Cannot find module '../../src/observability/otel.js'`).
  - [`venture/product/test/load/step35-production-ready.workers.test.ts`](../venture/product/test/load/step35-production-ready.workers.test.ts) (`LOAD-STATUS-01`, `LOAD-TRACE-02`, `LOAD-BURST-20X-03`) — failed cleanly (`Cannot find module '../../src/observability/otel.js'`).
- **Deliverables Built:**
  - OpenTelemetry W3C `traceparent` + OTLP/JSON span module [`venture/product/src/observability/otel.ts`](../venture/product/src/observability/otel.ts) wired across HTTP Worker (`src/index.ts`), Coordinator DO (`src/coordinator/index.ts`), `MonthlyCloseWorkflow` (`src/workflows/monthly-close.ts`), stateless `/mcp` (`src/mcp/server.ts`), AI Gateway (`src/router/index.ts`), and `wrangler.jsonc` (`observability.enabled = true`).
  - Usage-backed SLO & symptom-only alert engine [`venture/product/src/observability/slos.ts`](../venture/product/src/observability/slos.ts) (zero new migrations; queries `usage`, `dsor_audit_decisions`, and `case_records` under Forced RLS).
  - Public zero-PII in-Worker status page [`venture/product/src/observability/status.ts`](../venture/product/src/observability/status.ts) (`GET /status` + `GET /api/v1/status.json`, dynamically reading `GlobalCoordinatorDO` stop switch) linked from [`venture/docs/security/security-page.md`](../venture/docs/security/security-page.md).
  - Automated Forced-RLS restore verifier [`venture/product/src/observability/restore-verify.ts`](../venture/product/src/observability/restore-verify.ts) + CLI [`venture/product/scripts/verify-restore-drill.mjs`](../venture/product/scripts/verify-restore-drill.mjs) (`npm run restore:verify`).
  - 10× pilot load harness [`venture/product/test/load/run-10x-load-dev.mjs`](../venture/product/test/load/run-10x-load-dev.mjs) (`npm run load:10x`) + real bottleneck fixes in [`venture/product/src/dsor/adapters/native-neon.ts`](../venture/product/src/dsor/adapters/native-neon.ts) and [`venture/product/src/index.ts`](../venture/product/src/index.ts) (`scheduled()`).
  - Docs written/updated: [`docs/load-report.md`](../venture/product/docs/load-report.md), [`docs/service-levels.md`](../venture/product/docs/service-levels.md), [`docs/restore-drill.md`](../venture/product/docs/restore-drill.md), [`docs/runbook.md`](../venture/product/docs/runbook.md), [`docs/incident-drill.md`](../venture/product/docs/incident-drill.md), [`docs/deploy.md`](../venture/product/docs/deploy.md), [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), [`venture/docs/security/security-page.md`](../venture/docs/security/security-page.md), [`venture/docs/decision-log.md`](../venture/docs/decision-log.md), and [`step-34-every-client-every-release/NOTES.md`](../step-34-every-client-every-release/NOTES.md).

---

## Real 10× Load-Test Bottleneck Measurement (Live Neon `dev`, `$0.00`)

| Metric (20 Concurrent Synthetic Shops · 80 DSoR Ops · 100 Forced-RLS Tx) | BEFORE (`load10x_my77k1ee`, `poolMax: 5`) | AFTER (`load10x_my77wm24`, `poolMax: 20` + fixes) | Delta |
| --- | ---: | ---: | ---: |
| **Total Wall-Clock Burst Time** | `42,302 ms` (`42.3 s`) | **`12,460 ms` (`12.5 s`)** | **`-70.5%` (`3.39×` faster)** |
| **`start_close_tieout` p50 / p95 / max** | `6,010 / 11,021 / 11,021 ms` | **`3,127 / 3,187 / 3,206 ms`** | **`-71.1%` p95** |
| **`ask_books` p50 / p95 / max** | `10,482 / 10,649 / 10,649 ms` | **`1,661 / 1,686 / 1,700 ms`** | **`-84.2%` p95 (`6.3×` faster)** |
| **`record_expense` p50 / p95 / max** | `4,631 / 4,773 / 4,824 ms` | `4,813 / 4,994 / 5,117 ms` | `+4.6%` *(cold 20-TLS connect burst; eliminated by Hyperdrive in staging/prod)* |
| **Errors / Cross-Tenant Leaks** | `0` / `0` | **`0` / `0`** | `100%` Forced-RLS isolation |
| **Actual Live Spend** | `$0.00` | **`$0.00`** | Projected live Paid-Tier equivalent: `$0.1480` (`PKR 40.85`) |

---

## Verified Phase 2 Test Scoreboard (`2026-12-28`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`exit 0`, `format-checker: ok`, `20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matches fresh `ksor@0.0.61` build)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20` across all `12` tools, target `>= 18 / 20`)** |
| `npm --prefix venture/product run eval:connector` | **PASS (`44 / 44` = `100.0%`, Screen `100.0%`, Cross-Tenant `5 / 5`, Unconfirmed Action `6 / 6`, `Release Gate: PASS`)** |
| `npm --prefix venture/product run load:10x` *(live Neon `dev`, 20 shops)* | **PASS (`before-fix`: `42,302 ms` wall, `11,021 ms` `start_close_tieout` p95, `10,649 ms` `ask_books` p95 → `after-fix`: `12,460 ms` wall `-70.5%`, `3,187 ms` `start_close_tieout` p95 `-71.1%`, `1,686 ms` `ask_books` p95 `-84.2%`; `0` errors, `0` cross-tenant leaks, `$0.00` live spend)** |
| `npm --prefix venture/product run restore:verify` *(live Neon `dev`)* | **PASS (`exit 0`, `org_synth_alpha` `2026-11`: `108` `ledger_entries`, `262` `dsor_audit_decisions`, `0` `usage`, `72` `case_records`, `checksumSha256` match, `0` mismatches under `ledger_desk_app` Forced RLS)** |
| `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)* | **PASS (`14 / 14` files, `69 / 69` tests, `0` skipped — `13/13` prior suites + `step35-production-ready.contract.test.ts` `4 / 4` verified green after `service-levels.md` `99%` alignment)** |
| `npm --prefix venture/product run test -- --project workers` | **PASS (`22 / 22` files, `141 / 141` tests, `0` skipped — `21/21` prior suites `137 / 137` + `step35-production-ready.workers.test.ts` `4 / 4` incl. 20-shop burst & Phase 3 `LOAD-HARDEN-04` + `step19-workflows-handoff.test.ts` `10 / 10` re-verified green)** |
| `npm --prefix venture/product run test -- test/cross-tenant/` | **PASS (`5 / 5` files, `12 / 12` tests, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |

---

## Phase 3: Co-Founder 2:00 a.m. Tabletop Incident Drill (`2026-12-28`, 3 / 3 Cleared & Hardened)

Simulated a realistic **2:03 a.m. month-end close week outage** (18 active shops, 6 ACCA reviewers due by morning, simultaneous `ALERT_CLOSE_RUNNING_LATE` + `ALERT_UNIT_COST_SPIKE` at `PKR 2.40/job` and `Shop #07` burning `PKR 310/25 min`, escalating to multi-shop `503` storm, night-owl ACCA approval attempt during global stop, and 2 corrupted shops vs. 16 healthy shops). The drill caught **5 real code & runbook gaps** — all fixed immediately and recorded in [`venture/product/docs/incident-drill.md`](../venture/product/docs/incident-drill.md), [`venture/product/docs/runbook.md`](../venture/product/docs/runbook.md), [`venture/docs/security/security-page.md`](../venture/docs/security/security-page.md), and [`venture/docs/decision-log.md`](../venture/docs/decision-log.md):

1. **Production Global Stop Route (`POST /api/v1/admin/coordinator/global/stop`):** Replaced legacy test-only `/worker/coordinator/global/stop` (`404` in prod) with a dedicated `PLATFORM_ADMIN_SECRET`-gated admin endpoint in [`src/index.ts`](../venture/product/src/index.ts) (blocks tenant roles, requires `confirmGlobalStop: true` + `reason`, appends metadata-only audit entry in `GlobalCoordinatorDO._global_audit_log` + OTel span).
2. **In-Flight `MonthlyCloseWorkflow` Checkpoint Stop-Gates:** Added `check_stop_gate_before_reconcile` and `check_stop_gate_before_deliver` in [`src/workflows/monthly-close.ts`](../venture/product/src/workflows/monthly-close.ts) halting cleanly (`status: 'halted'`, `closePackReleased: false`, `reasonCode: 'coordinator_stopped'`) with zero busy-retry storms.
3. **Fail-Closed `503` Approvals Under Global Halt + 6-Step Ordered Resume:** `POST /api/v1/approvals/:id/respond` returns `HTTP 503` (`GLOBAL_STOP_ACTIVE`) + zero-PII maintenance notice preserving 48-hour link validity while `GlobalCoordinatorDO` is halted, paired with the 6-step canary-first resume sequence in `runbook.md` §0.5.
4. **Multi-Tenant PITR Blast-Radius Decision Tree (`INC-04`):** Few-tenant corruption uses a temporary read-only forensic PITR branch (`restore-drill-forensic-YYYY-MM-DD`) + forward compensating DSoR entries (zero mutation of append-only `dsor_audit_decisions`/`case_records`, zero loss of healthy shops' writes); full Hyperdrive cutover reserved strictly for verified fleet-wide corruption with unaffected-tenant delta replay.
5. **Status-Page Fate-Sharing Honesty & Karachi Pilot Fallback:** Documented in-Worker `/status` fate sharing honestly in `runbook.md` §0 & `security-page.md` §7, locked post-freeze decoupled static `status.ledgerdesk.pk`, and defined a 15-minute out-of-band WhatsApp Business ops + external email fallback (strictly zero PII/amounts).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-28` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, All Green Post-Phase 3):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)** *(re-verified post-Phase 3)*
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matches fresh `ksor@0.0.61` build)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20` across all `12` tools)**
  - `npm --prefix venture/product run eval:connector`: **PASS (`44 / 44` = `100.0%`, Screen `100.0%`, Cross-Tenant `5/5`, Unconfirmed Action `6/6`, `Release Gate: PASS`)**
  - `npm --prefix venture/product run load:10x` *(live Neon `dev`, 20 synthetic shops)*: **PASS (`before-fix`: `42,302 ms` wall, `11,021 ms` `start_close_tieout` p95, `10,649 ms` `ask_books` p95 → `after-fix`: `12,460 ms` wall `-70.5%`, `3,187 ms` `start_close_tieout` p95 `-71.1%`, `1,686 ms` `ask_books` p95 `-84.2%`; `0` errors, `0 / 40` cross-tenant leaks)**
  - `npm --prefix venture/product run restore:verify` *(live Neon `dev`)*: **PASS (`org_synth_alpha` `2026-11`: `108` `ledger_entries`, `262` `dsor_audit_decisions`, `0` `usage`, `72` `case_records`, `checksumSha256` match, `0` mismatches under `ledger_desk_app` Forced RLS)**
  - `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)*: **PASS (`14 / 14` files, `69 / 69` tests; `step35-production-ready.contract.test.ts` `4 / 4` re-verified post-Phase 3)**
  - `npm --prefix venture/product run test -- --project workers`: **PASS (`22 / 22` files, `141 / 141` tests; `step35-production-ready.workers.test.ts` `4 / 4` incl. `LOAD-HARDEN-04` + `step19-workflows-handoff.test.ts` `10 / 10` re-verified post-Phase 3)**
  - `npm --prefix venture/product run test -- test/cross-tenant/`: **PASS (`5 / 5` files, `12 / 12` tests)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `29` scanned files)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness & Production-Readiness Engineering — `9.7 / 10`:** Failing-first contract (`4/4`) and Workers (`4/4`) suites; real 20-shop (`10×`) Neon `dev` load test measured a genuine `poolMax: 5` + uncached `to_regclass` + 3-RTT bottleneck and verified `-70.5%` wall-clock / `-84.2%` `ask_books` p95 reduction after fixing `NativeNeonLedgerAdapter` and Cron batching; W3C `traceparent` + OTLP/JSON spans joined by `correlationId` across HTTP Worker, Coordinator DOs, Workflows, `/mcp`, and AI Gateway; zero-migration 3-SLO & symptom-alert engine verified on Neon `dev`; automated Forced-RLS `restore:verify` script; and Phase 3 2 a.m. drill caught and fixed 5 real prod gaps (`POST /api/v1/admin/coordinator/global/stop`, workflow checkpoint stop-gates, fail-closed `503` approvals, `INC-04` PITR blast-radius tree, and out-of-band status fallback), proven by `LOAD-HARDEN-04` and `step19-workflows-handoff.test.ts` (`10/10`). *(Gap `-0.3`: Live Cloudflare staging 10× load run behind Hyperdrive, live Neon production PITR branch restore execution, external partner drill, Defence 5 video, and independent Second-AI review remain honestly `[ ] pending`.)*
  2. **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Zero cross-tenant leaks across `40/40` concurrent Neon `dev` load probes, `20/20` concurrent Workers spoof probes (`403`), and `5/5` cross-tenant suites (`12/12`); hard zero-PII attribute scrubbing in `otel.ts` (`PROD-OTEL-01`), zero-PII `/status` & `/api/v1/status.json` with strict CSP/`DENY`/`nosniff` (`LOAD-STATUS-01`); `POST /api/v1/admin/coordinator/global/stop` rejects all tenant roles and requires `PLATFORM_ADMIN_SECRET` + `confirmGlobalStop: true` + `reason` (`LOAD-HARDEN-04`); `0` prod vulnerabilities; `.dev.vars` untracked; `privacy-check --working-tree` clean (`0` findings); zero academy-owned file edits; zero new migrations (`001`–`012`); zero Git writes. *(Gap `-0.2`: Production Neon PITR restore and live staging multi-tenant smoke remain pending deploy-freeze lift.)*
  3. **Clarity & Honesty for an Operator / Buyer — `9.7 / 10`:** `runbook.md` is stranger-followable with exact prod endpoints, zero committed secrets, explicit 6-step resume sequence, few-tenant vs. fleet-wide PITR decision tree, honest status-page fate-sharing disclosure, and 15-minute Karachi pilot out-of-band broadcast fallback; `load-report.md`, `service-levels.md`, `restore-drill.md`, `incident-drill.md`, and `security-page.md` stay strictly honest about `$0.00` local-only proof vs. pending staging/production/external gates. *(Gap `-0.3`: Solo founder closeout entries — What I Would Do Differently, Practice Questions `?/10`, 3-line Reflection — plus optional Defence 5 video & Second-AI review remain pending human completion.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries below: **What I Would Do Differently**, **Practice Questions** (`?/10` + missed domains answered unassisted before opening `<details>`), and 3-line **Reflection**.
  2. Milestone items (honestly `[ ] pending` until founder executes): **Defence 5 video** (`<= 5 min` link at top of this file) and **Independent Second-AI Review** (other AI reviewing files without our grades).
  3. Founder Git actions: cut branch `step-35-production-ready`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** (including new `step35-production-ready.workers.test.ts` + `step35-production-ready.contract.test.ts` + `restore:verify`) turns green, merge PR, and tag/push `step-35-done`.
  4. Carried-forward & Step 35 live pending gates (`SUBMITTING.md` §4): Step 35 live staging 10× load run, live Neon production PITR branch restore, external hosted `status.ledgerdesk.pk`, external partner/friend drill, plus prior Step 24/26/27/29/31/32/33/34 live gates.

---

## What I Would Do Differently
- Next time I would put the production `GlobalCoordinatorDO` stop switch outside `ENABLE_LEGACY_TEST_ROUTES` and wire checkpoint stop-gates into `MonthlyCloseWorkflow` from day one, rather than catching both in a 2 a.m. tabletop drill.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Combining a 20-shop 10× load test (cutting burst time from `42.3 s` to `12.5 s`), end-to-end OpenTelemetry correlation-ID tracing, usage-backed SLOs, fail-closed workflow stop-gates, and an explicit few-tenant vs. fleet-wide PITR recovery tree turns production readiness into testable engineering instead of assumptions.
- **Hard:** Balancing emergency stop safety (returning `503` on approvals during a fleet-wide halt) against SLO availability targets, and designing honest zero-PII fallbacks for Karachi pilot shops when the in-Worker `/status` page shares fate with the app.
- **Next on my own:** Cut `step-35-production-ready`, run `privacy-check` on staged files, commit, push, open a PR into protected `main`, wait for hosted CI to turn green, merge, and tag `step-35-done`—then run the independent Second-AI review and record Defence 5.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `785f357`, `step-34-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-35-production-ready/NOTES.md` *(verified merged via PR #8 / commit `b89fb21` on protected `main`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic tests & fixtures; `privacy-check --working-tree` clean, `0` actionable findings)*
- [ ] `load-report.md` shows a run at ten times pilot volume, what broke first and what you changed *(local 20-shop Neon `dev` + Workers burst run, real `poolMax: 5` bottleneck measured & fixed `-70.5%` wall / `-84.2%` `ask_books` p95 documented; live Cloudflare staging 10× run remains honestly `[ ] pending` under the `$0.00` deploy freeze)*
- [x] Traces and logs are tied by correlation ID, with no customer content in log lines *(verified in `PROD-OTEL-01` & `LOAD-TRACE-02`: W3C `traceparent` + OTLP/JSON spans joined by `correlationId` across Worker, DOs, Workflows, `/mcp`, and AI Gateway with hard zero-PII scrubbing)*
- [ ] Service levels with symptom alerts; a backup restored on a Neon branch and checked *(3 usage-backed SLOs + symptom alerts + `restore:verify` dry-run complete; live Neon production PITR branch restore execution remains honestly `[ ] pending` per Decision 3)*
- [ ] A runbook, one incident drill recorded, and a status page *(`runbook.md`, Phase 3 co-founder 2 a.m. tabletop drill recorded in `incident-drill.md` with 5 real fixes verified by `LOAD-HARDEN-04`, and in-Worker `/status` + `/api/v1/status.json` linked from `security-page.md` complete; external partner/friend live drill & decoupled external `status.ledgerdesk.pk` remain honestly `[ ] pending`)*
- [x] Tenant isolation: the cross-tenant suite passes, and the load test's made-up companies never saw each other's data *(`test/cross-tenant/` `5/5` files `12/12` tests PASS; `LOAD-BURST-20X-03` `20/20` spoof probes refused `403`; `load:10x` `40/40` Neon Forced-RLS probes `0` leaks)*
- [ ] Defence 5 recorded and linked at the top of `NOTES.md`; a second AI reviewed the code without Claude's grades *(both honestly `[ ] pending` until founder runs them)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1 `9.7 / 9.8 / 9.7` logged with evidence + solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(all 5 Step 35 decisions + all 5 Phase 3 tabletop hardenings logged `2026-12-28`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-35-done` and pushed *(verified `step-35-done` at `b89fb21` on `origin/main`)*
