# Step 25: Measure Before Launch — Notes

**Done when:** Step 25 is done when `venture/docs/metrics.md` is committed alone with pre-launch targets dated 2026-12-24, `sean-ellis-survey.md` and `decision-log.md` are updated, every job across worker, Workflow, and MCP emits one `correlation_id` and Forced-RLS `usage` rows on Neon `dev`, cross-tenant isolation tests pass, and the weekly report runs cleanly on 50 synthetic jobs at $0.00 cost.

---

## Standing Constraints & Infra Boundary
- **Local + Neon `dev` only:** `wrangler dev`, Vitest Cloudflare Workers pool, and existing free-tier Neon `dev` branch (`$0.00` cost, zero live LLM calls, Step 15 deploy freeze active).
- **Clean handoff verified:** `main` clean at `d35559d`, `step-24-done` verified locally and on `origin` at `adf6ac0`, `.dev.vars` untracked (`git ls-files` empty), zero academy-owned files modified, zero PII / real `PILOT-01` data in Git.

---

## Phase 1 — Pre-Launch Docs & Architecture Decisions (Before Any Code or Migration)

### Deliverables Drafted
- [`venture/docs/metrics.md`](../venture/docs/metrics.md) — Dated `2026-12-24` with founder-set pre-launch definitions, targets, and false positives for Activation, Day 7 Retention, Day 30 Retention, Revenue, and Referral *(committed standalone at `a170d78` before any Step 25 code or migration `006`)*.
- [`venture/docs/sean-ellis-survey.md`](../venture/docs/sean-ellis-survey.md) — Main Sean Ellis question + 2 follow-ups, trigger after 2nd completed job, anonymous storage design (`response_id`, `cohort_week`, `completed_jobs_count`, zero PII; no `pmf_survey_responses` table in migration `006`) *(committed at `26961a9`)*.
- [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) — Logged Step 25 founder decision on pre-launch PMF targets and Decisions 2–7 *(committed at `26961a9`)*.

### Locked Technical Decisions (Decisions 2–7 — Founder-Confirmed `2026-12-24`)
2. **Dual-store parity:** Clean `src/usage/` port with `NativeNeonUsageAdapter` (Neon migration `006_step25_usage.sql`, Forced RLS, `ledger_desk_app`) + `DoSqliteUsageAdapter` (Workers tests / `OrgProcessStoreDO`), plus tenant-scoped `GET /api/v1/usage` (`owner` and `reviewer` only).
3. **Granularity (`Option A`):** `1` row per `model_call` + `1` deterministic row (`model = 'deterministic-code'`, `tokens_in = 0`, `tokens_out = 0`, `call_kind = 'deterministic_step'`) for pure-code Workflow/approval steps, all sharing `(org_id, job_id, correlation_id)`. Weekly report counts distinct `job_id`s and sums cost per `job_id`.
4. **Verified autonomy states (`accepted_or_corrected`):** `'accepted'`, `'corrected'`, `'pending'`, and `'not_applicable'` (for read-only `ask_books` queries so they never inflate the verified autonomy rate denominator).
5. **Correlation ID policy:** Always generate `corr_<id>` at the Worker boundary (accept incoming `x-correlation-id` only if strictly matching `[a-zA-Z0-9_-]{8,64}` for trace joining, never for auth/tenant identity), echo `x-correlation-id` on HTTP/MCP responses, and propagate through `PiLedgerWorker`, `MonthlyCloseWorkflow`, `OrgProcessStoreDO`, `EVENTS_QUEUE`, and metadata-only structured logs.
6. **50 synthetic jobs dataset:** Seed/run 50 synthetic jobs across 4–5 `org_synth_m25_*` shops and 4–5 weekly cohorts on Neon `dev`, clearly labeled as a **Synthetic Dev Baseline**.
7. **Sean Ellis survey storage:** Document anonymous design in `sean-ellis-survey.md` only for Step 25 (no `pmf_survey_responses` table in migration `006`).

---

## Co-Founder & Domain-Expert Challenge on My Initial Metrics (Recorded Before Launch)

*(Per Step 25 prompt 2 & `AGENTS.md`: my targets in `venture/docs/metrics.md` stay exactly as I decided them; my AI co-founder and domain expert challenged the following weak spots so I can decide whether to tighten any wording before committing `metrics.md` or watch for them at Step 27.)*

