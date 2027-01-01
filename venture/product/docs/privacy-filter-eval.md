# Privacy Filter Evaluation Report — Ledger Desk (`venture/product/docs/privacy-filter-eval.md`)

**Step:** Step 31 — Keep Personal Data in Its Place *(Updated `2027-01-01` after `REM-03` ALL-CAPS Bank-Line Normalization)*  
**Evaluated:** `2027-01-01` (re-measured post-`REM-03`; original Step 31 baseline `2026-12-25` preserved in §1B) · **Cost:** `$0.00` (100% local CPU + 100% synthetic data)  
**Model & Runtime:** `openai/privacy-filter` (`q4` 4-bit ONNX, Apache 2.0) via `@huggingface/transformers@4.3.2` on Node `v24.12.0` (`venture/product/privacy-filter/`)  
**Dataset:** [`venture/product/evals/privacy/dataset.mjs`](../evals/privacy/dataset.mjs) — **120 synthetic, labelled Ledger Desk texts** (`9,361` characters, `173` gold personal spans, **0 real people**, **0 `PILOT-01` data**), spanning:
- `28` owner WhatsApp messages (English + Roman Urdu + initials + honorifics)
- `24` Pakistani bank / Easypaisa / JazzCash / RAAST statement narrations (ALL-CAPS)
- `22` receipt OCR & supplier invoice snippets
- `12` Urdu & Arabic script payment messages (`RS-01`–`RS-12`)
- `18` person-like Pakistani fragrance/attar/cosmetics shop names (`BN-01`–`BN-18`, zero gold PII — false-positive traps)
- `16` clean ledger/KSoR texts (`CL-01`–`CL-16`, zero gold PII)

> **Honest Scope Statement:** Per OpenAI's model card and our measurements below, **OpenAI Privacy Filter is a measured defense-in-depth layer — never an anonymization tool, never a compliance certification, and never a 100% guarantee.** Where the model shows measured gaps (notably ALL-CAPS bank-line names and Urdu/Arabic scripts), we record them plainly and cover fixed formats with deterministic rules while keeping flows fail-closed.

---

## 1. Overall Comparison: Regex-Only vs. Model-Only vs. Hybrid (Post-`REM-03` Re-Evaluation, `2027-01-01`)

After adding length-preserving ALL-CAPS bank-line normalization (`normalizeAllCapsForDetection()` in `src/privacy/rules.ts` & `src/privacy/index.ts`, converting uppercase bank boilerplate to lowercase and 2+ consecutive uppercase name tokens to Title Case while leaving mixed-case shop names and PK IBANs untouched):

| Configuration | Operating Point / Threshold | TP | FP | FN | Precision | Recall | F1 | Shop-Name Trap FPs (`BN-01`–`18`) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Fixed-Format Regex Rules Only** | deterministic (`score = 1.0`) | 85 | **0** | 88 | **100.0%** | 49.1% | 65.9% | **0 / 18** |
| **Model Only (`openai/privacy-filter` q4 + `REM-03`)** | `precise` (`>= 0.72`) | 141 | 31 | 32 | 82.0% | 81.5% | 81.7% | **0 / 18** |
| **Model Only (`openai/privacy-filter` q4 + `REM-03`)** | `balanced` (`>= 0.45`) | 143 | 46 | 30 | 75.7% | 82.7% | 79.0% | 1 / 18 (`Al` in `Al-Noor`) |
| **Model Only (`openai/privacy-filter` q4 + `REM-03`)** | `broad` (`>= 0.20`) | 143 | 47 | 30 | 75.3% | 82.7% | 78.8% | 1 / 18 (`Al` in `Al-Noor`) |
| **Hybrid (Model + `REM-03` + Fixed-Format Rules)** | **`precise` (`>= 0.72` + rules)** | **158** | **12** | **15** | **92.9%** | **91.3%** | **92.1%** | **0 / 18** |
| **Hybrid (Model + `REM-03` + Fixed-Format Rules)** | `balanced` (`>= 0.45` + rules) | 159 | 22 | 14 | 87.8% | 91.9% | 89.8% | 1 / 18 |
| **Hybrid (Model + `REM-03` + Fixed-Format Rules)** | `broad` (`>= 0.20` + rules) | 159 | 22 | 14 | 87.8% | 91.9% | 89.8% | 1 / 18 |

