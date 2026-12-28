# Customer Payment Evidence — Ledger Desk (`venture/evidence/payments/`)

**Status (`2026-12-28`):** **`PKR 0` cleared customer cash collected to date** *(honestly `[ ] pending` under our active `$0.00` deploy/spend freeze and Step 15 Trigger 3)*.

- **`PILOT-01`:** Completed 1 manual offline free Month-1 Diagnostic Close (`November 2026`, `2026-12-19`) and agreed in writing on WhatsApp to **`PKR 3,500 / month`** starting `December 2026` ([`pilot-commitments.md`](../pilot-commitments.md)). **Cleared cash received to date: `PKR 0`** (pending clearance; never counted as paid revenue until funds settle).
- **Test-Mode Proof:** Full test-mode billing flow (sign-up → rejected close = `PKR 0` → accepted close metered with idempotency key → `/billing/pay` outside chat → payment settlement → dispute upheld → append-only credit note) is verified at `$0.00` in [`step37-get-paid.contract.test.ts`](../../product/test/contract/step37-get-paid.contract.test.ts) and [`step37-get-paid.workers.test.ts`](../../product/test/billing/step37-get-paid.workers.test.ts).

---

## Redaction Checklist (Required Before Committing Any Real Paid Invoice Here)

When the first real customer pays (`PILOT-01` or any subsequent customer), store the unredacted invoice/bank slip **strictly outside Git** in the founder's private encrypted folder and commit **only a redacted summary or redacted invoice file** here after verifying every box:

- [ ] Zero real person names, shop names, street/bazaar addresses, phone numbers, or email addresses
- [ ] Zero bank account numbers, IBANs, Raast phone IDs, CNICs, or card last-4/tokens
- [ ] Replace identity with anonymized Pilot/Org ID only (e.g., `PILOT-01`, `ORD-2026-001`)
- [ ] Include only: Invoice ID, Month Covered, Plan Tier (`Starter Clean-Close`), Amount Cleared (`PKR 3,500`), Payment Rail (`Raast` / `Easypaisa` / `Stripe`), and Clearance Date (`YYYY-MM-DD`)
- [ ] Run `node venture/toolkit/privacy-check/privacy-check.mjs` before committing
