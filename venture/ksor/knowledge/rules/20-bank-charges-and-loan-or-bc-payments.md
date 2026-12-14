---
type: Policy
title: "Rule 20: Bank Charges and Loan or Committee (BC) Payments"
description: Always flag bank charges, loan repayments, and informal committee (BC) payments for human accountant review and never auto-post them.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 20
sources:
  - id: cash-basis
    resource: accounting-standard:general-cash-basis-principles
    title: General cash-basis accounting principles (separating financing/committee flows from operating income and expenses)
  - id: expert-r1
    resource: domain-reviewer-notes:step-08-round-1
    title: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 review notes
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

**Always flag** **bank charges**, **loan repayments** (principal vs. financing charges), and **informal committee (BC) payments or payouts** for human accountant review — **never auto-post** them.[^cash-basis][^expert-r1] Loan principal and BC contributions/receipts are financing or savings movements (not P&L income or operating expenses), and bank fee lines often bundle withholding tax or SMS/card charges that must be verified before posting.[^cash-basis][^expert-r1]

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* Shop A's March bank statement shows a Rs. 50,000 transfer labelled "Monthly BC installment" and a Rs. 2,350 "Bank charges & FED" debit. Instead of auto-categorizing either line into operating expenses, the worker holds both in the **Flagged for Reviewer** queue so the Domain Reviewer separates financing/BC balances from verified bank charges and taxes.

## Source

General cash-basis accounting principles and Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 review notes.[^cash-basis][^expert-r1]

[^cash-basis]: General cash-basis accounting principles (separating financing and savings flows from operating P&L).
[^expert-r1]: Domain Reviewer (ACCA/CA Finalist) review session notes, Step 8 Round 1 ("Bank charges and loan or BC payments: always flag, never auto-post").
