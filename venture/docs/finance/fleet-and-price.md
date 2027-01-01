# Worker Fleet, Fleet Price (37.6) & Build-or-Rent Analysis (37.7) — Ledger Desk (`venture/docs/finance/fleet-and-price.md`)

**Date:** `2027-01-01`  
**Owner:** Founder (`Who Decided: Me`, logged in [`venture/docs/decision-log.md`](../decision-log.md))  
**Computed Deterministically By Code:** [`venture/product/reports/financial-model.ts`](../../product/reports/financial-model.ts) (`npm run report:financial-model`)  
**Working Currency & FX:** Pakistani Rupees (`PKR`), with USD converted at **`276 PKR / USD`** (`measured` reference rate from [`market.md`](../market.md) and [`contribution.ts`](../../product/reports/contribution.ts)).

> **Honest Provenance & `$0.00` Freeze Disclosure (`SUBMITTING.md` §4 — Updated `2027-01-01`):**  
> Ledger Desk currently operates under our active Step 15 cloud-deploy and live-spend freeze (**`1` cleared paying shop / `PKR 3,500` collected on `PILOT-01` Starter close** — redacted proof archived privately outside Git; **`$0.00` live cloud/LLM spend**, Segment B `n = 0`, and Trigger 4 ACCA quote/stopwatch logs still open). Every figure below is explicitly labelled **`measured`** (published vendor pricing or code-verified constants), **`synthetic`** (Step 36 Neon `dev` cohort), **`guessed`** (Step 13/18 ACCA review rate pending Trigger 4 stopwatch quote), or **`assumed`** (Step 49 planning assumptions). Zero real personal bank data, zero PII, and zero customer records appear in this file.

---

## 1. Ledger Desk's Worker Fleet (Lesson 37.6 — One Core, Seven Specialized Workers)

All seven workers below share **one Cloudflare Worker + Neon Postgres + DSoR/SSoR/KSoR core** (`venture/product/`), so fixed platform, compliance, and maintenance overhead is paid once for the whole fleet and spread across every active shop:

| # | Worker ID | Surface | Execution Runtime | Marginal Direct Cost / Shop (`PKR`) | Label |
| :-: | --- | :---: | --- | ---: | :---: |
| **1** | `monthly_close_worker` | Customer-facing | Cloudflare Workflow + Pi Durable DO + DSoR Port (`native-neon` / `qbo`) | `1,132.45` *(incl. `1,083.33` ACCA `32.5m` + `33.81` AI + `15.31` runtime)* | `guessed` *(ACCA)* / `synthetic` |
| **2** | `expense_intake_worker` | Customer-facing | Pi Durable DO + WhatsApp / Web / MCP + R2 receipts | `65.41` *(`52.10` AI + `13.31` runtime)* | `synthetic` |
| **3** | `books_qa_worker` | Customer-facing | `createMcpHandler` + MCP Apps + Pi Durable DO + pgvector | `6.47` *(`3.90` AI + `2.57` runtime)* | `synthetic` |
| **4** | `privacy_filter_container` | Customer-facing | Cloudflare Containers `standard-1` (Step 31 local PII filter) | `4.96` *(`5.83s × $0.00002056/s × calls`)* | `measured` *(rate)* / `synthetic` |
| **5** | `internal_support_triage` | Internal Ops (Step 46) | `org_ledger_desk_internal` DO + signed-link escalations | `0.00` *(absorbed in platform floor)* | `measured` |
| **6** | `internal_renewal_tracker` | Internal Ops (Step 46) | `org_ledger_desk_internal` DO + Monday Cron brief | `0.00` *(absorbed in platform floor)* | `measured` |
| **7** | `gtm_outreach_and_content_worker` | Internal GTM (Step 48) | `PlatformControlDO` daily `0 4 * * *` & Monday `0 3 * * 1` Crons (`pending_approval`) | `0.00` *(absorbed in platform floor)* | `measured` |
| **TOTAL** | **Full Fleet (Direct + Managed Close)** | **7 Workers on 1 Core** | **Single Cloudflare Worker + Neon Launch** | **`1,209.29`** *(or **`125.96`** on `Practice Wholesale` where partner ACCA signs)* | `guessed` / `synthetic` |

---

## 2. How Fixed Fleet Costs Spread With Volume (Lesson 37.6)

### Steady-State Monthly Fleet Fixed Overhead (`PKR 56,176.00 / mo`, Ex-Founder Cash Draw)