1. **Activation (`70%+` completing first full monthly close handover with an ACCA decision within 7 days of signup):**
   - *Domain-expert challenge:* An "ACCA reviewer **decision**" technically includes a **rejection** (`Needs Revision`). A rejected close has not delivered a verified Close Pack yet — watch that we only count a **signed, approved Close Pack** (or distinguish *handover complete* from *pack released*) so a bounced close never inflates activation.
   - *Co-founder challenge:* Starting the 7-day clock at *signup* can penalize a shop that signs up on the 15th of the month and waits for month-end statements (vs. 7 days from complete statement handover, per Step 15 Trigger 2). Also, at 1–2 concurrent Founding Pilot shops, `70%+` is binary (`1/2 = 50%` fails; `2/2 = 100%` passes) — always show `k of n`.
2. **Day 7 Retention (`60%+` submitting ≥ 1 new expense/bank batch or review response in days 5–9):**
   - *Co-founder challenge:* For a **monthly** close product, days 5–9 can create both a **false negative** (a healthy shop that dumps everything once at month-end) and a **false positive** (sending one low-effort `PKR 200` WhatsApp tea receipt in week 1 and still churning before Month 2). Treat Day 7 as an engagement leading indicator, never a substitute for Month-2 close retention.
3. **Day 30 Retention (`50%+` initiating & completing a 2nd consecutive monthly close in days 25–35):**
   - *Co-founder & domain-expert challenge:* `50%` monthly retention implies **50% monthly churn** (average lifetime = 2 months), which barely recovers a free Month-1 Diagnostic (`~PKR 1,214` direct cost) + founder onboarding time. More importantly, because Month 1 is **free** and Month 2 is the first **paid** close (`PKR 3,500`), Month 2 only proves real stickiness if it is **completed AND paid** — a free second close would be a false positive. Acceptable as a small-`n` pilot floor, too low for steady-state bookkeeping PMF (where accountants typically expect `80%+`).
4. **Revenue (`1–2` paying shops with settled invoice post-pilot):**
   - *Co-founder challenge:* Settled cash ≠ silence is sharp and honors Step 15 Trigger 3. Two hidden false positives to watch in Step 27: (a) **warm-network courtesy payment** (100% of Steps 12–15 contacts were warm network — a supportive friend paying once is not market pull), and (b) **negative-margin revenue** (collecting `PKR 3,500` while ACCA review blows past `35 min` / `PKR 1,200` or founder prep exceeds `45 min`, failing Step 15 Trigger 4).
5. **Referral (`1` referral per `4–5` activated shops that starts onboarding):**
   - *Co-founder challenge:* Capped at `1–2` concurrent Founding Pilot shops (`founders.md`), a `1-per-4–5` ratio cannot even be measured until we expand capacity with a backup ACCA reviewer. Also, *"starts onboarding"* without submitting a full month of records can hide polite warm intros — tracking whether the referred shop actually **activates** closes that loophole.

---

## Phase 2 — Implementation, Tests & Synthetic 50-Job Weekly Report

### What I Built
- **Neon Migration `006_step25_usage.sql`:** [`venture/product/src/dsor/migrations/006_step25_usage.sql`](../venture/product/src/dsor/migrations/006_step25_usage.sql) — Applied cleanly to Neon `dev` via `npm run db:migrate`. Creates `usage` under `ENABLE` + `FORCE ROW LEVEL SECURITY` (`tenant_isolation` policy, `NOBYPASSRLS` role `ledger_desk_app` granted `SELECT, INSERT, UPDATE`; `DELETE` revoked), enforcing Option A `call_kind` (`model_call` | `deterministic_step`) and `accepted_or_corrected` (`accepted` | `corrected` | `pending` | `not_applicable`) CHECK constraints and strict `correlation_id` regex validation.
- **Shared Usage & Correlation Module (`venture/product/src/usage/`):**
  - [`correlation.ts`](../venture/product/src/usage/correlation.ts) — Generates `corr_<id>`, validates optional incoming `x-correlation-id` strictly against `^[a-zA-Z0-9_-]{8,64}$`, echoes `x-correlation-id` via `withCorrelationHeader()`, and emits metadata-only JSON structured logs (`logStructuredMetadata()`, zero PII / zero record text).
  - [`types.ts`](../venture/product/src/usage/types.ts) — Zod 4 schemas, `UsageStore` port, and deterministic `computeUsageCost()` using Step 16/18 measured rates (`gemini-3.5-flash-lite`, `276 PKR/USD`).
  - [`adapters/native-neon.ts`](../venture/product/src/usage/adapters/native-neon.ts) (`NativeNeonUsageAdapter`, strict `ssl: true` + `SET LOCAL ROLE ledger_desk_app` + `set_config`) and [`adapters/do-sqlite.ts`](../venture/product/src/usage/adapters/do-sqlite.ts) (`DoSqliteUsageAdapter` inside tenant-scoped `OrgProcessStoreDO`).
  - [`weekly-report.sql`](../venture/product/src/usage/weekly-report.sql) & [`weekly-cohort-report.sql`](../venture/product/src/usage/weekly-cohort-report.sql) — Production SQL queries grouping by `(org_id, job_id)` so multi-row Option A jobs are never double-counted, excluding `pending` and read-only `not_applicable` from the Verified Autonomy Rate denominator, and computing weekly cohort activation + Day 7 / Day 30 retention.
