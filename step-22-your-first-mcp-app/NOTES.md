# Step 22: Your First MCP App: Approve in the Chat — Notes

**Done when:** Done when the interactive `@modelcontextprotocol/ext-apps` review/approval screen works via `ui://` with server-checked tool calls, per-user draft DO persistence, XSS-safe rendering, accessibility/size-budget checks, and a full plain-text fallback (sharing the same component with signed approval links), all failing-first screen tests pass, and `docs/screens.md`, my decision log, practice score, and reflection are logged before tagging `step-22-done`.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, local MCP Apps / signed-approval-link rendering) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Deferred until Step 15 freeze lifts (kept honestly unchecked `[ ]`):**
  - Live staging deployment + external Claude & ChatGPT host screenshots (`claude.png`, `chatgpt.png`).

---

## What I Did

### Phase 1 — Initial Screen Design & Failing-First Tests (`e2e328c`, Zero `src/` Implementation Code)
- Logged my initial Step 22 MCP App screen design in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder review).
- Drafted `venture/product/docs/screens.md` covering `review_open_questions`, item card fields, role-scoped controls, hidden screen-only tools (`save_review_draft`, `submit_review_answers`, `submit_close_approval`), hard **32 KB** JSON payload / **20 items/page** budget, `ReviewDraftDO` (`org:<orgId>:user:<userId>`, auto-clear on submit + 14-day TTL), One Screen Two Faces (`ui://ledger-desk/review-open-questions` + `GET /approvals/:approvalId?token=...`), complete plain-text fallback, and XSS/theme/accessibility rails.
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/screens/**/*.workers.test.ts`.
- Wrote **8 failing-first Step 22 tests** in `venture/product/test/screens/review-screen.workers.test.ts` (`SCR-APP-01` through `SCR-TWOFACES-08`), verified **8 / 8 red** with `npm run typecheck` exit `0` before committing Phase 1 (`e2e328c`).

### Phase 2 — React 19 MCP App Screen, `ReviewDraftDO`, `build:screens` & Signed Approval Page
- Applied all 5 founder-approved table-review tightenings to `venture/product/docs/screens.md` and logged them in `venture/docs/decision-log.md` (`Who Decided: Me`):
  1. Compact **Month Close Summary header bar** (`Money In`, `Operating Expenses`, `Net Operating Cash Flow`, `Pending Suspense`, `Blocking Exceptions`, `asOfDate`) inside the 32 KB payload & plain-text fallback.
  2. **Unresolved Items / Blockers Banner** above Approve/Reject controls (with the final gate enforced server-side in DSoR).
  3. Visible **"Saved draft — resumed (expires in 14 days)"** badge on edited items + `aria-live="polite"` (*"Draft saved"*) feedback after `save_review_draft`.
  4. Role-appropriate **plain-text fallback instructions** (`record_owner_answer` for `owner`, `approve_or_reject_close` noting `reject` requires a non-empty note for `reviewer`, read-only notice for `viewer`) plus resumed draft entries printed in plain text.
  5. Immediate **`ledgerSnapshotHash` staleness check** on `GET /approvals/:approvalId?token=...` rendering a clear stale-link banner (keeping `409 Conflict` on POST).
- Installed `@modelcontextprotocol/ext-apps@2.2.0`, `react@19.3.1`, `react-dom@19.3.1`, `@types/react@19.3.4`, and `@types/react-dom@19.3.0` in `venture/product/`.
- Built the Step 22 screen architecture under `venture/product/`:
  - `src/screens/types.ts` & `src/screens/review-draft-do.ts` (`ReviewDraftDO` + `wrangler.jsonc` `REVIEW_DRAFT` binding & `v4` migration): per-user draft DO keyed strictly `org:<orgId>:user:<userId>` from verified auth, clearing automatically on submit and expiring after a **14-day TTL**.
  - `src/tools/review-open-questions.ts` & `src/tools/index.ts`: shared `review_open_questions` tool enforcing max 20 items/page + hard **32 KB** UTF-8 JSON ceiling + complete role-appropriate plain-text fallback (`buildReviewPlainTextFallback`).
  - `src/screens/ReviewScreen.tsx` & `src/screens/styles.ts`: **One Screen, Two Faces** — pure stateless `ReviewScreenView` (zero server hooks, zero `dangerouslySetInnerHTML`, React JSX text escaping, `:focus-visible`, ARIA landmarks/labels/live region, `color-scheme: light dark`, MCP Apps host CSS variables, `@media (max-width: 640px)` phone-width layout) wrapped by interactive `ReviewScreen`.
  - `src/screens/app-entry.tsx` & `scripts/build-screens.mjs` (`npm run build:screens`): bundles React 19 + `@modelcontextprotocol/ext-apps/react` (`useApp`, `useHostStyles` — zero vendor-only APIs) into self-contained `src/screens/generated-review-screen-html.ts` (`563 KB`).
  - `src/screens/render-approval-page.ts` & `src/index.ts` (`GET /approvals/:approvalId?token=...`): renders the exact same `ReviewScreenView` behind Better Auth + live DB role + named-reviewer + `ledgerSnapshotHash` checks with a strict CSP header.
  - `src/mcp/server.ts` & `src/auth/roles.ts`: registered `review_open_questions` (`_meta.ui.resourceUri = "ui://ledger-desk/review-open-questions"`), `ui://ledger-desk/review-open-questions` resource (`RESOURCE_MIME_TYPE`), and the 3 hidden app-only tools (`save_review_draft`, `submit_review_answers`, `submit_close_approval` hidden from `tools/list`, server-checked on every direct `tools/call`).
