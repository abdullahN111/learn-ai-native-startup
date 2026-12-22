# MVP Scope & Evidence Rule — Ledger Desk (`venture/docs/scope.md`)

**Date:** `2026-12-22`  
**Chosen MVP Slice:** **Slice A — Monthly Cash-Basis Close Pack** (logged in [`decision-log.md`](decision-log.md))  
**Governing Constraints:** [`idea-gate.md`](idea-gate.md) (Step 15 heavy-infra freeze until `PILOT-01` Triggers 3 & 4 clear), [`review-contract.md`](review-contract.md) (cash-basis management accounts only; `human:expert` sign-off veto; `≤ 35 min` / `≤ PKR 1,200` ACCA review cap), and [`venture/ksor/knowledge/rules/`](../ksor/knowledge/rules/) (Rules 01–20, all `stable`).

---

## 1. What the MVP Does (In Scope — Slice A)

One complete, end-to-end professional outcome for independent 2–10 paid staff specialty fragrance/attar/cosmetics retail & adjacent wholesale shops running primarily on cash + Easypaisa/JazzCash/IBFT bank transfers:

1. **Monthly Complete-Set Intake & Deterministic Deduplication:** Ingest one shop's complete monthly redacted wallet/bank statement + daily cash/notebook entries (no partial diaries), deterministically flag & exclude overlapping wallet/notebook duplicates in TypeScript, and verify statement continuity and ending-balance tie-out (KSoR Rule 10).
2. **KSoR-Governed Cash-Basis Classification:** Categorize inflows, operating expenses (including paid cash staff wages & advances per KSoR Rule 14), refunds/returns (Rule 08), and till variances (Rule 11), while strictly separating non-operating outflows (Owner Drawings, own-account RAAST/internal transfers, Rules 05 & 09) and always flagging bank charges/loans/BC for human review (Rule 20).
3. **Owner Exception Check-In (`"Pending N Answer"`):** Hold ambiguous/unmatched items in Suspense with sender/reference context (`solution-concept.md` v2), wait durably at `$0` idle cost for owner answers via WhatsApp or signed link, and never delete or auto-expense unresolved Suspense items (KSoR Rules 06 & 10).
4. **Mandatory NDA-Bound ACCA (`human:expert`) Sign-Off:** Present the 1-page close draft + Exception Summary via signed link or MCP App review screen; enforce strict quality veto (`Needs Revision` on rejection) and release the 1-page v2 Monthly Close Pack PDF + redacted working ledger only after verified `human:expert` approval.
5. **Two Conversational Core Hooks (Both Faces, One Core):**
   - `record_expense`: Owner logs an expense with an optional receipt photo (stored in R2 under `org:<orgId>:...`) using `api.memo()` + DSoR intent idempotency (Step 18).
   - `ask_books`: Typed, deterministic, cited, as-of-dated read-only financial Q&A from reconciled/working books across Face 1 (standalone AI Worker) and Face 2 (MCP connector inside Claude/ChatGPT, Step 21).

---

## 2. What the MVP Deliberately Does NOT Do (Excluded & Why Each Waits)

