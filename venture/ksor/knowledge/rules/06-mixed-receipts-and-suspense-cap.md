---
type: Policy
title: "Rule 06: Mixed Personal and Business Receipts and One-Month Suspense Cap"
description: Split mixed receipts into business expense and Owner's Drawings, default unconfirmed items to Drawings only after asking the owner twice, and never leave items in Suspense for more than one month.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 6
sources:
  - id: cash-basis
    resource: accounting-standard:general-cash-basis-principles
    title: General cash-basis accounting principles (business entity separation)
  - id: ledger-desk-practice
    resource: operational-policy:ledger-desk-recommended-practice
    title: Ledger Desk's recommended practice (two-follow-up escalation and one-month Suspense cap, reviewed by Domain Reviewer)
  - id: expert-r1
    resource: domain-reviewer-notes:step-08-round-1
    title: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 review notes
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

When a single receipt or payout combines business and personal items, split it into the verified **business expense** portion and **Owner's Drawings**.[^cash-basis]

If the owner has not confirmed the split, hold the item in **Suspense** and follow up. Default the unconfirmed item to **Owner's Drawings** **only after the owner has been asked twice**.[^ledger-desk-practice][^expert-r1] Never leave any item sitting in Suspense for **more than one month** — it must be resolved or reclassified by the next monthly close.[^ledger-desk-practice][^expert-r1]

> **Mandatory disclosure & no auto-expense rail:** Unresolved Suspense items must **remain explicitly disclosed in the Exception Summary**, even when the owner has not responded after two requests (and even when defaulted to Owner's Drawings). They must **never be treated as verified business expenses automatically**.[^expert-r1]

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* Shop A submits a Rs. 18,000 cash receipt containing both shop cleaning supplies and household groceries, without line details. The worker places Rs. 18,000 in Suspense and asks the owner for the split. After two unanswered follow-ups before the next month-end (1-month Suspense cap), the worker flags it for the Domain Reviewer to reclassify to **Owner's Drawings** and notes the reclassification in the Exception Summary.

## Source

General cash-basis accounting principles and Ledger Desk's recommended practice (operational follow-up and 1-month Suspense cap reviewed with the Domain Reviewer in Step 8).[^cash-basis][^ledger-desk-practice][^expert-r1]

[^cash-basis]: General cash-basis accounting principles (separating personal drawings from business expenses).
[^ledger-desk-practice]: Ledger Desk's recommended practice for operational follow-up cadence and Suspense aging cap.
[^expert-r1]: Domain Reviewer (ACCA/CA Finalist) review session notes, Step 8 Round 1 ("Default to Drawings only after the owner has been asked twice. Don't leave items in Suspense for more than one month.").
