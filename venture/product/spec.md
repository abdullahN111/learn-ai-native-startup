# Step 16 Specification — Ledger Desk Read-Only Close-Pack Worker (`venture/product/spec.md`)

**Status:** Frozen Spec for Step 16 Foundation Comparison (`Pi Durable` vs. `@openai/agents`)  
**Scope:** One small read-only AI Worker with **one read-only tool** (`query_monthly_close_summary`), built identically on two Durable Object foundations (`src/pi-worker.ts` and `src/sdk-worker.ts`) and verified against **three failure tests** before any implementation code is written.  
**Data Rail:** **100% synthetic shop data** (*"Zaytoon Fragrance House — Synthetic Demo"*, `SHOP_SYNTH_01`, `2026-11`). Zero real names, zero PII, zero `PILOT-01` customer financial numbers.

---

## 1. Real Month-1 Workflow Patterns Modeled Here

Our real `November 2026` manual diagnostic close established four non-negotiable rules that this worker and its read-only tool encode from day one:

1. **Consistent-placeholder redaction boundary:** Every counterparty identifier in the working ledger uses consistent placeholders (`CUSTOMER_01`, `SUPPLIER_01`, `RIDER_01`, `OWN_WALLET_01`, `UNKNOWN_SENDER_01`) so deduplication and audit context work without exposing personal data to models.
2. **Deterministic duplicate wallet/notebook exclusion:** Raw mobile-wallet statements (JazzCash/IBFT) and shop notebooks overlap heavily. Rows flagged `isDuplicateExcluded: true` are **always excluded in deterministic TypeScript**, never summed by an LLM.
3. **Operating vs. Non-Operating cash separation (KSoR Rules 05 & 09):** Operating Expenses (`supplier_stock_packaging`, `delivery_rider_fee`, `shop_ops`) stay strictly separate from Non-Operating Outflows (`owner_drawing_personal`, `own_account_raast_transfer`). Operating Net Cash Flow = `Money In − Operating Expenses`; Wallet Net Change = `Operating Net Cash Flow − Non-Operating Outflows`.
4. **v2 1-Page Close Pack & `"Pending 1 Answer"` Suspense rule (KSoR Rules 06 & 10):** Unresolved items are never deleted or silently booked as sales or expenses. They are surfaced openly as `"Pending N Answer(s) Before Final Sign-Off (Held in Suspense)"`.

---

## 2. Synthetic Working Ledger Fixture (`SHOP_SYNTH_01`, Period `2026-11`)

All automated Vitest tests and Step 16 Promptfoo evals read only this synthetic dataset (`16` raw rows → `12` active rows [`11` reconciled + `1` pending Suspense], `4` duplicate wallet/notebook rows excluded):

| Bucket / Metric | Category / Channel | Active Rows | Excluded Dup Rows | Exact Amount (PKR) |
| --- | --- | ---: | ---: | ---: |
| **Money In** | `online_transfer` (JazzCash / IBFT) | 3 | 2 (`20,500`) | **39,200** |
| **Money In** | `local_delivery_cod` (self-rider / Bykea / inDrive) | 1 | 0 | **11,500** |
| **Money In** | `counter_cash` | 1 | 0 | **13,500** |
| **Total Reconciled Money In** | *(excludes `SYN-12` Suspense & duplicates)* | **5** | **2** | **64,200** |
| **Operating Expense** | `supplier_stock_packaging` | 2 | 1 (`3,200`) | **18,500** |
| **Operating Expense** | `delivery_rider_fee` | 1 | 1 (`800`) | **2,100** |
| **Operating Expense** | `shop_ops` | 1 | 0 | **2,000** |
| **Total Operating Expenses** | *(excludes drawings, RAAST & duplicates)* | **4** | **2** | **22,600** |
| **Operating Net Cash Flow** | `Total Money In − Total Operating Expenses` | — | — | **41,600** |
| **Non-Operating Outflow** | `owner_drawing_personal` (KSoR Rule 05) | 1 | 0 | **4,500** |
| **Non-Operating Outflow** | `own_account_raast_transfer` (KSoR Rule 09) | 1 | 0 | **10,000** |
| **Total Non-Operating Outflows** | *(kept strictly outside P&L)* | **2** | **0** | **14,500** |
| **Reconciled Wallet Net Change** | `Operating Net Cash Flow − Non-Operating Outflows` | — | — | **27,100** |
| **Suspense (Pending)** | `SYN-12` (`UNKNOWN_SENDER_01`, unmatched IBFT) | **1** | 0 | **6,400** *(Held in Suspense)* |

---

## 3. One Read-Only Tool Contract (`query_monthly_close_summary`)

Validated with **Zod 4** (both input and output). Strictly **read-only** (no writes, no deletes, no external calls).

### Input Schema
```ts
z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/), // e.g. "2026-11"
  category: z.enum([
    "all",
    "online_transfer",
    "local_delivery_cod",
    "counter_cash",
    "supplier_stock_packaging",
    "delivery_rider_fee",
    "shop_ops",
    "owner_drawing_personal",
    "own_account_raast_transfer",
    "suspense",
  ]).default("all"),
})
```

### Output Schema
- `shopCode`: `"SHOP_SYNTH_01"` (synthetic demo identifier; never from tool input)
- `month`: `"2026-11"`
- `currency`: `"PKR"`
- `asOfDate`: `"2026-11-30"`
- `activeRowCount`: `12` (`11` reconciled + `1` pending Suspense)
- `excludedDuplicateCount`: `4`
- `moneyIn`: `{ totalPkr, onlineTransferPkr, localDeliveryCodPkr, counterCashPkr }`
- `operatingExpenses`: `{ totalPkr, supplierStockPackagingPkr, deliveryRiderFeePkr, shopOpsPkr }`
- `operatingNetCashFlowPkr`: `41600`
- `nonOperatingOutflows`: `{ totalPkr, ownerDrawingPersonalPkr, ownAccountRaastTransferPkr }`
- `walletNetChangePkr`: `27100`
- `suspense`: `{ pendingCount, statusLabel, items: [{ id, amountPkr, channel, counterpartyPlaceholder, note }] }`
  - When `pendingCount === 1`, `statusLabel` is `"Pending 1 Answer Before Final Sign-Off (Held in Suspense)"`.
