---
type: Policy
title: "Rule 10: Month-End Tie-Out and Mandatory Sign-Off Checks"
description: Hold every Monthly Close Pack from release until all five mandatory reconciliation, statement-completeness, Suspense, COD, and large-item checks pass.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 10
sources:
  - id: cash-basis
    resource: accounting-standard:general-cash-basis-principles
    title: General cash-basis accounting principles (bank and cash reconciliation completeness)
  - id: ledger-desk-practice
    resource: operational-policy:ledger-desk-recommended-practice
    title: Ledger Desk's recommended practice (large-item materiality threshold — Rs. 50,000 or 5% of monthly expenses, whichever is lower)
  - id: expert-r2
    resource: domain-reviewer-notes:step-08-round-2
    title: Domain Reviewer (ACCA/CA Finalist) Round 1 sign-off checks and Round 2 threshold refinement
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

No Monthly Close Pack may be marked ready for client release until all **five** mandatory sign-off checks pass:[^cash-basis][^expert-r2]
1. **Bank and wallet closing balances** match the actual bank and mobile-wallet statements.
2. **Every Suspense item** is either resolved or explicitly listed in the Exception Summary.
3. **Statement continuity:** There are no gaps or missing pages in statement running balances.
4. **COD reconciliation:** Courier COD payouts reconcile to bank deposits.
5. **Large-item materiality check:** There is no unexplained large transaction above **whichever is lower: Rs. 50,000 or 5% of monthly expenses**.[^ledger-desk-practice][^expert-r2]

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* Shop A has Rs. 400,000 in monthly operating expenses, so 5% of monthly expenses is Rs. 20,000 — lower than Rs. 50,000, making **Rs. 20,000** the active materiality threshold for March. While closing March, the bank statement PDF skips page 3 (leaving a gap in the running balance) and one Rs. 24,000 bank debit has no receipt or owner explanation. Because Checks 3 and 5 fail, the worker holds the pack as **Blocked — Pending Owner Input** and escalates it to the Domain Reviewer rather than issuing a close pack.

## Source

General cash-basis accounting principles, Domain Reviewer (ACCA/CA Finalist) close sign-off checks, and Ledger Desk's recommended practice for the operational large-item materiality threshold (Rs. 50,000 or 5% of monthly expenses, whichever is lower).[^cash-basis][^ledger-desk-practice][^expert-r2]

[^cash-basis]: General cash-basis accounting principles (complete statement tie-out before reporting).
[^ledger-desk-practice]: Ledger Desk's recommended practice for the operational materiality threshold (whichever is lower: Rs. 50,000 or 5% of monthly expenses).
[^expert-r2]: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 sign-off checks and Round 2 refinement ("Large-item threshold: Yes, but use whichever is lower: Rs. 50,000 or 5% of monthly expenses.").