| # | Tempting Feature Excluded From MVP | Why It Waits (Evidence, Governance & Unit-Economics Reason) |
| --- | --- | --- |
| **1** | **Automated live JazzCash / Easypaisa / bank-feed syncing** | Requires official bank/wallet aggregator partnerships or brittle scraping, triggers higher compliance/security overhead, and **0** pilot shops asked for automated bank feeds (in fact, `PILOT-01` specifically requested manual *redacted* monthly handover first; `0 / 6` observed shops run connected accounting software). Wait until manual statement upload proves paid retention. |
| **2** | **SKU-level inventory valuation & accrual COGS** | Explicitly excluded by `review-contract.md` and KSoR Rules 04 & 16 (rough closing stock stays an unaudited owner memo). Perpetual SKU tracking multiplies intake errors and blows our `≤ 35 min` ACCA review cap; `0 / 3` Step 14 testers objected to leaving SKU COGS out. |
| **3** | **Audited customer credit (*udhaar*) receivables sub-ledger** | While `INT-02` and `PROP-03` mentioned *udhaar*, weekly weekend-settled credit enters normal cash-basis sales cleanly (`solution-concept.md` v2). Auditing open customer credit balances requires counterparty confirmations outside cash statements and breaks our `PKR 3,500/mo` margin. |
| **4** | **Payroll processing (salary runs, payslips, EOBI / income-tax withholding filings)** | Approved KSoR Rule 14 already records *paid* cash wages & staff advances when they appear in shop records. Full payroll calculation, statutory deductions, and payslip generation are a separate HR/tax product with regulatory liability nobody in our pilot asked for. |
| **5** | **FBR income/sales tax filing & tax compliance certification** | Explicitly forbidden by `review-contract.md` (we have no licensed tax-filing signatory and `0` Persona 2 tax-adviser interviews). Ledger Desk prepares clean cash-basis handover schedules for an external tax adviser; `0 / 3` Step 14 testers objected to excluding FBR filing. |
| **6** | **Card POS & multi-courier COD automated parsers (PostEx / TCS / Trax)** | `0 / 6` independent shops observed across Steps 12–15 (`INT-01`–`INT-02`, `PROP-01`–`PROP-03`, `PILOT-01`) were verified on card POS or courier COD (`idea-gate.md` §5). Building parsers for unverified channels wastes engineering weeks; keep `src/dsor/` modular so they plug in only when real shops need them. |
| **7** | **Daily real-time reconciliation / live P&L & customer invoicing** | Owners pay for a verified **month-end** close without daily admin (`PROP-03` rejected DIY setup). Running daily reconciliation increases owner nag fatigue, token spend, and reviewer load without adding willingness to pay; `record_expense` + `ask_books` cover between-close touchpoints cleanly. |
| **8** | **Multi-branch / multi-currency consolidation & external QBO/Xero adapters** | MVP serves single-location PKR cash-basis shops via `native-neon` behind `src/dsor/`. External QBO/Xero adapters are planned cleanly for Step 45 (UAE/UK expansion) once the Karachi proof wedge clears Step 15 Triggers 3–4. |

---

## 3. The Evidence Rule (How Anything Gets Added to Scope)

No new feature, workflow, or integration may be added to `venture/product/` during Milestone 3–4 unless it passes **all four gates** below (and is logged in [`decision-log.md`](decision-log.md)):

1. **Unprompted Pilot Pull (`≥ 2` paying shops):** At least **2 distinct paying shops** ask for the capability unprompted (or directly tie paid renewal / handover to it), recorded in `venture/evidence/` with verbatim anonymized quotes — never a single customer's "nice to have", unpaid feedback, or founder intuition.
2. **Governance & Rail Check:** The addition does **not** violate `review-contract.md`, any `stable` KSoR rule (`human:expert` must approve any new accounting rule first), multi-tenant isolation, or our privacy/redaction rail.
3. **Unit-Economics Cap:** Measured or modeled direct cost preserves **`≥ 55%` Contribution I** at pilot pricing and keeps total human time within **`≤ 45 min` founder prep + `≤ 35 min` ACCA review per close**.
4. **Core-First Architecture Fit:** The feature lives once in the shared core (never duplicated in one face) and behind `src/dsor/` if it touches customer records.

---

## 4. Evidence Rule Applied — Refused Feature Idea

