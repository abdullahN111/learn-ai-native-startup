# Frequently Asked Questions (FAQ) — Ledger Desk (`venture/docs/product/faq.md`)

**Verified Against Code & Admitted KSoR Rules `01`–`20` (`2026-12-31`)**

> **Accounting & Legal Scope Notice:** Accounting answers below trace directly to our 20 expert-approved Knowledge System of Record rules (`venture/ksor/`, `20 / 20` admitted `stable` + `public` via `ksor:check`). Legal and tax positions remain subject to your own qualified tax adviser and legal counsel.

---

## Accounting & Monthly Close Scope

**1. Can we submit Ledger Desk's Monthly Close Pack directly to FBR or use it as a statutory audit?**  
No. Ledger Desk delivers reconciled **cash-basis management accounts** and a clean handover schedule for your external tax adviser. We do not file FBR returns or issue statutory audit opinions (KSoR Rules 17–19).

**2. Why can't an owner delete or hide an unclear cash entry?**  
Deleting or hiding an unexplained entry breaks the opening-to-closing cash balance tie-out. Unclear items sit transparently in **Suspense (`Pending N Answer`)** until the `owner` clarifies them, and any unanswered items are disclosed explicitly in the Exception Summary (KSoR Rules 06 & 10). No "Delete / Hide Item" button exists anywhere in the product.

**3. Can the AI model approve a Monthly Close Pack or do arithmetic on our totals?**  
Never. All cash totals, duplicate checks, role checks, and tie-out math run in deterministic TypeScript code (exact integer minor units + currency). Only a platform-verified, NDA-bound ACCA/CA `reviewer` (`human:expert`, `SEC-02`) can approve or reject a Monthly Close Pack.

**4. Why are personal drawings and internal transfers excluded from Operating Expenses?**  
Personal withdrawals are reported below Operating Profit as **Owner's Drawings** (KSoR Rule 05), and transfers between your own till, bank, and Easypaisa/JazzCash accounts are matched and excluded as **Internal Transfers** (KSoR Rule 09) so sales and expenses are never double-counted.

**5. What happens when a small cash receipt is missing?**  
Small cash expenses under **`PKR 1,000`** can be logged with an owner note up to **`PKR 5,000` per month** total. Items at or above `PKR 1,000` without a receipt (or above the monthly cap) are flagged in Suspense for review (KSoR Rule 07).

---

## Security, Privacy, Roles & SSO

**6. Are you SOC 2 Type II certified today?**  
**No.** We state this plainly in [`security-page.md`](../security/security-page.md) and [`framework-review.md`](../security/framework-review.md). Our controls map to AICPA SOC 2 Security, Confidentiality, and Availability criteria and run automated cross-tenant and security tests in CI on every change, with formal CPA audit planned once commercial ARR justifies it.

**7. Are our books or prompts ever used to train AI models?**  
No. Real customer data is restricted strictly to Paid-Tier commercial APIs with zero-training terms (`Used to improve our products: No`), Cloudflare AI Gateway payload logging is disabled (`0` days), and customer text passes through our self-hosted Step 31 privacy filter first ([`data-protection.md`](data-protection.md)).

**8. Does Ledger Desk support Single Sign-On (OIDC and SAML)?**  
Yes, via Better Auth's `@better-auth/sso` plugin linked strictly to your organization (`roles-and-permissions.md`). Users authenticating through your IdP can only ever join your company, receive read-only `viewer` by default (never auto-`owner`), and can never bypass `SEC-02` to gain `reviewer` close-approval authority.

**9. Can branch managers see staff salaries or owner personal drawings?**  
No. `viewer` accounts are strictly read-only and automatically redact `cash_wages`, `staff_advances`, and `owner_drawing_personal` across REST, dashboards, and MCP tools.

---

## MCP, Integrations, Sandbox & Billing

**10. Why did a newly invited teammate get `403 Access Denied` when connecting Claude or ChatGPT?**  
New workspaces default to **`owner`-only MCP access** (`connector_access_policies = ['owner']`) as a least-privilege guard. The `owner` enables `reviewer` or `viewer` access via `PUT /api/v1/settings/connector-access` (no reinstall needed).

**11. Can we use Ledger Desk with QuickBooks Online?**  
Yes for QBO-backed SMEs (UAE/UK expansion path): our DSoR port supports `adapter_kind = 'qbo'` (`src/dsor/adapters/qbo.ts`) with per-company encrypted OAuth tokens, `OUTCOME_UNKNOWN` reconciliation, and `1h` active-close / `24h` off-close mirror staleness checks. *(Live Intuit App Store review awaits lifting our pre-launch deploy freeze.)*

**12. How does the self-serve sandbox reset, and is any real customer data in it?**  
The sandbox (`org_ledger_desk_sandbox`) holds **100% made-up data**, runs behind the exact same Forced-RLS tenant wall as every customer (zero access to real accounts), and resets cleanly every night via Cron **`0 4 * * *`** (`demo.md`).

**13. What happens if we miss a monthly payment or pause our subscription?**  
If an invoice is unpaid/overdue, new paid work (such as starting a new close) pauses cleanly and directs the owner to `/billing/pay` outside chat, while **read access to your historical books and verified exports stay open** for a 90-day grace window.
