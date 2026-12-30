# Acquisition Funnel & CAC by Channel — Ledger Desk (`venture/docs/funnel.md`)

**Date:** `2026-12-30`  
**Step:** Step 41 — A Repeatable Channel  
**Chosen Single Channel:** `acca_partner_referrals` — ACCA / Small-Practice Tax-Adviser Partner Referrals (Motion C split test across `EXP-01..03`)  
**Locked Founder Hourly Rate (Decision 4):** **`PKR 1,500 / hr`** *(matching [`unit-economics.md`](unit-economics.md) §5)*  
**Computed Deterministically By Code:** [`venture/product/src/channel/funnel.ts`](../product/src/channel/funnel.ts) (`computeChannelFunnelAndCac` + `computeTwoTierPartnerFunnel` + `POST /api/v1/channel/funnel/compute` & `POST /api/v1/channel/funnel/compute-two-tier`)

> **HONEST PROVENANCE & `$0.00` FREEZE DISCLOSURE (`SUBMITTING.md` §4):**  
> Under our active `$0.00` deploy and live-spend freeze, **`0` live outreach messages** have been sent for `EXP-01`–`EXP-03`, **`0` partner practices** have been contacted, and Ledger Desk has **`0` cleared paying customers (`PKR 0` collected)** across all channels.  
> Actual channel numbers below are strictly **`0` / `Undefined (null)` CAC** (we **never** divide by zero and **never** report `PKR 0` CAC when `0` paying customers exist). Section 3 shows deterministic **synthetic test fixtures** used strictly to prove our formula, conversion-rate, biggest-drop, and payback math in CI — clearly separated from actuals.

---

## 1. Exact Formulas (Enforced in `src/channel/funnel.ts`)

$$\text{Total Founder Hours (Full-Loaded)} = \text{Discovery Hours} + \text{Outreach Hours} + \text{Partner Onboarding Hours}$$

$$\text{Founder Time Cost} = \text{Total Founder Hours} \times \text{PKR } 1{,}500/\text{hr}$$

$$\text{Total Acquisition Cost} = \text{Direct Cash Spend} + \text{Founder Time Cost} + \text{Unrecovered Free Diagnostic Direct Cost}$$

$$\text{CAC by Channel} = \begin{cases} \text{Undefined (\texttt{null})} & \text{if Paying Customers Won} = 0 \\ \dfrac{\text{Total Acquisition Cost}}{\text{Paying Customers Won}} & \text{if Paying Customers Won} > 0 \end{cases}$$

- **Stage-to-stage conversion rates:** $\text{Reply Rate} = \frac{\text{Replied}}{\text{First Contact}}$, $\text{Call Rate} = \frac{\text{Call Booked}}{\text{Replied}}$, $\text{Pilot Rate} = \frac{\text{Pilot Started}}{\text{Call Booked}}$, $\text{Paying Rate} = \frac{\text{Paying}}{\text{Pilot Started}}$, $\text{Overall Rate} = \frac{\text{Paying}}{\text{First Contact}}$ — every ratio returns **`null`** whenever its denominator is `0` (zero `NaN` / `Infinity`).
- **LTV & Payback anchors ([`unit-economics.md`](unit-economics.md) §7 & [`pricing.md`](pricing.md) §2):**
  - **Motion A (`Practice Wholesale`, `PKR 1,750/close`, partner ACCA signs):** Monthly Contribution I = **`PKR 1,624.04`** (`12`-month LTV = **`PKR 19,488.48`**).
  - **Motion B (Direct `Starter Clean-Close`, `PKR 3,500/close`, our ACCA signs at conservative `32.5 min`):** Monthly Contribution I = **`PKR 2,290.71`** (`12`-month LTV = **`PKR 27,488.52`**).

---

## 2. Actual Channel Funnel & CAC Today (Measured — `2026-12-30`, Live Outreach `[ ] Pending`)

### 2A. Chosen Channel: `acca_partner_referrals` (`EXP-01..03`) — Strict Actuals

| Funnel Stage | Count (`measured`) | Stage Conversion Rate | Dropped Count | Status |
| --- | :---: | :---: | :---: | :---: |
| **1. First contact** | `0` | — | — | `[ ] Pending live outreach` |
| **2. Reply** | `0` | `null` (`0 / 0`) | `0` | `[ ] Pending live outreach` |
| **3. Call booked / completed** | `0` | `null` (`0 / 0`) | `0` | `[ ] Pending live outreach` |
| **4. Pilot started** | `0` | `null` (`0 / 0`) | `0` | `[ ] Pending live outreach` |
| **5. Paying customer won** | **`0`** | `null` (`0 / 0`) | `0` | `[ ] Pending live outreach` |

