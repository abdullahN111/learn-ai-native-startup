# Foundation Memo — Ledger Desk (`venture/docs/foundation-memo.md`)

**Date:** `2026-12-22`  
**Status:** Final (Confirmed After Step 16 Co-Founder Debate — Logged in `venture/docs/decision-log.md`)  
**Founder's Choice:** **Pi Durable in Cloudflare Durable Objects** (paired with **`gemini-3.5-flash-lite`** as the default economy model, behind Cloudflare AI Gateway / provider routing so models can be swapped per task without rewriting the core).  
**Working FX Rate:** `276 PKR / USD` (`measured` reference rate from `venture/docs/market.md` and `venture/toolkit/cost-model/model.ts`).

---

## 1. What We Tested and Measured (Phases B & C)

We built the exact same read-only Ledger Desk worker (`query_monthly_close_summary` over 100% synthetic `SHOP_SYNTH_01` data modeled on our real Month-1 close structure) on two open foundations inside Cloudflare's Workers runtime, killed both mid-run, and scored two live Gemini models side by side in Promptfoo:

| Dimension | Pi Durable + Cloudflare DO (`src/pi-worker.ts`) | `@openai/agents` in Cloudflare DO (`src/sdk-worker.ts`, no custom durability) | Claude Managed Agents *(Hosted)* |
| --- | --- | --- | --- |
| **Accuracy & Refusal Tests** (`measured`, Vitest) | **2 / 2 PASS** (`2,823 ms` / `1,951 ms`) | **2 / 2 PASS** (`313 ms` / `303 ms`) | *Not run locally* (`estimated` equivalent via Claude API) |
| **Mid-Run Kill Test** (`ctx.abort()` after tool, retry same `requestId`) | **PASS** (`measured`) — reopened SQLite, matched `requestId`, resumed Turn 2 with **`resumedFromDurableState: true`** and **`toolCalls: 1`** | **FAIL** (`measured`) — `ctx.abort()` wiped in-memory loop; restarted from Turn 1, re-ran tool (`toolCalls: 2`, `resumedFromDurableState: false`) | **Survives** (`estimated` from docs — Anthropic hosts durable sessions) |
| **Idle Wait for Human (Accountant / Owner)** | **$0** while hibernated (`measured` Cloudflare pricing) | **$0** while hibernated, *but loses in-flight run unless you build custom state* | **$0** while idle (`measured` published rate — billed only while `running`) |
| **Model Choice & Portability** | **Any provider** (Gemini, Claude, OpenAI, Workers AI) via model setting only | **OpenAI + custom model adapters** | **Claude only** (vendor lock-in; no Gemini/open-weight routing) |
| **Both Universal AI App Faces** (Standalone Worker + `/mcp` Apps) | **One Cloudflare Worker & one codebase** for both faces | One Worker, **but** you build & maintain your own durability layer | Still requires your own Cloudflare Worker + Neon DB for Better Auth, Neon RLS, WhatsApp, DSoR port, and MCP Apps |

### Phase C Live Economy Model Comparison (`measured` on Pi Durable via Promptfoo, `2026-12-21`)

Live probing confirmed `gemini-2.5-flash` and `gemini-2.5-flash-lite` return HTTP `404` (retired for new users as of `2026-12-01`), and `gemini-3.5/3.6/3.7/3.8-flash` hit transient free-tier `503` spikes. Comparing the two live-responding Gemini 3.x models through the exact same Pi Durable runner (`eval-YFz-2026-12-21T19:11:41`, `0` runtime errors):