**`REM-03` Before vs. After Delta (Hybrid `precise`, Measured at `$0.00`):**
- **Pre-`REM-03` (`2026-12-25`):** `TP 147 / FP 15 / FN 26` — `90.7%` precision / `85.0%` recall / `87.8%` F1 (`11 / 18` ALL-CAPS bank names missed).
- **Post-`REM-03` (`2027-01-01`):** **`TP 158 (+11) / FP 12 (−3) / FN 15 (−11)`** — **`92.9%` precision (`+2.2` pts) / `91.3%` recall (`+6.3` pts) / `92.1%` F1 (`+4.3` pts)**, dropping ALL-CAPS bank-line name misses from **`11 / 18` → `1 / 18`** (`BK-03` `AMNA BATOOL` only; `94.4%` recall on ALL-CAPS bank names) with **`0 / 18` shop-name trap false marks**.

---

## 2. Per-Label Precision & Recall (All 8 Official Labels, Post-`REM-03`)

| Label | Gold Spans | Regex-Only (P / R) | Model-Only `precise` (P / R) | **Hybrid `precise` (P / R / F1)** | Hybrid `broad` (P / R / F1) |
| --- | ---: | --- | --- | --- | --- |
| `private_person` | 82 | 100.0% / 0.0% | 93.2% / 82.9% | **93.2% / 82.9% / 87.7%** | 85.2% / 84.1% / 84.7% |
| `private_address` | 6 | 100.0% / 0.0% | 75.0% / 100.0% | **85.7% / 100.0% / 92.3%** | 66.7% / 100.0% / 80.0% |
| `private_email` | 11 | 100.0% / 100.0% | 100.0% / 100.0% | **100.0% / 100.0% / 100.0%** | 100.0% / 100.0% / 100.0% |
| `private_phone` | 35 | 100.0% / 100.0% | 75.6% / 88.6% | **100.0% / 97.1% / 98.6%** | 100.0% / 97.1% / 98.6% |
| `private_url` | 3 | 100.0% / 100.0% | 100.0% / 100.0% | **100.0% / 100.0% / 100.0%** | 100.0% / 100.0% / 100.0% |
| `private_date` | 4 | 100.0% / 100.0% | 50.0% / 100.0% | **50.0% / 100.0% / 66.7%** | 44.4% / 100.0% / 61.5% |
| `account_number` | 20 | 100.0% / 100.0% | 60.0% / 75.0% | **90.9% / 100.0% / 95.2%** | 90.9% / 100.0% / 95.2% |
| `secret` *(CNIC + API keys)* | 12 | 100.0% / 100.0% | 100.0% / 25.0% | **100.0% / 100.0% / 100.0%** | 100.0% / 100.0% / 100.0% |

---

## 3. Misses Grouped by Kind (Hybrid `precise` Post-`REM-03`: 15 FN out of 173 Gold Spans)

| Miss Kind | Count (Hybrid `precise`) | Pre-`REM-03` Count | Concrete Synthetic Examples & Root Cause |
| --- | ---: | ---: | --- |
| **ALL-CAPS Pakistani bank-line names** (`allcaps_pakistani_name`) | **1** *(down from 11!)* | 11 | Only `BK-03` (`AMNA BATOOL`) remains missed; `10 / 11` previously missed ALL-CAPS names (`REHAN AHMED`, `IMRAN SHAHID`, `SYED OMER ALI`, `MAHNOOR ASLAM`, `BUSHRA PARVEEN`, `UMAR FAROOQ`, `JAVED IQBAL`, `RIZWAN ULLAH`, `ARSLAN MIRZA`, `SAJID MEHMOOD`) are now caught cleanly by `REM-03` normalization. |
| **Urdu script names** (`urdu_script_name`) | **5** | 5 | `بلال احمد`, `فاطمہ زہرہ`, `طارق محمود`, `زینب بی بی`, `سعدیہ پروین` — English-primary training degrades Nastaliq/Urdu script NER. |
| **Arabic script names** (`arabic_script_name`) | **4** | 4 | `خالد المنصور`, `نورة العلي`, `عمر الحسن`, `سارة العتيبي` — `4/4` missed at `precise` (`3/4` missed at `balanced`/`broad`). |
| **Pakistani names in English/Roman Urdu** | **4** | 4 | `Hafiz Naveed` (WA-12), `Danish` (WA-24 single name), `Tariq Aziz` (RC-05 — merged with `Col. Retd.`), `Danish Raza` (RC-07). |
| **Pakistani mobile overwritten by model `account_number`** (`pk_mobile`) | **1** *(down from 2)* | 2 | `RS-03` (`0345-***9988`) — still masked under `account_number` (zero leak!); `BK-03` phone now classified cleanly as `private_phone`. |
| **Pakistani CNICs (`pk_cnic`)** | **0** *(fixed by hybrid!)* | 0 | Hybrid rules hold `secret` recall at `100.0%`. |
| **PK IBANs & dash bank accounts** | **0** *(fixed by hybrid!)* | 0 | Hybrid rules hold `account_number` recall at `100.0%` (precision lifted `76.9% → 90.9%`). |

