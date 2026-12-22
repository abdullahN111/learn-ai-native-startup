# Step 18 Cost Report — 50 Synthetic Jobs on Neon Dev (`venture/product/docs/cost-report.md`)

**Date:** `2026-12-22`  
**Run ID:** `bench50-mxz2h416` (`2026-12-22T19:00:08Z`)  
**Script:** [`../scripts/run-50-jobs-dev.ts`](../scripts/run-50-jobs-dev.ts) (`npm run bench:50`)  
**Target:** Live **Neon Postgres `dev` branch** via `NativeNeonLedgerAdapter` (`SET LOCAL ROLE ledger_desk_app` `NOBYPASSRLS` + Forced RLS + append-only `dsor_audit_decisions`), paired with local Cloudflare Workers/DO timings from `test/step18-durable-worker.test.ts` and Step 16 measured `gemini-3.5-flash-lite` token counts (`eval-YFz-2026-12-21T19:11:41`).  
**Data & Privacy Rail:** 100% synthetic tenants (`org_synth_alpha`, `org_synth_beta`). Zero PII, zero real `PILOT-01` data, zero production deploys, zero live LLM API rate-limit stalls.

---

## 1. Provenance Labels & Published Pricing Used

Every number in this report carries one explicit label:
- **`measured`** — directly timed on our live Neon `dev` branch / local Cloudflare `workerd` DO tests, directly counted in Step 16's live Promptfoo eval (`eval-YFz-2026-12-21T19:11:41`), or read from official published pricing pages on `2026-12-22`.
- **`estimated`** — calculated by multiplying measured or scaled token volumes by Paid-Tier published rates, or marginal per-job Cloudflare/Neon infra rates.
- **`guessed`** — operational human-review or unmeasured volume assumptions carried from Step 13 (`venture/toolkit/cost-model/model.ts`) until `PILOT-01` Trigger 4 clears.

| Rate / Reference | Value | Label | Source |
| --- | ---: | --- | --- |
| Working FX rate (`USD → PKR`) | `276 PKR / USD` | `measured` | `venture/docs/market.md` & `venture/toolkit/cost-model/model.ts` |
| `gemini-3.5-flash-lite` Paid Tier (Input / Output per 1M) | `$0.30` / `$2.50` | `measured` | Official Google AI Paid Tier pricing (`2026-12-22`; `Used to improve our products: No`) |
| Step 13 `claude-haiku-4-5` (Input / Output per 1M) | `$1.00` / `$5.00` | `measured` | `venture/toolkit/cost-model/model.ts` (`2026-12-16`) |
| Step 13 `claude-sonnet-4-5` (Input / Output per 1M) | `$3.00` / `$15.00` | `measured` | `venture/toolkit/cost-model/model.ts` (`2026-12-16`) |
| Cloudflare Durable Object idle hibernation (human wait) | `$0.00 / hr` | `measured` | Official Cloudflare DO pricing (`onWake` alarm hibernation restored in Step 18) |

---

## 2. 50 Synthetic Jobs Breakdown (by Kind of Work)

All **50 jobs** ran end-to-end against our live Neon `dev` branch (5-way concurrency, `0` errors, total wall-clock **`107.89 s`** `measured`):

