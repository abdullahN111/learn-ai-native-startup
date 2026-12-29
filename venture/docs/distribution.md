# Distribution Architecture — Ledger Desk (`venture/docs/distribution.md`)

**Date:** `2026-12-29`  
**Step:** Step 40 — Plugins and the Directories  
**Official Guidelines Checked:** `2026-12-29` (Claude Code Plugins, Anthropic Connectors Directory, OpenAI Apps SDK Submission)  
**Operational Status:** Pre-launch `$0.00` local mode (Step 15 deploy & live-spend freeze active). All four distribution deliverables are specified and verified locally; live outward directory submissions and live host screenshots remain honestly pending until the deploy freeze lifts.

---

## 1. Core Principle: One Product Core, Four Distinct Host Deliverables, Free Door / Paid Work

Ledger Desk is a **Universal AI Application** with **one core** (`venture/product/`) running on Cloudflare Workers + Neon Postgres (Forced RLS) and **two faces**:
- **Face 1 (Standalone AI Worker):** Owner WhatsApp intake, signed approval links, Cloudflare Workflows, and scheduled month-end runs.
- **Face 2 (MCP Server & MCP Apps at `/mcp`):** Stateless Streamable HTTP MCP server (`createMcpHandler`), Better Auth OAuth 2.1 + PKCE, interactive React MCP App screens (`ui://`), MCP Tasks/Events, and SEP-2640 Skills over MCP (`io.modelcontextprotocol/skills`).

To reach customers inside AI apps without locking our business to any single host, Ledger Desk ships **four distinct, non-interchangeable deliverables**. **Never assume one package serves every host:** each host has its own packaging format, review criteria, administrator approval model, and update path.

Across **all four deliverables**, the business rule is identical:
> **Free door, paid work (Honest Pure-Metered Framing):** Installing the plugin, adding the connector from a directory, adding the ChatGPT app, or connecting directly by URL is **free** and contains **zero paid accounting logic, zero secrets, and zero customer records**. Ledger Desk charges **`PKR 0` monthly base fee** and bills **`PKR 3,500–5,000` strictly when a platform-verified ACCA (`human:expert`) approves a Monthly Close Pack** (rejected closes are mechanically `PKR 0`). Every paid action executes on Ledger Desk's server and passes Step 37's unchanged server-side paid check (`enforceTenantPaidAccess` in `venture/product/src/auth/tenant.ts`), returning an MCP URL-mode payment elicitation (`mode: 'url'`) + plain-text fallback pointing strictly to `/billing/pay` outside chat (off-platform B2B accounting-service invoicing, zero card fields in chat) whenever a company is `unpaid`, `past_due`, `suspended`, or over quota.

---

## 2. The Four Host-Specific Deliverables