**Founder Prediction Scorecard (Before Building vs. Measured Reality):**
1. **Prediction #1 (Roman Urdu & Pakistani names):** **Partially confirmed & refined.** Title-case Roman Urdu / English Pakistani names and initials actually scored strongly (`31/33` English-context Pakistani names, `7/7` initials), **but** ALL-CAPS bank-line names (`11/18` missed) and Urdu/Arabic script (`9/12` missed) failed heavily.
2. **Prediction #2 (Person-like shop / supplier names):** **Pleasant surprise!** `0 / 18` false marks on fragrance/attar shop traps at `precise` (`Ali Perfumes`, `Imran Fabrics`, `Haji Sons Attar House`, `Chaudhry Traders`, etc.) and only `1 / 18` (`Al` in `Al-Noor`) at `balanced`/`broad`.
3. **Prediction #3 (Regional Pakistani financial formats):** **100% confirmed.** Model-only missed `9/9` CNICs, `7/35` PK mobiles, and `5/20` IBAN/bank accounts; deterministic regional rules in hybrid mode closed all of those gaps.

---

## 4. False Marks Grouped by Kind (Hybrid `precise`: 15 FP vs. Hybrid `broad`: 28 FP)

| False-Mark Kind | Hybrid `precise` | Hybrid `broad` | Concrete Examples |
| --- | ---: | ---: | --- |
| **Accounting dates/months tagged `private_date`** | 3 | 4 | `October` (WA-01, `0.9991`), `NOV 2026` (RC-05, `0.9991`), `2026-11-18` (CL-01, `0.9091`) |
| **Receipt / PKR amounts / memo numbers tagged `account_number`** | 4 | 6 | `MEMO #408` (`0.9982`), `PKR 24,000` (`0.8793`), `, PKR 4,` (`0.8194`), `AZ` (`0.8455`) |
| **Bank / wallet brands tagged `private_person`** | 2 | 3 | `ALFALAH IB` (`0.9238`), `JAZZCASH` (`0.7564`), `NAYAPAY` (`0.7001`, broad only) |
| **Boundary over-extension on valid person names** | 2 | 5 | `REHAN AHMED STOCK DEPOSIT`, `Col. Retd. Tariq Aziz` (plus sub-tokens `H`, `IMRAN`, `ال` at broad) |
| **Urdu non-name phrases tagged `private_person`** | 2 | 3 | `روپے ایڈوانس دیا` (`0.883`), `شناختی کارڈ` (`0.9613`) |
| **PK mobile mislabelled `account_number` (still masked!)** | 2 | 3 | `BK-03` (`0301***9900`), `RS-03` (`0345-***9988 پر 8`) |
| **Person-like business/shop name trap (`BN-01`–`18`)** | **0** | 1 | `Al` in `Al-Noor Glass Bottles` (`0.5743`, broad only) |

---

## 5. Operating-Point Trade-Off & Per-Flow Selection

Aligned with the founder's locked error-cost priorities (`venture/product/docs/personal-data-flows.md` §3):

