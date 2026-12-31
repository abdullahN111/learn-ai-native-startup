# Commercial Order Form (Plain-Words Draft) — Ledger Desk (`venture/docs/order-form.md`)

> **Important Notice (Not Legal Advice):** This Order Form is a plain-English founder draft prepared in Step 37. **A qualified lawyer in the relevant jurisdiction(s) must review and approve this Order Form and the linked Terms of Service before signing binding commercial agreements or collecting paid invoices.**
>
> **Privacy & Git Rule:** Never write real person names, emails, phone numbers, tax IDs, bank account numbers, or signatures into this template or into Git. Keep signed originals in the founder's private encrypted folder; commit only redacted proofs (roles & IDs only) under `venture/evidence/payments/`.

---

## 1. Order Details *(Roles & IDs Only)*

| Field | Customer Value *(Complete Privately Outside Git)* |
| --- | --- |
| **Order ID** | `ORD-YYYY-___` |
| **Customer Organization ID** | `org_...` *(Anonymized internal reference; full legal entity name on private signed PDF only)* |
| **Authorized Signatory (Role Only)** | `[Shop Owner / Managing Partner]` |
| **Effective Date** | `[YYYY-MM-DD]` |
| **Initial Term & Renewal** | Monthly rolling — continues month-to-month until cancelled in writing before the next close starts (zero lock-in) |
| **Governing Terms** | Incorporates [`terms.md`](terms.md) and [`privacy-notice.md`](privacy-notice.md) |

---

## 2. Selected Plan & Pricing (Pure Metered Per Accepted Result)

Check **one** plan below. Base monthly platform fee is **`PKR 0`**. You pay **only** for Monthly Close Packs approved by an NDA-bound, platform-verified ACCA `human:expert` reviewer. **A draft close rejected by the ACCA reviewer is billed `PKR 0`.**