- **Proposed Feature Idea:** **Automated live JazzCash / Easypaisa bank-feed syncing**
- **Test Against the 4-Gate Evidence Rule (`2026-12-22`):**
  1. **Unprompted Pilot Pull — FAIL (`0 / 6`):** Zero interviewed or pilot shops (`INT-01`–`INT-02`, `PROP-01`–`PROP-03`, `PILOT-01`) asked for automated live JazzCash/Easypaisa API feeds. On the contrary, `PILOT-01` specifically preferred sending **1 redacted monthly statement** manually first, and `3 / 3` Step 14 testers showed acute cash/account privacy sensitivity.
  2. **Governance & Rail Check — FAIL (High Privacy/Security Risk):** Neither JazzCash nor Easypaisa offers a self-serve SME open-banking read-only OAuth API for early-stage startups; workarounds (credential sharing or screen scraping) violate our security/privacy rails and heighten trust friction.
  3. **Unit-Economics & Freeze Check — FAIL:** Directly violates our Step 15 heavy-infra freeze (`idea-gate.md` §3 — Triggers 3 & 4 still pending) and adds high integration maintenance before a single shop has cleared `PKR 3,500` in cash.
  4. **Architecture Fit — DEFERRED BEHIND `src/dsor/`:** Keeping monthly statement import as a disposable intake adapter behind `src/dsor/` lets us add official open-banking / QBO / Xero feeds cleanly in Step 45 without rewriting a single core tool.
- **Verdict:** **REFUSED for MVP** (logged in [`decision-log.md`](decision-log.md)).
- **What Would Re-Open It:** `≥ 2` paying shops explicitly refusing manual monthly statement export AND availability of an official, read-only, tokenized bank/wallet aggregator API that passes our security review.

---

## 5. Co-Founder Scope Defence Refusals & Pilot Questions (`2026-12-22`)

During Step 17's co-founder scope defence, three additional tempting MVP proposals were tested against our evidence and rails and **all three were refused**:

| # | Tempting Addition Proposed | Decision | Why Refused (Evidence & Rails) | Revisit Trigger |
| --- | --- | :---: | --- | --- |
| **1** | **Lightweight *Udhaar* (Customer Credit) & Remaining-Stock Tracker** | **Refused for MVP (Later)** | Breaks `review-contract.md` boundary (no accrual COGS / audited *udhaar*) and blows our `≤ 35 min` / `≤ PKR 1,200` ACCA cap (Trigger 4); `PILOT-01` agreed to `PKR 3,500/mo` cash-basis without it; operational count-chasing outweighs coding speed. | After cleared cash-basis revenue + `≥ 2` paying shops refuse renewal without it. |
| **2** | **Daily 9 PM WhatsApp Cash Digest + Real-Time Unmatched-Transfer Alerts** | **Refused for MVP (Later — Step 29+)** | Real-time alerts are architecturally impossible without refused bank feeds; adds Cron/Queue infra under Step 15 freeze; unverified daily "Cash Left" breaks KSoR Rule 10; `record_expense` (Step 18) captures fresh context on demand. | Only if `≥ 2` paying shops still miss month-end deadlines or leave excessive stale Suspense items after using `record_expense`. |
| **3** | **Owner "Exclude / Hide Item" Toggle + AI-Only `PKR 1,500/mo` Budget Tier (Skip ACCA)** | **Permanent Hard Rail Refusal (Toggle) · Refused for MVP (Budget Tier)** | Hiding/deleting money movements breaks KSoR Rules 06 & 10 tie-out and `spec.md` Explicit Refusals (permanently forbidden); skipping `human:expert` violates `review-contract.md` and risks KSoR Rule 20 misclassifications; placeholder redaction + NDA solves `PROP-02`'s privacy worry without dropping quality control; splits MVP before Trigger 3 clears. | Toggle: **Never (hard rail)**. Lower-cost tier: only after Triggers 3 & 4 clear and real pilot data proves ACCA capacity (not price) is the true bottleneck — while keeping qualified review rails intact. |

### Open Questions to Watch During the Pilot (Steps 26–27)
1. **Udhaar / stock memo sufficiency:** Does our unaudited 1-line owner memo (`solution-concept.md` v2) satisfy `PILOT-01`–`PILOT-03` at Month-2 renewal, or do paying shops refuse renewal without tracked *udhaar*?
2. **Mid-month context capture:** Do owners actually use `record_expense` mid-month, or do month-end statements still produce `> 5` forgotten IBFT Suspense items needing a manual mid-month checkpoint?
3. **Redaction + price conversion:** Does placeholder redaction + NDA dissolve external-reviewer distrust in practice, and does `PKR 3,500/month` clear in cash (Trigger 3)?
