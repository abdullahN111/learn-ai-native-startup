# Step 26: First Users — Notes

**Done when:** Step 26 Phase 1 is done when `deploy.md`, `contract-of-success.md`, `onboarding.md`, `decision-log.md`, and `NOTES.md` are complete, `wrangler.jsonc` has staging/prod env scaffolding, governed import (`src/dsor/`) refuses malformed imports cleanly, migration `007_step26_feedback_and_import.sql` enforces Forced RLS with zero-PII feedback intake, all tests pass at $0.00 cost, and live cloud deploy / real pilot gates are honestly logged as pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`ledger-desk-staging` configured in Phase 2, not yet deployed)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`ledger-desk-prod` configured in Phase 2, not yet deployed)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-24`)
- **Execution Mode:** Local `wrangler dev` + existing free-tier **Neon `dev` branch** only (`$0.00` cost, zero cloud deploys, zero live LLM calls, zero real customer / `PILOT-01` data in Git, every command run separately).
- **Verified Git State (Read-Only Check Before Starting):**
  - Branch: `main` (`## main...origin/main`, clean working tree)
  - `HEAD`: `cd4b8af2a4df731b2fa6d15a7d9663a51bb23463` (`cd4b8af`)
  - `step-25-done` tag: verified on both **local** and **`origin`** at `5a335e047779b0d12a8c7a1db59ca8a3731ed6df` (`5a335e0`)
  - Secrets hygiene: `git ls-files venture/product/.dev.vars` returned empty (confirmed untracked)

---

## Honest Status of Open Pre-Customer-Data Gates (`2026-12-24`)

| Gate | Status | Honest Evidence / What Clears It |
| --- | :---: | --- |
| **Step 15 Deploy Freeze (Triggers 3 & 4)** | **OPEN / ACTIVE** | `PILOT-01` cleared Triggers 1–2 (`Nov 2026` manual close), but **Trigger 3** (`PKR 3,500` cleared cash — `PKR 0` to date) and **Trigger 4** (written ACCA quote `≤ PKR 1,200/close` + measured founder `≤ 45 min` & ACCA `≤ 35 min` times) remain open. |
| **Second Pilot Shop (`PILOT-02`)** | **OPEN / PENDING** | Step 26 requires `≥ 2` real pilot companies; `PILOT-02` slot is still open (fits `founders.md` 1–2 shop cap). Zero fabricated pilots or agreements. |
| **Step 24 §4 External Human Security Review** | **OPEN / PENDING** | Independent developer peer/security reviewer + ACCA domain data handling sign-off required before real customer files/credentials enter live MVP ([`security-review.md`](../venture/docs/security-review.md) §4). |
| **Qualified Lawyer Review & Registration** | **OPEN / PENDING** | Lawyer review of [`privacy-notice.md`](../venture/docs/privacy-notice.md), [`pilot-terms.md`](../venture/docs/pilot-terms.md), [`contract-of-success.md`](../venture/docs/contract-of-success.md), and paid per-close ACCA arrangement ([`founders.md`](../venture/docs/founders.md) §3) + local registration check ([`founding-across-borders.md`](../docs/founding-across-borders.md)). |
| **Paid-Tier LLM Billing & Spend Limits** | **OPEN / PENDING** | Google Free Tier forbidden on real customer data; Paid-Tier key (`Used to improve our products: No`) + Cloudflare/Neon billing alerts required before real data runs. |
| **`SEC-18` Dev-Only Tooling Advisories** | **RE-CHECKED & RE-ACCEPTED** | Read-only check (`2026-12-24`): `npm --prefix venture/product audit --omit=dev` = **`found 0 vulnerabilities`**; `npm view @cloudflare/vitest-pool-workers version` = **`0.23.0`** (already on latest; forcing downgrade breaks Vitest 4). Re-accepted in writing with revisit milestone: **before lifting Step 15 freeze / onboarding live shops**. |

---

## Phase 1 — Pre-Launch Pilot Docs, Runbooks & Decisions (Docs Only — Zero Code/Migrations Yet)

