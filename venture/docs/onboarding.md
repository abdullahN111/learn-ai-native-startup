# Pilot Customer Onboarding Guide — Ledger Desk (`venture/docs/onboarding.md`)

**Date:** `2026-12-24`  
**Route:** **Native First** (WhatsApp + authenticated web/API import into Ledger Desk's Neon records behind `src/dsor/`, plus optional `/mcp` connector inside Claude or ChatGPT)  
**Privacy Rail ([`docs/privacy-and-evidence.md`](../../docs/privacy-and-evidence.md)):** Pilot data stays strictly in production under Forced RLS — **never** in Git, never in test fixtures, and never in AI chats outside Paid-Tier non-training APIs.

---

## Step 0: Internal Pre-Onboarding Gate (Founder Checks Before Inviting Any Real Shop)

Do **not** invite a real shop onto `ledger-desk-prod` until every box below is checked:
- [ ] Step 15 deploy freeze lifted (Triggers 3 & 4 cleared) and `ledger-desk-prod` deployed & passing production cross-tenant verification ([`deploy.md`](../product/docs/deploy.md)).
- [ ] Step 24 §4 External Human Security Review signed off ([`security-review.md`](security-review.md) §4).
- [ ] Qualified lawyer review completed on [`privacy-notice.md`](privacy-notice.md), [`pilot-terms.md`](pilot-terms.md), [`contract-of-success.md`](contract-of-success.md), and paid per-close ACCA terms ([`founders.md`](founders.md) §3).
- [ ] Paid-Tier LLM key (`Used to improve our products: No`) active in production — zero Google Free Tier keys.
- [ ] Domain Reviewer capacity confirmed (`1–2` concurrent active shops max per [`founders.md`](founders.md) §3) and assigned ACCA account registered in Neon `verified_reviewers`.
- [ ] One-page [`contract-of-success.md`](contract-of-success.md) agreed and signed with the shop's named sponsor (original archived privately outside Git; redacted copy committed in `venture/evidence/pilots/`).

---

## Step 1: Invitation & Role Setup (Strict Separation of Duties)

1. **Create the shop's isolated organization** in Better Auth (`organization()` plugin), assigning a unique opaque `orgId`.
2. **Invite the Sponsor as `owner`:**
   - The shop `owner` can import statements, record expenses (`record_expense`), answer Suspense check-ins (`record_owner_answer`), start closes, manage shop staff (`viewer`), link/unlink WhatsApp phones, and pull the company emergency stop switch (`coordinator:stop`).
   - The `owner` can **never** approve a Monthly Close Pack and can **never** invite an unverified email as `reviewer` (enforced fail-closed by `verified_reviewers`, `SEC-02`).
3. **Optional — Invite shop staff as `viewer` (read-only):**
   - `viewer` can run `ask_books` and `query_monthly_close_summary` only.
   - `cash_wages`, `staff_advances`, and `owner_drawing_personal` are automatically redacted from `viewer` across all API routes and MCP tools (`SEC-08`/`SEC-09`).
4. **Assign the NDA-bound ACCA Domain Reviewer (`reviewer`):**
   - Only platform-verified ACCA accounts pre-registered in `verified_reviewers` (via `PLATFORM_ADMIN_SECRET`) can hold `reviewer` authority and sign off closes.

---

## Step 2: Sign-In & WhatsApp Channel Linking

1. **Web sign-in:** Sponsor opens the invite link, sets a strong password, and confirms access to `/api/v1/me` (returning their verified `orgId` and `owner` role).
2. **Link WhatsApp number (optional daily intake channel):**
   - While signed in, owner requests a **10-minute one-time linking code** (`POST /api/v1/channels/whatsapp/link-code`) and confirms it (`POST /api/v1/channels/whatsapp/link`) to bind 1 WhatsApp number to 1 verified member (`whatsapp_links`, Forced RLS).
   - **Security brief given to owner:**
     - Approvals and close sign-offs are **never** accepted by WhatsApp chat reply — only via authenticated signed links or confirmed app actions.
     - If a phone is lost, borrowed, or SIM-swapped, unlink it immediately via `POST /api/v1/channels/whatsapp/unlink` (or notify the founder immediately).

---

## Step 3: Written Data Permission (Mandatory Before Any Records Enter MVP)

1. Send the exact plain-English written permission message in [`venture/docs/data-permission.md`](data-permission.md) §3 via WhatsApp or email.
2. Wait for the sponsor's written reply confirming permission (allowing optional consistent-placeholder redaction like `SUPPLIER_01` / `CUSTOMER_01`).
3. Archive the original reply privately outside Git and log the redacted status (date + Pilot ID only, zero PII) in [`venture/docs/data-permission.md`](data-permission.md) §4.

---

## Step 4: Bringing In Existing Records Through the Governed Door (Native First)

**Zero hand-edits in Neon.** Every existing statement, cash/notebook export, and Chart of Accounts setup enters strictly through Ledger Desk's governed DSoR door (`src/dsor/` Section 21 pipeline):

1. **Collect the shop's complete 1-month export set:**
   - **Chart of Accounts (JSON/CSV):** Either confirm Ledger Desk's standard cash-basis retail Chart of Accounts (`online_transfer`, `local_delivery_cod`, `counter_cash`, `supplier_stock_packaging`, `delivery_rider_fee`, `shop_ops`, `cash_wages`, `staff_advances`, `owner_drawing_personal`, `own_account_raast_transfer`, `suspense`) or import approved custom sub-accounts.
   - **Monthly Bank & Mobile-Wallet Statements (CSV/JSON):** Continuous full-month bank, Easypaisa, or JazzCash statement rows with date (`YYYY-MM-DD`), exact PKR decimal amount (`amountPkr`), `currency` (`PKR`), `direction` (`in` | `out`), running/ending balance, and channel reference.
   - **Daily Cash & Notebook Totals:** Counter cash sales, local rider COD cash, daily cash expenses, and receipt photos (`jpeg`/`png`/`webp`/`pdf`, max `5 MB` — uploaded to company-scoped R2 `org:<orgId>:...`).
2. **Submit through the governed import endpoint (`POST /api/v1/imports/records`, `owner` only):**
   - Authenticated session supplies verified `orgId` and `userId` (never trusted from request body).
   - Every batch carries a deterministic `idempotencyKey` so retries never double-post rows.
   - Zod 4 + DSoR Section 21 controls validate every row, check exact PKR minor-unit arithmetic, check opening/ending balance tie-out, run deterministic deduplication, and record the DSoR audit decision **before** returning.
3. **Fail-closed refusal on malformed imports:**
   - Any malformed CSV/JSON structure, invalid date, negative/non-numeric amount, unsupported/invalid currency, missing required columns, or broken statement balance tie-out is **refused atomically** with an actionable error message and logged refusal decision — zero partial rows enter the ledger.
   - If the export fails validation, help the owner re-export the clean continuous month (target founder onboarding/intake prep `≤ 45 min`).

---

## Step 5: First Finished Job (End-to-End Monthly Close)

1. **Kick off the close:** Trigger `MonthlyCloseWorkflow` (`POST /api/v1/closes/start` or MCP `start_close`) for the target `YYYY-MM` period. Every step emits a single `correlation_id` and records Forced-RLS `usage` rows.
2. **Owner `"Pending N Answer"` check-in:**
   - Unmatched transfers, missing receipts `≥ Rs. 1,000` (or over the `Rs. 5,000/month` petty-cash cap), and mixed personal/business slips land transparently in **Suspense** (never deleted or guessed).
   - Owner answers via signed expiring web link (7-day TTL) or inside Claude/ChatGPT via `review_open_questions` / `record_owner_answer`.
3. **ACCA `human:expert` review & sign-off:**
   - Once tie-out checks pass (KSoR Rule 10), the assigned NDA-bound ACCA reviewer opens the signed approval link (48-hour TTL, bound to `ledgerSnapshotHash`) or MCP review screen, verifies flagged exceptions (target `≤ 35 min`), and submits **Approve** (with 5-minute sealed confirmation) or **Reject (`Needs Revision`)** with a required note.
4. **Release & verification:**
   - Upon ACCA approval, deliver the 1-page v2 **Monthly Close Pack PDF** + reconciled working ledger CSV/Sheet.
   - Confirm with the sponsor against the [`contract-of-success.md`](contract-of-success.md) targets (delivery speed, `< 10` owner questions, clarity of cash flow).
   - After the shop's **2nd completed job**, send the optional anonymous 3-question Sean Ellis survey link ([`sean-ellis-survey.md`](sean-ellis-survey.md)).

---

## Step 6: Optional — Connecting the MCP Connector in Claude or ChatGPT

For owners or ACCA reviewers who want to check their books or answer Suspense questions inside Claude or ChatGPT:

1. **Add the remote MCP server URL:**
   - In **Claude** (Settings → Connectors → Add custom connector) or **ChatGPT** (Settings → Apps & Connectors → Add MCP server), enter Ledger Desk's production `/mcp` URL (`https://<prod-host>/mcp`).
2. **Sign in via Better Auth OAuth 2.1 + PKCE:**
   - Complete the browser consent flow using the same Ledger Desk account created in Step 2. Never share or paste raw tokens.
3. **Verify on one read-only check:**
   - Ask: *"Give me November's monthly close summary"* (`query_monthly_close_summary`) or *"How much did we spend on supplier stock and packaging in November?"* (`ask_books`).
   - Confirm the response shows exact PKR figures, `asOfDate`, KSoR citations, and (for `viewer` accounts) hides `cash_wages`, `staff_advances`, and `owner_drawing_personal`.
4. **Review screen & confirmations:**
   - Ask *"Show me open questions to review for November"* to open the interactive MCP App screen (`review_open_questions`, with automatic plain-text fallback on non-app clients).
   - Remind the user that irreversible actions (`approve_or_reject_close`, `halt_close`) require explicit confirmation within 5 minutes and never run silently from receipt text.

---

## Step 7: Structured Feedback Intake & Weekly Review Loop

1. **Where feedback goes:** Every bug, feature request, praise, or point of confusion heard from a pilot shop is recorded immediately via Ledger Desk's authenticated feedback intake endpoint (`POST /api/v1/feedback`) into the production Forced-RLS `feedback_items` table — **never in Git**.
2. **Exact fields recorded (zero PII):**
   - `org_id` (derived strictly from verified auth — never body input)
   - `kind`: `bug` | `request` | `praise` | `confusion`
   - `correlation_id`: linked job's `corr_<id>` (when tied to a job)
   - `description`: short plain-English summary scrubbed of any personal names, phone numbers, email addresses, or counterparty identities (requests containing raw contact PII are rejected fail-closed)
3. **Weekly founder-first loop:**
   - Each week during the pilot, the **founder reads the week's feedback and anonymized weekly usage report first** and writes `venture/evidence/pilots/week-NN.md`.
   - Only after the founder's synthesis is written does the AI co-founder review the anonymized weekly items and report to identify misses, overweighting, and the single highest-impact change for the Contract of Success.
   - Completed changes and their measured outcomes are logged as cycles (`Heard → Changed → Measured`) in `venture/evidence/pilots/iteration-log.md`.

---

## Step 8: Plain-English Accounting FAQ for Pilot Owners *(DRAFT — Pending ACCA `human:expert` Review)*

> **Domain-Expert Draft Notice (`AGENTS.md` / `venture/CLAUDE.md`):** The Q&A below was drafted with AI domain-expert assistance from our admitted KSoR rules (Rules 01, 05, 06, 07, 09, 10, 14). **It is a DRAFT and must be reviewed and signed off by our qualified ACCA Domain Reviewer (`human:expert`) before being shared with any real pilot shop.**

1. **Why is my personal withdrawal not reducing my shop's Operating Profit? *(KSoR Rule 05)***
   - Cash or Easypaisa transfers taken for personal/home use are recorded as **Owner's Drawings** (Non-Operating Outflows), shown clearly below Operating Profit so you can see both how much the shop actually earned and how much cash you took home.
2. **Why aren't transfers between my shop till and my own Easypaisa/bank account counted as sales or expenses? *(KSoR Rule 09)***
   - Moving money from one business pocket to another doesn't create new income or expense. We match and exclude internal transfers so your sales aren't double-counted.
3. **Why can't Ledger Desk just delete or hide an unclear cash item? *(KSoR Rules 06 & 10)***
   - Deleting an unexplained entry breaks your opening-to-closing cash balance tie-out. Instead, unclear items sit transparently in **Suspense (`Pending N Answer`)** until you confirm what they were for — and any unanswered items are disclosed clearly in the Exception Summary.
4. **What if I lost a small cash receipt for chai, tape, or a rider tip? *(KSoR Rule 07)***
   - Small cash expenses under **`Rs. 1,000`** can be recorded with your short WhatsApp note up to **`Rs. 5,000` per month** total. Items at or above `Rs. 1,000` without a receipt (or above the monthly cap) are flagged for review so your records stay clean.
5. **Can I submit the Monthly Close Pack directly to FBR? *(KSoR Rules 17–19 & `pilot-terms.md`)***
   - No — Ledger Desk delivers **cash-basis management accounts** and a clean handover schedule for your external tax adviser, who verifies applicable FBR rates and handles any statutory tax filing.
