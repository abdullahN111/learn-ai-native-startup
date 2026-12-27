# Privacy Notice — Ledger Desk (`venture/docs/privacy-notice.md`)

> **Important Notice (Not Legal Advice):** This document is a plain-English draft written by the Ledger Desk founder during the pre-launch security review (Step 24). **A qualified lawyer in the relevant jurisdiction(s) must review and approve this Privacy Notice before any real customer data arrives or any paid pilot begins.** Nothing in this document is legal advice.

**Effective Status:** Draft for Pre-Pilot Legal Review  
**Last Updated:** `2026-12-24`  
**Service Covered:** Ledger Desk — Monthly Cash-Basis Close Pack, conversational expense recording (`record_expense`), and financial Q&A (`ask_books`) via WhatsApp, web links, and MCP connectors inside AI apps (Claude and ChatGPT).

---

## 1. What We Collect and Why

We collect only the records and account details needed to prepare, verify, and deliver your shop's cash-basis **Monthly Close Pack** and answer your financial questions:

| Category | What We Collect | Why We Need It |
| --- | --- | --- |
| **Account & Access Details** | Name, email address, hashed password, company name, role (`owner`, `reviewer`, `viewer`), and linked WhatsApp phone number (linked only after you confirm a 10-minute one-time code while signed in). | Sign you in securely, enforce per-company access walls, and ensure only the right people can record expenses, view sensitive lines, or approve a close. |
| **Monthly Bank & Wallet Statements** | Monthly bank, JazzCash, or Easypaisa transaction rows (dates, amounts in PKR, debit/credit, running balance, channel references). You may redact counterparty names with consistent placeholders (e.g., `SUPPLIER_01`, `CUSTOMER_01`). | Deduplicate overlapping entries, verify statement continuity, categorize cash-basis activity, and reconcile ending balances under our accounting rules. |
| **Daily Cash & Notebook Entries** | Counter cash sales, local delivery cash collections, cash expenses, and daily till counts. | Reconcile counter cash against wallet/bank deposits and flag till variances. |
| **Expense Receipts & Notes** | Receipt photos/PDFs (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, max 5 MB) and short written notes sent via WhatsApp, web, or MCP. | Provide audit evidence for expenses and check missing-receipt tolerances. |
| **Exception Answers & Sign-Off Records** | Owner replies to `"Pending N Answer"` Suspense items, ACCA reviewer sign-off/rejection notes, and append-only audit/case-file entries. | Clear unresolved items transparently without deleting history and record human sign-off before releasing any Monthly Close Pack. |
| **Safe Operational Logs** | Correlation IDs, tool names, roles, timestamps, and pass/fail outcomes. | Troubleshooting and security monitoring. **We do NOT log receipt notes, supplier names, rupee amounts, or free-text answers in operational audit logs or event queues.** |

We do **not** ask for your CNIC, personal non-business bank accounts, bank login passwords, or live banking credentials.

---

## 2. Where Your Data Is Stored

All customer data is stored on accounts owned and controlled by Ledger Desk, strictly separated per company:

- **Structured ledger, case files, sign-ins, and audit logs:** **Neon Postgres** (serverless PostgreSQL) with **Forced Row-Level Security** (`NOBYPASSRLS` application role) so one company's database transaction cannot read or write another company's rows.
- **Receipt photos and Monthly Close Pack PDFs:** **Cloudflare R2** object storage keyed strictly under company-scoped prefixes (`org:<companyId>:...`).
- **Active conversation state & review drafts:** **Cloudflare Durable Objects** (one isolated object per company/conversation or per user for review drafts; unfinished review drafts auto-clear on submission and expire after **14 days**).
- **WhatsApp transport:** Messages and receipt media sent via WhatsApp pass through Meta's WhatsApp Business Cloud API under Meta's platform terms before reaching Ledger Desk's HMAC-verified webhook.

---

## 3. Which AI Model Providers See Your Data — and Under What Terms

Ledger Desk uses AI models to assist with extraction, categorization drafts, and conversational Q&A (while all accounting arithmetic, deduplication, and authority checks run in deterministic code):

