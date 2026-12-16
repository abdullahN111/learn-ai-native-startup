# Monthly Close Pack — Unit Cost & Contribution I Specification

## 1. Purpose & Scope
- **Unit of work (1 job):** One signed cash-basis Monthly Close Pack per `venture/docs/review-contract.md` (categorized ledger, matched supplier/receipt summary, cash-basis management P&L, Exception Summary, tax-adviser schedules, and a rough owner-provided closing-stock memo). Out-of-scope items such as full `udhaar` (customer credit) tracking are excluded from base job cost and noted only as a potential future add-on.
- **Working currency:** Pakistani Rupees (`PKR`), converting USD-denominated API and runtime prices via one explicit dated FX rate (`usdToPkr = 276`, dated `2026-12-16` from `venture/docs/market.md`).
- **Baseline calibration status:** Because Step 6 was tested out in Step 00, all task volumes, token counts, runtime costs, and human review minutes start explicitly labelled `guessed` until measured in Steps 16, 18, and 36.

## 2. Data Contract & Labelling Rule
- **Assumption labels:** Every numeric input carries a provenance label: `'measured' | 'quoted' | 'guessed'`, plus a short source note.
- **Dated external price table (`PRICES`):** Stored in a single constant object with `dateRead: '2026-12-16'`:
  - `claude-haiku-4-5`: `$1.00` / 1M input tokens, `$5.00` / 1M output tokens (`measured` — official Anthropic API pricing, `2026-12-16`)
  - `claude-sonnet-4-5`: `$3.00` / 1M input tokens, `$15.00` / 1M output tokens (`measured` — official Anthropic API pricing, `2026-12-16`)
  - `usdToPkr`: `276` PKR per USD (`measured` — `venture/docs/market.md`, `2026-12-16`)
- **Deterministic vs. AI separation:** Plain TypeScript tasks are represented explicitly with `0` input/output tokens and `0` PKR model cost so deterministic code work is never hidden inside AI estimates.
- **Validation:** Invalid inputs (negative counts, negative token volumes, negative review minutes or hourly rates, negative runtime USD, or `usdToPkr <= 0`) must throw a validation error (via Zod).
- **Model outputs (`calculateMonthlyCloseEconomics`):**
  - `perTaskCostsPkr`: itemized PKR cost per work line (both deterministic and AI lines)
  - `modelCostPkr`: sum of all AI model line costs in PKR
  - `runtimeCostPkr`: `runtimeUsd * usdToPkr`
  - `reviewCostPkr`: `(reviewMinutes / 60) * reviewerHourlyRatePkr`
  - `totalDirectCostPkr`: `modelCostPkr + runtimeCostPkr + reviewCostPkr`
  - `pricePerClosePkr`: monthly customer price per close in PKR
  - `contributionIPkr`: `pricePerClosePkr - totalDirectCostPkr`
  - `contributionMarginPct`: `pricePerClosePkr > 0 ? (contributionIPkr / pricePerClosePkr) * 100 : null`
- **Sensitivity helper (`runSingleVariableSensitivity`):** Runs a `0.5x` (half) and `2x` (double) multiplier on one named numeric assumption while holding every other input constant.

## 3. Baseline Inputs Table (1 Shop-Month)

| Layer | Work Item | Engine / Model | Volume | Tokens (In / Out) | Label | Hand-Worked Cost (PKR) |
|---|---|---|---:|---:|---|---:|
| Plain Code | Repeat-rule transaction categorization | Deterministic TS | 150 lines | 0 / 0 | `guessed` | 0.00 |
| Plain Code | Bank/wallet/POS/COD & daily till tie-outs | Deterministic TS | 34 files/logs | 0 / 0 | `guessed` | 0.00 |
| Plain Code | Close Pack P&L arithmetic & PDF build | Deterministic TS | 1 pack | 0 / 0 | `measured` (1/job) | 0.00 |
| AI Model | Receipt, supplier bill & screenshot extraction | `claude-haiku-4-5` | 150 items | 1,800 / 350 | `guessed` | 146.970 |
| AI Model | Novel transaction categorization | `claude-haiku-4-5` | 150 lines | 600 / 150 | `guessed` | 55.890 |
| AI Model | Messy-PDF extraction fallback | `claude-haiku-4-5` | 1 call | 8,000 / 2,000 | `guessed` | 4.968 |
| AI Model | Exception triage & WhatsApp follow-up | `claude-sonnet-4-5` | 20 items | 2,000 / 400 | `guessed` | 66.240 |
| AI Model | Close Pack handover narrative | `claude-sonnet-4-5` | 1 pack | 6,000 / 1,200 | `guessed` | 9.936 |
| Runtime | Cloudflare Workers/Workflows/DO + R2 + Neon + WhatsApp API | Infra (`$0.35`) | 1 shop-month | — | `guessed` | 96.600 |
| Human Review | Domain Reviewer (`human:expert`, ACCA/CA finalist) | 25 min @ PKR 2,000/hr | 1 close | — | `guessed` | 833.333 |

- **Base AI model subtotal:** `284.004 PKR` (`$1.029 * 276`)
- **Base runtime subtotal:** `96.600 PKR` (`$0.35 * 276`)
- **Base human review subtotal:** `833.333 PKR` (`(25 / 60) * 2000`)
- **Base total direct cost per job:** `1,213.937 PKR` (~`PKR 1,213.94`)

## 4. Required Tests
1. **Test 1 — Hand-worked sum of parts:** Running the baseline inputs yields `modelCostPkr ≈ 284.004`, `runtimeCostPkr = 96.60`, `reviewCostPkr ≈ 833.333`, and `totalDirectCostPkr = modelCostPkr + runtimeCostPkr + reviewCostPkr ≈ 1213.937` (within `0.01 PKR`).
2. **Test 2 — Negative Contribution I below direct cost:** Setting `pricePerClosePkr` below `totalDirectCostPkr` (e.g., `PKR 1,000`, or `PKR 0` reflecting `INT-01`/`INT-02`'s current DIY spend) produces a strictly negative `contributionIPkr` (`< 0`).
3. **Test 3 — Single-assumption isolation (sensitivity check):** Doubling `reviewMinutes` from `25` to `50` doubles `reviewCostPkr` (to `~1,666.67 PKR`) and shifts `totalDirectCostPkr` by `+833.33 PKR` and `contributionIPkr` by `-833.33 PKR`, while leaving `modelCostPkr` and `runtimeCostPkr` completely unchanged. Doubling one AI task's volume changes only that task's cost and `modelCostPkr`, leaving all other AI tasks, `runtimeCostPkr`, and `reviewCostPkr` unchanged.
4. **Test 4 — Input validation:** Passing negative task volumes, negative token counts, negative review minutes/rates, negative runtime USD, or `usdToPkr <= 0` throws a validation error.

## 5. Non-Goals & Guardrails
- No API keys, secrets, or live network calls.
- No customer PII or real shop identifiers.
- `SPEC.md` is frozen once committed; do not alter `SPEC.md` while implementing `model.test.ts` or `model.ts`.