### Deliverables Completed (`2026-12-24`)
- [`venture/product/docs/deploy.md`](../venture/product/docs/deploy.md) — Staging (`ledger-desk-staging` on Neon `dev`) & production (`ledger-desk-prod` on Neon `production`) deploy checklist requiring all unit, contract, security, and cross-tenant suites before every deploy; fixed `baseURL` per env (resolving Step 24 §3.1 `requireMcpAuth` JWT caveat); exact `wrangler secret put` command lists (founder runs directly); Hyperdrive + `NOBYPASSRLS` rail; all 6 open pre-launch gates documented plainly; bill check & rollback procedure.
- [`venture/docs/contract-of-success.md`](../venture/docs/contract-of-success.md) — One-page plain-English Contract of Success template using roles only (zero real names/emails/phones in Git), result in customer words, target turnaround, measurement linked directly to [`metrics.md`](../venture/docs/metrics.md), sign-off roles, and time-boxed `PKR 3,500/month` post-pilot rate (`PKR 0` Month-1 Diagnostic; cleared cash ≠ silence).
- [`venture/docs/onboarding.md`](../venture/docs/onboarding.md) — End-to-end Native First onboarding guide (Pre-onboarding gates → invitation & verified-reviewer role separation → sign-in & WhatsApp one-time-code linking/unlinking → written data permission → governed existing-records import through `src/dsor/` → first finished monthly close → optional Claude/ChatGPT `/mcp` connector setup → zero-PII structured feedback intake & founder-first weekly loop → **DRAFT** domain FAQ clearly flagged for ACCA `human:expert` check).
- [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) — Logged my Step 26 main founder decision (`Who Decided: Me`) to stay in local freeze mode until Triggers 3 & 4 + Section 4 security review + lawyer review clear, along with Phase 2 technical architecture locks (governed import, Forced-RLS feedback intake, `SEC-18` re-acceptance).

### Co-Founder Challenge on My Main Step 26 Decision (Recorded Honestly After Founder Decided)
*(My decision stands as logged in `decision-log.md` (`Who Decided: Me`). My AI co-founder argued the other side plainly so the trade-offs stay visible:)*
1. **Calendar drift risk on Triggers 3 & 4:** Keeping the deploy freeze active protects privacy, legal boundaries, and `$0.00` spend, **but** without a hard follow-up date to collect `PILOT-01`'s `PKR 3,500` payment, get the ACCA reviewer's written quote/minutes, and recruit `PILOT-02`, "waiting for gates to clear" can quietly turn into an indefinite stall while `PILOT-01` goes cold after `2026-12-19`.
2. **Real-world checklist gap until freeze lifts:** Under `SUBMITTING.md` §4 ("Waiting on people"), finishing Phase 1–2 locally is clean engineering, **but** Step 26's real-world testing targets (live production cross-tenant verification, `≥ 2` signed redacted Contracts of Success, founder-first weekly syntheses `week-NN.md`, and `≥ 3` real pilot iteration cycles) remain honestly `[ ] pending` — and Step 27's PMF Gate **cannot** be tagged until real pilot evidence arrives.
3. **Pre-customer review sequencing:** You don't have to wait for `PILOT-02` to clear the **Step 24 §4 human security review** or send `privacy-notice.md` / `pilot-terms.md` / `contract-of-success.md` for legal review — starting those two asynchronously now prevents them from becoming the bottleneck the day Trigger 3 clears.

---

## Phase 2 — Failing-First Tests, Governed Import, Migration `007` & `wrangler.jsonc` Env Scaffolding

### What I Built (`2026-12-24` — Local `wrangler dev` + Neon `dev`, `$0.00` Cost)
- **Wrangler Staging & Production Env Scaffolding:** [`venture/product/wrangler.jsonc`](../venture/product/wrangler.jsonc) — Added `env.staging` (`ledger-desk-staging`) and `env.production` (`ledger-desk-prod`) with fixed `BETTER_AUTH_BASE_URL` & `TRUSTED_ORIGINS` (addressing Step 24 §3.1 `requireMcpAuth` JWT caveat), isolated R2 buckets and Queues, documented Hyperdrive placeholder per [`deploy.md`](../venture/product/docs/deploy.md), and **zero** test bypass flags or `DATABASE_URL`; wired optional `BETTER_AUTH_BASE_URL` into [`src/auth/auth-door-do.ts`](../venture/product/src/auth/auth-door-do.ts) and [`src/contracts.ts`](../venture/product/src/contracts.ts).
- **Neon Migration `007_step26_feedback_and_import.sql`:** [`venture/product/src/dsor/migrations/007_step26_feedback_and_import.sql`](../venture/product/src/dsor/migrations/007_step26_feedback_and_import.sql) — Applied cleanly to Neon `dev` via `npm run db:migrate`. Creates:
  - `feedback_items` under `ENABLE` + `FORCE ROW LEVEL SECURITY` (`tenant_isolation` policy), strict `kind` CHECK (`bug` | `request` | `praise` | `confusion`), DB-level PII CHECK guards (`feedback_no_email`, `feedback_no_phone`, `feedback_no_cnic`), and strictly append-only grants (`SELECT, INSERT` only for `NOBYPASSRLS` role `ledger_desk_app`; `UPDATE` & `DELETE` revoked).
  - `chart_of_accounts` under `ENABLE` + `FORCE ROW LEVEL SECURITY` (`tenant_isolation` policy) and admitted cash-basis category CHECK constraints.
