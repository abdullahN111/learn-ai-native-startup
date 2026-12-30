# Your Moat — Ledger Desk (`venture/docs/moat.md`)

**Step:** Step 45 — Your Moat  
**Date:** `2026-12-30`  
**Core Question:** *If a well-funded rival copied Ledger Desk's features today using the same AI coding tools, would our users stay?*

---

## 1. Honest Answer Today — Evidence For and Against

**Honest verdict today:** **Not yet from traction alone — our moat is engineered and testable in code/KSoR today, and becomes genuinely hard to copy only as real closes compound it.** Because Ledger Desk currently sits under our Step 15 deploy freeze with **`0` live paying customers**, claiming "unbreakable lock-in today" would be dishonest. What we *do* already have is measurable, testable defensibility that a generic feature clone lacks on Day 1:

### Measurable Evidence FOR Our Moat (Zero Feature-List Fluff)
1. **Non-Circular Living Edge-Case Suite (`22 / 22` Raw Roman Urdu/English Narrations vs. Naive-Generic Proxy in `$0.00` CI):** [`venture/product/test/edge-cases/cases.jsonl`](../product/test/edge-cases/cases.jsonl) encodes 22 anonymized, ACCA-verified Karachi cash + Easypaisa close scenarios as **unstructured noisy Roman Urdu & English narrations** (zero answer-leaking `eventType` tags and zero hardcoded baseline answers — Phase 3 Q1 Option C). In automated CI (`npm run eval:edge-cases`, `baselineMode: 'deterministic_naive_generic_proxy'`), Ledger Desk scores **`100%` (`22 / 22`)** against **`0%` (`0 / 22`)** for an algorithmic naive-generic bookkeeper proxy (`+100` pts). **Honest disclosure:** this `$0.00` score is a deterministic naive-generic proxy, not a frontier-LLM benchmark; once the live-spend freeze lifts, the exact same raw-text `cases.jsonl` runs through Promptfoo against a real frontier baseline model (`gemini-3.5-flash` / `claude-sonnet` with a 1-page prompt) and the real live delta will be recorded here. Every future close exception appends a new raw-text case (`docs/edge-cases.md`).
2. **Expert-Owned KSoR + Automated Skill Staleness Detection:** All 20 rules in `venture/ksor/` are approved solely by `human:expert` (`20 / 20` admitted, `0` drafts admitted via `ksor:check`). Step 39's shared skill (`ledger-desk-monthly-close-method`) pins every encoded rule to its exact `build.lock.json` document path and SHA-256 hash, mechanically flagging stale guidance whenever an accounting rule changes (`MOAT-CONTRACT-05`).
3. **Structured Reviewer Correction Loop Inside Tenant Walls:** Every ACCA/owner correction records a `FLOW-15`-masked `decisionReason` into `experience` (`017` migration, `MOAT-CONTRACT-06`, `MOAT-WORKER-04`), feeding Step 43/44's isolated per-shop learning loop (`66.67% → 90.00%` synthetic verified autonomy, `-47.98%` cost per assignment) without ever pooling customer records across shops.
4. **One Governed DSoR Port Across Native & External Books (`fake`, `native-neon`, `qbo`):** Our QuickBooks Online adapter (`src/dsor/adapters/qbo.ts`) passes the exact same `DSOR-PIPE-01..DSOR-ADAPTER-10` contract & cross-tenant suite as `native-neon` with **zero changes to `src/tools/`**, per-company AES-256-GCM OAuth tokens (`org:<orgId>:qbo` + AAD), live re-read before writes, DSoR Section 25 `OUTCOME_UNKNOWN` reconciliation, Section 35 capability declaration, and split **`1h` active-close / `24h` off-close** mirror staleness flags surfaced directly on `POST /api/v1/search` and `GET /api/v1/integrations/accountant/close-packs/:month`.
5. **Accountant Workflow Integration (`close.ready_to_sign`):** Small ACCA/tax practices wire our HMAC-SHA256 `close.ready_to_sign` webhook and scoped `GET /api/v1/integrations/accountant/close-packs/:month` export (`MOAT-WORKER-03`) directly into their multi-client month-end review flow — building earned workflow switching cost across 10–30 SMEs per firm.

### Honest Evidence AGAINST (Where We Are Vulnerable Right Now)
- **Zero live production track record yet:** `0` cleared paying closes and `0` live ACCA practice webhook consumers today means a rival with existing Karachi accounting-firm relationships could out-distribute us before our loop turns.
- **22 cases is a floor, not a fortress:** Real defensibility requires growing `cases.jsonl` from `22` to `200+` real close exceptions from live paid shops.
- **Single-reviewer bottleneck (`founders.md`):** Until a backup ACCA reviewer is contracted and paid per-close quotes (`<= PKR 1,200`) are signed, human review capacity caps growth.

