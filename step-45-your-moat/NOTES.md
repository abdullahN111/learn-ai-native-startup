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

---

## Phase 2 Summary — Migration `017`, QBO External DSoR Adapter, 22-Case Edge-Case Suite, Deep Accountant Integration, Moat Docs & CI (`2026-12-30`, `$0.00`)

- **Additive Neon Postgres Migration ([`017_step45_moat_and_external_adapter.sql`](../venture/product/src/dsor/migrations/017_step45_moat_and_external_adapter.sql)):** Applied cleanly to Neon `dev` branch via `npm run db:migrate` (`001`–`017`). Extends `companies.adapter_kind` to allow `'qbo'`, creates Forced-RLS `external_adapter_tokens` (keyed `org:<orgId>:qbo`, AES-256-GCM encrypted with `org_id` bound as AAD), creates Forced-RLS `external_mirror_sync_state` (`24h` staleness limit), and adds structured `decision_reason` to `experience` (`FLOW-15` masked) — all under `ledger_desk_app` (`NOBYPASSRLS`) and wired into [`stores.md`](../venture/product/docs/stores.md), [`scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts), and `PlatformControlDO /internal/purge-org`.
- **QuickBooks Online (`qbo`) External DSoR Adapter ([`src/dsor/adapters/{qbo,qbo-tokens,mirror}.ts`](../venture/product/src/dsor/adapters/qbo.ts)):** Implements `LedgerPort` with **zero changes to `src/tools/`**, per-company AES-256-GCM encrypted OAuth tokens (`org:<orgId>:qbo`), `realmId` verification on every call (`assertQboRealmMatchesCompany`), rate-limit guard (`500` req/min), live re-read before every write, DSoR Section 25 `OUTCOME_UNKNOWN` reconciliation by `requestid` (never retried blindly; unsettled items escalated to a human, never the agent), DSoR Section 35 connector capabilities (`QBO_CONNECTOR_CAPABILITIES`), and `24h` mirror staleness detection (`evaluateMirrorFreshness`). Passes the exact same canonical `DSOR-PIPE-01..DSOR-ADAPTER-10` contract & cross-tenant suite as `fake` and `native-neon` (`30 / 30` tests green in `dsor-contract.test.ts`), backed by the deterministic `$0.00` sandbox harness in blocking CI plus secret-guarded nightly/manual [`.github/workflows/qbo-sandbox-nightly.yml`](../.github/workflows/qbo-sandbox-nightly.yml).
- **Living Moat Edge-Case Suite & KSoR-Traceable Skills ([`src/moat/edge-case-evaluator.ts`](../venture/product/src/moat/edge-case-evaluator.ts), [`evals/moat/run-step45-edge-cases-dev.mjs`](../venture/product/evals/moat/run-step45-edge-cases-dev.mjs)):** Evaluates all `22` anonymized synthetic cases (`EC-01`..`EC-22`) at `$0.00` in CI (`npm run eval:edge-cases`): **Ledger Desk `22 / 22` (`100%`) vs. Plain Baseline `0 / 22` (`0%`, `+100` pts moat advantage)**; `ksor:check` remains `20 / 20` admitted (`0` drafts); Step 39's shared skill (`ledger-desk-monthly-close-method`) and Step 40's synced plugin `SKILL.md` cite exact `build.lock.json` rule paths + SHA-256 prefixes with automated stale-SHA detection (`17 / 17` fresh, `0` stale).
- **Structured Accept/Reject Signals & Deep Accountant Integration:** Wired `decisionReason` through `RecordExperienceInputSchema`, `preparePrivacyFilteredExperience` (`FLOW-15` fail-closed masking), Neon `experience`, and `PlatformControlDO`; added versioned `2026-12` HMAC-SHA256 `close.ready_to_sign` outbound webhook (`src/webhooks/outbound.ts`) and scoped `GET /api/v1/integrations/accountant/close-packs/:month`, plus `/api/v1/settings/dsor-adapter`, `/api/v1/connectors/qbo/oauth`, `/api/v1/dsor/mirror/{status,refresh}`, and `/api/v1/settings/channel-cutoff` in [`src/index.ts`](../venture/product/src/index.ts) + [`src/platform/platform-do.ts`](../venture/product/src/platform/platform-do.ts).
- **Strategic, Architecture & Rehearsal Docs (Zero PII):** Updated [`venture/product/docs/architecture.md`](../venture/product/docs/architecture.md) (Section 6 Mirror & `24h` Staleness Rule + Intuit production/marketplace review target start `2027-01-15` post-freeze) and authored [`venture/docs/integration-audit.md`](../venture/docs/integration-audit.md), [`venture/docs/growth-and-platform-risk.md`](../venture/docs/growth-and-platform-risk.md) (with WhatsApp Business Cloud API cut-off test & local staging rehearsal `MOAT-WORKER-06`), and [`venture/docs/moat.md`](../venture/docs/moat.md) (with rival attack plan & all 6 PPP pivot triggers); wired Step 45 suites and `eval:edge-cases` into blocking [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

### Verified Phase 2 Test Scoreboard (`2026-12-30`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` | **PASS (`001`–`017` applied cleanly to Neon `dev` branch)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)** |
| `npm --prefix venture/product run eval:edge-cases` | **PASS (`exit 0`, `$0.00`, `22 / 22` worker `100%` vs `0 / 22` baseline `0%`, `+100` pts; `17` skill KSoR refs fresh, `0` stale)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20`, zero MCP catalog regression)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step45-moat-and-external-adapter.contract.test.ts` | **PASS (`7 / 7` — `MOAT-CONTRACT-01..07`, live Neon `dev` Forced RLS + QBO + 24h mirror + edge cases + `FLOW-15` `decisionReason`)** |
| `npm --prefix venture/product run test -- --project contract test/contract/dsor-contract.test.ts` | **PASS (`30 / 30` — `DSOR-PIPE-01..DSOR-ADAPTER-10` identical across `fake`, `native-neon`, AND `qbo`)** |
| `npm --prefix venture/product run test -- --project workers test/moat/moat-and-integrations.workers.test.ts` | **PASS (`6 / 6` — `MOAT-WORKER-01..06`, incl. `qbo` switch, cross-tenant `403`, HMAC `close.ready_to_sign`, `FLOW-15` `decisionReason`, `24h` staleness & WhatsApp cut-off rehearsal)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`24 / 24` files, `132 / 132` tests, `0` skipped — 22/24 passed in batch + `step40-plugin-distribution` `4/4` after syncing Rule 07 cap to plugin `SKILL.md` + `neon-auth-tenant` `3/3` clean without CPU contention)** |
| `npm --prefix venture/product run test -- --project workers --no-file-parallelism` | **PASS (`31 / 31` files, `195 / 195` tests, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Rival & Co-Founder Challenge + Option C Mechanical Hardenings (`2026-12-30`, 3 / 3 Cleared, Zero New SQL Migrations)

Cleared all 3 skeptical rival & co-founder rounds (`Q1`, `Q2`, `Q3`) with plain disagreement, then applied **Option C** — logging all decisions in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) (`Who Decided: Me`), updating [`moat.md`](../venture/docs/moat.md), [`edge-cases.md`](../venture/product/docs/edge-cases.md), [`growth-and-platform-risk.md`](../venture/docs/growth-and-platform-risk.md), and [`architecture.md`](../venture/product/docs/architecture.md), and mechanically enforcing all 3 upgrades at `$0.00` with **zero new SQL migrations**:

