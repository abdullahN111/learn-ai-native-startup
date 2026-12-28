# Pricing & Plan Limits — Ledger Desk (`venture/docs/pricing.md`)

**Date:** `2026-12-28`  
**Step:** Step 37 — Get Paid  
**Pricing Model Chosen (`Who Decided: Me`):** **Pure Metered Per-Accepted-Result From Close #1** (`PKR 0` fixed monthly base fee; billed strictly when an NDA-bound, platform-verified ACCA `human:expert` approves a Monthly Close Pack, with idempotency keys so no result is ever charged twice and rejected closes are mechanically `PKR 0`).  
**Unit-Economics Anchor:** [`unit-economics.md`](unit-economics.md) §7 conservative **`32.5-min` planning baseline** (`PKR 1,209.29` direct cost/close; **50% Contrib I floor = `PKR 2,418.58`**; **70% Contrib I floor = `PKR 4,030.97`**; Paid-Pilot fixed platform floor = `$26.00/mo` = **`PKR 7,176.00/mo`** at `276 PKR/USD`).

---

## 1. Why We Chose Pure Metered Per-Accepted-Result (4-Way Quantitative Comparison)

Before locking our plan, we compared all four pricing shapes (plus our initial Hybrid draft) against our real pilot (`PILOT-01`, `42` rows, `1` owner + `1` ACCA) and our 4-shop synthetic Neon `dev` cohort (`shop01`–`04`, stressed to `32.5 min` on clean/baseline shops and `52 min` on messy `shop03`, total direct cost **`PKR 5,539.66`**):

| Model Shape | Illustrative Rate | `PILOT-01` M2 (`42` rows, `1` seat) | `shop02` (`300` rows, `2` seats) | `shop03` (`52m`, `2` seats) | 4-Shop Cohort Rev / Contrib I / Contrib II (`−7,176` Platform) | Rejected / `0`-Close Month | Verdict |
| --- | --- | ---: | ---: | ---: | --- | --- | --- |
| **1. By Seat** | `PKR 2,000/user` | `2,000` (`39.5%` ❌) | `4,000` (`69.8%`) | `4,000` (`51.1%`) | `10,000` / `+4,460` (`44.6%`) / **`−2,716` (`−27.2%`)** | Charges `2,000–4,000` for `0` results | **Rejected:** Breaks `50%` floor on 1-owner shops and incentivizes password sharing |
| **2. By Organization** | Flat `3,500` / `5,000` | `3,500` (`65.4%`) | `5,000` (`75.8%`) | `5,000` (`60.9%`) | `13,500` / `+7,960` (`59.0%`) / **`+784` (`+5.8%`)** | Charges `3,500–5,000` for `0` results | **Rejected:** Charges on rejected months; loses margin on 2-close catch-up months (`30.9%`) |
| **3. By Subscription** | Flat `3,500` uniform | `3,500` (`65.4%`) | `3,500` (`65.4%`) | `3,500` (`44.1%` ❌) | `10,500` / `+4,960` (`47.2%`) / **`−2,216` (`−21.1%`)** | Charges `3,500` for `0` results | **Rejected:** Subsidizes high-volume/messy shops (`shop03`) and stays negative on Contrib II |
| **4. Initial Hybrid** | `3,500`/`5,000` org sub + `3,000` add'l | `3,500` (`65.4%`) | `5,000` (`75.8%`) | `5,000` (`60.9%`) | `13,500` / `+7,960` (`59.0%`) / **`+784` (`+5.8%`)** | Base billed unless refunded/rolled over | **Pivoted in Q1:** In 95% of months (1 close/mo), behaves like a flat sub and contradicts *"PKR 3,500 per signed pack"* |
| **5. Pure Metered Per Accepted Result *(Chosen)*** | `PKR 0` base + `3,500` Starter / `5,000` Growth per accepted close | **`3,500` (`65.4%`)** | **`5,000` (`75.8%`)** | **`5,000` (`60.9%`)** | **`13,500` / `+7,960` (`59.0%`) / `+784` (`+5.8%`)** | **`PKR 0` mechanically (`0` meter events)** | **Chosen:** Matches `contract-of-success.md`, mechanically guarantees rejected = `PKR 0`, preserves `65.4%` on 2-close catch-up months, zero per-seat friction |

---

## 2. Plan Catalog & Hard Limits (`src/billing/plans.ts`)

Zero per-seat fees (owner, read-only viewer, and assigned ACCA reviewer collaborate freely). Zero per-minute ACCA overages (ACCA review time stays strictly an internal efficiency metric per Step 36 Phase 3).

