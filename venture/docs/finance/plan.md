# Twelve-Month Financial Plan, Scenarios & Funding Decision — Ledger Desk (`venture/docs/finance/plan.md`)

**Date:** `2027-01-01`  
**Owner:** Founder (`Who Decided: Me`, logged in [`venture/docs/decision-log.md`](../decision-log.md))  
**Computed Deterministically By Code:** [`venture/product/reports/financial-model.ts`](../../product/reports/financial-model.ts) (`npm run report:financial-model`)

> **Honest Provenance & `$0.00` Freeze Disclosure (`SUBMITTING.md` §4 — Updated `2027-01-01`):**  
> **Today's measured baseline is `1` cleared paying shop / `PKR 3,500` collected** (`PILOT-01` cleared first Starter close on `2027-01-01` — Trigger 3 cleared; redacted payment proof archived privately outside Git; **Trigger 4 ACCA written quote/stopwatch logs, Segment B `n = 0`, and our `$0.00` cloud-deploy & live-spend freeze remain open**). Every 12-month figure below is a **post-freeze planning projection** starting from Month 0 (`PKR 250,000` `assumed` starting reserve — zero real personal bank data). Every assumption is labelled `measured`, `assumed`, `guessed`, or `synthetic`.
>
> **Not Legal or Tax Advice ([`docs/founding-across-borders.md`](../../../docs/founding-across-borders.md)):** Registration, SECP compliance, PSEB IT/ITeS export tax rates, FBR filings, and foreign VAT/withholding rules must be verified by a qualified Pakistani Chartered Accountant / tax lawyer before collecting real domestic or cross-border revenue.

---

## 1. Labelled Planning Assumptions (`LEDGER_DESK_ASSUMPTIONS`)