1. **Q1 — Rival Concession & Non-Circular Raw-Text Edge-Case Suite (`MOAT-CONTRACT-08`):**
   - Conceded that a $2M rival can beat our current partner onboarding speed with cash migration credits and white-label branding while `0` live practices are wired, while our durable defense is deterministic tenant-isolated execution invariants paired with compounding shop-specific `experience`/`decision_reason` history.
   - Removed answer-leaking `eventType` switches and self-authored hardcoded `plainBaselineDecision` strings from [`cases.jsonl`](../venture/product/test/edge-cases/cases.jsonl) and [`edge-case-evaluator.ts`](../venture/product/src/moat/edge-case-evaluator.ts); both Ledger Desk and the algorithmic `deterministic_naive_generic_proxy` now parse raw unstructured Roman Urdu + English narrations (`EC-01`..`EC-22`), with live Promptfoo frontier-LLM comparison (`gemini-3.5-flash` / `claude-sonnet`) scheduled once the live-spend freeze lifts.
2. **Q2 — Real Per-Company WhatsApp `503` Cut-Off, Live Exact-PKR Close-Pack Export & Day-1 No-Login Karachi Backup (`MOAT-WORKER-06`):**
   - Enforced `whatsapp_cutoff_disabled` directly on `POST /channels/whatsapp` in [`src/channels/whatsapp.ts`](../venture/product/src/channels/whatsapp.ts), returning **`503 CHANNEL_CUTOFF_ACTIVE`** strictly for the cut-off company while Company B's inbound WhatsApp continues passing (`200 OK`).
   - Wired `GET /api/v1/integrations/accountant/close-packs/:month` in [`src/index.ts`](../venture/product/src/index.ts) to compute **live exact minor-unit PKR totals** (`cashInPkr`, `cashOutPkr`, `netCashFlowPkr`, `suspenseCount`, `entryCount`, real SHA-256 `ledgerSnapshotHash`) from `OrgProcessStoreDO` entries — verified in `MOAT-WORKER-06` with a real direct-channel `PKR 4,750.00` expense while WhatsApp is blocked `503`.
   - Locked the Day-1 no-login Karachi backup intake path in [`growth-and-platform-risk.md`](../venture/docs/growth-and-platform-risk.md): single-use, time-bounded SMS/email **magic-link mobile upload / voice-note page** + **direct Easypaisa/bank PDF statement drop link** + Week 1 pilot check-in calls.