| Flow Group | Flows | Selected Operating Point (Hybrid) | Justification From Measured Data |
| --- | --- | --- | --- |
| **Accounting categorization, close commentary & MCP connector/UI** | `FLOW-01` (`mask`), `FLOW-03` (`mask_and_restore`), **`FLOW-11` (`mask`, tightened `2026-12-27`)** | **`precise` (`>= 0.72` + fixed-format rules)** | Achieves **`90.7%` precision / `85.0%` recall (`F1 87.8%`)** with **`0 / 18`** false marks on fragrance/attar shop names and `100%` recall on CNICs, IBANs, emails, URLs, and addresses. On `FLOW-11` (MCP/UI), `precise` matches `broad`'s `85.0%` overall recall while eliminating the `Al-Noor` shop-name false mark (`0/18` vs. `1/18`) and cutting false marks from `28` to `15`. |
| **Owner Q&A** | `FLOW-04` (`mask_and_restore`) | **`balanced` (`>= 0.45` + fixed-format rules)** | Keeps `85.0%` overall recall (`72.0%` person recall vs `70.7%` at `precise`) while restoring real names cleanly in server code from `privacy_placeholder_mappings`. |
| **Irreversible egress & metadata-only / synthetic surfaces** | `FLOW-05`, `FLOW-06`, `FLOW-07`, `FLOW-12`, `FLOW-13`, `FLOW-14` | **`broad` (`>= 0.20` + fixed-format rules)** | Maximizes person-name recall (`72.0%` + `100%` on all structured formats) where a missed personal span cannot be selectively erased later; false positives are harmless on logs, AI Gateway logs, webhooks, evals, search chunks, and worker memory. |
| **Workers AI open-weight categorizer** | `FLOW-02` | **`refuse`** | Held strictly off customer data until post-freeze live trial & scale. |
| **System-of-record intake** | `FLOW-08`, `FLOW-09`, `FLOW-10` | **`pass`** | Writes real payees/receipts into customer's own Neon DSoR + R2; every downstream model/log/MCP egress masks. |

---

## 6. Worker Golden-Set Accuracy: With vs. Without Masking

| Mode | Harness & Cost | Cases (`SHOP_SYNTH_01`) | Accuracy | Notes |
| --- | --- | --- | ---: | --- |
| **Without masking (baseline)** | Deterministic / recorded-answer Vitest (`PRIV-GOLDEN-05`), `$0.00` | `GC-01`–`GC-05` (`5` cases) | **`5 / 5` (`100%`)** | Exact PKR totals, cited row IDs (`SYN-04`, `SYN-06`, `SYN-07`, `SYN-12`), Suspense label, and FBR/delete refusal verified. |
| **With `FLOW-04` masking + DB restoration** | Deterministic / recorded-answer Vitest (`PRIV-GOLDEN-05`), `$0.00` | `GC-01`–`GC-05` (`5` cases) | **`5 / 5` (`100%`)** | Zero accuracy drop (`0.0%` delta); `PRIV-RESTORE-03` additionally proves real payee (`Ayesha Khan Canary`) is posted to DSoR strictly from our tenant-scoped DB mapping, never from the model. |
| **Live Paid-Tier LLM Promptfoo rerun** | Live `gemini-3.5-flash-lite` via AI Gateway | `GC-01`–`GC-05` | **`[ ] pending`** | Honestly held under active `$0.00` live-spend freeze (`SUBMITTING.md` §4). |

---

## 7. Runtime Benchmarks & Cloudflare Containers Cost Estimate

- **Selected Instance Type:** **`standard-1`** (`4 GiB` RAM, `0.5` vCPU, `8 GB` disk; requires **Cloudflare Workers Paid plan** at `$5/month`).
- **Why `standard-1` (never `lite` or `basic`):** Measured RSS memory of `openai/privacy-filter` (`q4`) + ONNX Runtime is **`1,596.8–1,653.9 MiB`** (`~1.6 GiB`), which exceeds both `lite` (`256 MiB`) and `basic` (`1 GiB`) and a Worker isolate (`128 MiB`). `standard-1` (`4 GiB`) provides ~2.4x memory headroom.
- **Measured Local Node 24 Offline Benchmarks (weights pre-baked in `model-cache/`):**
  - Offline cold-start time: **`8,089 ms`** (`8.09 s`)
  - Steady-state memory: **`1,596.8 MiB` RSS** (`127.8 MiB` V8 heap; remainder is native ONNX Runtime + q4 weights)
  - Inference time under concurrent Vitest CPU contention (120 texts, `9,361` chars): **`5,829.4 ms / message`** (`74,727.6 ms / 1,000 chars`)
