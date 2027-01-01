# Raising Money, Cap-Table Dilution & When Not to Raise — Ledger Desk (`venture/docs/finance/raising.md`)

**Date:** `2027-01-01`  
**Owner:** Founder (`Who Decided: Me`, logged in [`venture/docs/decision-log.md`](../decision-log.md))  
**Computed Deterministically By Code:** [`venture/product/reports/financial-model.ts`](../../product/reports/financial-model.ts) (`simulateDefaultLedgerDeskRounds()`)

> **Important Legal & Tax Disclaimer (Nothing Signed in Step 49):**  
> This document is a **planning exercise from labelled `assumed` inputs**, not legal, securities, or tax advice. Equity instruments (SAFE, convertible note, priced preferred shares), option-pool mechanics, SECP foreign-investment filings, SBP share-remittance approvals, and cross-border holding structures (Pakistan Pvt Ltd vs. UAE/UK/US parent) differ by country and change frequently. **A qualified startup lawyer and Chartered Accountant must draft and review any real term sheet, option plan, or investment instrument before anything is signed.**

---

## 1. The Concrete Milestone Outside Money Would Buy (and By When)

Per our founder note recorded in [`step-49-the-financial-model/NOTES.md`](../../../step-49-the-financial-model/NOTES.md) **before** running dilution math:
- **Default Stance:** **Bootstrap** through Pakistan validation (`plan.md`).
- **The Only Milestone That Justifies Raising:** Executing **Stage 2 International Expansion** within **`18 months` post-freeze** once Pakistan proof clears — specifically buying four things internal Pakistan surplus (`~PKR 76k–282k/mo` in Year 1) cannot fund quickly enough:
  1. **UAE / UK QBO + VAT / HMRC Accrual KSoR Build:** Contracting qualified UAE & UK accountants (`human:expert`) to author and sign jurisdiction-specific VAT/accrual KSoR rules on top of our Step 45 `qbo` adapter.
  2. **Hired Backup ACCA & Operations Capacity:** Eliminating the single-reviewer bottleneck (`founders.md`) and staffing `ops_backup_delegate` + Backup ACCA #2/#3 ahead of multi-client practice and UAE/UK enterprise SLAs.
  3. **Formal Legal, Cross-Border Entity & Security Readiness:** Closing `REM-01` (lawyer-drafted cross-border MSA/DPA + UAE/UK entity structure if needed), external penetration test (`REM-02`), and CPA **SOC 2 Type I / II** audit fees (`REM-07`) required by larger UAE/UK buyers ([`gap-analysis.md`](../enterprise/gap-analysis.md)).
  4. **Target Proof Bar Bought by the `$250k` Round:** Reaching **`15–20` paying UAE/UK QBO SMEs (`~$35k–$50k` ARR) + `15+` live Pakistan ACCA practices (`~100+` closes/mo)** within `18` months to unlock a genuine Seed step-up.

---

## 2. Cap Table & Dilution Across Three Rounds (`assumed` Inputs)

### Starting Cap Table (`Pre-Round 1`, `measured` Today per [`founders.md`](../founders.md))
- **Founder:** `10,000,000` shares — **`100.00%`**
- **Domain Reviewer (Advisory):** `0` shares — **`0.00%`** *(unpaid advisory during Idea/freeze stage; any future equity/options require a qualified lawyer)*

### Assumed Round Parameters (All `assumed` Planning Inputs)
- **Round 1 (Pre-Seed):** `$1,500,000` pre-money valuation · `$250,000` raise · **`$1,750,000` post-money** · **`10%` pre-money option pool**
- **Round 2 (Seed):** `$6,000,000` pre-money valuation · `$1,000,000` raise · **`$7,000,000` post-money** · `0%` additional pool top-up *(sensitivity noted below)*
- **Round 3 (Series A):** `$20,000,000` pre-money valuation · `$4,000,000` raise · **`$24,000,000` post-money** · `0%` additional pool top-up

### 2A. Primary Model — Standard VC "Pre-Money Option Pool Shuffle" (`10%` Post-Money Target Carved From Pre-Money)

