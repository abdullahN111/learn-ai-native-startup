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