- **Direct Cash Spend:** `PKR 0.00`
- **Founder Hours (`@ PKR 1,500/hr`):** `0.00 h` (`PKR 0.00`)
- **Unrecovered Free M1 Diagnostic Cost:** `PKR 0.00`
- **Total Acquisition Cost:** `PKR 0.00`
- **Actual CAC (`acca_partner_referrals`):** **`Undefined (null)`** (`cacStatus: "undefined_zero_customers"`, `repeatabilityVerdict: "unproven_zero_wins"`)
- **Biggest Drop:** `null` *(no outreach sent yet)*

### 2B. Comparison Baseline: Historical Direct Warm-Network Shop Outreach ([`unit-economics.md`](unit-economics.md) §5)

| Metric | Strict Actuals (`measured`) | Pro-Forma (`n = 1` if `PILOT-01` Clears — Low Confidence) |
| --- | --- | --- |
| Contacts → Replies → Calls → Pilots → Paying | `7 → 7 → 7 → 1 → 0` *(warm network)* | `7 → 7 → 7 → 1 → 1` *(if `PILOT-01` clears)* |
| Direct Cash Spend | `PKR 0.00` | `PKR 0.00` |
| Founder Time (`14h @ PKR 1,500/hr`) | `PKR 21,000.00` | `PKR 21,000.00` |
| Free Month-1 Diagnostic Direct Cost (`32.5m` baseline) | `PKR 1,209.29` | `PKR 1,209.29` |
| **Total Acquisition Cost** | **`PKR 22,209.29`** | **`PKR 22,209.29`** |
| **CAC** | **`Undefined (null)` (`0` paying)** | **`PKR 22,209.29`** *(unrepeatable: `9.70 mo` payback, `1.24×` 12m LTV:CAC, `0.62×` 6m LTV:CAC)* |

---

## 3. Deterministic Synthetic Fixture Verification (`SYNTHETIC — NOT REAL EVIDENCE`)

### 3A. Single-Tier Flat Funnel Checks (`computeChannelFunnelAndCac`, `CHAN-CONTRACT-04` & `CHAN-WORKER-04`)

| Synthetic Scenario (`SYNTHETIC FIXTURE`) | Funnel (`1st → Reply → Call → Pilot → Paying`) | Biggest Drop | Cash + Founder Time (`@ PKR 1,500/hr`) | **Computed CAC** | Monthly Contrib I | `12m` LTV / `LTV:CAC` | Payback | Verdict (`src/channel/funnel.ts`) |
| --- | --- | --- | --- | ---: | ---: | --- | ---: | --- |
| **Fixture A — Actual Zero Baseline (`n = 0`)** | `0 → 0 → 0 → 0 → 0` | `null` | `PKR 0` + `0h` = `PKR 0` | **`null` (Undefined)** | — | `null` / `null` | `null` | `unproven_zero_wins` |
| **Fixture B — Motion A Outreach-Only (`2` paying shops)** | `40 → 12 → 6 → 3 → 2` | `firstContact->replied` (`28` dropped, `70.0%`) | `PKR 0` + `10h` (`PKR 15,000`) = `PKR 15,000` | **`PKR 7,500.00`** | `PKR 1,624.04` | `PKR 19,488.48` (`2.60×`) | `4.62 mo` | `watch_low_ltv_cac` *(outreach-only floor; full-loaded below)* |
| **Fixture D — Motion B (`Warm Referral`, `2` paying Starter shops, `PKR 1,500` diagnostic credit)** | `30 → 9 → 4 → 2 → 2` | `firstContact->replied` (`21` dropped, `70.0%`) | `PKR 0` + `12h` (`PKR 18,000`) + `PKR 0` unrecovered M1 = `PKR 18,000` | **`PKR 9,000.00`** | `PKR 2,290.71` | `PKR 27,488.52` (`3.05×`) | `3.93 mo` | `early_signal_small_sample` *(passes `3×` LTV:CAC; needs `>= 3` paying wins to confirm)* |

### 3B. Full-Loaded Two-Tier Partner Funnel Checks (Phase 3 Q2 Option C — `computeTwoTierPartnerFunnel`, `CHAN-CONTRACT-05` & `CHAN-WORKER-05`)

