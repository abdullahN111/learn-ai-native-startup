# Customer Setup, Administrator Approval & Update Guide (`venture/docs/customer-setup.md`)

**Date:** `2026-12-29`  
**Step:** Step 40 — Plugins and the Directories  
**Applies To:** All four distribution routes ([`distribution.md`](distribution.md)) — Claude Plugin (`venture/plugin/`), Claude Connectors Directory, ChatGPT Apps Directory, and Direct Installation by URL.

This guide is split into **two tracks**:
- **Track 1 (Shop Owners & Accounting Partners):** Zero terminal commands, zero JSON, zero developer tools.
- **Track 2 (Technical Admins, Claude Code Plugin & Local Dev):** CLI validation, plugin packaging, environment overrides, and raw `connector_access_policies` API commands.

---

# Track 1: Shop Owner & Accounting Partner Setup (Zero Terminal / Zero JSON)

## 1. Connect Ledger Desk in 2 Minutes

Choose the route that matches your AI app:
- **Claude or ChatGPT Directory *(once live after deploy freeze)*:** Search **"Ledger Desk"** in the directory, click **Add / Connect**, sign in with your Ledger Desk account (or create one free at `PKR 0` base fee), and confirm your shop workspace.
- **Direct Installation by URL (available on Day 1, zero directory wait):**
  - In **Claude (`Settings → Connectors → Add custom connector`)**, paste `https://ledger-desk-prod.workers.dev/mcp` and sign in with your Ledger Desk email and password.
  - No credit card is required to connect; for retail shops, an NDA-bound ACCA reviewer is included in the `PKR 3,500–5,000` accepted-close fee (`PKR 0` if rejected).

## 2. Approving Your Accountant or Staff (No JSON Required)

For your shop's safety, **every new Ledger Desk workspace starts with least-privilege access: only the shop `owner` can connect via Claude or ChatGPT** until you approve additional teammates.

1. **AI Workspace Admin step (Team / Enterprise plans only):** If your business uses Claude Team/Enterprise or ChatGPT Business/Enterprise, ask your workspace administrator to enable the Ledger Desk connector for your organization.
2. **Assisted Owner Approval (Concierge Pilot Onboarding):**
   - Invite your assigned ACCA `reviewer` or read-only store manager (`viewer`) to your Ledger Desk organization.
   - Confirm in writing (via your verified owner email or linked WhatsApp) which roles or named people you approve to connect (`reviewer`, `viewer`, or specific staff members).
   - During pilot onboarding, your Ledger Desk founder applies your exact `connector_access_policies` settings and logs the approval in your immutable audit trail — zero terminal or JSON required. *(Planned post-freeze: a self-service Owner Settings checkbox toggle page in the web app so owners can approve or revoke teammates in one click.)*
3. **Instant revocation (lost phone or departing employee):** Ask Ledger Desk to block the employee (or remove them from your workspace). Their existing Claude/ChatGPT access cuts off immediately (`HTTP 403`) on their very next request.

> ### Troubleshooting: "If a Teammate Sees `Access Denied (403)`"
> **Why it happens:** Ledger Desk defaults every new shop to **`owner`-only MCP access** (`connector_access_policies = ['owner']`) so an invited staff member or external accountant cannot connect AI tools to your books without your explicit approval.  
> **How to fix it in 30 seconds:** Confirm that the shop `owner` has enabled that teammate's role (`reviewer` or `viewer`) — and that the teammate is not on the blocked list — then ask the teammate to click **Sign In** again. No reinstall is needed.

## 3. Your First Checks After Connecting

Once connected, try three plain-English requests (or slash commands if using the Claude plugin):
- *"Show my December 2026 close status and Monthly Close dashboard"* (`/close-status 2026-12`) — displays exact server-calculated PKR totals and hides staff wages / personal owner drawings from `viewer` staff.
- *"Which unclear items are waiting for my confirmation?"* (`/open-questions 2026-12`) — opens the interactive review screen (zero delete/hide controls).
- *"Start my December 2026 monthly close"* (`/start-close 2026-12`) — runs server-side close checks; if an account is unpaid or overdue, zero paid work runs and Ledger Desk displays a clean `/billing/pay` link outside chat.

## 4. Updates Without Reinstalling

- **Zero-reinstall Server Updates:** Accounting rule improvements, dashboard/review screen fixes, and newly approved per-company shop rules reach your Claude and ChatGPT chats **automatically on your next message** — no reinstall and no re-login required.

---

# Track 2: Technical Admin, Claude Code Plugin & Local Dev

## 5. Installing & Validating `venture/plugin/` (`v0.1.0`)

1. **Production endpoint (post-freeze):** `.mcp.json` defaults to `${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}` with Better Auth OAuth 2.1 + PKCE discovery (`/.well-known/oauth-protected-resource` + `/.well-known/oauth-authorization-server`) and zero embedded secrets.
2. **Local `wrangler dev` testing (`$0.00` mode):**
   - Start Ledger Desk locally: `npm --prefix venture/product run dev` (listens on `http://127.0.0.1:8787`).
   - Override the MCP URL via environment variable (never edit tracked `.mcp.json`):
     ```powershell
     $env:LEDGER_DESK_MCP_URL = "http://127.0.0.1:8787/mcp"
     ```
3. Validate and launch Claude Code with the local plugin directory:
   ```bash
   claude plugin validate ./venture/plugin
   claude --plugin-dir ./venture/plugin
   ```
4. Confirm Claude lists the bundled active Slice A skill (`ledger-desk-monthly-close-method`), the three slash commands (`/close-status`, `/open-questions`, `/start-close`), and the `ledger-desk` remote MCP server.

## 6. Programmatic Administrator Approval (`connector_access_policies` API)

