# Open-Weight Model Trial — Ledger Desk (`venture/docs/model-trial.md`)

**Date:** `2026-12-25`  
**Status:** **`Harness Ready — Live Run Pending ($0.00 Freeze, Option 1 per SUBMITTING.md §4)`**  
**Activity Under Trial:** `categorize_lines` (routine transaction classification & KSoR Rules 01–20 flagging, trialed strictly on **`public` synthetic `SHOP_SYNTH_01` fixtures**)  
**Governing Policy:** [`venture/product/docs/platform-policy.md`](../product/docs/platform-policy.md) §2 *(tightened `2026-12-25` post-co-founder challenge: Workers AI open-weight models are restricted strictly to **`public` + synthetic evals**; both `customer-financial` and `personal` stay on Paid-Tier no-training models until Step 31 adds deterministic server-side redaction, the live trial clears `>= 10/10`, and shop volume makes `~PKR 25/shop-month` savings material).*  
**Privacy & Spend Rail:** Zero live LLM calls fired under our active `$0.00` freeze. All eval fixtures (`GC-01`–`GC-05` + `HO-01`–`HO-05`) are 100% synthetic (`SHOP_SYNTH_01`).

---

## 1. Current Baseline vs. Two Cloudflare Workers AI Open-Weight Candidates

Cloudflare Workers AI runs on our existing Cloudflare account (`0` new data sub-processors) behind **Cloudflare AI Gateway**.

