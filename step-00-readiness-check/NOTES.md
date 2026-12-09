# Step 00: Readiness Check — Notes

**Done when:** My fork is cloned and opened with my AI teammate (who never commits or pushes), all four founder checks are answered honestly without any personal details, any toolkit tests I choose to take are recorded with pass/step results, my starting step (Step 1 or Step 7) is decided, and my reflection is written in my own words.

---

## The Four Founder Checks

### A. Time for real people
- **Weekly hours committed:** 12–15 hours per week.
- **Hours overlapping customers' working day:** ~5–6 hours during local business hours (2:00 PM – 6:00 PM PKT on weekdays and Saturday afternoons) for speaking with real shop owners.

### B. Accounts and money
- **Monthly budget for the company:** $0–$10/month (using Cloudflare Workers and Neon Postgres free tiers while building; note that our stack uses Neon Postgres + Hyperdrive rather than D1, and `docs/costs.md` flags when a paid Workers plan may be needed at pilot/launch).
- **Accounts check (computer, AI plan, GitHub):** Confirmed — Windows laptop, GitHub account, and active AI plan.
- **Spending limits reminder:** Set model-provider monthly limit (Step 2) and Cloudflare/Neon billing notifications (Step 5) before anything can spend.

### C. Your venture
- **What the company does and for whom (two sentences):** I will build the default **Ledger Desk**—an AI-native bookkeeping, expense/sales tracking, and monthly-close service for small retail and trading businesses. Following the full academy blueprint cleanly, I will build it with a view toward local retail/perfume and wholesale shops.

### D. Your partner or committed expert
- **Solo or founding pair:** Solo founder.
- **My role (expert, builder, or both):** Builder.
- **Partner's or committed expert's role (roles only, no personal details):** Consulting a local retail shop operator as domain expert for real receipts and workflow feedback. *(Co-founder note for Step 8: on Ledger Desk, accounting rules and the KSoR review contract require a qualified accountant to verify and sign off what customers rely on—flagging this now to line up before Step 8.)*

---

## The Seven Toolkit Tests

*(Taken one at a time to verify testing out of Steps 01–06 into Step 07.)*

### 1. Direct Claude Code or Codex from a spec and failure tests
- **Result:** **PASS** — Wrote a strict spec and 3 Vitest tests by hand (`venture/toolkit/step-00-checks/src/daysOverdue.test.ts`), verified the red run failed first, had AI implement `src/daysOverdue.ts` without modifying any test (`tsc --noEmit` + 3/3 Vitest passing), and accurately explained every part including UTC midnight normalization and JS silent date-rollover checks (`2026-02-30`).

### 2. Read a short TypeScript file
- **Result:** **PASS** — Without explanation, accurately stated inputs and return types for `parseCsvLine`, `totalByMonth`, and `summarizeCsv` (`venture/toolkit/step-00-checks/src/bankCsvTotals.ts`), identified `const raw = await loadCsv();` as the awaiting line, and spotted real failure modes (naive `.split(",")` shifting columns on quoted commas and silently dropping rows, currency symbols causing `NaN`, and non-ISO dates corrupting `.slice(0, 7)`).

### 3. Branch, commit and push in GitHub Desktop
- **Result:** *(pending final Step 00 commit `step-00: readiness check`, tag `step-00-done`, and push in GitHub Desktop — `origin` fork and `upstream` remote already verified)*

### 4. Deploy a Worker that reads a Neon table
- **Result:** **PASS** — Deployed Cloudflare Worker (`ledger-desk-step00-check`, `compatibility_date: 2026-12-09`, `nodejs_compat`) using **Hyperdrive + `pg`** (never uploading `DATABASE_URL` to Cloudflare Workers) against a Neon Postgres table (`readiness_check_items`) protected by a `NOBYPASSRLS` app role (`step00_app`) and `FORCE ROW LEVEL SECURITY`. Live deployed URL (`https://ledger-desk-step00-check.abddev.workers.dev/`) returned `{"ok":true,"tenant":"demo-shop","rowCount":3,"source":"neon-via-hyperdrive"}` (confirming Hyperdrive + Neon connectivity and Forced RLS hiding the 4th `'other-shop'` row). Verified `.dev.vars` is git-ignored and zero connection strings appear in Git. Tore down and deleted the Worker, the Hyperdrive config, and the Neon table + role afterwards, and reset `wrangler.jsonc` back to its placeholder ID.

