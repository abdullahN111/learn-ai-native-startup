# Ledger Desk Plugin (`v0.1.0`)

One-step Claude Code / Claude Desktop plugin for **Ledger Desk** — cash-basis Monthly Close Packs for retail shops and accounting practices, with **an NDA-bound qualified accountant (`ACCA / CA`) sign-off included**.

## Your First 5 Minutes (Free Install, ACCA Included)
1. **Free to install (`PKR 0` base fee):** Installing this plugin costs nothing and contains zero customer data or secrets.
2. **Create or connect your shop workspace:** Sign in via OAuth 2.1 when Claude prompts you, and choose our Month-1 Diagnostic or Starter Clean-Close.
3. **ACCA reviewer included:** For retail shops (`Starter` / `Growth`), **Ledger Desk includes the NDA-bound ACCA reviewer inside the `PKR 3,500–5,000` accepted-close fee** (rejected closes are `PKR 0`; accounting firms bring their own verified ACCA on Practice Wholesale at `PKR 1,750`).
4. **Hand over statements or log expenses:** Log mid-month expenses right in Claude, or send monthly bank/Easypaisa statements and cash notebook photos through Ledger Desk's WhatsApp/web intake — your shop's private ledger stays in sync everywhere.

## What Is Inside (Free Door, Paid Work)
- **`.claude-plugin/plugin.json`** — plugin metadata (`name: "ledger-desk"`, `version: "0.1.0"`).
- **`.mcp.json`** — connects to Ledger Desk's stateless Streamable HTTP MCP server using OAuth 2.1 + PKCE (`${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}`). Contains zero secrets or tokens.
- **`commands/`** — three slash commands:
  - `/close-status` — check reconciled close status and open the visual dashboard (`query_monthly_close_summary`, `show_dashboard`).
  - `/open-questions` — inspect and confirm unclear items held for owner review (Suspense) (`list_open_questions`, `review_open_questions`).
  - `/start-close` — start a governed monthly close on Ledger Desk's server (`start_close`), protected by our server-side paid check.
- **`skills/ledger-desk-monthly-close-method/SKILL.md`** — documented cash-basis accounting rules (17 active Slice A rules grounded in `venture/ksor/build.lock.json`) packaged as a fallback for hosts that do not yet negotiate SEP-2640 `io.modelcontextprotocol/skills`.

This plugin carries **no paid accounting code, no customer data, and no secrets**. Paid work executes strictly on Ledger Desk's server; unpaid or overdue accounts retain read-only access to prior books and receive a link to `/billing/pay` outside chat with zero writes performed.

## Local Validation & Testing (Technical / Local `wrangler dev`)

1. Start Ledger Desk locally (`$0.00` dev mode):
   ```bash
   npm --prefix venture/product run dev
   ```
2. Point the plugin's MCP URL at your local Worker (never edit `.mcp.json` to commit local URLs):
   ```powershell
   $env:LEDGER_DESK_MCP_URL = "http://127.0.0.1:8787/mcp"
   ```
3. Validate and launch Claude Code with the local plugin directory:
   ```bash
   claude plugin validate ./venture/plugin
   claude --plugin-dir ./venture/plugin
   ```
4. Sign in via OAuth 2.1 with your organization account (see `../docs/customer-setup.md` for Track 1 owner onboarding and Track 2 technical admin commands).
5. Run `/close-status 2026-12`, `/open-questions 2026-12`, and `/start-close 2026-12` against a synthetic company.

## Updating the Plugin
- **Server-side updates** (tool fixes, MCP App screens, approved per-company playbooks via SEP-2640) arrive automatically on your next `/mcp` call — no reinstall required.
- **Plugin updates** (new commands or KSoR-synced skill bumps in `CHANGELOG.md`) install via `/plugin` in Claude Code or by pulling the latest plugin release and restarting with `--plugin-dir`.
