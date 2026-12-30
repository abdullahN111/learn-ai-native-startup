# Step 45: Your Moat — Notes

**Done when:** Step 45 is done when the >= 20 synthetic edge-case suite (baseline vs. Ledger Desk in CI at $0.00), KSoR-traceable skills, structured accept/reject experience reasons, QuickBooks Online LedgerPort adapter (Section 25 OUTCOME_UNKNOWN + Section 35 capabilities + 24h mirror staleness + DSOR contract/cross-tenant green), deep Accountant close.ready_to_sign webhook & export integration on /api/v1/, architecture/integration/growth-and-platform-risk/moat docs (incl. WhatsApp cut-off rehearsal), and migration 017 are complete and verified at $0.00 with privacy-check clean — keeping live Intuit sandbox/review, live paid LLM edge-case comparisons, and carried-forward Step 24–44 live/external gates honestly [ ] pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-30`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 45 commits land on feature branch `step-45-your-moat` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-45-your-moat` before committing Phase 1)*
  - `git log -n 3 --oneline --decorate`: `13aa6eb (HEAD -> main, tag: step-44-done, origin/main, origin/HEAD) Merge pull request #17 from abdullahN111/step-44-releases-and-typed-tools`
  - Latest tag: `step-44-done` confirmed directly on `13aa6eb`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 45's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-44-releases-and-typed-tools/NOTES.md`](../step-44-releases-and-typed-tools/NOTES.md) citing `PR #17 / 13aa6eb / step-44-done`, while keeping Step 44's 2 honest live-freeze items (live paid LLM Promptfoo runs & live production token measurements) unchecked `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 45 live Intuit Developer Sandbox OAuth runs, Intuit production/marketplace app review submission (target start date logged in `architecture.md` & `moat.md`), and live paid LLM edge-case baseline comparison — **`[ ] pending`** under `$0.00` deploy & live-spend freeze (deterministic local QBO sandbox harness, `$0.00` baseline-vs-worker edge-case CI suite, local WhatsApp cut-off rehearsal, and Forced-RLS contract/Workers tests run at `$0.00`).
  - Carried forward: Step 24–44 live/external gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-30`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, `src/` implementation code, or migration `017`:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — PPP Pivot Stance & Thresholds *(Founder Call First)*** | Stay **Native-first in Pakistan + Expert-in-the-Middle (QuickBooks Online adapter behind `src/dsor/`) for UAE/UK expansion** rather than forcing a full pivot off incumbents, keeping both adapters permanently behind `LedgerPort`. Six numeric pivot triggers: direct/partner CAC `<= 1.25×` marketplace CAC; `> 30%` revenue dependent on any single incumbent; `>= 90%` pass rate on held-out edge cases; adapter maintenance `<= 8 hrs/mo` or `<= 5%` of segment gross profit; `>= 10` written requests for native records; positive contribution after migration and infra. |
| **2** | **Edge-Case Suite (`>= 20` Cases) & KSoR Governance** | Build `>= 20` anonymized synthetic-data edge cases (`22` cases seeded in `venture/product/test/edge-cases/cases.jsonl`) grounded in admitted KSoR Rules 01–20 + ACCA-verified Karachi cash/Easypaisa/close failure modes (keeping `ksor:check` green at `20/20` admitted, `0` drafts; any newly surfaced rule gap staged strictly as a draft awaiting `human:expert` sign-off), and upgrade Step 39's `ledger-desk-monthly-close-method` skill with exact KSoR doc path + SHA version traceability for automatic staleness detection. |
| **3** | **First External DSoR Adapter (`qbo`) & `24h` Mirror Staleness** | Implement QuickBooks Online (`qbo`) behind `LedgerPort` (`AdapterKind = 'fake' | 'native-neon' | 'qbo'`), per-company encrypted OAuth tokens keyed `org:<orgId>:qbo`, connected realmId verification on every call, rate-limit guard, fresh re-read before every write, DSoR Section 25 `OUTCOME_UNKNOWN` + idempotency-key reconciliation (escalating unsettled outcomes to a human, never the agent), DSoR Section 35 capability declaration, `24-hour` mirror staleness limit (`> 24h` flagged stale rather than answered silently), local deterministic QBO sandbox harness in blocking CI (`$0.00`), secret-guarded nightly/manual real Intuit Sandbox workflow, and a concrete post-freeze target start date for Intuit production/marketplace review. |
| **4** | **Deep Customer Integration on `/api/v1/`** | Build the **Accountant Month-Ready-to-Sign Webhook & Pack Export Integration** (`close.ready_to_sign` versioned HMAC-SHA256 webhook + scoped `GET /api/v1/integrations/accountant/close-packs/:month` export endpoint with tenant-isolated auth, docs, and cross-tenant tests). |
| **5** | **Founder Pre-Draft Guesses (`growth-and-platform-risk.md`)** | **Claimed growth loop:** ACCA/tax-adviser practices receiving `close.ready_to_sign` webhooks refer additional cash-heavy SME clients (plus per-shop tenant-isolated learning; **zero network effect yet**). **Platform least willing to lose (cut-off test & rehearsal target):** **WhatsApp Business Cloud API** (primary Karachi shop intake/check-in channel). |
| **6** | **Migration `017` & 3-Phase Plan** | Additive Neon migration **`017_step45_moat_and_external_adapter.sql`** (`external_adapter_tokens` keyed `org:<orgId>:qbo`, `companies.adapter_kind` extended for `'qbo'`, `external_mirror_sync_state`, structured reviewer `decision_reason` on `experience` — all Forced RLS under `ledger_desk_app`, wired into `stores.md` & `delete-company.ts`); feature branch `step-45-your-moat`; Phase 1 = housekeeping + decision log + specs + failing-first tests (zero `src/` edits, zero migration `017` run); Phase 2 = implementation + migration `017` + docs + CI; Phase 3 = rival co-founder challenge + Dr. Gilsdorf audit + founder solo closeout. |