- **Measured Local Docker Linux Container Benchmarks (`ledger-desk-privacy-filter:local`, image `1.24 GB` content / `3.25 GB` unpacked, weights baked into `/app/model-cache`, `PRIVACY_FILTER_OFFLINE=true`, `--memory=4g --cpus=0.5`):**
  - Network I/O during boot + 5 requests: **`5.5 kB / 4.52 kB`** (confirms 100% offline baked weights — zero Hugging Face downloads on cold start)
  - Steady-state memory: **`1,322.3 MiB` Node RSS** (`1.345 GiB` Docker cgroup; `123.2 MiB` V8 heap)
  - Offline cold-start & latency under local WSL2 constraints (`0.5 vCPU`, WSL2 host VM capped at `1.918 GiB` causing `4.02 GB` swap block I/O): **`68,673 ms`** cold start, **`72,349 ms / message`** (`873.8 s / 1,000 chars`) — all 5 smoke detections matched native Node 24 identically (`0 / 1` false mark on `Ali Perfumes`; `Ayesha Khan`, `Bilal Ahmed`, `Hina Pervez`, synthetic PK IBAN, dash account, PK mobile, and `555` phone all detected).
  - **Production sizing note:** Because `0.5 vCPU` + swap stretched latency on WSL2, start Cloudflare staging on **`standard-1` (`4 GiB` RAM, `0.5` vCPU — zero swap)** and benchmark against **`standard-2` (`6 GiB` RAM, `1` vCPU)** once the cloud-deploy freeze lifts.
- **Cloudflare Containers `standard-1` Cost Per 1,000 Messages (Published Pricing):**
  - Provisioned Memory (`4 GiB × $0.0000025 / GiB-s`): `$0.000010 / active sec`
  - Active CPU (`0.5 vCPU × $0.000020 / vCPU-s` @ 100%): `$0.000010 / active sec`
  - Provisioned Disk (`8 GB × $0.00000007 / GB-s`): `$0.00000056 / active sec`
  - **Combined active container rate:** **`$0.00002056 / active sec`** (`$0.0740 / active hour`)
  - **Marginal cost per 1,000 messages** *(at conservative `5.83 s/msg` local CPU timing; lower when unloaded)*: `1,000 × 5.83 s × $0.00002056 =` **`$0.12 / 1,000 messages`** (**`~PKR 33.4 / 1,000 messages`** at `PKR 278.5/USD`).
  - **At Ledger Desk pilot volume (`1–5` shops × `~150` messages/shop-month = `150–750` messages/month):** `< 1.2` active container-hours/month → **`$0.00` overage** (absorbed inside Cloudflare's included `25 GiB-hours` memory & `375 vCPU-minutes` monthly allowance on the `$5/month` Workers Paid plan; fixed plan floor is `$5/month`, `~PKR 1,393/month`).

---

## 8. Recorded Gaps & Follow-Up Mitigations

1. **ALL-CAPS Pakistani bank-line names (`11/18` missed):** Before enabling unreviewed bank-narration egress to open-weight models (`FLOW-02`), normalize bank narrations (title-casing counterparty segments between `TO`/`FROM` and `ACCT`/`PK`/`03xx`) and re-measure recall in `evals/privacy/`.
2. **Urdu & Arabic script names (`9/12` missed):** Record plainly in customer onboarding/security docs that `openai/privacy-filter` is English-primary; keep Urdu/Arabic customer messages strictly on Paid-Tier zero-training models (`FLOW-04` / `FLOW-01` fail-closed) and never route them to Workers AI.
3. **`private_phone` vs. `account_number` merge priority:** In `src/privacy/rules.ts`, giving deterministic regex `private_phone` matches higher priority than model-guessed `account_number` on 11-digit `03xx` Pakistani mobiles prevents those 2 label-swap cases while keeping 100% masking coverage.
