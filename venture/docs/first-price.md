# First Price & Unit Economics — Ledger Desk (`venture/docs/first-price.md`)

**Status:** Locked (Version 1.0 — Post-Step 13.5 Buyer & Investor Stress-Test; Computed from `venture/toolkit/cost-model/model.ts` on `2026-12-16`)  
**Unit of Sale (Result):** One signed, cash-basis **Monthly Close Pack** per shop per month, delivered within 3 business days of month-end under `venture/docs/review-contract.md` (categorized ledger, matched supplier/receipt summary, monthly cash-basis management P&L, Exception Summary, tax-adviser schedules, and rough owner-provided closing-stock memo; FBR tax filing, SKU accrual COGS, and audited *udhaar* schedules excluded from base scope).  
**Working Currency:** Pakistani Rupees (`PKR`), converting USD API and runtime costs at one explicit dated rate (`usdToPkr = 276`, dated `2026-12-16`, from `venture/docs/market.md`).

---

## 1. First Price per Result & How We Set It

> **First Founding-Pilot Price:** **PKR 3,500 / Monthly Close Pack** (`~$12.68 USD / month` at `276 PKR/USD`) — **time-boxed to the first 1–2 shops for up to 3 months** before reviewing standard pricing toward `PKR 5,000+/month`  
> **Provenance Label:** **`guessed`** *(unvalidated founding-pilot hypothesis — NOT quoted by any interviewee)*

### What Our Step 12 Interviewees Actually Spend Today (Interview IDs)
Our Step 12 discovery sample (`n = 2` independent shop owners + `1` excluded supplementary micro-seller context — labeled **Early Directional Evidence** below the 5-interview floor in `venture/evidence/interviews/synthesis-1.md`) gave **zero quoted monthly bookkeeping fees**:
- **`INT-01`** *(Persona 1B, 5–6 paid staff fragrance/attar/cosmetics retail shop):* Reported that managing and comparing records is *"frequently a headache,"* yet currently handles comparison *"internally anyway"* (`PKR 0/month` external bookkeeping software/service quoted), is *"strongly focused on cutting and minimizing expenses as much as possible,"* and showed only *"mild interest rather than a willingness-to-pay commitment."* Annual FBR tax-filing spend was unasked.
- **`INT-02`** *(Persona 1A size band, 2–5 staff adjacent B2B/wholesale fragrance-oil & packaging supplier):* Explicitly confirmed **`PKR 0/month`** in accounting or inventory software spend—relying on a physical notebook and personal experience—while noting *"calculating exact profit is difficult"* across incomplete expenses, open customer credit (*udhaar*), and remaining stock. Annual FBR tax-filing spend was unasked.
- **`INT-00`** *(Excluded supplementary family context — solo/home-scale micro seller, 0 paid staff):* Excluded from independent demand counts; confirmed small volume makes paid monthly bookkeeping unaffordable even though WhatsApp record-keeping *"feels like a headache at times."*
- **Secondary public market benchmarks (from `venture/docs/market.md`, unquoted by our interviewees):** Free khata apps (DigiKhata / Udhaar Book / CreditBook) cost **`PKR 0/month`**; Befiler SME monthly bookkeeping/sales-tax retainers start around **`PKR 5,000/month`**; structured part-time Karachi bookkeepers run **`PKR 20,000–35,000/month`** (all external benchmarks, not yet quoted by our interviewees).