- **Default model provider:** **Google Gemini API** (default `gemini-3.5-flash-lite`) routed through **Cloudflare AI Gateway** (with support for Anthropic Claude or OpenAI models where configured).
- **Hard Non-Training Gate:** **Free-tier AI API keys are NEVER used on real customer data.** Before any real customer's financial records touch an AI model, Ledger Desk must process them exclusively under **Paid-Tier / Commercial API terms where the provider commits that inputs and outputs are NOT used to train or improve their models** (`Used to improve our products: No`), or after strict consistent-placeholder redaction outside model context.
- **When you use Ledger Desk inside Claude or ChatGPT (MCP):** Only the tool inputs/outputs you invoke in that chat pass through your chosen AI host app (Anthropic Claude or OpenAI ChatGPT) under your own account's terms with that host. Ledger Desk marks all customer record text as untrusted data and minimizes what is sent back.
- **Privacy filter layer (Step 31 — measured control, never anonymization or a guarantee):** Before customer text leaves our infrastructure for model calls, logs, AI Gateway, MCP responses, search embeddings, or worker memory, Ledger Desk runs an open-weight personal-data detector (**OpenAI Privacy Filter**, Apache 2.0) paired with deterministic fixed-format rules for Pakistani mobile numbers, CNICs, IBANs, account numbers, and emails on our own infrastructure (local Node 24 + Docker in dev; Cloudflare Container `standard-1` in production) so checking text creates zero copies at another company. Placeholder restore mappings (`privacy_placeholder_mappings`) are isolated per company under Forced RLS, expire automatically after **14 days**, and are erased immediately on deletion requests. **Honest limit:** This filter is a **measured defense-in-depth layer** (with per-label precision, recall, and known regional/script misses published in `venture/product/docs/privacy-filter-eval.md`) — it is **never** claimed to be anonymization, a compliance certification, or a 100% guarantee.
- **No cross-customer model sharing:** Your raw books, receipts, and transactions are **never** shared with other shops and **never** become shared knowledge. Only de-identified, general accounting *rules* reviewed and explicitly approved by a qualified accountant (`human:expert`) can enter Ledger Desk's shared rulebook.

---

## 4. Who Can See Your Data (Least Access)

Access to a shop's records is restricted to:
1. **Your verified shop `owner`** (full shop records, expenses, Suspense answers, member & WhatsApp link management).
2. **Your authorized shop `viewer` staff** (strictly read-only access to permitted operating summaries; **`cash_wages`, `staff_advances`, and `owner_drawing_personal` are hidden/redacted from `viewer` across all tools and API routes**).
3. **One assigned, NDA-bound, platform-verified ACCA/CA Domain Reviewer (`human:expert`)** solely to verify exceptions and sign off your Monthly Close Pack. Shop owners cannot add unverified accounts as `reviewer`.
4. **The Ledger Desk founder (system operator)** strictly for onboarding, troubleshooting, and security support.

We **never** sell your data and **never** share it with tax authorities (such as FBR), competitors, other shops, or advertising networks, unless required by a binding legal order.

---

## 5. How Long We Keep Your Data — and How to Delete It

- **Active retention:** We keep your ledger, receipts, and Close Packs for as long as you remain an active pilot or paying customer.
- **Post-cancellation grace period:** After you stop using Ledger Desk, we retain your records for up to **90 days** so you can download final PDFs and CSVs, after which they are scheduled for permanent deletion.
- **Unfinished review drafts:** Auto-cleared immediately on submission or expired automatically after **14 days**.
- **How to request immediate deletion:** Send a written request from your verified owner email or linked WhatsApp number saying **"Delete my shop data"**. We will permanently delete your shop's records across Neon Postgres, Cloudflare R2, and Durable Objects (and confirm deletion in writing) within **7 business days**, except where minimal billing/legal records must be retained by law. *(Automated end-to-end deletion verification is implemented and tested in Step 30 before broad launch.)*
- **Lost or stolen phone:** You can unlink a lost or SIM-swapped WhatsApp phone immediately in the app (or by contacting the founder) so no messages from that number can reach your books.

---

## 6. Security Measures Summary

- Verified sessions and OAuth 2.1 + PKCE via Better Auth, with live database membership re-checks on every request (removed or demoted members lose access immediately).
- Forced Row-Level Security in Postgres and per-company Durable Objects/R2 key prefixes.
- HMAC-SHA256 signature verification on Meta WhatsApp webhooks, bank webhooks, expiring approval links (bound to the named reviewer and ledger snapshot hash), and 5-minute single-use confirmations for irreversible actions.
- Approvals are **never** accepted via WhatsApp chat replies.
- Strict receipt file-type/size/active-content validation and prompt-injection defenses treating every customer document strictly as data, never instructions.

---

## 7. Contact & Pre-Launch Legal Review Reminder

- **Contact (role only — no personal contact details committed in Git):** Ledger Desk Founder / Data Controller (contact channel provided directly to pilot shops during onboarding).
- **Legal review requirement:** **This draft Privacy Notice must be reviewed and finalized by a qualified lawyer before any real customer data is collected or processed.**
