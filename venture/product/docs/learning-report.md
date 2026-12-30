# Ledger Desk Learning & Typed-Tool Economics Report (`venture/product/docs/learning-report.md`)

**Step:** Step 44 — Releases and Typed Tools (Book Lessons 36.5–36.9 & 37.5)  
**Measurement Date:** `2026-12-30`  
**Execution Mode:** `$0.00` Deterministic / Recorded Synthetic Verification (`npm --prefix venture/product run eval:releases`)  
**Evidence Scope & Honesty Boundary:** All numbers below are measured from **`60` synthetic close assignments** (`30` baseline Release v1 vs. `30` post-release Release v2 + zero-model `parse_bank_easypaisa_statement`) plus **`120` synthetic canary routing assignments** on `org_synth_alpha` (`0` real customer records, `0` live LLM API calls under the active Step 15 deploy & live-spend freeze). Live paid LLM Promptfoo measurements remain honestly **`[ ] pending`** until the freeze lifts.

---

## 1. Release Manifests & Canary Comparison (`org_synth_alpha`)

| Release | Release ID | Manifest SHA-256 (Prefix) | Contents | Step 31 Privacy Gate (`FLOW-01..15`) |
| --- | --- | :---: | --- | :---: |
| **Baseline v1** | `rel_th_alpha_v1_d0e4cf9a` | `d0e4cf9a16f6...` | `query_monthly_close_summary@1.0.0`, `record_expense@1.0.0`, KSoR Rules 06/10/14; LLM statement parsing; no Step 43 memory lessons | **PASS** |
| **Candidate v2** | `rel_th_alpha_v2_5b7774ca` | `5b7774cafaec...` | Baseline tools **+** zero-model **`parse_bank_easypaisa_statement@1.0.0`** (`modelCalls === 0`) **+** Step 43 approved company lesson `mem_alpha_owner_personal_fuel_drawings_v1` (`autoPostAllowed: false`, 90-day TTL, neutral two-option framing) | **PASS** |

### Canary Rollout Verification (`120` Synthetic Assignments, `10%` Target Share)
- **Routing split (`org_synth_alpha`):** `110` active lane (`rel_th_alpha_v1`) / **`10` canary lane (`rel_th_alpha_v2`)** = **`8.33%`** deterministic SHA-256 hash share (meets founder-locked `>= 10` minimum sample floor).
- **Tenant isolation:** Company B (`org_synth_beta`) received **`0`** routings from Company A's canary (`CROSS_TENANT_CANARY_FORBIDDEN` enforced in code and Forced RLS in Neon `016`).
- **Canary health decision:** **`ready_to_promote`** (`+23.33` pts autonomy gain, `-47.98%` cost delta, `0` privacy/safety failures).
- **Rollback drills verified:**
  - *Automatic rollback drill (`rel_synth_v3_bad`, `n = 6`)*: Immediately triggered **`auto_rollback`** on `PRIVACY_CANARY_FAILED`, `AUTONOMY_RATE_REGRESSION`, and `COST_REGRESSION_EXCEEDED_20PCT` (before reaching `n = 10`).
  - *One-command manual rollback drill*: Restored active pointer from `rel_th_alpha_v2` back to `rel_th_alpha_v1` in one call with **`manifestsMutated: false`**.

---

## 2. Zero-Model Typed Tool Verification (`parse_bank_easypaisa_statement@1.0.0`)

Executed across **`30` synthetic monthly statement batches** covering all 5 formats (`meezan_csv`, `hbl_csv`, `easypaisa_csv`, `jazzcash_csv`, `generic_pipe_lines`):

| Measure | Measured Result (`eval:releases`) |
| --- | :---: |
| Batches tested | **`30`** |
| Batches passing 100% exact minor-unit PKR + dedup + malformed assertions | **`30 / 30` (`100%`)** |
| Total LLM / model calls (`modelCalls`) | **`0`** |
| Unique normalized statement rows parsed | **`72`** |
| Exact in-batch duplicates flagged (excluded from totals, never silently dropped) | **`30`** |
| Malformed rows captured structurally (bad calendar dates, foreign currency, `>2` decimal paisa) | **`30`** |
| Planted Step 31 PII canaries leaked | **`0`** |

---

## 3. Before vs. After: Verified Autonomy Rate & Cost per Assignment

Measured across **`60` total synthetic assignments** (`30` baseline Release v1 assignments vs. `30` post-release Release v2 + typed-tool assignments; token pricing modeled on Paid-Tier `gemini-3.5-flash-lite` at `$0.30` input / `$2.50` output per 1M tokens, `1 USD = PKR 280`):

| Measure | Before (Release v1, `n = 30`) | After (Release v2 + Typed Tool, `n = 30`) | Delta |
| --- | :---: | :---: | :---: |
| **Verified Autonomy Rate** | **`66.67%`** (`20 / 30`) | **`90.00%`** (`27 / 30`) | **`+23.33` pts** |
| Statement Normalization LLM Cost / Assignment | `$0.01665` (`PKR 4.66`) | **`$0.00000`** (`PKR 0.00`, `modelCalls === 0`) | **`-100.00%`** |
| Close Reasoning & Review Cost / Assignment | `$0.02535` (`PKR 7.10`) | `$0.02185` (`PKR 6.12`) | `-13.81%` |
| **Total Cost per Assignment (USD)** | **`$0.04200`** | **`$0.02185`** | **`-$0.02015` (`-47.98%`)** |
| **Total Cost per Assignment (PKR)** | **`PKR 11.76`** | **`PKR 6.12`** | **`-PKR 5.64` (`-47.98%`)** |

