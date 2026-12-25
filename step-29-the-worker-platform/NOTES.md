# Step 29: The Worker Platform — Notes

**Done when:** Step 29 is done when `platform-policy.md` locks workers, data classes, API scopes, and webhook events; the versioned control plane, AI Gateway model router, worker role contracts, `/api/v1/` public API (hashed scoped rate-limited keys + Zod-generated `openapi.json`), and signed idempotent outbound webhooks pass failing-first tests plus full `workers`, `contract` (Forced-RLS `008_step29_*.sql`), `typecheck`, and `eval:mcp-tools` suites at `$0.00`; `model-trial.md` has the runnable Promptfoo harness ready; and `NOTES.md` logs the weekly routing report, Dr. Gilsdorf grades, Practice score, and reflection—while keeping the live open-weight run and Step 24/26/27 live-pilot gates honestly `[ ] pending`.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-25`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze intact, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 29 commits land on feature branch `step-29-worker-platform` and merge via PR once CI passes green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` (clean before Phase 1)
  - `git branch --show-current`: `main`
  - `git rev-parse HEAD`: `ec51184f255076e51b3ebafef8671727a3a2ae5b` (`ec51184`)
  - `git describe --tags --abbrev=0`: `step-28-done`
  - `git ls-files venture/product/.dev.vars`: empty (confirmed untracked)
- **Honest Gate Status (`SUBMITTING.md` §4):**
  - **Live open-weight model trial (Step 29):** Option 1 locked by founder — build the full AI Gateway router, Workers AI adapter, expanded Promptfoo golden + held-out config, and deterministic/recorded routing & fallback tests at `$0.00`, and draft `venture/docs/model-trial.md` with candidate models, published pricing, and runnable harness, while keeping the **live open-weight run** checkbox honestly **`[ ] pending`** until the live-LLM freeze lifts.
  - **Step 24/26/27 live-pilot & external-review gates:** Remain honestly **`[ ] pending`** until `PILOT-01` pays `PKR 3,500` by `2026-12-31`, Trigger 4 clears, and external §4 human security + lawyer reviews clear.

---