- **End-to-End Wiring:** Propagated `correlationId` and Option A usage recording across [`src/index.ts`](../venture/product/src/index.ts) (including tenant-isolated `GET /api/v1/usage` restricted to `owner` and `reviewer` only; `viewer` -> `403`), [`src/channels/whatsapp.ts`](../venture/product/src/channels/whatsapp.ts) (echoing `x-correlation-id`, logging metadata-only events, and recording `channel: 'whatsapp'` usage rows), [`src/pi-worker.ts`](../venture/product/src/pi-worker.ts) (`1` `model_call` row per turn), [`src/workflows/monthly-close.ts`](../venture/product/src/workflows/monthly-close.ts), [`src/workflows/org-process-store.ts`](../venture/product/src/workflows/org-process-store.ts) (including `EVENTS_QUEUE` metadata-only `correlationId` propagation), and [`src/mcp/server.ts`](../venture/product/src/mcp/server.ts).
- **Weekly Report Script:** [`venture/product/scripts/run-weekly-report-dev.ts`](../venture/product/scripts/run-weekly-report-dev.ts) (`npm run report:weekly`), writing every synthetic row through `NativeNeonUsageAdapter` (Forced RLS) and outputting [`venture/product/docs/weekly-report-baseline.md`](../venture/product/docs/weekly-report-baseline.md).

### Separate Verification Runs (All Green, `$0.00` Live LLM Cost)
- **Failing-First RED Proof (before migration `006` or `src/usage/`):**
  - `test/step25-usage-correlation.workers.test.ts`: **0 / 5 passed (5 RED)** on missing `x-correlation-id` & `GET /api/v1/usage`
  - `test/contract/step25-usage-rls.contract.test.ts`: **0 / 3 passed (3 RED)** on missing `public.usage` & `weekly-report.sql`
- **Post-Implementation GREEN Runs (each executed separately):**
  - `npm run db:migrate`: exit `0` (`001` through `006_step25_usage.sql` applied cleanly to Neon `dev`)
  - `npm run typecheck`: exit `0` (`0` errors)
  - `test/step25-usage-correlation.workers.test.ts`: **5 / 5 passed** (`USG-CORR-01`, `USG-WORKER-02`, `USG-WORKFLOW-03`, `USG-MCP-04`, `USG-TENANT-05`)
  - `test/contract/step25-usage-rls.contract.test.ts`: **3 / 3 passed live on Neon `dev`** (`USG-NEON-RLS-01`, `USG-NEON-RLS-02`, `USG-NEON-REPORT-03`)
  - `npm run report:weekly`: exit `0` (50 synthetic jobs / 57 Option A rows on Neon `dev`)
  - Regression suites: `test/security/security-review.workers.test.ts` (**13 / 13 passed**), `test/contract/step24-security-hardening.contract.test.ts` (**3 / 3 passed live on Neon `dev`**), `test/tenant/whatsapp-channel.workers.test.ts` (**8 / 8 passed**), `test/mcp/mcp-connector.workers.test.ts` (**8 / 8 passed**), `test/screens/review-screen.workers.test.ts` (**8 / 8 passed**), `test/tenant/cross-tenant.workers.test.ts` + `test/long-work/long-work.workers.test.ts` (**17 / 17 passed**), `test/step18-durable-worker.test.ts` + `test/step19-workflows-handoff.test.ts` (**29 / 29 passed**)