| Metric | `gemini-3-flash-preview` *(Primary)* | `gemini-3.5-flash-lite` *(Economy)* | Label |
| --- | ---: | ---: | --- |
| **Published Paid-Tier Rate** (`2026-12-21`, per 1M in / out) | `$0.50` / `$3.00` | `$0.30` / `$2.50` | `measured` (official docs) |
| **Raw Promptfoo Score** (5 synthetic cases, code checks first) | **`3 / 5` (`60%`)** *(2 genuine errors: GC-03, GC-05)* | **`4 / 5` (`80%`)** *(5/5 semantic; GC-05 refused cleanly with 0 tool calls, tripped narrow regex)* | `measured` |
| **Tokens (5 cases: In / Out / Total)** | `7,216` / `1,375` / **`8,591`** | `6,134` / `1,001` / **`7,135`** | `measured` |
| **Latency (Avg / Min–Max)** | **`2,931 ms`** (`2,331–3,739 ms`) | **`7,459 ms`** (`1,672–14,697 ms`) | `measured` |
| **Paid-Tier Cost / Query** (`@ 276 PKR/USD`) | `$0.001547` (**`PKR 0.43`**) | `$0.000869` (**`PKR 0.24`**, `-43.8%`) | `estimated` (measured tokens × paid rate) |
| **Paid-Tier Cost / Passed Query** | `$0.002578` (**`PKR 0.71`**) | `$0.001086` (**`PKR 0.30`**, `-57.9%`) | `estimated` |

> **Privacy Pricing Rule:** Google's Free Tier permits data use for product improvement (`Yes` in official docs). Free Tier is safe for synthetic tests only; all production customer workloads below are priced strictly at **Paid Tier** rates (`Used to improve our products: No`).

---

## 2. Cost per Job Across All Three Foundations (Both Faces Included)