---

## 2. How a Well-Funded Rival Would Attack Us — And Our Answer

- **Rival's 6-Month Plan:** Raise $2M, copy our UI/MCP/webhook spec in 3 weeks, hire two full-time Karachi ACCAs for 30 days to write 100 static cash-basis rules, and pay 15 small Karachi ACCA practices white-label branding + upfront migration credits while giving shops Month 1–6 free.
- **Where the Rival Genuinely Beats Us Today (Honest Phase 3 Q1 Concession):** With **`0` live ACCA practices** wired to `close.ready_to_sign` right now, a $2M rival can genuinely out-distribute us in the short term using partner cash incentives, migration credits, and white-label onboarding speed.
- **What the Rival Cannot Clone Cleanly Inside 6 Months — And Our Answer:** Two hired ACCAs writing 100 static rules in 30 days do not replace **deterministic, tenant-isolated execution invariants** (Forced RLS, DSoR Section 25 `OUTCOME_UNKNOWN` reconciliation, `autoPostAllowed = false`, immutable release pointers, unattended `< 1 sec` canary rollback) paired with each shop's **compounding historical correction trail** (`experience` rows linked to `decision_reason` and per-shop memory) earned only across real closed months. Our answer is to refuse a 1:1 ad war, win our first practices with zero-setup `close.ready_to_sign` + live exact-PKR pack exports, grow our raw-text edge-case suite every close, and expand into higher-ARPU UAE/UK QBO SMEs on the exact same DSoR core.

---

## 3. PPP Pivot Decision & Pivot Triggers (`Who Decided: Me`, `2026-12-30`)

**Pivot Decision:** **Do NOT force a full pivot off incumbents.** Stay **Native-first in Pakistan** (`native-neon`, because `0/6` observed Karachi shops use QBO/Xero) **+ Expert-in-the-Middle (`qbo` external DSoR adapter) for UAE/UK expansion**, keeping both adapters permanently supported behind `src/dsor/`. Staying the expert-in-the-middle for QBO/Xero customers is an explicitly valid long-term end state unless our triggers below prove a native pivot pays.

| Pivot Decision Factor | Measure | Founder-Set Threshold | Value Today *(Honest)* | Trigger Met? |
| --- | --- | --- | --- | :---: |
| **1. Customer Acquisition** | Direct / ACCA-partner CAC vs. marketplace CAC | Direct/partner CAC **`<= 1.25×`** marketplace CAC | Direct pro-forma `PKR 21,959`; partner & marketplace `pending` (freeze) | **No** |
| **2. Accounting-Incumbent Dependency *(Split — Phase 3 Q3)*** | Share of revenue dependent on any **single accounting incumbent (QuickBooks Online or Xero)** *(WhatsApp channel redundancy is governed separately under our Q2 Day-1 SMS/email magic-link backup SLA so Karachi native-Neon Shop #1 does not falsely trip an accounting-records pivot)* | **`> 30%`** revenue dependent on one single accounting incumbent (`qbo` or `xero`) | `0%` live QBO/Xero revenue *(Pakistan beachhead is already `native-neon`)* | **No** |
| **3. Domain Expertise** | Pass rate on held-out real-world edge cases (`test/edge-cases/`) | **`>= 90%`** pass rate on held-out edge cases | `100%` (`22 / 22`) on `$0.00` synthetic CI suite; live paid LLM & real-shop held-out set `pending` | **Synthetic met / Live pending** |
| **4. Integration Cost** | Monthly engineering maintenance per external vendor adapter (`qbo`) | **`<= 8 hrs/mo`** OR **`<= 5%`** of segment gross profit | `0 hrs/mo` live (pre-sandbox launch; Intuit review target start `2027-01-15` post-freeze) | **No** *(pre-launch)* |
| **5. Native Demand** | External-adapter customers asking **in writing** to move onto Ledger Desk's own native records | **`>= 10`** written customer requests | `0` written requests | **No** |
| **6. Financial Viability** | Contribution I per customer after migration and infrastructure costs (Step 36) | **Strictly positive** (`> PKR 0` / `> $0` per closed month at `>= 60%` target margin) | Pro-forma `+PKR 2,290.71/mo` (`65.4%` PK native); live paid contribution `pending` | **Pro-forma met / Live pending** |
