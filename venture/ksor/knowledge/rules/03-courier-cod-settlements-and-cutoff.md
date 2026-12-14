---
type: Policy
title: "Rule 03: Courier COD Settlements and Month-End Cut-Off"
description: Reconcile courier COD payouts to bank deposits by separating gross delivered COD, courier fees, and returns, and report delivered-but-unpaid month-end parcels as COD pending.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 3
sources:
  - id: cash-basis
    resource: accounting-standard:general-cash-basis-principles
    title: General cash-basis accounting principles
  - id: expert-r1
    resource: domain-reviewer-notes:step-08-round-1
    title: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 review notes
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

Reconcile courier Cash-on-Delivery (COD) settlement sheets directly to bank deposits, separating **Gross Delivered COD**, **Courier/COD Fees**, and **Returned/Refused Parcels**, and flag any unexplained short-payment for review.[^cash-basis][^expert-r1]

Apply a strict **month-end cut-off note**: a parcel delivered in one month but paid out by the courier in the next month is booked as cash-basis revenue in the month the payout arrives, and stays listed as **"COD pending"** in the closing month's exception note so the owner and reviewer do not lose sight of it.[^expert-r1]

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* Courier Y delivers Rs. 120,000 of Shop A's online fragrance orders in March. By 31 March, Courier Y settles Rs. 90,000 of those orders (deducting Rs. 7,500 courier fees and Rs. 4,500 return charges, depositing Rs. 78,000 into the bank). The remaining Rs. 30,000 of delivered parcels is paid out on 4 April. March books the settled batch (Rs. 90,000 gross, Rs. 7,500 fees, Rs. 4,500 returns, Rs. 78,000 bank match) and lists Rs. 30,000 as **COD pending** in the March exception note; April books the Rs. 30,000 payout when received.

## Source

General cash-basis accounting principles and Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 review notes.[^cash-basis][^expert-r1]

[^cash-basis]: General cash-basis accounting principles (cash-payout recognition with cut-off disclosure).
[^expert-r1]: Domain Reviewer (ACCA/CA Finalist) review session notes, Step 8 Round 1 ("Add a cut-off rule. A parcel delivered in one month but paid out in the next stays as 'COD pending' in an exception note, even though the cash basis books it on payout.").