### Synthetic Dev Baseline (50 Made-Up Jobs on Neon `dev` — NOT Real Pilot Data)
> Recorded strictly separately from real Step 26 pilot metrics ([`weekly-report-baseline.md`](../venture/product/docs/weekly-report-baseline.md)):
- **Active Companies:** `5` (`org_synth_m25_shop01`–`05` across `5` weekly cohorts)
- **Total Distinct Jobs:** `50` (`57` Option A rows — multi-row closes counted once)
- **Finalized Human-Decided Jobs:** `29` (`21` accepted, `8` corrected; excludes `4` `pending` & `17` read-only `not_applicable`)
- **Verified Autonomy Rate (Synthetic Baseline):** **`72.41%` (`21 / 29`)**
- **Average Cost per Job:** **`PKR 0.5354`** (`$0.001940`; total 50-job cost `PKR 26.7718`)
- **Average Human Review Minutes:** **`13.36 min`** (all monthly closes `18–31 min`, within `≤ 35 min` cap)
- **Activation:** **`4 / 5` (`80.0%`)** *(Shop 05 partial expenses + `ask_books` excluded as non-activated false positive)*
- **Day 7 Retention (of Activated):** **`3 / 4` (`75.0%`)** · **Day 30 Retention (of Activated):** **`3 / 4` (`75.0%`)**

---

## Co-Founder Talk-Through: Pre-Data Pilot Predictions (Step 25 Prompt 6)

> **PRE-DATA FOUNDER PREDICTIONS (Recorded `2026-12-24` Before Any Real Step 26 Pilot Data — Strictly Separate From the 50-Job Synthetic Dev Baseline Above):**