| Kind of Work | Jobs | Neon Dev Latency Avg / p95 (`measured`) | Local DO Latency (`measured`) | Tokens / Job (In / Out) | Token Label | AI Cost / Job (`estimated`) | Runtime / Job (`estimated`) | Total / Job (`estimated`) | 50-Job Subtotal (`estimated`) |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| **`record_expense` — Receipt + R2 + DSoR** | `15` | `6,897 ms` / `7,948 ms` | `1,016 ms` | `1,628` / `240` | `estimated` | `$0.001088` (`PKR 0.300`) | `$0.000800` (`PKR 0.221`) | `$0.001888` (**`PKR 0.521`**) | `$0.028326` (**`PKR 7.82`**) |
| **`record_expense` — Petty Cash / Rule 07 / Edge** | `10` | `7,939 ms` / `8,943 ms` | `983 ms` | `1,495` / `195` | `estimated` | `$0.000936` (`PKR 0.258`) | `$0.000500` (`PKR 0.138`) | `$0.001436` (**`PKR 0.396`**) | `$0.014360` (**`PKR 3.96`**) |
| **`ask_books` — Grounded Q&A + Refusal Rails** | `10` | `4,495 ms` / `5,165 ms` | `1,311 ms` | `1,227` / `200` | `measured` *(Step 16)* | `$0.000868` (`PKR 0.240`) | `$0.000400` (`PKR 0.110`) | `$0.001268` (**`PKR 0.350`**) | `$0.012681` (**`PKR 3.50`**) |
| **`start_close` — Tie-Out, Dedup & KSoR Checks** | `10` | `22,328 ms` / `24,554 ms` | `317–638 ms` | `1,841` / `320` | `estimated` | `$0.001352` (`PKR 0.373`) | `$0.002500` (`PKR 0.690`) | `$0.003852` (**`PKR 1.063`**) | `$0.038523` (**`PKR 10.63`**) |
| **`approve_or_reject_close` — Signed ACCA Gate** | `5` | `8,859 ms` / `10,375 ms` | `410 ms` | `0` / `0` | `measured` *(pure code)* | `$0.000000` (`PKR 0.000`) | `$0.000300` (`PKR 0.083`) | `$0.000300` (**`PKR 0.083`**) | `$0.001500` (**`PKR 0.41`**) |
| **TOTAL / AVERAGE (50 Synthetic Jobs)** | **`50`** | **`107.89 s` wall** | **`0.3–1.6 s`** | `65,240` / `10,750` | Mixed | **`$0.047890` (`PKR 13.22`)** | **`$0.047500` (`PKR 13.11`)** | **`$0.001908` (`PKR 0.527/job`)** | **`$0.095390` (`PKR 26.33`)** |

*(Note: During the 15 `record_expense` jobs, the live Neon `dev` branch duplicate detector also caught prior synthetic rows from an earlier interrupted run via `findDuplicateReceipt` — confirming real cross-request Postgres persistence under `ledger_desk_app` Forced RLS.)*

---

## 3. Full Shop-Month Comparison vs. Step 13 Cost Model (`venture/toolkit/cost-model/`)

Scaling our Step 18 measured architecture (`gemini-3.5-flash-lite` economy default + deterministic TS dedup/tie-out/signed-link approvals + `$0` idle DO hibernation) onto **one complete Monthly Close Pack** and comparing line-by-line with [`venture/toolkit/cost-model/model.ts`](../../toolkit/cost-model/model.ts):

| Cost Line (1 Shop-Month) | Step 13 Baseline (`haiku-4-5` + `sonnet-4-5`, 300 rows) | Step 18 Updated (`gemini-3.5-flash-lite`, 300 rows) | Step 18 at Month-1 Scale (`PILOT-01` 42 active rows) | Delta vs. Step 13 (300 rows) | Label |
| --- | ---: | ---: | ---: | ---: | --- |
| Plain deterministic code (repeat rules, tie-out, dedup, signed approvals, pack build) | `PKR 0.00` | `PKR 0.00` | `PKR 0.00` | `0.0%` | `measured` (`0` tokens) |
| AI — Receipt extraction (`150` / `35` items) | `PKR 146.97` | `PKR 45.05` | `PKR 10.51` | **`-69.3%`** | `estimated` (Step 16/18 rates) |
| AI — Novel categorization (`150` / `25` rows) | `PKR 55.89` | `PKR 22.98` | `PKR 3.83` | **`-58.9%`** | `estimated` |
| AI — Messy-PDF fallback (`1` call) | `PKR 4.97` | `PKR 2.04` | `PKR 2.04` | **`-58.9%`** | `estimated` |
| AI — Exception triage & WhatsApp follow-up (`20` / `5` items) | `PKR 66.24` | `PKR 16.56` | `PKR 4.14` | **`-75.0%`** | `estimated` |
| AI — Close Pack narrative (`1` call) + `10` `ask_books` Q&A | `PKR 9.94` *(no Q&A)* | `PKR 3.73` | `PKR 3.73` | **`-62.5%`** | `measured` (`ask_books`) / `estimated` |
| **Subtotal — AI Model Calls** | **`PKR 284.00`** | **`PKR 90.36`** | **`PKR 24.25`** | **`-68.2%` (`-PKR 193.64`)** | Mixed |
| **Subtotal — Runtime & Infra** (CF Workers/DO/R2 + Neon) | **`PKR 96.60`** (`$0.35` `guessed`) | **`PKR 41.40`** (`$0.15` `estimated`) | **`PKR 20.70`** (`$0.075` `estimated`) | **`-57.1%` (`-PKR 55.20`)** | `estimated` |
| **Subtotal — Human ACCA Review** (`25 min @ PKR 2,000/hr`) | **`PKR 833.33`** (`guessed`) | **`PKR 833.33`** (`guessed`) | **`PKR 833.33`** (`guessed`) | `0.0%` *(Trigger 4 pending)* | `guessed` |
| **Total Direct Cost per Close** | **`PKR 1,213.94`** | **`PKR 965.09`** | **`PKR 878.28`** | **`-20.5%` (`-PKR 248.85`)** | Mixed |
| **Contribution I @ `PKR 3,500` Founding Pilot** | **`+PKR 2,286.06` (`65.3%`)** | **`+PKR 2,534.91` (`72.4%`)** | **`+PKR 2,621.72` (`74.9%`)** | **`+PKR 248.85` (`+7.1 pts`)** | Mixed |

