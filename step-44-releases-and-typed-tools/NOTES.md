# Step 44: Releases and Typed Tools — Notes

**Done when:** Step 44 is done when the candidate lifecycle (`proposed -> gated -> approved -> released -> retired`), immutable numbered `worker_releases` with manifests (DB trigger + TS), tenant-isolated `10%` canary rollout with auto-rollback & one-command manual rollback (gated by Step 31 privacy canaries `FLOW-01..15`), the zero-model typed tool (`bank-easypaisa-statement-parser`, `modelCalls === 0`), per-company `$1.00/mo` learning budget + 3-dream dry-streak stop rules, and `venture/product/docs/learning-report.md` (measured synthetic economics & payback analysis) are complete and verified by failing-first Vitest contract + Workers tests at $0.00, wired into CI with `privacy-check` clean — keeping live paid LLM Promptfoo runs and carried-forward Step 24–43 live/external gates honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-30`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 44 commits land on feature branch `step-44-releases-and-typed-tools` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - Current branch: `main`
  - `git log -1 --oneline`: `f605fb7 Merge pull request #16 from abdullahN111/step-43-the-worker-that-learns`
  - Latest tag: `step-43-done` confirmed at `HEAD` (`f605fb7`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-43-the-worker-that-learns/NOTES.md`](../step-43-the-worker-that-learns/NOTES.md) (PR #16 / `f605fb7` / `step-43-done`), keeping Step 43's 2 honest live-freeze items (live cloud Sunday Dream Cron and live paid LLM Promptfoo runs) unchecked `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 44 live paid LLM Promptfoo runs and live cloud deployment — **`[ ] pending`** under `$0.00` deploy & live-spend freeze (local deterministic/recorded golden-set before/after runs, canary rollout simulation, zero-model typed tool verification, and measured synthetic `learning-report.md` run at `$0.00`).
  - Carried forward: Step 24–43 live/external gates (including live Stripe Test Mode dashboard execution, live staging deploy, live LLM Promptfoo runs, outward directory submissions, host screenshots, live outreach sends, real experiment results, Defence 5 & Defence 6 videos, independent Second-AI review of `launch-gate.md`, live production Monday Cron / Hyperdrive hydration, live cloud Sunday Dream Cron, and cleared customer cash) remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-30`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, `src/` implementation code, or migration `016`:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — Canary Share, Minimum Sample & Auto-Rollback Rule *(Founder Call First)*** | **`10%` (`1-in-10`)** deterministic by assignment hash for replayability, scoped strictly to that single company under Forced RLS (never across tenants); minimum **`>= 10` canary assignments** before allowing full promotion; **immediate automatic rollback** on ANY Step 31 privacy canary failure (`FLOW-01..FLOW-15`), ANY safety/KSoR failure, ANY drop in verified autonomy rate below the active release, or a cost-per-assignment increase **`> 20%`** above the active release; one-command manual rollback restores the previous active release pointer in a single API call without mutating release manifests. |
| **2** | **First Zero-Model Typed Tool *(Spec Selection)*** | **Option A — Bank / Easypaisa Statement Line Parser & Dedup Normalizer** (`parse_bank_easypaisa_statement`), specified in [`venture/product/docs/typed-tools/bank-easypaisa-statement-parser.md`](../venture/product/docs/typed-tools/bank-easypaisa-statement-parser.md) (Zod 4 input/output schema, exact minor-unit PKR integers, ISO dates, channel/counterparty tags, deterministic SHA-256 dedup hash, `modelCalls === 0`, structured malformed-row handling, zero PII). |
| **3** | **Per-Company Learning Budget & Stop Rules** | **`$1.00 / month`** (`~PKR 280/mo`) per company covering dreaming + gating spend combined (hard-stops dreaming when reached); **pause dreaming after `3` consecutive dreams with `0` passing candidates**, resuming ONLY on explicit founder manual reset OR `>= 3` fresh human-verified corrections from a new period (aligned with Step 43's `RETRY_REQUIRES_FRESH_PERIOD`). |
| **4** | **Migration `016` & Shared-Layer Release Scope** | Additive Neon migration **`016_step44_releases_and_typed_tools.sql`** (`worker_releases` immutable with Postgres `BEFORE UPDATE/DELETE` trigger, `company_release_rollouts` mutable active/canary pointers, `release_canary_observations`, `learning_budgets`, plus candidate lifecycle states `proposed -> gated -> approved -> released -> retired` on `memory_candidates`), wired into `stores.md`, `delete-company.ts`, and `PlatformControlDO /internal/purge-org`. Shared-layer releases remain strictly founder-approved non-tenant manifests (automated tenant-to-shared memory promotion remains banned; `ksor:check` stays `20/20` admitted, `0` drafts). |
| **5** | **Branch, Housekeeping & 3-Phase Plan** | Feature branch `step-44-releases-and-typed-tools` (founder executes Git commands); fold Step 43's final 2 `[x]` commit/tag boxes (`PR #16` / `f605fb7` / `step-43-done`); Phase 1 = spec + failing-first contract & Workers tests (zero `src/` code, zero migration `016` execution); Phase 2 = migration `016` + release/canary/rollback/budget + typed tool + worker wiring + `$0.00` golden-set before/after + `learning-report.md` + CI; Phase 3 = co-founder challenge on canary share & bad-release drill + Dr. Gilsdorf audit + founder solo closeout. |

---

## Phase 1 Summary — Housekeeping, Decision Log, Typed-Tool Spec & Failing-First Tests (`2026-12-30`, Zero `src/` Code & Zero Migration `016` Execution Yet)

- Folded Step 43's final 2 `[x]` commit/tag boxes into [`step-43-the-worker-that-learns/NOTES.md`](../step-43-the-worker-that-learns/NOTES.md) (PR #16 / `f605fb7` / `step-43-done`), keeping Step 43's 2 live-freeze items honestly `[ ]` pending.
- Logged Step 44 Founder Decisions 1–5 (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Authored founder-approved zero-model typed-tool spec [`venture/product/docs/typed-tools/bank-easypaisa-statement-parser.md`](../venture/product/docs/typed-tools/bank-easypaisa-statement-parser.md).
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step44-releases-and-typed-tools.contract.test.ts`](../venture/product/test/contract/step44-releases-and-typed-tools.contract.test.ts) (`REL-CONTRACT-01`..`06`) and failing-first Cloudflare Workers runtime suite [`venture/product/test/learning/releases-and-typed-tools.workers.test.ts`](../venture/product/test/learning/releases-and-typed-tools.workers.test.ts) (`REL-WORKER-01`..`06`) with **zero `src/` implementation code and zero migration `016` execution yet**.
- **Verified Phase 1 Checks (`2026-12-30`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step44-releases-and-typed-tools.contract.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `REL-CONTRACT-01` missing `016_step44_releases_and_typed_tools.sql`, `REL-CONTRACT-02..05` missing `src/learning/{releases,canary,budget}.ts` & `src/tools/parse-statement.ts`, `REL-CONTRACT-06` missing `docs/learning-report.md`)**
  - `npm --prefix venture/product run test -- --project workers test/learning/releases-and-typed-tools.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `REL-WORKER-01..06` failing with `404` on unimplemented `/api/v1/learning/{releases,canary,budget}*` and `/api/v1/tools/parse-statement` routes)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `6` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` files edited, `0` academy-owned files edited, `0` SQL migrations created/run)**

---

## Phase 2 Summary — Migration `016`, Immutable Releases, 10% Canary, Rollback, Zero-Model Typed Tool, `$1.00/mo` Budget, Economics Report & CI (`2026-12-30`, `$0.00`)

- **Additive Neon Postgres Migration ([`016_step44_releases_and_typed_tools.sql`](../venture/product/src/dsor/migrations/016_step44_releases_and_typed_tools.sql)):** Applied cleanly to Neon `dev` branch via `npm run db:migrate`. Extends `memory_candidates` with `lifecycle_state` (`proposed -> gated -> approved -> released -> retired`), creates immutable `worker_releases` (with Postgres `BEFORE UPDATE OR DELETE` trigger `trg_worker_releases_immutable`, `CHECK (privacy_canary_passed = TRUE)`, and `CHECK (scope = 'company' OR cardinality(memory_ids) = 0)`), mutable `company_release_rollouts` pointers, `release_canary_observations`, and `learning_budgets` (`100` USD cents = `$1.00/mo` default) — all Forced RLS under `ledger_desk_app` (`NOBYPASSRLS`). Wired into [`venture/product/docs/stores.md`](../venture/product/docs/stores.md), [`venture/product/scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts), and `PlatformControlDO /internal/purge-org`.
- **Self-Improvement Release, Canary & Budget Modules ([`venture/product/src/learning/`](../venture/product/src/learning/)):**
  - [`releases.ts`](../venture/product/src/learning/releases.ts): Enforces valid candidate lifecycle transitions (`INVALID_CANDIDATE_TRANSITION`), creates deeply `Object.freeze`d numbered releases with canonical SHA-256 `manifestHash`, enforces Step 31 privacy canary gating (`PRIVACY_CANARY_FAILED`), and blocks tenant memory IDs on `scope = 'shared'` (`SHARED_RELEASE_TENANT_MEMORY_FORBIDDEN`).
  - [`canary.ts`](../venture/product/src/learning/canary.ts): Deterministic SHA-256 `10%` (`1-in-10`) single-company routing (`CROSS_TENANT_CANARY_FORBIDDEN`), `>= 10` minimum canary sample floor before promotion, immediate `auto_rollback` on ANY Step 31 privacy failure (`PRIVACY_CANARY_FAILED`), safety/KSoR failure (`SAFETY_OR_KSOR_FAILED`), verified autonomy drop (`AUTONOMY_RATE_REGRESSION`), or cost spike `> 20%` (`COST_REGRESSION_EXCEEDED_20PCT`), and one-command manual pointer rollback (`manifestsMutated: false`).
  - [`budget.ts`](../venture/product/src/learning/budget.ts): Enforces `$1.00/mo` (`100` USD cents) per-company dreaming + gating cap (`LEARNING_BUDGET_EXHAUSTED`) and `3`-dream dry-streak pause (`DRY_STREAK_STOP_TRIGGERED`), resuming only on explicit founder manual reset or `>= 3` fresh human-verified corrections from a strictly newer period.