### Why the Founder Set PKR 3,500 / Month (vs. PKR 0, PKR 2,500, PKR 5,000, and `market.md`'s PKR 7,500 Floor)
1. **Unit-cost safety buffer:** Against our **`PKR 1,213.94`** base direct cost per close, `PKR 3,500/month` generates **`PKR 2,286.06`** in Contribution I (`65.3%` margin). Even if human reviewer time doubles to **50 minutes/close** (`PKR 2,047.27` total direct cost), Contribution I remains solidly positive at **`+PKR 1,452.73/close` (`41.5%` margin)**.
2. **Grounded in Step 12's `PKR 0/month` and expense-cutting reality:** Because both independent operators (`INT-01`, `INT-02`) operate at `PKR 0/month` and `INT-01` actively minimizes monthly overhead, pricing at **`PKR 3,500/month` (`~PKR 115/day`)**—below Befiler's `PKR 5,000/month` entry retainer and below our earlier unvalidated `market.md` `PKR 7,500/month` floor—sets a low enough founding-pilot threshold that catching even a single missing settlement, duplicate supplier bill, or unlogged expense pays for the monthly fee, while keeping *udhaar* tracking (`INT-02`) strictly outside Day 1 scope as a potential paid add-on later.
3. **Honest tension with `market.md`:** Lowering the Karachi founding-pilot price from `PKR 7,500/month` to `PKR 3,500/month` cuts our Karachi beachhead SOM revenue in half (25 shops × `PKR 3,500` × 12 = `PKR 1.05M/yr`, `~$3.8K/yr`)—reinforcing our Step 10 decision that Karachi is strictly a fast **10–15 shop proof wedge** (proving extraction, `<35 min` review, and real payment) before expanding into higher-ARPU UAE/UK SMEs, not a standalone venture-scale market.

---

## 2. Contribution I for One Customer for One Month

Computed directly by `calculateMonthlyCloseEconomics` in `venture/toolkit/cost-model/model.ts`:

| Line Item | Base Case (`PKR 3,500` Founding Pilot) | Current DIY Baseline (`PKR 0` — `INT-01`/`INT-02`) | Share of Direct Cost | Provenance |
| --- | ---: | ---: | ---: | --- |
| **Revenue (1 signed Monthly Close Pack)** | **PKR 3,500.00** | **PKR 0.00** | — | `guessed` (`PKR 3,500`) / `quoted` (`PKR 0`) |
| Plain deterministic code *(150 repeat rules + 34 tie-outs + 1 pack build)* | PKR 0.00 | PKR 0.00 | 0.0% | `measured` (`0` tokens) / `guessed` vol |
| AI — Receipt, supplier bill & screenshot extraction (`150` × Haiku 4.5) | PKR 146.97 | PKR 146.97 | 12.1% | `guessed` vol/tokens · `measured` price |
| AI — Novel transaction categorization (`150` × Haiku 4.5) | PKR 55.89 | PKR 55.89 | 4.6% | `guessed` vol/tokens · `measured` price |
| AI — Messy-PDF extraction fallback (`1` × Haiku 4.5) | PKR 4.97 | PKR 4.97 | 0.4% | `guessed` vol/tokens · `measured` price |
| AI — Exception triage & WhatsApp follow-up (`20` × Sonnet 4.5) | PKR 66.24 | PKR 66.24 | 5.5% | `guessed` vol/tokens · `measured` price |
| AI — Close Pack handover narrative (`1` × Sonnet 4.5) | PKR 9.94 | PKR 9.94 | 0.8% | `guessed` tokens · `measured` vol/price |
| **Subtotal — AI Model Calls (`$1.029 × 276`)** | **PKR 284.00** | **PKR 284.00** | **23.4%** | Mixed (`guessed` usage / `measured` rates) |
| **Subtotal — Runtime & Infra (`$0.35 × 276`)** | **PKR 96.60** | **PKR 96.60** | **8.0%** | `guessed` (`$0.35`) / `measured` FX |
| **Subtotal — Human Domain Reviewer (`25 min @ PKR 2,000/hr`)** | **PKR 833.33** | **PKR 833.33** | **68.6%** | `guessed` (unquoted advisory stage) |
| **Total Direct Cost per Close** | **PKR 1,213.94** | **PKR 1,213.94** | **100.0%** | — |
| **Contribution I (Revenue − Direct Cost)** | **+PKR 2,286.06** | **−PKR 1,213.94** | — | — |
| **Contribution I Margin %** | **65.3%** | **`null` (negative)** | — | — |

