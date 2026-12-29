# Changelog — Ledger Desk Plugin (`venture/plugin/`)

All notable changes to the Ledger Desk Claude plugin are documented here.

## Versioning & KSoR Sync Policy
- **Server-side fixes** (tool logic, MCP App screens, DSoR rules, and approved per-company `company-bookkeeping-playbook` `v1 → v2` updates via SEP-2640) reach connected customers immediately through `/mcp` with zero plugin reinstall.
- **Client-packaged updates** (slash command prompts, `.mcp.json` changes, or any rebuild of `venture/ksor/build.lock.json` changing the bundled fallback `SKILL.md`) bump this plugin's semver version (`0.1.x` / `0.x.0`) and append a dated entry below so bundled fallback hosts never drift behind `/mcp`.

## [0.1.0] - 2026-12-29

### Added
- Initial Claude Code plugin manifest (`.claude-plugin/plugin.json`) at version `0.1.0`.
- Remote Streamable HTTP MCP connector configuration (`.mcp.json`) targeting `${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}` with Better Auth OAuth 2.1 + PKCE discovery (zero embedded secrets; local `wrangler dev` override via `LEDGER_DESK_MCP_URL=http://127.0.0.1:8787/mcp`).
- Three slash commands for core monthly close workflows:
  - `/close-status` — read-only close status and visual dashboard (`query_monthly_close_summary`, `show_dashboard`).
  - `/open-questions` — inspect and review pending Suspense items (`list_open_questions`, `review_open_questions`).
  - `/start-close` — initiate a governed monthly close through `/mcp` (`start_close`), enforced by Step 37's unchanged server-side paid check (`/billing/pay` elicitation when unpaid or overdue).
- Bundled active Slice A shared skill `skills/ledger-desk-monthly-close-method/SKILL.md`, synced strictly with `venture/ksor/build.lock.json` (`build_id: sha256:417729ee298454eaf0d44e6e9e9ab1943d5c68864e7f8bb84c7737a729868cf5`, `ksor_version: 0.0.61`, 17 active Slice A rules, Out-of-MVP-Scope Guard).

### Security & Boundaries
- **Free door, paid work:** Carries zero executable accounting code, zero database URLs, zero secrets, zero per-company private playbooks, and zero internal founder-only skills.
