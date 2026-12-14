---
type: Policy
title: "Rule 02: Gross POS and Card Sales With Merchant Fees and Withholding Tax"
description: Record POS and card sales at gross amount and separate merchant processing fees and any bank or processor withholding tax so the bank deposit ties out fully.
status: stable
generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }
verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]
order: 2
sources:
  - id: cash-basis
    resource: accounting-standard:general-cash-basis-principles
    title: General cash-basis accounting principles
  - id: fbr-wht
    resource: tax-guidance:fbr-withholding-tax-rules
    title: FBR withholding tax rules (always verify current rates, as they change)
  - id: expert-r1
    resource: domain-reviewer-notes:step-08-round-1
    title: Domain Reviewer (ACCA/CA Finalist) Round 1 and Round 2 review notes
ksor:
  audience: [public]
  owner: human:expert
  approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }
---

## Rule

Record POS and card sales at the **gross** sales amount and book card/MDR charges separately under **Merchant Processing Fees** — never book only the net bank deposit.[^cash-basis][^expert-r1] Also record any **tax withheld by the bank or payment processor** as a separate line item so the bank settlement deposit ties out in full to the POS batch total.[^fbr-wht][^expert-r1]

> **Tax verification boundary:** Current FBR withholding tax rates and applicability must be **verified with the shop's external tax adviser**, as statutory rates change. Ledger Desk's bookkeeping classifications and withholding schedules are management records and must **not** be presented as tax compliance certification.

## Anonymized Example

*Synthetic specialty retail example (no real shop or person):* Shop A's POS batch shows Rs. 100,000 in gross card sales. The acquiring bank deducts Rs. 2,000 in MDR fees and withholds Rs. 1,000 in bank/processor tax, crediting Rs. 97,000 to the shop's bank account. The worker records:
- Gross POS Sales: Rs. 100,000
- Merchant Processing Fees: Rs. 2,000
- Tax Withheld at Source (Bank/Processor): Rs. 1,000
- Net Bank Deposit matched: Rs. 97,000

## Source

General cash-basis accounting principles and FBR withholding tax rules (always check current rates, since they change), as refined in the Step 8 Domain Reviewer (ACCA/CA Finalist) review.[^cash-basis][^fbr-wht][^expert-r1]

[^cash-basis]: General cash-basis accounting principles (gross presentation of revenue and fees).
[^fbr-wht]: FBR withholding tax rules (always verify current statutory rates, as they change).
[^expert-r1]: Domain Reviewer (ACCA/CA Finalist) Step 8 Round 1 notes ("Good as written. Also record any tax withheld by the bank or processor as a separate line, so the deposit ties out fully.").