## Locked Step 29 Founder Policy & Debt-Bridge Decisions (`2026-12-25`, Before Co-Founder Challenge)
- **Named Workers & Hard Veto (`venture/product/docs/platform-policy.md`):**
  - `categorizer` (classification & Suspense flagging), `monthly-close` (close workflow & report drafting), `owner-questions` (read/clarify open questions).
  - **Hard rule:** NO autonomous worker may ever invoke `approve_or_reject_close` (preserves `review-contract.md`'s `human:expert` veto).
- **Data Classes & Model Allowlist:** `public`, `customer-financial`, and `personal`. Open-weight Workers AI models allowed **only** for `public` and placeholder-redacted `customer-financial` drafts; `personal` data strictly blocked from disallowed models **even on fallback** (fail closed, never widen).
- **API Key Scopes & Outbound Webhooks:** `owner` (operational + key/webhook management, **never** `close:approve` — `SEC-02` parity), `reviewer` (read + review/question/halt actions), `viewer` (read-only, owner-only categories redacted). Outbound webhook events: `close.ready`, `close.blocked`, `suspense.pending`.
- **Debt-Bridge Scope:** Keep `DEBT-03` (Hyperdrive), `DEBT-07` (Neon Better Auth), and `SEC-15` (Cron org list) deferred per their locked triggers, while preventing debt regressions via standalone modules (`src/platform/`, `src/router/`, `src/api/`, `src/webhooks/outbound.ts`), a separate API-key store outside `AuthDoorDO`'s `_ba_snapshot`, a shared Neon helper reusing `src/dsor/pg-ssl.ts`, a reusable per-key rate limiter (`DEBT-15`), Queue-backed async outbound webhooks (`DEBT-09`/`DEBT-04`), and Forced-RLS + composite `(org_id, ...)` indexes in `008_step29_worker_platform.sql`.

---

## Phase 1: Policy, Notes & Failing-First Tests (`2026-12-25`, Zero `src/` or Migration Edits)
- Authored [`venture/product/docs/platform-policy.md`](../venture/product/docs/platform-policy.md) encoding all founder-locked workers, role contracts, data classes, AI Gateway model allowlist/fallback rules, API key scopes/rate limits, OpenAPI parity, and signed idempotent outbound webhooks.
- Wrote failing-first test suites before any `src/` implementation or `008_step29_*.sql` migration:
  - `venture/product/test/step29-worker-platform.workers.test.ts` (`PLAT-01`..`PLAT-05`, `API-01`, `API-02`, `HOOK-01`)
  - `venture/product/test/contract/step29-platform-rls.contract.test.ts` (`PLAT-NEON-RLS-01`, `PLAT-NEON-RLS-02`)
- **Verified Phase 1 Failing-First Runs (Every Command Run Separately, `$0.00`, Zero `src/` or Migration Edits):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product test -- --project workers test/step29-worker-platform.workers.test.ts`: **FAIL RED (`exit 1`, `8 failed | 0 passed (8)`)** — `PLAT-01` (`404` vs `200`), `PLAT-02` (`404` vs `200`), `PLAT-03` (`404` vs `503`), `PLAT-04` (`404` vs `403`), `PLAT-05` (`404` vs `200`), `API-01` (`404` vs `403`), `API-02` (`401` vs `200`), `HOOK-01` (`404` vs `201`).
  - `npm --prefix venture/product test -- --project contract test/contract/step29-platform-rls.contract.test.ts` *(live Neon `dev`)*: **FAIL RED (`exit 1`, `2 failed | 0 passed (2)`, clean `afterAll`)** — `PLAT-NEON-RLS-01` (`Missing table worker_definitions from migration 008`) and `PLAT-NEON-RLS-02` (`relation "platform_assignments" does not exist`; named `platform_assignments` to avoid colliding with Step 18's existing `worker_assignments` table).

---

## Phase 2: Standalone Platform Implementation & Additive Migration `008` (`2026-12-25`, `$0.00`)
- Added additive migration [`venture/product/src/dsor/migrations/008_step29_worker_platform.sql`](../venture/product/src/dsor/migrations/008_step29_worker_platform.sql) (`worker_definitions`, `platform_assignments`, `routing_events`, `api_keys`, `outbound_webhooks`, `outbound_webhook_deliveries`) with Forced RLS on all 5 tenant-scoped tables, composite `(org_id, ...)` indexes (`DEBT-13` parity), hashed-only `api_keys.key_hash`, DB-level `approve_or_reject_close` / `close:approve` vetoes, and `UNIQUE (subscription_id, event_id)`. Confirmed `.github/workflows/ci.yml` runs `npm run db:migrate` (`src/dsor/migrate.mjs`), which auto-discovers and applies `008_step29_worker_platform.sql` on ephemeral `postgres:16`.
- Built standalone modules honoring all locked `debt-plan.md` bridges (`src/platform/`, `src/router/`, `src/api/`, `src/webhooks/outbound.ts`) with dedicated `PlatformControlDO` (`company:<orgId>:platform`) and `ApiKeyDirectoryDO` (`global:api-key-directory`, zero `AuthDoorDO` `_ba_snapshot` bloat), shared `neon-client.ts` reusing `resolvePgSsl()`, reusable `SqliteMinuteRateLimiter` (`DEBT-15`), Queue-backed async outbound webhooks with `msg.retry()` on failure (`DEBT-09`/`DEBT-04`), and live Zod 4 `GET /api/v1/openapi.json`.
- **Verified Phase 2 Green Results (Every Command Run Separately, Zero Phase 1 Test Edits, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`008` applied cleanly to Neon `dev`)**
  - `npm --prefix venture/product test -- --project workers test/step29-worker-platform.workers.test.ts`: **PASS (`exit 0`, `8 / 8` passed)**
  - `npm --prefix venture/product test -- --project contract test/contract/step29-platform-rls.contract.test.ts`: **PASS (`exit 0`, `2 / 2` passed)**
  - `npm --prefix venture/product test -- --project workers`: **PASS (`exit 0`, `13 / 13` files, `110 / 110` tests passed)**
  - `npm --prefix venture/product test -- --project contract`: **PASS (`exit 0`, `7 / 7` files, `46 / 46` tests passed, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`exit 0`, `20 / 20`, target `>= 18 / 20`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`exit 0`, `found 0 vulnerabilities`)**

---

## Weekly Routing Report (Local-Dev Staging Simulation, `$0.00`)
- **Command:** `npm --prefix venture/product run demo:step29` (`scripts/run-step29-weekly-routing-dev.mjs` against live local `wrangler dev` on `127.0.0.1:8799`, `$0.00`, `0` live LLM calls, 100% synthetic tenant `zRyEpZkYNJ3eJYGINmUdtVMB6dDUk9nW`).
- **Workload:** `70` assignments across 7 simulated days (`69` routed + `1` fail-closed `503 POLICY_FALLBACK_DENIED` on `personal` data when all Paid-Tier models were unavailable). Total simulated AI cost: **`$0.040165` (`PKR 11.0856`)**, **`3` fallback events (`2` succeeded on Paid-Tier fallback, `1` refused fail-closed)**.

### Breakdown by Worker & Activity
| Worker | Activity | Calls | Modeled Cost (USD) | Modeled Cost (PKR) |
| --- | --- | ---: | ---: | ---: |
| `categorizer` | `categorize_lines` | `45` | `$0.026055` | `PKR 7.1910` |
| `owner-questions` | `owner_qa` | `15` | `$0.008222` | `PKR 2.2693` |
| `monthly-close` | `close_draft` | `10` | `$0.005888` | `PKR 1.6253` |
| **Total** | | **`70`** | **`$0.040165`** | **`PKR 11.0856`** |

### Breakdown by Model & Data Class
| Dimension | Bucket | Calls | Modeled Cost (USD) | Modeled Cost (PKR) |
| --- | --- | ---: | ---: | ---: |
| **Model** | `google-ai-studio / gemini-3.5-flash-lite` | `67` | `$0.038757` | `PKR 10.6970` |
| **Model** | `google-ai-studio / gemini-3-flash-preview` *(fallback)* | `2` | `$0.001408` | `PKR 0.3886` |
| **Model** | `policy-refused / none` *(fail-closed)* | `1` | `$0.000000` | `PKR 0.0000` |
| **Data Class** | `customer-financial` | `65` | `$0.037733` | `PKR 10.4143` |
| **Data Class** | `personal` | `5` | `$0.002432` | `PKR 0.6713` |

### Every Fallback Taken & Reason
| Correlation ID | Worker | Activity | Data Class | From → To | Outcome | Reason |
| --- | --- | --- | --- | --- | :---: | --- |
| `corr_ab8d17c871764974` | `monthly-close` | `close_draft` | `customer-financial` | `gemini-3.5-flash-lite` → `gemini-3-flash-preview` | `fallback_succeeded` | `gemini-3.5-flash-lite:model_unavailable` |
| `corr_a8fa5e8274894397` | `owner-questions` | `owner_qa` | `personal` | `gemini-3.5-flash-lite` → `gemini-3-flash-preview` | `fallback_succeeded` | `gemini-3.5-flash-lite:model_unavailable` |
| `corr_4d44058258bf4fc5` | `owner-questions` | `owner_qa` | `personal` | `gemini-3.5-flash-lite` → `null` | `fallback_refused` | All Paid-Tier models unavailable; Workers AI blocked (`data_class_personal_forbids_workers-ai`) & Free Tier blocked (`provider_disabled_for_production:google-free`) |

### Local Public API & Signed Webhook Smoke Verification (`demo:step29`)
- `GET /api/v1/openapi.json`: **`200`**, `openapi: "3.1.0"`, **`11` single-definition tools** matched.
- `POST /api/v1/api-keys` → `GET /api/v1/books/summary?month=2026-11` (`Authorization: Bearer ld_live_d719ab...`, role `viewer`): **`200`**, `redactedOwnerOnlyLines: true`, `x-ratelimit-limit: 30`, `x-ratelimit-remaining: 29`.
- `POST /api/v1/webhooks` + `POST /api/v1/webhooks/emit` (`close.ready`, `evt_demo_close_ready_01`): signed with `x-ledgerdesk-signature: sha256=7ee1c7ba342...`, first delivery `duplicate: false`, retried delivery `duplicate: true` & `actedCount: 1`.

### Proposed Routing Change (Pending Founder Decision)
- **Proposal:** Keep **`categorize_lines` on `gemini-3.5-flash-lite` (Paid Tier via AI Gateway)** today rather than switching immediately to Workers AI `@cf/qwen/qwen2.5-72b-instruct`, and gate any future switch strictly on (1) passing `>= 10 / 10` on our live Promptfoo golden + held-out trial (`venture/docs/model-trial.md`) once the `$0.00` freeze lifts AND (2) Step 31 server-side placeholder redaction.
- **Evidence:** In the 1-week report, 45 `categorize_lines` calls cost `$0.026 / week` (`PKR 7.19 / week`). Switching to Qwen saves `~$0.022 / week` (`PKR 6.10 / week`, `~PKR 25 / shop-month`), whereas **one single extra 2-minute ACCA human error fix (`PKR 66.67` at `PKR 2,000/hr`) wipes out ~11 weeks of token savings** (`0.4%` error-rate break-even).
- **Founder Decision (Accept / Refuse):** **Accepted (`Who Decided: Me`, `2026-12-25`)** — kept `categorize_lines` on Paid-Tier `gemini-3.5-flash-lite` via AI Gateway and tightened `platform-policy.md`, `src/router/index.ts`, and `evals/workers-ai-promptfoo-provider.mjs` post-co-founder challenge so Workers AI open-weight models are restricted strictly to **`public` + synthetic evals** until Step 31 server-side redaction, post-freeze live trial (`>= 10/10`), and commercial volume justify revisiting. Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).

---

## Open-Weight Model Trial Harness (Option 1 — `$0.00` Freeze)
- Built runnable side-by-side Promptfoo harness comparing `gemini-3.5-flash-lite` vs. founder-picked **Candidate A (`@cf/qwen/qwen2.5-72b-instruct`)** on Cloudflare Workers AI via Cloudflare AI Gateway:
  - [`venture/product/evals/workers-ai-promptfoo-provider.mjs`](../venture/product/evals/workers-ai-promptfoo-provider.mjs) (code-enforced `dataClass === 'public'` & `placeholderRedacted === true` guard before fetch — matching post-challenge tightened `platform-policy.md`)
  - [`venture/product/evals/golden-and-heldout-cases.jsonl`](../venture/product/evals/golden-and-heldout-cases.jsonl) (`5` golden `GC-01`..`05` + `5` held-out `HO-01`..`05` KSoR Rules 05/06/07/09/10/20 & approval veto cases, 100% synthetic `SHOP_SYNTH_01`)
  - [`venture/product/evals/promptfoo-model-trial.yaml`](../venture/product/evals/promptfoo-model-trial.yaml) (`npm --prefix venture/product run eval:model-trial`)
  - [`venture/docs/model-trial.md`](../venture/docs/model-trial.md) (Candidate A `@cf/qwen/qwen2.5-72b-instruct` locked by founder, published pricing, cost-per-successful-job break-even math, and honest **`[ ] Pending ($0.00 freeze)`** live run status).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-25` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, All Green Locally):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)** *(re-verified after post-challenge router & `PLAT-03` tightening)*
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`008_step29_worker_platform.sql` applied cleanly to Neon `dev`; auto-discovered in `.github/workflows/ci.yml`)**
  - `test/step29-worker-platform.workers.test.ts`: **PASS (`8 / 8` red → `8 / 8` green)** *(including tightened `PLAT-03` proof that `placeholderRedacted: true` `customer-financial` also fails closed `503 POLICY_FALLBACK_DENIED` when Paid-Tier models are unavailable)*
  - `test/contract/step29-platform-rls.contract.test.ts` *(live Neon `dev`)*: **PASS (`2 / 2` red → `2 / 2` green)**
  - Full `workers` suite: **PASS (`13 / 13` files, `110 / 110` tests)**
  - Full `contract` suite *(live Neon `dev`)*: **PASS (`7 / 7` files, `46 / 46` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20`, target `>= 18 / 20`, `$0.00`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `npm --prefix venture/product run demo:step29`: **PASS (`exit 0`, 70-call 1-week synthetic routing report + OpenAPI 3.1 + Bearer API key + HMAC-signed idempotent webhook retry)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness — `9.5 / 10`:** All 8 Workers platform/API/webhook tests and 2 Neon `dev` Forced-RLS tests proved red-before-green and passed with zero Phase 1 test loosening; additive migration `008_step29_worker_platform.sql` preserved Step 18's `worker_assignments` untouched; standalone modules (`src/platform/`, `src/router/`, `src/api/`, `src/webhooks/outbound.ts`) honored all locked `debt-plan.md` bridges (`DEBT-03`, `DEBT-07`, `DEBT-09`/`04`, `DEBT-10`, `DEBT-13`, `DEBT-15`, `DEBT-17b`); post-challenge tightening restricted Workers AI to `public` only in both `platform-policy.md` and `src/router/index.ts` + `PLAT-03`. *(Gap `-0.5`: Hosted GitHub Actions PR run on `step-29-worker-platform` and the live post-freeze Promptfoo open-weight run remain pending under our `$0.00` freeze / founder-owned Git workflow.)*
  2. **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Universal autonomous-worker veto on `approve_or_reject_close` enforced in code (`src/platform/registry.ts`) AND Postgres `CHECK` constraint (`008_step29_worker_platform.sql`); `owner` barred from minting `close:approve` API keys (`SEC-02` parity); `personal` and `customer-financial` fail closed (`503 POLICY_FALLBACK_DENIED`) on fallback and never reach Workers AI or Free Tier; hashed-only SHA-256 company API keys stored in dedicated `ApiKeyDirectoryDO` (zero `_ba_snapshot` bloat) with instant revocation and per-key `429` rate limits; viewer `OWNER_ONLY_CATEGORIES` redaction preserved on API keys; Forced RLS + composite `(org_id, ...)` indexes verified across all 5 new Neon tenant tables; `.dev.vars` verified untracked (`git ls-files` empty); zero secrets, zero PII, zero real `PILOT-01` data, zero academy-owned file edits, zero Git write commands. *(Gap `-0.2`: `DEBT-03` Hyperdrive unified runtime and `DEBT-07` Neon Better Auth remain deferred under their locked pre-prod / pre-multi-shop blockers.)*
  3. **Clarity for a Reader — `9.5 / 10`:** Crisp `platform-policy.md`, complete 1-week local-dev routing report with per-fallback explanations and cost-per-successful-job break-even math, honest `[ ] pending` markers in `model-trial.md` and `NOTES.md`, and transparent `Who Decided: Me` record in `venture/docs/decision-log.md`. *(Gap `-0.5`: Founder's solo closeout entries — Practice Questions score, What I Would Do Differently, and 3-line Reflection — are still pending human completion before opening the PR.)*
- **Still Open (Honest Status per `SUBMITTING.md` §4):**
  1. Founder solo entries in `NOTES.md`: Practice Questions (`?/10` + missed domains), *What I Would Do Differently*, and 3-line Reflection.
  2. Founder Git actions: commit on `step-29-worker-platform` branch, open PR into protected `main`, verify hosted **Ledger Desk CI** (`001`–`008` on ephemeral `postgres:16`) passes green, merge PR, and tag/push `step-29-done`.
  3. Live open-weight Promptfoo run (`eval:model-trial` with Candidate A `@cf/qwen/qwen2.5-72b-instruct`) remains honestly `[ ] pending` until the `$0.00` live-LLM freeze lifts; Step 24/26/27 live-pilot & external-review gates remain honestly `[ ] pending` until `PILOT-01` pays `PKR 3,500` by `2026-12-31`, Trigger 4 clears, and external §4 reviews clear.

---

## What I Would Do Differently
- Next time I would lock the open-weight model allowlist strictly to `public` + synthetic evals from the very start instead of leaving a caller-controlled `placeholderRedacted: true` flag open before deterministic server-side redaction exists.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Building the worker registry, AI Gateway router, `/api/v1/` public API, and signed outbound webhooks as standalone modules keeps our core monolith and `AuthDoorDO` clean while sharing one Zod 4 tool layer and Forced-RLS contract.
- **Hard:** Tightening `platform-policy.md` after the co-founder challenge—accepting that saving ~PKR 25/shop-month isn't worth a PKR 66.67 ACCA correction or an unverified privacy flag.
- **Next on my own:** Open a PR from `step-29-worker-platform` into protected `main`, wait for hosted CI (`001`–`008` on `postgres:16`) to go green, merge, and tag `step-29-done`—keeping the live open-weight run and Step 24/26/27 live-pilot gates honestly `[ ] pending`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `ec51184`, `step-28-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-29-the-worker-platform/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked, `0` PII / `0` `PILOT-01` data across diff)*
- [x] Workers are versioned definitions in a registry with a lifecycle, and assignments are routed and charged *(verified by `PLAT-01`, `PLAT-05`, `008_step29_worker_platform.sql`)*
- [x] A model registry with prices, limits and data classes; all calls through AI Gateway *(verified by `PLAT-03`, `src/router/index.ts`)*
- [x] Role contracts are checked in code on every tool call and Workflow start, with a test per contract *(verified by `PLAT-04`, universal `approve_or_reject_close` veto)*
- [x] `NOTES.md` has the routing report and the routing change you made or refused *(1-week local-dev routing report logged above; founder accepted keeping `categorize_lines` on Paid-Tier `gemini-3.5-flash-lite` and tightened Workers AI to `public`/synthetic only until Step 31)*
- [x] A public API on the same tool layer, with company API keys (hashed, scoped, revocable), an OpenAPI description and signed webhooks *(verified by `API-01`, `API-02`, `HOOK-01`, `demo:step29`)*
- [ ] `model-trial.md` compares one open-weight model with the current one on the same golden set, by cost per successful job and rule-following, with your decision *(Option 1: harness, candidates, published pricing, and golden + held-out config built at `$0.00`; **live open-weight trial run remains honestly `[ ] pending`** until the live-LLM freeze lifts per `SUBMITTING.md` §4)*
- [x] Tenant isolation: no assignment, context, fallback, API key or webhook crosses companies, and the data-class test proves data never reaches a model its class forbids *(verified by `PLAT-02`, `PLAT-03`, `API-01`, `HOOK-01`, `PLAT-NEON-RLS-01/02`, `110/110` workers, `46/46` contract)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1: `9.5 / 9.8 / 9.5` logged with evidence + founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(logged `2026-12-25`, `Who Decided: Me`, including post-challenge tightening of Workers AI to `public`/synthetic only)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-29-done` and pushed *(held until branch PR merges green on `main`; live open-weight trial and Step 24/26/27 live-pilot gates remain honestly `[ ] pending` per `SUBMITTING.md` §4)*