| Metric | Pre-Launch Target (`metrics.md`) | My Pre-Data Pilot Prediction (`1–2` Founding Pilot Shops) | My Reasoning | Co-Founder Reaction & False Positive to Watch For |
| --- | --- | --- | --- | --- |
| **Q1 — Activation** | `70%+` completing first full monthly close handover with an ACCA decision within 7 days of signup | **`1 of 2` pilot shops (`50%`)** | Because `3/3` Step 14 testers hesitated to hand over raw cash/bank records, even with a warm-network intro it is realistic that only `1 of 2` shops pushes through the full 7-day window without stalling on missing Easypaisa statements or handwritten ledger photos. `2 of 2 (100%)` feels too optimistic for a first real pilot, while `1 of 2` still proves the onboarding + ACCA review loop end-to-end. | *Reaction:* Honest and grounded — **flags that we expect to miss our `70%+` target on the first 2 shops unless Step 26 reduces handover friction** (e.g., 15-min guided export check). *False positive:* Counting partial bank pages without daily cash/notebooks, counting an ACCA **rejection (`Needs Revision`)** as activation, or masking broken onboarding with `> 45 min` founder hand-chasing (breaking Step 15 Trigger 4). |
| **Q2a — Day 7 Retention** | `60%+` submitting `≥ 1` new expense/bank batch or review response in days 5–9 | **`0 of 1` (`0%`)** unprompted between days 5 and 9 *(of the 1 activated shop)* | Retail shop owners think on a month-end cycle, not a weekly accounting habit. Once Month 1's close is handed over, they are busy running the shop and probably won't proactively send a fresh expense or bank batch between days 5–9 without a WhatsApp nudge. `0 of 1` reflects the days 5–9 metric mismatch more than a churned shop. | *Reaction:* Agreed — confirms Day 7 is a leading indicator that mismatches a month-end workflow unless daily WhatsApp receipt snapping sticks. *False positive:* Nudging the owner on WhatsApp on Day 6 and counting one polite `PKR 200` receipt reply as "unprompted retention" while they still drop before Month 2. |
| **Q2b — Day 30 Retention** | `50%+` initiating & completing a 2nd consecutive monthly close (days 25–35) | **`1 of 1` (`100%`)** completes Month 2 (first paid `PKR 3,500` close) | If a shop already cleared the hardest hurdle—trusting us with cash, Easypaisa/bank statements, and handwritten notes in Month 1—and received a clean, ACCA-reviewed Close Pack back, switching cost is low and Month 2 pain is identical, provided `PKR 3,500` feels lighter than doing it manually or chasing an accountant. | *Plain pushback:* Optimistic across the **Month-1-Free → Month-2-Paid** cliff (`INT-01`/`INT-02` run at `PKR 0/mo`, `0/3` Step 14 testers committed upfront); requires Month 1 to uncover an unmistakable leak or time win. *False positive:* Completing Month 2 on credit/free extension or opening a link passively without finishing a **paid** Month-2 close. |
| **Q3 — Revenue** | First `1–2` paying shops settling invoice post-pilot (Step 26+) | **`1` paying shop (`PKR 3,500` settled)** by Step 27 PMF gate (`1 of 2` pilot shops / `1 of 1` activated) | If our 1 activated shop gets an ACCA-reviewed Month-1 diagnostic that catches real Easypaisa/cash discrepancies or saves real month-end hours, converting at least one shop proves someone will pay real cash (not just take a freebie). Capping prediction at `1` (`PKR 3,500`) rather than `2` respects `0/3` Step 14 upfront commitments and retail price sensitivity. | *Reaction & pushback:* Clears Step 15 Trigger 3, **but** 1 warm-network payment does not yet prove cold repeatability or healthy Contribution I unless ACCA review stays `≤ 35 min` / `≤ PKR 1,200` and founder prep stays `≤ 45 min`. *False positives:* Warm-network courtesy payment (stopping at Month 3), silence / unpaid IOUs counted as revenue, or negative-margin revenue. |
| **Q4 — Referral** | `1` referral per `4–5` activated shops starting onboarding | **`0` referrals (`0 of 1` activated shops)** by Step 27 PMF gate | With `1` activated shop against a `1 per 4–5` ratio, `0` is the realistic baseline. More importantly, sharing cash/Easypaisa/bank records is sensitive—a shop owner generally won't vouch for us to another independent shop owner until after completing at least `2–3` smooth, paid closes and fully trusting the process. | *Reaction:* Agreed — completely realistic for `n = 1` shop and high financial-privacy sensitivity (`PROP-02`). *False positive:* A casual WhatsApp contact forward where a cousin/friend clicks sign-up out of politeness and never uploads complete records. |

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-24` — Full Step 25 Audit & Refinement)
- **Round 1 Catch & Fix:** During checklist and code review, caught that `/internal/mcp/submit-review-answers` (Step 22 MCP App screen submission path in `src/workflows/org-process-store.ts`) was not recording a `deterministic_step` usage row (`acceptedOrCorrected: 'corrected'`) under `body.correlationId`. Added Option A usage recording there and re-verified `typecheck`, Step 25 Workers suite (`5/5`), and Review Screen suite (`8/8`) separately.
- **Correctness — `9.7 / 10`:**
  - *Evidence:* Standalone pre-launch [`venture/docs/metrics.md`](../venture/docs/metrics.md) committed alone at `a170d78` dated `2026-12-24` before any Step 25 code; [`sean-ellis-survey.md`](../venture/docs/sean-ellis-survey.md) and [`decision-log.md`](../venture/docs/decision-log.md) committed at `26961a9`; failing-first proof (`0/5` Workers RED & `0/3` live Neon `dev` RED) → all green (`5/5` [`step25-usage-correlation.workers.test.ts`](../venture/product/test/step25-usage-correlation.workers.test.ts), `3/3` live Neon `dev` [`step25-usage-rls.contract.test.ts`](../venture/product/test/contract/step25-usage-rls.contract.test.ts)); `npm run db:migrate` exit `0` (`001`–`006_step25_usage.sql`); `npm run typecheck` exit `0`; `npm run report:weekly` exit `0` generating [`weekly-report-baseline.md`](../venture/product/docs/weekly-report-baseline.md) (`50` distinct jobs / `57` Option A rows, `72.41%` verified autonomy rate, `4/5` activation, `3/4` D7 & D30); zero regressions across all 8 prior suites (`13/13` security, `3/3` Neon `005`, `8/8` WhatsApp, `8/8` MCP, `8/8` screens, `17/17` cross-tenant + long-work, `29/29` Steps 18+19).
  - *Honest minor note (`-0.3`):* Live staging/production deploy and live-LLM token metering remain honestly deferred under Step 15's deploy/$0 freeze (recorded turns use Step 16's measured `gemini-3.5-flash-lite` token profile).
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:**
  - *Evidence:* `006_step25_usage.sql` enables AND forces RLS (`relrowsecurity = true`, `relforcerowsecurity = true`, verified live in `USG-NEON-RLS-01`), grants least privilege (`SELECT, INSERT, UPDATE`; `DELETE` revoked) to `NOBYPASSRLS` role `ledger_desk_app`, and blocks cross-tenant `SELECT`, cross-tenant `INSERT` (`42501`), and unset-org reads (`0` rows) in `USG-NEON-RLS-02`. `GET /api/v1/usage` enforces Better Auth + `detectCrossTenantSpoof` (`403`), restricts access strictly to `owner` and `reviewer` (`viewer` → `403`), and isolates tenants (`USG-TENANT-05`). Incoming `x-correlation-id` is strictly regex-validated (`^[a-zA-Z0-9_-]{8,64}$`, never trusted for auth/tenant identity) and replaced when malformed (`USG-CORR-01`). Structured logs (`logStructuredMetadata`) and `EVENTS_QUEUE` events carry only safe metadata (`0` supplier/note/amount PII, verified in `USG-WORKFLOW-03`, `USG-MCP-04`, and WhatsApp logs). `.dev.vars` confirmed untracked, zero academy-owned files modified, 100% synthetic `org_synth_m25_*` / `@synth.ledgerdesk.test` data, and `sean-ellis-survey.md` enforces zero-PII anonymous storage.
- **Clarity for a Reader — `9.7 / 10`:**
  - *Evidence:* `metrics.md`, `sean-ellis-survey.md`, `weekly-report-baseline.md`, `decision-log.md`, and `NOTES.md` are plain-English and cleanly separate (1) locked pre-launch targets (`metrics.md`), (2) the 50-job Synthetic Dev Baseline (`weekly-report-baseline.md`), (3) the founder's Pre-Data Pilot Predictions (`Q1–Q4`), and (4) future real Step 26 pilot data. Every small-sample percentage carries explicit `k of n` counts.
- **Still Open / Pending Founder Action Before Tagging `step-25-done`:**
  1. Founder's **"What I Would Do Differently"** note.
  2. Founder's unassisted **Practice Questions** score (`?/10` + domains of any misses).
  3. Founder's 3-line **Reflection** (`Learned`, `Hard`, `Next on my own`).
  4. Founder's diff review, Phase 2 commit, `step-25-done` tag, and push in GitHub Desktop.
  *(Pre-Step-26 carry-forwards unchanged: Step 24 Section 4 external human security review, lawyer review of `privacy-notice.md` / `pilot-terms.md`, `SEC-18` dev-tooling upgrade, and Step 15 deploy-freeze triggers.)*

---

## What I Would Do Differently
Next time I would wire the `correlation_id` and `usage` port into every entrypoint (including secondary submit routes like `/internal/mcp/submit-review-answers`) from the first build pass so Dr. Gilsdorf doesn't have to catch a missing row in review. I would also tighten the Day 7 retention metric earlier to match a month-end retail shop rhythm instead of a weekly SaaS habit.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Locking `metrics.md` in Git before writing instrumentation code — and separating a synthetic dev baseline from real pilot data — keeps you honest when interpreting small `k of n` pilot numbers.
- **Hard:** Propagating one validated `correlation_id` cleanly across every layer (HTTP, WhatsApp, `PiLedgerWorker`, `MonthlyCloseWorkflow`, `OrgProcessStoreDO`, `/mcp`, and `EVENTS_QUEUE`) while keeping Forced RLS airtight and logs strictly metadata-only.
- **Next on my own:** Run the Step 26 Founding Pilot onboarding with real shops, compare real results against our Q1–Q4 pre-data predictions, and watch the Activation false positives closely.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(verified clean `origin/main` at `d35559d` & `step-24-done` on local and `origin` at `adf6ac0` before starting Step 25)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-25-measure-before-launch/NOTES.md` *(Phase 1 committed at `a170d78` & `26961a9`; Phase 2 code, tests, baseline report & `NOTES.md` ready for founder commit)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic `org_synth_m25_*` & `@synth.ledgerdesk.test` data; metadata-only logs)*
- [x] `metrics.md` defines activation, retention, revenue and referral, with targets and false positives, committed before any user *(committed standalone at `a170d78` dated `2026-12-24` before any Step 25 code or user)*
- [x] Usage rows with one correlation ID per job, from the worker, the Workflow and the MCP server *(plus HTTP, WhatsApp, `EVENTS_QUEUE` & MCP App screen submit; verified `5/5` Workers tests & `3/3` live Neon `dev` Forced RLS contract tests)*
- [x] The weekly report runs and shows the share of jobs accepted without correction *(verified on 50 synthetic jobs on Neon `dev`: `72.41%` = `21/29`, saved in `venture/product/docs/weekly-report-baseline.md`)*
- [x] The Sean Ellis survey is ready, with answers stored without personal details *(`venture/docs/sean-ellis-survey.md`)*
- [x] Tenant isolation: usage rows are under forced row-level security, and a test proves a company reads only its own *(`006_step25_usage.sql` Forced RLS + live Neon `dev` `USG-NEON-RLS-01/02` + Workers `USG-TENANT-05`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(logged `2026-12-24`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-25-done` and pushed *(pending founder commit, tag & push)*
