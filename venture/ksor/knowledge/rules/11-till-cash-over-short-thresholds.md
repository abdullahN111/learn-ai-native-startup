---
type: Policy
title: "Rule 11: Till Cash Over and Short Thresholds"
description: Flag any daily cash-register variance above Rs. 500 or cumulative monthly variance above Rs. 2,000 for owner explanation and reviewer audit.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 11
sources:
  - id: ledger-desk-practice
    resource: operational-policy:ledger-desk-recommended-practice
    title: Ledger Desk's recommended practice (till over/short operational flagging thresholds, reviewed with Domain Reviewer)
  - id: expert-r1
    resource: domain-reviewer-notes:step-08-round-1
    title: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 review notes
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

Compare daily counted till cash against daily cash sales (minus verified cash payouts and deposits). Flag any **till over/short variance above Rs. 500 in a single day**, or **above Rs. 2,000 cumulatively in a month**, for owner explanation and Domain Reviewer audit — never bury unexplained cash shortages inside general expenses.[^ledger-desk-practice][^expert-r1]

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* On 12 March, Shop A's POS records Rs. 42,000 in cash sales and Rs. 2,000 in verified petty-cash payouts, leaving an expected Rs. 40,000 in the till, but the end-of-day cash count is Rs. 39,100 (a Rs. 900 shortage). Because Rs. 900 exceeds the Rs. 500 daily threshold, the worker logs it to **Cash Over/Short** and flags it in the Exception Summary for owner review.

## Source

Ledger Desk's recommended practice for operational till-variance thresholds, reviewed with the Domain Reviewer (ACCA/CA Finalist) in Step 8.[^ledger-desk-practice][^expert-r1]

[^ledger-desk-practice]: Ledger Desk's recommended practice for operational till over/short thresholds (Rs. 500 per day or Rs. 2,000 per month).
[^expert-r1]: Domain Reviewer (ACCA/CA Finalist) review session notes, Step 8 Round 1 ("Till over/short: flag anything above Rs. 500 per day, or Rs. 2,000 per month.").
