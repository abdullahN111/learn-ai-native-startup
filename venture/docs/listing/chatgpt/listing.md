# ChatGPT Apps Directory — Submission Copy, Metadata & Media Plan (`venture/docs/listing/chatgpt/listing.md`)

**Target Directory:** ChatGPT Apps Directory (`platform.openai.com/apps-manage`)  
**Remote MCP Endpoint:** `https://ledger-desk-prod.workers.dev/mcp` *(stable locked production origin once Step 15 deploy freeze lifts)*  
**Prepared Date:** `2026-12-29`  
**Submission Status:** `[ ] Pending` *(held until Step 15 deploy freeze lifts, domain verification is hosted, and walkthrough video is recorded)*

---

## 1. App Metadata (Compliant With OpenAI Naming & Non-Beta Rules)

- **App Name:** **Ledger Desk** *(strictly our brand name — never generic names such as "Ledger Desk MCP" and zero "beta/trial/demo" labels)*
- **Subtitle (≤ 60 chars):** Cash-basis month-end close packs & bookkeeping review
- **Category:** Finance / Accounting & Productivity
- **Icon Specification (`64×64` PNG, transparent/clean border):** Minimalist ledger-book monogram in deep navy (`#0F2744`) with emerald check accent (`#10B981`), matching Ledger Desk's web UI palette *(asset export queued with live media capture)*.
- **Full App Description:**
  Ledger Desk helps independent retail shop owners and accounting practices complete cash-basis **Monthly Close Packs** with deterministic accounting controls and **an NDA-bound qualified accountant (`ACCA / CA`) sign-off included**. Inside ChatGPT, connected teams can view interactive Monthly Close dashboards (`ui://ledger-desk/dashboard`), confirm unclear items held for owner review (`ui://ledger-desk/review-open-questions`), record mid-month expenses with receipt tracking, start a monthly close, and ask cited questions about their shop's cash inflows and operating expenses — all backed by your shop's private ledger and database-level per-company Row-Level Security.

---

## 2. Your First 5 Minutes (New Workspace + Who Supplies the ACCA)

You do not need an existing workspace or an external accountant before adding Ledger Desk in ChatGPT:

1. **Create your shop workspace (1 minute):** Click **Connect** in ChatGPT and sign up (`PKR 0` setup, `PKR 0` monthly base fee).
2. **Choose your starting path:** Retail shops begin with our Month-1 Diagnostic or Starter Clean-Close; accounting practices connect client books under Practice Wholesale.
3. **Who supplies the ACCA reviewer?**
   - **Retail shops (`Starter` / `Growth`):** **Ledger Desk includes the NDA-bound, platform-verified ACCA reviewer inside the `PKR 3,500–5,000` accepted-close fee** — no separate CA retainer required.
   - **Accounting practices (`Practice Wholesale`):** Bring your own platform-verified ACCA reviewer at `PKR 1,750` per accepted close.
4. **Capture an expense or send your statements (2 minutes):** Log a counter expense directly in ChatGPT or hand over monthly bank/Easypaisa statements and cash notebook pages via Ledger Desk's WhatsApp/web intake — your shop's private ledger stays in sync across ChatGPT and WhatsApp.

---

## 3. Trust Summary (Plain-English Commitments)

- **Never shared with FBR, competitors, or other shops:** Your daily cash sales, supplier prices, and receipts stay behind database-level per-company walls (Forced Row-Level Security) and are never shared across businesses.
- **You always own your books:** Read-only access and 90-day data exports remain open even if you pause or cancel — we never lock you out of past closes or delete records as payment leverage.
- **Zero AI model training on your books:** Paid-Tier commercial AI APIs only (Google Gemini Paid Tier and optional Anthropic commercial API, disclosed in [`privacy-and-data-use.md`](privacy-and-data-use.md)); every accounting calculation runs deterministically on our server.

---

## 4. Commercial & Billing Policy (Off-Platform B2B Accounting Service)

- **Free to add and connect (`PKR 0` base fee):** Adding Ledger Desk in ChatGPT is free with zero per-seat charges.
- **Off-platform B2B service invoicing:** Ledger Desk is a finished-work accounting service billed strictly at **`PKR 3,500–5,000` per ACCA-approved Monthly Close Pack** (rejected closes cost `PKR 0`). All invoices and settlements take place strictly off-platform on Ledger Desk's `/billing/pay` page (Stripe / bank transfer / Raast). Ledger Desk never collects card numbers in ChatGPT and does not sell in-chat digital goods.
- **Unpaid / overdue behavior:** Unpaid or overdue accounts keep read-only access to their historical books and `/billing/pay`, while paid write tools (`start_close`, `record_expense`, owner unclear-item submissions, and approvals) pause with a clear link to `/billing/pay`.

---

## 5. Standard MCP Apps UI & Capabilities (Zero `window.openai` Lock-In)

- Built strictly on the open **MCP Apps standard (`@modelcontextprotocol/ext-apps`)** over Streamable HTTP — zero client-specific `window.openai` APIs.
- **Two interactive MCP App screens** with complete plain-text fallbacks (payloads capped `<= 32 KB`):
  1. `ui://ledger-desk/dashboard` — Monthly Close status board, category comparison, top suppliers, 6-month cashflow trend, and KPI cards (server-fetched numbers only).
  2. `ui://ledger-desk/review-open-questions` — Owner confirmation screen for unclear items (Suspense) with per-user draft persistence (`ReviewDraftDO`, 14-day TTL) and zero "delete/hide" controls.
- **Clear scope boundaries:** Cash-basis monthly close packs only. Abstains cleanly from FBR tax calculation/filing, live bank credential scraping, accrual SKU COGS, and POS/COD cutoff accounting.

---

## 6. Screenshots & Walkthrough Video Plan (100% Synthetic Data — Pending Freeze Lift)

| Asset | Content Shown (Synthetic `dir-reviewer-demo` Workspace Only) | Status |
| --- | --- | :---: |
| `chatgpt-01-dashboard.png` | `show_dashboard` MCP App rendered cleanly inside ChatGPT with reconciled PKR totals and documented rule citations | `[ ] Pending freeze lift` |
| `chatgpt-02-suspense-screen.png` | `review_open_questions` MCP App showing owner clarifying an unclear receipt held for confirmation | `[ ] Pending freeze lift` |
| `chatgpt-03-ask-books.png` | Cited `ask_books` Q&A separating Operating Expenses from Owner Drawings (Rule 05) | `[ ] Pending freeze lift` |
| `chatgpt-04-unpaid-pay-link.png` | Unpaid write blocked cleanly with `/billing/pay` link outside chat | `[ ] Pending freeze lift` |
| `chatgpt-walkthrough-video.mp4` | 2–3 minute reviewer walkthrough showing OAuth 2.1 login, interactive dashboard, unclear-item review, cited Q&A, out-of-scope refusal, and off-chat `/billing/pay` | `[ ] Pending freeze lift` |