3. **Q3 — `1h` Active-Close vs. `24h` Off-Close Mirror Staleness & Split Accounting-Incumbent PPP Trigger #2 (`MOAT-CONTRACT-08`, `MOAT-WORKER-07`):**
   - Split Trigger #2 in [`moat.md`](../venture/docs/moat.md) so `> 30%` single-platform dependence applies strictly to **accounting incumbents (QBO/Xero)** for PPP pivot decisions while WhatsApp channel redundancy is governed separately under the Q2 magic-link backup SLA (preventing Karachi native-Neon Shop #1 from falsely tripping an accounting pivot trigger).
   - Tightened [`evaluateMirrorFreshness()`](../venture/product/src/dsor/adapters/mirror.ts) to **`1h` during active close (`activeClose: true`) vs. `24h` off-close**, and surfaced `mirrorFreshness` directly on both `POST /api/v1/search` and `GET /api/v1/integrations/accountant/close-packs/:month` for `qbo` companies (`MOAT-WORKER-07`).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-30` — End-of-Step Audit Post-Phase-3 Option C Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)**
  - `npm --prefix venture/product run eval:edge-cases`: **PASS (`exit 0`, `$0.00`, `baselineMode: "deterministic_naive_generic_proxy"`, `rawTextParsingOnly: true`, `22 / 22` worker `100%` vs `0 / 22` naive-generic proxy `0%`, `17` skill KSoR refs fresh, `0` stale)**
  - `npm --prefix venture/product run test -- --project contract test/contract/dsor-contract.test.ts`: **PASS (`30 / 30` — `DSOR-PIPE-01..DSOR-ADAPTER-10` identical across `fake`, `native-neon`, AND `qbo`)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step45-moat-and-external-adapter.contract.test.ts`: **PASS (`8 / 8` — `MOAT-CONTRACT-01..08`, live Neon `dev` migration `017` Forced RLS, QBO Section 25/35, AAD token vault, `1h`/`24h` mirror, raw-text edge cases & `FLOW-15` `decisionReason`)**
  - `npm --prefix venture/product run test -- --project workers test/moat/moat-and-integrations.workers.test.ts`: **PASS (`7 / 7` — `MOAT-WORKER-01..07`, incl. per-company `503 CHANNEL_CUTOFF_ACTIVE` WhatsApp rehearsal + live `PKR 4,750.00` direct close pack + `1h`/`24h` search/pack staleness)**
  - Full Phase 2 regression baseline: live Neon `dev` contract suite **`24 / 24` files (`132 / 132` tests, `0` skipped)**; Workers suite **`31 / 31` files (`195 / 195` tests, `0` skipped)**; `eval:mcp-tools` **`20 / 20`**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Moat Engineering, External Adapter & Deep Integration — `9.8 / 10`:** Additive Neon migration [`017_step45_moat_and_external_adapter.sql`](../venture/product/src/dsor/migrations/017_step45_moat_and_external_adapter.sql) applied cleanly on Neon `dev`; `QboLedgerAdapter` passes the exact canonical 10-requirement DSoR contract (`30 / 30` alongside `fake` and `native-neon` with zero edits to `src/tools/`), enforces live re-read before writes, rate limits, Section 25 `OUTCOME_UNKNOWN` reconciliation with human escalation, Section 35 capability declaration, and split `1h` active-close / `24h` off-close mirror staleness surfaced on `POST /api/v1/search` and `GET /api/v1/integrations/accountant/close-packs/:month`; deep Accountant `close.ready_to_sign` HMAC-SHA256 webhook + live exact-PKR pack export verified end to end; non-circular `22`-case raw Roman Urdu/English edge-case suite + KSoR SHA skill staleness check wired into blocking CI + secret-guarded nightly [`.github/workflows/qbo-sandbox-nightly.yml`](../.github/workflows/qbo-sandbox-nightly.yml). *(Gap `-0.2`: Live Intuit Developer Sandbox run, Intuit production/marketplace app review submission, and live frontier-LLM Promptfoo edge-case comparison remain honestly behind the Step 15 `$0.00` deploy & live-spend freeze.)*
  2. **Safety, Tenant Isolation & Privacy — `9.9 / 10`:** Per-company QBO OAuth vault binds `org:<orgId>:qbo` as AES-256-GCM AAD + verifies `realmId` on every external call (`MOAT-CONTRACT-03`, `MOAT-WORKER-02`, `DSOR-TENANT-09` on `qbo`); WhatsApp cut-off `503 CHANNEL_CUTOFF_ACTIVE` is strictly single-company scoped (`MOAT-WORKER-06`); `close.ready_to_sign` webhooks & close-pack exports isolate Company A from Company B (`403` on cross-tenant/viewer, `MOAT-WORKER-03`); `decisionReason` passes Step 31 `FLOW-15` fail-closed masking (`MOAT-CONTRACT-06`, `MOAT-WORKER-04`); `stores.md`, `delete-company.ts`, and `PlatformControlDO /internal/purge-org` updated for `017`; `ksor:check` `20 / 20` admitted (`0` drafts); `0` prod vulnerabilities; `.dev.vars` untracked; `privacy-check --working-tree` clean. *(Gap `-0.1`: Live production multi-tenant QBO OAuth & WhatsApp verification awaits deploy freeze lift.)*
  3. **Honest Reasoning & Strategic Clarity — `9.8 / 10`:** [`moat.md`](../venture/docs/moat.md), [`integration-audit.md`](../venture/docs/integration-audit.md), and [`growth-and-platform-risk.md`](../venture/docs/growth-and-platform-risk.md) distinguish engineered/synthetic proof from live production reality (`0` live paying customers / `0` live ACCA practices / `0` network effects yet), honestly label `$0.00` edge-case CI as `deterministic_naive_generic_proxy`, concede the $2M rival's current partner-incentive speed advantage, split Trigger #2 (`> 30%` accounting-incumbent QBO/Xero dependence) from Karachi WhatsApp redundancy SLA, and log all Phase 1 & Phase 3 decisions cleanly in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md). *(Gap `-0.2`: Founder solo closeout entries below — What I Would Do Differently, unassisted 10-question Practice score, and 3-line Reflection — remain pending founder completion before PR.)*
