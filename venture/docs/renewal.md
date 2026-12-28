# Pilot-to-Paid Renewal Playbook — Ledger Desk (`venture/docs/renewal.md`)

**Date:** `2026-12-28`  
**Purpose:** Turn every completed Founding Pilot [`contract-of-success.md`](contract-of-success.md) into a signed [`order-form.md`](order-form.md) renewal and cleared cash payment—never a silent free extension.

---

## 1. Core Renewal Rule (Contract of Success → Order Form → Cleared Cash)

Per [`contract-of-success.md`](contract-of-success.md) §4 and [`idea-gate.md`](idea-gate.md) §3:
1. **Never extend a free pilot automatically.** Once the Month-1 Diagnostic Close Pack meets the agreed success criteria (complete handover reconciled, `< 10` clarifying questions, ACCA-signed Close Pack delivered on time), the pilot converts directly into a signed [`order-form.md`](order-form.md) at the contracted rate—or ends cleanly.
2. **Cleared cash — never silence — confirms renewal.** A WhatsApp *"okay"* or non-reply does **not** count as renewal or paid revenue until cleared funds settle (`PKR 3,500` Starter or `PKR 5,000` Growth).
3. **Every renewal runs through our billing engine:** On renewal confirmation, create/update the company's `billing_accounts` row (`plan_code`, `payment_rail`, `stripe_customer_id`), lock the plan limits in [`pricing.md`](pricing.md), and meter Month-2+ closes strictly on ACCA `human:expert` sign-off.

---

## 2. Pilot-by-Pilot Renewal Status & Exact Conversion Path

### A. `PILOT-01` (Active Founding Pilot — Warm Network, `6` Paid Staff, Cash + JazzCash/IBFT + Local Delivery)
- **Contract of Success Proof ([`pilot-commitments.md`](../evidence/pilot-commitments.md)):**
  - **Criterion 1 (Complete Handover):** **Met** (`2026-12-19` — complete `November 2026` cash + JazzCash/IBFT + local delivery records received; `42` active rows, `28` duplicate JazzCash/notebook overlaps excluded).
  - **Criterion 2 (Delivery Speed & Quality):** **Met** (delivered `2026-12-19`, within 2 days of `2026-12-17` agreement; `Pending: 0` unresolved exceptions).
  - **Criterion 3 (Owner Effort & Clarity):** **Met directionally** (owner confirmed value and agreed on `2026-12-19` to proceed with `December 2026` at `PKR 3,500/month`).
  - **Criterion 4 (Month-2 Cleared Cash — Trigger 3):** **`[ ] PENDING CLEARANCE`** (`PKR 0` cleared to date).
  - **Criterion 5 (Internal Unit-Economics Guardrail — Trigger 4):** **`[ ] PENDING`** (written per-close ACCA quote `<= PKR 1,200/close` + stopwatch-measured review minutes pending).
- **Exact Renewal Action for `PILOT-01` (`December 2026` Close):**
  1. Present the lawyer-reviewed [`order-form.md`](order-form.md) locking **Starter Clean-Close (`PKR 3,500` per accepted close, `<= 150` txns, `1` entity, `1` account)** for the **3-month Founding Pilot time-box** (`Dec 2026`, `Jan 2027`, `Feb 2027`), matching `PILOT-01`'s `42`-row profile cleanly.
  2. Set `payment_rail = 'manual_bank_raast'` (or `manual_easypaisa`) under **Option (C) split release**: upon ACCA approval of the `Dec 2026` pack, send the **3-number readiness notice + `/billing/pay` Raast/Easypaisa invoice (`PKR 3,500`)** and unlock the signed Close Pack PDF upon cleared cash (after 2 consecutive on-time cleared invoices, `PILOT-01` becomes eligible for founder-enabled Net-7 PDF release).
  3. Archive the redacted payment proof in [`venture/evidence/payments/`](../evidence/payments/README.md) once `PKR 3,500` clears.
  4. **Month-3 Renewal Review (`March 2027`):** Review real stopwatch ACCA minutes across Months 2–4 and apply Step 36's Month-3 Karachi proof-wedge gate (either lock standard renewal at `PKR 4,500–5,000` with 30 days' written notice or graduate to higher-ARPU Growth / UAE-UK accounts).

### B. Founding Pilot Slot #2 (Final Free Month-1 Diagnostic Slot)
- **Strict 2-Shop Free-M1 Cap ([`unit-economics.md`](unit-economics.md) §7B):** Only **1** additional shop after `PILOT-01` qualifies for a `PKR 0` Month-1 Diagnostic, and **only** with signed [`contract-of-success.md`](contract-of-success.md), Day-3 complete handover, and written anonymized case-study opt-in.
- **Renewal Trigger:** Within **7 calendar days** of delivering Month-1 Diagnostic, convert to a signed [`order-form.md`](order-form.md) (Starter `PKR 3,500` if `<= 150` txns / `1` account; Growth `PKR 5,000` if `151–400` txns or `2` accounts) or end cleanly—no Month-2 free extension.

### C. Shop #3 Onward (Post-Founding-Pilot Standard Onboarding)
- Free Month-1 Diagnostic is **retired**. Shop #3+ starts with a **`PKR 1,500` Paid Diagnostic Credit** (covers our `PKR 1,209.29` conservative direct cost so non-serious leads self-select out; `100%` credited toward Month 2 upon signing [`order-form.md`](order-form.md)), paired with a zero-ACCA 5-minute automated preview on 20 anonymized lines.

---

## 3. Renewal Checklist (Day-by-Day Closeout Workflow)

| Day | Action | Owner | System State |
| :---: | --- | --- | --- |
| **Day 0** | ACCA approves Month-1 Diagnostic Close Pack; deliver pack + one-page success scorecard (`duplicates caught`, `owner hours saved`, `Pending: 0`) | Founder + ACCA | `contract-of-success.md` criteria checked |
| **Day 1–3** | Review scorecard with Named Sponsor (15-min call/WhatsApp); present [`order-form.md`](order-form.md) locking Starter (`PKR 3,500`) or Growth (`PKR 5,000`) | Founder | Order Form shared privately outside Git |
| **Day 4–7** | Sponsor signs Order Form; confirm payment rail (`manual_bank_raast` / `manual_easypaisa` / `stripe_card`) and set Month-2 Day-3 handover reminder | Founder + Sponsor | `billing_accounts` set to `active` on selected tier |
| **Month-2 Approval** | ACCA signs Month-2 pack → meter fires `1` accepted close (idempotency-keyed) → `/billing/pay` link issued → payment clears → PDF unlocked & redacted receipt logged in `venture/evidence/payments/` | Automated + Founder | `billing_meter_events.status = 'paid'`, `pdf_release_state = 'released'` |