| Input | Value | Label | Source |
| --- | --- | :---: | --- |
| Reference FX Rate | `276 PKR / USD` | `measured` | [`market.md`](../market.md) & [`contribution.ts`](../../product/reports/contribution.ts) |
| Month-0 Cleared Paying Shops | `1` shop (`PKR 3,500` cleared on `PILOT-01`; `PKR 0` Segment B/C) | `measured` | [`pilot-commitments.md`](../../evidence/pilot-commitments.md) (`2027-01-01`; redacted proof privately outside Git; deploy freeze & Trigger 4 active) |
| Month-0 Starting Reserve | `PKR 250,000` | `assumed` | Step 49 Decision 1 planning reserve (synthetic budget) |
| Fixed Platform Floor (Post-Freeze) | `PKR 7,176 / mo` (`$26/mo`) | `measured` | CF Workers Paid `$5` + Neon Launch `$19` + Domain/Email `$2` |
| Fixed Compliance, Tools, FX & SECP/Tax Allowance | `PKR 15,000 / mo` *(cuts to `PKR 0–3,000/mo` under burn-cut floor)* | `assumed` | Step 49 Decision 1 + Phase 3 Q2 burn-cut rule |
| Fixed Backup ACCA Retainer Reserve *(Stage A → Stage B)* | **Stage A:** `PKR 0/mo` piece-rate (`<= PKR 1,200/close`, Shops #3–#5); **Stage B:** `PKR 25,000/mo` strictly when Month-4 `EXP-01` passes AND (`>= 10` total closes OR `>= 6` direct closes OR `2` consecutive months `>= 8` total closes) | `assumed` | Step 49 Phase 3 Q1–Q2 (calendar trigger removed; aligned with [`founders.md`](../founders.md) §3) |
| Founder Cash Draw | `PKR 0` (M1–M6); **`PKR 40,000 / mo`** (M7–M12 strictly when `Contrib − NonDrawFixed >= 40,000`) | `assumed` | Step 49 Decision 1 (cash-preserving conditional draw) |
| Founder Opportunity-Cost Memo (Non-Cash) | `60 hrs/mo × PKR 1,500/hr = PKR 90,000 / mo` | `assumed` | [`founders.md`](../founders.md) (`12–16 hrs/wk`) & [`funnel.md`](../funnel.md) |
| Direct Cost — Starter / Growth / Diagnostic | `PKR 1,209.29 / close` (`32.5m` ACCA + `125.96` AI/runtime/Container) | `guessed` | [`unit-economics.md`](../unit-economics.md) §7 (pending Trigger 4 stopwatch quote) |
| Direct Cost — Practice Wholesale (Partner Signs) | `PKR 125.96 / close` (`92.8%` Contrib I @ `PKR 1,750`) | `synthetic` | [`pricing.md`](../pricing.md) §2 & Neon `dev` cohort |
| Direct Cost — Segment C UAE/UK QBO (`fast` M9–12 only) | `PKR 8,500 / mo` (`84.5%` Contrib I @ `PKR 55,000/mo`) | `assumed` | Step 49 Decision 2 (incl. UAE/UK reviewer, QBO sync & ~3% FX/Payoneer fee) |

---

## 2. Three Earning Routes & Timing

| Route | Offer & Unit Price | When It Starts | 12m Revenue (`slow` / `expected` / `fast`, `PKR`) | Role in the Plan |
| --- | --- | --- | ---: | --- |
| **1. Services (Per-Result Closes)** | `Starter` `PKR 3,500` · `Growth` `PKR 5,000` · `Practice Wholesale` `PKR 1,750` · `Paid Diagnostic Credit` `PKR 1,500` (Shop #3+) · `Segment C` `PKR 55,000` (`fast` M9–M12 only) | **Month 1+** *(earns soonest)* | `272,500` / `756,250` / `1,559,000` | Proves willingness to pay on real accepted closes with zero upfront platform friction |
| **2. Recurring Revenue *(Unproven Upside — Stress-Tested at `PKR 0`)*** | Monthly practice-platform workspace / webhook / SSO block commitments (`PKR 4,000/practice-mo`, `95.0%` Contrib I) | **Month 4** (`expected`/`fast`), **Month 7** (`slow`) | `32,000` / `156,000` / `216,000` | Unproven upside (`n = 0` partner confirmation yet); stabilizes cash flow once practices embed `close.ready_to_sign` |
| **3. Training & Enablement *(Unproven Upside — Stress-Tested at `PKR 0`)*** | Fixed-fee ACCA practice workflow onboarding workshops (`PKR 15,000/workshop`, `90.0%` Contrib I) | **`PKR 0` in `slow`**; **Month 7+** in `expected`/`fast` strictly once `>= 3` live practices exist | `0` / `120,000` / `180,000` | Unproven upside (`n = 0` partner confirmation yet); high-margin enablement taught only from real deployments |

---

## 3. Three-Scenario Summary (`slow`, `expected`, `fast` — 12 Months Post-Freeze)

| Metric (12-Month Summary) | **`slow`** *(Slow Partner Ramp, PK Only)* | **`expected`** *(Measured Partner Ramp, PK Only)* | **`fast`** *(Strong Partners + Gated Seg C M9–M12)* |
| --- | ---: | ---: | ---: |
| **Starting Reserve (Month 0, `assumed`)** | `PKR 250,000.00` | `PKR 250,000.00` | `PKR 250,000.00` |
| **Segment C (UAE/UK QBO) SMEs Active** | **`0`** *(locked `0`)* | **`0`** *(locked `0`)* | `0` (M1–M8) → **`1–3`** (M9–M12) |
| **12m Total Revenue (`PKR`)** | `304,500.00` | `1,032,250.00` | `1,955,000.00` |
| **12m Contribution (`PKR`)** | `240,470.82` | `876,179.96` | `1,667,689.29` |
| **12m Total Fixed Costs (`PKR`)** | **`416,112.00`** *(Stage B fires M7 on volume, saving `PKR 75k`)* | `691,112.00` | `756,112.00` |
| **12m Founder Cash Draw Unlocked (`PKR`)** | **`0.00`** *(never covered)* | **`200,000.00`** *(M8–M12)* | **`240,000.00`** *(M7–M12)* |
| **12m Non-Cash Founder Opportunity Cost Memo (`PKR`)** | `1,080,000.00` | `1,080,000.00` | `1,080,000.00` |
| **First Operating Break-Even Month** | **`None` (`null`)** | **Month `6`** | **Month `4`** |
| **Lowest Cash Balance (Month)** | **`+PKR 74,358.82`** *(Month 12 — up from `−641.18` pre-Q1 fix!)* | **`+PKR 196,140.66`** *(Month 5)* | **`+PKR 215,402.54`** *(Month 3)* |
| **Month-12 Ending Cash (`PKR`)** | **`+PKR 74,358.82`** *(`+PKR 111,358.82` with `<100k` burn-cut)* | **`+PKR 435,067.96`** | **`+PKR 1,161,577.29`** |
| **Month-12 Runway** | **`8.37` months (`finite`)** | **`Self-sustaining`** | **`Self-sustaining`** |
| **Reaches Break-Even Within `PKR 250k` Runway?** | **No ❌** *(solvent, triggers burn-cut)* | **Yes ✅** | **Yes ✅** |

### Phase 3 Stress Tests (`runPhase3StressTests()` — Proving Survival When Assumptions Break)

| Stress Case | What Breaks | Lowest Cash (`PKR`) | Month-12 Ending Cash (`PKR`) | Break-Even / Runway Verdict |
| --- | --- | ---: | ---: | --- |
| **`expectedZeroRoute2And3`** | Route 2 (Recurring) = `PKR 0` & Route 3 (Training) = `PKR 0` all year | `+PKR 196,140.66` | **`+PKR 298,867.96`** | Breaks even **Month 7** on pure Services alone (`self_sustaining`) |
| **`slowWithBurnCut`** | `slow` ramp + `< PKR 100,000` burn-cut floor active (Stage B frozen `PKR 0`, tools cut to `PKR 3,000/mo`) | **`+PKR 93,746.96`** | **`+PKR 111,358.82`** | Preserves `PKR 111k` cash cushion (zero insolvency) |
| **`zeroSegmentBWithBurnCut`** | Month-4 `EXP-01` gate trips (`0` signed practices after `30` touches) → Stage B `PKR 0` + tools `PKR 3,000/mo` (`PKR 10,176/mo` fixed) | **`+PKR 195,399.23`** | **`+PKR 214,260.66`** | Month-12 net cash **`+PKR 4,277.55/mo`** (`self_sustaining` on `3–5` direct shops!) |

---

## 4. Month-by-Month Cash Tables (`reports/financial-model.ts`)

### 4A. `slow` Scenario — Volume-Gated Stage B (Saves `PKR 75k` in M4–M6 → Ends M12 at `+PKR 74,358.82`, `8.37m` Runway)

| Mo | Closes (`St/Gr/PW/SC`) | Services (`PKR`) | Recurring (`PKR`) | Training (`PKR`) | Contrib (`PKR`) | Fixed (`PKR`) | Draw (`PKR`) | Net Cash (`PKR`) | **Ending Cash (`PKR`)** | BE Closes | Runway |
| :-: | :-: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :-: | :-: |
| 1 | `1/0/0/0` (`1`) | `3,500` | `0` | `0` | `2,290.71` | `22,176` | `0` | `−19,885.29` | `230,114.71` | `10` | `11.57m` |
| 2 | `2/0/0/0` (`2`) | `7,000` | `0` | `0` | `4,581.42` | `22,176` | `0` | `−17,594.58` | `212,520.13` | `10` | `12.08m` |
| 3 | `2/1/0/0` (`3`) | `13,500` | `0` | `0` | `8,662.84` | `22,176` | `0` | `−13,513.16` | `199,006.97` | `8` | `14.73m` |
| 4 | `2/1/2/0` (`5`) | `15,500` | `0` | `0` | `11,620.21` | `22,176` *(Stage A)* | `0` | `−10,555.79` | `188,451.18` | `10` | `17.85m` |
| 5 | `2/1/3/0` (`6`) | `17,250` | `0` | `0` | `13,244.25` | `22,176` *(Stage A)* | `0` | `−8,931.75` | `179,519.43` | `11` | `20.10m` |
| 6 | `3/1/4/0` (`8`) | `24,000` | `0` | `0` | `17,449.71` | `22,176` *(Stage A)* | `0` | `−4,726.29` | `174,793.14` | `11` | `36.98m` |
| 7 | `3/1/5/0` (`9`) | `24,250` | `4,000` | `0` | `22,583.04` | `47,176` *(Stage B: 2×>=8)* | `0` | `−24,592.96` | `150,200.18` | `19` | `6.11m` |
| 8 | `3/1/6/0` (`10`) | `26,000` | `4,000` | `0` | `24,207.08` | `47,176` | `0` | `−22,968.92` | `127,231.26` | `20` | `5.54m` |
| 9 | `3/2/7/0` (`12`) | `32,750` | `4,000` | `0` | `29,621.83` | `47,176` | `0` | `−17,554.17` | `109,677.09` | `20` | `6.25m` |
| 10 | `3/2/8/0` (`13`) | `34,500` | `4,000` | `0` | `31,245.87` | `47,176` | `0` | `−15,930.13` | `93,746.96` | `20` | `5.88m` |
| 11 | `3/2/9/0` (`14`) | `36,250` | `8,000` | `0` | `36,669.91` | `47,176` | `0` | `−10,506.09` | `83,240.87` | `19` | `7.92m` |
| 12 | `3/2/10/0` (`15`) | `38,000` | `8,000` | `0` | `38,293.95` | `47,176` | `0` | `−8,882.05` | **`+74,358.82`** | `19` | **`8.37m (finite)`** |

### 4B. `expected` Scenario — Break-Even Month 6, Founder Draw Month 8, Self-Sustaining

| Mo | Closes (`St/Gr/PW/SC`) | Services (`PKR`) | Recurring (`PKR`) | Training (`PKR`) | Contrib (`PKR`) | Fixed (`PKR`) | Draw (`PKR`) | Net Cash (`PKR`) | **Ending Cash (`PKR`)** | BE Closes | Runway |
| :-: | :-: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :-: | :-: |
| 1 | `1/0/0/0` (`1`) | `3,500` | `0` | `0` | `2,290.71` | `22,176` | `0` | `−19,885.29` | `230,114.71` | `10` | `11.57m` |
| 2 | `2/1/2/0` (`5`) | `15,500` | `0` | `0` | `11,620.21` | `22,176` | `0` | `−10,555.79` | `219,558.92` | `10` | `20.80m` |
| 3 | `3/1/4/0` (`8`) | `24,000` | `0` | `0` | `17,449.71` | `22,176` | `0` | `−4,726.29` | `214,832.63` | `11` | `45.45m` |
| 4 | `3/2/8/0` (`13`) | `36,000` | `4,000` | `0` | `31,536.58` | `47,176` | `0` | `−15,639.42` | `199,193.21` | `20` | `12.74m` |
| 5 | `4/2/12/0` (`18`) | `46,500` | `8,000` | `0` | `44,123.45` | `47,176` | `0` | `−3,052.55` | **`196,140.66`** | `20` | `64.25m` |
| 6 | `4/3/16/0` (`23`) | `58,500` | `12,000` | `0` | `58,210.32` | `47,176` | `0` | **`+11,034.32`** | `207,174.98` | `19` | `self_sustaining` |
| 7 | `4/3/20/0` (`27`) | `64,000` | `12,000` | `15,000` | `77,915.77` | `47,176` | `0` | `+30,739.77` | `237,914.75` | `17` | `self_sustaining` |
| 8 | `5/3/25/0` (`33`) | `77,750` | `16,000` | `15,000` | `92,417.39` | `87,176` | **`40,000`** | `+5,241.39` | `243,156.14` | `32` | `self_sustaining` |
| 9 | `5/4/30/0` (`39`) | `91,500` | `20,000` | `15,000` | `108,128.30` | `87,176` | `40,000` | `+20,952.30` | `264,108.44` | `32` | `self_sustaining` |
| 10 | `5/4/35/0` (`44`) | `98,750` | `24,000` | `15,000` | `119,757.79` | `87,176` | `40,000` | `+32,581.79` | `296,690.23` | `33` | `self_sustaining` |
| 11 | `5/5/40/0` (`50`) | `114,000` | `28,000` | `30,000` | `149,259.41` | `87,176` | `40,000` | `+62,083.41` | `358,773.64` | `30` | `self_sustaining` |
| 12 | `6/5/45/0` (`56`) | `126,250` | `32,000` | `30,000` | `163,470.32` | `87,176` | `40,000` | `+76,294.32` | **`435,067.96`** | `30` | `self_sustaining` |

### 4C. `fast` Scenario — Break-Even Month 4, Early M3 Backup ACCA Trigger, Gated Segment C Months 9–12

| Mo | Closes (`St/Gr/PW/SC`) | Services (`PKR`) | Recurring (`PKR`) | Training (`PKR`) | Contrib (`PKR`) | Fixed (`PKR`) | Draw (`PKR`) | Net Cash (`PKR`) | **Ending Cash (`PKR`)** | BE Closes | Runway |
| :-: | :-: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :-: | :-: |
| 1 | `2/0/2/0` (`4`) | `10,500` | `0` | `0` | `7,829.50` | `22,176` | `0` | `−14,346.50` | `235,653.50` | `12` | `16.43m` |
| 2 | `3/1/5/0` (`9`) | `25,750` | `0` | `0` | `19,073.75` | `22,176` | `0` | `−3,102.25` | `232,551.25` | `11` | `74.96m` |
| 3 | `4/2/8/0` (`14`) | `39,500` | `0` | `0` | `30,027.29` | `47,176` *(>=10 trigger)* | `0` | `−17,148.71` | **`215,402.54`** | `22` | `12.56m` |
| 4 | `4/3/14/0` (`21`) | `55,000` | `8,000` | `0` | `51,162.24` | `47,176` | `0` | **`+3,986.24`** | `219,388.78` | `20` | `self_sustaining` |
| 5 | `5/4/20/0` (`29`) | `74,000` | `12,000` | `0` | `70,787.90` | `47,176` | `0` | `+23,611.90` | `243,000.68` | `20` | `self_sustaining` |
| 6 | `5/4/26/0` (`35`) | `84,500` | `16,000` | `0` | `84,332.14` | `47,176` | `0` | `+37,156.14` | `280,156.82` | `20` | `self_sustaining` |
| 7 | `6/5/32/0` (`43`) | `103,500` | `20,000` | `15,000` | `117,457.80` | `87,176` | **`40,000`** | `+30,281.80` | `310,438.62` | `32` | `self_sustaining` |
| 8 | `6/5/38/0` (`49`) | `114,000` | `24,000` | `30,000` | `144,502.04` | `87,176` | `40,000` | `+57,326.04` | `367,764.66` | `30` | `self_sustaining` |
| 9 | `6/6/45/1` (`58`) | `186,250` | `28,000` | `30,000` | `209,961.03` | `87,176` | `40,000` | `+122,785.03` | `490,549.69` | `25` | `self_sustaining` |
| 10 | `6/6/52/2` (`66`) | `252,000` | `32,000` | `30,000` | `271,338.60` | `87,176` | `40,000` | `+184,162.60` | `674,712.29` | `22` | `self_sustaining` |
| 11 | `6/7/60/2` (`75`) | `272,500` | `36,000` | `30,000` | `292,212.34` | `87,176` | `40,000` | `+205,036.34` | `879,748.63` | `23` | `self_sustaining` |
| 12 | `6/7/68/3` (`84`) | `341,500` | `40,000` | `45,000` | `369,004.66` | `87,176` | `40,000` | `+281,828.66` | **`1,161,577.29`** | `20` | `self_sustaining` |

---

## 5. Cross-Border Registration, Tax & FX Notes ([`founding-across-borders.md`](../../../docs/founding-across-borders.md))

- **Entity Today:** Pakistan-registered company (Karachi; sole proprietor / SECP Private Limited Company evaluated with a qualified corporate lawyer before paid launch).
- **Local Collection (Months 1–12):** Zero-fee Raast / Bank IBFT for Shops #1–10; SBP-licensed PayFast Pakistan (`~0.60%–0.95%` Raast MDR) once volume justifies automation ([`payments-from-abroad.md`](../payments-from-abroad.md)).
- **Cross-Border Collection (`fast` Months 9–12 / Stage 2):** Payoneer B2B receiving (`1%` ACH + `1.2%–4%` FX spread) or SWIFT wire with official bank **PRCs** and SBP IT/ITeS export purpose codes — budgeted inside Segment C's `PKR 8,500/mo` direct cost and our `PKR 15,000/mo` compliance/tax-adviser fixed line.
- **Tax Obligations Flagged for Qualified CA Review (Never Guessed):** Pakistan corporate/income tax, **PSEB** IT/ITeS export tax rate under the current Finance Act, provincial sales tax on services (SRB Sindh), and B2B reverse-charge VAT rules for UAE/UK buyers.

---

## 6. Bootstrapping vs. Raising Decision (`Who Decided: Me`)

### Case for Bootstrapping (Chosen Default)
1. **Reaches break-even inside our `PKR 250,000` reserve in `expected` (Month 6) and `fast` (Month 4):** External capital is not needed to prove Karachi `Practice Wholesale` or reach positive cash flow in Pakistan (`PKR 435k` ending cash in `expected`, `PKR 1.16M` in `fast`).
2. **Avoids premature dilution before proof:** Today we have `0` cleared paying shops and `0` live `EXP-01..03` partner wins. Raising pre-revenue buys only a bigger burn bill and pushes Round 1 dilution above our `15%–20%` tolerance (proven in [`raising.md`](raising.md)).
3. **Preserves control over our Step 15/36/48 discipline:** Keeps our anti-expansion spend lock intact and protects our `PKR 25,000/mo` Backup ACCA reserve from being burned on premature ad spend.

### Case for Raising (Strictly Conditional — Stage 2 Only)
- Outside capital makes sense **only** if Pakistan proof clears (`expected`/`fast` achieved) AND we choose to accelerate **Stage 2 UAE/UK QBO/VAT expansion** faster than internal surplus (`~PKR 76k–282k/mo`) can fund hired backup ACCAs, UAE/UK VAT KSoR authoring, formal legal/DPA counsel, and SOC 2 Type I/II audit fees.

### What Would Change This Decision (Explicit Phase 3 Q1–Q3 Triggers)
- **Bootstrap Through First `3–5` UAE/UK QBO SMEs First (Phase 3 Q3):** Stick with **Bootstrap** — fund Pakistan validation **and** the first `3–5` UAE/UK QBO pilot SMEs out of operating surplus first. Take outside capital **ONLY** if real signed Stage-2 demand is provably blocked by upfront **SOC 2 / legal / hired-ACCA** capital **AND** proof supports a **`$2.25M–$2.5M` pre-money valuation** (`19.09%` Round 1 dilution with a full `10%` pool at `$2.5M` pre / `$250k` raise — see [`raising.md`](raising.md) §3).
- **Hard Month-4 `EXP-01` & `PKR 100,000` Cash-Floor Burn-Cut Rule (Phase 3 Q1–Q2):** If Month-4 `EXP-01` trips (`0` signed practices after `30` compliant discovery touches) **OR** cash drops below **`PKR 100,000`** (`4`-month minimum survival cushion), immediately: (1) freeze Stage B Backup ACCA at **`PKR 0/mo`**, (2) cut compliance/tools to **`PKR 0–3,000/mo`** essential-only (bringing total fixed floor to **`PKR 7,176–10,176/mo`** so `3–5` direct shops stay cash-flow positive), and (3) redirect solo effort toward Growth direct shops or UAE/UK QBO discovery.