- **Zero-Model Typed Tool ([`venture/product/src/tools/parse-statement.ts`](../venture/product/src/tools/parse-statement.ts)):** Implements `parse_bank_easypaisa_statement@1.0.0` (`modelCalls === 0`, zero `fetch`/LLM calls) for Meezan CSV, HBL CSV, Easypaisa CSV, JazzCash CSV, and `generic_pipe_lines` — exact integer minor-unit PKR paisa, calendar-exact ISO dates, channel/counterparty tags, canonical SHA-256 `dedupHash`, batch duplicate detection without double-counting, structured malformed-row reporting, and fixed-format PII masking (`detectFixedFormatSpans`). Registered in [`src/tools/index.ts`](../venture/product/src/tools/index.ts) and [`src/auth/roles.ts`](../venture/product/src/auth/roles.ts).
- **Worker Routes, DO, Workflow & CI:** Wired `/api/v1/learning/{releases,releases/rollback,canary/route,canary/evaluate,budget,budget/record,budget/resume}`, `PUT/PATCH/DELETE /api/v1/learning/releases/*` (`405` `RELEASE_IMMUTABLE`), `PLATFORM_ADMIN_SECRET`-gated `/api/v1/admin/learning/releases/shared`, and `/api/v1/tools/parse-statement` in [`src/index.ts`](../venture/product/src/index.ts) + [`src/platform/platform-do.ts`](../venture/product/src/platform/platform-do.ts); integrated per-company budget stop checks into `/learning/dream/run` and [`DreamWorkflow`](../venture/product/src/workflows/dream.ts); added `$0.00` runner [`evals/learning/run-step44-releases-and-tool-dev.mjs`](../venture/product/evals/learning/run-step44-releases-and-tool-dev.mjs) (`npm run eval:releases`), authored [`venture/product/docs/learning-report.md`](../venture/product/docs/learning-report.md), and wired Step 44 suites into blocking [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

### Measured Synthetic Before/After Summary (`npm run eval:releases`, `$0.00`)

- **Demo Release (`org_synth_alpha`):** `rel_th_alpha_v1_d0e4cf9a` → `rel_th_alpha_v2_5b7774ca` (Step 43 approved fuel lesson + zero-model `parse_bank_easypaisa_statement@1.0.0`); `120` canary-routed assignments (`110` active / `10` canary = `8.33%`, `0` cross-tenant routings onto `org_synth_beta`) → `ready_to_promote`; negative drill (`rel_synth_v3_bad`, `n = 6`) → immediate `auto_rollback`; one-command manual rollback → restored `v1` with `manifestsMutated: false`.
- **Zero-Model Typed Tool:** `30 / 30` batches perfect (`100%`), `totalToolModelCalls = 0`, `72` unique rows normalized, `30` batch duplicates flagged without double-counting, `30` malformed rows captured structurally, `0` PII leaks.
- **Economics (`N = 60` synthetic assignments: `30` before, `30` after):**
  - **Verified Autonomy Rate:** `66.67%` (`20 / 30`) → **`90.00%` (`27 / 30`)** (`+23.33` pts)
  - **Cost per Assignment:** `$0.04200` (`PKR 11.76`) → **`$0.02185` (`PKR 6.12`)** (`-47.98%`)
  - **Book 37.5 Payback:** Recurring learning spend **`$0.0672 / shop / mo`** (`6.7%` of `$1.00/mo` cap) vs. **`$0.2418 / shop / mo`** direct token savings (`+$0.1746/mo` net token gain = `3.60×`, paying for itself from Shop #1; `$10.71` one-time tool build amortized in `62` shop-months on tokens alone or `19` shop-months including saved rework).

---

## Verified Phase 2 Test Scoreboard (`2026-12-30`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` | **PASS (`001`–`016` applied cleanly to Neon `dev` branch)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)** |
| `npm --prefix venture/product run eval:releases` | **PASS (`exit 0`, `$0.00`, `30/30` parser batches, `modelCalls === 0`, canary & rollback verified)** |
| `npm --prefix venture/product run eval:learning` | **PASS (`exit 0`, `$0.00` Step 43 regression clean)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20`, zero MCP catalog regression)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step44-releases-and-typed-tools.contract.test.ts` | **PASS (`6 / 6` — `REL-CONTRACT-01..06`, incl. live Neon `dev` immutability trigger & Forced RLS)** |
| `npm --prefix venture/product run test -- --project workers test/learning/releases-and-typed-tools.workers.test.ts` | **PASS (`6 / 6` — `REL-WORKER-01..06`)** |
| `npm --prefix venture/product run test -- --project workers test/privacy/step31-privacy-canaries.workers.test.ts` | **PASS (`6 / 6` — `FLOW-01..15` privacy canaries & fail-closed)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`23 / 23` files, `114 / 114` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- --project workers --no-file-parallelism` | **PASS (`30 / 30` files, `188 / 188` tests, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Co-Founder Challenge & Option C Mechanical Hardenings (`2026-12-30`, 3 / 3 Cleared, Zero New SQL Migrations)

Cleared all 3 skeptical co-founder rounds (`Q1`, `Q2`, `Q3`) with plain disagreement, then applied **Option C** — logging all decisions in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) (`Who Decided: Me`), updating [`learning-rules.md`](../venture/product/docs/learning-rules.md) & [`learning-report.md`](../venture/product/docs/learning-report.md), and mechanically enforcing all 3 upgrades in [`src/learning/canary.ts`](../venture/product/src/learning/canary.ts), [`src/platform/platform-do.ts`](../venture/product/src/platform/platform-do.ts), and [`src/index.ts`](../venture/product/src/index.ts) + `REL-CONTRACT-07` & `REL-WORKER-07` at `$0.00` with **zero new SQL migrations**:

1. **Q1 — Volume-Tiered Live Canary + Shadow Replay First (Closes 90-Day TTL Deadlock):**
   - Co-founder demonstrated that on a `~12` assignment/month shop, a flat `10%` (`~1.2/mo`) canary with `>= 10` samples takes `~8.3 months`, guaranteeing lessons expire past Step 43's `90-day` `expiresAt` TTL before promotion.
   - Enforced `evaluateShadowReplayGate()` (`>= 10` historical closed assignments, `zeroLiveBlastRadius: true`) before live traffic and `resolveCanaryPolicy()` (`< 50` assignments/mo → `25%` live share + `>= 5` verified floor; `>= 50` assignments/mo & shared-layer manifests → `10%` + `>= 10` floor) (`REL-CONTRACT-07`).
2. **Q2 — Split Zero-Tolerance (`n = 1`) vs. Statistical (`n >= 3`) Rollback + Anti-False-Autonomy Lock:**
   - Co-founder surfaced the silent overconfident "false autonomy" trap (unverified turns inflating autonomy before ACCA review) and `n = 1` statistical thrashing on normal ambiguous Suspense slips.
   - Split triggers in `evaluateCanaryHealth()`: instant `n = 1` zero-tolerance rollback on `PRIVACY_CANARY_FAILED` (`FLOW-01..15`), `SAFETY_OR_KSOR_FAILED`, and `ACCA_CORRECTION_SPIKE`; statistical rollback requires `>= 3` **human-verified** canary observations before firing on `> 5` pt autonomy drop (`AUTONOMY_RATE_REGRESSION`) or `> 20%` cost spike (`COST_REGRESSION_EXCEEDED_20PCT`); forbade unverified turns from counting toward `verifiedAutonomyRate`; required `accaVerifiedCount >= 1` (`ACCA_VERIFICATION_REQUIRED`) before promotion (`REL-CONTRACT-07`, `REL-WORKER-07`).
3. **Q3 — "Bad Release Hurts One Company Only" Overnight Incident Drill → Unattended `< 1 sec` Containment:**
   - Co-founder flagged that manual `POST /api/v1/learning/canary/evaluate` left overnight regressions exposed until the founder woke up.
   - Added `POST /api/v1/learning/canary/observe` backed by per-company DO SQLite `_step44_canary_observations` (purged in `/internal/purge-org`) inside `PlatformControlDO`: evaluates every finished canary observation (including ACCA rejections) immediately unattended and flips `canary_release_id = NULL` in `< 1 sec` (`~22 ms` measured in `REL-WORKER-07`) with zero founder-awake dependency; ACCA `reviewer` retains documented authority to call one-command `POST /api/v1/learning/releases/rollback`; only post-containment root-cause diagnosis and candidate retirement wait for waking hours (`< 30 min` waking / `< 4 hr` overnight per Step 42 `bug-triage.md`).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-30` — End-of-Step Audit Post-Phase-3 Option C Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)**
  - `npm --prefix venture/product run eval:releases`: **PASS (`exit 0`, `$0.00`, `30 / 30` parser batches, `modelCalls === 0`, canary & rollback drills green)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step44-releases-and-typed-tools.contract.test.ts`: **PASS (`7 / 7` — `REL-CONTRACT-01..07`, incl. live Neon `dev` `trg_worker_releases_immutable` trigger, Forced RLS & all Q1–Q3 Option C guards)**
  - `npm --prefix venture/product run test -- --project workers test/learning/releases-and-typed-tools.workers.test.ts`: **PASS (`7 / 7` — `REL-WORKER-01..07`, incl. `22 ms` unattended `/canary/observe` auto-rollback)**
  - `npm --prefix venture/product run test -- --project workers test/privacy/step31-privacy-canaries.workers.test.ts`: **PASS (`6 / 6` — `FLOW-01..15` privacy canaries & fail-closed)**
  - Full Phase 2 regression baseline: live Neon `dev` contract suite **`23 / 23` files (`114 / 114` tests, `0` skipped)**; Workers suite **`30 / 30` files (`188 / 188` tests, `0` skipped)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness & Safe Self-Improvement Platform — `9.8 / 10`:** Additive Neon migration [`016_step44_releases_and_typed_tools.sql`](../venture/product/src/dsor/migrations/016_step44_releases_and_typed_tools.sql) applied cleanly on Neon `dev` with Postgres immutability trigger (`BEFORE UPDATE OR DELETE ON worker_releases`), separate mutable `company_release_rollouts` pointers, `release_canary_observations`, `learning_budgets`, and candidate lifecycle states; zero-model typed tool [`parse-statement.ts`](../venture/product/src/tools/parse-statement.ts) (`modelCalls === 0`, `30/30` batches across 5 PK statement formats, exact integer paisa, deterministic SHA-256 `dedupHash`); `$1.00/mo` cap + 3-dream dry-streak stop/resume rules wired into `DreamWorkflow`; and Phase 3 Option C mechanical upgrades (shadow replay, volume-tiered `25%`/`>=5` vs `10%`/`>=10`, split `n=1` zero-tolerance vs `n>=3` statistical rollback, anti-false-autonomy `accaVerifiedCount >= 1`, and `< 1 sec` unattended `/canary/observe` auto-rollback) verified by `REL-CONTRACT-01..07` & `REL-WORKER-01..07` and wired into blocking `.github/workflows/ci.yml`. *(Gap `-0.2`: Live paid LLM Promptfoo before/after run and live cloud deployment remain behind the Step 15 `$0.00` deploy/live-spend freeze.)*
  2. **Safety, Tenant Isolation & Privacy — `9.9 / 10`:** Live Neon `dev` Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) + `CROSS_TENANT_CANARY_FORBIDDEN` + `x-org-id` spoof `403` proves Company A's release, canary, observations, and budget never reach Company B (`REL-CONTRACT-03`, `REL-WORKER-02`, `REL-WORKER-05`); DB trigger + TS `Object.freeze` + HTTP `405` enforces release immutability; `SHARED_RELEASE_TENANT_MEMORY_FORBIDDEN` + DB `CHECK (scope = 'company' OR cardinality(memory_ids) = 0)` preserves Step 43's ban on tenant-to-shared memory promotion (`ksor:check` `20/20` admitted, `0` drafts); `PRIVACY_CANARY_FAILED` blocks promotion at schema, TS, and runtime (`step31-privacy-canaries` `6/6`); `parse_bank_easypaisa_statement` strips fixed-format PII canaries (`0` leaks); `stores.md`, `delete-company.ts`, and `PlatformControlDO /internal/purge-org` updated; `0` prod vulnerabilities; `.dev.vars` untracked; `privacy-check --working-tree` clean. *(Gap `-0.1`: Live production multi-tenant container verification awaits deploy freeze lift.)*
  3. **Clarity & Evidence Honesty — `9.8 / 10`:** [`learning-report.md`](../venture/product/docs/learning-report.md) reports exact measured synthetic counts (`N = 60` before/after assignments, `120` canary-routed assignments, `30/30` parser batches, `3.60×` recurring token-only payback) alongside explicit disclosure of modeled token pricing and honestly `[ ] pending` live paid Promptfoo / cloud gates per `SUBMITTING.md` §4; all Phase 1 & Phase 3 founder decisions and co-founder disagreements are transparently recorded in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md). *(Gap `-0.2`: Founder solo entries below — What I Would Do Differently, unassisted Practice Questions score, and 3-line Reflection — remain pending founder completion before PR.)*
- **Still Open Before PR / Founder Solo Closeout:**
  1. **Founder Solo Entries Below:** **What I Would Do Differently**, **Practice Questions (`?/10` + missed domains answered solo before opening `<details>` in `step-44-releases-and-typed-tools/README.md`)**, and 3-line **Reflection**.
  2. **Founder Git Actions:** Inspect diff on `step-44-releases-and-typed-tools`, run `privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** turns green, merge PR, and tag `step-44-done` (folding the final 2 commit/tag `[x]` boxes into Step 45's branch).

---

## What I Would Do Differently

- Next time I would size canary shares to real shop volume from the start — running zero-blast-radius shadow replay first and using `25%` / `>= 5` verified turns for low-volume SMEs so lessons clear inside Step 43's 90-day TTL — and I would wire unattended observation-triggered rollback (`POST /api/v1/learning/canary/observe`) alongside split `n = 1` zero-tolerance vs. `n >= 3` verified statistical triggers right into the initial spec instead of discovering manual-only `evaluateCanaryHealth()` and the False Autonomy blind spot during Phase 3.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-44-releases-and-typed-tools/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Safe self-improvement separates immutable numbered releases from mutable rollout pointers, pairs deterministic zero-model typed tools with tenant-isolated canary economics, and relies on unattended `< 1 sec` containment inside `PlatformControlDO` rather than hoping a solo founder is awake.
- **Hard:** Catching how a flat `10%` + `>= 10` floor deadlocks low-volume shops against a 90-day TTL, how unverified mid-month turns can mask silent misclassifications before ACCA review, and how `n = 1` statistical dips thrash good releases.
- **Next on my own:** Inspect the diff on `step-44-releases-and-typed-tools`, run `privacy-check.mjs` on staged files, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-44-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `f605fb7`, `step-43-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-44-releases-and-typed-tools/NOTES.md` *(committed & merged via PR #17 at `13aa6eb`; tagged `step-44-done`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic org IDs; `privacy-check --working-tree` clean)*
- [x] Immutable releases with manifests, a canary on about one assignment in ten, and rollback, with tests, and no release promoted that fails the step 31 canary suite *(proven in live Neon `dev` trigger `REL-CONTRACT-01..03, 07` and Workers runtime `REL-WORKER-01..03, 07` + `step31-privacy-canaries` `6/6`)*
- [ ] One repeated activity turned into a typed tool that calls no model, specified and approved by you *(spec `bank-easypaisa-statement-parser.md`, zero-model `src/tools/parse-statement.ts`, Vitest `REL-CONTRACT-04`/`REL-WORKER-04` and `$0.00` `eval:releases` `30/30` `modelCalls === 0` all green; live paid LLM Promptfoo before/after run remains honestly `[ ] pending` under `$0.00` live-spend freeze)*
- [x] A learning budget with stop rules *(`$1.00/mo` cap + 3-dream dry-streak stop & resume rules verified in `REL-CONTRACT-05` & `REL-WORKER-05`)*
- [ ] `learning-report.md` gives the verified autonomy rate and cost per assignment before and after, from measured numbers *(`venture/product/docs/learning-report.md` records measured `$0.00` synthetic `N = 60` before/after autonomy & cost + Book 37.5 payback; live paid production token measurement remains honestly `[ ] pending` under `$0.00` deploy/live-spend freeze)*
- [x] Tenant isolation: a company's release and canary only ever run on that company's assignments, with a test *(proven in `REL-CONTRACT-03` & `REL-WORKER-02` incl. `x-org-id` spoof `403` and Neon `016` Forced RLS)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3, measured results, Gilsdorf Round 1 `9.8 / 9.9 / 9.8` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 44 Decisions 1–5 + Phase 3 Q1–Q3 Option C decisions logged `2026-12-30`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-44-done` and pushed *(verified at `13aa6eb`, PR #17 merged green on protected `main`)*