- [ ] **Starter Clean-Close — `PKR 3,500` per accepted Monthly Close Pack** *(Time-boxed 3-month Founding Pilot rate for initial cohort; reviewed at Month 3 with 30 days' written notice before moving toward `PKR 4,500–5,000`)*
  - **Included limits:** `1` legal entity · `1` business bank/wallet account · `<= 150` monthly transactions · complete handover by the 3rd working day · unlimited shop `owner` + read-only `viewer` users (zero per-seat fees) · `record_expense` & `ask_books` across web, WhatsApp, and MCP.
  - **At the limit (`> 150` txns or `2nd` account):** Ledger Desk pauses `start_close` *before* ACCA review begins and asks the owner to either **Approve Growth (`PKR 5,000` if accepted, `PKR 0` if rejected)** or **Defer / cancel that month's close** (no silent upgrades; no partial/trimmed business records).
- [ ] **Growth / Multi-Account Close — `PKR 5,000` per accepted Monthly Close Pack**
  - **Included limits:** `1` legal entity · `<= 2` business bank/wallet accounts · `<= 400` monthly transactions · complete handover by the 3rd working day · zero per-seat fees.
- [ ] **Custom / Multi-Branch Close — `PKR [______]` flat per accepted close** *(Quoted upfront for `> 400` transactions, `> 2` accounts, multi-branch/entity, or payroll splits)*
- [ ] **Diagnostic Credit (Shop #3+ New Customers Only):** **`PKR 1,500`** upfront for Month-1 Diagnostic Close, **`100%` credited toward Month 2** if continuing. *(First 2 founding pilot shops receive Month 1 at `PKR 0` per [`pricing.md`](pricing.md).)*
- [ ] **Practice Wholesale (2–3 Client Post-Paid Pilot — Accounting / ACCA Practices Only):** **`PKR 1,750` per accepted monthly close** (`PKR 0` base fee, `PKR 0` on rejected drafts, `<= 400` txns & `<= 2` accounts per SME client; **partner's own platform-verified ACCA signs `human:expert`**).

### 2A. Practice Wholesale (2–3 Client Post-Paid Pilot) Annex *(Locked `2026-12-31`)*
- **Pricing, Billing Trigger & Exit:** Strictly **post-paid only after monthly close delivery and acceptance** (no upfront annual prepayment, no multi-year lock-in), with a **2-consecutive-missed-month penalty-free exit**, 12-month no-mid-term price lock, 90-day renewal notice, and 48-hour `$0`-exit-fee data export. Initial pilot scope is capped at **2–3 SME clients** until backup ops (`ops_backup_delegate`) and Backup ACCA #2 staffing are live.
- **`SEC-02` Reviewer Verification:** The practice's own ACCA reviewer must be platform-verified in `verified_reviewers` before signing any close pack — **SSO alone defaults to read-only `viewer` and never grants `reviewer`**.
- **Two-Track Pre-Production & Data Controller Boundary:** Unredacted real client files are **hard-stopped at `org_ledger_desk_sandbox`** until `REM-01` (executed vendor DPAs + lawyer-reviewed MSA/Order Form), `REM-03` (ALL-CAPS bank-name normalization), and `REM-04` (MFA) close. A **redacted-placeholder pre-production preview** is permitted *only* with explicit founder sign-off where the practice (as **data controller**) holds client engagement-letter consent and strips real names, account numbers, CNICs, and phone numbers prior to upload. Ledger Desk enforces Neon Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) and never claims its Step 31 privacy filter is anonymization.

---

## 3. Deliverable & Explicit Exclusions

- **Agreed Accepted Result:** One cash-basis Monthly Close Pack (deduplicated working ledger, matched receipt/supplier summary, 1-page cash-basis management P&L separating operating expenses from Owner's Drawings & internal transfers, Exception/Suspense disclosure, and tax-adviser handover memo) signed off by a platform-verified, NDA-bound ACCA reviewer within **3 business days** of complete handover (5–7 business days for Month-1 Diagnostic).
- **Explicit Exclusions (Agreed Upfront):** No FBR tax filing or statutory tax certification, no statutory audit opinion, no accrual SKU/inventory COGS valuation, no audited *udhaar* sub-ledger, no payroll processing, and **no hiding or off-record deletion of cash/Suspense items**.

---

## 4. Invoicing, Payment Rail & Release Timing

- **Payment Channel (Always Outside AI Chat):** Every invoice is payable strictly through Ledger Desk's payment page (`/billing/pay`), Stripe hosted checkout (where supported), or designated bank/Raast/Easypaisa transfer instructions — **never inside an AI chat screen**.
- **Selected Payment Rail:**
  - [ ] **Card-on-file (Stripe Hosted Checkout — international / supported entities):** Auto-captured upon ACCA approval; signed Close Pack PDF releases immediately.
  - [ ] **Manual Bank Transfer / Raast / Easypaisa (Pakistan local rails):** Upon ACCA approval, Ledger Desk sends a 3-number readiness notice + `/billing/pay` link; the final signed Close Pack PDF unlocks upon cleared payment (Net-7 invoice window). Verified repeat shops (`>= 2` on-time cleared invoices) may be granted a founder-enabled Net-7 PDF release option.
- **Late Payment:** Days 0–7 (Net-7) keep reads and mid-month `record_expense` open while blocking a 2nd `start_close`. Day 8+ unpaid transitions the account to `past_due` (all writes paused; reading books & prior paid packs stays open). Day 30+ unpaid transitions to `suspended` (read-only export preserved for 90 days; customer books are never deleted as payment leverage).
- **Disputes & Credits:** Customer may dispute an accepted close within **14 calendar days** of delivery with a specific accounting/categorization reason. Upheld disputes receive a full credit note recorded against the invoice without deleting audit or usage records.

---

## 5. Redacted Execution Record *(Private Signed Copy Kept Outside Git)*

- **Customer Signatory Role:** `[Shop Owner]` · **Date:** `[YYYY-MM-DD]`
- **Ledger Desk Signatory Role:** `Founder` · **Date:** `[YYYY-MM-DD]`