| Plan (`plan_code`) | Base Fee | Price per Accepted Close | Hard Monthly Limits | Contrib I (`32.5m` Baseline) | Availability & Time-Box |
| --- | ---: | ---: | --- | ---: | --- |
| **Founding Pilot Month-1 Diagnostic** (`founding_pilot_m1`) | `PKR 0` | **`PKR 0`** *(1 month only)* | `1` entity · `1` account · `<= 150` txns · Day-3 complete handover | `−PKR 1,209.29` *(capped acquisition investment)* | **Strictly capped at first 2 founding pilot shops total** (`PILOT-01` + 1 case-study shop). **Shop #3+:** `PKR 1,500` Paid Diagnostic Credit (100% credited to Month 2 if recurring). |
| **Starter Clean-Close** (`starter_clean_close`) | `PKR 0` | **`PKR 3,500`** | `1` entity · `1` bank/wallet account · `<= 150` monthly txns · Day-3 handover | **`+PKR 2,290.71` (`65.4%`)** *(clears 50% floor `2,418.58`; below 70% floor `4,030.97`)* | **Time-boxed to the 3-month Founding Pilot cohort.** Reviewed at Month 3 against measured stopwatch ACCA times & Step 36 proof-wedge exit gate before moving new signups toward **`PKR 4,500–5,000`**. |
| **Growth / Multi-Account** (`growth_multi_account`) | `PKR 0` | **`PKR 5,000`** | `1` entity · `<= 2` bank/wallet accounts (e.g., bank + Easypaisa/JazzCash) · `<= 400` monthly txns · Day-3 handover | **`+PKR 3,790.71` (`75.8%`)** *(clears 70% floor `4,030.97`; `60.9%` even at `52m` messy)* | Active standard tier for multi-account or `151–400` txn shops. |
| **Custom / Multi-Branch** (`custom_multi_branch`) | `PKR 0` | **Quoted flat upfront** | `> 400` txns, `> 2` accounts, multi-branch/entity, or payroll splits | Sized to `>= 70%` Contrib I floor | Quoted flat before work starts; never surprise-billed. |
| **Practice Wholesale** (`practice_wholesale`) | `PKR 0` | **`PKR 1,750`** | Co-branded firm tier (`<= 400` txns, `<= 2` accounts); **partner's own platform-verified ACCA signs `human:expert`** (`PKR 0` Ledger Desk ACCA cost) | **`+PKR 1,624.04` (`92.8%`)** *(on `PKR 125.96` AI+runtime+Container direct cost)* | **Post-Pilot / Step 41 Launch.** *(We explicitly reject `25%` referral rev-share off `PKR 3,500`, which cuts Contrib I to `PKR 1,415.71` and pushes break-even to 6 shops.)* |

---

## 3. Exact Behavior at Every Limit (Enforced in Code)

1. **Rejected ACCA Draft Close (`0` Accepted Results):**
   - `approve_or_reject_close(decision: 'reject')` fires **`0` meter events**. The customer's invoice is mechanically **`PKR 0`**. No manual subscription refunds or rollovers are required.
2. **Duplicate Usage Report Retry:**
   - Every accepted close carries a deterministic idempotency key (`close:<orgId>:<YYYY-MM>:<approvalId>`) enforced both by `UNIQUE (org_id, idempotency_key)` in Postgres (`013_step37_billing.sql`) and by Stripe Billing Meters (`Idempotency-Key` + `identifier`). Replaying the same report charges **once**.
3. **Starter → Growth Breach (`> 150` Transactions or `> 1` Bank/Wallet Account):**
   - Enforced by `evaluateCloseTierGate()` **before `start_close` spends any ACCA minutes**. Never silently meters `PKR 5,000` and never absorbs `220–300` rows at `PKR 3,500`.
   - `start_close` pauses and presents two plain options:
     - **Approve Growth (`PKR 5,000` if accepted by ACCA, `PKR 0` if rejected)**, OR
     - **Defer / cancel this month's close** *(never "trim" or drop real business transactions, preserving KSoR Rule 10 complete-records compliance)*.
4. **Above Growth (`> 400` Transactions, `> 2` Accounts, Multi-Branch/Entity, or Payroll):**
   - `start_close` pauses and routes to a flat upfront **Custom / Multi-Branch** quote before work begins.
5. **Anti-Ghost-Shop Interactive Quota (`src/auth/tenant.ts`):**
   - Unpaid / no-active-close organizations are capped at **`<= 200` interactive `record_expense` / `ask_books` calls per rolling 30 days** and **`<= 1` open unclosed month at a time** before writes pause until a complete monthly handover is submitted for close.
6. **Delivery vs. Payment Release Timing (Option C — Split by Rail / Trust):**
   - **Card-on-file (`stripe_card`):** Auto-captures on ACCA approval and releases the signed Monthly Close Pack PDF immediately.
   - **Manual bank transfer / Raast / Easypaisa (first-time or unverified):** On ACCA approval, Ledger Desk sends a **3-number readiness notice + `/billing/pay` link** and holds the final signed Close Pack PDF download until payment clears (all prior paid packs and `ask_books` stay readable).
   - **Verified repeat shops (`>= 2` cleared invoices on time):** Eligible for a **founder-toggleable Net-7 release flag** unlocking PDF download immediately on approval within Net-7 terms.
7. **Late-Payment & Server-Side Paid Check State Machine (`src/auth/tenant.ts`):**
   - **Day 0–7 (Net-7 window):** `billing_status = active` with an open invoice. Reads and mid-month `record_expense` stay open so good payers settling on Day 5 are not interrupted; a **second `start_close`** (or Cron/Workflow close kick-off) is blocked until the prior invoice clears (capping unpaid exposure at `1` close).
   - **Day 8+ (overdue past Net-7):** `active → past_due`. **All writes blocked** (`POST /api/v1/expenses`, `POST /api/v1/closes/start`, `POST /api/v1/imports/records`, `POST /api/v1/documents`, mutating MCP tools, new close Workflows, Cron kick-offs). **All reads stay open** (`ask_books`, `query_monthly_close_summary`, `search_documents`, `GET` ledger/prior paid packs, and `GET /billing/pay`). Mutating MCP calls return **MCP URL-mode elicitation (`mode: 'url'`) + plain-text fallback** pointing to `/billing/pay` outside chat (zero card details in chat).
   - **Day 30+ unpaid:** `past_due → suspended`. Writes remain blocked; read-only access and data export remain preserved under our Step 33 **90-day post-cancellation retention TTL**. Customer books are never deleted as payment leverage.
8. **Upheld Disputes & Credits:**
   - Disputed meter events mark `status = 'disputed'`. An upheld dispute issues an **append-only** `billing_credits` entry (`BILLING-CREDIT-APPEND-01` DB trigger blocks `UPDATE`/`DELETE`) plus a provider Credit Note, marks the meter event `credited`, and **never deletes the underlying `usage` row**.
