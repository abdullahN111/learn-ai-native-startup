# Review Contract — Ledger Desk (Version 1.0)

**Status:** Approved & Signed (Version 1.0)  
**Effective Scope:** Monthly Close Pack (categorized cash-basis ledger, matched supplier/receipt summary, monthly cash-basis management P&L, Exception Summary, and supporting memo/tax schedules for an external tax adviser) for independent 2–10 staff specialty retail shops.  
**Explicit Boundary:** Cash-basis management accounts only — **no** accrual inventory COGS valuation, **no** statutory audit opinion, and **no** certified tax filing. Bookkeeping classifications and tax schedules prepared under this contract must **never** be presented as tax compliance certification; current FBR tax rates and applicability must be verified with the shop's external tax adviser.  
**Governing Rules:** Only rules admitted as `stable` in `venture/ksor/knowledge/rules/` (Rules 01–20, approved by `human:expert`).

---

## 1. Pass-or-Fail Checks (Hard Release Gates)

Every Monthly Close Pack must pass **all** of the following checks before release. If any check fails, the pack cannot be released to the shop owner:

1. **Bank & Wallet Tie-Out (Rule 10):** Ending bank and mobile-wallet balances match the actual source statements to the rupee.
2. **Statement Continuity (Rule 10):** Zero missing pages or unexplained gaps in bank/wallet statement running balances.
3. **Suspense Control (Rules 06, 07, 10):** Every Suspense item is either resolved or explicitly listed in the Exception Summary, and **no** item sits in Suspense for more than **one month**. Unresolved Suspense items remain **explicitly disclosed in the Exception Summary** even when the owner has not responded after two requests, and are **never** treated as verified business expenses automatically.
4. **COD & POS Reconciliation (Rules 02, 03, 10):** Courier COD payouts reconcile to bank deposits (with delivered-but-unpaid month-end parcels listed as **"COD pending"**), and POS batches are booked at **gross** sales with merchant fees and bank/processor withholding tax separated.
5. **Large-Item Materiality Gate (Rule 10):** Zero unexplained transactions above **whichever is lower: Rs. 50,000 or 5% of monthly expenses**.
6. **Non-P&L & Tax Separation (Rules 05, 09, 13, 18, 19, 20):** Till-to-bank/wallet internal transfers are excluded from sales; Owner's Drawings, supplier advances, and rent/security deposits sit outside operating expenses; sales tax (for registered/FBR POS shops) is separated from revenue; withholding taxes are listed on a separate tax-adviser schedule; and all bank charges, loans, and committee (BC) payments were flagged for human review rather than auto-posted.

---

## 2. Judgment Checks (Domain Reviewer's Professional Call)

The Domain Reviewer exercises professional judgment on flagged items (~15–20 minutes per close cycle):
- **Small missing-receipt expenses (Rule 07):** Confirming owner written notes for cash expenses under Rs. 1,000/item (up to ~Rs. 5,000/month) are reasonable and business-related.
- **Mixed receipts & Drawings (Rule 06):** Confirming reclassification to Owner's Drawings only after the owner was asked twice.
- **Till variances (Rule 11):** Evaluating owner explanations for till over/short above Rs. 500/day or Rs. 2,000/month.
- **Capitalization vs. expense (Rule 12):** Confirming items above **Ledger Desk's internal Rs. 25,000 policy threshold** (explicitly not an IAS 16 requirement) with useful life >1 year still satisfy **IAS 16 recognition criteria** before moving to the Fixed Asset schedule vs. repairs/supplies.
- **Staff advances, prepayments & stock memos (Rules 04, 14, 15, 16, 17):** Checking owner-approved write-offs of unrecovered staff advances, prepaid-month rent/utility notes, rough closing stock memos, owner-confirmed damaged/expired/tester stock memo notes, and separate discount/influencer tracking.
- **Tax handover sanity check (Rules 02, 18, 19):** Confirming sales-tax and withholding schedules are clearly separated for the external tax adviser to verify current FBR rates and applicability (never presented as tax compliance certification).

---

## 3. What the Reviewer Signs

By signing a Monthly Close Pack (and this contract), the **Domain Reviewer (`human:expert`)** attests that:
> *"I have reviewed the flagged exceptions and verified the mandatory pass-or-fail checks for this Monthly Close Pack against Ledger Desk's approved KSoR rules (cited by version). To the best of my review of the owner-provided statements and receipts, the pack is accurate as a cash-basis management report for internal use and handover to an external tax adviser."*

---

## 4. Rejection & Strict Quality Veto

- **Strict quality veto:** The Domain Reviewer's call governs on accounting accuracy. **No Monthly Close Pack may be sent to a customer if the Domain Reviewer rejects it or flags an unresolved accuracy issue.**
- **Rejection workflow:** A rejected pack is marked `Blocked — Returned for Correction` with specific line-level reasons. The AI Worker / Founder corrects categorization errors or requests missing owner proof, re-runs all pass-or-fail checks, and re-submits the full pack for fresh reviewer sign-off.
- **SLA protection:** Accuracy overrides the 3-business-day turnaround target. If missing owner statements or unresolved rejections delay sign-off, the shop owner is notified of the exact missing items rather than receiving an unverified pack.

---

## 5. Contract Sign-Off (Roles & Dates Only — No Personal Details)

| Role | Actor ID | Status | Date |
| --- | --- | --- | --- |
| Committed Domain Reviewer (ACCA/CA Finalist) | `human:expert` | *Signed (written WhatsApp approval with 3 amendments applied)* | *2026-12-14* |
| Founder (Technical, Product & Operations) | `human:founder` | *Signed* | *2026-12-14* |