- **Governed Native-First Existing-Records Import (`src/dsor/`):** [`src/dsor/import-records.ts`](../venture/product/src/dsor/import-records.ts), [`src/dsor/pipeline.ts`](../venture/product/src/dsor/pipeline.ts), [`src/dsor/types.ts`](../venture/product/src/dsor/types.ts), [`src/auth/roles.ts`](../venture/product/src/auth/roles.ts) (`records:import`, `owner` only), [`src/workflows/org-process-store.ts`](../venture/product/src/workflows/org-process-store.ts), and `POST /api/v1/imports/records` in [`src/index.ts`](../venture/product/src/index.ts). Validates CSV and JSON bank/Easypaisa/JazzCash statement batches and Chart of Accounts (JSON/CSV) with Zod 4, exact `BigInt` PKR minor-unit arithmetic, and KSoR Rule 10 opening-to-closing balance tie-out; refuses malformed rows, non-PKR currencies, balance mismatches, and out-of-scope COA categories atomically (`422` + DSoR audit refusal `decisionId`, `0` partial writes); enforces idempotent replay (`duplicate: true`, `0` duplicates); emits metadata-only logs and Option A `usage` telemetry under `x-correlation-id`.
- **Zero-PII Structured Feedback Intake (`src/feedback/`):** [`src/feedback/types.ts`](../venture/product/src/feedback/types.ts), [`src/feedback/adapters/native-neon.ts`](../venture/product/src/feedback/adapters/native-neon.ts), [`src/feedback/adapters/do-sqlite.ts`](../venture/product/src/feedback/adapters/do-sqlite.ts), and `POST`/`GET /api/v1/feedback` in [`src/index.ts`](../venture/product/src/index.ts). `.strict()` Zod 4 schema rejects extra contact fields, `detectContactPii()` rejects emails/phones/CNICs/contact disclosures fail-closed (`400`), access is restricted to `owner` and `reviewer` (`viewer` → `403`), and tenants are strictly isolated.

### Separate Verification Runs (All Executed Separately — `56 / 56` Tests Green, `$0.00` Live LLM Cost)
- **Failing-First RED Proof (before `007`, `wrangler.jsonc` envs, `src/dsor/import-records.ts`, or `src/feedback/`):**
  - `test/step26-import-and-feedback.workers.test.ts`: **0 / 4 passed (4 RED — `404` on unimplemented routes)**
  - `test/contract/step26-feedback-rls.contract.test.ts`: **0 / 3 passed (3 RED — missing tables & missing `wrangler.jsonc` envs)**
- **Post-Implementation GREEN Runs (every command run separately):**
  - `npm --prefix venture/product run typecheck`: **exit `0`** (`0` errors)
  - `npm --prefix venture/product run db:migrate`: **exit `0`** (`001` through `007_step26_feedback_and_import.sql` applied cleanly to Neon `dev`)
  - `test/contract/step26-feedback-rls.contract.test.ts`: **3 / 3 passed live on Neon `dev`** (`FBK-NEON-RLS-01`, `FBK-NEON-RLS-02`, `CFG-WRANGLER-03`)
  - `test/step26-import-and-feedback.workers.test.ts`: **4 / 4 passed** (`IMP-VALID-01`, `IMP-MALFORMED-02`, `IMP-AUTH-03`, `FBK-INTAKE-04`)
