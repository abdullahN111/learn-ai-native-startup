---
title: "Split Supplier Delivery Challan Reconciliation"
status: draft
audience: internal_expert_review_only
proposed_by: "dream-workflow"
proposed_date: "2026-12-30"
approved_by: null
admitted_to_ksor: false
source_matters:
  - "mat_ssor_2026_10_01"
  - "mat_ssor_2026_11_02"
  - "mat_ssor_2026_11_03"
---

# DRAFT KSoR Proposal: Split Supplier Delivery Challan Reconciliation

> **UNAPPROVED DRAFT — NOT ADMITTED TO `venture/ksor/`.**  
> Observed recurring procedure staged from anonymized SSoR case files (`matters`/`case_records`).  
> Workers NEVER approve their own procedures. Only a qualified `human:expert` (ACCA reviewer) may review, edit, approve, move into `venture/ksor/knowledge/rules/`, and run `ksor build`.

## Proposed Procedure (De-Identified)

When a recurring supplier order arrives split across two consecutive delivery challans within 48 hours and settles via one bank or wallet transfer, pair both challans under a single tie-out voucher reference and flag any missing counterpart challan for human:expert ACCA review prior to close sign-off.

## SSoR Evidence Cited (Anonymized Matter IDs)

- `mat_ssor_2026_10_01`
- `mat_ssor_2026_11_02`
- `mat_ssor_2026_11_03`

## Admission Checklist (Human Expert Only)

- [ ] Reviewed and verified against Ledger Desk cash-basis scope and KSoR Rules 01–20 by `human:expert` (ACCA)
- [ ] Confirmed zero customer-identifying details or tenant-specific pricing/contacts
- [ ] Explicitly approved and admitted via `venture/ksor/` + `ksor build`