*(This is the standard term-sheet convention: investors require a `10.00%` unallocated option pool **after** the round closes, carved entirely out of the founder's pre-money stake.)*

| Holder | Pre-Round 1 Shares (%) | **Post-Round 1 Pre-Seed (`$1.75M` Post)** | **Post-Round 2 Seed (`$7.00M` Post)** | **Post-Round 3 Series A (`$24.00M` Post)** |
| --- | ---: | ---: | ---: | ---: |
| **Founder** | `10,000,000` (**`100.00%`**) | `10,000,000` (**`75.71%`**) | `10,000,000` (**`64.90%`**) | `10,000,000` (**`54.08%`**) |
| **Domain Reviewer (Advisory)** | `0` (`0.00%`) | `0` (`0.00%`) | `0` (`0.00%`) | `0` (`0.00%`) |
| **Option Pool (Future Hires)** | `0` (`0.00%`) | `1,320,755` (`10.00%`) | `1,320,755` (`8.57%`) | `1,320,755` (`7.14%`) |
| **Pre-Seed Investors (`$250k`)** | — | `1,886,792` (`14.29%`) | `1,886,792` (`12.24%`) | `1,886,792` (`10.20%`) |
| **Seed Investors (`$1.0M`)** | — | — | `2,201,258` (`14.29%`) | `2,201,258` (`11.90%`) |
| **Series A Investors (`$4.0M`)** | — | — | — | `3,081,761` (`16.67%`) |
| **TOTAL (`100.00%` Conserved)** | **`10,000,000` (`100.00%`)** | **`13,207,547` (`100.00%`)** | **`15,408,805` (`100.00%`)** | **`18,490,566` (`100.00%`)** |
| **Share Price (`USD`)** | — | `$0.1325` | `$0.4543` | `$1.2980` |
| **Founder Dilution (This Round / Cumulative)** | `0%` / `0%` | **`24.29%` / `24.29%`** | `10.82%` / `35.10%` | `10.82%` / **`45.92%`** |

### 2B. Sensitivity Check — `10%` of Pre-Money Before New Money (Pool Diluted Alongside Founder)

| Round | Total Shares Post | **Founder Ownership (`%`)** | Option Pool (`%`) | New Round Investor (`%`) | **Founder Round-1 / Cumulative Dilution** |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Round 1 (Pre-Seed `$1.75M` Post)** | `12,962,963` | **`77.14%`** | `8.57%` | `14.29%` | **`22.86%`** / `22.86%` |
| **Round 2 (Seed `$7.00M` Post)** | `15,123,457` | **`66.12%`** | `7.35%` | `14.29%` | `11.02%` / `33.88%` |
| **Round 3 (Series A `$24.00M` Post)** | `18,148,148` | **`55.10%`** | `6.12%` | `16.67%` | `11.02%` / `44.90%` |

*(Note: If Seed or Series A investors additionally require topping the option pool back up to `10%` pre-money in later rounds — common in practice — founder ownership after Series A drops further to roughly **`~50%–51%`**.)*

---

## 3. Where My `NOTES.md` Answer and the Numbers Disagree (Prompt 5 Reality Check)

In [`step-49-the-financial-model/NOTES.md`](../../../step-49-the-financial-model/NOTES.md), I set a **maximum acceptable Round 1 dilution of `15%–20%`** while specifying a `$250k` raise on `$1.5M` pre-money plus a `10%` pre-money option pool.

**The math disagrees plainly (`exceedsFounderMaxRound1Dilution: true` under BOTH conventions):**
- **Investor cash alone** takes `$250,000 / $1,750,000 = 14.29%` (which looked like it fit under `15%–20%`).
- **Adding the `10%` pre-money option pool** pushes real founder dilution in Round 1 to **`24.29%`** under the standard VC option-pool shuffle — and **`22.86%`** even under the founder-friendlier pre-money-percent convention.
- **Founder Phase 3 Q3 Resolution (`Who Decided: Me`, `2027-01-01`):**
  - **Chosen Resolution — Wait for Valuation Proof (`$2.25M–$2.5M` Pre-Money):** Do **not** shrink the option pool artificially below `10%` and do **not** give up `~24%` early. Instead, **stick with Bootstrap and fund the first `3–5` UAE/UK QBO SMEs out of operating surplus first**, taking outside capital **only** if real signed Stage-2 demand is provably blocked by upfront SOC 2 / legal / hired-ACCA capital AND traction supports a **`$2.25M–$2.5M` pre-money valuation**.
  - **Verified Code Proof (`simulateStage2ProofValuedRounds()`):** At **`$2,500,000` pre-money / `$250,000` raise (`$2.75M` post-money) + full `10.00%` post-money option pool**, investor share is `9.09%`, total Round 1 dilution is **`19.09%`** (`founderOwnershipPct = 80.91%`, **`exceedsFounderMaxRound1Dilution: false`**), fitting cleanly inside our `15%–20%` ceiling without starving the option pool.

---

## 4. Signs We Should NOT Raise (Hard Red Flags)

1. **The model reaches break-even inside our existing runway (`plan.md`):** In both `expected` (Month 6 break-even, lowest cash `PKR 196k`) and `fast` (Month 4 break-even, lowest cash `PKR 215k`), Ledger Desk becomes self-sustaining on its `PKR 250,000` reserve. Raising to cover Pakistan operating costs would trade permanent equity for cash we don't need.
2. **Money would only buy a bigger bill:** With **`0` cleared paying shops** and **`0` live `EXP-01..03` partner closes** today, outside money cannot fix unproven ACCA partner conversion (`Segment B`) or unmeasured Trigger 4 stopwatch review times (`<= 35 min`). Spending investor cash on ads before repeatability multiplies losses.
3. **Step 10's Road to Scale ([`market.md`](../market.md) §6) cannot carry VC returns on Pakistan micro-PKR pricing alone:** Reaching `$2.5M ARR` (`$10M` at `4×` ARR) at `PKR 3,500–7,500/mo` requires thousands of local shops and ~160 close-week accountants. **Never raise a `$6M–$20M` institutional path unless Stage 2 UAE/UK ARPU (`>= PKR 55,000/mo` / `~$200+/mo`) is proven with real paying customers first** — otherwise investors' return math forces growth the local market cannot carry.
4. **Control & legal friction outweigh speed:** Pakistan-entity foreign equity inflows require SECP/SBP compliance and legal counsel (`founding-across-borders.md`), or incorporating a foreign holding entity with cross-border tax implications — never take on that legal overhead for a small check that Services + `Practice Wholesale` revenue can replace.

---

## 5. Where a Qualified Adviser Is Required (Mandatory Pre-Signature Checklist)

- [ ] **Corporate & Securities Lawyer:** Entity structure (Pakistan SECP Pvt Ltd vs. UAE/UK/US holding company), SAFE / convertible / priced-equity instrument terms, liquidation preferences, board control, and option-pool vesting/cliff agreements.
- [ ] **Chartered Accountant / Cross-Border Tax Adviser:** SBP foreign-investment registration, share valuation / tax consequences of option grants, Pakistan permanent-establishment / CFC rules if a foreign entity is formed, and PSEB export-tax compliance.
- [ ] **Domain Reviewer Equity / Compensation Boundary (`founders.md`):** Formalize any paid per-close ACCA contract or future advisor equity separately through qualified counsel before any real investment or equity grant.
