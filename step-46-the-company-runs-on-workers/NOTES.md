# Step 46: The Company Runs on Workers — Notes

**Done when:** Step 46 is done when `bottleneck-map.md`, `internal-workers.md`, internal tenant `org_ledger_desk_internal`, the Support Triage and Renewal & Contract-of-Success Tracking workers (role contracts enforced in code with fail-closed `403` refusals, signed-link escalations & SLAs, idempotent replay, and Forced RLS tenant isolation), the clearly labeled synthetic 5-working-day week-away rehearsal (`week-away.md`), and additive migration `018` are complete and verified by failing-first Vitest contract + Workers tests at `$0.00`, wired into CI with `privacy-check` clean — keeping a live unreachable week away and carried-forward Step 24–45 live/external gates honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-31`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 46 commits land on feature branch `step-46-the-company-runs-on-workers` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-46-the-company-runs-on-workers` before committing Phase 1)*
  - `git log -1 --oneline`: `212f3ca Merge pull request #18 from abdullahN111/step-45-your-moat`
  - Latest tag: `step-45-done` confirmed directly on `212f3ca1be82eed903800cf7206b2d74459e541b`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 46's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-45-your-moat/NOTES.md`](../step-45-your-moat/NOTES.md) citing `PR #18 / 212f3ca / step-45-done`, while keeping Step 45's 2 honest live-freeze items (live paid frontier-LLM Promptfoo edge-case comparison & live Intuit Developer Sandbox OAuth execution) unchecked `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 46 real live unreachable 5-working-day founder week away with live customers — **`[ ] pending`** under `$0.00` deploy & live-customer freeze (deterministic 5-working-day `SYNTHETIC REHEARSAL — PRE-DEPLOY` logged in `venture/docs/operations/week-away.md` with real stalls caught and fixed at `$0.00`).
  - Carried forward: Step 24–45 live/external gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-31`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, `src/` implementation code, or migration `018`:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — First Two Internal Operations on Workers *(Founder Call First)*** | **Option A:** Hand **Support Triage Worker** (`internal-support-triage`: answers routine docs/KSoR/status questions, runs `triageBugReport()` for `Sev-2`/`Sev-3`; must escalate `Sev-0`/`Sev-1`, billing/refunds, or unapproved accounting advice) and **Renewal & Contract-of-Success Tracking Worker** (`internal-renewal-tracker`: tracks upcoming 30-day renewals and pilot Month-1→Month-2 transitions, drafts replay-safe renewal reminders and contract-of-success review packs; must escalate pricing concessions, SLA breaches, or churn risks) to internal AI Workers first. |
| **2** | **Internal Tenant & Cross-Tenant Read Boundary** | Register **`org_ledger_desk_internal`** on our own platform under the exact same Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) walls and DO isolation (`company:org_ledger_desk_internal:platform`) as customer tenants, with **zero raw customer ledger, receipt, PII, or foreign `org_id` reads** (reads strictly internal tenant tables, public admitted KSoR docs, and sanitized contract-scoped metadata). |
| **3** | **Escalation Roles & Response SLAs** | Escalate by role only (zero PII) through `src/approvals/signed-links.ts` (failing closed if unapproved, wrong role, tampered, or expired): **`ops_backup_delegate`** / **`trusted_helper`** (`< 24h` routine renewal/support escalations), **`acca_domain_reviewer`** (`< 4h` urgent accounting/review escalations), and **`founder_emergency_only`** (`< 30m` waking PKT / `< 4h` overnight for `Sev-0` emergencies). |
| **4** | **Honest 5-Working-Day Week Away (Option A)** | Run and log a deterministic 5-working-day synthetic week-away rehearsal (`Day 1`–`Day 5`) in `venture/docs/operations/week-away.md` clearly labeled **`SYNTHETIC REHEARSAL — PRE-DEPLOY`**, capturing real stalls surfaced with root causes and fixes, while keeping the live unreachable 5-working-day week away honestly **`[ ] pending`** until customers and the deploy freeze lift. |
| **5** | **Additive Migration `018` & 3-Phase Plan** | Approve additive Neon migration **`018_step46_internal_workers.sql`** (Forced RLS under `ledger_desk_app`, wired into `stores.md`, `delete-company.ts`, and `PlatformControlDO /internal/purge-org`) on feature branch `step-46-the-company-runs-on-workers` (Phase 1: housekeeping + decision log + docs + failing-first tests, zero `src/` edits/migration run; Phase 2: migration `018` + implementation + `week-away.md` + CI; Phase 3: co-founder challenge + Dr. Gilsdorf audit + founder solo closeout). |

---

