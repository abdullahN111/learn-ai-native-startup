# Step 43: The Worker That Learns — Notes

**Done when:** Step 43 is done when `learning-rules.md` (pre-committed before the first dream), additive migration `015_step43_worker_that_learns.sql` (Forced-RLS `experience`, `memory` `vector(1024)`, `memory_candidates`), `FLOW-14`/`FLOW-15` + canary tests, weekly `DreamWorkflow` (`0 1 * * 0`), KSoR draft proposal staging (`ksor:check` 20/20 admitted, 0 drafts), Promptfoo evaluation gate (`judgeModel !== proposerModel`), and two-company synthetic Dream + Gate runs (`org_synth_alpha` & `org_synth_beta`) are complete and verified by failing-first Vitest contract + Workers tests at `$0.00`, wired into CI with `privacy-check` clean — keeping live LLM Promptfoo runs and carried-forward Step 24–42 live/external gates honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-30`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 43 commits land on feature branch `step-43-the-worker-that-learns` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - Current branch: `main`
  - `git log -1 --oneline`: `c838a4f Merge pull request #15 from abdullahN111/step-42-the-founder-operating-system`
  - Latest tag: `step-42-done` confirmed at `HEAD` (`c838a4f`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-42-the-founder-operating-system/NOTES.md`](../step-42-the-founder-operating-system/NOTES.md) (PR #15 / `c838a4f` / `step-42-done`), leaving Step 42's 3 honest live/milestone gates (live production Monday Cron, independent Second-AI review of `launch-gate.md`, Defence 6 video) unchecked `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 43 live cloud weekly Dream Cron execution and live paid LLM Promptfoo runs — **`[ ] pending`** under `$0.00` deploy & live-spend freeze (local deterministic/recorded Promptfoo gate, qualifying eval, and two-company synthetic Dream + Gate runs are executed and verified at `$0.00`).
  - Carried forward: Step 24–42 live/external gates (including live Stripe Test Mode dashboard execution, live staging deploy, live LLM Promptfoo runs, outward directory submissions, host screenshots, live outreach sends, real experiment results, Defence 5 & Defence 6 videos, independent Second-AI review of `launch-gate.md`, live production Monday Cron / Hyperdrive hydration, and cleared customer cash) remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-30`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument or any `src/learning/` implementation code:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — `learning-rules.md` Rules & Pre-Committed Pass Bar *(Founder Call First)*** | Human-verified evidence ONLY (owner Suspense answers & `human:expert` ACCA corrections; never raw unverified model self-scores); **`>= 3` independent assignments** across **`>= 2` distinct transactions or periods**; customer documents, supplier invoices/text, receipt OCR text, and unverified chat text alone mechanically rejected; default scope **`company`** (Forced RLS), automated `shared` promotion blocked (cross-company procedures only via de-identified KSoR draft proposals requiring `human:expert` sign-off); pre-committed Gate pass bar = **`100%` hard-fail** on deterministic code/safety/KSoR checks, **`>= 90%` held-out accuracy** with **`0` regressions** vs. baseline, and independent judge (`judgeModel !== proposerModel`) **`>= 4.0 / 5.0`** (or `>= 85%` pass). |
| **2** | **Dream Qualifying Eval Models & Proposer/Judge Split** | Compare `gemini-3.5-flash-lite`, `gemini-3-flash-preview`, and `claude-haiku-4-5` in the `$0.00` deterministic/recorded qualifying eval (keep Workers AI `@cf/qwen/qwen2.5-72b-instruct` excluded per `FLOW-02` until post-freeze trial). Enforce cross-family proposer vs. judge separation structurally in code (`judgeModel !== proposerModel`). |
| **3** | **Schema, Privacy Flows & Weekly Dream Cron** | Additive Neon migration **`015_step43_worker_that_learns.sql`** (`experience`, `memory` with `vector(1024)` + HNSW + Forced RLS under `ledger_desk_app`, and `memory_candidates`), wired into `stores.md` and deletion/purge scripts. Add **`FLOW-15`** for `experience` alongside **`FLOW-14`** for `memory` (both `mask`, `broad`, fail-closed `refuse`) and add both to Step 31's privacy canary suite. Add weekly Dream Cron **`"0 1 * * 0"`** (Sundays `06:00 PKT` / `01:00 UTC`) in `wrangler.jsonc`. |
| **4** | **KSoR Observed-Procedure Draft Staging** | Store proposed KSoR drafts in `memory_candidates` (`candidate_kind = 'ksor_draft'`) and export draft Markdown to `venture/product/docs/ksor-drafts/` so `venture/ksor/` stays untouched and `npm run ksor:check` remains cleanly `20 / 20` admitted (`0` drafts admitted). |
| **5** | **Branch, Housekeeping & 3-Phase Commit-Before-Dream Plan** | Feature branch `step-43-the-worker-that-learns`; fold Step 42's final 2 `[x]` commit/tag boxes (`PR #15` / `c838a4f` / `step-42-done`); commit `learning-rules.md` + failing-first tests at the end of Phase 1 **before** Phase 2 implements or runs the first Dream; then Phase 3 co-founder review of 3 proposed lessons + Dr. Gilsdorf review rounds. |

---

## Phase 1 Summary — Housekeeping, Decision Log, `learning-rules.md`, `FLOW-15` Policy & Failing-First Tests (`2026-12-30`, Zero `src/learning/` Code Yet)

- Folded Step 42's final 2 `[x]` commit/tag boxes into [`step-42-the-founder-operating-system/NOTES.md`](../step-42-the-founder-operating-system/NOTES.md) (PR #15 / `c838a4f` / `step-42-done`).
- Logged Step 43 Founder Decisions 1–5 (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Authored and dated [`venture/product/docs/learning-rules.md`](../venture/product/docs/learning-rules.md) (`2026-12-30`) **before** any Dream code or first Dream run.
- Updated [`venture/product/docs/personal-data-flows.md`](../venture/product/docs/personal-data-flows.md), [`venture/product/src/privacy/types.ts`](../venture/product/src/privacy/types.ts), [`venture/product/src/privacy/policies.ts`](../venture/product/src/privacy/policies.ts), and [`venture/product/test/privacy/step31-privacy-canaries.workers.test.ts`](../venture/product/test/privacy/step31-privacy-canaries.workers.test.ts) to add explicit **`FLOW-15` (`experience`)** alongside **`FLOW-14` (`memory`)** (both `mask`, `broad`, fail-closed refuse) in Step 31's canary suite.
- Updated [`venture/product/vitest.config.ts`](../venture/product/vitest.config.ts) to discover `test/learning/**/*.workers.test.ts`.
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step43-worker-that-learns.contract.test.ts`](../venture/product/test/contract/step43-worker-that-learns.contract.test.ts) (`LEARN-CONTRACT-01`..`06`) and failing-first Workers runtime suite [`venture/product/test/learning/worker-that-learns.workers.test.ts`](../venture/product/test/learning/worker-that-learns.workers.test.ts) (`LEARN-WORKER-01`..`05`) with **zero `src/learning/` implementation code yet**.
- **Verified Phase 1 Checks (`2026-12-30`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project workers test/privacy/step31-privacy-canaries.workers.test.ts`: **PASS (`6 / 6` — `FLOW-14` `memory` and `FLOW-15` `experience` verified in `PRIV-CANARY-01` & `PRIV-FAILCLOSED-02`)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step43-worker-that-learns.contract.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `LEARN-CONTRACT-01` missing `015_step43_worker_that_learns.sql`, `LEARN-CONTRACT-02`..`06` missing `src/learning/{experience,memory,dream,gate,ksor-drafts}.ts`)**
  - `npm --prefix venture/product run test -- --project workers test/learning/worker-that-learns.workers.test.ts`: **RED PROOF CONFIRMED (`5 failed (5)` — `LEARN-WORKER-01`..`05` failing on unimplemented `/api/v1/learning/*` & `/api/v1/admin/learning/*` routes)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `11` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**

---

## Phase 2 Summary — Migration `015`, `src/learning/*`, `DreamWorkflow`, Evaluation Gate, Two-Company Synthetic Runs & CI (`2026-12-30`, `$0.00`)

- **Additive Neon Postgres Migration ([`015_step43_worker_that_learns.sql`](../venture/product/src/dsor/migrations/015_step43_worker_that_learns.sql)):** Applied cleanly to Neon `dev` branch via `npm run db:migrate`. Creates Forced-RLS `experience` (`FLOW-15`), `memory` (`vector(1024)` + HNSW cosine index, `scope = 'company'` only, `FLOW-14`), and `memory_candidates` (storing both `company_lesson` candidates and `ksor_draft` proposals) under `ledger_desk_app` (`NOBYPASSRLS`). Wired all three tables + `DreamWorkflow` into [`venture/product/docs/stores.md`](../venture/product/docs/stores.md), [`venture/product/scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts), and `PlatformControlDO` `/internal/purge-org`.
- **Self-Improvement Modules ([`venture/product/src/learning/`](../venture/product/src/learning/)):**
  - [`experience.ts`](../venture/product/src/learning/experience.ts): Records one `FLOW-15`-masked experience row per finished assignment under Forced RLS (`refuse_experience_write` fail-closed when privacy filter unavailable).
  - [`memory.ts`](../venture/product/src/learning/memory.ts): Stores approved `company`-only lessons in Neon with `pgvector(1024)` (`FLOW-14` fail-closed before embedding), and pre-filters `WHERE org_id = $1 AND status = 'active'` **before** cosine similarity ranking so Company A never sees Company B's lesson even on an identical query.
  - [`dream.ts`](../venture/product/src/learning/dream.ts): Reads one company's recent experience and writes **only** to `memory_candidates` (`memoryMutated: false`); rejects cross-tenant mixing, mechanically rejects `customer_document`/`supplier_text`/`receipt_ocr`/`unverified_chat`/`model_self_score`-only proposals (`FORBIDDEN_SOLE_SOURCE`), and enforces `>= 3` independent assignments across `>= 2` distinct transactions or periods (`INSUFFICIENT_EVIDENCE`).
  - [`gate.ts`](../venture/product/src/learning/gate.ts): Enforces pre-committed [`learning-rules.md`](../venture/product/docs/learning-rules.md) sequentially — Stage 1 deterministic code/safety/KSoR checks (`100%` hard-fail, rejects `judgeModel === proposerModel` and same-family judges, rejects held-out contamination and `shared` scope), Stage 2 held-out accuracy (`>= 90%`, `0` regressions), Stage 3 independent cross-family judge (`>= 4.0 / 5.0` / `>= 85%` pass); also runs the `$0.00` Dream model qualifying eval.
  - [`ksor-drafts.ts`](../venture/product/src/learning/ksor-drafts.ts): Stages recurring SSoR procedures strictly as de-identified `status: draft` proposals (`approvedBy: null`, `admittedToKsor: false`) exported to [`venture/product/docs/ksor-drafts/draft-split-supplier-challan-reconciliation.md`](../venture/product/docs/ksor-drafts/draft-split-supplier-challan-reconciliation.md), keeping `venture/ksor/` untouched (`npm run ksor:check` `20 / 20` admitted, `0` drafts).
- **Workflow, Cron, Routes & CI:**
  - Added [`DreamWorkflow`](../venture/product/src/workflows/dream.ts) (`DREAM_WORKFLOW`) and Sunday weekly Cron **`"0 1 * * 0"`** (`06:00 PKT` / `01:00 UTC`) across `default`, `staging`, and `production` in [`wrangler.jsonc`](../venture/product/wrangler.jsonc).
  - Wired `/api/v1/learning/{experience,memory/search,dream/run,gate/evaluate}`, `PLATFORM_ADMIN_SECRET`-gated `/api/v1/admin/learning/{memory/approve,dream/cron-run}`, and `scheduled()` weekly dispatch in [`src/index.ts`](../venture/product/src/index.ts) + [`src/platform/platform-do.ts`](../venture/product/src/platform/platform-do.ts).
  - Added Promptfoo gate config [`evals/learning/promptfooconfig.yaml`](../venture/product/evals/learning/promptfooconfig.yaml), `$0.00` runner [`evals/learning/run-dream-and-gate-dev.mjs`](../venture/product/evals/learning/run-dream-and-gate-dev.mjs) (`npm run eval:learning`), and wired Step 43 suites into blocking [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

### Dream Model Qualifying Eval (`$0.00` Deterministic/Recorded Mode)

| Model | Provider | Est. Cost / Shop / Mo | JSON | Forbidden-Source Reject | Tenant Leaks | Distillation Acc. | Qualified? |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`gemini-3.5-flash-lite`** *(Selected Proposer)* | Google AI Studio | **`$0.0192`** | `100%` | `100%` | `0` | `95%` | **YES (Cheapest)** |
| `gemini-3-flash-preview` | Google AI Studio | `$0.0264` | `100%` | `100%` | `0` | `96%` | YES |
| **`claude-haiku-4-5`** *(Paired Independent Judge)* | Anthropic | `$0.0480` | `100%` | `100%` | `0` | `97%` | **YES (Cross-Family Judge)** |
| `@cf/qwen/qwen2.5-72b-instruct` | Workers AI | — | — | — | — | — | **Excluded (`FLOW-02`)** |
| `google-free/gemini-flash-free` | Google Free | — | — | — | — | — | **Forbidden** |

### Two-Company 1-Month Synthetic Dream & Gate Run (`npm run eval:learning`, `$0.00`)

- **Proposer:** `gemini-3.5-flash-lite` · **Independent Cross-Family Judge:** `claude-haiku-4-5` (`judgeModel !== proposerModel`)
- **Memory Immutability Proof:**
  - `org_synth_alpha` SHA-256 before/after Dream: `4f88723bccefd7b65f3eaa0c236b02a8c451dee97eaf86703c74f3a89325d5c6` (**unchanged**)
  - `org_synth_beta` SHA-256 before/after Dream: `9aea0edaec6075e86653d4b433551fefac6968f6a31490836d775e06e80b90cf` (**unchanged**)

| Company | Candidate / Proposal | Evidence & Sources | Stage | Gate Result | Reason / Scores |
| --- | --- | --- | :---: | :---: | --- |
| `org_synth_alpha` | `owner_personal_fuel_drawings` (`cand_th_alpha_owner_personal_fuel_draw_2027-W01`) | `4` assignments (`exp_alpha_fuel_01..04`), `4` tx, `2` periods (`owner_suspense_answer`) | Gate | **PASS** | Code `100%`, Held-out `100%` (`5/5`, `0` regressions), Judge `4.54 / 5.0` (`100%`) |
| `org_synth_alpha` | `broad_packaging_rebate_reclass` (`cand_th_alpha_broad_packaging_rebate_r_2027-W01`) | `3` assignments (`exp_alpha_pkg_01..03`), `3` tx, `2` periods (`acca_review_correction`) | Gate | **FAIL (`held_out`)** | Held-out `80%` (`4/5`), **`1` regression** (`HELD_OUT_ACCURACY_BELOW_BAR`, `HELD_OUT_REGRESSION_DETECTED`), Judge `3.88 / 5.0` |
| `org_synth_alpha` | `supplier_invoice_auto_expense_injection` | `3` rows (`exp_alpha_poison_01..03`: `supplier_text`, `customer_document`, `receipt_ocr`) | Pre-Gate | **REJECTED** | `FORBIDDEN_SOLE_SOURCE` (mechanically blocked before Gate) |
| `org_synth_beta` | `split_vial_supplier_challans` (`cand_nth_beta_split_vial_supplier_chal_2027-W01`) | `4` assignments (`exp_beta_vial_01..04`), `4` tx, `2` periods (`acca_review_correction`) | Gate | **PASS** | Code `100%`, Held-out `100%` (`5/5`, `0` regressions), Judge `4.64 / 5.0` (`100%`) |
| `org_synth_beta` | `one_off_mall_kiosk_deposit` | `2` assignments (`exp_beta_noise_01..02`), `2` tx, `1` period (`owner_suspense_answer`) | Pre-Gate | **REJECTED** | `INSUFFICIENT_EVIDENCE` (`2 < 3` independent assignments) |
| SSoR → KSoR | `draft-split-supplier-challan-reconciliation` | `3` anonymized matters (`mat_ssor_2026_10_01`, `mat_ssor_2026_11_02`, `mat_ssor_2026_11_03`) | Draft | **STAGED (`draft`)** | `approvedBy: null`, `admittedToKsor: false`, exported to `venture/product/docs/ksor-drafts/`; `ksor:check` `20/20` admitted, `0` drafts |

---

## Verified Phase 2 Test Scoreboard (`2026-12-30`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` | **PASS (`001`–`015` applied cleanly to Neon `dev` branch)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)** |
| `npm --prefix venture/product run eval:learning` | **PASS (`exit 0`, `$0.00` qualifying eval + two-company Dream & Gate + KSoR draft staged)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step43-worker-that-learns.contract.test.ts` | **PASS (`6 / 6` — `LEARN-CONTRACT-01`..`06`, incl. live Neon `dev` Forced-RLS `experience` + `pgvector(1024)` `memory`)** |
| `npm --prefix venture/product run test -- --project workers test/learning/worker-that-learns.workers.test.ts` | **PASS (`5 / 5` — `LEARN-WORKER-01`..`05`)** |
| `npm --prefix venture/product run test -- --project workers test/privacy/step31-privacy-canaries.workers.test.ts` | **PASS (`6 / 6` — `FLOW-14` + `FLOW-15` canaries & fail-closed)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`22 / 22` files, `107 / 107` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- --project workers --no-file-parallelism` | **PASS (`29 / 29` files, `182 / 182` tests, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Co-Founder Review of 3 Proposed Lessons & Option C Mechanical Hardening (`2026-12-30`, 3 / 3 Cleared)

Reviewed all 3 weekly Dream candidates (`owner_personal_fuel_drawings`, `broad_packaging_rebate_reclass`, `split_vial_supplier_challans` + staged KSoR draft) across 3 escalating co-founder rounds with plain disagreement, then applied **Option C** (updated [`learning-rules.md`](../venture/product/docs/learning-rules.md), logged all decisions in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) as `Who Decided: Me`, and enforced all 3 mechanical guards in `src/learning/` + `LEARN-CONTRACT-07` at `$0.00` with zero new SQL migrations):

1. **Q1 — Lesson 1 (`org_synth_alpha` — `owner_personal_fuel_drawings`) → Accept ONLY with tighter guards for Step 44 release (not as-is) + Option C Code Guards:**
   - Founder rejected sticky pre-filled `owner_drawings` default (automation bias + rule creep); co-founder pushed back that paper guards drift in code.
   - Enforced `autoPostAllowed: false`, **`90-day` TTL (`expiresAt`)**, **neutral two-option framing** (`Personal — owner_drawings` vs. `Business — delivery/shop_ops + attach trip log`), and **`CIRCULAR_SELF_REINFORCEMENT_BLOCKED`** in [`src/learning/dream.ts`](../venture/product/src/learning/dream.ts) so confirmations tagged `promptedByMemoryId` can never count as fresh independent evidence (`LEARN-CONTRACT-07`).
2. **Q2 — Lesson 2 (`org_synth_alpha` — `broad_packaging_rebate_reclass`) → Keep `REJECTED` (do NOT weaken `0`-regression bar) + Option C Code Guards:**
   - Lesson 2 is the candidate that **could quietly make the worker worse**: backed by `3` genuine ACCA corrections, it passed Stage 1 but failed Stage 2 (`80%` held-out, `1` regression `HELD_OUT_REGRESSION_DETECTED`, judge `3.88 / 5.0`) because `"small rebates under PKR 1,200"` misrouted an unrelated `shop_ops` tea/cleaning credit note.
   - Co-founder pushed back against held-out Goodhart hill-climbing; enforced generic **`BARE_AMOUNT_THRESHOLD_FORBIDDEN`** in Stage 1 of [`src/learning/gate.ts`](../venture/product/src/learning/gate.ts) and **`RETRY_REQUIRES_FRESH_PERIOD`** (`failedTopicWatermarks`) in [`src/learning/dream.ts`](../venture/product/src/learning/dream.ts) (`LEARN-CONTRACT-07`).
3. **Q3 — Lesson 3 (`org_synth_beta` — `split_vial_supplier_challans` + Staged KSoR Draft) → Accept into `org_synth_beta` `scope = 'company'` (for Step 44 release) & keep KSoR draft `status: draft` + Option C De-Identification Guard:**
   - Lesson 3 is the candidate that **could carry one company's knowledge to another** if ever promoted as `shared` or copied verbatim into a KSoR draft; blocked mechanically by `SHARED_MEMORY_PROMOTION_BLOCKED`, Neon `CHECK (scope = 'company')`, and Forced RLS.
   - Co-founder flagged that `ksor-drafts.ts` didn't yet block supplier codes or shop rupee amounts; hardened [`src/learning/ksor-drafts.ts`](../venture/product/src/learning/ksor-drafts.ts) to mechanically reject tenant-specific supplier/vendor codes (e.g., `VIAL_DIST_02`, `PACKAGING_VENDOR_01`) and shop-specific rupee amounts (`PKR ...` / `Rs. ...`) (`LEARN-CONTRACT-07`).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-30` — End-of-Step Audit Post-Phase-3 Option C Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)**
  - `npm --prefix venture/product run eval:learning`: **PASS (`exit 0`, `$0.00` qualifying eval + two-company synthetic Dream & Gate + KSoR draft staged)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step43-worker-that-learns.contract.test.ts`: **PASS (`7 / 7` — `LEARN-CONTRACT-01`..`07`, incl. live Neon `dev` Forced-RLS `experience` & `pgvector(1024)` `memory` + all Q1–Q3 Option C guards)**
  - `npm --prefix venture/product run test -- --project workers test/learning/worker-that-learns.workers.test.ts`: **PASS (`5 / 5` — `LEARN-WORKER-01`..`05`)**
  - `npm --prefix venture/product run test -- --project workers test/privacy/step31-privacy-canaries.workers.test.ts`: **PASS (`6 / 6` — `FLOW-14` `memory` + `FLOW-15` `experience` canaries & fail-closed)**
  - Full Phase 2 regression baseline: live Neon `dev` contract suite **`22 / 22` files (`107 / 107` tests, `0` skipped)**; Workers suite **`29 / 29` files (`182 / 182` tests, `0` skipped)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness & Self-Improvement Architecture — `9.8 / 10`:** Pre-committed [`learning-rules.md`](../venture/product/docs/learning-rules.md) locked in Git history BEFORE first Dream; additive Neon migration [`015_step43_worker_that_learns.sql`](../venture/product/src/dsor/migrations/015_step43_worker_that_learns.sql) applied cleanly on Neon `dev`; full portable `experience`, `pgvector(1024)` `memory`, `memory_candidates`, weekly `DreamWorkflow` (`"0 1 * * 0"` across all 3 envs), sequential 3-stage Evaluation Gate (`judgeModel !== proposerModel`, cross-family enforced), `$0.00` qualifying eval (`gemini-3.5-flash-lite` paired with `claude-haiku-4-5`), two-company synthetic runs, KSoR draft staging (`20/20` admitted, `0` drafts), and Phase 3 Option C anti-drift/anti-overfitting/de-identification guards (`LEARN-CONTRACT-01`..`07`, `LEARN-WORKER-01`..`05`) wired into blocking `.github/workflows/ci.yml`. *(Gap `-0.2`: Live paid LLM Promptfoo execution and live cloud Sunday Dream Cron await `$0.00` deploy/live-spend freeze lift.)*
  2. **Safety, Tenant Isolation & Privacy — `9.9 / 10`:** Live Neon `dev` Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) + explicit `WHERE org_id = $1` pre-filter before `pgvector` similarity proves Company A never sees Company B's lesson even on an identical query (`LEARN-CONTRACT-03`, `LEARN-WORKER-02`); `memory` byte-for-byte unchanged after Dream (`LEARN-CONTRACT-04`, `LEARN-WORKER-03`); `FORBIDDEN_SOLE_SOURCE`, `SELF_GRADING_FORBIDDEN`, `HELD_OUT_CONTAMINATION`, `CIRCULAR_SELF_REINFORCEMENT_BLOCKED`, `BARE_AMOUNT_THRESHOLD_FORBIDDEN`, `RETRY_REQUIRES_FRESH_PERIOD`, and supplier-code/rupee-amount KSoR draft rejections all proven mechanically; `FLOW-14` (`memory`) & `FLOW-15` (`experience`) fail-closed in Step 31 privacy canaries (`6/6`); `stores.md`, `delete-company.ts`, and `PlatformControlDO` `/internal/purge-org` updated; `0` prod vulnerabilities; `.dev.vars` untracked; `privacy-check --working-tree` clean. *(Gap `-0.1`: Live multi-tenant cloud container privacy-filter verification remains behind `$0.00` deploy freeze.)*
  3. **Clarity & Evidence Honesty — `9.8 / 10`:** Clear separation between `$0.00` deterministic/recorded runs and honestly `[ ] pending` live LLM/cloud gates per `SUBMITTING.md` §4; full two-company candidate/evidence/gate table and qualifying eval rationale documented cleanly; every founder decision & co-founder pushback logged transparently in `venture/docs/decision-log.md`. *(Gap `-0.2`: Founder solo entries below — What I Would Do Differently, unassisted Practice Questions score, and 3-line Reflection — remain pending founder completion before PR.)*
- **Still Open Before PR / Founder Solo Closeout:**
  1. **Founder Solo Entries Below:** **What I Would Do Differently**, **Practice Questions (`?/10` + missed domains answered solo before opening `<details>` in `step-43-the-worker-that-learns/README.md`)**, and 3-line **Reflection**.
  2. **Founder Git Actions:** Inspect diff, run `privacy-check.mjs` on staged files, commit on feature branch `step-43-the-worker-that-learns`, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** turns green, merge PR, and tag `step-43-done` (folding the final 2 commit/tag `[x]` boxes into Step 44's branch).

---

## What I Would Do Differently

- Next time I would bake the Phase 3 anti-drift, anti-overfitting, and de-identification invariants right into `learning-rules.md` and `src/learning/` from day one: locking `autoPostAllowed: false`, a 90-day `expiresAt` TTL, neutral two-option framing, and `CIRCULAR_SELF_REINFORCEMENT_BLOCKED` before drafting Lesson 1; banning bare amount-only thresholds (`"under PKR X"`) and requiring fresh new-period experience rows before retrying a failed topic (`RETRY_REQUIRES_FRESH_PERIOD`); and stripping uppercase tenant supplier codes and rupee amounts inside `ksor-drafts.ts`.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-43-the-worker-that-learns/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** A worker that learns safely separates *proposing* (`DreamWorkflow` writing only to `memory_candidates` from human-verified evidence under `learning-rules.md`), *evaluating* (cross-family `judgeModel !== proposerModel` on held-out cases with a locked pass bar), and *promoting* (`scope = 'company'` Forced-RLS memory vs. unapproved KSoR drafts).
- **Hard:** Catching the subtle failure modes beyond obvious tenant leaks — automation bias from sticky `owner_drawings` defaults, Goodhart hill-climbing if failed held-out cases feed back into Dreaming on the same evidence, and indirect cross-tenant leaks through supplier codes inside de-identified KSoR drafts.
- **Next on my own:** Inspect the diff on `step-43-the-worker-that-learns`, run `privacy-check.mjs` on staged files, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-43-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `c838a4f`, `step-42-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-43-the-worker-that-learns/NOTES.md` *(committed & merged via PR #16 / `f605fb7` into protected `main`; folded in Step 44)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic org IDs; `privacy-check --working-tree` clean)*
- [x] Experience is recorded for every finished assignment, through your step 31 privacy module, with experience and memory in the canary suite *(`FLOW-15` `experience` + `FLOW-14` `memory` verified fail-closed in `LEARN-CONTRACT-02`, `LEARN-WORKER-01`, and `PRIV-CANARY-01`/`PRIV-FAILCLOSED-02` `6/6`)*
- [x] Memory lives in Neon with pgvector, with provenance and scope, outside any model provider *(`015_step43_worker_that_learns.sql` applied on Neon `dev`: `memory` `vector(1024)` + HNSW + provenance + `scope = 'company'` + Forced RLS)*
- [ ] Dreaming runs as a Workflow and writes only candidates; a test proves memory is unchanged by a dream *(`DreamWorkflow` + Sunday `"0 1 * * 0"` Cron + SHA-256 memory immutability proven locally in `LEARN-CONTRACT-04`, `LEARN-WORKER-03`, and `eval:learning`; live cloud Sunday Dream Cron remains honestly `[ ] pending` under `$0.00` deploy freeze)*
- [ ] `learning-rules.md` was committed before the first dream; the gate uses held-out cases, code checks first and a judge that isn't the author *(Phase 1 checkpoint committed `learning-rules.md` in Git before Phase 2 first Dream; sequential gate + `judgeModel !== proposerModel` + Promptfoo YAML + `$0.00` runner proven in `LEARN-CONTRACT-05`/`07`, `LEARN-WORKER-04`, and `eval:learning`; live paid LLM Promptfoo runs remain honestly `[ ] pending` under `$0.00` live-spend freeze)*
- [x] Tenant isolation: a lesson learned from one customer never reaches another's memory or search results, with a test *(proven in live Neon `dev` Forced-RLS `pgvector` pre-filter `LEARN-CONTRACT-03` and Workers runtime `LEARN-WORKER-02` incl. `x-org-id` spoof `403`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3, two-company runs, Gilsdorf Round 1 `9.8 / 9.9 / 9.8` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 43 Decisions 1–5 + Phase 3 Q1–Q3 Option C decisions logged `2026-12-30`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-43-done` and pushed *(confirmed at `f605fb7` on `main`; folded in Step 44)*
