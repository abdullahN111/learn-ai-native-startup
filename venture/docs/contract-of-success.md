# Founding Pilot Contract of Success (One-Page Template) — Ledger Desk

> **Important Notice (Not Legal Advice):** This one-page template is a plain-English founder draft aligned with [`pilot-terms.md`](pilot-terms.md) and [`privacy-notice.md`](privacy-notice.md). **A qualified lawyer must review and approve our pilot contract templates before signing binding agreements, accepting real customer data into the live MVP, or collecting paid invoices.**
>
> **Privacy & Git Rule ([`docs/privacy-and-evidence.md`](../../docs/privacy-and-evidence.md)):** Never write any real person's name, email, phone number, signature, or unapproved shop name in this template or in Git. Keep signed originals strictly outside this repository in the founder's private encrypted folder; commit only **redacted copies** (roles and Pilot IDs only) in `venture/evidence/pilots/`.

---

## 1. Parties & Pilot Scope *(Roles Only — Zero Personal Details)*

| Field | Value to Fill With Sponsor *(Redact Before Committing)* |
| --- | --- |
| **Pilot ID** | `PILOT-__` *(e.g., `PILOT-01`, `PILOT-02`)* |
| **Shop Profile (Anonymized)** | `[e.g., Independent 2–10 paid staff specialty fragrance/cosmetics shop, cash + Easypaisa/JazzCash/bank]` |
| **Named Sponsor (Role Only)** | `[e.g., Shop Owner — wants the monthly close result and holds authority to approve post-pilot payment]` |
| **Authorized Shop Users (Roles Only)** | `owner` (`[role]`), optional read-only `viewer` (`[role or None]`) |
| **Assigned Domain Reviewer (Role Only)** | `1` platform-verified, NDA-bound ACCA/CA Domain Reviewer (`human:expert`) |
| **Pilot Period Covered** | Month 1 (Diagnostic Close): `[YYYY-MM]` · Month 2 (First Paid Close if continuing): `[YYYY-MM]` |
| **Date Agreed** | `[YYYY-MM-DD]` |

---

## 2. The Agreed Result *(In the Customer's Words)*

> *"[Insert the sponsor's exact plain-English outcome — e.g., 'Deliver our `[Month YYYY]` cash-basis Monthly Close Pack (reconciled working ledger + 1-page management cash-flow P&L with personal drawings and internal transfers separated cleanly) within 5–7 business days of handing over complete bank/wallet statements and daily cash records, with fewer than 10 clarifying questions to the owner, signed off by an NDA-bound ACCA accountant.']"*

**Included in Pilot:**
- Complete deterministic deduplication and cash-basis categorization of complete monthly bank/Easypaisa/JazzCash statements + daily cash/notebook records imported through Ledger Desk's governed door.
- Plain-English `"Pending N Answer"` Suspense check-in (never silently deleting, hiding, or guessing unclear items).
- Independent review and sign-off by `1` NDA-bound ACCA/CA Domain Reviewer (`human:expert`) before release.
- Access to `record_expense` and `ask_books` (via WhatsApp/web links and optional Claude/ChatGPT MCP connector).

**Explicitly Out of Scope (Agreed Upfront):** No FBR tax filing or statutory tax certification (handover memo for your external tax adviser only), no statutory audit opinion, no accrual SKU/inventory COGS valuation, no audited customer credit (*udhaar*) sub-ledger, no payroll processing (paid cash wages/advances recorded only as cash outflows when paid), and **no hiding or off-record deletion of cash/Suspense items**.

---

## 3. Target Dates & How Success Is Measured *(Linked to [`metrics.md`](metrics.md))*

| Success Criterion | Agreed Target | How It Is Measured |
| --- | --- | --- |
| **1. Complete Handover (Activation Input)** | Full continuous `[Month YYYY]` bank/wallet statement(s) + daily cash/notebook totals delivered by **`[YYYY-MM-DD]`** | Imported and validated through Ledger Desk's governed door (no missing statement pages; partial diaries do not qualify) |
| **2. Delivery Speed & Quality (Activation)** | Month-1 Diagnostic Close Pack delivered within **5–7 business days** of complete handover *(Month 2+: within **3 business days**)*; **fewer than `10` clarifying questions** to the owner | Timestamped ACCA `human:expert` **approved** Monthly Close Pack released (`Pending: 0` or explicitly disclosed Suspense items; accuracy overrides speed) |
| **3. Owner Effort & Clarity** | Sponsor confirms the 1-page Close Pack answers their real monthly cash-in / cash-out / profit question without manual spreadsheet cleanup | Sponsor written sign-off at close review + anonymized feedback logged in intake |
| **4. Month-2 Continuation (Day 30 Retention)** | Sponsor initiates and completes the second consecutive monthly close (`[Next Month YYYY]`) | Second monthly handover + completed paid close within days `25–35` (`metrics.md`) |
| **5. Internal Unit-Economics Guardrail *(Ledger Desk Tracked)*** | ACCA review **`≤ 35 min`** (`≤ PKR 1,200/close`) and founder intake prep **`≤ 45 min`** | Forced-RLS `usage` telemetry (`correlation_id` per close) |

---

## 4. Sign-Off & Post-Pilot Commercial Decision

- **Who Signs Off on Accounting Accuracy:** Assigned NDA-bound ACCA/CA Domain Reviewer (`human:expert`) — no Close Pack ships without this sign-off.
- **Who Signs Off on Pilot Success & Payment:** The Named Sponsor (`[Shop Owner — Role Only]`), within **7 calendar days** of receiving the Month-1 Diagnostic Close Pack.
- **Pilot & Post-Pilot Price (Time-Boxed Founding Pilot Rate per [`pilot-terms.md`](pilot-terms.md) & [`first-price.md`](first-price.md)):**
  - **Month 1 (Diagnostic Close):** **`PKR 0`** (free on 1 complete month of business records).
  - **Month 2 onward (if pilot succeeds and sponsor elects to continue):** **`PKR 3,500` per signed Monthly Close Pack**, locked for up to **3 months** (standard pricing reviewed toward `PKR 5,000+/month` afterward with 30 days' written notice).
  - **Payment & Opt-Out:** Paid via bank transfer or Easypaisa invoice within **7 calendar days** of Month-1 approval / Month-2 start. **Cleared payment — never silence — confirms continuation.** Either party may end the pilot at the end of any close cycle in writing with zero penalty.

---

## 5. Data Permission, Confidentiality & Redacted Sign-Off Record

- **Written Data Permission:** Customer records enter the live MVP **only** after the sponsor confirms the written permission terms in [`data-permission.md`](data-permission.md) §3 (strict per-company isolation, Paid-Tier non-training AI APIs, zero sharing with FBR/competitors/other shops, deletion on written request).
- **Redacted Confirmation Log *(Zero Real Names or Signatures in Git)*:**
  - **Sponsor Role:** `[e.g., Shop Owner]` · **Confirmed Date:** `[YYYY-MM-DD]` · **Channel:** `[WhatsApp / Signed PDF archived privately outside Git]`
  - **Ledger Desk Signatory Role:** `Founder` · **Date:** `[YYYY-MM-DD]`
