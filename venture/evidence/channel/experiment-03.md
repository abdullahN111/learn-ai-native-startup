# Channel Experiment 03 (`EXP-03`): Motion B — Zero-Cash-Rev-Share Warm Referral Partner (FBR-Season Cleanup Relief)

**Channel:** ACCA / Small-Practice Tax-Adviser Partner Referrals (`acca_partner_referrals`)  
**Motion C Role:** Experiment 3 of 3 — Testing **Motion B (Zero-Rev-Share Warm Referral Partner)** *(pre-committed BEFORE any outreach runs)*  
**Date Planned:** `2026-12-30`  
**Execution Status (`SUBMITTING.md` §4):** **`[ ] Pending` — Plan & pre-committed hypothesis locked; `0` live messages sent under active `$0.00` freeze (zero fabricated results).**

---

## 1. Pre-Committed Hypothesis (Written Before Running)

> **Hypothesis:** Small Karachi tax advisers who do **not** want to adopt new bookkeeping software or sign monthly closes themselves will still send **actual 3-way warm introduction messages** connecting their messiest cash + mobile-wallet retail clients to Ledger Desk's direct **`PKR 3,500–5,000/close`** service (where Ledger Desk's own NDA-bound ACCA signs `human:expert`) in exchange for **clean, tax-ready year-end cash summaries** (saving FBR-season cleanup hours, with **zero 25% cash rev-share**), such that **at least `2` of `10` contacted advisers (`>= 20%`)** send **`>= 4` actual 3-way warm intros** yielding **at least `2` retail shop pilots started** within 21 days (never counting *"I'll introduce you later"* promises).

---

## 2. Exact Protocol & Time Window

- **Target Segment & Unconfounded Alternating 50/50 Split (Phase 3 Q1 Option C):** `karachi_tax_adviser_fbr_retail_clients` (anonymized IDs `CH-26` to `CH-35` in [`tracker.csv`](tracker.csv); real contact details stay strictly outside Git). Assigned **strictly alternating 50/50** against `EXP-02` across both `warm_from_exp01` and `cold_fresh` sub-cohorts so Motion A and Motion B face an identical warm/cold mix, with both sub-cohorts reported separately below.
- **Batch Size:** `10` Karachi tax advisers / small compliance firms serving cash-heavy retail shop clients (matched warm/cold mix with `EXP-02`).
- **Contact Medium Guardrail (`Q3 Option C`):** Cold prospects use `public_b2b_email` or `linkedin_dm` only; `warm_intro_whatsapp` is blocked in code (`400`) unless `hasWarmIntroOrOptIn: true`; daily draft batches are capped mechanically at `MAX_DAILY_BATCH_SIZE = 10`.
- **Time Window:** **21 calendar days** (3 weeks from Day 0 initial approved batch).
- **Offer Tested (Zero Firm Setup, Zero Margin-Killing Rev-Share):**
  - **What the tax adviser gets:** Clean, reconciled monthly/annual cash-basis summary CSV + 1-page PDF from referred retail shops before FBR filing season — saving manual spreadsheet cleanup with **zero software for the adviser to learn or operate**.
  - **What the shop pays:** Standard Ledger Desk direct rates (`PKR 3,500` Starter Clean-Close or `PKR 5,000` Growth per ACCA-accepted close; `PKR 1,500` Paid Diagnostic Credit from shop #3+ per `unit-economics.md` §7.3 so tyre-kickers self-select out).
  - **Margin guardrail (`pricing.md` §2):** Explicitly **zero 25% cash rev-share** (which would cut Starter Contribution I to `PKR 1,415.71` and push Paid-Pilot break-even to 6 shops).
  - **Transparency rail:** Disclose upfront that Ledger Desk excludes FBR tax filing (zero competition with the adviser's core fee) and enforces KSoR Rule 10 (no deletions or off-record exclusions).
- **Outreach Cadence & Compliance Gate:** Drafted by `src/channel/outreach.ts` (`EXP-03` template) via `0 4 * * *` Cron in `pending_approval` state (`sentCount === 0`), founder-approved with PECA/PTA/WhatsApp compliance attestation, capped mechanically at **at most 2 follow-ups** (Day 4 & Day 11).
- **Estimated Founder Time Budget:** `~7.0` hours (`PKR 10,500` at locked `PKR 1,500 / hr` rate) + `PKR 0` cash spend.

---

## 3. Confirmation & Refutation Thresholds (Decided in Advance)

| Outcome | Numeric Threshold (`n = 10` advisers contacted) | Decision Trigger |
| --- | --- | --- |
| **Confirmed (Motion B Wins)** | **`>= 2` advisers (`>= 20%`)** send **`>= 4` actual 3-way warm introduction messages** (not verbal promises) resulting in **`>= 2` shop pilots started** (at least `1` adviser from `cold_fresh`) and `>= 1` paying shop clearing `PKR 3,500–5,000` without demanding cash rev-share | Standardize on **Motion B** (tax-season-relief warm referral loop) if it outperforms `EXP-02` on conversion speed and full-loaded two-tier CAC payback (`< 6` months). |
| **Mixed Signal (Advisers Demand Cash Commission)** | Advisers are interested **only** with a `>= 20–25%` cash commission | **Do NOT concede 25% on `PKR 3,500` Starter** (breaks unit economics); either restrict cash referral bonuses strictly to `PKR 5,000+` Growth / UAE-UK accounts or prefer Motion A (`Practice Wholesale`). |
| **Refuted (Motion B Fails)** | **`< 2` advisers** make warm introductions OR **`0` introduced shops** start a pilot (e.g., due to cash-privacy / KSoR Rule 10 refusal) within 21 days | **Refutes Motion B.** If **both** `EXP-02` and `EXP-03` fail, drop the Karachi ACCA/tax-adviser partner channel cleanly and log the pivot in `venture/docs/decision-log.md`. |

---

## 4. Actual Numbers & What We Learned

> **Honest Status (`2026-12-30`):** **`[ ] Pending live execution`** under the active Step 15 / `$0.00` freeze (`SUBMITTING.md` §4). Zero real outreach messages have been sent and zero results are fabricated.

| Metric | Planned Target (`n = 10`) | `warm_from_exp01` Actual | `cold_fresh` Actual | Total Actual (`2026-12-30`) |
| --- | :---: | :---: | :---: | :---: |
| First contact (approved Touch 0 sent) | `10` | `0` | `0` | `0` *(pending)* |
| Replies | `>= 3` (`>= 30%`) | `0` | `0` | `0` *(pending)* |
| Calls completed | `>= 2` (`>= 20%`) | `0` | `0` | `0` *(pending)* |
| Advisers sending actual 3-way warm intros (`>= 2` each) | `>= 2` (`>= 20%`) | `0` | `0` | `0` *(pending)* |
| Retail shop pilots started from referrals | `>= 2` | `0` | `0` | `0` *(pending)* |
| Paying retail shops won | `>= 1` | `0` | `0` | `0` *(pending)* |
| Founder hours spent (`@ PKR 1,500/hr`) | `~7.0 h` | `0.0 h` | `0.0 h` | `0.0 h` *(pending)* |
| Cash spend | `PKR 0` | `PKR 0` | `PKR 0` | `PKR 0` *(pending)* |

- **What we learned:** *(Pending live execution of `EXP-03`; will be filled strictly from real anonymized tracker counts and adviser/shop call notes once executed.)*
