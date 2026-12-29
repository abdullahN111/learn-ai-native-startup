# Claude Connectors Directory — Listing Copy & Screenshot Plan (`venture/docs/listing/claude/listing.md`)

**Target Directory:** Anthropic Connectors Directory (`claude.ai/directory/manage`)  
**Remote MCP Endpoint:** `https://ledger-desk-prod.workers.dev/mcp` *(deploy pending Step 15 freeze lift)*  
**Prepared Date:** `2026-12-29`  
**Submission Status:** `[ ] Pending` *(held until Step 15 deploy freeze lifts and live HTTPS endpoint is reachable from Anthropic cloud egress)*

---

## 1. Directory Metadata

- **Connector Name:** Ledger Desk
- **Category:** Finance & Accounting / Business Operations
- **Short Tagline (≤ 80 chars):** Cash-basis month-end close packs, expense capture, and ACCA-reviewed books.
- **One-Paragraph Summary:**
  Ledger Desk prepares reconciled cash-basis Monthly Close Packs for independent retail shops and accounting practices. Connect Ledger Desk in Claude to check your month-end close status, inspect interactive Monthly Close dashboards, confirm unclear receipts held for your review (Suspense), capture mid-month expenses with receipt photos, and ask cited financial questions backed by documented cash-basis accounting rules — with **an NDA-bound qualified accountant (`ACCA / CA`) sign-off included** before any Monthly Close Pack is released.

---

## 2. Your First 5 Minutes (New Workspace + Who Supplies the ACCA)

New to Ledger Desk? You do not need an existing workspace or a separate accountant before clicking **Connect**:

1. **Create your shop workspace (1 minute):** Click **Connect** in Claude and sign up for a free Ledger Desk account (`PKR 0` setup, `PKR 0` monthly base fee).
2. **Choose your starting path:** Founding shops start with our Month-1 Diagnostic or Starter Clean-Close; accounting practices can connect client workspaces under Practice Wholesale.
3. **Who supplies the qualified accountant (`ACCA / CA`)?**
   - **For retail shops (`Starter` / `Growth`):** **Ledger Desk includes an NDA-bound, platform-verified ACCA reviewer inside your `PKR 3,500–5,000` accepted-close fee** — you do **not** have to hire a separate CA on top of Ledger Desk.
   - **For accounting practices (`Practice Wholesale`):** Bring your own platform-verified ACCA reviewer to sign off client packs at `PKR 1,750` per accepted close.
4. **Capture your first expense or hand over statements (2 minutes):** Record a cash expense directly in Claude, or send your monthly bank/Easypaisa statement and daily cash notebook photos through Ledger Desk's WhatsApp/web intake — your shop's private ledger updates immediately inside Claude.

---

## 3. Trust Summary (Plain-English Commitments)

- **Never shared with FBR, competitors, or other shops:** Your daily sales, supplier prices, and receipts stay behind database-level per-company walls (Forced Row-Level Security) and are never shared across businesses.
- **You always own your books:** Read-only access to prior books and 90-day data exports remain open even if you pause, cancel, or dispute an invoice — we never delete books as payment leverage.
- **Zero AI model training on your books:** Paid-Tier commercial AI APIs only (Google Gemini Paid Tier and optional Anthropic commercial API, disclosed in [`privacy-and-data-use.md`](privacy-and-data-use.md)); every accounting total is computed deterministically on our server, never by AI mental math.

---

## 4. Pricing & Access Model (Honest Pure-Metered Framing)

- **Free to install and connect:** Adding Ledger Desk in Claude costs `PKR 0`, with **`PKR 0` monthly base fee** and zero per-seat fees (owners, read-only staff viewers, and assigned accountants collaborate in one workspace).
- **Pay strictly for accepted finished work:** Ledger Desk bills **`PKR 3,500–5,000` only when an NDA-bound ACCA reviewer approves your Monthly Close Pack** (rejected closes are mechanically `PKR 0`).
- **Off-platform billing:** All payment collection happens outside Claude at Ledger Desk's `/billing/pay` page (never inside chat). Unpaid or overdue accounts retain read-only access to prior books and `/billing/pay`, while new closes and ledger writes pause until settled.

---

## 5. Realistic Domain Examples (Accountant & Shop-Owner Prompts)

1. **Check month-end close readiness:** *"Show my December 2026 close status and open the Monthly Close dashboard."* → calls `query_monthly_close_summary` and `show_dashboard`.
2. **Confirm unclear items before sign-off:** *"Which unclear receipts are waiting for my confirmation before the ACCA reviewer signs off December?"* → calls `list_open_questions` and `review_open_questions` (never deletes or hides rows).
3. **Ask cited financial questions:** *"How much did we spend on packaging suppliers in November 2026 vs. October 2026, excluding personal owner drawings?"* → calls `ask_books` with exact server-calculated PKR totals, as-of date, and documented accounting rule citations.
4. **Capture a mid-month expense:** *"Record a PKR 950 cash expense for packaging tape from Alpha Packaging today."* → calls `record_expense` with deterministic petty-cash receipt checks and duplicate detection.
5. **Look up accounting rules:** *"What is Ledger Desk's rule on missing receipts and mixed personal/business bills?"* → calls `search_documents` citing approved cash-basis accounting rules and versions.

---

## 6. Explicit Scope & Safety Boundaries

- **In scope:** Cash-basis monthly reconciliation (cash + bank/wallet statements), deterministic duplicate exclusion, unclear-item confirmation workflow (Suspense), role-scoped financial Q&A (`viewer` role redacts staff wages and personal owner drawings), and verified ACCA sign-off gating.
- **Out of scope (connector abstains cleanly):** Automated FBR tax filing or tax calculation, live bank-login scraping, SKU/accrual COGS valuation, and card POS / courier COD cutoff parsing.
- **Human-in-the-loop governance:** Neither Claude nor a shop owner can self-approve the independent ACCA sign-off gate; irreversible actions (`approve_or_reject_close`, `halt_close`) require explicit server-verified confirmation.

---

## 7. Screenshot Plan (100% Synthetic Data Only — Live Capture Pending Freeze Lift)

All directory screenshots will be captured strictly against the synthetic `dir-reviewer-demo` workspace (zero real customer records):

| # | Screenshot Asset | What It Shows | Status |
| :---: | --- | --- | :---: |
| 1 | `claude-01-close-dashboard.png` | Interactive `ui://ledger-desk/dashboard` MCP App rendered inside Claude showing reconciled cash inflows, operating expenses, unclear items count, and rule citations | `[ ] Pending freeze lift` |
| 2 | `claude-02-suspense-review.png` | Interactive `ui://ledger-desk/review-open-questions` MCP App showing owner confirmation of unclear receipts (zero "delete/hide" controls) | `[ ] Pending freeze lift` |
| 3 | `claude-03-ask-books-cited.png` | Cited `ask_books` answer separating Operating Expenses from Owner Drawings (Rule 05) with exact PKR figures and as-of date | `[ ] Pending freeze lift` |
| 4 | `claude-04-billing-elicitation.png` | Unpaid/overdue write cleanly returning an off-chat `/billing/pay` link with zero card entry in Claude | `[ ] Pending freeze lift` |
| 5 | `claude-05-oauth-admin-scope.png` | Better Auth OAuth 2.1 consent & least-privilege organization role enforcement | `[ ] Pending freeze lift` |