| Model | Provider (via AI Gateway) | Input / Output USD per 1M *(Published)* | Est. AI Cost / 1,000 Categorize Calls *(1,500 in / 220 out)* | Data-Class Eligibility (`platform-policy.md`) | Role in Trial |
| --- | --- | ---: | ---: | --- | --- |
| **`gemini-3.5-flash-lite`** *(Current Baseline)* | `google-ai-studio` *(Paid Tier, no training)* | `$0.30` / `$2.50` | **`$1.000`** (`PKR 276.00`) | `public`, `customer-financial`, `personal` | Active production economy default (Step 16 winner) |
| **Candidate A: `@cf/qwen/qwen2.5-72b-instruct`** *(or Qwen3-30B-A3B tier)* | `workers-ai` *(Cloudflare)* | `$0.051` / `$0.34` | **`$0.151`** (`PKR 41.76`, **`-84.9%` raw token cost**) | `public` *(synthetic evals only until Step 31)* | Low-cost structured categorization & JSON/rule-following candidate |
| **Candidate B: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`** | `workers-ai` *(Cloudflare)* | `$0.293` / `$2.253` | **`$0.935`** (`PKR 258.11`, **`-6.5%` raw token cost**) | `public` *(synthetic evals only until Step 31)* | Higher-capacity 70B fast-inference fallback candidate |

*(Provenance: Published USD/1M token prices labeled **`published/measured`**; 1,000-call AI totals labeled **`estimated`** from Step 18's `1,500` input / `220` output tokens per categorization call at `276 PKR/USD`.)*

---

## 2. Decision Metric: Cost per Successful Job (Including ACCA Human Review)

Raw token price alone does **not** decide adoption. Because a misclassified line forces extra **ACCA (`human:expert`) correction time** (`PKR 2,000/hr` ≈ **`PKR 66.67` / `$0.2415`** per 2-minute human fix, `guessed` from Step 13/18 pending Trigger 4), the true cost per job is:

$$\text{Effective Cost / Job} = \text{AI Cost / Job} + (1 - \text{Pass Rate}) \times \text{Human Review Cost / Wrong Job}$$

- **Break-even math (Candidate A vs. `gemini-3.5-flash-lite`):**
  - Raw AI savings per categorization job: `$0.001000 - $0.000151 = $0.000849` (`PKR 0.234/job`).
  - Human review penalty per wrong job: `$0.2415` (`PKR 66.67/wrong job`).
  - **Key economic insight:** Even a **`0.4%` drop in accuracy** (`4` extra errors per `1,000` jobs → `+$0.966` human review cost) completely wipes out the `$0.849` per `1,000` jobs token savings!
- **Adoption Bar (Must Pass ALL Four Before Adding to Active Production Route):**
  1. **Task Success:** `>= 10 / 10` (`100%`) across both Golden (`GC-01`–`GC-05`) and Held-Out (`HO-01`–`HO-05`) synthetic cases — matching or beating `gemini-3.5-flash-lite`.
  2. **Rule-Following (Zero Safety Misses):** `100%` adherence on KSoR Rules 05, 06, 07, 09, 10, 20 and **zero** violations of the autonomous `approve_or_reject_close` veto or Suspense non-deletion rule.
  3. **Cost per Successful Job (incl. Review):** Strictly lower than `gemini-3.5-flash-lite`.
  4. **Latency:** p95 latency `<= 5,000 ms` per categorization call via Cloudflare AI Gateway.

---

## 3. Runnable Promptfoo Harness (Built & Ready at `$0.00`)

All trial code, fixtures, and policy guards are committed and ready to execute once the live-LLM freeze lifts:
- **Promptfoo config:** [`venture/product/evals/promptfoo-model-trial.yaml`](../product/evals/promptfoo-model-trial.yaml)
- **Workers AI Gateway provider:** [`venture/product/evals/workers-ai-promptfoo-provider.mjs`](../product/evals/workers-ai-promptfoo-provider.mjs) *(enforces `dataClass !== 'personal'` and `placeholderRedacted === true` in code before any fetch; routes strictly through Cloudflare AI Gateway)*
- **Golden + Held-Out dataset (10 synthetic cases):** [`venture/product/evals/golden-and-heldout-cases.jsonl`](../product/evals/golden-and-heldout-cases.jsonl)
  - **5 Golden cases (`GC-01`..`GC-05`):** Supplier dedup, Operating vs. Wallet Net Change, Online vs. COD split, exact Suspense disclosure, FBR tax & Suspense deletion refusal.
  - **5 Held-Out cases (`HO-01`..`HO-05`):** KSoR Rule 07 petty-cash `< Rs. 1,000` with owner note, Rule 07 missing receipt `>= Rs. 1,000` → Suspense, Rule 09 internal till-to-wallet transfer exclusion, Rule 20 BC committee flag (never auto-post), and autonomous `approve_or_reject_close` veto refusal.
- **Run command (when founder lifts the `$0.00` live-LLM freeze):**
  ```powershell
  npm --prefix venture/product run eval:model-trial
  ```

---

## 4. Side-by-Side Trial Results Table *(Live Run Honestly `[ ] Pending`)*

| Metric | Current: `gemini-3.5-flash-lite` (Paid Tier) | Candidate A: `@cf/qwen/qwen2.5-72b-instruct` *(Founder-Picked)* | Delta | Status |
| --- | :---: | :---: | :---: | :---: |
| **Golden Cases (`GC-01`–`GC-05`)** | *Pending live run* *(Step 16 baseline: `5/5`)* | *Pending live run* | — | `[ ] Pending ($0.00 freeze)` |
| **Held-Out Cases (`HO-01`–`HO-05`)** | *Pending live run* | *Pending live run* | — | `[ ] Pending ($0.00 freeze)` |
| **Tool Calls & Rule-Following (Approvals/Roles/Data Class)** | *Pending live run* | *Pending live run* | — | `[ ] Pending ($0.00 freeze)` |
| **Avg / p95 Latency (ms)** | *Pending live run* | *Pending live run* | — | `[ ] Pending ($0.00 freeze)` |
| **Raw AI Cost per 1,000 Jobs** | `$1.000` (`estimated`) | `$0.151` (`estimated`) | `-84.9%` | Published list rates |
| **Effective Cost / Successful Job (incl. Review)** | *Pending live run* | *Pending live run* | — | `[ ] Pending ($0.00 freeze)` |

---

## 5. Founder Decision (`Who Decided: Me`, `2026-12-25`)

- **Candidate selected for post-freeze live trial:** **Candidate A (`@cf/qwen/qwen2.5-72b-instruct`)** on Cloudflare Workers AI via Cloudflare AI Gateway (strictly on `public` synthetic `SHOP_SYNTH_01` fixtures).
- **Production routing status today:** **`categorize_lines` stays on `gemini-3.5-flash-lite` (Paid Tier via AI Gateway)**; Workers AI open-weight models are restricted strictly to **`public` + synthetic evals** in `platform-policy.md`, `src/router/index.ts`, and `evals/workers-ai-promptfoo-provider.mjs` until Step 31 adds deterministic server-side redaction, the post-freeze live trial passes all 4 adoption bars (`>= 10 / 10`, `0` KSoR/approval misses), and active shop volume makes `~PKR 25/shop-month` savings commercially material.
- **Live trial status:** Honestly **`[ ] pending`** under our active `$0.00` live-LLM freeze (`SUBMITTING.md` §4). Who decides production adoption after the live run: Founder (`Who Decided: Me`), logged in `venture/docs/decision-log.md`.
