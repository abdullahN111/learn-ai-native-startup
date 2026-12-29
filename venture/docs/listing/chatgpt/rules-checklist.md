# ChatGPT Apps Directory — Current Rules Checklist (`venture/docs/listing/chatgpt/rules-checklist.md`)

**Official Guide Checked:** OpenAI Apps SDK — Submitting Your App (`developers.openai.com/apps-sdk/deploy/submission`) & Developer Portal (`platform.openai.com/apps-manage`)  
**Date Rules Read:** `2026-12-29`  
**Submission Status:** `[ ] Pending` *(Deploy freeze active — verified org identity, public HTTPS origin, domain proof, and walkthrough video required before uploading)*

---

## Rules Verification Matrix

| # | OpenAI Apps SDK Submission Rule *(Read `2026-12-29`)* | Status | Where Ledger Desk Meets It (or Honest Blocker) |
| :---: | --- | :---: | --- |
| 1 | **Streamable HTTP / SSE Without Proxy Buffering:** Stable MCP server over Streamable HTTP compatible with ChatGPT's client. | `[x] Met (Local/CI)` | Stateless `createMcpHandler` at `/mcp` (`venture/product/src/mcp/server.ts`) on Cloudflare Workers; standard `@modelcontextprotocol/ext-apps` (zero `window.openai` lock-in). |
| 2 | **Accurate Read/Write Tool Annotations & Schemas:** Tool titles, descriptions, and read/write hints match behavior accurately. | `[x] Met (CI Gate)` | All 13 tools in `MCP_EXPOSED_TOOL_DEFINITIONS` verified in `DIST-CONTRACT-02` for explicit `readOnlyHint`/`destructiveHint` booleans + strict Zod 4 schemas + `eval:connector` `100%`. |
| 3 | **Non-Generic Naming & Non-Beta Metadata (Audit Item 4):** Brand name avoids generic suffixes like *"MCP"* and listing avoids *"beta/trial/demo"* placeholder copy. | `[x] Met (Draft Ready)` | Brand name locked strictly to **"Ledger Desk"** in [`listing.md`](listing.md) with production-ready description and `64×64` icon specification. |
| 4 | **Off-Platform B2B Service Billing (No Unapproved In-Chat Checkout):** Clear billing disclosure matching actual off-chat payment flow. | `[x] Met (Local/CI)` | Pure-metered B2B accounting service invoiced strictly off-platform at `/billing/pay`; zero card fields inside chat (`PLUGIN-01`, `BILL-MCP-ELICIT-03`). |
| 5 | **MFA-Free Synthetic Reviewer Account + 5 Positive / 3 Negative Test Cases:** Complete test script using zero real customer data. | `[x] Met (Local/CI)` | [`reviewer-test-guide.md`](reviewer-test-guide.md) (`dir-reviewer-demo`, MFA-free `@synth.ledgerdesk.test`, 5 positive + 3 negative cases), proven isolated in `DIST-CONTRACT-04` & `PLUGIN-03`. |
| 6 | **Privacy Policy & Terms of Service Disclosures (Model Providers Named):** Clear privacy statement matching subprocessors and model providers. | `[x] Met (Publishable Copy Ready; Legal/DPA Gate Marked)` | [`privacy-and-data-use.md`](privacy-and-data-use.md) leads with publishable plain-English commitments aligned with [`subprocessors.md`](../../security/subprocessors.md) (`2026-12-29`) and [`terms.md`](../../terms.md), and isolates lawyer sign-off / DPAs / public `/privacy` & `/terms` URLs inside the bottom **Internal Pre-Submission Release Gate (Do Not Paste Into Portal)** box so draft text is never pasted into OpenAI's live portal. |
| 7 | **Verified OpenAI Developer / Organization Identity (`Apps Management Write`):** Identity verification completed in OpenAI Platform settings. | `[ ] Not yet met (Deploy Freeze)` | Founder to complete OpenAI Platform identity verification when lifting the Step 15 deploy freeze. |
| 8 | **Stable Locked Public HTTPS Origin:** Final production domain hosted over HTTPS (origin locks across versions upon submission). | `[ ] Not yet met (Deploy Freeze)` | Held under Step 15 deploy freeze (`$0.00` local mode). Production target: `https://ledger-desk-prod.workers.dev/mcp` (or custom production domain before locking). |
| 9 | **Domain Ownership Proof (`/.well-known/openai-apps-challenge`):** Publicly serve OpenAI's domain verification token at `/.well-known/openai-apps-challenge`. | `[ ] Not yet met (Deploy Freeze)` | Route to be added to `src/index.ts` serving the OpenAI dashboard challenge token immediately upon lifting the deploy freeze before submission. |
| 10 | **App Icon Export, Live Screenshots, Walkthrough Video & Portal Upload (`platform.openai.com/apps-manage`):** Upload bundle, pass automated scan + human review, toggle publish. | `[ ] Not yet met (Deploy Freeze)` | Held until live production origin is deployed and `chatgpt-01`..`04` screenshots + `chatgpt-walkthrough-video.mp4` are captured on synthetic data. |
