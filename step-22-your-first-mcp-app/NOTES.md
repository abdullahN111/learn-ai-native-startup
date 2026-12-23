# Step 22: Your First MCP App: Approve in the Chat — Notes

**Done when:** Done when the interactive `@modelcontextprotocol/ext-apps` review/approval screen works via `ui://` with server-checked tool calls, per-user draft DO persistence, XSS-safe rendering, accessibility/size-budget checks, and a full plain-text fallback (sharing the same component with signed approval links), all failing-first screen tests pass, and `docs/screens.md`, my decision log, practice score, and reflection are logged before tagging `step-22-done`.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers/DOM pool, local MCP Apps host harness, and local signed-approval-link page rendering) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Deferred until Step 15 freeze lifts (kept honestly unchecked `[ ]`):**
  - Live staging deployment + external Claude & ChatGPT host screenshots (`claude.png`, `chatgpt.png`).
- **Starts immediately after `step-21-done` is tagged and pushed.**

---

## What I Did

### Phase 1 — Initial Screen Design & Failing-First Tests (Zero `src/` Implementation Code Yet)
- Logged my initial Step 22 MCP App screen design in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder review).
- Drafted `venture/product/docs/screens.md` covering `review_open_questions`, item card fields, role-scoped controls, hidden screen-only tools (`save_review_draft`, `submit_review_answers`, `submit_close_approval`), hard 32 KB payload / 20-item page budget, `ReviewDraftDO` (`org:<orgId>:user:<userId>`, auto-clear on submit + 14-day TTL), One Screen Two Faces (`ui://ledger-desk/review-open-questions` + `GET /approvals/:approvalId?token=...`), complete plain-text fallback, and XSS/theme/accessibility rails.
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/screens/**/*.workers.test.ts`.
- Wrote **8 failing-first Step 22 tests** in `venture/product/test/screens/review-screen.workers.test.ts` (`SCR-APP-01` through `SCR-TWOFACES-08`).

### Phase 2 — React MCP App Screen, `ReviewDraftDO`, `build:screens` & Signed Approval Page
- *Pending Phase 1 commit and founder approval to install `@modelcontextprotocol/ext-apps@2.2.0`, `react@19.3.1`, `react-dom@19.3.1`, `@types/react@19.3.4`, `@types/react-dom@19.3.0`.*

---

## Dr. Gilsdorf Review Rounds
- *Pending Step 22 execution.*

---

## What I Would Do Differently
- *Pending Step 22 execution.*

---

## Practice Questions (Unassisted)
- **Score:** *Pending unassisted founder attempt (answer all 10 solo before opening `<details>`).*
- **Domains of misses:** *Pending.*

---

## Reflection
- **What I learned:** *Pending.*
- **What was hard and how I got past it:** *Pending.*
- **What I will learn next on my own:** *Pending.*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-22-your-first-mcp-app/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] A review screen built with the standard MCP Apps API, working in Claude and ChatGPT (`claude.png`, `chatgpt.png`) *(live Claude/ChatGPT staging screenshots deferred under Step 15 deploy freeze — keep unchecked until verified on live hosts)*
- [ ] The same review works by text alone (`text.png`), and the same React component renders the worker's signed approval-link page
- [ ] Every click is a tool call checked on the server; a hidden tool called directly is still refused for a person without the role, with a test
- [ ] Customer data is never run as page code, and the payload stays within budget, with tests
- [ ] Tenant isolation: a user of one company can't load another company's screen data, with a test
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-22-done` and pushed