---

## Phase 1 Summary — Housekeeping, Decision Log, Specs & Failing-First Tests (`2026-12-30`, Zero `src/` Code & Zero Migration `017` Execution Yet)

- Folded Step 44's final 2 `[x]` commit/tag boxes into [`step-44-releases-and-typed-tools/NOTES.md`](../step-44-releases-and-typed-tools/NOTES.md) (PR #17 / `13aa6eb` / `step-44-done`), keeping Step 44's 2 honest live-freeze items unchecked `[ ]`.
- Logged Step 45 Founder Decisions 1–6 (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Authored Phase 1 specs and synthetic edge-case fixtures (zero PII):
  - [`venture/product/docs/edge-cases.md`](../venture/product/docs/edge-cases.md) — living moat process for adding new anonymized cases, KSoR draft governance, skill SHA staleness check, and baseline comparison rules.
  - [`venture/product/docs/integrations/accountant-close-ready.md`](../venture/product/docs/integrations/accountant-close-ready.md) — versioned `close.ready_to_sign` HMAC-SHA256 webhook + scoped `GET /api/v1/integrations/accountant/close-packs/:month` export contract.
  - [`venture/product/test/edge-cases/cases.jsonl`](../venture/product/test/edge-cases/cases.jsonl) — `22` anonymized synthetic Karachi retail close edge cases grounded in admitted KSoR Rules 01–20 + ACCA-verified failure modes.
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step45-moat-and-external-adapter.contract.test.ts`](../venture/product/test/contract/step45-moat-and-external-adapter.contract.test.ts) (`MOAT-CONTRACT-01`..`07`) and failing-first Cloudflare Workers runtime suite [`venture/product/test/moat/moat-and-integrations.workers.test.ts`](../venture/product/test/moat/moat-and-integrations.workers.test.ts) (`MOAT-WORKER-01`..`06`), adding `test/moat/**/*.workers.test.ts` and `test/edge-cases/**/*.test.ts` to [`venture/product/vitest.config.ts`](../venture/product/vitest.config.ts) with **zero `src/` implementation edits and zero migration `017` creation/execution yet**.
- **Verified Phase 1 Checks (`2026-12-30`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step45-moat-and-external-adapter.contract.test.ts`: **RED PROOF CONFIRMED (`7 failed (7)` — `MOAT-CONTRACT-01` missing `017_step45_moat_and_external_adapter.sql`, `MOAT-CONTRACT-02..05` missing `src/dsor/adapters/{qbo,qbo-tokens,mirror}.ts` & `src/moat/edge-case-evaluator.ts`, `MOAT-CONTRACT-06` missing `decisionReason` on `preparePrivacyFilteredExperience`, `MOAT-CONTRACT-07` missing `venture/docs/{integration-audit,growth-and-platform-risk,moat}.md` & `architecture.md` mirror rule)**
  - `npm --prefix venture/product run test -- --project workers test/moat/moat-and-integrations.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `MOAT-WORKER-01..02, 05..06` returning `404` on unimplemented Step 45 routes; `MOAT-WORKER-03` returning `400` on unadded `close.ready_to_sign` webhook event; `MOAT-WORKER-04` returning `400` on unadded `decisionReason` field)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `9` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` files edited, `0` academy-owned files edited, `0` SQL migrations created/run)**