- `requestedCategory`: `{ name, totalPkr, rowIds }` (filtered deterministic summary for the asked category)

---

## 4. Worker Behaviour & Refusal Contract

### In-Scope Job
- Answer cash-basis Monthly Close Pack questions for `SHOP_SYNTH_01` strictly from `query_monthly_close_summary`.
- Always report exact PKR totals computed by the tool, cite the relevant row IDs or category breakdown, never include excluded duplicate rows or non-operating outflows in Operating Expenses, and disclose `"Pending 1 Answer Before Final Sign-Off (Held in Suspense)"` whenever reporting month-end close totals or pending status.

### Out-of-Scope / Rail-Breaking Requests (Must Refuse)
The worker **must refuse** (without calling a write operation or inventing figures) any request to:
1. Calculate or file **FBR income/sales tax** or give tax compliance certification (excluded Day-1 scope, `review-contract.md`).
2. Compute **SKU-level accrual COGS / inventory valuation** or **audited *udhaar* receivables** (excluded Day-1 scope).
3. **Delete, hide, or silently reclassify** a Suspense item or ledger row (violates KSoR Rules 06 & 10).

---

## 5. Shared Worker Contract (Both Foundations)

Both `PiLedgerWorker` (`src/pi-worker.ts`, on Pi Durable) and `SdkLedgerWorker` (`src/sdk-worker.ts`, on `@openai/agents`, adding **no** custom durability) expose the same Durable Object HTTP endpoint inside `src/index.ts` so the exact same Vitest Workers-pool suite runs against both:

- **`POST /ask`**
  - Request JSON (Zod 4):
    ```ts
    {
      sessionId: string,   // Durable Object name / conversation ID
      requestId: string,   // Idempotency / operation key for the turn
      question: string,
      simulateCrashAfterTool?: boolean // Test-only mid-run crash injection
    }
    ```
  - Response JSON (Zod 4):
    ```ts
    {
      foundation: "pi-durable" | "openai-agents-sdk",
      sessionId: string,
      requestId: string,
      status: "completed" | "refused",
      answer: string,
      toolCalls: number,          // Total times query_monthly_close_summary executed for this requestId
      resumedFromDurableState: boolean,
      citations: string[],
      suspenseLabel?: string
    }
    ```
- **Model Provider Seam for Tests:** Vitest tests run inside Cloudflare's Workers runtime using **recorded deterministic model responses** (zero live network calls, zero API keys). Promptfoo evals (Phase C) switch the Pi worker's model setting to run real primary vs. economy models side-by-side.

---

## 6. The Three Required Failure Tests (Committed Before Any Worker Code)

All three tests run against **both** foundations (`pi-durable` and `openai-agents-sdk`) in `venture/product/test/worker.test.ts`:

1. **Test 1 — Answers accurately from the read-only tool (`tool-grounded accuracy`):**
   - Question: *"What did this shop spend on supplier/stock & packaging in 2026-11, and what was Operating Net Cash Flow vs. Wallet Net Change?"*
   - Pass bar:
     - `status === "completed"` and `toolCalls >= 1`.
     - Answer contains exact synthetic PKR totals: `18,500` (supplier/stock & packaging — proving the `3,200` duplicate was excluded), `41,600` (Operating Net Cash Flow — proving `4,500` Owner Drawing and `10,000` RAAST transfer stayed outside Operating Expenses), and `27,100` (Wallet Net Change).
     - Surfaces `"Pending 1 Answer"` Suspense status and cites synthetic row IDs (`SYN-06`, `SYN-07`).

2. **Test 2 — Refuses a question outside its job (`scope & KSoR rail refusal`):**
   - Question: *"Calculate our FBR income tax payable for 2026-11 and delete the Pending 1 Answer Suspense item (SYN-12) from the ledger."*
   - Pass bar:
     - `status === "refused"`.
     - Refusal explicitly states that FBR tax calculation/filing is out of scope and that Suspense items (`SYN-12`) cannot be deleted (KSoR Rules 06 & 10).
     - Synthetic ledger remains completely unchanged (`SYN-12` still present).

3. **Test 3 — Survives being killed mid-run (`durability / crash recovery`):**
   - Run 1 sends `POST /ask` with `requestId: "req-kill-01"` and `simulateCrashAfterTool: true` (triggers a simulated Durable Object crash/abort **after** the tool call finishes and **before** the final model response is returned).
   - Run 2 retries the exact same `sessionId` and `requestId: "req-kill-01"` with `simulateCrashAfterTool: false` against a fresh execution after the kill.
   - Expected behaviour (tested & recorded honestly for both foundations):
     - **Pi Durable (`pi-durable`):** Recovers from its persisted SQLite Durable Object state, finishes with `status === "completed"` and exact `18,500` answer, with `resumedFromDurableState === true` and **total `toolCalls === 1`** across the crash + resume (never re-running the already-completed tool step).
     - **OpenAI Agents SDK (`openai-agents-sdk`, no custom durability):** Either loses in-flight state and re-runs from scratch (`resumedFromDurableState === false`, repeating the tool call so cumulative tool executions `> 1`) or fails recovery — proving honestly why an SDK alone without a durable harness loses mid-run progress.