---

## 4. Every Difference Explained

1. **AI Model Cost Dropped `-68.2%` (`PKR 284.00` → `PKR 90.36` at 300 rows; `PKR 24.25` at Month-1 scale):**
   - Step 13 priced every routine call on `claude-haiku-4-5` (`$1.00/$5.00`) and every exception/narrative on `claude-sonnet-4-5` (`$3.00/$15.00`).
   - Step 16 Promptfoo proved **`gemini-3.5-flash-lite`** (`$0.30/$2.50` Paid Tier) beat `gemini-3-flash-preview` on accuracy and unit cost (`1,227` in / `200` out = `PKR 0.24/query` `measured`). Moving deterministic dedup, Rule 07/08/10/11/20 controls, and signed approval verification into plain TypeScript (`src/dsor/` + `src/tools/`, `0` tokens `measured`) keeps AI calls small and cheap.
2. **Runtime Cost Dropped `-57.1%` (`$0.35` → `$0.15` estimated at 300 rows; `$0.075` at Month-1 scale):**
   - Restoring `onWake` alarm hibernation in `PiLedgerWorker` means multi-day waits for owners and ACCA reviewers cost **`$0.00`** instead of holding active worker compute. Fixed plan minimums (Cloudflare `$5/mo` paid plan once deployed; Neon free tier while in dev) are fixed overhead outside marginal Contribution I.
3. **Human ACCA Review Unchanged (`PKR 833.33`, still `guessed`) — Still `86%–95%` of Total Direct Cost:**
   - We did **not** touch `reviewMinutes` (`25 min`) or `reviewerHourlyRatePkr` (`PKR 2,000/hr`) because Step 15 Trigger 4 (written ACCA per-close quote + real timed review logs) is still pending. AI & infra improvements added `+7.1 pts` margin, but **human review time remains the #1 economic risk** (`≤ 35 min` / `≤ PKR 1,200/close` cap).
4. **Latency Finding Caught by Live Neon Dev Run (`22.3 s` avg on `start_close_tieout` vs. `0.3–0.6 s` locally):**
   - Running 50 real jobs exposed a concrete engineering optimization: `NativeNeonLedgerAdapter` currently wraps each DSoR step (`verifyMemberRole`, `claimIdempotency`, `recordAuditDecision`, `recordIntent`, `insertLedgerEntry`, `updateIntentStatus`) in its own transaction (~6 transactions × 5 round-trips = ~30 network RTTs per row over remote Pakistan → Neon TLS).
   - **Action for Step 19 / Step 28:** Batch all Section 21 pipeline SQL queries for one command into a **single Postgres transaction** (`BEGIN` + `SET LOCAL ROLE ledger_desk_app` + `set_config` once) and connect via **Cloudflare Hyperdrive** at the edge — cutting remote DB latency by `~6×` while preserving Forced RLS and append-only audit guarantees.

---

## 5. Cost Model Update Applied (`venture/toolkit/cost-model/model.ts`)

Per Step 18 #5 (*"Update the cost model's guessed numbers to measured where we now know them"*):
- Kept `PRICES` and `BASELINE_MONTHLY_CLOSE_INPUT` untouched so all 4 original Step 13 regression tests (`model.test.ts`) stay intact against frozen `SPEC.md`.
- Added `'gemini-3.5-flash-lite'` (`$0.30/$2.50` Paid Tier, `measured` `2026-12-22`), `STEP18_PRICES`, and `STEP18_MEASURED_MONTHLY_CLOSE_INPUT` (updating `ask_books` / `approve_or_reject_close` / `gemini-3.5-flash-lite` pricing & token telemetry to `measured` while keeping unverified human review assumptions honestly `guessed`) plus Test 5 in `venture/toolkit/cost-model/model.test.ts`.