| Deliverable | Artifact / Endpoint | Customers Reached | What It Ships | Host Rules & Review Process *(Checked `2026-12-29`)* | What It Does **NOT** Include |
| --- | --- | --- | --- | --- | --- |
| **1. Versioned Claude Plugin** | `venture/plugin/` (`v0.1.0` + `CHANGELOG.md`) | Claude Code / Claude Desktop power users, accounting-firm staff, and tech-forward shop owners who want one-step setup | `.claude-plugin/plugin.json` manifest, `CHANGELOG.md`, **1 shared skill** (`ledger-desk-monthly-close-method`, active Slice A 17-rule KSoR scope citing `build.lock.json`), **3 slash commands** (`/close-status`, `/open-questions`, `/start-close`), and `.mcp.json` pointing to `${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}` (OAuth 2.1 + PKCE) | **Claude Code Plugins format:** standard layout (`.claude-plugin/plugin.json`, `skills/`, `commands/`, `.mcp.json`), validated locally via `claude plugin validate` and tested via `claude --plugin-dir ./venture/plugin`; uses `${CLAUDE_PLUGIN_ROOT}` for relative paths; distributed via Git/marketplace or organization catalog | Zero executable TypeScript/JS accounting code, zero Neon/DSoR credentials, zero paid-close math or offline bypasses, zero per-company playbooks (those stay private behind Forced-RLS SEP-2640 `/mcp`), and **never** Step 4's internal `interview-debrief` skill |
| **2. Claude Connectors Directory Listing** | `venture/docs/listing/claude/` + remote `/mcp` | Claude web/desktop/Team/Enterprise users searching Anthropic's Connectors Directory for *"month-end close"* or *"bookkeeping"* | Public directory listing copy, screenshots plan, Step 33-aligned privacy & data-use statements (naming model providers), synthetic reviewer test account + test script, and dated rules checklist for our remote Streamable HTTP MCP server (`https://ledger-desk-prod.workers.dev/mcp`) | **Anthropic Connectors Directory (`claude.ai/directory/manage`):** requires paid Claude account (Owner or Directory management role on Team/Enterprise), public HTTPS port 443 reachable from Anthropic cloud egress IPs, Streamable HTTP transport, `<10s` OAuth/probe response, OAuth 2.1 + PKCE with 401 discovery, accurate `readOnlyHint`/`destructiveHint` annotations, zero prompt-injection steering in tool descriptions; launches under Community tier with automated + human review | Does **not** bundle local Claude Code slash commands (`commands/`) or local plugin files; does **not** ship source code or real customer data; does **not** replace Direct URL installation while review is pending |
| **3. ChatGPT Apps Directory Submission** | `venture/docs/listing/chatgpt/` + remote `/mcp` + `ui://` MCP Apps | ChatGPT users and small-business owners searching the ChatGPT Apps Directory for monthly bookkeeping and close packs | App submission copy, metadata (name, subtitle, 64×64 icon spec, avoiding generic *"MCP"* naming), screenshots & walkthrough video plan, Step 33-aligned Privacy Policy & Terms links, synthetic MFA-free reviewer test account with **5 positive + 3 negative** test cases, domain verification plan (`/.well-known/openai-apps-challenge`), and dated rules checklist | **OpenAI Apps SDK Submission (`platform.openai.com/apps-manage`):** requires verified developer/org identity (`Apps Management Write` role), stable locked production HTTPS URL (Streamable HTTP/SSE without proxy buffering), domain ownership proof (`/.well-known/openai-apps-challenge`), stable non-beta behavior, accurate read/write tool annotations, public Privacy Policy + Terms of Service, MFA-free demo account, video walkthrough, automated schema scan + human review, developer-controlled publish toggle | Does **not** install Claude plugin `.claude-plugin/plugin.json` or Claude slash commands; does **not** use client-specific `window.openai` APIs (uses standard `@modelcontextprotocol/ext-apps` only); does **not** collect card details inside chat (routes strictly to `/billing/pay` outside chat) |
| **4. Direct Installation by URL** | Remote `/mcp` URL (`https://ledger-desk-prod.workers.dev/mcp`, or `http://127.0.0.1:8787/mcp` locally) + `venture/docs/customer-setup.md` | Early pilot shops, accounting practices, Team/Enterprise admins adding a Custom Connector immediately, and users on any MCP-compatible AI host | Direct OAuth 2.1 + PKCE connection URL + step-by-step setup, organization admin approval (`connector_access_policies`), and update runbook in `venture/docs/customer-setup.md` | **Host Custom Connector flow** (e.g., Claude `Settings → Connectors → Add custom connector`, or any standard MCP client): no directory review wait; requires HTTPS `/mcp` with standard OAuth 2.1 discovery (`/.well-known/oauth-authorization-server` + `/.well-known/oauth-protected-resource`) and owner role authorization inside Ledger Desk | Does **not** include directory discovery/search placement or Claude Code slash commands (though hosts supporting SEP-2640 automatically pull `ledger-desk-monthly-close-method` and the company's approved `company-bookkeeping-playbook` over `/mcp`) |

---

## 3. Why All Four Deliverables Matter Under Our PPP Strategy

Under Ledger Desk's **Piggyback Protocol Pivot (PPP)** strategy:
1. **Piggyback where buyers already search:** Listing in both the **Claude Connectors Directory** and **ChatGPT Apps Directory** (plus accounting marketplaces later in Steps 41/45) puts Ledger Desk inside the daily workflow of accounting practices and growth-stage shop owners with zero custom frontend install.
2. **One-step power-user onboarding:** Packaging `venture/plugin/` turns multi-step setup (skill + commands + remote MCP config) into a single versioned install for Claude Code / Desktop users and provides an explicit fallback for hosts that do not yet negotiate SEP-2640 (`io.modelcontextprotocol/skills`).
3. **Never become a hostage to any directory:** Keeping **Direct Installation by URL** as a first-class deliverable means customers can onboard on Day 1 without waiting 4–8 weeks for directory review, and Ledger Desk stays in business even if a directory changes ranking, terms, or review policy.
4. **Channel-to-core parity:** Every deliverable connects to the exact same `/mcp` server and enforces the exact same Better Auth sign-in, live DB membership re-check, Step 39 `connector_access_policies` (default least-privilege `['owner']`), Neon Forced RLS, Step 37 paid check, and DSoR Section 21 pipeline.

---

## 4. Server-Side Paid Check ("Free Door, Paid Work") Across All Deliverables

Step 37's single paid-check gate (`enforceTenantPaidAccess` in `venture/product/src/auth/tenant.ts`) remains **unchanged** on `/mcp`:

| Action Class | Plugin Command / MCP Tool | Paid (`active`) Company | Unpaid / `past_due` Company | `suspended` (Day 30+) Company |
| --- | --- | --- | --- | --- |
| **Paid Close & Ledger Writes** | `/start-close` (`start_close`), `record_expense`, `record_owner_answer`, `approve_or_reject_close`, `halt_close`, `save_review_draft`, `submit_review_answers`, `submit_close_approval` | **Allowed** (subject to role, tier cap, and DSoR Section 21 pipeline; billed `PKR 3,500`/`5,000` only on ACCA-approved close, `PKR 0` if rejected) | **BLOCKED (`isError: true`, zero work done):** returns MCP URL-mode elicitation (`mode: 'url'`) + plain-text link to `/billing/pay` | **BLOCKED (`isError: true`, zero work done):** returns `/billing/pay` link |
| **Read-Only Status & Books** | `/close-status` (`query_monthly_close_summary`, `show_dashboard`), `/open-questions` (`list_open_questions`, `review_open_questions`), `ask_books`, `search_documents`, `list_exceptions`, `get_job_status` | **Allowed** (role-scoped; `viewer` redacts wages/drawings) | **Allowed** (customer books are never held hostage or deleted as payment leverage) | **Allowed** (read-only + statutory exports preserved for 90-day retention TTL) |
| **SEP-2640 Skills over MCP** | `skills/list`, `skills/get`, `skill://` `resources/read` | **Allowed** (`cacheScope: 'private'`, `Cache-Control: private, no-store`) | **Allowed** (`unpaid`/`past_due` keep read-only guidance) | **BLOCKED (`HTTP 402` / JSON-RPC `-32002`):** directs to `/billing/pay`; statutory exports remain available at `/api/v1/security/exports` |

### Static Plugin Boundary & Skill-Drift Guard (Audit Item 1)
Nothing inside `venture/plugin/` may ever let a user bypass `/mcp` to perform paid work locally:
- Zero `.ts`, `.js`, `.mjs`, `.cjs`, or `.sql` execution code inside `venture/plugin/`.
- Zero embedded database URLs, API keys, Bearer tokens, or static bypass secrets.
- **Zero Drift Between Bundled Plugin Skill and Remote SEP-2640 Skill:** `venture/plugin/skills/ledger-desk-monthly-close-method/SKILL.md` is generated strictly from the exact active Slice A 17-rule contract of `renderSharedMonthlyCloseSkillMarkdown()` (`venture/product/src/skills/index.ts`), citing `venture/ksor/build.lock.json` (`KSOR_BUILD_ID`) and verified automatically in CI (`DIST-CONTRACT-01`). Whenever `venture/ksor/build.lock.json` rebuilds, the plugin bumps its patch/minor version (`0.1.x`) and updates `CHANGELOG.md` so bundled fallback hosts never lag behind `/mcp`.

---

## 5. Server-Side vs. Client-Packaged Update Paths (Audit Item 2)

Customers and organization administrators need to know which fixes arrive automatically versus which require upgrading the plugin package:

| Update Type | What Changes | Affected Deliverables | How It Reaches Customers | Reinstall Needed? |
| --- | --- | --- | --- | :---: |
| **Server-Side Updates** | Tool logic fixes, KSoR/DSoR rule updates, MCP App React screens (`ui://`), billing rules, and approved per-company `company-bookkeeping-playbook` versions (`v1 → v2` via SEP-2640) | **All 4 deliverables** (Plugin, Claude Directory, ChatGPT App, Direct URL) | Immediately on the next `/mcp` call; SEP-2640 returns updated SHA-256 `digest` with `cacheScope: 'private'` and `Cache-Control: private, no-store` | **No** |
| **Client-Packaged Plugin Updates** | Slash command prompts (`commands/*.md`), bundled fallback `SKILL.md` (when `build.lock.json` changes), manifest metadata (`.claude-plugin/plugin.json`), or `.mcp.json` | **Deliverable 1 (Claude Plugin)** only | Semver bump (`0.1.0 → 0.1.1`) + `CHANGELOG.md` entry; customers update via `/plugin` (catalog install) or `git pull` + reload `claude --plugin-dir ./venture/plugin` | **Plugin update only** (no OAuth re-approval or DB change) |
| **Directory Metadata / Schema Updates** | Listing copy, screenshots, icon, or new MCP tool schemas | **Deliverables 2 & 3 (Claude & ChatGPT Directories)** | Claude syncs live via `claude.ai/directory/manage`; ChatGPT scans minor tool updates automatically and stages structural metadata changes for re-review in `platform.openai.com/apps-manage` | **No** |

---

## 6. Host Submission Guardrails (Audit Items 4 & 5)

- **ChatGPT Apps Directory (OpenAI Apps SDK):** Brand name is locked strictly to **"Ledger Desk"** (never generic *"Ledger Desk MCP"*); listing copy is strictly non-beta production language; payments are classified transparently as off-platform B2B accounting-service invoicing via `/billing/pay` outside chat (zero card entry in chat, zero consumer digital-goods bypass); domain ownership will be proven via `/.well-known/openai-apps-challenge` once the deploy freeze lifts.
- **Claude Connectors Directory (Anthropic):** Every exposed tool in `MCP_EXPOSED_TOOL_DEFINITIONS` (all `13` tools) is CI-verified (`DIST-CONTRACT-02`) to carry explicit boolean `readOnlyHint` and `destructiveHint` annotations and zero prompt-injection steering phrases. Before live submission, Cloudflare WAF / bot-fight rules will be verified to allow Anthropic cloud egress IPs to complete `/.well-known/oauth-*` and `/mcp` probes within `<10s`.

---

## 7. Reviewer Test Account & Tenant Isolation Policy

Both directories require a working test account so automated scanners and human reviewers can exercise Ledger Desk end to end:
- **100% synthetic company only:** Reviewers authenticate as a dedicated made-up company (`Synthetic Reviewer Fragrance Shop`, slug `dir-reviewer-demo`, synthetic emails `@synth.ledgerdesk.test`, zero real customer or `PILOT-01` data, MFA-free for automated/human directory review per OpenAI guidelines).
- **Hard tenant wall:** The reviewer test company runs under the exact same Neon Forced RLS (`SET LOCAL ROLE ledger_desk_app`, `app.current_org_id`) and Durable Object partitioning (`company:<orgId>:*`) as every customer. Automated contract and Workers tests prove the reviewer account can **never** read or mutate any other company's ledger entries, receipts, per-company skills, dashboards, billing records, or audit logs — even if it passes another company's `orgId`, URI, or spoofed headers.
- **No production data exposure:** Directory listing copy, screenshots, and video walkthroughs use exclusively synthetic figures and anonymized examples.

---

## 8. Deploy-Freeze Boundary (`$0.00` Local Mode)

Under our active Step 15 deploy & live-spend freeze:
- **Verified now (`$0.00`, local `wrangler dev` + Neon `dev` + CI):** `venture/plugin/` manifest/commands/skill/free-door checks, full Claude & ChatGPT listing packages with dated (`2026-12-29`) rules checklists, synthetic reviewer tenant isolation (Workers + live Neon `dev` Forced RLS), unpaid-vs-paid plugin command/tool tests, and end-to-end `customer-setup.md` walk-through (install → admin approval → OAuth connect → update).
- **Honestly `[ ] pending` until deploy freeze lifts:** Deploying `https://ledger-desk-prod.workers.dev/mcp` (and staging), hosting `/.well-known/openai-apps-challenge` and public Privacy/Terms URLs, capturing live Claude/ChatGPT host screenshots and OpenAI walkthrough video, and clicking Submit in `claude.ai/directory/manage` and `platform.openai.com/apps-manage`.