## Phase 1 Summary — Housekeeping, Decision Log, Specs & Failing-First Tests (`2026-12-31`, Zero `src/` Code & Zero Migration `018` Execution Yet)

- Folded Step 45's final 2 `[x]` commit/tag boxes into [`step-45-your-moat/NOTES.md`](../step-45-your-moat/NOTES.md) (`PR #18` / `212f3ca` / `step-45-done`), keeping Step 45's 2 honest live-freeze items (live paid frontier-LLM Promptfoo edge-case comparison & live Intuit Developer Sandbox OAuth execution) unchecked `[ ]`.
- Logged all 5 Step 46 Locked Founder Decisions (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, `src/` implementation, or migration `018`.
- Authored Phase 1 operational and role-contract specs (zero PII, roles & anonymized slugs only):
  - [`venture/docs/operations/bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md) — complete 8-item founder bottleneck inventory ranked by 1-week stall cost, rationale for handing off Support Triage & Renewal Tracking first, and named escalation roles/SLAs during a 5-day absence.
  - [`venture/product/docs/internal-workers.md`](../venture/product/docs/internal-workers.md) — `org_ledger_desk_internal` Forced-RLS isolation boundary (`ledger_desk_app`, zero raw customer reads), signed HMAC-SHA256 escalation SLAs (`ops_backup_delegate < 24h`, `acca_domain_reviewer < 4h`, `founder_emergency_only < 30m waking / < 4h overnight`), exact allowlists/hard refusals for `internal-support-triage` & `internal-renewal-tracker`, and planned migration `018` & `/api/v1/admin/internal-ops/*` API contract.
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step46-internal-workers.contract.test.ts`](../venture/product/test/contract/step46-internal-workers.contract.test.ts) (`INTW-CONTRACT-01`..`07`) and failing-first Cloudflare Workers runtime suite [`venture/product/test/operations/internal-workers.workers.test.ts`](../venture/product/test/operations/internal-workers.workers.test.ts) (`INTW-WORKER-01`..`06`) with **zero `src/` edits, zero migration `018` creation/execution, and zero `vitest.config.ts` edits** (already matched by `test/contract/**/*.test.ts` and `test/operations/**/*.workers.test.ts`).
- **Verified Phase 1 Checks (`2026-12-31`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step46-internal-workers.contract.test.ts`: **RED PROOF CONFIRMED (`7 failed (7)` — `INTW-CONTRACT-01..02` missing `018_step46_internal_workers.sql`; `INTW-CONTRACT-03..06` missing `src/operations/internal-workers.ts`; `INTW-CONTRACT-07` missing `venture/docs/operations/week-away.md`)**
  - `npm --prefix venture/product run test -- --project workers test/operations/internal-workers.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `INTW-WORKER-01` returning `404` on unimplemented `/api/v1/admin/internal-ops/bootstrap`; `INTW-WORKER-02..06` returning `401` on unimplemented `/api/v1/admin/internal-ops/*`, with `POST /api/v1/expenses` setup in `INTW-WORKER-05` cleanly succeeding)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `7` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` files edited, `0` academy-owned files edited, `0` SQL migrations created/run)**

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `212f3ca`, `step-45-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-46-the-company-runs-on-workers/NOTES.md` *(Phase 1 in progress; pending commit/PR on `step-46-the-company-runs-on-workers`)*
- [ ] No secrets, no real person's personal details and no customer data are committed *(to be verified after Phase 1 & Phase 2/3 checks)*
- [x] `bottleneck-map.md` lists what runs through you and what a week's absence would stall *([`venture/docs/operations/bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md))*
- [ ] At least two of your own operations run as AI Workers on your platform, with role contracts and escalation paths, tested *(role contracts written in `venture/product/docs/internal-workers.md` + failing-first tests in Phase 1; Phase 2 implementation pending)*
- [ ] `week-away.md` records a real week (or five working days) with you unreachable, what stalled, and the fixes *(Phase 2 logs clearly labeled `SYNTHETIC REHEARSAL — PRE-DEPLOY`; real live unreachable 5-working-day week away remains honestly `[ ] pending` until customers and deploy freeze lift)*
- [ ] Tenant isolation: your internal workers run as your own company's tenant and can't read customers' data beyond what their contract allows, with a test *(Phase 1 failing-first tests written; Phase 2 implementation pending)*
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when recorded; Phase 2/3 Gilsdorf grades & founder closeout pending)*
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(Phase 3 founder solo entry)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 46 Decisions 1–5 logged `2026-12-31`, `Who Decided: Me`)*
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own *(Phase 3 founder solo entry)*
- [ ] Tagged `step-46-done` and pushed *(held until PR merges green on protected `main`)*
