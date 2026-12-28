# Step 36: Know Your Numbers — Notes

**Done when:** Step 36 is done when `venture/product/reports/contribution.ts` (Contribution I & II from Neon `usage` rows under Forced RLS with explicit Step 31 Container line item and `>5%` provider-bill reconciliation), `venture/product/reports/sensitivity.ts` (review rate, model mix, context length, 50%/70% price floors), `venture/docs/unit-economics.md` (provenance-labeled tables, CAC/LTV/payback, updated Business-Value Sheet), tsconfig/CI wiring, and failing-first contract tests all pass at `$0.00`—keeping live production-month usage, real paid-provider bill reconciliation, and prior Step 24/26/27/29/31/32/33/34/35 live/milestone gates honestly `[ ] pending`.

**By the end I want to understand:** how to compute defensible Contribution I and II per customer and per worker directly from Forced-RLS `usage` rows, why reconciling every `> 5%` provider-bill variance catches hidden platform floors and workspace eval spend, why human review time dominates our cost curve far more than model pricing, and how fixed platform floors + founder outreach hours reshape price floors and payback.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-28`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze active, zero new SQL migrations beyond `001`–`012`, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 36 commits land on feature branch `step-36-know-your-numbers` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main`
  - `git log -1 --oneline --decorate`: `b89fb21 (HEAD -> main, tag: step-35-done, origin/main, origin/HEAD) Merge pull request #8 from abdullahN111/step-35-production-ready`
  - Latest tag: `step-35-done` confirmed at `HEAD` (`b89fb21`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 committed/tagged `[x]` boxes in [`step-35-production-ready/NOTES.md`](../step-35-production-ready/NOTES.md) (verified PR #8 / commit `b89fb21` / tag `step-35-done`), leaving Step 35's 4 live/milestone items honestly `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 36 live production-month `usage` contribution statement and live post-launch paid provider-bill reconciliation — **`[ ] pending`** until deploy/spend freeze lifts and real shops run live.
  - Carried forward: Step 24/26/27 live-pilot gates, Step 29 live open-weight model trial, Step 31 Cloudflare Container `standard-1` staging deploy + live paid-LLM Promptfoo rerun, Step 32 staging deploy + live `claude.png`/`chatgpt.png` + live `@cf/baai/bge-m3` calibration gate + Rule 05/11 conflict-hardening rails, Step 33 P0 pre-Client-#1 gates (`REM-01` DPAs/legal, `REM-04` privileged MFA, `REM-02` live active-org Cron enumeration, `REM-06` live outbound dispatch), Step 34 live Promptfoo runs + client screenshots + weekly live run, and Step 35 live staging 10× load + production PITR restore + external partner drill + Defence 5 video + independent Second-AI review remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-28`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before implementation:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Branch, Housekeeping & Done When** | Feature branch `step-36-know-your-numbers`; fold Step 35's final 2 `[x]` commit/tag boxes into `step-35-production-ready/NOTES.md` (PR #8 / `b89fb21` / `step-35-done`); exact `"Done when"` recorded above |
| **2** | **Dataset & Tenant Isolation** | Deterministic 4-shop synthetic monthly cohort (`org_synth_s36_shop01`–`04`) on Neon `dev` across all work kinds, channels, review minutes, and explicit Step 31 Privacy Filter Container (`standard-1`) invocations queried per company under Forced RLS (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', ...)`), permanently labeled **"Synthetic Dev Statement — Not Real Pilot Usage"** with zero customer names/PII |
| **3** | **Provider-Bill Reconciliation (`> 5%`)** | Reconcile actual `$0.00` dev-account totals against `$0.00` live spend (`5/5 reconciled`) PLUS realistic synthetic paid-pilot bill fixture proving `> 5%` variance detection & explanation rules (`1 reconciled`, `4 explained`, `0 unexplained`); live post-launch bill reconciliation honestly `[ ] pending` |
| **4** | **FX, Option B Fixed Costs, ACCA & CAC/LTV** | Keep FX at `276 PKR/USD`; Option B side-by-side Contribution II (`$0.00` Dev Freeze Actual vs. Paid-Pilot Pro-Forma `$26.00/mo` = `PKR 7,176/mo`: CF Workers Paid `$5` + Neon Launch `$19` + domain/misc `$2`); carry forward `25 min @ PKR 2,000/hr` (`PKR 833.33`, `guessed`, Trigger 4 cap `35 min / PKR 1,200`); strict actuals (`0` cleared paying shops → CAC/payback undefined) alongside pro-forma `n = 1` `PILOT-01` (`6`/`12` mo) and updated Business-Value Sheet |
| **5** | **Execution Cadence** | Phase 1 (failing-first tests) → Phase 2 (`reports/contribution.ts`, `reports/sensitivity.ts`, tsconfig/CLI/CI wiring, Neon `dev` CLI runs, `venture/docs/unit-economics.md`, full verification) → pause for Phase 3 (main founder economic decision + co-founder investor stress-test at `+30%` worse on least-certain number) |

---

## Phase 1 & Phase 2 Summary (`2026-12-28`, `$0.00`, Failing Tests First → Implementation → Verification)

- **Failing-First Tests Verified Before Implementation:**
  - [`venture/product/test/contract/step36-know-your-numbers.contract.test.ts`](../venture/product/test/contract/step36-know-your-numbers.contract.test.ts) (`ECON-CONTRIB-01` through `ECON-DOCS-05`) — failed cleanly (`Cannot find module '../../reports/contribution.js'`).
- **Deliverables Built:**
  - [`venture/product/reports/contribution.ts`](../venture/product/reports/contribution.ts) — Monthly Contribution I & II builder per customer (anonymized `orgId`) and per worker from Neon `usage` rows under per-company Forced RLS, deduplicating Option A `review_minutes`, breaking out Step 31 Cloudflare Container `standard-1` as its own line, and enforcing `> 5%` provider-bill reconciliation (`reconcileProviderBills`).
  - [`venture/product/reports/sensitivity.ts`](../venture/product/reports/sensitivity.ts) — Sensitivity runner across review rate, model mix, and context length, automatic lever ranking, exact `50%` & `70%` price-floor calculator, and honest CAC/LTV/payback math (`null` on `0` cleared customers).
  - [`venture/product/scripts/run-contribution-report.mjs`](../venture/product/scripts/run-contribution-report.mjs) (`npm run report:contribution`) & [`venture/product/scripts/run-sensitivity-report.mjs`](../venture/product/scripts/run-sensitivity-report.mjs) (`npm run report:sensitivity`) wired into [`venture/product/package.json`](../venture/product/package.json), [`venture/product/tsconfig.json`](../venture/product/tsconfig.json) (`reports/**/*.ts`), and [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
  - [`venture/docs/unit-economics.md`](../venture/docs/unit-economics.md) — Provenance-labeled statements, dual reconciliations, sensitivity tables, biggest-line analysis, 50%/70% price floors, strict actual vs. pro-forma CAC/LTV/payback, and updated Business-Value Sheet.
  - Housekeeping folded into [`step-35-production-ready/NOTES.md`](../step-35-production-ready/NOTES.md) and Step 36 locked decisions logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).

---

## Verified Phase 2 Test Scoreboard (`2026-12-28`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors; `reports/**/*.ts` covered in strict mode)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`exit 0`, `format-checker: ok`, `20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matches fresh `ksor@0.0.61` build)** |
| `npm --prefix venture/product run report:contribution` *(live Neon `dev`)* | **PASS (`exit 0`, `42` rows across `4` synthetic shops under Forced RLS; `5 / 5` `$0.00` dev-freeze reconciliation + `1 reconciled / 4 explained / 0 unexplained` synthetic paid-pilot fixture)** |
| `npm --prefix venture/product run report:sensitivity` *(live Neon `dev`)* | **PASS (`exit 0`, biggest cost lever = `review_rate` `PKR 1,250.00` swing; Contrib I `50%/70%` floors = `PKR 1,918.58` / `PKR 3,197.63`; Contrib II Paid-Pilot floors across `1`–`25` shops + strict actual vs. pro-forma CAC/LTV/payback)** |
| `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)* | **PASS (`15 / 15` files, `74 / 74` tests, `0` skipped — incl. `step36-know-your-numbers.contract.test.ts` `5 / 5`)** |
| `npm --prefix venture/product run test -- --project workers` | **PASS (`22 / 22` files, `141 / 141` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- test/cross-tenant/` | **PASS (`5 / 5` files, `12 / 12` tests, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |

---

## Phase 3: Main Founder Economic Decision & Co-Founder Investor Stress-Test (`2026-12-28`, 3 / 3 Cleared)

The founder locked the main Step 36 decision first (**attack human ACCA review minutes first**, keep `PKR 3,500/mo` Founding Pilot for the first 3–4 clean shops, and name guessed `25 min` ACCA review time as the least-certain number), then worked through a 3-question sceptical-investor stress-test (`+30%` worse = `32.5 min` review time & `+30%` harder `18.2h` cold acquisition) and locked **4 binding refinements** directly into [`venture/docs/unit-economics.md`](../venture/docs/unit-economics.md) (§1A, §7) and [`venture/docs/decision-log.md`](../venture/docs/decision-log.md):

1. **Conservative `32.5-min` Planning Baseline & Break-Even Honesty (Q1):** Adopted `32.5 min` (`PKR 1,209.29` direct, `PKR 2,290.71` Contrib I) as conservative baseline until `>= 10` measured closes exist; updated Paid-Pilot Contribution II break-even from `3` shops to **`4` clean paying shops (`0` free diagnostics)** (`3` shops only once timed closes hold `<= 25 min`); split stopwatch logs by cause (missing Owner Suspense vs. repeat uncategorized vendors vs. KSoR false positives) to convert top-3 misses into deterministic KSoR rules + intake gates.
2. **Observable Customer-Owned Tiers — Dropped `PKR 40/min` ACCA Overage (Q2a):** Dropped per-minute ACCA overages completely to protect *"Sell Finished Work"* (never billing buyers for AI mistakes). Priced tiers strictly on customer-countable inputs: **Starter Clean-Close (`PKR 3,500/mo`)** = `1` entity, `1` bank/wallet account, `<= 150` transactions, complete handover by Day 3; **Growth / Multi-Account Tier** = flat pre-agreed fee quoted upfront.
3. **Month-3 Karachi Proof-Wedge Exit Gate (Q2b):** If through Month 3 post-freeze `0 / 8` approached shops clear `PKR 3,500/mo` (or `< 2` renew past Month 2), `0` pay `>= PKR 4,500/mo` for Growth, and DIY shops still replace `PKR 0` bookkeeper spend, cap Karachi DIY as a `3–4` shop proof/case-study wedge and shift commercial outbound scaling to segments with existing bookkeeper spend (larger local multi-branch SMEs or UAE/UK SMEs).
4. **2-Shop Free-M1 Cap, `PKR 1,500` Paid Diagnostic Credit & One-to-Many ACCA Partner Channel (Q3):** Capped 100% free Month-1 Diagnostics strictly at **2 founding pilot shops total** (`PILOT-01` + 1 signed case-study shop); replaced free M1 for shop #3+ with a **`PKR 1,500` Paid Diagnostic Credit** (covers `PKR 1,209` conservative direct cost, 100% credited to Month 2 if recurring) + a zero-ACCA 5-minute 20-line automated preview; shifted `PKR 3,500/mo` acquisition from `14–18h` 1:1 cold founder sales to a **one-to-many ACCA/bookkeeping partner channel** (`~2–3h/shop` → `~1.3–2.0 mo` Contrib I payback before partner rev-share, to be explicitly priced in Steps 37 & 41), reserving direct 1:1 founder outbound strictly for higher-ARPU Growth or UAE/UK accounts.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-28` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors; `reports/**/*.ts` covered in strict mode)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matches fresh `ksor@0.0.61` build)**
  - `npm --prefix venture/product run report:contribution` *(live Neon `dev`)*: **PASS (`exit 0`, `42` rows across `4` synthetic shops under Forced RLS; `5/5` `$0` dev-freeze reconciliation + `1 reconciled / 4 explained / 0 unexplained` synthetic paid-pilot fixture)**
  - `npm --prefix venture/product run report:sensitivity` *(live Neon `dev`)*: **PASS (`exit 0`, biggest cost lever = `review_rate` `PKR 1,250.00` swing; Contrib I & II `50%/70%` floors across `1`–`25` shops + strict actual vs. pro-forma CAC/LTV/payback)**
  - `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)*: **PASS (`15 / 15` files, `74 / 74` tests, `0` skipped — incl. `step36-know-your-numbers.contract.test.ts` `5 / 5`)**
  - `npm --prefix venture/product run test -- --project workers`: **PASS (`22 / 22` files, `141 / 141` tests, `0` skipped)**
  - `npm --prefix venture/product run test -- test/cross-tenant/`: **PASS (`5 / 5` files, `12 / 12` tests, `0` skipped)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness & Unit-Economics Engineering — `9.7 / 10`:** Failing-first contract suite (`5/5`) proves exact Contribution I & II math, Option A `review_minutes` deduplication (no double-counting paired rows), explicit Step 31 Cloudflare Container `standard-1` breakout (`PKR 4.96` baseline / `PKR 19.85` cohort), `> 5%` provider-bill reconciliation (caught and fixed a real 1-shop vs. 4-shop fixture discrepancy during Phase 2!), lever-ranked sensitivity sweeps, exact `50%/70%` price floors (`cost / (1 - margin)`), and strict `null` handling on `0` cleared paying customers — all wired into strict `tsconfig.json` and `.github/workflows/ci.yml` with zero new SQL migrations (`001`–`012`). *(Gap `-0.3`: Live production-month `usage` rows, real paid-provider invoices, and Trigger 4 stopwatch ACCA times remain honestly `[ ] pending` under the `$0.00` freeze.)*
  2. **Safety, Tenant Isolation & Privacy — `9.9 / 10`:** Per-company Forced-RLS queries (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', ...)`) plus defense-in-depth `row.orgId !== orgId` assertion and Zod `SafeAnonymizedOrgIdSchema` proven in `ECON-RLS-02` against live Neon `dev` (`0` cross-tenant leaks, `0` customer names/PII in aggregated output); `test/cross-tenant/` `5/5` (`12/12`) PASS; zero raw provider bills committed; `0` prod vulnerabilities; `.dev.vars` untracked; `privacy-check --working-tree` clean (`0` findings); zero academy-owned edits; zero Git writes. *(Gap `-0.1`: Post-freeze live multi-tenant production billing telemetry remains pending freeze lift.)*
  3. **Investor Readiness, Clarity & Commercial Honesty — `9.7 / 10`:** Option B side-by-side Contribution II exposes the real `$26/mo` (`PKR 7,176/mo`) fixed platform floor instead of hiding behind `$0` dev tiers; Business-Value Sheet includes both required caveats and confronts Karachi's `PKR 0` bookkeeper-replacement reality; Phase 3 investor stress-test eliminated 3 real commercial traps (`25–35 min` silent bleed → `32.5-min` conservative baseline & 4-shop break-even; invisible `PKR 40/min` billing → observable Starter/Growth complexity tiers; unlimited free M1 + `14–18h` cold outbound → 2-shop cap, `PKR 1,500` Paid Diagnostic Credit & one-to-many ACCA partner channel with partner rev-share flagged for Steps 37 & 41). *(Gap `-0.3`: Solo founder closeout entries — What I Would Do Differently, Practice Questions `?/10`, 3-line Reflection — remain pending human completion.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries below: **What I Would Do Differently**, **Practice Questions** (`?/10` + missed domains answered unassisted before opening `<details>`), and 3-line **Reflection**.
  2. Founder Git actions: cut feature branch `step-36-know-your-numbers`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** (including new `step36-know-your-numbers.contract.test.ts`, `report:contribution`, and `report:sensitivity`) turns green, merge PR, and tag/push `step-36-done`.
  3. Honest pending live gates (`SUBMITTING.md` §4): Step 36 live production-month usage & live paid provider-bill reconciliation, Trigger 4 stopwatch ACCA times, plus all carried-forward Step 24/26/27/29/31/32/33/34/35 live/milestone gates.

---

## What I Would Do Differently

- Next time I would replace invisible per-minute ACCA overages with observable customer-owned complexity tiers (`<= 150` transactions, `1` bank/wallet account, Day-3 handover) and cap free Month-1 Diagnostics at `2` founding pilot shops from the start, instead of leaving a `25–35 min` dead zone and an open-ended free-close motion in the initial pricing plan.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Building Contribution I & II directly from Neon `usage` rows under Forced RLS (with the Step 31 Container line item and `> 5%` bill reconciliation) proved that human ACCA review is `~88%` of direct cost and matters far more than chasing `~PKR 65/shop-mo` in open-weight model tokens.
- **Hard:** Taking the sceptical investor pushback on the `32.5-min` stress baseline (`+30%` worse), dropping `PKR 40/min` overages to protect *"Sell Finished Work,"* and designing a Month-3 Karachi proof-wedge exit gate alongside a one-to-many ACCA partner channel.
- **Next on my own:** Cut `step-36-know-your-numbers`, run `privacy-check` on staged files, commit, push, open a PR into protected `main`, wait for hosted CI to turn green, merge, and tag `step-36-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `b89fb21`, `step-35-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-36-know-your-numbers/NOTES.md` *(verified merged via PR #9 / commit `ea0faaa` on `main`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic tests & fixtures; `privacy-check --working-tree` clean)*
- [ ] A monthly contribution statement per customer and per worker, built by tested code from usage rows *(built & verified on Neon `dev` 4-shop synthetic cohort via `reports/contribution.ts`; live production-month usage remains honestly `[ ] pending` under `$0.00` deploy freeze)*
- [ ] Reconciled with the provider bills, with differences over five percent explained (bills themselves not committed) *(verified `$0.00` actual dev reconciliation `5/5` + synthetic paid-pilot `>5%` variance fixture; real post-launch paid provider bills remain honestly `[ ] pending`)*
- [x] `unit-economics.md` names the biggest line, a price floor at 50 and 70 percent margins, and CAC, LTV and payback with their calculations *(with explicit provenance labels, strict `0`-customer actuals, pro-forma `n=1` scenarios, and updated Business-Value Sheet)*
- [x] Tenant isolation: per-customer figures are computed under each company's row-level security or by a service identity that is audited, and committed reports are aggregated with no customer names *(verified in `ECON-RLS-02` under `SET LOCAL ROLE ledger_desk_app` + Forced RLS)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1 `9.7 / 9.9 / 9.7` logged with evidence + solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 36 Phase 1–2 setup decisions + Phase 3 main founder economic decision & 3-question investor stress-test refinements logged `2026-12-28`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-36-done` and pushed *(verified `tag: step-36-done` at `ea0faaa` on `origin/main`)*