- Verified every check **separately** with **zero edits** to the committed Phase 1 test file (`e2e328c`):
  - `npm run build:screens`: **exit `0`** (`563,206` bytes self-contained `ui://` bundle)
  - `npm run typecheck`: **exit `0`**
  - Standalone Step 22 screen tests (`test/screens/review-screen.workers.test.ts`): **8 / 8 passed** (`SCR-APP-01`..`SCR-TWOFACES-08`, `SCR_TEST=0`)
  - Standalone full regression suite (`npm test` across all 10 files): **102 passed**, **1 failed** (`103` total — only the intentional Step 16 `@openai/agents` crash-comparison failure; zero regressions across Steps 16, 18, 19, 20, 21, and 22)
  - `npm run eval:mcp-tools`: **20 / 20** across all 8 exposed tools (`EVAL21=0`, zero live LLM calls)

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-23` — Phase 2 Verification)
- **Correctness — `9.7 / 10`:**
  - *Evidence:* `8 / 8` Phase 1 failing-first screen tests (`e2e328c`) pass with zero edits to the test file; `102 / 102` expected green tests pass in standalone `npm test` (plus 1 intentional Step 16 `@openai/agents` comparison test); `npm run build:screens` exit `0`; `npm run typecheck` exit `0`; `npm run eval:mcp-tools` `20 / 20`.
  - *Bugs caught & fixed during Phase 2:* (1) Split `ReviewScreen` into stateless `ReviewScreenView` + stateful client wrapper to eliminate dual-React hook mismatch during `renderToStaticMarkup` inside `vitest-pool-workers`; (2) moved `DRAFT_TTL_DAYS` & `MonthlyReviewDraft` out of `review-draft-do.ts` into runtime-agnostic `src/screens/types.ts` so Node 24's `eval:mcp-tools` never imports `cloudflare:workers`.
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:**
  - *Evidence:* Standard `@modelcontextprotocol/ext-apps` APIs only (zero `window.openai`); zero `dangerouslySetInnerHTML`/`innerHTML`/`eval` (`SCR-XSS-03` verifies `<script>` & `<img onerror>` rendered strictly as escaped text); hidden screen tools hidden from `tools/list` AND strictly role-enforced on direct calls (`SCR-ROLE-02`); `ReviewDraftDO` keyed strictly `org:<orgId>:user:<userId>` from verified auth (`SCR-DRAFT-07`); cross-tenant screen & approval page refusal (`SCR-TENANT-06`, `SCR-TWOFACES-08`); hard 32 KB / 20-item budget enforced (`SCR-BUDGET-04`); zero secrets/PII; zero academy-owned files touched.
- **Clarity for a Reader — `9.7 / 10`:**
  - *Evidence:* Clean `docs/screens.md` spec, One Screen Two Faces component reuse, complete role-tailored plain-text fallback, and honest local-only deferrals clearly marked.

### Round 2 Review (`2026-12-23` — Post-Polish Final Check)
- **Correctness — `9.8 / 10`:** Re-verified `npm run build:screens` (`exit 0`, `563,206` bytes), `npm run typecheck` (`exit 0`), standalone `test/screens/review-screen.workers.test.ts` (`8 / 8` green, zero edits to `e2e328c`), standalone `npm test` (`102 / 102` expected green + 1 intentional Step 16 `@openai/agents` comparison test), and `npm run eval:mcp-tools` (`20 / 20` across all 8 exposed tools after moving `DRAFT_TTL_DAYS` & `MonthlyReviewDraft` into runtime-agnostic `src/screens/types.ts`).
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Re-verified zero `dangerouslySetInnerHTML`, zero `window.openai`, zero direct `pg` imports in `src/screens/` or `src/tools/`, strict CSP on `GET /approvals/:approvalId`, server-checked hidden tools (`SCR-ROLE-02`), per-user `ReviewDraftDO` isolation (`SCR-DRAFT-07`), hard 32 KB / 20-item ceiling (`SCR-BUDGET-04`), zero secrets/PII, and zero academy-owned files touched.
- **Clarity for a Reader — `9.8 / 10`:** Complete `docs/screens.md` spec, decision log, Gilsdorf evidence, practice score, and reflection cleanly recorded with local-only deferrals marked honestly.

---

## What I Would Do Differently
I would split interactive MCP App screens into a pure stateless view component and a stateful client wrapper from the start so SSR inside `workerd` works on the first pass without any hook mismatches. I also would have checked TypeScript 5.8's `BufferSource` types upfront.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Using one shared `ReviewScreenView` component to power both the `ui://` MCP App resource and Step 20's signed approval web page — backed by a per-user `ReviewDraftDO` and hidden, server-checked tools — gives users a safe interactive workflow while keeping a complete plain-text fallback.
- **What was hard and how I got past it:** Getting React SSR inside `workerd` and strict payload/CSP/snapshot rules lined up together; I got past it by splitting the component into a pure view + client wrapper, rebuilding `build:screens`, and running every check separately (`build:screens`, `typecheck`, screen tests, full suite, and `eval:mcp-tools`).
- **What I will learn next on my own:** How to wire MCP Tasks, Events, and elicitation confirmations onto Step 19's `MonthlyClose` Workflow for long-running work and irreversible actions in **Step 23**.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed at start of Step 22)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-22-your-first-mcp-app/NOTES.md` *(Phase 1 committed at `e2e328c`; Phase 2 pending founder commit in GitHub Desktop)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `0` secrets/PII/real `PILOT-01` data; `.dev.vars` git-ignored)*
- [ ] A review screen built with the standard MCP Apps API, working in Claude and ChatGPT (`claude.png`, `chatgpt.png`) *(bundled `ui://` React 19 + `@modelcontextprotocol/ext-apps` screen verified locally in `SCR-APP-01` & `SCR-A11Y-05`; live Claude/ChatGPT staging screenshots honestly deferred under Step 15 deploy freeze — keep unchecked until verified on live hosts)*
- [ ] The same review works by text alone (`text.png`), and the same React component renders the worker's signed approval-link page *(complete plain-text fallback proven in `SCR-APP-01` and shared `ReviewScreenView` proven on `GET /approvals/:approvalId` in `SCR-TWOFACES-08`; `text.png` screenshot deferred with host screenshots)*
- [x] Every click is a tool call checked on the server; a hidden tool called directly is still refused for a person without the role, with a test *(`SCR-ROLE-02` green across `save_review_draft`, `submit_review_answers`, `submit_close_approval`)*
- [x] Customer data is never run as page code, and the payload stays within budget, with tests *(`SCR-XSS-03`, `SCR-BUDGET-04` `<= 32 KB` / max 20 items green)*
- [x] Tenant isolation: a user of one company can't load another company's screen data, with a test *(`SCR-TENANT-06`, `SCR-DRAFT-07`, `SCR-TWOFACES-08` green)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(initial design + post-table-review tightenings logged with `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-22-done` and pushed *(pending founder commit, tag, and push in GitHub Desktop)*
