# Typed Tool Spec: Bank / Easypaisa Statement Line Parser & Dedup Normalizer

**Tool Name:** `parse_bank_easypaisa_statement`  
**Implementation Target:** `venture/product/src/tools/parse-statement.ts`  
**Tool Version:** `1.0.0`  
**Spec Status:** Approved by Founder (`Who Decided: Me`, `2026-12-30` — logged in [`venture/docs/decision-log.md`](../../../docs/decision-log.md))  
**Step:** Step 44 — Releases and Typed Tools (From Reasoning to Code)

---

## 1. Why This Activity Becomes Code (Experience-Record Frequency & Cost Analysis)

Reviewing Ledger Desk's monthly cash-basis close workload across retail fragrance/attar/cosmetics shops (`org_synth_alpha` & `org_synth_beta` experience records), three repeated worker activities are candidates for deterministic code:

| Repeated Activity Observed in Close Experience | Est. Frequency / Shop / Month | Baseline Model Cost / Shop / Month (`gemini-3.5-flash-lite`) | Suitable for Pure Code? | Decision |
| --- | :---: | :---: | :---: | :---: |
| **1. Bank / Easypaisa / JazzCash statement line parsing, minor-unit PKR conversion, channel tagging & dedup hashing** | **~120–180 lines/mo** (~`40–60` batched model turns/mo across shops) | **~$0.18 / shop / mo** (`~PKR 50.40/mo`; scales linearly with shop count — e.g. `$18/mo` at 100 shops) | **YES — 100% fixed tabular/regex/arithmetic rules** | **SELECTED (Step 44 Typed Tool #1)** |
| 2. Split supplier delivery-challan 48h pairing (`VIAL_DIST_02` pattern) | ~4–8 batches/mo | ~$0.015 / shop / mo | Partial (still needs ACCA tie-out check) | Deferred (stays company memory lesson) |
| 3. Month-end date / period arithmetic (`endOfMonthIsoDate`) | ~10–15 checks/mo | ~$0.008 / shop / mo | Already deterministic in `src/dsor/dates.ts` | Already code |

Converting Activity #1 from repeated LLM reasoning into a pure typed function eliminates **100% of statement-parsing model calls (`modelCalls === 0`)**, removes floating-point / date-format hallucination errors, and produces identical SHA-256 deduplication hashes on every replay.

---

## 2. Non-Negotiable Invariants

1. **Zero Model Calls (`modelCalls === 0`):** The tool MUST NOT call any LLM, AI Gateway, Workers AI, or external network endpoint. It is pure, synchronous-capable deterministic TypeScript + Zod 4.
2. **Exact Minor-Unit PKR Integer Math:** All monetary values are parsed from exact decimal strings into **integer paisa (`amountMinorPkr`)** (`1 PKR = 100 paisa`, e.g., `"2,450.50"` → `245050`, `"45,000"` → `4500000`). Floating-point `Number(x) * 100` rounding is forbidden; strings with `> 2` fractional digits are rejected as `INVALID_AMOUNT`.
3. **Exact ISO Dates (`YYYY-MM-DD`):** Supports standard Pakistani bank/wallet formats (`YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, `DD-MMM-YYYY` such as `28-Nov-2026`). Rejects impossible calendar dates (e.g., `2026-02-30`, `31/04/2026`) with `INVALID_DATE`. Flags rows outside `periodMonth` via `inPeriod: false` without silently dropping them.
4. **Never Silently Drop Rows (KSoR Rules 06 & 10):** Every non-header, non-blank line lands in **either** `parsedRows` (with explicit `isDuplicateInBatch` flag when repeated) **or** `malformedRows` (with structured `errorCode` + zero-PII `reason`). Nothing is hidden, excluded off-record, or auto-expensed.
5. **Privacy-Safe Output (Step 31 `FLOW-01`..`FLOW-15` Compatible):** Fixed-format personal identifiers (emails, PK mobile numbers `03XX-XXXXXXX` / `+92...`, CNICs `XXXXX-XXXXXXX-X`, IBANs `PK..`) appearing inside raw statement narrations are deterministically masked in `descriptionSanitized` and never echoed in `malformedRows.reason`.
6. **Tenant Boundary:** `orgId` is **never** accepted as tool input; the worker/server binds the caller's verified `orgId` from Better Auth + DB re-check. The parser is stateless and holds zero cross-tenant caches.

---

## 3. Input & Output Contracts (Zod 4)

### 3.1 Input Schema (`ParseStatementInputSchema`)

```ts
export const StatementSourceFormatSchema = z.enum([
  'meezan_csv',
  'hbl_csv',
  'easypaisa_csv',
  'jazzcash_csv',
  'generic_pipe_lines',
]);

export const ParseStatementInputSchema = z
  .object({
    sourceFormat: StatementSourceFormatSchema,
    periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
    currency: z.literal('PKR').default('PKR'),
    accountLabel: z.string().trim().min(1).max(64).default('shop-primary-account'),
    rawContent: z.string().min(1).max(500_000),
  })
  .strict();
```

**Supported Column Layouts (Header-Aware, Case-Insensitive):**
- `meezan_csv`: `Date,Description,Reference,Debit,Credit` (or `Posting Date,Particulars,Ref No,Debit,Credit,Balance`)
- `hbl_csv`: `Transaction Date,Narration,Ref,DR,CR`
- `easypaisa_csv`: `Date,Type,TID,Counterparty,Amount,Direction` (or `Date,Details,TID,Debit,Credit`)
- `jazzcash_csv`: `Date,Channel,TID,Description,Debit,Credit`
- `generic_pipe_lines`: `YYYY-MM-DD | DEBIT/CREDIT | AMOUNT | REFERENCE | DESCRIPTION`

### 3.2 Output Schema (`ParseStatementOutputSchema`)

```ts
export const StatementChannelTagSchema = z.enum([
  'ibft',
  'raast',
  'easypaisa',
  'jazzcash',
  'cash_deposit',
  'cash_withdrawal',
  'bank_fee',
  'cheque',
  'unknown',
]);

export const MalformedRowErrorCodeSchema = z.enum([
  'MISSING_COLUMNS',
  'INVALID_DATE',
  'INVALID_AMOUNT',
  'AMBIGUOUS_DIRECTION',
  'NEGATIVE_OR_ZERO_AMOUNT',
  'NON_PKR_CURRENCY',
  'UNPARSEABLE_ROW',
]);

export const NormalizedStatementRowSchema = z
  .object({
    lineNumber: z.number().int().positive(),
    isoDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    inPeriod: z.boolean(),
    direction: z.enum(['credit', 'debit']),
    amountMinorPkr: z.number().int().positive(),
    currency: z.literal('PKR'),
    channelTag: StatementChannelTagSchema,
    counterpartyTag: z.string().min(1).max(80),
    referenceCode: z.string().min(1).max(80).nullable(),
    descriptionSanitized: z.string().min(1).max(240),
    dedupHash: z.string().regex(/^[a-f0-9]{64}$/),
    isDuplicateInBatch: z.boolean(),
    duplicateOfLineNumber: z.number().int().positive().nullable(),
  })
  .strict();

export const MalformedStatementRowSchema = z
  .object({
    lineNumber: z.number().int().positive(),
    errorCode: MalformedRowErrorCodeSchema,
    reason: z.string().min(1).max(200),
  })
  .strict();

export const ParseStatementOutputSchema = z
  .object({
    toolName: z.literal('parse_bank_easypaisa_statement'),
    toolVersion: z.literal('1.0.0'),
    modelCalls: z.literal(0),
    sourceFormat: StatementSourceFormatSchema,
    periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
    currency: z.literal('PKR'),
    accountLabel: z.string().min(1).max(64),
    parsedRows: z.array(NormalizedStatementRowSchema),
    malformedRows: z.array(MalformedStatementRowSchema),
    summary: z
      .object({
        totalDataLines: z.number().int().nonnegative(),
        parsedCount: z.number().int().nonnegative(),
        uniqueCount: z.number().int().nonnegative(),
        duplicateInBatchCount: z.number().int().nonnegative(),
        outOfPeriodCount: z.number().int().nonnegative(),
        malformedCount: z.number().int().nonnegative(),
        totalCreditsMinorPkr: z.number().int().nonnegative(),
        totalDebitsMinorPkr: z.number().int().nonnegative(),
        netChangeMinorPkr: z.number().int(),
      })
      .strict(),
  })
  .strict();
```

---

## 4. Channel Tagging, Counterparty Normalization & Deterministic Dedup Hash

### 4.1 Deterministic Channel Classification Priority
1. Explicit format defaults (`easypaisa_csv` → `'easypaisa'` unless narration specifies `'raast'` / `'ibft'`; `jazzcash_csv` → `'jazzcash'` unless `'raast'` / `'ibft'`).
2. Keyword matching (case-insensitive, word-boundary):
   - `\braast\b` → `'raast'`
   - `\bibft\b|inter\s*bank|fund\s*transfer` → `'ibft'`
   - `easypaisa|telenor\s*micro` → `'easypaisa'`
   - `jazzcash|mobilink\s*micro` → `'jazzcash'`
   - `bank\s*charges|sms\s*alert|fed\s*on\s*fee|wht\s*on\s*fee|service\s*fee` → `'bank_fee'`
   - `cheque|chq\b` → `'cheque'`
   - `cash\s*dep|cdm\s*dep` → `'cash_deposit'`
   - `atm\s*wdl|cash\s*wdl|cash\s*withdraw` → `'cash_withdrawal'`
   - Fallback → `'unknown'` (never guesses a false channel).

### 4.2 Deterministic Counterparty Tagging
- Masks any fixed-format phone/CNIC/email/IBAN tokens first (`[PRIVATE_PHONE]`, `[SECRET]`, `[PRIVATE_EMAIL]`, `[BANK_ACCOUNT]`).
- Maps known deterministic operational patterns (`bank_fee` → `'bank_charges'`, `supplier`/`packaging`/`vial`/`attar` keywords → `'supplier_transfer'`, `petrol`/`fuel` → `'fuel_slip'`, `rent`/`shop rent` → `'shop_rent'`, `electric`/`k-electric`/`wapda`/`gas` → `'utility_provider'`, `cod`/`rider`/`delivery` → `'delivery_cod'`, else `'unclassified_counterparty'`).
- **Boundary:** `counterpartyTag` is a deterministic normalization hint only — accounting category classification and Suspense routing remain governed by KSoR Rules 01–20, DSoR, and `human:expert` ACCA sign-off.

### 4.3 Deterministic Dedup Hash (`dedupHash`)
Computed via SHA-256 (Web Crypto / Node `crypto`) over the canonical UTF-8 string:

```text
v1|<isoDate>|<direction>|<amountMinorPkr>|<channelTag>|<normalizedRefOrEmpty>|<normalizedDescKey>
```

- `normalizedRefOrEmpty`: trimmed uppercase alphanumeric reference code (or `""` if null).
- `normalizedDescKey`: lowercase collapsed-whitespace sanitized narration stripped of punctuation (first 80 chars).
- If a subsequent row in the same batch has an identical `dedupHash`, it is preserved in `parsedRows` with `isDuplicateInBatch: true` and `duplicateOfLineNumber` pointing to the first occurrence, and **excluded** from `summary.totalCreditsMinorPkr` / `summary.totalDebitsMinorPkr` so duplicate statement rows never inflate monthly totals.

---

## 5. Failure & Malformed-Row Test Matrix

| Case | Raw Input Example | Expected Behavior |
| --- | --- | --- |
| Valid Meezan IBFT credit | `28/11/2026,"IBFT FROM ATTAR BUYER REF 9912",IBFT-9912,,18500.50` | `parsedRows`: `isoDate: '2026-11-28'`, `direction: 'credit'`, `amountMinorPkr: 1850500`, `channelTag: 'ibft'`, `inPeriod: true` |
| Valid Easypaisa debit with commas | `15-Nov-2026,Easypaisa Transfer,EP-7741,Packaging Vendor,12,450.00,DEBIT` | `parsedRows`: `isoDate: '2026-11-15'`, `direction: 'debit'`, `amountMinorPkr: 1245000`, `channelTag: 'easypaisa'` |
| Exact duplicate row in batch | Identical line repeated on line 4 and line 5 | Both retained; line 5 has `isDuplicateInBatch: true`, `duplicateOfLineNumber: 4`; `summary.totalCreditsMinorPkr` counts it **once** |
| Out-of-period row | `02/12/2026` inside `periodMonth: '2026-11'` | Parsed with `inPeriod: false`; `summary.outOfPeriodCount` increments; never silently dropped |
| Invalid calendar date | `31/11/2026,...` or `2026-02-30,...` | `malformedRows`: `errorCode: 'INVALID_DATE'` |
| Ambiguous DR & CR both set | `2026-11-10,Transfer,REF1,5000,5000` | `malformedRows`: `errorCode: 'AMBIGUOUS_DIRECTION'` |
| Foreign currency | `2026-11-10,Wire,REF2,USD 250.00,` | `malformedRows`: `errorCode: 'NON_PKR_CURRENCY'` |
| Fractional paisa (>2 decimals) or negative | `2026-11-10,Fee,REF3,12.345,` or `-500` | `malformedRows`: `INVALID_AMOUNT` / `NEGATIVE_OR_ZERO_AMOUNT` |
| Missing columns | `2026-11-10,BrokenLineOnly` | `malformedRows`: `errorCode: 'MISSING_COLUMNS'` |
| Raw PII inside narration | Narration containing a PK mobile (`03XX-XXXXXXX`), CNIC (`XXXXX-XXXXXXX-X`), email (`local@domain`), or IBAN (`PKxx...`) | Masked in `descriptionSanitized`; zero raw canaries in output or malformed reasons |
| Zero model calls | Any call | `output.modelCalls === 0`; zero `fetch` / AI Gateway invocations |

---

## 6. Worker Integration & Tenant Impact

- **Worker & API surface:** Exposed in `venture/product/src/tools/parse-statement.ts`, registered in the worker tool catalog (`src/tools/index.ts`), wired into the worker close normalization path so statement rows execute via `parse_bank_easypaisa_statement` instead of LLM reasoning, and exposed via authenticated `POST /api/v1/tools/parse-statement` (rejects `viewer` role with `403`, derives `orgId` strictly from verified session + DB re-check).
- **Manifest inclusion:** Included by version (`parse_bank_easypaisa_statement@1.0.0`) inside immutable Step 44 release manifests (`worker_releases.manifest_json`) so the worker's toolset is versioned, canaried, and rolled back cleanly alongside company memory lessons.
- **Tenant impact:** Cuts statement-normalization LLM cost per close to **`$0.00`**, improves determinism (`100%` exact integer paisa & dedup hash), and never mixes data across companies.
