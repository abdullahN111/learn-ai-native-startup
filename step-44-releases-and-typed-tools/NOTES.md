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

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `f605fb7`, `step-43-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-44-releases-and-typed-tools/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] Immutable releases with manifests, a canary on about one assignment in ten, and rollback, with tests, and no release promoted that fails the step 31 canary suite
- [ ] One repeated activity turned into a typed tool that calls no model, specified and approved by you
- [ ] A learning budget with stop rules
- [ ] `learning-report.md` gives the verified autonomy rate and cost per assignment before and after, from measured numbers
- [ ] Tenant isolation: a company's release and canary only ever run on that company's assignments, with a test
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 44 Decisions 1–5 logged `2026-12-30`, `Who Decided: Me`)*
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-44-done` and pushed
