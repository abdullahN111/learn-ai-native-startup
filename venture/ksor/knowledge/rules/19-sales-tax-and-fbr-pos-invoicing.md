---
type: Policy
title: "Rule 19: Sales Tax and FBR POS Invoicing Separation"
description: Verify during onboarding whether the shop is sales-tax or FBR POS registered and keep collected sales tax strictly separate from shop revenue.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 19
sources:
  - id: fbr-sales-tax
    resource: tax-guidance:fbr-sales-tax-and-pos-rules
    title: FBR Sales Tax and POS invoicing rules (always verify current rates and registration thresholds, as they change)
  - id: expert-r1
    resource: domain-reviewer-notes:step-08-round-1
    title: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 and Round 2 review notes
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

Check at shop onboarding (and confirm periodically) whether the shop is **sales-tax registered or integrated with FBR POS invoicing**.[^fbr-sales-tax][^expert-r1] For any registered shop, keep **sales tax collected on invoices strictly separate from shop revenue** (tracking it as a Sales Tax Liability / pass-through payable for the shop's tax adviser, never as top-line shop income).[^fbr-sales-tax][^expert-r1]

> **Tax verification boundary:** Current FBR Sales Tax rates, Tier-1 POS registration thresholds, and applicability must be **verified with the shop's external tax adviser**, as statutory rates and rules change. Ledger Desk's bookkeeping classifications and sales-tax schedules must **not** be presented as tax compliance certification.

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* Shop A is sales-tax registered and issues FBR POS invoices totalling Rs. 236,000 in a week (illustrating an 18% rate: Rs. 200,000 net retail sales plus Rs. 36,000 sales tax — verify the applicable current FBR rate for each period). The worker books Rs. 200,000 as **Shop Sales** and tracks Rs. 36,000 separately under **Sales Tax Collected (Payable)** — never reporting Rs. 236,000 as revenue.

## Source

FBR Sales Tax and POS invoicing rules (always check current rates, since they change) and Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 and Round 2 review notes.[^fbr-sales-tax][^expert-r1]

[^fbr-sales-tax]: FBR Sales Tax and POS invoicing rules (always verify current statutory rates and registration requirements, as they change).
[^expert-r1]: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 and Round 2 notes ("Sales tax/FBR POS invoicing: check whether the shop is registered, and keep sales tax separate from revenue" / "For the FBR rules, add a note to check the current rates, since they change.").
