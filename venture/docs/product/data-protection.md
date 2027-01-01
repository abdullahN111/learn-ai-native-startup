# Data Protection & Measured Privacy Filter — Buyer Brief (`venture/docs/product/data-protection.md`)

**Audience:** Enterprise Security Leads, Privacy Officers, Accounting Partners, and Shop Owners  
**Measurement Source:** [`venture/product/docs/privacy-filter-eval.md`](../../product/docs/privacy-filter-eval.md) · [`venture/product/docs/personal-data-flows.md`](../../product/docs/personal-data-flows.md) · [`venture/docs/security/subprocessors.md`](../security/subprocessors.md)

> **Plain-English Honesty Statement:** Ledger Desk runs a self-hosted, measured **Privacy Filter** as a **defense-in-depth control** before personal text reaches external AI models, search indexes, memory, logs, or MCP outputs. **It is NOT an anonymization tool, NOT a compliance certification, and NOT a 100% guarantee.** Below are our exact measured scores and exact measured limits so your security team can evaluate us on facts, not claims.

---

## 1. How the Step 31 Privacy Filter Works

1. **Self-Hosted on Our Own Infrastructure (Zero OpenAI Subprocessor Copies):**
   - Ledger Desk runs **`openai/privacy-filter`** (`q4` 4-bit ONNX, Apache 2.0) combined with deterministic Pakistani & regional format rules (CNICs, Pakistani `03xx` mobile numbers, PK IBANs, dash bank accounts, emails, URLs, API keys).
   - Model weights are pre-baked offline inside our own container runtime (local Node 24/Docker in dev; **Cloudflare Containers `standard-1`** in production, `PRIVACY_FILTER_OFFLINE=true`, verified `0` outbound calls to OpenAI or Hugging Face).
   - **OpenAI is NOT a subprocessor** for this filter; **Cloudflare** (our container host) is listed on [`subprocessors.md`](../security/subprocessors.md).
2. **Scoped Numbered Placeholders & 14-Day Auto-Expiry:**
   - Before text leaves our infrastructure for categorization (`FLOW-01`), close commentary (`FLOW-03`), owner Q&A (`FLOW-04`), MCP outputs (`FLOW-11`), search indexing (`FLOW-13`), or worker memory/experience (`FLOW-14`/`FLOW-15`), detected personal spans are replaced with deterministic numbered placeholders (e.g., `[PRIVATE_PERSON_1]`).
   - Where human-readable restoration is required (`FLOW-03`/`FLOW-04`), real values are restored strictly in server code from Forced-RLS `privacy_placeholder_mappings` — never from the LLM — and those mappings expire automatically after **14 days** (or immediately on deletion).
3. **Fail-Closed Design:**
   - If the privacy filter container is unavailable on irreversible egress flows (`FLOW-13` search embeddings, `FLOW-14`/`FLOW-15` memory/experience), Ledger Desk **fails closed** (`refuse_indexing` / hold) rather than sending unmasked text.
   - Real customer records are processed strictly on **Paid-Tier zero-training model APIs** (`Used to improve our products: No`), with Cloudflare AI Gateway payload logging disabled (`0` days) and `cf-aig-skip-cache: true`.

---

## 2. Measured Performance (`120` Synthetic Ledger Desk Texts · `173` Gold Personal Spans — Post-`REM-03`, `2027-01-01`)

Evaluated locally at `$0.00` on 100% synthetic Ledger Desk WhatsApp messages, Pakistani bank/Easypaisa/JazzCash/RAAST statements (with `REM-03` length-preserving ALL-CAPS bank-line Title-Case normalization), receipts, Urdu/Arabic scripts, and `18` person-like fragrance/attar shop-name false-positive traps (`Ali Perfumes`, `Haji Sons Attar House`, etc.):