| Fixed Fleet Cost Line | Monthly Cost (`PKR`) | Label | Source / Basis |
| --- | ---: | :---: | --- |
| **Paid-Pilot Platform Floor (`$26/mo @ 276`)** | `7,176.00` | `measured` | CF Workers Paid `$5` + Neon Launch `$19` + Domain/Email `$2` ([`unit-economics.md`](../unit-economics.md) §1A) |
| **Compliance, Tools, FX & SECP/Tax-Adviser Allowance** | `15,000.00` | `assumed` | Step 49 Decision 1 (`founding-across-borders.md` allowance; subject to qualified CA review) |
| **Backup ACCA Retainer Reserve** | `25,000.00` | `assumed` | Step 49 Decision 1 (activates Month 4 or once `>= 10` closes/mo; removes single-reviewer cap) |
| **Solo-Founder Platform Maintenance (`6 hrs/mo @ PKR 1,500/hr`)** | `9,000.00` | `assumed` | Step 49 Decision 3 (explicit non-zero engineering upkeep for Pi Durable/DO/Neon upgrades) |
| **Total Steady-State Fleet Fixed Overhead** | **`56,176.00`** | `measured` + `assumed` | Spread across active shops below (`computeFleetUnitEconomics()`) |

### 2A. Direct Managed Close Fleet Curve (`Starter` `PKR 3,500` / `Growth` `PKR 5,000` — Ledger Desk ACCA Signs, `PKR 1,209.29` Direct Cost)

| Active Shops | Direct Cost / Shop (`PKR`) | Allocated Fixed / Shop (`PKR`) | Total Cost / Shop (`PKR`) | **50% Margin Price Floor (`PKR`)** | **70% Margin Price Floor (`PKR`)** | Honest Reading vs. Our Tiers |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1` | `1,209.29` | `56,176.00` | `57,385.29` | `114,770.58` | `191,284.30` | Pre-scale learning wedge only |
| `4` | `1,209.29` | `14,044.00` | `15,253.29` | `30,506.58` | `50,844.30` | Covers `$26/mo` hosting alone, **not** compliance + Backup ACCA reserve |
| `10` | `1,209.29` | `5,617.60` | `6,826.89` | `13,653.78` | `22,756.30` | Still underwater on full fleet overhead at PKR `3,500–5,000` |
| `25` | `1,209.29` | `2,247.04` | `3,456.33` | `6,912.66` | `11,521.10` | `Starter` (`3,500`) just breaks even on full fleet cost (`+PKR 43.67`); below 50% floor |
| `50` | `1,209.29` | `1,123.52` | `2,332.81` | **`4,665.62`** | `7,776.03` | **`Growth` (`PKR 5,000`) clears the full-loaded 50% fleet floor** |
| `100` | `1,209.29` | `561.76` | `1,771.05` | **`3,542.10`** | **`5,903.50`** | `Growth` clears ~65% full-loaded margin; `Starter` stays slightly below 50% floor |

### 2B. `Practice Wholesale` Fleet Curve (`PKR 1,750/close` — Partner ACCA Signs, `PKR 125.96` Direct Cost)

| Active Wholesale Closes | Direct Cost / Close (`PKR`) | Allocated Fixed / Close (`PKR`) | Total Cost / Close (`PKR`) | **50% Margin Price Floor (`PKR`)** | **70% Margin Price Floor (`PKR`)** | Honest Reading vs. `PKR 1,750` |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1` | `125.96` | `56,176.00` | `56,301.96` | `112,603.92` | `187,673.20` | Fixed overhead dominates |
| `4` | `125.96` | `14,044.00` | `14,169.96` | `28,339.92` | `47,233.20` | 1 pilot practice (2–4 clients) |
| `10` | `125.96` | `5,617.60` | `5,743.56` | `11,487.12` | `19,145.20` | 2 practices ramping |
| `25` | `125.96` | `2,247.04` | `2,373.00` | `4,746.00` | `7,910.00` | Approaching full-loaded break-even (`35` pure wholesale closes break even on `PKR 56,176`) |
| `50` | `125.96` | `1,123.52` | `1,249.48` | `2,498.96` | `4,164.93` | Positive net fleet surplus (`+PKR 500.52/close`) |
| `100` | `125.96` | `561.76` | `687.72` | **`1,375.44`** | `2,292.40` | **`PKR 1,750` clears full-loaded 50% margin (`60.7%` net fleet margin)** |