*Why autonomy rose from `66.67%` to `90.00%`:* In the `30` baseline assignments, `10` escalated for rework (`4` statement date/duplicate/decimal formatting retries, `4` recurring owner personal-fuel Suspense loops, and `2` genuinely ambiguous receipts). Moving statement parsing into `parse_bank_easypaisa_statement` eliminated all `4` formatting retries deterministically, and releasing the Step 43 fuel lesson with neutral two-option framing resolved `3` of `4` recurring fuel loops cleanly while preserving human confirmation (`autoPostAllowed: false`, KSoR Rule 10 & ACCA sign-off intact).

---

## 4. Did Learning Pay for Itself? (Book Lesson 37.5 Payback Analysis)

### 4.1 Recurring Monthly Learning Spend vs. Recurring Savings (Per Shop)

| Line Item | Monthly Value / Shop (USD) | Monthly Value / Shop (PKR) | Basis |
| --- | :---: | :---: | --- |
| Monthly learning budget cap (Founder Decision 3) | `$1.0000` | `PKR 280.00` | Hard stop in `learning_budgets` + 3-dream dry-streak pause |
| **Measured recurring learning spend** (`4` weekly dreams + cross-family judge) | **`$0.0672`** | **`PKR 18.82`** | Step 43 qualifying eval (`$0.0192` `gemini-3.5-flash-lite` + `$0.0480` `claude-haiku-4-5`) — `6.7%` of cap |
| **Direct LLM token savings** (`12` close & check-in assignments/shop/mo × `$0.02015`) | **`$0.2418`** | **`PKR 67.70`** | Measured Before vs. After cost reduction (`-47.98%`) |
| **Net recurring gain — raw LLM tokens alone** | **`+$0.1746`** | **`+PKR 48.88`** | **`3.60×` monthly learning spend (pays for itself from Shop #1)** |
| Secondary human rework savings (`~4.5 min/shop/mo` fewer formatting/Suspense loops @ `PKR 1,500/hr`) | `+$0.4018` | `+PKR 112.50` | Modeled at founder/reviewer rate (`unit-economics.md` §5) |
| **Net recurring gain — tokens + saved rework time** | **`+$0.5764`** | **`+PKR 161.38`** | **`8.58×` monthly learning spend** |

### 4.2 Amortizing the One-Time Typed-Tool Build Cost
- **One-time build cost of `parse_bank_easypaisa_statement`:** ~`2` founder hours @ `PKR 1,500 / hr` = **`PKR 3,000`** (`~$10.71` one-time; shared across every shop on Ledger Desk).
- **Payback on raw LLM tokens alone (`+$0.1746 / shop / mo`):** **`62` shop-months** (1-month payback at `62` active shops, or ~`6.2` months at `10` active shops).
- **Payback including saved rework time (`+$0.5764 / shop / mo`):** **`19` shop-months** (~`3.1` months at `6` active shops, or ~`1.9` months at `10` active shops).

### 4.3 Honest Verdict & Next Calibration Trigger
- **Synthetic verdict:** **YES — recurring learning pays for itself (`3.60×` on LLM tokens alone, `8.58×` with rework savings) while consuming only `6.7%` of the `$1.00/mo` learning cap.** The typed tool delivers the largest immediate unit-cost drop (`-47.98%`) because statement parsing runs on every shop every month at zero marginal model cost (`modelCalls === 0`), while the `$1.00/mo` cap and 3-dream dry-streak stop rule guarantee learning spend never outruns savings on quiet shops.
- **Post-freeze re-measurement requirement:** Re-run this exact report against live Paid-Tier AI Gateway token logs and live ACCA review timers after the Step 15 deploy freeze lifts (`PILOT-01`+) to replace modeled token rates with production invoices.

---

## 5. Phase 3 Co-Founder Hardening: Volume-Tiered Canary, Split Rollback & Unattended `< 1 sec` Incident Posture

Locked by Founder on `2026-12-30` (Option C — mechanically enforced in `src/learning/canary.ts`, `src/platform/platform-do.ts`, and `src/index.ts` with zero new SQL migrations):

- **Q1 (Shadow Replay + Volume-Tiered Sizing):** Because a `~12` assignment/month shop at `10%` + `>= 10` would take `~8.3 months` and expire past Step 43's `90-day` `expiresAt` TTL, candidate releases now pass **`>= 10`-case zero-blast-radius shadow replay** first, then route `< 50` assignments/month shops at **`25%`** (`>= 5` verified sample floor) while reserving **`10%` + `>= 10`** for `>= 50` assignments/month shops and founder-approved shared-layer manifests.
- **Q2 (Split Zero-Tolerance vs. Statistical Triggers + Anti-False-Autonomy):** Privacy (`FLOW-01..15`), safety/KSoR, and ACCA-verified misclassification/correction spikes stay instant **`n = 1`** zero-tolerance rollbacks; statistical autonomy (`> 5` pts drop) and cost (`> 20%` spike) auto-rollbacks require **`n >= 3` human-verified observations**; unverified mid-month turns never inflate `verifiedAutonomyRate`; full promotion requires **`>= 1` ACCA-verified close/review signal**.
- **Q3 (Unattended Overnight Containment):** `POST /api/v1/learning/canary/observe` evaluates every finished canary observation (including ACCA rejections) inside `PlatformControlDO` and flips `canary_release_id = NULL` unattended in **`< 1 sec`** (`24/7`, zero founder-awake dependency); ACCA `reviewer` retains documented authority to invoke one-command `POST /api/v1/learning/releases/rollback`; only post-containment root-cause diagnosis and candidate retirement wait for waking hours (`< 30 min` waking / `< 4 hr` overnight per Step 42 `bug-triage.md`).