Separates **Tier 1 (Partner Firm Acquisition)** from **Tier 2 (End-Shop Activation)** so one-to-many partner wins (`2` partners activating `6–10` retail shops) never mix units or trip single-tier monotonic guards, and counts **all** founder hours (`discoveryHours` + `outreachHours` + `partnerOnboardingHours` at `~10h` per onboarded partner per [`unit-economics.md`](unit-economics.md) §7.4):

| Synthetic Two-Tier Scenario (`SYNTHETIC FIXTURE`) | Tier 1 Firms (`Contact → Reply → Call → Partner`) | Tier 2 End-Shops (`Intro → Pilot → Paying`) | Full-Loaded Hours (`Disc + Outr + Onb`) | Full-Loaded Cost (`@ PKR 1,500/hr`) | CAC / Partner | **CAC / Paying Shop** | `12m` LTV / `LTV:CAC` | Payback | Verdict |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | ---: | --- |
| **Two-Tier Actual Zero (`n = 0`)** | `0 → 0 → 0 → 0` | `0 → 0 → 0` | `0 + 0 + 0 = 0h` | `PKR 0` | `null` | **`null` (Undefined)** | `null` / `null` | `null` | `unproven_zero_wins` |
| **Motion A Full-Loaded Stress (`2` partners → `6` paying shops, `3.0` shops/partner)** | `25 → 8 → 4 → 2` | `8 → 7 → 6` | `5 + 8 + 20 = 33h` | **`PKR 49,500`** | `PKR 24,750` | **`PKR 8,250.00`** | `PKR 19,488.48` (**`2.36×`** ❌ `< 3×`) | `5.08 mo` | `watch_low_ltv_cac` *(proves `3` shops/partner is NOT enough once `20h` onboarding is counted!)* |
| **Motion A Repeatable Bar (`2` partners → `8` paying shops, `4.0` shops/partner)** | `25 → 8 → 4 → 2` | `10 → 9 → 8` | `5 + 8 + 20 = 33h` | **`PKR 49,500`** | `PKR 24,750` | **`PKR 6,187.50`** | `PKR 19,488.48` (**`3.15×`** ✅ `>= 3×`) | `3.81 mo` | **`promising_repeatable`** *(minimum bar: `>= 4–5` paying shops per onboarded partner)* |
| **Motion A Target Scale (`2` partners → `10` paying shops, `5.0` shops/partner)** | `25 → 8 → 4 → 2` | `12 → 11 → 10` | `5 + 8 + 20 = 33h` | **`PKR 49,500`** | `PKR 24,750` | **`PKR 4,950.00`** | `PKR 19,488.48` (**`3.94×`** ✅) | `3.05 mo` | **`promising_repeatable`** |

---

## 4. Honest Repeatability Assessment & PPP Pivot Tracking

- **Does `acca_partner_referrals` look repeatable today?** **No — completely unproven (`0` live sends, `0` partner calls, `0` paying customers).** Repeatability can only be claimed once `EXP-01..03` execute on real Karachi practices and produce:
  1. **`>= 3` paying shops won** through the channel (real cleared cash, not verbal promises),
  2. **Measured CAC `<= PKR 6,500/shop`** on Motion A (`>= 3.0×` 12-month LTV:CAC, `<= 4.0` months payback) **or `<= PKR 9,100/shop`** on Motion B (`>= 3.0×` 12-month LTV:CAC, `<= 4.0` months payback) including founder time at `PKR 1,500 / hr`, and
  3. **Stable ACCA quality:** Zero KSoR Rule 06/10 regressions and verified Trigger 4 review times (`<= 35 min` when Ledger Desk signs).
- **Stop / Change Channel Trigger:** If after running `EXP-01..03`, measured CAC exceeds 12-month LTV (`LTV:CAC < 1.0×`) or both Motion A and Motion B miss their refutation thresholds (`0` committed practices and `0` warm pilot intros), **stop investing in Karachi tax-adviser outreach** and pivot to direct higher-ARPU Growth / Step 45 UAE-UK QBO/Xero marketplace channels.
- **PPP Marketplace Tracking (Step 45 Carry-Forward):** Once Step 40 AI directories and Step 45 QBO/Xero marketplaces go live post-freeze, every channel will be measured with the exact same `computeChannelFunnelAndCac` schema so direct/partner CAC can be compared directly against marketplace CAC as a formal PPP pivot measure ([`docs/piggyback-protocol-pivot.md`](../../docs/piggyback-protocol-pivot.md)).