**Fleet Pricing Takeaway (37.6):** Keeping our full `PKR 56,176/mo` steady-state fleet overhead honest proves why **Karachi `Starter` (`PKR 3,500`) alone cannot carry Backup ACCA reserves, compliance, and founder upkeep below ~25–50 shops**. Combining **`Practice Wholesale` volume** (which strips out Ledger Desk's `PKR 1,083.33` ACCA direct cost) with **`Growth` (`PKR 5,000`)**, **Route 2 monthly practice recurring blocks**, and later **Stage 2 UAE/UK QBO SMEs (`~PKR 55,000/mo`)** is what makes the fleet profitable.

---

## 3. Build vs. Rent, With Our Own Numbers (Lesson 37.7)

Anchored directly to [`venture/docs/foundation-memo.md`](../foundation-memo.md) §2 and Step 49 Decision 3 (`computeBuildVsRentComparison()`):

### Inputs Compared (Every Line Labelled)

| Cost Component | **Build** (Own CF Workers + Pi Durable + Neon Core) | **Rent** (Claude Managed Agents / Hosted Runtime + Thin Auth/Neon Edge) | Label |
| --- | ---: | ---: | :---: |
| **Fixed Platform Floor** | `PKR 7,176.00 / mo` (`$26/mo` CF Workers Paid + Neon Launch + Domain) | `PKR 7,176.00 / mo` *(still required for Better Auth, Neon RLS, WhatsApp, DSoR & MCP Apps per `foundation-memo.md` §1)* | `measured` |
| **Solo-Founder Monthly Maintenance** | **`6 hrs/mo × PKR 1,500/hr = PKR 9,000.00 / mo`** *(Pi Durable SQLite, alarms, DO/Workflow upkeep)* | **`2 hrs/mo × PKR 1,500/hr = PKR 3,000.00 / mo`** *(thin auth/MCP glue; Anthropic hosts runtime)* | `assumed` |
| **Total Monthly Fixed Cost** | **`PKR 16,176.00 / mo`** | **`PKR 10,176.00 / mo`** *(Rent saves `PKR 6,000/mo` in fixed upkeep)* | `measured` + `assumed` |
| **Variable AI + Runtime / Active Shop** | **`PKR 125.96 / shop-mo`** (`89.81` Paid-Tier `gemini-3.5-flash-lite` + `31.19` CF/Neon + `4.96` Step 31 Container) | **`PKR 356.58 / shop-mo`** (Claude-only `80%` Haiku 4.5 / `20%` Sonnet 4.5 blend `312.98` + Managed Agents `0.5h @ $0.08/h = 11.04` + edge/Container glue `32.56`) | `estimated` / `assumed` |

### Volume Crossover Table (`computeBuildVsRentComparison`)

| Active Shops | **Build Monthly (`PKR`)** | **Rent Monthly (`PKR`)** | Build − Rent (`PKR`) | Cheaper on Paper |
| ---: | ---: | ---: | ---: | :---: |
| `1` | `16,301.96` | `10,532.58` | `+5,769.38` | **Rent** |
| `4` | `16,679.84` | `11,602.32` | `+5,077.52` | **Rent** |
| `10` | `17,435.60` | `13,741.80` | `+3,693.80` | **Rent** |
| `25` | `19,325.00` | `19,090.50` | `+234.50` | **Rent** |
| **`27` *(Crossover)*** | **`19,576.92`** | **`19,803.66`** | **`−226.74`** | **Build wins (`>= 27` shops)** |
| `50` | `22,474.00` | `28,005.00` | **`−5,531.00`** | **Build** |
| `100` | `28,772.00` | `45,834.00` | **`−17,062.00`** | **Build** |
| `250` | `47,666.00` | `99,321.00` | **`−51,655.00`** | **Build** |

**Exact Crossover Formula:** $\lceil (16{,}176 - 10{,}176) / (356.58 - 125.96) \rceil = \lceil 6{,}000 / 230.62 \rceil = \mathbf{27\text{ active shops}}$.

### Honest Sensitivity Counter-Case (`claude-haiku-5-5` Drop Noted in `foundation-memo.md` §2)
- If a hosted Claude Managed Agents deployment ran almost exclusively on `claude-haiku-5-5` (`$0.10/$0.50` per 1M tokens) with minimal Sonnet escalation, Rent's variable cost per shop could fall near `PKR 105–130/shop`, eliminating Build's variable-cost advantage and making Rent cheaper purely on monthly maintenance hours across small volumes (`< 100` shops).

### Decision (`Who Decided: Me`): **Keep Build (Cloudflare Workers + Pi Durable + Neon Core)**
1. **Already built and CI-tested (sunk cost):** Our entire 7-worker fleet, DSoR port (`native-neon` + `qbo`), Forced RLS, MCP Apps, and Step 46/48 control plane already pass full Vitest contract + Workers suites at `$0.00`. Rewriting Face 1 onto a rented runtime today would *add* migration weeks rather than save maintenance hours.
2. **Crosses `27` active closes inside Year 1:** Under `expected` (Month 7: `27` closes) and `fast` (Month 5: `29` closes), Build crosses into net monthly savings inside Year 1 while retaining **multi-provider model freedom** (Gemini Flash-Lite, open-weight Workers AI Qwen, or Claude via one config line) and **zero vendor harness lock-in**.
3. **Explicit Reversal Trigger (Carried From [`foundation-memo.md`](../foundation-memo.md) §3):** If Pi Durable upgrades, alarm/hibernation bugs, or one-way SQLite migrations consume **`> 12 hrs/mo` (`> 3 hrs/wk`)** for two consecutive months while active closes stay `< 27`, re-evaluate moving Face 1 execution to **Claude Managed Agents** while keeping our auth/Neon/DSoR/MCP core on Cloudflare.