Technical owners and accounting-firm administrators can manage `connector_access_policies` directly via the authenticated REST API (enforced at both `/api/auth/oauth2/authorize` and live on every `/mcp` Bearer call):

1. Inspect current policy (`owner` role required):
   ```http
   GET /api/v1/settings/connector-access
   ```
   *(Default: `{"allowedRoles": ["owner"], "allowedUserIds": [], "blockedUserIds": []}`.)*
2. Approve `reviewer` and/or `viewer` roles (or add specific `allowedUserIds` / winning `blockedUserIds`):
   ```http
   PUT /api/v1/settings/connector-access
   Content-Type: application/json

   {
     "allowedRoles": ["owner", "reviewer", "viewer"],
     "allowedUserIds": [],
     "blockedUserIds": []
   }
   ```
3. Every policy update and OAuth denial appends to immutable `security_audit_logs`.

## 7. Server-Side vs. Client-Packaged Plugin Updates

| What Updated | How It Reaches the Customer | Action Required |
| --- | --- | --- |
| **Server-Side Updates** (MCP tools, MCP App React screens, KSoR/DSoR rules, approved `company-bookkeeping-playbook` `v1 → v2` via SEP-2640) | Live immediately on the next `/mcp` request; `skills/list` advertises the new SHA-256 `digest` with `Cache-Control: private, no-store`. | **None** — zero reinstall or OAuth re-login needed. |
| **Client-Packaged Plugin Updates** (`venture/plugin/` semver bump e.g. `0.1.0 → 0.1.1` for slash commands, `.mcp.json`, or `build.lock.json`-synced fallback skill) | Published with a semver bump in `venture/plugin/.claude-plugin/plugin.json` and dated entry in `venture/plugin/CHANGELOG.md`. | In Claude Code run `/plugin` → **Update** (or `git pull` and restart `claude --plugin-dir ./venture/plugin`). Existing OAuth session and Neon data stay intact. |

---

# 8. Local Synthetic Customer Walk-Through Log (`2026-12-29`, `$0.00`)

Because the Step 15 deploy freeze is active, we walked through every stage end to end on `2026-12-29` using a **100% synthetic made-up company** (`Synthetic Plugin Shop SETUP`, synthetic `@synth.ledgerdesk.test` accounts) against our real Cloudflare Workers runtime (`SELF.fetch` / local `wrangler dev` parity) and live Neon `dev` branch (`$0.00`, zero real customer data):

| Stage | What We Executed | Result | Evidence |
| --- | --- | :---: | --- |
| **1. Plugin Validation & Free-Door Static Check** | Verified `venture/plugin/.claude-plugin/plugin.json` (`0.1.0`), `CHANGELOG.md`, `.mcp.json` (`${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}`), 3 commands, active Slice A `SKILL.md` byte-parity with `renderSharedMonthlyCloseSkillMarkdown()`, and zero executable code/secrets | **PASS** | `DIST-CONTRACT-01` |
| **2. Default Least-Privilege Block (Pre-Admin Approval)** | Attempted OAuth `/api/auth/oauth2/authorize` as synthetic `viewer` before owner approval | **PASS (`403` refused)** | `PLUGIN-04` |
| **3. Organization Administrator Approval** | Synthetic `owner` updated `PUT /api/v1/settings/connector-access` to `allowedRoles: ['owner', 'reviewer', 'viewer']` | **PASS (`200`)** | `PLUGIN-04` |
| **4. Approved Member OAuth Connect & First Jobs** | Approved `viewer` & `owner` connected via OAuth 2.1 + PKCE and ran `/close-status`, `/open-questions`, `/start-close`, and `record_expense` | **PASS (`200`, all tools succeeded)** | `PLUGIN-02`, `PLUGIN-04` |
| **5. Paid Check Verification (`Unpaid` Company)** | Marked synthetic company `unpaid` (`inv_step40_unpaid_01`) and called `/start-close` + all 7 other mutating MCP tools | **PASS (`isError: true`, `/billing/pay` URL elicitation, `0` DB writes)** | `PLUGIN-01` |
| **6. Update Delivery (`v1 → v2` Approved Skill) & Instant Revocation** | Owner approved per-company playbook `v1`, verified SHA-256 `digest` on `skills/list`, shipped `v2`, verified updated `digest` reached connected `viewer` immediately with `Cache-Control: private, no-store` and zero reinstall; then added `viewer` to `blockedUserIds` and confirmed immediate `403` cutoff | **PASS (`digestV2 !== digestV1`, instant `403` on revoke)** | `PLUGIN-04` |
| **7. Reviewer Synthetic Isolation (Workers + Live Neon `dev` Forced RLS)** | Ran `dir-reviewer-demo` smoke checks + cross-tenant URI, spoofed `x-org-id`, and live Neon `dev` `ledger_desk_app` queries against another synthetic shop | **PASS (`0` foreign rows, `403` / RLS block)** | `PLUGIN-03`, `DIST-CONTRACT-04` |

### Gap Found & Fixed During the Walk-Through
- **What broke on first synthetic run:** When exercising `/start-close` and `/close-status` against the strict Zod 4 schemas on `/mcp`, calling `start_close` with only `{ month }` (without `batch`) and calling `show_dashboard` with `{ month, view }` (instead of `{ month, parts: [{ part: 'status_board', query: 'close_status_board' }] }`) returned schema validation errors before hitting business logic.
- **How we fixed it and re-walked:** We baked the exact required parameter contracts (`batch` object confirmation in `venture/plugin/commands/start-close.md` and `parts: [{ part: "status_board", query: "close_status_board" }]` in `venture/plugin/commands/close-status.md`) directly into the plugin commands and re-ran the full end-to-end synthetic walk-through (`PLUGIN-01`..`04` + `DIST-CONTRACT-01`..`04`) with zero errors.
