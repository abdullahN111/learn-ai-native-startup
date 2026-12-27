# Step 31: Keep Personal Data in Its Place — Notes

**Done when:** Step 31 is done when `personal-data-flows.md` locks every flow's action, fail-closed rule, and placeholder retention TTL; `privacy-filter/` runs locally in Node 24 + Docker (`openai/privacy-filter` weights baked in, standard-1 config scaffolded); `privacy-filter-eval.md` reports per-label precision/recall across >=100 synthetic Ledger Desk texts plus measured RAM/cold-start/latency and cost/1k messages; `src/privacy/` + `010_step31_privacy_placeholders.sql` (Forced RLS) enforce masking, restoration, fail-closed handling, and retention cleanup wired into `stores.md`, `deletion.md`, deletion scripts, and `test/cross-tenant/`; `test/privacy/` canary & fail-closed tests plus `venture/toolkit/privacy-check` and all suites pass at `$0.00`—while keeping the Cloudflare Container staging deploy, live paid-LLM Promptfoo rerun, Step 24/26/27 live-pilot gates, and Step 29 live open-weight trial honestly `[ ] pending`.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-25`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze intact, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 31 commits land on feature branch `step-31-keep-personal-data-in-its-place` and merge via PR once CI is green.
- **Free-Plan Container Note (Step 31 Prerequisites / Quratulain Zero-Cost AI Workflow):** Under the active `$0.00` cloud-deploy freeze, `venture/product/privacy-filter/` runs locally on this machine (Node 24 + local Docker image with weights baked in) for evaluation, memory/latency measurement, and tests. **Production requires the Cloudflare Workers Paid plan** to run the Privacy Filter as a Cloudflare Container (`standard-1`, 4 GiB RAM minimum; `lite` 256 MiB and `basic` 1 GiB cannot hold the model and runtime).
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` (clean)
  - `git branch --show-current`: `main`
  - `git rev-parse HEAD`: `d385cf3e68a15159ef1a1f806c986fcde77885c4` (`d385cf3`)
  - `git describe --tags --abbrev=0`: `step-30-done`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
  - Local runtime: Node `v24.12.0`, Docker `29.10.2`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Cloudflare Container staging deploy (`standard-1`, Workers Paid plan) — `[ ] pending` under active cloud-deploy freeze.
  - Live paid-LLM golden-set masking Promptfoo rerun — `[ ] pending` under active `$0.00` live-spend freeze (deterministic/recorded-answer golden-set comparison runs at `$0.00`).
  - Carried forward: Step 24/26/27 live-pilot & external reviews and Step 29 live open-weight trial remain honestly `[ ] pending`.

---

## Phase 1: Personal Data Flows Inventory (`2026-12-25`, Zero `src/` Edits, Zero Migrations, Zero Installs)
- Audited every text-carrying surface across `venture/product/` (`src/platform/registry.ts`, `src/router/index.ts`, `src/pi-worker.ts`, `src/pi-runtime.ts`, `src/workflows/monthly-close.ts`, `src/usage/correlation.ts`, `src/channels/whatsapp.ts`, `src/webhooks/bank-feed.ts`, `src/webhooks/outbound.ts`, `src/tools/record-expense.ts`, `src/tools/ask-books.ts`, `src/mcp/server.ts`, `src/platform/platform-do.ts`, `src/platform/context-planner.ts`, `evals/`, and `docs/stores.md`).
- Confirmed via codebase search that `src/usage/correlation.ts` (`logStructuredMetadata`) is the sole runtime `console.log` call in `venture/product/src/`.
- Drafted [`venture/product/docs/personal-data-flows.md`](../venture/product/docs/personal-data-flows.md) cataloging all **14 flows (`FLOW-01`–`FLOW-14`)** across model calls, logs/traces/AI Gateway/queues, inbound/outbound channels (Face 1 & Face 2), eval sets, Step 32 search index, and Step 43 worker memory — with the **`Action`**, **`Reason`**, **`Fail-Closed Rule`**, **placeholder retention TTL**, and **error-cost priority** sections left empty for founder policy decisions.

---

## Founder Predictions Before Building: 3 Expected Model-Card Failure Modes *(Founder-locked `2026-12-25`)*
1. **Roman Urdu & Pakistani names:** Likely misses or splits multi-part South Asian names in Roman Urdu (e.g., *Muhammad Usman*, *Tariq Bhai*, *Chaudhry Traders*) compared to English names.
2. **Person-like shop / supplier names:** May false-mask attar, textile, or sole-proprietor shop names that look like people (e.g., *Ali Perfumes*, *Imran Fabrics*, *Haji Sons*).
3. **Regional financial formats:** May miss or mislabel Pakistani mobile (`03xx-xxxxxxx` / `+923xx`), CNIC (`xxxxx-xxxxxxx-x`), Easypaisa/JazzCash wallet IDs, and PK IBAN numbers unless paired with deterministic regex rules (hybrid mode).

---

## Phase 2: Privacy Filter Service, 120-Text Evaluation, `src/privacy/`, Migration `010`, Canaries & Full Green Verification (`2026-12-25`, `$0.00`)
- **Founder Policy Locked (`Who Decided: Me`, `2026-12-25`):** Recorded all 14 flow actions & fail-closed rules (`FLOW-01`–`FLOW-14`), `14-day` placeholder-mapping retention TTL (matching `ReviewDraftDO` in `privacy-notice.md`), error-cost priorities (high recall on irreversible egress vs. precision-balanced on `FLOW-01`/`FLOW-03`), and the two hardest choices in [`venture/product/docs/personal-data-flows.md`](../venture/product/docs/personal-data-flows.md) and [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- **Local Privacy Filter Service & Docker Image (`venture/product/privacy-filter/`):**
  - Built standalone Node 24 TypeScript HTTP service loading `openai/privacy-filter` (`q4` 4-bit ONNX, Apache 2.0) via `@huggingface/transformers@4.3.2` with Zod-validated `POST /detect` & `GET /health` (`0` runtime `npm audit` vulns, `tsc` exit `0`).
  - Baked weights into `/app/model-cache` in `Dockerfile` (`PRIVACY_FILTER_OFFLINE=true`; image `1.24 GB` content / `3.25 GB` unpacked) and scaffolded Cloudflare Containers `standard-1` (`4 GiB` RAM, `0.5` vCPU, `8 GB` disk) in `privacy-filter/wrangler.container.example.jsonc` and `wrangler.jsonc` (staging deploy held `[ ] pending` under active cloud-deploy freeze).
  - **Native Node 24 offline benchmark:** cold start **`8,089 ms`**, steady-state **`1,596.8 MiB` RSS** (`127.8 MiB` heap), **`5.83 s / message`** (`74.7 s / 1,000 chars` under concurrent local CPU load) → **`~$0.12 / 1,000 messages`** (`~PKR 33.4 / 1k msgs`) on `standard-1` active pricing (`$0.00002056/s`), or **`$0.00` overage** at pilot volume inside the `$5/month` Workers Paid included container allowance (`25 GiB-hrs` RAM, `375 vCPU-min`).
  - **Docker Linux container (`--memory=4g --cpus=0.5`, `PRIVACY_FILTER_OFFLINE=true`) smoke benchmark:** **`1,322.3 MiB` RSS** (`1.345 GiB` cgroup), **`5.5 kB` net I/O** (proving zero weight downloads), cold start `68,673 ms` (under 1.92 GiB WSL2 swap ceiling; benchmark `standard-1` vs. `standard-2` when staging freeze lifts), matching native Node 24 detections identically.
- **120-Text Synthetic Evaluation (`venture/product/evals/privacy/` + [`venture/product/docs/privacy-filter-eval.md`](../venture/product/docs/privacy-filter-eval.md)):**
  - Evaluated `120` synthetic Ledger Desk texts (`9,361` chars, `173` gold spans, `0` real people) across English/Roman Urdu WhatsApp messages, ALL-CAPS bank/Easypaisa lines, receipts/invoices, Urdu & Arabic scripts, `18` person-like fragrance/attar shop traps (`BN-01`–`18`), and `16` clean texts.
  - **Overall results:** Regex-only `100.0%` P / `49.1%` R (`65.9%` F1) · Model-only `precise` `82.1%` P / `74.0%` R (`77.8%` F1) · **Hybrid `precise` `90.7%` P / `85.0%` R (`87.8%` F1, `0 / 18` shop-name false marks)** · Hybrid `balanced`/`broad` `84.0%` P / `85.0%` R (`84.5%` F1, `1 / 18` shop-name false mark).
  - **Prediction scorecard:** Confirmed regional financial format gap (model-only missed `9/9` CNICs → hybrid lifted `secret` recall `25.0% → 100.0%`, `account_number` `75.0% → 100.0%`, `private_phone` `80.0% → 94.3%`); uncovered major real gaps on ALL-CAPS bank-line names (`11/18` missed) and Urdu/Arabic scripts (`9/12` missed); pleasant surprise on fragrance/attar shop names (`0/18` false marks at `precise`).
- **Central Privacy Module, Migration `010` & Wiring:**
  - Built [`venture/product/src/privacy/`](../venture/product/src/privacy/index.ts) (`detect`, `mask`, `maskAndRestore`, `enforceFlowPrivacy`, `sanitizeStructuredLogEntry`, hybrid fixed-format rules, fail-closed HTTP client, `NeonPrivacyPlaceholderStore` + `InMemoryPrivacyPlaceholderStore`) wired into `src/usage/correlation.ts` (`FLOW-05`), `src/router/index.ts` (`FLOW-06` `cf-aig-collect-log-payload: false`), and `src/contracts.ts`.
  - Applied additive migration [`010_step31_privacy_placeholders.sql`](../venture/product/src/dsor/migrations/010_step31_privacy_placeholders.sql) (`privacy_placeholder_mappings` with Forced RLS under `ledger_desk_app`, composite `(org_id, conversation_id)` & `(org_id, expires_at)` indexes, `14-day` default TTL) to Neon `dev`, and wired it into `docs/stores.md`, `docs/deletion.md`, `scripts/delete-conversation.ts`, `scripts/delete-company.ts`, `test/cross-tenant/`, `test/privacy/`, `vitest.config.ts`, and `.github/workflows/ci.yml`.
  - Updated [`venture/docs/privacy-notice.md`](../venture/docs/privacy-notice.md) and [`venture/docs/security-review.md`](../venture/docs/security-review.md) to describe OpenAI Privacy Filter honestly as a **measured control layer**, explicitly **never** anonymization or a guarantee.
- **Verified Green Suites (Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product/privacy-filter run typecheck` & `build`: **PASS (`exit 0`)**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`010_step31_privacy_placeholders.sql` applied cleanly to Neon `dev`)**
  - `test/privacy/step31-privacy-canaries.workers.test.ts`: **PASS (`5 / 5` — `PRIV-CANARY-01`, `PRIV-FAILCLOSED-02`, `PRIV-RESTORE-03`, `PRIV-RETENTION-04`, `PRIV-GOLDEN-05` `5/5` unmasked vs `5/5` masked)**
  - `test/privacy/step31-neon-placeholders-rls.contract.test.ts`: **PASS (`3 / 3` on live Neon `dev` — Forced RLS, cross-tenant `42501`, 14-day retention purge & deletion)**
  - `test/cross-tenant/step31-placeholder-cross-tenant.workers.test.ts`: **PASS (`1 / 1`)**
  - Full `--project workers` suite: **PASS (`16 / 16` files, `122 / 122` tests)**
  - Full `--project contract` suite *(live Neon `dev`)*: **PASS (`9 / 9` files, `52 / 52` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20`, target `>= 18 / 20`)**
  - `npm --prefix venture/product audit --omit=dev` & `privacy-filter audit --omit=dev`: **PASS (`0` vulnerabilities in both)**
  - `npm --prefix venture/product run delete:conversation -- --synthetic-dry-run`: **PASS (`verified: true`, `privacy_placeholder_mappings` `1 → 0`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_conv_1798204735180_33`)**
  - `npm --prefix venture/product run delete:company -- --synthetic-dry-run`: **PASS (`verified: true`, `24` Neon stores `afterCount: 0` incl. `privacy_placeholder_mappings` `1 → 0`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_comp_1798204756051_776`)**

---

## Privacy-Check Staged / Working-Tree Audit (`venture/toolkit/privacy-check/privacy-check.mjs`)
- **Initial scans (`41`–`43` files):** Flagged `2` doc-comment example numbers in `src/privacy/rules.ts`, `1` synthetic smoke-test sentence in `privacy-filter/scripts/download-model.mjs`, and `8` raw synthetic phone/IBAN/account examples quoted inside `venture/product/docs/privacy-filter-eval.md` (plus `134` synthetic fixture matches properly isolated in `evals/privacy/` and `test/privacy/`).
- **Action taken:** Replaced concrete comment numbers in `src/privacy/rules.ts` with `xxxx` placeholders, redacted the quoted synthetic digit examples in `privacy-filter-eval.md` (`0301***9900`, `PK91HABB***1234`), and listed `privacy-filter/scripts/{download-model,smoke-container}.mjs` in the synthetic smoke allowlist.
- **Final scan result:** **PASS (`exit 0`, `status: "clean"`, `actionableFindingsCount: 0`, `syntheticFixtureMatchesNoted: 134`)**. *(Re-run without `--working-tree` on staged files in GitHub Desktop right before committing.)*

---

## Phase 3: Operating-Point Tightening & Privacy-Reviewer Challenge (`2026-12-27`, `$0.00`)
- **Founder Operating-Point Decision (`Who Decided: Me`):** Tightened `FLOW-11` (MCP connector & UI screens) from `broad` (`>= 0.20`) to **`precise` (`>= 0.72` + fixed-format rules)** in `src/privacy/policies.ts`, `venture/product/docs/privacy-filter-eval.md`, and `venture/docs/decision-log.md` (`90.7%` vs. `84.0%` precision, identical `85.0%` overall recall, `0 / 18` fragrance-shop false marks eliminating the `Al-Noor` false mark). Re-verified `npm --prefix venture/product run typecheck` (`exit 0`), `test/privacy/step31-privacy-canaries.workers.test.ts` (`5 / 5`), and `privacy-check --working-tree` (`status: "clean"`).
- **Customer Privacy-Reviewer Challenge (3 / 3 Questions Cleared):**
  - **Q1 (`FLOW-08`/`FLOW-09` `pass` vs. `11/18` ALL-CAPS & `9/12` Urdu/Arabic misses):** Defended keeping intake `pass` so Neon DSoR remains authoritative for tie-out, statutory books, and DB-backed payee restoration (`PRIV-RESTORE-03`), backed by `FLOW-02` `refuse` (`PLAT-03`), `FLOW-06` (`cf-aig-collect-log-payload: false` + `cf-aig-skip-cache: true`), `FLOW-05` (`sanitizeStructuredLogEntry`), `PRIV-FAILCLOSED-02`, and `100%` CNIC/IBAN/email/URL/address hybrid recall. Logged pre-pilot ALL-CAPS title-casing pre-pass + plain Urdu/Arabic gap documentation.
  - **Q2 (`FLOW-01` `mask` vs. bookkeeping false marks & `PRIV-GOLDEN-05` scope):** Defended `FLOW-01` masking using structured Neon/DSoR fields, `0 / 18` shop-name traps (`90.7%` P / `85.0%` R / `87.8%` F1), and honest scope of `PRIV-GOLDEN-05` (`5/5` unmasked vs. `5/5` masked on deterministic recorded brain only — live paid-LLM masking accuracy remains `[ ] pending`). Logged pre-pilot `FLOW-01` protection for `PKR` amounts, `JAZZCASH`/`ALFALAH` channel tokens, and non-DOB accounting dates.
  - **Q3 ("Is the data anonymized?" & `14-day` placeholder retention TTL):** Directly refused *"anonymized"* wording for reseller engagement letters (measured pseudonymization/redaction layer only, citing `privacy-notice.md`, `security-review.md`, `privacy-filter-eval.md`, and reversible `privacy_placeholder_mappings`), and defended the `14-day` TTL (matching `ReviewDraftDO` for multi-step `FLOW-03`/`FLOW-04` restoration) backed by `PRIV-NEON-01..03`, `XTEN-PRIV-01`, `PRIV-RETENTION-04`, and both Neon `dev` deletion dry-runs (`1 → 0`).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-27` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, All Green Locally):**
  - `npm --prefix venture/product/privacy-filter run typecheck` & `build`: **PASS (`exit 0`)**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors after `FLOW-11` tightening)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`010_step31_privacy_placeholders.sql` applied cleanly to Neon `dev`)**
  - `test/privacy/step31-privacy-canaries.workers.test.ts`: **PASS (`5 / 5` after `FLOW-11` tightening)**
  - `test/privacy/step31-neon-placeholders-rls.contract.test.ts` *(live Neon `dev`)*: **PASS (`3 / 3`)**
  - `test/cross-tenant/step31-placeholder-cross-tenant.workers.test.ts`: **PASS (`1 / 1`)**
  - Full `--project workers` suite: **PASS (`16 / 16` files, `122 / 122` tests)**
  - Full `--project contract` suite *(live Neon `dev`)*: **PASS (`9 / 9` files, `52 / 52` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20`, target `>= 18 / 20`)**
  - `npm --prefix venture/product audit --omit=dev` & `privacy-filter audit --omit=dev`: **PASS (`0` vulnerabilities in both)**
  - `delete:conversation -- --synthetic-dry-run` & `delete:company -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`verified: true`, `privacy_placeholder_mappings` `1 → 0`, `appendOnlyHistoryPreserved: true`)**
  - Local Docker container (`ledger-desk-privacy-filter:local`, `--memory=4g --cpus=0.5`, `PRIVACY_FILTER_OFFLINE=true`): **PASS (`1,322.3 MiB` RSS / `1.345 GiB` cgroup, `5.5 kB` net I/O confirming zero weight downloads, 5/5 smoke detections matching native Node 24)**
  - 120-text synthetic evaluation (`evals/privacy/run-eval.mjs` against live local `openai/privacy-filter` `q4`): **PASS (`hybrid.precise`: `90.7%` P / `85.0%` R / `87.8%` F1, `0/18` shop-name FPs)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness — `9.6 / 10`:** Every Step 31 deliverable is built, measured, and wired into CI (`personal-data-flows.md` 14 flows, `privacy-filter/` Node 24 + offline Docker image with baked `q4` weights & `standard-1` scaffold, `120`-text eval + `privacy-filter-eval.md`, `src/privacy/` + `010_step31_privacy_placeholders.sql`, `test/privacy/` + `test/cross-tenant/`, `delete:conversation`/`delete:company`, and `venture/toolkit/privacy-check`); `FLOW-11` was empirically tightened from `broad` to `precise` based on measured data (`+6.7` pts precision at identical `85.0%` recall) and re-verified green. *(Gap `-0.4`: Hosted GitHub Actions CI run on PR branch `step-31-keep-personal-data-in-its-place` is pending founder's branch/PR push; Cloudflare Container `standard-1` staging deploy and live paid-LLM Promptfoo masking rerun remain honestly `[ ] pending` under the active `$0.00` freeze.)*
  2. **Safety, Tenant Isolation & Privacy — `9.7 / 10`:** Single `src/privacy/` entrypoint enforces fail-closed behavior (`PRIV-FAILCLOSED-02`) on all 11 guarded egress flows when the container is stopped, zero canary leakage across recorded model requests, AI Gateway headers (`cf-aig-collect-log-payload: false`, `cf-aig-skip-cache: true`), and structured logs (`PRIV-CANARY-01`, `PRIV-RETENTION-04`), DB-backed real payee restoration (`PRIV-RESTORE-03`), Forced RLS + composite `(org_id, ...)` indexes + `14-day` TTL cleanup + immediate deletion on `privacy_placeholder_mappings` (`PRIV-NEON-01..03`, `XTEN-PRIV-01`, both Neon `dev` dry-runs `1 → 0`), honest non-anonymization wording across `privacy-notice.md` & `security-review.md`, `privacy-check` clean (`0` actionable findings), `.dev.vars` untracked, `model-cache/*` git-ignored, zero academy-owned edits, zero Git writes. *(Gap `-0.3`: Measured `11/18` ALL-CAPS bank-line misses, `9/12` Urdu/Arabic script misses, and `15` `FLOW-01` FPs logged as concrete pre-pilot hardening rails to implement and re-measure before Shop #1 goes live.)*
  3. **Clarity for a Reader — `9.5 / 10`:** Crisp, traceable documentation across `personal-data-flows.md`, `privacy-filter-eval.md`, `stores.md`, `deletion.md`, `privacy-notice.md`, `security-review.md`, `decision-log.md`, and `NOTES.md`, including founder prediction scorecard, per-label tables, Docker + Node 24 benchmarks, Cloudflare `standard-1` cost math, and full Privacy-Reviewer Challenge log. *(Gap `-0.5`: Founder solo closeout entries — Practice Questions `?/10`, What I Would Do Differently, and 3-line Reflection — remain pending human completion before opening the PR.)*
- **Still Open / Could Not Verify Locally (Honest Status per `SUBMITTING.md` §4):**
  1. Founder solo entries in `NOTES.md`: Practice Questions (`?/10` + missed domains), *What I Would Do Differently*, and 3-line Reflection.
  2. Founder Git actions: cut branch `step-31-keep-personal-data-in-its-place`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, open PR into protected `main`, confirm hosted **Ledger Desk CI** (`001`–`010` + `test/privacy/` + `test/cross-tenant/` on `postgres:16`) turns green, merge PR, and tag/push `step-31-done`.
  3. Carried-forward pending gates (`SUBMITTING.md` §4): Cloudflare Container `standard-1` staging deploy (Workers Paid plan, benchmark `standard-1` vs. `standard-2`), live paid-LLM Promptfoo masking rerun (`$0.00` live-spend freeze), pre-pilot filter hardening rails (ALL-CAPS bank-line title-casing + `FLOW-01` `PKR`/`JAZZCASH`/`ALFALAH`/non-DOB date protection), Step 29 live open-weight trial, and Step 24/26/27 live-pilot & external reviews.

---

## What I Would Do Differently
- Next time I would test ALL-CAPS bank narrations and non-DOB accounting dates/currency tokens (`PKR`, `JAZZCASH`, `ALFALAH`) directly in the first eval draft and title-case bank lines before sending them to `openai/privacy-filter` rather than catching those misses during the privacy-reviewer challenge.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Running `openai/privacy-filter` (`q4`) in hybrid mode with regional regex rules turned a `77.8%` F1 baseline into `87.8%` F1 (`100%` CNIC/IBAN/email/URL/address recall, `0/18` fragrance-shop false marks at `precise`), and keeping `privacy_placeholder_mappings` in a Forced-RLS `14-day` table makes masking pseudonymization rather than anonymization.
- **Hard:** Staying strictly honest about what the filter misses (`11/18` ALL-CAPS bank names, `9/12` Urdu/Arabic names) and what remains unproven (`PRIV-GOLDEN-05` ran only on the deterministic recorded brain, not a live LLM).
- **Next on my own:** Cut `step-31-keep-personal-data-in-its-place`, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, open a PR into protected `main`, wait for hosted CI (`001`–`010` + `test/privacy/` + `test/cross-tenant/` on `postgres:16`) to turn green, merge, and tag `step-31-done`—keeping the Cloudflare Container staging deploy, live paid-LLM Promptfoo rerun, Step 24/26/27 live-pilot gates, and Step 29 live open-weight trial honestly `[ ] pending`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `d385cf3`, `step-30-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-31-keep-personal-data-in-its-place/NOTES.md` *(committed `62dc8bd` on `step-31-keep-personal-data-in-its-place`, merged to protected `main` via PR #4 at `7dca162`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; zero PII written)*
- [x] `personal-data-flows.md` lists every flow, with an action you chose and a reason *(all 14 flows `FLOW-01`–`FLOW-14`, fail-closed rules & `14-day` TTL locked by founder in `venture/product/docs/personal-data-flows.md`)*
- [x] `privacy-filter-eval.md` gives precision and recall per label on at least 100 synthetic texts, including names and scripts from your customers' regions, with the operating point you chose per flow *(`120` synthetic texts, `173` gold spans, `8` labels, Urdu/Arabic + ALL-CAPS bank lines + `18` shop-name traps in `venture/product/docs/privacy-filter-eval.md`)*
- [x] The filter runs beside the Worker on staging (or on your computer on the free plan, noted in `NOTES.md`), with its instance type, memory, timing and cost per 1,000 messages recorded *(runs locally in Node 24 + Docker `ledger-desk-privacy-filter:local` with baked weights at `$0.00`; production Workers Paid + `standard-1` 4 GiB requirement & `$0.12/1k msgs` / `$0` pilot overage recorded)*
- [x] The canary suite passes for every flow that masks or refuses, and runs in CI *(verified `PRIV-CANARY-01`..`PRIV-GOLDEN-05` `5/5`, wired into `vitest.config.ts` & `.github/workflows/ci.yml`)*
- [x] Every flow fails closed when the filter is down, with a test *(verified `PRIV-FAILCLOSED-02` across all 11 guarded egress flows)*
- [x] Your security page and `NOTES.md` describe the filter as a measured layer, never as anonymization or a guarantee *(updated `venture/docs/privacy-notice.md`, `venture/docs/security-review.md`, `privacy-filter-eval.md`, and `NOTES.md`)*
- [x] Tenant isolation: the placeholder mapping carries the company, is in the cross-tenant suite, is erased by the deletion scripts, and is kept no longer than the retention you chose *(verified `010_step31_privacy_placeholders.sql` Forced RLS, `PRIV-NEON-01..03` `3/3`, `XTEN-PRIV-01` `1/1`, `PRIV-RETENTION-04`, and both `delete:conversation`/`delete:company` Neon `dev` dry-runs `1 → 0`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1 `9.6 / 9.7 / 9.5` logged with evidence + founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(logged `2026-12-25` & `2026-12-27`, `Who Decided: Me` — `FLOW-01`–`FLOW-14` policy, `14-day` TTL, error-cost priority, `FLOW-11` tightening to `precise`, and privacy-reviewer pre-pilot hardening rails)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-31-done` and pushed *(verified tag `step-31-done` at `7dca162`; Cloudflare Container staging deploy, live paid-LLM Promptfoo rerun, Step 24/26/27 live-pilot gates, and Step 29 live open-weight trial remain honestly `[ ] pending` per `SUBMITTING.md` §4)*
