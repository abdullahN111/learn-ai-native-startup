# Step 32: Search by Meaning: Answers That Cite or Abstain — Notes

**Done when:** Step 32 is done when `evals/retrieval.jsonl` (20 synthetic questions across 2 companies, 5 abstentions, 2 cross-tenant traps) is locked first; migration `011_step32_search_by_meaning.sql` (`pgvector`, `documents`, `passages` Forced RLS, read-only `knowledge_passages`) applies cleanly on Neon `dev` and CI (`pgvector/pgvector:pg16`); `DocumentIngestWorkflow` runs `FLOW-13` masking + fail-closed `refuse_indexing` before `bge-m3` embedding (F4 deterministic embedder in CI); shared `search_documents` serves hybrid vector + FTS cite-or-abstain across both Face 1 and Face 2 with conflict surfacing and KSoR `build.lock.json` admission; `test/search/`, `test/privacy/` canary checks, `test/cross-tenant/`, `delete:company`, and retrieval CI targets pass at `$0.00`—keeping staging deploy, live `claude.png`/`chatgpt.png`, live `bge-m3`, and prior Step 24/26/27/29/31 live gates honestly `[ ] pending`.

**By the end I want to understand:** how hybrid vector + FTS retrieval, Forced RLS, and thresholded cite-or-abstain work together so a bookkeeping agent never hallucinates or leaks a shop's policy.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-27`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 32 commits land on feature branch `step-32-search-by-meaning` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` (clean)
  - `git branch --show-current`: `main`
  - `git rev-parse HEAD`: `7dca162ba007a9ba30745e0a93ec594aca46f707` (`7dca162`)
  - `git describe --tags --abbrev=0`: `step-31-done`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Carried Into This Branch:** Checked off the final 2 committed/tagged `[x]` boxes in `step-31-keep-personal-data-in-its-place/NOTES.md` (verified commit `62dc8bd` / PR #4 merge `7dca162` and tag `step-31-done`).
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 32 staging deploy (`wrangler deploy --env staging`), live Claude/ChatGPT connector screenshots (`claude.png`, `chatgpt.png`), and live Cloudflare Workers AI `bge-m3` remote inference — **`[ ] pending`** under active `$0.00` cloud-deploy / live-spend freeze (full `/mcp` `search_documents` protocol flow, Neon `dev` `pgvector` Forced RLS, and Field Guide F4 deterministic test embedder are proven locally at `$0.00`).
  - Carried forward: Step 24/26/27 live-pilot & external reviews, Step 29 live open-weight model trial, Step 31 Cloudflare Container `standard-1` staging deploy, and live paid-LLM Promptfoo masking rerun remain honestly **`[ ] pending`**.

---

## Locked Phase 1 Founder Decisions (`2026-12-27`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before writing tests or code:

| Area | Founder-Locked Choice |
| --- | --- |
| **CI Recall Target (answerable questions)** | **`>= 90%`** (blocks CI if violated) |
| **CI Abstention Target (unanswerable + cross-tenant)** | **`100%`** (blocks CI if violated; zero leaked cross-tenant passages) |
| **Initial Threshold Stance** | **Conservative** (higher similarity threshold → prefer abstention + reviewer escalation over confident overreach on bookkeeping policies; locked before co-founder challenge) |
| **Ingest Workflow** | Dedicated **`DocumentIngestWorkflow`** alongside `MonthlyCloseWorkflow` in `wrangler.jsonc` |
| **Role Permissions** | **Upload/ingest:** `owner` & `reviewer` only · **Read-only `search_documents`:** `owner`, `reviewer`, & `viewer` via `books:read` |
| **`FLOW-13` Privacy Operating Point** | Keep **`broad`** (`mask` + `broad` + fail-closed `refuse_indexing`, matching `personal-data-flows.md` §3 for irreversible embeddings) |

---

## Phase 1: Synthetic Shop Policies & Retrieval Question Set (`2026-12-27`, Zero `src/` Edits, Zero Migrations)
- Drafted two 100% synthetic shop policy & accountant past-ruling documents (zero real people, phones, emails, CNICs, or real shop names):
  - [`venture/product/evals/retrieval-docs/org_synth_alpha/expense-policy-and-rulings.md`](../venture/product/evals/retrieval-docs/org_synth_alpha/expense-policy-and-rulings.md) (*Saffron Mist Perfumery* — dual-use phone bill 60/40 ruling, motorbike fuel & wholesale van fuel, approved vendors `SUP-4471`/`SUP-5190`, Spring 2026 refund/exchange ruling, counter tea cap, plus intentional Rs. 2,500 missing-receipt internal draft note conflicting with admitted KSoR Rule 07).
  - [`venture/product/evals/retrieval-docs/org_synth_beta/expense-policy-and-rulings.md`](../venture/product/evals/retrieval-docs/org_synth_beta/expense-policy-and-rulings.md) (*Cedar & Oud Cosmetics* — generator diesel/UPS maintenance, approved vendors `SUP-7820`/`SUP-9034`, unique `MALL-K88` weekend pop-up kiosk ruling, unique seasonal bridal fragrance gift-hamper creator kit cap, cooler cabinet & courier breakage claims).
- Hardened & locked [`venture/product/evals/retrieval.jsonl`](../venture/product/evals/retrieval.jsonl) (**23 synthetic questions** after applying all 4 founder-approved Phase 1 hardening tweaks):
  - `15` answerable (`RET-01`–`RET-15`: `6` Company A paraphrases incl. hardened `RET-06` *"chai and office supplies without a bill"* + hybrid exact code `SUP-4471`, `1` Shop A vs. KSoR Rule 07 conflict escalation `RET-07`, `3` Company B paraphrases/exact codes `SUP-7820` & hardened `RET-10` `MALL-K88`, `5` admitted KSoR rules `05`, `15`, `16`, plus colloquial shop-owner phrasing for Rule `11` *"cash drawer came up Rs. 800 short"* and Rule `20` *"committee (BC) payout"* with exact `build.lock.json` `sha256` versions).
  - `5` unanswerable abstentions (`RET-16`–`RET-20`: `2` near-miss vocabulary traps sharing *"wholesale restocking"* / *"atomizer spray nozzles"* vocabulary + `3` out-of-domain customs/EOBI/USDT questions).
  - `3` bidirectional cross-tenant traps (`RET-21`–`RET-22` `org_synth_alpha` → `org_synth_beta` `MALL-K88`/bridal hampers, plus reverse-direction `RET-23` `org_synth_beta` → `org_synth_alpha` `SUP-4471`/60-40 mobile SIM).

---

## Phase 2: Failing Tests First → Implementation → Green Verification (`2026-12-27`, `$0.00`)
- **Failing Tests Written & Run First (`venture/product/test/search/`):** Wrote `step32-search-by-meaning.workers.test.ts`, `step32-neon-pgvector-rls.contract.test.ts`, and `step32-retrieval-eval.contract.test.ts` before any `src/search/` code existed; confirmed all 3 suites failed cleanly (`Test Files 3 failed (3)` — missing `src/search/index.js`).
- **Core Implementation Built:**
  - Additive migration [`011_step32_search_by_meaning.sql`](../venture/product/src/dsor/migrations/011_step32_search_by_meaning.sql): enables `pgvector`, adds tenant-scoped `documents` & `passages` (`org_id`, line range `start_line`/`end_line`, `embedding vector(1024)`, generated `search_tsv`, Forced RLS under `ledger_desk_app`, HNSW + GIN + composite `(org_id, ...)` indexes), and adds shared read-only `knowledge_passages` (`REVOKE ALL` + `GRANT SELECT` only for `ledger_desk_app` — writes fail with Postgres `42501`).
  - Search core [`venture/product/src/search/`](../venture/product/src/search/index.ts): Workers AI `@cf/baai/bge-m3` (`1,024`-dim) + Field Guide F4 deterministic 1,024-dim test embedder (`$0.00`), line-preserving Markdown chunker (`chunker.ts`), `NeonSearchStore` (single-query `UNION ALL` hybrid `pgvector` cosine + Postgres `ts_rank_cd` inside Forced-RLS `SET LOCAL ROLE ledger_desk_app` transaction + batched multi-row upserts), `InMemorySearchStore`, `publishAdmittedKsorKnowledge` (normative `## Rule` sections strictly from `venture/ksor/build.lock.json`, rejecting all drafts), `ingestShopDocument` (Step 31 `FLOW-13` `broad` masking + fail-closed `refuse_indexing` before splitting/embedding), and `searchDocumentsWithPolicy` (conservative threshold `0.52`, exact code specificity guard, plain abstention + reviewer offer, and Shop-policy vs. KSoR conflict detection & reviewer escalation).
  - Dedicated [`DocumentIngestWorkflow`](../venture/product/src/workflows/document-ingest.ts) registered alongside `MonthlyCloseWorkflow` in `wrangler.jsonc` (with lazy `pg` import so `workerd` stays 100% clean, `"ai": { "binding": "AI" }` configured on `staging`/`production`, and `POST /api/v1/documents` gated strictly to `owner`/`reviewer` via `documents:ingest` in `src/auth/roles.ts`).
  - Shared [`search_documents`](../venture/product/src/tools/search-documents.ts) tool in `SLICE_A_TOOL_DEFINITIONS` and `MCP_EXPOSED_TOOL_DEFINITIONS` (One Core, Both Faces — `owner`/`reviewer`/`viewer` via `books:read`, `.strict()` rejecting client-supplied `orgId`, formatted citations in `src/mcp/server.ts`).
  - Wiring completed across [`scripts/publish-ksor-search.ts`](../venture/product/scripts/publish-ksor-search.ts), [`scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts), [`test/privacy/step31-privacy-canaries.workers.test.ts`](../venture/product/test/privacy/step31-privacy-canaries.workers.test.ts) (`PRIV-CANARY-SEARCH-06`), [`test/cross-tenant/step32-search-cross-tenant.workers.test.ts`](../venture/product/test/cross-tenant/step32-search-cross-tenant.workers.test.ts) (`XTEN-SRCH-01`), [`docs/stores.md`](../venture/product/docs/stores.md), [`docs/deletion.md`](../venture/product/docs/deletion.md), and [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`pgvector/pgvector:pg16` + blocking Step 32 search/retrieval suites).
- **Verified Green Suites (Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`011_step32_search_by_meaning.sql` applied cleanly to Neon `dev`)**
  - `npm --prefix venture/product run search:publish-ksor`: **PASS (`exit 0`, `admittedFilesPublished: 20`, `draftsRejected: 0`, `passagesPublished: 30` into Neon `dev` `knowledge_passages`)**
  - `npm --prefix venture/product run test -- test/search/`: **PASS (`3 / 3` files, `10 / 10` tests — `SRCH-EVAL-CI`: `23 / 23` cases, Answerable Recall **`15 / 15` (`100.0%`, target `>= 90%`)**, Abstention **`8 / 8` (`100.0%`, target `100%`)**, Cross-Tenant Leaks **`0`**, Conflict Escalation **`1 / 1` (`100%`)**)**
  - `npm --prefix venture/product run test -- --project workers`: **PASS (`18 / 18` files, `130 / 130` tests, `0` skipped — incl. `PRIV-CANARY-SEARCH-06` and `XTEN-SRCH-01`)**
  - `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)*: **PASS (`11 / 11` files, `56 / 56` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20` across all `12` tools incl. `search_documents`, target `>= 18 / 20`)**
  - `npm --prefix venture/product run delete:company -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`verified: true`, `26` Neon stores `afterCount: 0` incl. `neon:passages` `1 → 0` and `neon:documents` `1 → 0`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_comp_1798376475223_562`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`0` vulnerabilities)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`status: "clean"`, `actionableFindingsCount: 0`)**

---

## Embedding Cost Estimate for Step 36 (`bge-m3` on Cloudflare Workers AI)
- **Published rate (`estimated` from official Workers AI pricing):** `@cf/baai/bge-m3` is billed at **`$0.012 / 1M input tokens`** beyond Cloudflare Workers AI's included **`10,000` free Neurons/day** allowance.
- **Typical Ledger Desk shop document volume (`estimated`):**
  - Initial onboarding corpus (2–5 shop policy & past-ruling docs, ~6,000 words): `~8,000` input tokens → **`~$0.00010`** (`~PKR 0.03` one-time).
  - Steady-state monthly updates (`~2,000` tokens) + `~100` `search_documents` queries/month (`~25` tokens each = `~2,500` tokens): `~4,500` tokens/month → **`~$0.000054 / shop-month`** (`~PKR 0.015 / shop-month`).
  - **Pilot / early-launch effective spend:** **`$0.00 / month` overage** (fits easily inside Workers AI's daily free allowance). Live remote `bge-m3` latency & Neuron counts remain `[ ] pending` until the `$0.00` deploy freeze lifts.

---

## Phase 3: Co-Founder Customer Pushback & Threshold Challenge (`2026-12-27`, 3 / 3 Cleared)
- **Q1 (F4 Test Embedder vs. Live `@cf/baai/bge-m3` Threshold Honesty):** Clearly separated what `$0.00` `SRCH-EVAL-CI` proves today (real Neon `dev` `pgvector` `UNION ALL` hybrid SQL, Forced RLS `0` cross-tenant leaks, line + `sha256` citations, `RET-07` conflict escalation, draft rejection, `FLOW-13` fail-closed ingest, `delete:company` purge) from what stays unproven (live `bge-m3` cosine distributions on messy retail phrasing & near-miss traps like `RET-16`). Locked a hard pre-Shop-#1 calibration gate: never roll `0.52 / 0.38` blindly onto live `bge-m3`—re-run all 23 `evals/retrieval.jsonl` cases on live `bge-m3`, inspect `RET-01`–`RET-15` vs. `RET-16`–`RET-20` separation, and recalibrate strictly to preserve `100%` abstention and `>= 90%` recall.
- **Q2 (Conservative Abstentions vs. `<= 35 min / PKR 1,200` ACCA Cap):** Reaffirmed that professional accountants strongly prefer honest abstention over overconfident wrong advice. Protected our `PKR 2,000/hr` ACCA cap without loosening the threshold by: (a) queuing low-stakes policy abstentions into a single batched weekly/month-end reviewer digest instead of synchronous per-question pings; (b) feeding signed-off rulings back into `DocumentIngestWorkflow` (`FLOW-13`) so repeat phrasings never abstain twice (with only de-identified, expert-approved drafts entering KSoR in Step 43); (c) separating hard abstentions from short colloquial clarification prompts; and (d) monitoring live abstention rate (`> 15–20%` spike triggers corpus/Roman-Urdu synonym fixes before loosening threshold).
- **Q3 (KSoR Supremacy & `detectCompanyVsKsorConflict()` Code Gap):** Defended keeping the shop's uploaded policy cited untouched while never letting an internal note silently override an admitted KSoR rule (`review-contract.md` + draft ITO 2001 s.174 basis). Honestly named what `src/search/index.ts:45-71` catches (`RET-07` explicit conflict markers + missing-receipt/Suspense `Rs.` mismatches) vs. what slips past today (implicit semantic contradictions like KSoR Rule 05 Owner Drawings or Rule 11 Till Shortage overrides), and locked a pre-Shop-#1 hardening rail: always co-surface any above-threshold admitted KSoR rule alongside a shop policy with explicit source labels, and expand `detectCompanyVsKsorConflict()` + tests to cover Rule 05 & Rule 11 contradictions.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-27` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, All Green Locally):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`011_step32_search_by_meaning.sql` applied cleanly to Neon `dev`)**
  - `npm --prefix venture/product run search:publish-ksor`: **PASS (`exit 0`, `admittedFilesPublished: 20`, `draftsRejected: 0`, `passagesPublished: 30` into Neon `dev` `knowledge_passages`)**
  - `npm --prefix venture/product run test -- test/search/`: **PASS (`3 / 3` files, `10 / 10` tests — `SRCH-EVAL-CI`: `23 / 23`, Recall `15 / 15` `100.0%` >= `90%`, Abstention `8 / 8` `100.0%` === `100%`, `0` cross-tenant leaks, `1 / 1` conflict escalation)**
  - `npm --prefix venture/product run test -- --project workers`: **PASS (`18 / 18` files, `130 / 130` tests, `0` skipped — incl. `PRIV-CANARY-SEARCH-06` and `XTEN-SRCH-01`)**
  - `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)*: **PASS (`11 / 11` files, `56 / 56` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20` across all `12` tools incl. `search_documents`, target `>= 18 / 20`)**
  - `npm --prefix venture/product run delete:company -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`verified: true`, `26` Neon stores `afterCount: 0` incl. `neon:passages` `1 → 0` and `neon:documents` `1 → 0`, `appendOnlyHistoryPreserved: true`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`0` vulnerabilities)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness — `9.6 / 10`:** Every Step 32 local deliverable was built spec-and-failing-tests-first and verified green: hardened 23-question `evals/retrieval.jsonl` (`100%` recall / `100%` abstention / `0` leaks), additive migration `011_step32_search_by_meaning.sql` (`pgvector`, Forced RLS `documents`/`passages`, read-only `knowledge_passages`), single-query `UNION ALL` hybrid `NeonSearchStore`, dedicated `DocumentIngestWorkflow` (lazy `pg` import keeping `workerd` clean), shared Face 1 / Face 2 `search_documents` tool (`eval:mcp-tools` `20/20`), normative `## Rule` KSoR publisher (`20` admitted / `0` drafts), `bge-m3` Step 36 cost math, and `.github/workflows/ci.yml` upgraded to `pgvector/pgvector:pg16`. *(Gap `-0.4`: Hosted GitHub Actions CI run on PR branch `step-32-search-by-meaning` is pending founder's branch/PR push; staging deploy, live `claude.png`/`chatgpt.png`, and live `@cf/baai/bge-m3` threshold calibration remain honestly `[ ] pending` under the `$0.00` freeze.)*
  2. **Safety, Tenant Isolation & Privacy — `9.6 / 10`:** Proven Postgres `FORCE ROW LEVEL SECURITY` (`ledger_desk_app`, `NOBYPASSRLS`) on `documents` & `passages` (`SRCH-NEON-01..03`, `0` cross-tenant leaks even at `1.0` exact match; cross-tenant `INSERT` blocked `42501`), strictly `SELECT`-only `knowledge_passages` (`42501` on `INSERT`), bidirectional cross-tenant wall (`SRCH-01`, `XTEN-SRCH-01`, `RET-21..23`), Zod `.strict()` rejecting client-supplied `orgId`, role contract enforcement (`owner`/`reviewer` upload, `viewer` strictly read-only), Step 31 `FLOW-13` `broad` masking + fail-closed `refuse_indexing` (`SRCH-06`, `PRIV-CANARY-SEARCH-06`), verified company deletion (`26` stores `afterCount: 0`), `0` prod vulns, `privacy-check` clean, `.dev.vars` untracked, zero academy edits, zero Git writes. *(Gap `-0.4`: `detectCompanyVsKsorConflict()` catches explicit markers and missing-receipt/Suspense `Rs.` mismatches today, with implicit Rule 05/11 semantic contradictions & live `bge-m3` recalibration honestly logged in `decision-log.md` as hard pre-Shop-#1 rails.)*
  3. **Clarity for a Reader — `9.5 / 10`:** Crisp, evidence-linked documentation across `step-32-search-by-meaning/NOTES.md`, `venture/docs/decision-log.md`, `venture/product/docs/stores.md`, `venture/product/docs/deletion.md`, synthetic shop policies, hardened 23-case `evals/retrieval.jsonl`, `bge-m3` cost math, and the 3-question co-founder challenge log. *(Gap `-0.5`: Founder solo closeout entries — Practice Questions `?/10`, What I Would Do Differently, and 3-line Reflection — remain pending human completion before opening the PR.)*
- **Still Open / Could Not Verify Locally (Honest Status per `SUBMITTING.md` §4):**
  1. Founder solo entries in `NOTES.md`: Practice Questions (`?/10` + missed domains), *What I Would Do Differently*, and 3-line Reflection.
  2. Founder Git actions: cut branch `step-32-search-by-meaning`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, open PR into protected `main`, confirm hosted **Ledger Desk CI** (`pgvector/pgvector:pg16` + `001`–`011` + `test/search/` + `test/privacy/` + `test/cross-tenant/`) turns green, merge PR, and tag/push `step-32-done`.
  3. Carried-forward pending gates (`SUBMITTING.md` §4): Step 32 staging deploy + live `claude.png`/`chatgpt.png` + live Workers AI `@cf/baai/bge-m3` calibration run (`RET-01`–`RET-23`) + expanded Rule 05/11 conflict detection before Shop #1; Step 31 Cloudflare Container `standard-1` staging deploy + live paid-LLM Promptfoo masking rerun + pre-pilot filter hardening rails; Step 29 live open-weight trial; Step 24/26/27 live-pilot & external reviews.

---

## What I Would Do Differently
- Next time I would include implicit category-level contradiction tests (KSoR Rule 05 Owner Drawings and Rule 11 Till Shortages) and a per-embedder threshold config from day one instead of relying on regex conflict markers and a single hardcoded `0.52` / `0.38` constant.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Pairing `pgvector` hybrid search with Forced RLS (`ledger_desk_app` `NOBYPASSRLS`), read-only `knowledge_passages`, and `build.lock.json` admission lets Ledger Desk cite shop policies and KSoR rules accurately without cross-tenant leaks or draft pollution.
- **Hard:** Remembering that a 100% pass on the F4 deterministic test embedder proves our plumbing, not live `@cf/baai/bge-m3` cosine distributions—and staying disciplined about keeping live calibration honestly pending.
- **Next on my own:** Cut `step-32-search-by-meaning`, run `privacy-check` on staged files, open a PR into protected `main`, wait for hosted CI (`pgvector/pgvector:pg16` + `001`–`011` + `test/search/`) to turn green, merge, and tag `step-32-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `7dca162`, `step-31-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-32-search-by-meaning/NOTES.md` *(verified merged via PR #5 at commit `8ccfa92` on `main`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic policy docs & question set)*
- [x] Passages and embeddings in Neon with pgvector, under forced row-level security *(verified `011_step32_search_by_meaning.sql` applied on Neon `dev`, `SRCH-NEON-01..03` `3/3`, Forced RLS under `ledger_desk_app`, HNSW + GIN indexes)*
- [ ] A `search_documents` tool that cites document and line, and abstains below a threshold, working in Claude and ChatGPT (`claude.png`, `chatgpt.png`) *(shared Face 1 / Face 2 `search_documents` tool verified locally via `SRCH-01..07` & `eval:mcp-tools` `20/20`; staging deploy + live `claude.png`/`chatgpt.png` remain `[ ] pending` under active `$0.00` cloud-deploy freeze per `SUBMITTING.md` §4)*
- [x] A retrieval question set of at least twenty questions runs in CI and fails the build below your targets, with the scores in `NOTES.md` *(verified `evals/retrieval.jsonl` `23` cases, `SRCH-EVAL-CI`: `15/15` `100.0%` recall >= `90%`, `8/8` `100.0%` abstention === `100%`, `0` cross-tenant leaks, wired into `.github/workflows/ci.yml` on `pgvector/pgvector:pg16`)*
- [x] Documents pass through your step 31 privacy module before they are embedded, and the search index is in the canary suite *(verified `FLOW-13` `broad` + fail-closed `refuse_indexing` in `SRCH-06` and `PRIV-CANARY-SEARCH-06`)*
- [x] Tenant isolation: a search never returns another company's passage, even the closest one, with a test *(verified `SRCH-01`, `SRCH-NEON-02`, `XTEN-SRCH-01`, and bidirectional `RET-21..23` with `0` leaks)*
- [x] Your expert's approved rules are searched from what ksor admitted, cited with document and version, and a draft is never found *(verified `search:publish-ksor` `20` admitted / `0` drafts, `SRCH-05` draft rejection, `SRCH-NEON-01` read-only `knowledge_passages` `42501`, and `RET-11..15` citing exact `build.lock.json` `sha256`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1 `9.6 / 9.6 / 9.5` logged with evidence + founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(initial Step 32 targets, conservative threshold stance, ingest workflow/roles, and `FLOW-13` `broad` locked `2026-12-27`, `Who Decided: Me`, plus post-co-founder-challenge live `bge-m3` calibration gate, batched reviewer digest, and Rule 05/11 KSoR conflict-hardening rails logged `2026-12-27`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-32-done` and pushed *(verified `step-32-done` → `8ccfa927064e75077edb1e24a241eb09da505818` on `main`; staging deploy, live `claude.png`/`chatgpt.png`, live `@cf/baai/bge-m3` calibration gate, Rule 05/11 conflict-hardening rails, and prior Step 24/26/27/29/31 live gates remain honestly `[ ] pending` per `SUBMITTING.md` §4)*
