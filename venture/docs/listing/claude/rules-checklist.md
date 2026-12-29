# Claude Connectors Directory — Current Rules Checklist (`venture/docs/listing/claude/rules-checklist.md`)

**Official Guide Checked:** Anthropic Connectors Directory FAQ (`support.claude.com/en/articles/11596036-anthropic-connectors-directory-faq`) & Portal (`claude.ai/directory/manage`)  
**Date Rules Read:** `2026-12-29`  
**Submission Status:** `[ ] Pending` *(Deploy freeze active — live public HTTPS endpoint required before submitting)*

---

## Rules Verification Matrix

| # | Anthropic Connectors Directory Rule *(Read `2026-12-29`)* | Status | Where Ledger Desk Meets It (or Honest Blocker) |
| :---: | --- | :---: | --- |
| 1 | **Streamable HTTP MCP Transport:** Remote server communicates over standard Streamable HTTP compatible with Claude's remote client. | `[x] Met (Local/CI)` | Stateless `createMcpHandler` at `/mcp` (`venture/product/src/mcp/server.ts`) using `@modelcontextprotocol/server@2.4.0` + CORS/Accept normalization; proven across `26+` Workers suites. |
| 2 | **OAuth 2.1 + PKCE & 401 Discovery:** Proper `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` discovery + PKCE S256 flow. | `[x] Met (Local/CI)` | Better Auth `@better-auth/mcp` OAuth 2.1 + PKCE in `src/auth/auth-door-do.ts`, with live DB membership & `connector_access_policies` check on every `/mcp` call (`PLUGIN-01`..`04`). |
| 3 | **Accurate Tool Annotations (`readOnlyHint` / `destructiveHint`):** Every exposed tool declares accurate read vs. write/destructive metadata. | `[x] Met (CI Gate)` | All 13 tools in `MCP_EXPOSED_TOOL_DEFINITIONS` verified automatically in `DIST-CONTRACT-02` for explicit boolean `readOnlyHint` and `destructiveHint`. |
| 4 | **Clean Tool Descriptions (Zero Prompt-Injection Steering):** Tool descriptions describe functionality accurately without hidden instructions steering model behavior or manipulating other tools. | `[x] Met (CI Gate)` | Static description audit in `DIST-CONTRACT-02` + Step 34 44-case connector safety eval (`eval:connector` `100%`). |
| 5 | **Privacy & Data-Use Statement (Model Providers Disclosed):** Honest privacy disclosure matching actual subprocessors and model providers. | `[x] Met (Publishable Copy Ready; Legal/DPA Gate Marked)` | [`privacy-and-data-use.md`](privacy-and-data-use.md) leads with publishable plain-English commitments aligned with Step 33 [`subprocessors.md`](../../security/subprocessors.md) (`2026-12-29`), naming Google Gemini Paid Tier + optional Anthropic + Cloudflare + Neon + Stripe + Meta, and isolates legal review / vendor DPAs / public HTTPS URL in the bottom **Internal Pre-Submission Release Gate (Do Not Paste Into Portal)** box. |
| 6 | **Synthetic Reviewer Test Account & Test Steps:** Working test account with realistic test steps and zero real customer data. | `[x] Met (Local/CI)` | [`reviewer-test-guide.md`](reviewer-test-guide.md) (`dir-reviewer-demo`, `@synth.ledgerdesk.test`), proven tenant-isolated in `DIST-CONTRACT-04` (Neon Forced RLS) & `PLUGIN-03` (Workers). |
| 7 | **Off-Platform Billing / Free Door, Paid Work:** Installing connector is free; paid writes enforce server-side billing cleanly outside chat. | `[x] Met (Local/CI)` | Step 37 `enforceTenantPaidAccess` unchanged on `/mcp`; proven in `PLUGIN-01` (unpaid blocked across all 8 mutating tools → `/billing/pay`) & `PLUGIN-02` (paid succeeds). |
| 8 | **Public HTTPS Port 443 Reachable From Anthropic Cloud Egress:** Production `/mcp` reachable over public HTTPS with valid TLS. | `[ ] Not yet met (Deploy Freeze)` | Held under Step 15 deploy freeze (`$0.00` local mode). Target origin: `https://ledger-desk-prod.workers.dev/mcp` (`wrangler.jsonc`). |
| 9 | **Cloudflare WAF Allowlist & `<10s` Live Probe Check (Audit Item 5):** Verify Cloudflare WAF/Bot Fight Mode does not block Anthropic cloud egress IPs and `/.well-known/oauth-*` + `/mcp` respond in `<10s`. | `[ ] Not yet met (Deploy Freeze)` | Pre-submission verification runbook scheduled immediately after lifting the Step 15 deploy freeze. |
| 10 | **Directory Screenshots & Portal Submission (`claude.ai/directory/manage`):** Paid Claude org Owner/Directory-management submission with synthetic screenshots and live tool sync. | `[ ] Not yet met (Deploy Freeze)` | Held until live production URL is deployed and synthetic screenshots (`claude-01`..`05`) are captured against live Claude. |