*(Fixed costs—such as the founder's own engineering time, Neon/Cloudflare fixed plan minimums, legal drafting of the reviewer contract, and marketing—are excluded from Contribution I by definition and must be covered by total Contribution I across paying shops.)*

---

## 3. Complete Assumption Register (Every Input Labelled)

Because Step 6 was tested out in Step 00, there is no prior Step 6 eval token report; every operational volume, token count, runtime cost, and human review parameter starts honestly labelled **`guessed`** and will be swapped for **`measured`** telemetry in Steps 16, 18, and 36.

| Assumption | Value | Label | Source / Basis |
| --- | --- | --- | --- |
| `PRICES.dateRead` | `2026-12-16` | `measured` | Exact date official API pricing & FX rate were read |
| `claude-haiku-4-5` input / output rate | `$1.00` / `$5.00` per 1M tokens | `measured` | Official Anthropic API pricing (`2026-12-16`, standard non-cached) |
| `claude-sonnet-4-5` input / output rate | `$3.00` / `$15.00` per 1M tokens | `measured` | Official Anthropic API pricing (`2026-12-16`, standard non-cached) |
| `usdToPkr` FX rate | `276` PKR / USD | `measured` | Reference interbank rate recorded in `venture/docs/market.md` (`2026-12-16`) |
| Current ongoing bookkeeping spend (`INT-01`, `INT-02`) | `PKR 0 / month` | `quoted` | Recorded in `INT-01.md` (internal handling) and `INT-02.md` (`Rs. 0/month` software, physical notebook) |
| `pricePerClosePkr` (founding-pilot target) | `PKR 3,500 / month` | `guessed` | Founder Step 13 hypothesis; unvalidated behaviorally |
| Repeat-rule categorization volume (plain code) | `150 lines / mo` (`0` tokens) | `guessed` | 50% of 300 monthly lines handled deterministically |
| Statement & daily till tie-outs (plain code) | `34 files/logs / mo` (`0` tokens) | `guessed` | 2 bank/wallet PDFs + 2 POS/COD files + 30 daily till totals |
| Close Pack P&L arithmetic & PDF build (plain code) | `1 pack / mo` (`0` tokens) | `measured` | Fixed by definition of 1 Monthly Close Pack |
| Receipt/bill/screenshot extraction (`Haiku 4.5`) | `150 items` · `1,800` in / `350` out | `guessed` | ~5 items/day; vision + JSON extraction estimate |
| Novel transaction categorization (`Haiku 4.5`) | `150 lines` · `600` in / `150` out | `guessed` | 50% of 300 monthly lines needing KSoR classification |
| Messy-PDF extraction fallback (`Haiku 4.5`) | `1 call` · `8,000` in / `2,000` out | `guessed` | 1 non-standard statement PDF fallback per month |
| Exception triage & WhatsApp follow-up (`Sonnet 4.5`) | `20 items` · `2,000` in / `400` out | `guessed` | Flagged missing receipts, mixed slips, variances, >Rs. 25k checks |
| Close Pack handover narrative (`Sonnet 4.5`) | `1 pack` (`measured` vol) · `6,000` in / `1,200` out (`guessed` tokens) | `guessed` | 1 executive + tax-adviser summary citing code-computed totals |
| `runtimeUsd` (Cloudflare + R2 + Neon + WhatsApp API) | `$0.35 / shop-month` | `guessed` | Marginal per-shop variable infrastructure estimate |
| `reviewMinutes` (Domain Reviewer time) | `25 min / close` | `guessed` | Midpoint between `founders.md` 15–20 min plan and 35–45 min upper cap |
| `reviewerHourlyRatePkr` (`human:expert`, ACCA/CA finalist) | `PKR 2,000 / hour` | `guessed` | Unquoted close-week burst freelance rate estimate (`founders.md` is unpaid advisory in Steps 8–15) |

---

## 4. Sensitivity Table (`0.5×` Half vs. `2×` Double at PKR 3,500 / Close)

Computed by `runSingleVariableSensitivity` in `venture/toolkit/cost-model/model.ts`, holding every other assumption constant and sorted from largest to smallest Contribution I swing:

| Assumption Tested (Label) | Base Value | Direct Cost (`0.5×` → `2×`) | Contribution I @ `0.5×` (Margin) | Base Contribution I | Contribution I @ `2×` (Margin) | Total Swing (`0.5×` ↔ `2×`) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| **`pricePerClosePkr`** (`guessed`) | `PKR 3,500` | `1,213.94` → `1,213.94` | PKR 536.06 (`30.6%`) | PKR 2,286.06 | PKR 5,786.06 (`82.7%`) | **PKR 5,250.00** |
| **`reviewMinutes`** (`guessed`) | `25 min` | `797.27` → `2,047.27` | PKR 2,702.73 (`77.2%`) | PKR 2,286.06 | PKR 1,452.73 (`41.5%`) | **PKR 1,250.00** |
| **`reviewerHourlyRatePkr`** (`guessed`) | `PKR 2,000/hr` | `797.27` → `2,047.27` | PKR 2,702.73 (`77.2%`) | PKR 2,286.06 | PKR 1,452.73 (`41.5%`) | **PKR 1,250.00** |
| **`usdToPkr`** (`measured`) | `276 PKR/USD` | `1,023.64` → `1,594.54` | PKR 2,476.36 (`70.8%`) | PKR 2,286.06 | PKR 1,905.46 (`54.4%`) | **PKR 570.91** |
| **`allAiTokens`** (`guessed`) | All 5 AI tasks | `1,071.94` → `1,497.94` | PKR 2,428.06 (`69.4%`) | PKR 2,286.06 | PKR 2,002.06 (`57.2%`) | **PKR 426.01** |
| `taskVolume:receipt_extraction` (`guessed`) | `150 receipts` | `1,140.45` → `1,360.91` | PKR 2,359.55 (`67.4%`) | PKR 2,286.06 | PKR 2,139.09 (`61.1%`) | PKR 220.45 |
| `runtimeUsd` (`guessed`) | `$0.35 / mo` | `1,165.64` → `1,310.54` | PKR 2,334.36 (`66.7%`) | PKR 2,286.06 | PKR 2,189.46 (`62.6%`) | PKR 144.90 |
| `taskVolume:exception_triage` (`guessed`) | `20 exceptions` | `1,180.82` → `1,280.18` | PKR 2,319.18 (`66.3%`) | PKR 2,286.06 | PKR 2,219.82 (`63.4%`) | PKR 99.36 |
| `taskVolume:novel_categorization` (`guessed`) | `150 lines` | `1,185.99` → `1,269.83` | PKR 2,314.01 (`66.1%`) | PKR 2,286.06 | PKR 2,230.17 (`63.7%`) | PKR 83.84 |
| `taskVolume:close_pack_narrative` (`measured` vol) | `1 pack` | `1,208.97` → `1,223.87` | PKR 2,291.03 (`65.5%`) | PKR 2,286.06 | PKR 2,276.13 (`65.0%`) | PKR 14.90 |
| `taskVolume:messy_pdf_fallback` (`guessed`) | `1 call` | `1,211.45` → `1,218.91` | PKR 2,288.55 (`65.4%`) | PKR 2,286.06 | PKR 2,281.09 (`65.2%`) | PKR 7.45 |

### Compound Stress Warning (What Breaks PKR 3,500)
Single-variable changes all stay positive at `PKR 3,500`, **but two realistic simultaneous misses turn Contribution I razor-thin or negative:**
- If a messy early shop takes **50 minutes** of reviewer time **AND** the ACCA/CA finalist requires **PKR 3,000/hr** (`PKR 2,500` review cost) + **`PKR 380.60`** AI/runtime = **`PKR 2,880.60` direct cost** (leaving only `PKR 619` contribution—or **negative** if we also had to discount to `PKR 2,500`).
- If we have to cut price to **`PKR 1,750` (`0.5×`)** to overcome `INT-01`'s expense-cutting reflex while review hits **50 minutes** (`PKR 2,047.27`), Contribution I flips **negative (`−PKR 297.27/month`)**.

---

## 5. The Line That Matters Most — and How We Will Test It

1. **Cost line that matters most: Human Domain Reviewer cost (`reviewMinutes × reviewerHourlyRatePkr`, `68.6%` of direct cost; `PKR 1,250.00` single-variable swing)**
   - **Why it dominates:** Cutting AI tokens in half saves only `PKR 142/month`; cutting review time in half saves `PKR 417/month`—and doubling review time adds `+PKR 833/month`. Worse, in Step 12 (`INT-01`, `INT-02`), messy paper notebooks and incomplete expenses mean uncleaned client inputs are the #1 threat to blowing past 25 minutes per close.
   - **How we will test it before Step 26:**
     1. Run a **timed dry-run close** on 1 synthetic/redacted shop month with our ACCA/CA finalist Domain Reviewer (stopwatch on `review-contract.md` §§1–2) to replace `25 min` (`guessed`) with a **`measured`** minute count.
     2. Agree on a written **per-close or hourly paid pilot rate** (before Step 26, per `founders.md` §3) to replace `PKR 2,000/hr` (`guessed`) with a **`quoted`/`measured`** number.

2. **Revenue / demand line that matters most overall: Willingness to pay `PKR 3,500/month` vs. `PKR 0/month` (`PKR 5,250.00` swing; Rank 1)**
   - **Why it dominates:** At `PKR 0/month` (`INT-01`, `INT-02`), every close loses **`−PKR 1,213.94`**. No AI optimization can save a product buyers refuse to pay for.
   - **Exact question to ask in our next shop-owner interview / Step 14 prototype walkthrough:**
     > *"Show me the last month-end tally you did—how many hours did it take, what exact rupee leak or missing payout did you find (or suspect), and if we take one redacted month of your bank statements and paper bills this week and hand back this exact Monthly Close Pack (knowing we do NOT file FBR taxes or track bottle-by-bottle SKU stock), would you commit in writing to pay **PKR 3,500/month**—or what exact number would make you walk away?"*
   - **Behavioral pass bar (linked to `problem.md` Rank 1):** A polite *"Rs. 3,500 sounds reasonable"* does **not** count. Passing requires the owner to hand over **1 redacted month of real records** for a priced test walkthrough knowing FBR filing and SKU-level COGS are excluded.

---

## 6. Step 13.5 Co-Founder Stress-Test & Founding-Pilot Guardrails (Option A)

During Step 13.5, we stress-tested `PKR 3,500/month` from two angles: (1) a skeptical 6-staff Karachi shop owner pushing back with a `PKR 0/month` internal baseline, expense-cutting reflex, Month-2 cancellation risk, and personal-diary boundaries; and (2) an investor attacking the `68.6%` unquoted human-review share (`25 min @ PKR 2,000/hr`) where a messy close + higher hourly rate + `review-contract.md §4` re-review could compress Contribution I to `PKR 619/month`.

**Founder's Decision (Option A — logged in `venture/docs/decision-log.md`):** Keep **`PKR 3,500/month`** (`guessed`) strictly as a **time-boxed Founding Pilot price** (first **1–2 shops**, matching `founders.md`'s intake cap, for **3 months max** before reviewing standard pricing toward `PKR 5,000+/month`), protected by three hard guardrails:
1. **Flat per-close reviewer fee cap (`≤ PKR 1,000–1,200 / close`, target `guessed`):** Anchor the paid ACCA/CA finalist agreement (before Step 26) on a flat per-close fee plus a bounded Month-1 onboarding check rather than open-ended close-week hourly billing—capping direct cost at `≤ PKR 1,580.60/close` (`PKR 1,200` review + `PKR 380.60` AI/runtime) and protecting **`≥ +PKR 1,919.40/close` (`54.8%` margin)** even if a close needs re-review.
2. **Complete business-account intake (no partial-diary closes):** Personal non-business expenses stay strictly private, **provided** all business cash, supplier payouts, and till movements tied to the shop are shared—preserving full compliance with KSoR Rules 10 and 11 (continuous statements, Suspense disclosure, till variance thresholds) rather than issuing a misleading "clean" pack from half-recorded cash runs.
3. **Explicit kill / re-price trigger:** If timed dry-run or pilot closes exceed **35 review minutes/close**, or if Step 14 buyer tests show zero behavioral commitment at `PKR 3,500/month`, re-price or tighten intake scope before building full automation.