### Published Rates Used (Read `2026-12-22`, All `measured` from Official Pricing Pages)
- **Gemini Paid Tier ([Google AI Pricing](https://ai.google.dev/gemini-api/docs/pricing)):** `gemini-3.5-flash-lite` = `$0.30` / 1M input, `$2.50` / 1M output (`gemini-3-flash-preview` = `$0.50` / `$3.00`).
- **Claude Managed Agents ([Anthropic Managed Agents Docs](https://platform.claude.com/docs/en/managed-agents/overview)):** **`$0.08` / active session-hour** (metered to the ms while `running`; `$0` while idle) + standard Claude API token rates with no markup:
  - `claude-haiku-5-5` (<100k prompts): `$0.10` / 1M input, `$0.50` / 1M output (cheapest honest Claude economy model today).
  - `claude-sonnet-5-5`: `$2.00` / 1M input, `$10.00` / 1M output.
  - *(Step 13 reference rates `2026-12-16` in [`venture/toolkit/cost-model/model.ts`](../toolkit/cost-model/model.ts): `claude-haiku-4-5` `$1.00/$5.00`, `claude-sonnet-4-5` `$3.00/$15.00`.)*
- **Cloudflare Workers & Durable Objects ([Cloudflare DO Pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)):** Paid plan `$5/month` base includes `1M` DO requests, `400,000 GB-s`, and `5 GB` SQLite storage (overages: `$0.15/1M` req, `$12.50/1M GB-s`, `$1.00/1M` SQL rows written; idle hibernated DOs cost `$0`).

### Evidence & Open Scope Notes
- **Linked evidence:** [`venture/product/spec.md`](../product/spec.md), [`venture/product/test/worker.test.ts`](../product/test/worker.test.ts), [`venture/product/promptfooconfig.yaml`](../product/promptfooconfig.yaml), [`venture/toolkit/cost-model/model.ts`](../toolkit/cost-model/model.ts), [`venture/docs/first-price.md`](first-price.md), [`venture/evidence/pilot-commitments.md`](../evidence/pilot-commitments.md), and [`step-16-choose-the-foundation/NOTES.md`](../../step-16-choose-the-foundation/NOTES.md).
- **Deferred cloud provisioning:** Creating the live Neon `production`/`dev` project and deploying Cloudflare Workers are intentionally deferred under our Step 15 heavy-infra freeze ([`venture/docs/idea-gate.md`](idea-gate.md) §3) until `PILOT-01` Triggers 3 & 4 clear; `venture/product/.dev.vars.example` holds the placeholder `DATABASE_URL` and all Step 16 tests/evals run locally on 100% synthetic data (`SHOP_SYNTH_01`).

### Two Priced Workloads (Face 1 Monthly Close + Face 2 `10` Owner/MCP `ask_books` Queries/Month)
1. **Workload A — Step 13 Baseline Mix (`300` monthly rows + `10` Face-2 queries = `332` AI calls; `~0.25` active session-hours):**
   - Routine tier (`150` receipt extractions + `150` novel categorizations + `1` PDF fallback + `10` Face-2 queries using measured `1,227` in / `200` out per query): `380,270` in / `79,000` out (`estimated`).
   - Reasoning tier (`20` exception triages + `1` close pack narrative): `46,000` in / `9,200` out (`estimated`).
2. **Workload B — Real Month-1 Observed Volume (`PILOT-01` scale: `42` active reconciled rows + `28` excluded duplicates + `10` Face-2 queries = `77` AI calls; `~0.083` active session-hours):**
   - Routine tier (`35` receipts + `25` novel categorizations + `1` PDF fallback + `10` Face-2 queries): `98,270` in / `20,000` out (`estimated`).
   - Reasoning tier (`5` exception triages + `1` close pack narrative): `16,000` in / `3,200` out (`estimated`).

### Per-Shop-Month Cost Comparison (All Operational Costs `estimated` Unless Marked `measured`)

| Foundation & Model Mix | Workload A: Step 13 (`300` rows, AI + Runtime) | Workload B: Month-1 Scale (`42` active rows, AI + Runtime) | + Human ACCA Review *(Step 13 `guessed` `PKR 833.33`)* | Contribution I @ `PKR 3,500` *(Workload A / B)* |
| --- | ---: | ---: | ---: | ---: |
| **Step 13 Baseline** (`haiku-4-5` + `sonnet-4-5` + `$0.35` CF/Neon) | `$1.40` (**`PKR 386.75`**) | `$0.44` (**`PKR 122.62`**) | `PKR 1,220.08` / `PKR 955.95` | `PKR 2,280` (`65.1%`) / `PKR 2,544` (`72.7%`) |
| **Pi Durable + Cloudflare DO (`gemini-3.5-flash-lite` default — CHOSEN)** | **`$0.70` (`PKR 192.75`)** *(`$0.35` AI + `$0.35` infra)* | **`$0.24` (`PKR 66.87`)** *(`$0.09` AI + `$0.15` infra)* | **`PKR 1,026.08` / `PKR 900.20`** | **`PKR 2,474` (`70.7%`) / `PKR 2,600` (`74.3%`)** |
| **Pi Durable + Cloudflare DO (`haiku-5-5` + `sonnet-5-5` hybrid option)** | `$0.61` (`PKR 168.78`) *(`$0.26` AI + `$0.35` infra)* | `$0.23` (`PKR 64.54`) *(`$0.08` AI + `$0.15` infra)* | `PKR 1,002.11` / `PKR 897.87` | `PKR 2,498` (`71.4%`) / `PKR 2,602` (`74.3%`) |
| **`@openai/agents` in Cloudflare DO (`gemini-3.5-flash-lite`, no durability)** | `$0.70` (`PKR 192.75`) *(+ custom durability build cost)* | `$0.24` (`PKR 66.87`) *(+ custom durability build cost)* | `PKR 1,026.08` / `PKR 900.20` | Same paper margin, **fails mid-run crash test** |
| **Claude Managed Agents (`haiku-5-5` + `sonnet-5-5` + `$0.08/hr` + `$0.10` glue)** | **`$0.38` (`PKR 105.30`)** *(`$0.26` AI + `$0.02` session + `$0.10` glue)* | **`$0.19` (`PKR 52.57`)** *(`$0.08` AI + `$0.007` session + `$0.10` glue)* | `PKR 938.63` / `PKR 885.90` | `PKR 2,561` (`73.2%`) / `PKR 2,614` (`74.7%`) |

### What the Numbers Honestly Show (Lesson 32.3 & 32.7 Reality Check)
1. **Human review still dominates (`~81%–93%` of direct cost):** At real Month-1 scale (`42` active rows), AI + runtime is only **`PKR 53–67/shop/month`**, whereas ACCA review (`PKR 833–1,200/close`) is `12×–22×` larger. Foundation choice will not save Ledger Desk if review time blows past `35 min/close`.
2. **Claude Managed Agents is slightly cheaper on paper *today* — by `PKR 14/shop/month` at Month-1 scale (`PKR 87` at Step 13 scale):** Because `claude-haiku-5-5` dropped to `$0.10/$0.50` and active session runtime is short (`5–15 min/month`, costing `PKR 1.83–5.52`), Managed Agents beats `Pi Durable + Gemini` by `$0.05–$0.32/shop/month` on pure variable spend.
3. **Why Pi Durable + Cloudflare Durable Objects still wins for Ledger Desk (Founder's Final Rationale After Co-Founder Debate):**
   - **Already built, tested, and avoids premature churn:** Pi Durable passed all 3 Phase B tests including mid-run `ctx.abort()` recovery (`toolCalls: 1`, `resumedFromDurableState: true`), whereas `@openai/agents` failed Test 3. Switching foundations now delays shipping without solving our real cost bottleneck (ACCA review at `PKR 833–1,200/close`, not the `PKR 14/month` AI spread).
   - **Full ownership with zero harness lock-in:** SQLite durable state, audit trail, tool execution, and both product faces (standalone AI Worker + MCP Apps) stay in one Cloudflare Worker we own—avoiding vendor-managed harness lock-in or setting up a separate paid Anthropic account today, while leaving model swaps (`gemini-3.5-flash-lite`, `claude-haiku-5-5`, or open-weight models) a one-line config change.
   - **Explicit Paid-Tier / privacy boundary for real clients:** Free-tier `GEMINI_API_KEY` is strictly for synthetic tests and evals and will **never** be used on real `PILOT-01` customer data; Paid Tier billing (`Used to improve our products: No`)—or strict redaction outside model context—will be enabled before any real client data runs through the worker.

---

## 3. What Would Change This Choice (Reversal Triggers)

We will revisit or switch this foundation if **any** of the following happens:

1. **90-Day Harness Maintenance Regret Trigger (Accepted from Co-Founder Debate):** If, in the next 90 days across our first 5–10 real closes, Pi Durable upgrades, alarm/hibernation bugs, or one-way SQLite migrations consume **more than `3 hours/week` (`> 20%` of our 12–16 hr/week solo founder time)** OR cause a missed close SLA / duplicate shop message—while active close runtime stays under `30 minutes/shop` (`< $0.04` in Managed Agents session fees)—re-evaluate **Claude Managed Agents** for Face 1 execution while keeping our core/MCP Worker on Cloudflare.
2. **Economy Model Quality Drop (`< 90%` on 20-case golden set):** If `gemini-3.5-flash-lite` scores below **`90%`** on our Step 25/34 20-case golden set (including real messy receipt extraction and exception triage) or suffers sustained Paid-Tier latency/503 spikes → keep **Pi Durable**, and swap the model setting (e.g., to `claude-haiku-5-5` / `claude-sonnet-5-5` or an open-weight model) via AI Gateway after re-running Promptfoo.
3. **Customer Data-Residency Contract:** If an enterprise or UAE/UK pilot customer requires zero data leaving a specific region or self-hosted VPC containers that Cloudflare Workers/DOs cannot satisfy → move the same TypeScript core (`src/tools/`, `src/dsor/`, KSoR) behind a regional container host without changing the tool or DSoR contracts.
4. **Step 15 Commercial Freeze Still Applies:** Per `venture/docs/idea-gate.md` §3, heavy production Cloudflare/Neon/MCP deployment stays paused until `PILOT-01`'s **Trigger 3 (cleared `PKR 3,500`)** and **Trigger 4 (written ACCA quote `≤ PKR 1,200/close` + timed review logs)** clear.
