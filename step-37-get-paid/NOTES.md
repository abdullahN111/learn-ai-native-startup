# Step 37: Get Paid — Notes

**Done when:** Step 37 is done when our metered billing adapter (Stripe test-mode HTTP client + local zero-network sandbox), server-side paid check in `src/auth/tenant.ts` (read allowed, writes blocked when unpaid), MCP URL-mode elicitation + plain-text fallback pointing to `/billing/pay` (zero card data in chat), Forced-RLS billing tables (`013_step37_billing.sql`), billing/dispute/cross-tenant contract and Workers tests, and paperwork (`pricing.md`, `order-form.md`, `terms.md`, `renewal.md`, `payments-from-abroad.md`, `evidence/payments/` note) all pass at `$0.00`—keeping live Stripe Test Mode dashboard runs, cleared customer cash, and prior Step 24–36 live/milestone gates honestly `[ ] pending`.

**By the end I want to understand:** how to choose and defend a pricing model grounded in our `32.5-min` unit-economics floor, how to meter accepted ACCA-approved results with idempotency keys and append-only dispute credits under Forced RLS, why the paid check must live on the server (`src/auth/tenant.ts`) while checkout stays strictly outside AI chat via MCP URL-mode elicitation, and how a Pakistan-registered entity can cleanly receive local and cross-border payments.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-28`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 37 commits land on feature branch `step-37-get-paid` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git log -1 --oneline --decorate`: `ea0faaa (HEAD -> main, tag: step-36-done, origin/main, origin/HEAD) Merge pull request #9 from abdullahN111/step-36-know-your-numbers`
  - Latest tag: `step-36-done` confirmed at `HEAD` (`ea0faaa`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 committed/tagged `[x]` boxes in [`step-36-know-your-numbers/NOTES.md`](../step-36-know-your-numbers/NOTES.md) (verified PR #9 / commit `ea0faaa` / tag `step-36-done`), leaving Step 36's 2 live-freeze items honestly `[ ] pending`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 37 live external Stripe Test Mode dashboard run (unless test key added) and cleared real customer cash (`venture/evidence/payments/` redacted invoice) — **`[ ] pending`** until deploy/spend freeze lifts and `PILOT-01`+ clears cash.
  - Carried forward: prior Step 24–36 live/milestone gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-28`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder challenge, code, or migrations:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Branch, Housekeeping & Done When** | Feature branch `step-37-get-paid`; fold Step 36's final 2 `[x]` commit/tag boxes into `step-36-know-your-numbers/NOTES.md` (PR #9 / `ea0faaa` / `step-36-done`, leaving 2 live-freeze items `[ ]`); exact `"Done when"` sentence recorded above |
| **2** | **Main Pricing Model *(Founder Call First)*** | Hybrid **by organization subscription + by accepted result**: Starter Clean-Close (`PKR 3,500/mo` per org covering 1 entity, 1 bank/wallet account, `<= 150` monthly transactions, Day-3 handover, and 1 accepted ACCA-approved monthly close), Growth / Multi-Account Tier (flat pre-agreed org fee), plus metered billing strictly per *additional* accepted ACCA-approved result (idempotency-keyed; rejected closes never charged; zero per-seat fees; zero per-minute ACCA overages) |
| **3** | **Billing Processor Mode & Registration** | **Option A:** Clean `BillingProvider` port with BOTH a real Cloudflare-Workers-native Stripe Test Mode HTTP client (`sk_test_...` / `whsec_...` via `fetch`) AND a deterministic local `stripe-test-sandbox` adapter (`$0.00`, zero network in Vitest/CI); live Stripe Test Mode dashboard runs `[ ] pending` unless test key added. Assume **Pakistan-registered entity today** for `payments-from-abroad.md` (official Stripe availability, MoR options like Paddle/Lemon Squeezy, local/cross-border rails like PayFast/Raast/Payoneer/wire; note future UAE/UK/US entity option for Step 45) |
| **4** | **Schema / Migration Choice** | **Option A:** Add `013_step37_billing.sql` with Forced RLS on Neon `dev` + CI (`billing_accounts`, `billing_meter_events`, `billing_disputes`, `billing_credits` with `NOBYPASSRLS` + append-only credit/audit immutability triggers); update `PROD-DOCS-04` / `ECON-DOCS-05` migration assertions cleanly from exact `12` to `>= 12`; approved to run `npm run db:migrate` on Neon `dev` in Phase 2 |
| **5** | **Paid-Check Enforcement** | Enforce exact read-vs-write split in `src/auth/tenant.ts`: unpaid/past-due/over-limit can read `ask_books`, `query_monthly_close_summary`, `search_documents`, `GET` ledger/packs, and `/billing/pay`; cannot `start_close`, `record_expense`, launch workflows, run Cron kick-offs, or call mutating MCP tools. Seed active test billing state cleanly in existing test helpers with zero bypass flags in `wrangler.jsonc` |
| **6** | **Execution Cadence** | Begin Phase 1A right now: 4-way quantitative pricing comparison (by seat vs. by organization vs. by subscription vs. by use + founder hybrid) against `unit-economics.md` (`32.5-min` conservative floor) & `contract-of-success.md`, plus one-question-at-a-time co-founder challenge before touching any code or migrations |

---

## Phase 1A: Pricing Model Comparison & Co-Founder Challenge (`2026-12-28`, 3 / 3 Cleared)

Grounded against [`venture/docs/unit-economics.md`](../venture/docs/unit-economics.md) (`32.5-min` conservative floor = `PKR 1,209.29` direct; `50%` = `PKR 2,418.58`; `70%` = `PKR 4,030.97`; `$26/mo` = `PKR 7,176/mo` Paid-Pilot fixed floor) and [`venture/docs/contract-of-success.md`](../venture/docs/contract-of-success.md) (`PILOT-01` + 4-shop synthetic Neon `dev` cohort `shop01`–`04`):

1. **Q1 Pivot — Pure Metered Per-Accepted-Result From Close #1 + Anti-Ghost-Shop Quota:** Pivoted from initial Hybrid to `PKR 0` base + **`PKR 3,500`** per accepted ACCA-approved Starter Clean-Close or **`PKR 5,000`** per accepted Growth / Multi-Account Close (metered strictly on ACCA approval with idempotency key; rejected drafts mechanically `PKR 0`; upheld disputes issue append-only `billing_credits` without deleting `usage` rows). Added anti-ghost-shop server-side quota (`<= 200` interactive calls / rolling 30d & `<= 1` open unclosed month before writes pause).
2. **Q2 Tier Limits, Starter→Growth Gate & Practice Wholesale:** Locked Growth hard limits (`<= 400` txns, `<= 2` accounts, `1` entity, Day-3 handover; above routes to upfront Custom quote), explicit pre-close Growth confirmation gate before `start_close` runs (`Approve Growth` or `Defer / cancel this month's close` — preserving KSoR Rule 10), 3-month Founding Pilot time-box on `PKR 3,500` Starter, and **Practice Wholesale (`PKR 1,750`/accepted close, `~92.8%` Contrib I)** marked `"Post-Pilot / Step 41 Launch"` (rejecting `25%` referral rev-share off `PKR 3,500`).
3. **Q3 Late Payment, Release Timing & `past_due` State Machine:** Locked **Option (C) split release** (card-on-file auto-captures & releases PDF immediately; unverified manual Raast/bank/Easypaisa sends 3-number readiness notice + `/billing/pay` link and holds PDF download until cleared; founder-toggleable Net-7 release for `>= 2` on-time repeat shops) + exact state machine (**Day 0–7 Net-7:** `active` with open invoice allows reads & `record_expense`, blocks 2nd `start_close`; **Day 8+:** `past_due` blocks all writes while keeping reads & `/billing/pay` open with MCP URL-mode elicitation; **Day 30+:** `suspended` preserves read-only export under Step 33's 90-day retention TTL).

---

## Phase 1B & Phase 2 Implementation Summary (`2026-12-28`, `$0.00`)

- **Failing-First Tests Verified Before Code:** [`test/contract/step37-get-paid.contract.test.ts`](../venture/product/test/contract/step37-get-paid.contract.test.ts) failed cleanly (`Cannot find module '../../src/billing/index.js'`) before migration `013` or `src/billing/` were created.
- **Migration `013_step37_billing.sql` Applied Cleanly to Neon `dev` (`npm run db:migrate`):**
  - Forced RLS (`ENABLE` + `FORCE ROW LEVEL SECURITY` under `ledger_desk_app` `NOBYPASSRLS`) on `billing_accounts`, `billing_meter_events` (`UNIQUE (org_id, idempotency_key)`), `billing_disputes`, and append-only `billing_credits` (`BEFORE UPDATE/DELETE` immutability triggers `BILLING-CREDIT-APPEND-01`).
  - Updated `PROD-DOCS-04` and `ECON-DOCS-05` migration assertions cleanly from exact `12` to `>= 12` (still asserting `012_step33_security_compliance.sql`).
- **Billing Engine & Server-Side Paid Check Built (`venture/product/src/billing/` & `src/auth/tenant.ts`):**
  - Dual `BillingProvider` adapters: Workers-native `StripeTestModeHttpBillingProvider` (`sk_test_...` fail-closed guard, `POST /v1/billing/meter_events`, `Idempotency-Key` + `identifier`, `duplicate_meter_event` dedup, `POST /v1/credit_notes`, Web Crypto HMAC-SHA256 `Stripe-Signature` webhook verification) + deterministic local `LocalStripeSandboxProvider` (`$0.00`, zero network).
  - Server-side paid check (`enforceTenantPaidAccess` in `src/auth/tenant.ts`) enforcing exact read-vs-write split across HTTP `/api/v1/*`, stateless `/mcp` (returning MCP URL-mode elicitation `mode: 'url'` + plain-text fallback pointing to `/billing/pay` outside chat), `MonthlyCloseWorkflow`, and `scheduled()` Cron kick-offs.
  - Safe server-rendered `GET /billing/pay` page (strict CSP, `X-Frame-Options: DENY`, zero card entry in chat).
- **Step 37 Paperwork Drafted (`venture/docs/` & `venture/evidence/payments/`):**
  - [`pricing.md`](../venture/docs/pricing.md), [`order-form.md`](../venture/docs/order-form.md), [`terms.md`](../venture/docs/terms.md), [`renewal.md`](../venture/docs/renewal.md), [`payments-from-abroad.md`](../venture/docs/payments-from-abroad.md) (verified against official docs for a Pakistan-registered entity today), and [`venture/evidence/payments/README.md`](../venture/evidence/payments/README.md).

---

## Verified Phase 2 Test Scoreboard (`2026-12-28`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` *(live Neon `dev`)* | **PASS (`exit 0`, migrations `001`–`013` applied cleanly incl. `013_step37_billing.sql` Forced RLS + `BILLING-CREDIT-APPEND-01`)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`exit 0`, `20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matches fresh `ksor@0.0.61` build)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`16 / 16` files, `78 / 78` tests, `0` skipped — incl. `step37-get-paid.contract.test.ts` `4 / 4`, `step35` `4 / 4`, `step36` `5 / 5`)** |
| `npm --prefix venture/product run test -- --project workers` | **PASS (`23 / 23` files, `144 / 144` tests, `0` skipped — incl. `test/billing/step37-get-paid.workers.test.ts` `3 / 3`)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20`, target `>= 18 / 20`)** |
| `npm --prefix venture/product run eval:connector` | **PASS (`44 / 44` `100%`, cross-tenant `5/5`, unconfirmed `6/6`, screen `100%`)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |

---

## Phase 3: Co-Founder Disputed-Invoice Role-Play & Hardenings (`2026-12-29`, 3 / 3 Cleared)

Stress-tested an escalated Karachi shop-owner invoice dispute (`"Your worker's result was wrong, so we won't pay PKR 3,500"`) across 3 escalating rounds against [`terms.md`](../venture/docs/terms.md), our ACCA `human:expert` acceptance gate, KSoR Rules 05/06/10, and our Forced-RLS billing tables — clearing all 3 challenges and landing concrete code, migration, test, and terms hardenings:

1. **Q1 Evidence-First Audit & Zero Deletion:** Calmly refused to delete `in_dec_02`, `billing_meter_events`, `usage`, or `dsor_audit_decisions`; opened a Forced-RLS `billing_disputes` row and audited the Dec 3 handover, Suspense thread, `dsor_audit_decisions`, and `case_records` before deciding credit. *(Exposed a real code gap: `evaluateEffectiveBillingStatus()` was not yet pausing the Net-7 / Day-8 `past_due` clock during an open dispute.)*
2. **Q2 Mixed-Fault Settlement — Option (B) "Pay Once for One Right Result" + 5-Business-Day Capped Dispute Pause:** When Shop #2 ignored 2 Suspense prompts AND our ACCA reviewer broke KSoR Rule 06 by guessing `Owner's Drawings`, upheld the dispute on the invalid close (`−PKR 3,500` append-only credit in `billing_credits`, original `usage` preserved, KSoR Rule 06 breach logged against reviewer quality) and re-metered **once** (`+PKR 3,500`) only if Shop #2 accepts the corrected, ACCA-re-signed pack (`PKR 0` net if they walk away) — preventing a `−PKR 2,418` free-redo loss. Patched `evaluateEffectiveBillingStatus()` ([`plans.ts`](../venture/product/src/billing/plans.ts)) + [`013_step37_billing.sql`](../venture/product/src/dsor/migrations/013_step37_billing.sql) (`open_dispute_opened_at`, `dispute_pause_used_invoice_id`) so an open dispute pauses Day-8 `past_due` **strictly once per invoice, capped at our 5-business-day review SLA**.
3. **Q3 KSoR Rule 05/06/10 Hard Refusal & Repeat-Dispute Abuse Guardrails:** Refused calmly to delete a `PKR 12,000` personal cash withdrawal from the report (offering an accurate split: `PKR 30,000` glass-bottle stock + `PKR 12,000` Owner's Drawings, or a clean exit with `in_dec_02` credited at `PKR 0` and 90-day read-only export preserved). Added Postgres `UNIQUE INDEX idx_billing_disputes_one_per_event ON billing_disputes(org_id, meter_event_id)` + DO SQLite `UNIQUE (org_id, meter_event_id)` (`409 Conflict` on duplicate disputes), and locked into [`terms.md`](../venture/docs/terms.md) §5 that **`>= 2` denied disputes in any rolling 6 months** revokes Net-7 release privileges and requires strict prepayment, while **any explicit request to omit, hide, or falsify records** triggers an immediate written refusal logged in `dsor_audit_decisions`/`billing_disputes`, halts new closes, and allows termination for cause (preserving 90-day read-only export).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-29` — End-of-Step Audit Post-Phase-3 Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run db:migrate` *(live Neon `dev`)*: **PASS (`001`–`013` applied cleanly incl. `013_step37_billing.sql` Forced RLS, `BILLING-CREDIT-APPEND-01`, `open_dispute_opened_at`, `dispute_pause_used_invoice_id`, and `idx_billing_disputes_one_per_event`)**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)**
  - `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`, Phase 2 full run)*: **PASS (`16 / 16` files, `78 / 78` tests, `0` skipped)**; post-Phase-3 re-run of `step37-get-paid.contract.test.ts`: **PASS (`4 / 4` incl. max-1-dispute DB constraint & 5-business-day Net-7 dispute clock pause + automatic Day-8 `past_due` resume)**
  - `npm --prefix venture/product run test -- --project workers` *(Phase 2 full run)*: **PASS (`23 / 23` files, `144 / 144` tests, `0` skipped)**; post-Phase-3 re-run of `test/billing/step37-get-paid.workers.test.ts`: **PASS (`3 / 3`)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20`, target `>= 18 / 20`)**
  - `npm --prefix venture/product run eval:connector`: **PASS (`44 / 44` `100%`, cross-tenant `5/5`, unconfirmed `6/6`, screen `100%`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Billing Architecture, Idempotency & Correctness — `9.7 / 10`:** Clean `BillingProvider` port with both a real Cloudflare-Workers-native Stripe Test Mode HTTP client (`sk_test_...` fail-closed guard, `/v1/billing/meter_events` with `Idempotency-Key` + `identifier` + `duplicate_meter_event` handling, `/v1/credit_notes`, Web Crypto HMAC-SHA256 `Stripe-Signature` verification) and a deterministic `$0.00` local sandbox; Pure Metered Per-Accepted-Result from Close #1 guarantees rejected closes charge `PKR 0` mechanically; Postgres `UNIQUE (org_id, idempotency_key)` + `UNIQUE (org_id, meter_event_id)` + append-only `BILLING-CREDIT-APPEND-01` triggers + 5-business-day capped Net-7 dispute clock pause all proven in live Neon `dev` and Workers runtime tests with zero regressions across all `78` contract + `144` Workers tests. *(Gap `-0.3`: Live external Stripe Test Mode dashboard execution remains honestly `[ ] pending` without a live test key under the `$0.00` freeze.)*
  2. **Security, Tenant Isolation & Payment Outside Chat — `9.9 / 10`:** Server-side paid check lives in the single tenant module (`src/auth/tenant.ts`), enforcing the exact read-vs-write split across `/api/v1/*`, stateless `/mcp`, `MonthlyCloseWorkflow`, and `scheduled()` Cron with zero bypass flags in `wrangler.jsonc`; unpaid/past-due mutating MCP calls return standard MCP URL-mode elicitation (`mode: 'url'`) + plain-text fallback pointing strictly to `/billing/pay` (strict CSP, `X-Frame-Options: DENY`, zero card entry in chat); Forced RLS (`SET LOCAL ROLE ledger_desk_app`, `NOBYPASSRLS`) and per-customer sandbox isolation prove Company B's usage never appears on Company A's invoice; `0` prod vulnerabilities, `0` privacy findings, `.dev.vars` untracked, zero academy-owned edits, zero Git writes. *(Gap `-0.1`: Post-freeze live multi-tenant production billing telemetry and Stripe live webhook delivery remain pending freeze lift.)*
  3. **Commercial Rigor, Paperwork & Cross-Border Honesty — `9.7 / 10`:** Phase 1A 4-way quantitative comparison drove a clean founder pivot from Hybrid to Pure Metered Per-Accepted-Result aligned with `unit-economics.md` (`32.5-min` floor) and `contract-of-success.md`, with observable Starter/Growth limits, explicit Starter→Growth confirmation gate (zero silent upgrades, KSoR Rule 10 compliant), Practice Wholesale (`PKR 1,750/close`, `~92.8%` Contrib I) for Step 41, Option (C) split release timing, and Phase 3 "pay once for one right result" + bad-faith escalation rules in `terms.md` §5; `payments-from-abroad.md` accurately verifies official Stripe unavailability in Pakistan, Lemon Squeezy's `2026-11-16` sign-up close / `2027-03-31` wind-down, and Paddle/PayFast/Raast/Payoneer/SWIFT options with lawyer/tax-adviser verification gates; `venture/evidence/payments/README.md` stays 100% honest about `PKR 0` cleared customer cash. *(Gap `-0.3`: Solo founder closeout entries — What I Would Do Differently, Practice Questions `?/10`, 3-line Reflection — remain pending human completion.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries below: **What I Would Do Differently**, **Practice Questions** (`?/10` + missed domains answered solo before opening `<details>`), and 3-line **Reflection**.
  2. Founder Git actions: cut feature branch `step-37-get-paid`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** (including `013_step37_billing.sql`, `step37-get-paid.contract.test.ts`, and `test/billing/step37-get-paid.workers.test.ts`) turns green, merge PR, and tag/push `step-37-done`.
  3. Honest pending live gates (`SUBMITTING.md` §4): live Stripe Test Mode dashboard execution (unless test key added), cleared customer cash + redacted paid invoice in `venture/evidence/payments/`, qualified lawyer review of `order-form.md` & `terms.md`, and carried-forward Step 24–36 live/milestone gates.

---

## What I Would Do Differently

- Next time I would start directly with pure metered per-accepted-result billing from Close #1 (matching `contract-of-success.md`), define the explicit Starter-to-Growth pre-close confirmation gate upfront, and build the single-use 5-business-day Net-7 dispute pause into `evaluateEffectiveBillingStatus()` from day one instead of patching them during Phase 1A and Phase 3.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-37-get-paid/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Combining Forced-RLS billing tables (`013_step37_billing.sql`), idempotency-keyed metering per accepted ACCA result, MCP URL-mode elicitation pointing to `/billing/pay`, and append-only credits enforces *"Sell Finished Work"* mechanically at the database and server layers.
- **Hard:** Navigating the mixed-fault disputed-invoice role-play (`PKR 42,000` Easypaisa transfer + KSoR Rule 06 breach + request to omit `PKR 12,000`) while balancing audit integrity, unit-cost protection via Option (B), and repeat-dispute guardrails.
- **Next on my own:** Cut branch `step-37-get-paid`, run `privacy-check` on staged files, commit, push, open a PR into protected `main`, wait for hosted CI to turn green, merge, and tag `step-37-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `ea0faaa`, `step-36-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-37-get-paid/NOTES.md` *(landed via PR #10 / commit `e01452a` on protected `main`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; `privacy-check --working-tree` clean; 100% synthetic tests & fixtures)*
- [ ] Prices in Stripe test mode (or your processor's sandbox), charging per accepted result, metered from usage rows with idempotency keys *(built & verified via Workers-native `StripeTestModeHttpBillingProvider` + deterministic `$0.00` `LocalStripeSandboxProvider` + Neon `013` Forced RLS; live external Stripe Test Mode dashboard run remains honestly `[ ] pending` unless test key added)*
- [x] The paid check runs on the server on every API call, MCP call and process start; payment never happens inside a chat *(verified in `src/auth/tenant.ts`, `/api/v1/*`, stateless `/mcp` URL-mode elicitation + plain-text fallback to `/billing/pay`, `MonthlyCloseWorkflow`, and `scheduled()` Cron)*
- [x] `pricing.md`, `order-form.md`, `terms.md`, `renewal.md` and `payments-from-abroad.md` are written *(all 5 drafted with lawyer/tax-adviser review notes & live-verified Pakistan payment-rail docs)*
- [ ] If a customer paid for real, a redacted invoice is in `venture/evidence/payments/` *(honestly `[ ] pending` — `PKR 0` cleared customer cash to date; `venture/evidence/payments/README.md` documents redaction rail)*
- [x] Tenant isolation: one company's usage never appears on another's invoice, with a test *(proven at both Neon Postgres Forced RLS layer in `BILL-RLS-01` and Workers/provider layer in `BILL-ISOLATION-04`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phase 1A–3 summary, Gilsdorf Round 1 `9.7 / 9.9 / 9.7` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(pre-challenge Decisions 1–6 + Phase 1A Q1–Q3 refinements + Phase 3 disputed-invoice hardenings logged, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-37-done` and pushed *(verified on `main` at `e01452a` — folded into `step-38-generative-ui` branch)*




