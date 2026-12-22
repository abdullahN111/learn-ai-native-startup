# Pilot Data Permission & Handling — Ledger Desk (`venture/docs/data-permission.md`)

**Date:** `2026-12-22`  
**Applies To:** Slice A — Monthly Cash-Basis Close Pack (plus `record_expense` and `ask_books`)  
**Privacy Rail:** Zero real personal names, phone numbers, CNICs, account numbers, unapproved shop names, or real customer financial data are ever committed to Git ([`docs/privacy-and-evidence.md`](../../docs/privacy-and-evidence.md)). Automated tests and evals run strictly on 100% synthetic data (`SHOP_SYNTH_01`).

---

## 1. What Data Slice A Touches and Why

| Data Category | Examples in Slice A | Why Ledger Desk Needs It | Redaction / Minimization Rule |
| --- | --- | --- | --- |
| **Monthly Bank & Mobile-Wallet Statements** | Monthly JazzCash, Easypaisa, or IBFT bank transaction rows (date, amount in PKR, debit/credit, running balance, channel ref) | Deterministic deduplication, cash-basis categorization, ending-balance tie-out, and statement continuity check (KSoR Rule 10) | Month-1 Diagnostic uses owner-redacted or consistent-placeholder counterparty IDs (`CUSTOMER_01`, `SUPPLIER_01`); full account numbers and CNICs are never needed or stored in prompts |
| **Daily Cash / Notebook Entries** | Counter cash sales, local delivery/COD cash collections, cash expenses, daily till counts | Reconcile counter cash against wallet/bank deposits and detect till variances `> Rs. 500/day` or `> Rs. 2,000/month` (KSoR Rules 09, 11) | Counterparty names replaced with consistent placeholders before model processing |
| **Expense Receipt Photos & Notes (`record_expense`)** | Photo of supplier slip, utility bill, or owner's short WhatsApp note for small cash items `< Rs. 1,000` | Supporting evidence for expense categorization and petty-cash tolerance checks (KSoR Rule 07) | Stored strictly under company-scoped R2 key (`org:<orgId>:...`); personal identifiers outside transaction need are not extracted |
| **Owner Exception Answers (`"Pending N Answer"`)** | Owner confirmation classifying an unmatched IBFT transfer or mixed receipt (business vs. Owner's Drawings) | Clear Suspense items cleanly without guessing (KSoR Rules 05, 06, 10) | Recorded as append-only claims in SSoR (`case_records`) linked to the close matter |
| **Close Pack Outputs & Review Notes** | Reconciled working ledger, 1-page v2 Monthly Close Pack PDF, ACCA reviewer sign-off/rejection notes | Deliver verified monthly cash-basis management accounts and preserve audit trail (`review-contract.md`) | Released only to authorized shop owner/members after `human:expert` approval |

---

## 2. Where Data Is Stored, Who Can See It, and How Long It Is Kept

- **Where it is stored (on accounts Ledger Desk owns):**
  - **Structured ledger, case files, approvals & audit logs:** Neon Postgres (`production` branch via Hyperdrive + `pg`) with **Forced Row-Level Security** (`NOBYPASSRLS`) keyed by verified `orgId` (strictly isolated per shop).
  - **Receipt photos & Monthly Close Pack PDFs:** Cloudflare R2 object storage under per-company prefixes (`org:<orgId>:...`).
  - **Active conversation state:** Cloudflare Durable Objects (Pi Durable SQLite, 1 DO per shop conversation).
  - **Model processing rule (Hard Privacy Gate):** **Google Free Tier keys are NEVER used on real customer data** (Free Tier permits product-improvement training). Real pilot customer data may only be processed through **Paid-Tier LLM endpoints (`Used to improve our products: No`)** via Cloudflare AI Gateway — or after strict consistent-placeholder redaction outside model context.
- **Who can see a shop's data (least access):**
  1. **The shop's verified owner / authorized member** (via Better Auth sign-in or linked WhatsApp number / signed approval link).
  2. **One assigned, NDA-bound ACCA/CA Domain Reviewer (`human:expert`)** solely to verify exceptions and sign off the Monthly Close Pack under `review-contract.md`.
  3. **The Ledger Desk founder (system operator)** solely for onboarding, troubleshooting, and quality checks.
  - **Explicitly NEVER shared with:** FBR, tax authorities, competitors, other shops, ad networks, or public LLM training sets.
- **How long it is kept & deletion right:**
  - Retained while the shop is an active pilot or paying customer (and up to **90 days** after cancellation so the owner can download final PDFs/CSVs), **or deleted immediately upon written owner request** (implemented and tested end-to-end across Neon, R2, and Durable Objects in Step 30).
  - De-identified accounting *patterns* only enter KSoR as draft rules if approved by `human:expert` — **raw shop records never become shared knowledge**.

---

## 3. Pilot Customer Written Permission Request (Ready to Send)

Send via WhatsApp or email before any real pilot shop's files enter Ledger Desk's automated MVP worker (Steps 18–26):

> **Subject / Message: Written Permission for Your Pilot Accounting Data — Ledger Desk**
>
> Assalam-o-Alaikum,
>
> Before we run your shop's monthly records through Ledger Desk's software for your Monthly Close Pack, please confirm in writing that you give us permission to handle the following data strictly for preparing your close:
>
> 1. **What we use:** Your monthly bank/JazzCash/Easypaisa statement, daily cash/notebook entries, expense receipt photos/notes you send us, and your replies to `"Pending N Answer"` questions. *(You may continue redacting customer/supplier names with placeholders if you prefer.)*
> 2. **Who sees it:** Only you, me (Ledger Desk founder), and **1 assigned, NDA-bound ACCA/CA accountant** who checks and signs off your Monthly Close Pack. Your records are **never** shared with FBR, any third party, or other shops.
> 3. **Where it is kept & AI privacy:** Stored in isolated, private cloud storage per shop (never shared across shops) and processed only on paid, non-training AI APIs (`data not used to train models`).
> 4. **Retention & deletion:** Kept only while you work with us (up to 90 days after stopping so you can download your files), or permanently deleted anytime you message **"delete my data"**.
>
> Please reply **"Yes, I give permission for Ledger Desk to process my shop's monthly records under these terms"** (or let me know any change you want) before we load your records into the MVP system.

---

## 4. Redacted Copies of Pilot Customer Replies (Zero PII / Zero Real Names)

| Pilot ID | Request Sent Date | Status | Redacted Written Reply / Evidence Note |
| --- | :---: | :---: | --- |
| **`PILOT-01`** *(6-staff cash + Easypaisa/bank retailer)* | `2026-12-17` *(Month-1 manual diagnostic scope)* / **Pending** *(Step 18+ automated MVP data-permission text above)* | **Manual Month-1 Agreed (`2026-12-17`); Automated MVP Software Permission Pending** | **Manual Month-1 reply (`2026-12-17`, redacted):** *"Agreed"* to Month-1 Free Diagnostic Close on 1 redacted month with NDA-bound ACCA review (logged in `venture/evidence/pilot-commitments.md`). **Automated MVP software permission (`Section 3` above):** *Pending — to be sent and logged (redacted) before any real `PILOT-01` data enters the Step 18–20 worker and after Triggers 3 & 4 clear.* |
| **`PILOT-02`** *(Slot reserved)* | *Pending* | *Not yet onboarded* | *(Paste redacted written confirmation here once received; never include real names, phone numbers, or shop identifiers.)* |
