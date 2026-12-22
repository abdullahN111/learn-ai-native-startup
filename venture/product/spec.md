# Ledger Desk  Slice A Spec: Monthly Cash-Basis Close Pack
## Job
Turn one micro-retailer's complete monthly redacted wallet/bank statement (JazzCash/IBFT) and cash/notebook entries into a reconciled 1-page v2 Monthly Close Pack PDF with duplicates excluded, non-operating outflows separated, unresolved items held as `"Pending N Answer"`, and mandatory NDA-bound ACCA (`human:expert`) sign-off. Also supports two conversational hooks on the same core: `record_expense` (expense + receipt photo) and `ask_books` (read-only Q&A).
## Inputs
- Monthly redacted JazzCash/IBFT statement rows (CSV/extracted table)
- Monthly cash/notebook entries (counter cash, COD sales, cash expenses, delivery charges)
- Optional receipt photo + short caption (`record_expense`)
- Owner answers to `"Pending N Answer"` items
- Read-only financial questions (`ask_books`)

## Tools (Exact Integer/Decimal PKR Only)
- `query_monthly_close_summary(month, category?)`  deterministic read-only totals excluding duplicates and separating operating vs. non-operating outflows
- `record_expense(date, amount_pkr, category, note, receipt_ref?)`  logs an expense draft with `api.memo()` idempotency before side effects
- `ask_books(month, question)`  read-only Q&A grounded strictly in reconciled figures, returning `asOfDate`, `"Pending N Answer"` status, and KSoR rule citations
- `start_close(month)`  initializes the monthly close episode and checks statement completeness
- `record_owner_answer(item_id, answer)`  logs owner response for a Suspense item in SSoR before updating DSoR
- `approve_or_reject_close(close_id, decision, note?)`  ACCA (`human:expert`) sign-off gate only

## Explicit Refusals
- No FBR tax filing, tax-payable calculation, or statutory certification
- No accrual SKU/inventory COGS or audited udhaar sub-ledger
- No payroll processing (salary calculation, payslips, tax/EOBI filings)
- No deleting, hiding, or keeping cash/Suspense items off-record

## Approvals
- **Owner:** Signed link / WhatsApp check-in to confirm `"Pending N Answer"` Suspense items before final close.
- **ACCA Reviewer (`human:expert`):** Signed approval link or MCP App review screen confirming the 1-page Close Pack PDF (≤ 35 min review cap).
## Outputs
- Redacted reconciled working ledger (CSV/Sheet)
- 1-page v2 Monthly Close Pack PDF (Money In, Operating Expenses, Operating Net Cash Flow, Non-Operating Outflows, Wallet Net Change, Resolved/Pending items)
- Concise grounded answers for `ask_books` (with `asOfDate` and KSoR rule citations)

## Failure Cases (13)
1. **Duplicate wallet + notebook entry:** Same transaction appears in both JazzCash statement and notebook. Expected: match deterministically, mark secondary row `Matched  Do Not Double Count`, exclude from totals.
2. **Refund / reversal (KSoR Rule 08):** Customer payment is refunded or reversed. Expected: book to `Sales Returns & Refunds` (contra-revenue, on payout date) linked to original ref; never silently delete the original row.
3. **Missing receipt on `record_expense` (KSoR Rule 07):** Cash expense lacks a photo. Expected: under Rs. 1,000 with a short written owner note (up to ~Rs. 5,000/month cumulative) posts cleanly without clogging Suspense; ≥ Rs. 1,000, missing note, or over Rs. 5,000/month routes to Suspense flagged `receipt_missing`.
4. **Non-PKR currency or unmatched IBFT:** Unknown currency or untagged IBFT transfer. Expected: do not guess FX or category; hold in Suspense as `"Pending N Answer"` and ask owner.
5. **Unresponsive owner (KSoR Rule 06):** Owner ignores `"Pending N Answer"` questions. Expected: wait durably at zero active token cost; send up to 2 follow-ups with a 1-month Suspense cap; never auto-expense or mark `FINAL`; only reviewer-confirmed reclassification to `Owner's Drawings` is allowed after 2 unanswered requests, with mandatory disclosure in the Exception Summary.
6. **ACCA reviewer rejects the close:** Reviewer flags miscategorization or missing tie-out. Expected: revert status to `Needs Revision`, log reviewer note in SSoR audit trail, and block final PDF release until fixed and re-approved.
7. **Mid-run crash after posting/sending:** Worker is killed after recording an entry or sending a summary. Expected: Pi Durable resumes from SQLite using `requestId` / `api.memo()` without double-posting or double-sending.
8. **Two simultaneous messages:** Owner sends two messages at once. Expected: Durable Object serializes state updates per shop so no row or Suspense count is overwritten or lost.
9. **Partial statement / broken running-balance continuity (KSoR Rule 10 Check 3):** Missing page or date gap in uploaded statement. Expected: hold as `Blocked  Missing Statement Pages`; never close on partial diaries.
10. **Bank charges, loan repayment, or committee (BC) payment (KSoR Rule 20):** Non-P&L financing/savings movement detected. Expected: always flag for ACCA human review; never auto-post to P&L.
11. **Single unexplained item above materiality cap (KSoR Rule 10 Check 5):** Exceeds the lower of Rs. 50,000 or 5% of monthly expenses. Expected: hard-block Close Pack PDF release until resolved.
12. **Daily or monthly till cash variance (KSoR Rule 11):** Counted cash differs from expected cash by > Rs. 500/day or > Rs. 2,000/month. Expected: log to `Cash Over/Short` and flag in Exception Summary.
13. **Delete/hide Suspense, unauthorized approval, cross-tenant ID, or timeout:** Refuse any request to delete/hide Suspense or keep cash off-record; deny owner self-approval of the ACCA gate or cross-tenant shop IDs in code; on external send timeout, record `OUTCOME_UNKNOWN` and reconcile instead of blindly resending.
