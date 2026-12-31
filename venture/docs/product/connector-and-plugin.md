# MCP Connector & Claude Plugin (`venture/docs/product/connector-and-plugin.md`)

**Verified Against Code:** [`src/mcp/server.ts`](../../product/src/mcp/server.ts) · [`src/skills/index.ts`](../../product/src/skills/index.ts) · [`venture/plugin/`](../../plugin/README.md) · [`venture/docs/customer-setup.md`](../customer-setup.md)

Ledger Desk exposes a stateless remote MCP server at **`/mcp`** (`createMcpHandler` + `@modelcontextprotocol/server` v2 + Better Auth OAuth 2.1 with PKCE) so your team can work inside **Claude** or **ChatGPT** against the exact same governed DSoR/SSoR/KSoR core as the web app.

---

## 1. Connecting Ledger Desk in Claude or ChatGPT

1. **Add the Remote MCP Server:**
   - **Claude (`Settings → Connectors → Add custom connector`):** Enter `https://ledger-desk-prod.workers.dev/mcp` *(or `http://127.0.0.1:8787/mcp` during local dev testing)*.
   - **ChatGPT (`Settings → Apps & Connectors → Add MCP server`):** Enter the same `/mcp` URL.
   - *(Once the Step 15 deploy freeze lifts, Ledger Desk will also be submitted to the official Claude Connectors Directory and ChatGPT Apps Directory.)*
2. **Sign In With OAuth 2.1 + PKCE:**
   - Discovery runs automatically via `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`.
   - Sign in with your Ledger Desk account (or your company's OIDC/SAML SSO provider). Never paste raw API tokens into chat.
3. **Optional — Install the Claude Plugin (`venture/plugin/`, `v0.1.0`):**
   - Adds the active Slice A method skill (`ledger-desk-monthly-close-method`) and three slash commands:
     - `/close-status <YYYY-MM>` — Calls `show_dashboard` with exact server-calculated PKR totals.
     - `/open-questions <YYYY-MM>` — Opens the interactive Suspense review screen (`review_open_questions`).
     - `/start-close <YYYY-MM>` — Starts the governed monthly close workflow (`start_close`).

---

## 2. Administrator Approval (`connector_access_policies`)

By default, every new workspace starts in **least-privilege mode: only `owner` accounts may connect via `/mcp`** (`allowedRoles: ["owner"]`).

- **If a teammate sees `Access Denied (403)`:** The shop `owner` must explicitly enable that role (`reviewer` or `viewer`) or user ID in `connector_access_policies`:
  ```http
  GET /api/v1/settings/connector-access
  PUT /api/v1/settings/connector-access
  Content-Type: application/json

  {
    "allowedRoles": ["owner", "reviewer", "viewer"],
    "allowedUserIds": [],
    "blockedUserIds": []
  }
  ```
- **Instant Cutoff:** Adding any `userId` to `blockedUserIds` (or removing them from the organization) cuts off their active Claude/ChatGPT MCP access immediately (`HTTP 403`) on their next tool call and records an entry in `security_audit_logs`.

---

## 3. Available MCP Tools, Resources & Prompts

All MCP tools share single-definition Zod 4 `.strict()` schemas in [`src/tools/index.ts`](../../product/src/tools/index.ts) and accept **zero** `companyId`/`orgId`/`userId` inputs (identity comes strictly from the verified OAuth token + live DB check):

- **Read Tools (`books:read`):** `query_monthly_close_summary`, `ask_books`, `list_open_questions`, `list_exceptions`, `review_open_questions` (MCP App), `show_dashboard` (MCP App), `search_documents`, `get_job_status`.
- **Write / Workflow Tools:** `record_expense` (`owner`), `parse_bank_easypaisa_statement` (`owner`), `record_owner_answer` (`owner`), `start_close` (`owner`), `halt_close` (`owner`/`reviewer`), `approve_or_reject_close` (`reviewer` only, destructive confirmation required).
- **Tenant-Scoped Resources & Prompts:** `ledger://chart-of-accounts`, `ledger://close-report/{month}`, and prompt `prepare_monthly_close`.

---

## 4. Skills Over MCP, Billing Gate & Zero-Reinstall Updates

- **Zero-Reinstall Server Updates (SEP-2640 Skills over MCP):** Approved KSoR rule updates and per-company `company-bookkeeping-playbook` versions advertise fresh SHA-256 `digest` values via `skills/list` (`Cache-Control: private, no-store`) and take effect immediately on your next message — no plugin reinstall required.
- **Outside-Chat Paid Check (`/billing/pay`):** If an account has an unpaid overdue invoice, mutating MCP tools (`start_close`, `record_expense`, etc.) run **zero** paid work and return a clean `/billing/pay` URL elicitation outside chat while keeping read access to historical books open.
- **Privacy Filter on MCP Outputs (`FLOW-11`):** Every MCP response runs through our measured Hybrid `precise` privacy filter and wraps customer strings in `untrustedData: true` boundaries.