- **Prior Regression Suites (all 7 run separately — `49 / 49` passed, `0` regressions):**
  1. `test/security/security-review.workers.test.ts`: **13 / 13 passed**
  2. `test/step25-usage-correlation.workers.test.ts`: **5 / 5 passed**
  3. `test/contract/step25-usage-rls.contract.test.ts`: **3 / 3 passed** live on Neon `dev`
  4. `test/tenant/cross-tenant.workers.test.ts`: **9 / 9 passed**
  5. `test/tenant/whatsapp-channel.workers.test.ts`: **8 / 8 passed**
  6. `test/contract/step24-security-hardening.contract.test.ts`: **3 / 3 passed** live on Neon `dev`
  7. `test/screens/review-screen.workers.test.ts`: **8 / 8 passed**

---

## Live Pilot Execution & Weekly Iteration Cycles
*(Pending — Step 15 deploy freeze active; zero real pilot data in Git or live MVP yet.)*
- Signed redacted Contracts of Success (`venture/evidence/pilots/`): **Pending** (`PILOT-01` & `PILOT-02`)
- Weekly founder-first syntheses (`venture/evidence/pilots/week-NN.md`): **Pending**
- Iteration log (`venture/evidence/pilots/iteration-log.md`, `≥ 3` cycles): **Pending**

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-24` — Step 26 Phases 1 & 2 Local Freeze-Mode Audit)
- **Correctness — `9.6 / 10`:**
  - *Evidence:* Phase 1 docs ([`deploy.md`](../venture/product/docs/deploy.md), [`contract-of-success.md`](../venture/docs/contract-of-success.md), [`onboarding.md`](../venture/docs/onboarding.md), [`decision-log.md`](../venture/docs/decision-log.md)) and Phase 2 engineering (`wrangler.jsonc` staging/prod scaffolding, `007_step26_feedback_and_import.sql`, governed `src/dsor/import-records.ts` + `DsorDoor` Section 21 wiring, `src/feedback/` zero-PII intake) proved failing-first (`7/7` RED → **`7/7` GREEN**), `npm run typecheck` exit `0`, `npm run db:migrate` exit `0`, and `49/49` prior regression tests green across 7 separate suites (`56/56` total verified green).
  - *Honest deductions (`-0.4`):* (1) Live cloud deploys (`ledger-desk-staging`/`ledger-desk-prod`), Neon `production` migrations, and real pilot execution (`PILOT-01`/`PILOT-02`, `week-NN.md`, `iteration-log.md`) remain honestly deferred behind the Step 15 deploy freeze and external security/legal gates; (2) `NativeNeonFeedbackAdapter` compiles cleanly and mirrors the exact SQL verified in `FBK-NEON-RLS-01/02`, though direct class instantiation against Neon `dev` + Workers assertions for `chartOfAccountsCsv` / personal-name phrasing can be added when wiring Hyperdrive before live launch.
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:**
  - *Evidence:* `007_step26_feedback_and_import.sql` enforces `ENABLE` + `FORCE ROW LEVEL SECURITY` on both `feedback_items` and `chart_of_accounts`, revokes `UPDATE`/`DELETE` on `feedback_items` (`42501`), rejects email/phone PII at the Postgres CHECK layer (`23514`), and fails closed with `0` rows when `app.current_org_id` is unset (`FBK-NEON-RLS-01/02`). Application routes enforce `.strict()` schemas, `detectContactPii()`, `owner`-only `records:import`, `viewer` → `403` on imports & feedback, cross-tenant spoof → `403`, atomic `0`-row refusal on malformed imports (`IMP-MALFORMED-02`, `IMP-AUTH-03`, `FBK-INTAKE-04`), and `0` test bypass flags / `DATABASE_URL` in `wrangler.jsonc` (`CFG-WRANGLER-03`). `npm audit --omit=dev` = **`0` prod vulns**, `.dev.vars` confirmed untracked (`git ls-files` empty), zero academy-owned files modified, `100%` synthetic data, and `SEC-18` re-checked & re-accepted in writing.
  - *Honest minor note (`-0.2`):* Step 24 §4 external human security review and lawyer review remain open mandatory gates before real customer data arrives.
- **Clarity for a Reader — `9.7 / 10`:**
  - *Evidence:* `deploy.md`, `contract-of-success.md`, `onboarding.md`, `decision-log.md`, and `NOTES.md` are plain-English, clearly separate local freeze-mode engineering from open live-pilot gates, mark the onboarding domain FAQ explicitly as `DRAFT — Pending ACCA human:expert Review`, and leave every incomplete live-pilot checklist box honestly unchecked `[ ]`.
- **Still Open / Remaining Items:**
  - *Founder local closeout items (before committing Phase 1–2):* "What I Would Do Differently", solo **Practice Questions** (`?/10` + missed domains), 3-line **Reflection**, and manual Git commit in GitHub Desktop.
  - *External & live-pilot gates (before tagging final `step-26-done` for live pilots):* Step 15 Triggers 3 & 4 (`PKR 3,500` cleared cash + ACCA quote/timed minutes), Step 24 §4 external human security review, qualified lawyer review, Paid-Tier LLM billing, `ledger-desk-staging`/`ledger-desk-prod` deploys & production cross-tenant verification, `≥ 2` signed redacted Contracts of Success (`PILOT-01` & `PILOT-02`), founder-first weekly syntheses (`week-NN.md`), and `≥ 3` real pilot iteration cycles (`iteration-log.md`).

---

## What I Would Do Differently
Next time I would kick off the slow external reviews (Step 24 §4 human security review and lawyer review of `privacy-notice.md` / `pilot-terms.md`) asynchronously during Step 25 so they aren't waiting in the critical path when Step 26 starts. I would also expand `NativeNeonFeedbackAdapter` and `chartOfAccountsCsv` test assertions in the first pass before wiring Hyperdrive.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions in `step-26-first-users/README.md` solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Routing existing shop records through `src/dsor/` with fail-closed validation and locking feedback behind Forced RLS + zero-PII checks keeps real-world onboarding safe before a single customer file arrives.
- **Hard:** Balancing Step 26's live-pilot requirements against the active Step 15 deploy freeze without cutting corners on privacy, legal reviews, or data boundaries.
- **Next on my own:** Push the external §4 security review and lawyer review forward, clear Triggers 3 & 4 (`PILOT-01` PKR 3,500 + written ACCA quote ≤ PKR 1,200/close), and prepare for the first live staging deploy once approved.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `cd4b8af` & `step-25-done` on local and `origin` at `5a335e0`)*
- [x] This step's work is committed in `venture/`, with your notes in `step-26-first-users/NOTES.md` *(committed & pushed at `fe9cf48`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; zero PII / zero real `PILOT-01` data in Git; `npm audit --omit=dev` = `0` prod vulns)*
- [ ] Production and staging deployed on your own accounts, with the deploy checklist *(`deploy.md` & `wrangler.jsonc` staging/prod env scaffolding complete & tested locally; live deploy pending Step 15 freeze lift & pre-customer gates)*
- [ ] At least two pilot companies, each with a named sponsor (by role) and a signed contract of success (redacted copies committed) *(`contract-of-success.md` template drafted; real signed redacted copies for `PILOT-01` & `PILOT-02` pending)*
- [ ] Pilot data stays in production, never in Git; the intake holds no personal details *(Forced-RLS zero-PII `feedback_items` migration `007` + `/api/v1/feedback` implemented & verified locally on Neon `dev` [`FBK-INTAKE-04`, `FBK-NEON-RLS-01/02`]; live production pilot intake pending freeze lift)*
- [ ] Each pilot company's existing records came in through the governed door (an import or their own connected account), with a test that a malformed import is refused *(Governed DSoR import + malformed-import refusal tests `IMP-VALID-01`, `IMP-MALFORMED-02`, `IMP-AUTH-03` passing locally; real pilot imports pending freeze lift)*
- [ ] At least three iteration cycles in `iteration-log.md`, each with what you heard, changed and saw *(pending live pilot cycles)*
- [ ] Tenant isolation: two real companies run on one production platform, and the cross-tenant suite passes against production with test users *(local cross-tenant & Neon `dev` Forced RLS suites all passing [`49/49` regressions + `7/7` Step 26]; live production verification pending freeze lift)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(all logged)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(logged `2026-12-24`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own *(logged)*
- [x] Tagged `step-26-done` and pushed *(verified `step-26-done` on both local and `origin` at `fe9cf485271d9902e1bcd75ac0560feabab8aacf`; live cloud deploy, Neon `production` migration, and real pilot items remain honestly `[ ] pending` until open gates clear — re-tag `step-26-done-v2` per `SUBMITTING.md` §6 once live pilots complete)*
