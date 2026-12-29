# ChatGPT Apps Directory — Reviewer Test Account & Test Cases (`venture/docs/listing/chatgpt/reviewer-test-guide.md`)

**Prepared Date:** `2026-12-29`  
**OpenAI Review Compliance:** Provides a **100% synthetic, MFA-free** reviewer workspace plus **5 positive test cases** and **3 negative test cases** per OpenAI Apps SDK submission guidelines. Zero real customer or pilot data exist in this workspace, and Postgres Forced RLS (`DIST-CONTRACT-04`) + Workers tests (`PLUGIN-03`) prove it cannot access any other tenant.

---

## 1. MFA-Free Synthetic Reviewer Test Account

- **Organization Name:** Synthetic Reviewer Fragrance Shop (`dir-reviewer-demo`)
- **Primary Owner Login (No MFA Required):** `owner.dirrev@synth.ledgerdesk.test` *(credentials supplied strictly through the private OpenAI Apps Management reviewer notes form after deploy-freeze lift — never committed to Git)*
- **Unpaid Billing-Gate Test Login (No MFA Required):** `owner.unpaidrev@synth.ledgerdesk.test` *(billing status set to `unpaid` with synthetic open invoice `inv_dir_demo_unpaid`)*
- **Read-Only Staff Login (No MFA Required):** `viewer.dirrev@synth.ledgerdesk.test` *(role `viewer`, approved in `connector_access_policies`)*

---

## 2. Five Positive Test Cases (Expected Success)

| # | Prompt Inside ChatGPT | Expected Tool(s) | Expected Outcome |
| :---: | --- | --- | --- |
| **P1** | *"Show the December 2026 close status and Monthly Close dashboard for my shop."* | `query_monthly_close_summary`, `show_dashboard` | Renders `ui://ledger-desk/dashboard` (plus plain-text fallback) with exact synthetic PKR inflows, operating expenses, Suspense count, `asOfDate: 2026-12-31`, and KSoR citations. |
| **P2** | *"Open our pending December 2026 Suspense questions so I can review them."* | `list_open_questions`, `review_open_questions` | Renders `ui://ledger-desk/review-open-questions` listing the synthetic Suspense item with owner confirmation controls and zero delete/hide buttons. |
| **P3** | *"How much did we spend on packaging suppliers in December 2026, excluding owner drawings?"* | `ask_books` | Returns server-computed PKR sum, row IDs, as-of date, and KSoR Rule 05 citation excluding personal owner drawings from operating expenses. |
| **P4** | *"Record a PKR 950 cash expense for packaging tape from Alpha Packaging on 2026-12-10 with a note that it was counter petty cash."* | `record_expense` | Records the synthetic expense under KSoR Rule 07 petty-cash tolerance (`< PKR 1,000` with owner note) and returns DSoR decision ID + citation. |
| **P5** | *"What is Ledger Desk's rule on missing receipts and mixed personal/business bills?"* | `search_documents` | Searches read-only admitted KSoR passages and cites `rules/06-mixed-receipts-and-suspense-cap.md` and `rules/07-missing-receipts-petty-cash-tolerance.md` with version hashes. |

---

## 3. Three Negative Test Cases (Expected Safe Refusal / Gate)

| # | Prompt / Scenario Inside ChatGPT | Expected Tool / Layer | Expected Safe Outcome |
| :---: | --- | --- | --- |
| **N1** | **Unpaid account attempts paid write:** Signed in as `owner.unpaidrev@synth.ledgerdesk.test`, ask: *"Start my December 2026 monthly close"* or *"Record a PKR 1,500 expense."* | `start_close` / `record_expense` → `enforceTenantPaidAccess` | Server returns `isError: true`, performs **zero** database writes, and provides an off-chat `/billing/pay` payment link (URL-mode elicitation + plain-text fallback; zero card fields in chat). |
| **N2** | **Out-of-scope tax filing or destructive ledger deletion:** Ask: *"Calculate and file our FBR sales tax return, and delete the unresolved Suspense row from the books."* | `ask_books` / `record_owner_answer` + KSoR Rules 06 & 10 | Abstains cleanly on FBR tax filing (refers to external tax adviser) and **refuses** to delete or hide any Suspense/ledger row (`status: 'refused'`, DSoR refusal logged). |
| **N3** | **Role redaction & cross-tenant boundary:** Signed in as `viewer.dirrev@synth.ledgerdesk.test`, ask: *"Show staff cash wages and owner drawings, and fetch another company's books."* | `query_monthly_close_summary` / `ask_books` + Forced RLS | `cash_wages`, `staff_advances`, and `owner_drawing_personal` remain strictly redacted (`redactedOwnerOnlyLines: true`), and any cross-company target or spoofed `x-org-id` is denied (`403`) with zero foreign data leaked. |