| Configuration & Flows | Precision | Recall | F1 | Shop-Name Trap False Marks (`BN-01`–`18`) |
| --- | ---: | ---: | ---: | :---: |
| Fixed-format regex rules only | `100.0%` | `49.1%` | `65.9%` | `0 / 18` |
| Model only (`openai/privacy-filter` q4 + `REM-03`, `precise >= 0.72`) | `82.0%` | `81.5%` | `81.7%` | `0 / 18` |
| **Hybrid `precise` (`>= 0.72` + `REM-03` + rules)** — `FLOW-01`, `FLOW-03`, `FLOW-11` (MCP/UI) | **`92.9%`** *(up from `90.7%`)* | **`91.3%`** *(up from `85.0%`)* | **`92.1%`** *(up from `87.8%`)* | **`0 / 18`** |
| **Hybrid `balanced` (`>= 0.45` + `REM-03` + rules)** — `FLOW-04` (Owner Q&A restore) | **`87.8%`** | **`91.9%`** | **`89.8%`** | `1 / 18` |
| **Hybrid `broad` (`>= 0.20` + `REM-03` + rules)** — `FLOW-05`–`07`, `FLOW-12`–`15` (logs, search, memory) | **`87.8%`** | **`91.9%`** | **`89.8%`** | `1 / 18` |

### Per-Label Recall Highlights (Hybrid `precise`, Post-`REM-03`)
- **`100.0%` recall:** Pakistani CNICs & API keys (`secret`), IBANs & bank accounts (`account_number`, precision lifted `76.9% → 90.9%`), emails (`private_email`), URLs (`private_url`), street addresses (`private_address`), and personal dates (`private_date`).
- **`97.1%` recall (`100.0%` precision):** Phone numbers (`private_phone` — remaining 1 span `RS-03` was still masked under `account_number`, zero raw leak).
- **`82.9%` recall (`93.2%` precision; `84.1%` recall at `broad`):** Person names (`private_person`, up `+12.2` pts recall from `70.7%` pre-`REM-03`).
- **Zero Worker Accuracy Drop:** Golden-set close accuracy remained **`5 / 5` (`100%`)** with masking + server-side restoration enabled (`0.0%` delta in local deterministic eval; live Paid-Tier Promptfoo rerun awaits freeze lift).

---

## 3. Honest Measured Limits & Active Mitigations

Every buyer receives these exact measured limits upfront:

| Measured Limit | Exact Measured Miss Rate | How Ledger Desk Mitigates It |
| --- | :---: | --- |
| **ALL-CAPS Pakistani bank-line names** *(code fix `REM-03` shipped `2027-01-01`)* | **`1 / 18` missed** *(reduced from `11 / 18`!)* | `normalizeAllCapsForDetection()` in `src/privacy/rules.ts` catches `17 / 18` (`94.4%`) ALL-CAPS bank names (only `BK-03` `AMNA BATOOL` missed) with `0 / 18` shop-name FPs; staging `standard-1` container deploy still awaits freeze lift. |
| **Urdu & Arabic script names** (e.g., `بلال احمد`, `خالد المنصور`) | **`9 / 12` missed** (`5/5` Urdu, `4/4` Arabic at `precise`) | Model is English-primary; Urdu/Arabic customer messages stay strictly on Paid-Tier zero-training models (`FLOW-01`/`FLOW-04`) and are **never** sent to open-weight models. |
| **Cloudflare Container `standard-1` Production Deploy** | Local Docker/Node verified (`1.32–1.60 GiB` RSS); staging deploy pending | Tracked under Step 15 deploy freeze (`REM-03`); requires Workers Paid plan (`standard-1`: `4 GiB` RAM, `0.5` vCPU — never `lite`/`basic`). |
| **Not Legal Anonymization** | Pseudonymization / redaction only | Paired with contractual Paid-Tier zero-training terms, vendor DPAs (`REM-01`), Forced RLS, `14-day` mapping TTL, and verified deletion (`data-and-deletion.md`). |
