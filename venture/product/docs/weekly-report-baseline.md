# Weekly Report — Synthetic Dev Baseline (50 Made-Up Jobs on Neon `dev`)

> **SYNTHETIC DEV BASELINE — NOT REAL PILOT DATA:** Generated on `2026-12-24` from **50 made-up jobs** (`57` Option A `usage` rows across `5` synthetic `org_synth_m25_*` shops and `5` weekly cohorts) on the Neon `dev` branch at `$0.00` live LLM cost. **Real pilot metrics start separately in Step 26.**

## 1. Executive Summary (from `src/usage/weekly-report.sql`)

| Metric | Synthetic Dev Baseline Value | Notes |
| --- | --- | --- |
| **Active Companies** | **5** | 5 synthetic shops (`org_synth_m25_shop01`–`05`) |
| **Total Distinct Jobs** | **50** (57 Option A rows) | Multi-row close jobs counted once by `(org_id, job_id)` |
| **Finalized Human-Decided Jobs** | **29** (21 accepted, 8 corrected) | Excludes 4 `pending` & 17 read-only `not_applicable` |
| **Verified Autonomy Rate (Synthetic Baseline)** | **72.41%** (21 / 29) | Share of decided jobs accepted without human correction |
| **Average Cost per Job** | **PKR 0.5354** (`$0.001940`) | `gemini-3.5-flash-lite` profile + marginal runtime |
| **Total Synthetic 50-Job Cost** | **PKR 26.7718** | Across all 50 synthetic jobs |
| **Average Human Review Minutes** | **13.36 min** | Across jobs with logged review time (all closes ≤ 35 min cap) |

## 2. Activation & Weekly Cohort Retention (from `src/usage/weekly-cohort-report.sql`)

- **Overall Activation:** **4 / 5** (80.0%) — Shop 05 ran only partial expenses + `ask_books` (false positive correctly excluded from activation).
- **Overall Day 7 Retention (of Activated):** **3 / 4** (75.0%) — Shop 04 was quiet in days 5–9 (month-end-only behavior).
- **Overall Day 30 Retention (of Activated):** **3 / 4** (75.0%) — Shop 03 churned before its second close.

| Cohort Week | Onboarded | Activated (`k/n`, %) | Day 7 Retained (`k/n`, %) | Day 30 Retained (`k/n`, %) |
| --- | ---: | ---: | ---: | ---: |
| 2026-10-12 | 1 | 1/1 (100.0%) | 1/1 (100.0%) | 1/1 (100.0%) |
| 2026-10-19 | 1 | 1/1 (100.0%) | 1/1 (100.0%) | 1/1 (100.0%) |
| 2026-10-26 | 1 | 1/1 (100.0%) | 1/1 (100.0%) | 0/1 (0.0%) |
| 2026-11-02 | 1 | 1/1 (100.0%) | 0/1 (0.0%) | 1/1 (100.0%) |
| 2026-11-09 | 1 | 0/1 (0.0%) | 0/0 (0.0%) | 0/0 (0.0%) |

## 3. Verification Provenance

- **Write path:** Every row written through `NativeNeonUsageAdapter` (`SET LOCAL ROLE ledger_desk_app` + Forced RLS `set_config`).
- **Queries executed:** `venture/product/src/usage/weekly-report.sql` and `venture/product/src/usage/weekly-cohort-report.sql`.
- **Synthetic shops:** `org_synth_m25_shop01` through `org_synth_m25_shop05` (zero PII, zero real customer records).