### 5. Explain an agent loop, a tool and an MCP server
- **Result:** **PASS** — Accurately defined all six terms in own words without help:
  - **Model call:** A single stateless API request sent to an LLM (system instructions, conversation history, available tool schemas) returning either text or structured tool-call requests.
  - **Token:** The smallest text chunk (~¾ of a word / 3–4 characters) processed by an LLM; context limits, latency, and API billing are measured in input/output tokens.
  - **Tool:** A typed function with a clear description and input schema (Zod/JSON Schema) letting a text-only model query databases, compute, or trigger external actions.
  - **Agent loop:** Iterative cycle where the app sends a prompt to the model, executes requested tool calls, feeds tool outputs back into context, and repeats until a final answer or step cap is reached.
  - **MCP server:** A standardized backend implementing the Model Context Protocol to expose typed tools, resources, prompts, and UI widgets uniformly so any MCP client (Claude, ChatGPT, etc.) can discover and call them securely.
  - **AI Worker:** A specialized, governed digital employee combining domain rules/skills, stateful tracking, governed actions, and human approval gates to execute repeatable business workflows reliably across channels. *(Exam precision note: KSoR knows approved rules, SSoR tracks append-only matter/case files, and DSoR acts as the governed door—authority, idempotency, controls, intent, audit—to the customer's records; standalone AI Worker and MCP server are two faces sharing one core.)*

### 6. Write an Agent Skill that Claude picks at the right time
- **Result:** **PASS** — Authored `interview-debrief/SKILL.md` (saved in `venture/skills/`, `.claude/skills/`, and `.agents/skills/`) with strict privacy redaction, three required sections, and explicit positive/negative trigger boundaries. Blind routing test across three shuffled requests selected the skill **exactly once**:
  - Rough shop-owner discovery notes → debrief: **TRIGGER** (expected)
  - Write 8 discovery interview questions (near-miss): **NO_TRIGGER** (expected)
  - Summarize bank statement CSV (out-of-scope): **NO_TRIGGER** (expected)

### 7. Build a golden set and price a model call
- **Result:** **PASS** — Authored a 5-case synthetic bank-line golden set (`venture/toolkit/step-00-checks/src/goldenBankLines.json`) and ran a single live `gemini-4-hydrogen` call via `@google/genai` (`src/runGoldenSet.ts`, key strictly in git-ignored `.env`, `.env.example` committed). Verified exact score (**5 / 5 = 100%**) and exact Paid Tier Standard cost math from `interaction.usage` (494 input × $1.50/1M = `$0.000741`; 60 output + 176 thought = 236 billable output × $7.50/1M = `$0.001770`; total **`$0.002511`** / ~0.25¢; `$0.00` on Free Tier; pricing checked 2026-12-09).

---

## Starting Step Decision
- **Start at:** **Step 7** (`step-07-choose-your-vertical`) — passed Toolkit Tests 1, 2, 4, 5, 6, and 7 (with Test 3 verified upon committing `step-00: readiness check`, tagging `step-00-done`, and pushing to origin in GitHub Desktop). *(Note: because we are testing out of Steps 1–6, we will still create `venture/CLAUDE.md`, `venture/AGENTS.md`, and `venture/docs/decision-log.md` cleanly at the start of Step 7 so all academy rails carry forward.)*

---

## Reflection

- **What I learned:** How Panaversity's spec-first workflow works in practice, how UTC date parsing prevents silent rollover bugs, and how Cloudflare Hyperdrive connects to Neon Postgres under `NOBYPASSRLS` and Forced Row-Level Security without exposing `DATABASE_URL` in Workers.
- **What was hard and how I got past it:** Hitting Neon's strict role password rules and accidentally chaining two terminal commands onto one line in cmd — I resolved both by using a strong URL-safe password and running deploy, curl, and teardown one step at a time.
- **What I will learn next on my own:** Deepening my PostgreSQL Row-Level Security (RLS) policy design and practicing end-to-end accounting domain rules before building Ledger Desk's core workflows in Step 07.

---

## Submission Checklist

- [x] Your fork is cloned and opened in your AI coding tool, which never commits or pushes
- [x] `NOTES.md` answers the four founder checks: weekly hours, monthly budget, venture, and partner or expert (roles only, no personal details)
- [x] `NOTES.md` records each toolkit test you took and says whether you start at step 1 or step 7 *(Tests 1, 2, 4, 5, 6, 7 passed; Test 3 completes upon committing, tagging `step-00-done`, and pushing below)*
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-00-done` and pushed *(pending — complete yourself in GitHub Desktop)*
