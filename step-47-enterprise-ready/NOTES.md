# Step 47: Enterprise Ready — Notes

**Done when:** Step 47 is done when enterprise docs (gap-analysis, support-playbook, service-levels, demo), buyer/product docs (incl. Step 31 privacy filter measured P/R & limits), `@better-auth/sso` OIDC+SAML per-company SSO (`SEC-02` & domain-hijack safe), `org_ledger_desk_sandbox` nightly-reset Cron + demo endpoints, and additive migration `019` are complete and verified by failing-first Vitest contract + Workers + cross-tenant tests at `$0.00`, wired into CI with `privacy-check` clean and mock procurement call logged — keeping live external IdPs, multi-month prod uptime, formal SOC 2, DPAs, MFA, and live procurement calls honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-31`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / real company names / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 47 commits land on feature branch `step-47-enterprise-ready` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-47-enterprise-ready` before committing Phase 1)*
  - `git log -1 --oneline`: `5d48e68 Merge pull request #19 from abdullahN111/step-46-the-company-runs-on-workers`
  - Latest tag: `step-46-done` confirmed directly on `5d48e68`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 47's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-46-the-company-runs-on-workers/NOTES.md`](../step-46-the-company-runs-on-workers/NOTES.md) citing `PR #19 / 5d48e68 / step-46-done`, while keeping Step 46's live unreachable 5-working-day week away honestly `[ ]` pending.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 47 live external IdP connections (Okta / Entra ID / Google Workspace), live multi-month production uptime history, formal CPA SOC 2 Type I/II audit, executed vendor DPAs (`REM-01`), live MFA (`REM-04`), decoupled external `/status` host, and live enterprise procurement calls — **`[ ] pending`** under `$0.00` deploy & live-spend freeze.
  - Carried forward: Step 24–46 live/external gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-31`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, mock procurement call, `src/` edits, `@better-auth/sso` install, or migration `019`:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — 3 Target Enterprise Segments & Gap Priority *(Founder Call First)*** | Analyze 3 anonymized target enterprise segments in `venture/docs/enterprise/gap-analysis.md`: **(a)** multi-client ACCA/accounting practice managing 20–50 SMEs, **(b)** multi-branch specialty retail/fragrance chain with 5–15 outlets / 30–100 staff, and **(c)** UAE/UK QBO-backed SME/distributor with 25–100 staff; prioritize closing **`REM-01` vendor DPAs**, **`REM-04` MFA**, and **decoupled `/status`** right after Step 47's SSO + sandbox ahead of multi-year contracts, while **explicitly refusing one-off on-premises installs and CMEK** for now. |
| **2** | **SSO & Role Policy (`@better-auth/sso` + Migration `019`)** | Approve installing `@better-auth/sso` (matching `1.7.31`) and additive Neon migration `019_step47_enterprise_sso_and_sandbox.sql` (`"ssoProvider"` + sandbox metadata); default SSO-provisioned users strictly to read-only **`viewer`** (never auto-`owner`), enforce strict org-domain binding (preventing cross-tenant joins & domain hijacking), and keep **`reviewer`** locked behind `SEC-02` `verified_reviewers`. |
| **3** | **Service Levels & Missed-SLA Remedy** | Back customer-facing SLAs strictly from Step 35 (`>= 99.0%` 3-business-day monthly close delivery, `>= 99.5%` approval/stop-switch availability), state a **`25%`–`100%` pro-rata service credit** on the missed month's close fee (capped at 1 month's fee) if missed, and explicitly gate binding commercial SLAs on **lifting the deploy freeze plus staffing `ops_backup_delegate` and Backup ACCA #2**. |
| **4** | **Sandbox Tenant & Nightly Reset (`org_ledger_desk_sandbox`)** | Use synthetic tenant **`org_ledger_desk_sandbox`** pre-seeded as a made-up multi-channel fragrance shop (`1` active close period, sample expenses, open Suspense questions, synthetic demo login & MCP walkthrough), reset nightly via Cron **`0 4 * * *`** back to deterministic seed state at `$0.00` with zero real customer data and strict isolation from every customer tenant. |
| **5** | **Branch & 3-Phase Execution Plan** | Feature branch `step-47-enterprise-ready`: Phase 1 = housekeeping + decision log + enterprise/product docs + failing-first Vitest contract & Workers tests (zero `src/` edits, zero `npm install`, zero migration `019` run); Phase 2 = `@better-auth/sso` + migration `019` + OIDC/SAML SSO + nightly-reset sandbox + demo endpoints + CI; Phase 3 = mock procurement call + Dr. Gilsdorf audit + founder solo closeout. |

---

## Phase 1 Summary — Housekeeping, Decision Log, Enterprise & Product Docs & Failing-First Tests (`2026-12-31`, Zero `src/` Edits, Zero `npm install`, Zero Migration `019` Execution Yet)

- Folded Step 46's final 2 `[x]` commit/tag boxes into [`step-46-the-company-runs-on-workers/NOTES.md`](../step-46-the-company-runs-on-workers/NOTES.md) (`PR #19` / `5d48e68` / `step-46-done`), keeping Step 46's live unreachable 5-working-day week away honestly `[ ]` pending.
- Logged all 5 Step 47 Locked Founder Decisions (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, mock procurement call, `src/` edits, `@better-auth/sso` install, or migration `019`.
- Authored all 4 enterprise docs in `venture/docs/enterprise/` (100% anonymized segments & size bands, zero PII, zero real company names):
  - [`venture/docs/enterprise/gap-analysis.md`](../venture/docs/enterprise/gap-analysis.md) — 3 target enterprise segments (ACCA practice 20–50 SMEs, multi-branch retail/fragrance chain 5–15 outlets / 30–100 staff, UAE/UK QBO SME/distributor 25–100 staff), procurement/security/legal matrix linked to `venture/docs/security/` & codebase, priority plan (`REM-01` DPAs, `REM-04` MFA, decoupled `/status`), and explicit refusal of one-off on-prem installs & CMEK.
  - [`venture/docs/enterprise/support-playbook.md`](../venture/docs/enterprise/support-playbook.md) — channels, PKT hours, `Sev-0`–`Sev-3` severities aligned 1-to-1 with `bug-triage.md`, honest today vs. post-staffing enterprise targets (`ops_backup_delegate` & Backup ACCA #2 gates), and signed-link escalation chain.
  - [`venture/docs/enterprise/service-levels.md`](../venture/docs/enterprise/service-levels.md) — backed strictly by Step 35 (`>= 99.0%` 3-business-day monthly close delivery, `>= 99.5%` approval/stop-switch availability, 20-shop `12.5 s` Neon `dev` load report), `25%`–`100%` pro-rata service credit (capped at 1 month), explicitly gated on freeze lift + staffing `ops_backup_delegate` & Backup ACCA #2, with unbacked asks flagged honestly.
  - [`venture/docs/enterprise/demo.md`](../venture/docs/enterprise/demo.md) — `org_ledger_desk_sandbox` deterministic `5`-entry / `2`-open-Suspense seed, nightly `0 4 * * *` reset, Forced-RLS isolation, and scripted 10-minute walkthrough.
- Authored all 8 code-verified customer product docs in `venture/docs/product/`:
  - [`getting-started.md`](../venture/docs/product/getting-started.md), [`roles-and-permissions.md`](../venture/docs/product/roles-and-permissions.md), [`review-screens.md`](../venture/docs/product/review-screens.md), [`connector-and-plugin.md`](../venture/docs/product/connector-and-plugin.md), [`api-and-integrations.md`](../venture/docs/product/api-and-integrations.md), [`data-and-deletion.md`](../venture/docs/product/data-and-deletion.md), [`data-protection.md`](../venture/docs/product/data-protection.md) (Step 31 privacy filter measured `90.7% P / 85.0% R`, `0/18` shop-name traps, `11/18` ALL-CAPS & `9/12` Urdu/Arabic limits), and [`faq.md`](../venture/docs/product/faq.md).
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step47-enterprise-ready.contract.test.ts`](../venture/product/test/contract/step47-enterprise-ready.contract.test.ts) (`ENT-CONTRACT-01`..`06`) and failing-first Cloudflare Workers cross-tenant suite [`venture/product/test/cross-tenant/step47-enterprise-ready.workers.test.ts`](../venture/product/test/cross-tenant/step47-enterprise-ready.workers.test.ts) (`ENT-WORKER-01`..`06`) with **zero `src/` edits, zero `npm install`, zero migration `019` creation/execution, and zero `vitest.config.ts` edits** (already matched by `test/contract/**/*.test.ts` and `test/cross-tenant/**/*.workers.test.ts`).
- **Verified Phase 1 Checks (`2026-12-31`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step47-enterprise-ready.contract.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `ENT-CONTRACT-01` missing `@better-auth/sso` & `019`; `ENT-CONTRACT-02` missing `src/auth/sso.ts`; `ENT-CONTRACT-03` missing `sandbox_reset_runs` on Neon `dev`; `ENT-CONTRACT-04` missing `src/sandbox/index.ts`; `ENT-CONTRACT-05` unwired `src/auth/index.ts`; `ENT-CONTRACT-06` unwired `stores.md` / `delete-company.ts` / `ci.yml`)**
  - `npm --prefix venture/product run test -- --project workers test/cross-tenant/step47-enterprise-ready.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `ENT-WORKER-01..03` returning `404` on unimplemented `/api/v1/enterprise/sso/providers`; `ENT-WORKER-04..06` returning `401` on unimplemented `/api/v1/sandbox/*`, with `POST /api/v1/expenses` customer setup cleanly succeeding)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `17` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` edits, `0` academy-owned edits, `0` `package.json`/`package-lock.json` edits, `0` SQL migrations created/run)**

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `5d48e68`, `step-46-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-47-enterprise-ready/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% anonymized segments & synthetic data)*
- [x] `gap-analysis.md` for three target accounts (by segment, no names), with a plan *([`venture/docs/enterprise/gap-analysis.md`](../venture/docs/enterprise/gap-analysis.md))*
- [x] Customer documentation, a support playbook and service levels backed by measurements *([`venture/docs/product/`](../venture/docs/product/), [`support-playbook.md`](../venture/docs/enterprise/support-playbook.md), [`service-levels.md`](../venture/docs/enterprise/service-levels.md))*
- [ ] Single sign-on per company with Better Auth's SSO plugin, with tests *(Phase 1 failing-first tests written; Phase 2 implementation pending)*
- [ ] A sandbox tenant and a demo environment *(Phase 1 `demo.md` & failing-first tests written; Phase 2 implementation pending)*
- [ ] Tenant isolation: a user from one company's identity provider can only ever join that company, and the sandbox can't reach any real customer's data, with tests *(Phase 1 failing-first tests written; Phase 2 verification pending)*
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Phase 2/3 & solo founder entry pending)*
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(founder solo closeout)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 47 Decisions 1–5 logged `2026-12-31`, `Who Decided: Me`)*
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own *(founder solo closeout)*
- [ ] Tagged `step-47-done` and pushed