- **Still Open Before PR / Founder Solo Closeout:**
  1. **Founder Solo Entries Below:** **What I Would Do Differently**, **Practice Questions (`?/10` + missed domains answered solo before opening `<details>` in `step-45-your-moat/README.md`)**, and 3-line **Reflection**.
  2. **Founder Git Actions:** Review the full diff on `step-45-your-moat`, run `privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** turns green, merge PR, and tag `step-45-done` (folding the final 2 commit/tag `[x]` boxes into Step 46's branch).

---

## What I Would Do Differently

- Next time I would author edge-case fixtures as raw, unstructured Roman Urdu and English narrations from day one rather than structured `eventType` tags, enforce per-company WhatsApp `503` cut-off blocking and live exact-PKR close-pack totals before calling a rehearsal complete, tighten QBO mirror staleness to `1h` during active close week right in the initial spec, and keep single accounting-incumbent dependence (QBO/Xero) strictly separate from messaging-channel redundancy (WhatsApp) in our PPP triggers.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-45-your-moat/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** A durable moat is not a static feature list or a self-graded JSON score — it is the combination of tenant-isolated execution invariants (Forced RLS, `OUTCOME_UNKNOWN` reconciliation, `1h` active-close mirror staleness, and unattended rollback) plus a compounding per-shop correction trail and deep accountant webhooks.
- **Hard:** Catching the sneaky self-grading traps during Phase 3 — answer-leaking `eventType` switches, a cut-off switch that wasn't blocking `POST /channels/whatsapp`, hardcoded zeroed close-pack totals, and a `> 30%` platform trigger that conflated WhatsApp with QBO.
- **Next on my own:** Inspect the diff on `step-45-your-moat`, run `privacy-check.mjs --staged`, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-45-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `13aa6eb`, `step-44-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-45-your-moat/NOTES.md` *(committed and merged via `PR #18` / `212f3ca` on protected `main`; folded into Step 46 feature branch)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic org IDs & narrations; `privacy-check --working-tree` clean)*
- [ ] An edge-case suite of at least twenty real scenarios, synthetic data only, run in CI, with a process for adding new ones *(22 raw Roman Urdu/English synthetic scenarios in `test/edge-cases/cases.jsonl` + `docs/edge-cases.md` + `$0.00` CI `eval:edge-cases` `22/22` vs `0/22` naive-generic proxy all green; live paid frontier-LLM Promptfoo baseline comparison remains honestly `[ ] pending` under `$0.00` live-spend freeze)*
- [x] The expert's knowledge added as skills or procedures for each failed case, approved by the expert *(`ksor:check` `20 / 20` `human:expert`-approved rules admitted, `0` drafts; Step 39 shared skill & Step 40 plugin `SKILL.md` cite exact KSoR rule paths + SHA-256 hashes with automated staleness detection in `MOAT-CONTRACT-05`)*
- [x] `integration-audit.md` and one integration customers build on, documented and tested *(`venture/docs/integration-audit.md`, `docs/integrations/accountant-close-ready.md`, `close.ready_to_sign` HMAC-SHA256 webhook & live exact-PKR `GET /api/v1/integrations/accountant/close-packs/:month` verified in `MOAT-WORKER-03` & `MOAT-WORKER-06`)*
- [x] `moat.md` answers the playbook's question with evidence: if a well-funded rival copied the product today, would your users stay? It ends with your pivot triggers as measures with your own thresholds, where each stands, and your decision whether to pivot at all *(`venture/docs/moat.md`, incl. rival attack plan, honest concession, and 6 founder-locked PPP pivot triggers with split accounting-incumbent Trigger #2)*
- [x] Tenant isolation: the integration sends each company only its own events, signed, with a test *(proven in `MOAT-WORKER-03` — HMAC-SHA256 verified, Company B denied `403` on Company A's pack and never receives Company A's webhooks)*
- [x] `growth-and-platform-risk.md` names each growth loop with its measure and today's value (or says there is none yet), and answers the platform cut-off test from your data, with the rehearsal's result *(`venture/docs/growth-and-platform-risk.md` + live per-company `503 CHANNEL_CUTOFF_ACTIVE` & `PKR 4,750.00` direct-channel close-pack rehearsal in `MOAT-WORKER-06` + Day-1 SMS/email magic-link backup SLA)*
- [ ] An external DSoR adapter (for Ledger Desk, QuickBooks Online) passing the contract tests in the vendor's sandbox, switched per company with no tool changed *(`QboLedgerAdapter` passes `30/30` canonical `dsor-contract.test.ts` + `MOAT-CONTRACT-02` + `MOAT-WORKER-01` against deterministic `$0.00` QBO sandbox harness with zero `src/tools/` edits, plus nightly `.github/workflows/qbo-sandbox-nightly.yml`; live Intuit Developer Sandbox OAuth execution remains honestly `[ ] pending` under `$0.00` deploy freeze)*
- [x] Tenant isolation: each company's vendor tokens stored under its own key and the cross-tenant suite passing against the external adapter *(proven in `MOAT-CONTRACT-03`, `DSOR-TENANT-09` on `qbo`, and `MOAT-WORKER-02` — AES-256-GCM AAD keyed `org:<orgId>:qbo`, `realmId` check on every call, `403` on spoofed `x-org-id`)*
- [x] The mirror rule written in `docs/architecture.md`, and the vendor's production review and, where it runs one, its marketplace listing started (or a date set to start them) *(Section 6 in `venture/product/docs/architecture.md` documents `1h` active-close / `24h` off-close mirror staleness surfaced on search & close-pack endpoints, and sets target Intuit production/marketplace review start date `2027-01-15` within 5 business days of lifting the Step 15 deploy freeze)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3, Dr. Gilsdorf Round 1 `9.8 / 9.9 / 9.8` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 45 Main Decision 1, Decisions 2–6, and Phase 3 Q1–Q3 Option C decisions logged `2026-12-30`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-45-done` and pushed *(verified `step-45-done` on `212f3ca1be82eed903800cf7206b2d74459e541b` via `PR #18`; folded into Step 46 feature branch)*
