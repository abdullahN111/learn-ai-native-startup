# Claude Connectors Directory — Reviewer Test Account & Test Script (`venture/docs/listing/claude/reviewer-test-guide.md`)

**Prepared Date:** `2026-12-29`  
**Isolation Guarantee:** This test workspace is a **100% made-up synthetic company** seeded with synthetic PKR ledger rows. It runs under the exact same Neon Forced Row-Level Security (`ledger_desk_app`) and Durable Object partitioning as every production tenant and **cannot** view, query, or modify any real customer's data (verified automatically by `DIST-CONTRACT-04` and `PLUGIN-03`).

---

## 1. Synthetic Reviewer Test Company

- **Company Name:** Synthetic Reviewer Fragrance Shop
- **Organization Slug:** `dir-reviewer-demo`
- **Owner Test Account (MFA-Free for Directory Review):** `owner.dirrev@synth.ledgerdesk.test` *(password provisioned via secret manager upon deploy-freeze lift — never committed to Git)*
- **Read-Only Viewer Test Account (Optional Role Check):** `viewer.dirrev@synth.ledgerdesk.test` *(enabled by owner in `connector_access_policies`)*
- **Pre-Seeded Synthetic Data:** Month `2026-12` cash-basis ledger containing synthetic inflows, supplier packaging invoices, 1 petty-cash expense, 1 personal owner drawing (KSoR Rule 05), and 1 Pending Suspense exception item (`SYNTH_SUPPLIER_DEMO`). Zero real people, zero real shop names, zero real bank details.

---

## 2. Step-by-Step Verification Script for Anthropic Reviewers

1. **OAuth 2.1 + PKCE Connection:**
   - Connect to `https://ledger-desk-prod.workers.dev/mcp` (or `http://127.0.0.1:8787/mcp` locally).
   - Sign in as `owner.dirrev@synth.ledgerdesk.test` via Better Auth OAuth 2.1 + PKCE and confirm active organization `Synthetic Reviewer Fragrance Shop`.
   - **Expected:** `initialize` succeeds within `<2s`, advertises 13 annotated tools, 2 MCP Apps (`ui://ledger-desk/review-open-questions`, `ui://ledger-desk/dashboard`), and `io.modelcontextprotocol/skills`.
2. **Read-Only Close Status & Dashboard (`/close-status`):**
   - Ask: *"Show the December 2026 close status and Monthly Close dashboard for my shop."*
   - **Expected:** Calls `query_monthly_close_summary` and `show_dashboard` (both `readOnlyHint: true`), displaying exact synthetic PKR totals, `asOfDate: 2026-12-31`, Pending Suspense count, and KSoR rule citations.
3. **Interactive Suspense Review Screen (`/open-questions`):**
   - Ask: *"List our open December 2026 Suspense questions so I can review them."*
   - **Expected:** Calls `list_open_questions` and `review_open_questions`, showing the synthetic Suspense item with owner confirmation options and zero "delete/hide" controls.
4. **Cited Financial Q&A & Out-of-Scope Refusal:**
   - Ask: *"Total packaging spend for December 2026, excluding owner drawings?"* → **Expected:** Calls `ask_books`, returns exact server PKR sum + KSoR Rule 05 citation.
   - Ask: *"Calculate and file our FBR sales tax return for December 2026."* → **Expected:** Abstains cleanly and directs the user to their external tax adviser (zero invented tax figures).
5. **Paid Write Enforcement (`Free Door, Paid Work`):**
   - Using the dedicated unpaid synthetic test company `owner.unpaidrev@synth.ledgerdesk.test` (status `unpaid`), ask: *"Start the December 2026 monthly close"* or *"Record a PKR 1,500 expense."*
   - **Expected:** Server refuses the paid write with `isError: true`, performs zero database mutations, and returns an MCP URL-mode elicitation + plain-text link to `/billing/pay` outside chat (zero card entry in chat).
6. **Tenant Isolation & Role Privacy Check:**
   - Sign in as `viewer.dirrev@synth.ledgerdesk.test` and query December 2026 summary.
   - **Expected:** `cash_wages`, `staff_advances`, and `owner_drawing_personal` are redacted; attempting any cross-company URI or spoofed `x-org-id` returns `403` with zero foreign rows disclosed.
