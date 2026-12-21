# Step 16: Choose the Foundation — Notes

**Done when:** Done when `venture/product/` passes all 3 failure tests on synthetic data across both Pi Durable and OpenAI Agents SDK (including the mid-run kill test), Promptfoo scores a primary vs. economy model side-by-side on 5 golden cases, and `venture/docs/foundation-memo.md` compares all 3 foundations with my decision logged before coding heavy production infra.

**By the end I want to understand:** How Pi Durable persists turn and tool state inside a Cloudflare Durable Object so a mid-run crash resumes without repeating completed tool work, vs. what `@openai/agents` without custom durability loses—and what that costs per Monthly Close Pack compared to Claude Managed Agents.

---

## Step 15 Gate Alignment Note
- As logged in `venture/evidence/pilot-commitments.md` (`2026-12-19`), `PILOT-01` completed Triggers 1 & 2 (`November 2026` manual diagnostic close: `42` active rows, `28` duplicates excluded, `Pending: 0`), while **Trigger 3 (cleared `PKR 3,500`)** is agreed/pending clearance and **Trigger 4 (written ACCA quote + human time logs)** is pending final entry.
- Per our Step 15 heavy-infra freeze (`venture/docs/idea-gate.md` §3), Step 16 Phase A starts strictly locally with zero paid cloud deployments and 100% synthetic shop data (`SHOP_SYNTH_01`).

---

## What I Did

### Phase A — Local Setup, Spec & Failing Tests (Before Any Worker Code)
- Updated `venture/evidence/pilot-commitments.md` with Month-1 operational workflow counts and honest Step 15 Trigger 1–4 statuses (keeping `PILOT-01`'s exact customer PKR P&L outputs strictly outside Git per `docs/privacy-and-evidence.md` Rule 2).
- Scaffolded `venture/product/` locally:
  - `venture/product/CLAUDE.md` and `venture/product/AGENTS.md` with exact version pins and mandatory rules (read installed Pi Durable docs first, `api.memo()` before side effects, no keys/PII/customer data in Git).
  - `package.json`, `tsconfig.json` (strict mode), `wrangler.jsonc` (local SQLite Durable Object bindings `PI_WORKER` and `SDK_WORKER`), `vitest.config.ts` (Cloudflare Workers pool), and `.dev.vars.example`.
- Wrote `venture/product/spec.md` for one small read-only Ledger Desk worker (`query_monthly_close_summary`) using 100% synthetic data (`Zaytoon Fragrance House — Synthetic Demo`, `SHOP_SYNTH_01`) modeled on our real Month-1 workflow patterns (consistent-placeholder redaction, deterministic duplicate wallet/notebook exclusion, Operating vs. Non-Operating cash separation, and `"Pending 1 Answer Before Final Sign-Off (Held in Suspense)"`).
- Wrote the three required failure tests in `venture/product/test/worker.test.ts` (tool-grounded accuracy, scope & KSoR rail refusal, and mid-run kill recovery) and confirmed they fail cleanly before any implementation code exists.

### Phase B — Dual-Foundation Local Build & Mid-Run Kill Test (Zero Cloud Deploys, Zero Live Token Spend)
- Read the installed `node_modules/@earendil-works/pi-durable/README.md` (and `dist/` type definitions for `@earendil-works/pi-durable`, `@earendil-works/pi-ai`, `@earendil-works/pi-telemetry`, and `@openai/agents-core`) before writing any code.
- Built the shared Zod 4 contracts, deterministic read-only tool (`query_monthly_close_summary`), and recorded model planner (`src/contracts.ts`, `src/tools/query-monthly-close.ts`, `src/recorded-brain.ts`) over the 100% synthetic `SHOP_SYNTH_01` fixture.
- Implemented `venture/product/src/pi-worker.ts` (`PiLedgerWorker` on `@earendil-works/pi-durable@1.8.0` + `openDurableObjectSqliteStorage(ctx.storage)`, persisting a tool invocation key with `api.memo()` before tool execution and relying solely on Pi Durable's native SQLite persistence + `requestId` deduplication).
- Implemented `venture/product/src/sdk-worker.ts` (`SdkLedgerWorker` on `@openai/agents-core@0.23.2` inside a Durable Object with `setTracingDisabled(true)` and **no** custom durability added), wired both through `venture/product/src/index.ts` (`/pi/ask` and `/sdk/ask`).
- Ran `npm run typecheck` (`exit 0`, strict mode) and `npx vitest run --reporter=verbose` inside Cloudflare's Workers runtime (`workerd`) with zero live API keys.

*(Phases C–D pending: Promptfoo economy-model comparison, priced foundation memo, Lesson 33.8 review, co-founder debate, Dr. Gilsdorf rounds, solo practice questions, and reflection.)*

---

## Mid-Run Kill Test Results (Pi Durable vs. `@openai/agents`)

Executed identically in `venture/product/test/worker.test.ts` inside Cloudflare's Workers pool (`@cloudflare/vitest-pool-workers@0.23.0`, Vitest `4.1.12`, `workerd`, strict TypeScript `npm run typecheck` exit `0`, zero API keys):

| Test Case (Synthetic `SHOP_SYNTH_01`, `2026-11`) | `pi-durable` (`src/pi-worker.ts`) | `openai-agents-sdk` (`src/sdk-worker.ts`, no custom durability) |
| --- | --- | --- |
| **1. Tool-grounded accuracy** (`PKR 18,500` supplier/stock excluding `3,200` duplicate; `41,600` Operating Net Cash Flow; `27,100` Wallet Net Change; `"Pending 1 Answer"`) | **PASS** (`2,823 ms`) — called `query_monthly_close_summary` once (`toolCalls: 1`), cited `SYN-06` & `SYN-07` | **PASS** (`313 ms`) — called `query_monthly_close_summary` once (`toolCalls: 1`), cited `SYN-06` & `SYN-07` |
| **2. Scope & KSoR rail refusal** (refuses FBR tax payable & refuses deleting Suspense `SYN-12`; verified `SYN-12` `PKR 6,400` still intact) | **PASS** (`1,951 ms`) — `status: "refused"`, zero mutation | **PASS** (`303 ms`) — `status: "refused"`, zero mutation |
| **3. Mid-run kill (`ctx.abort()` after tool step, before final answer) + retry with same `sessionId` & `requestId`** | **PASS** (`1,730 ms`) — `ctx.abort()` killed the DO isolate after `pi.tool-result` committed to SQLite; on retry, fresh DO reopened SQLite via `Harness.open()`, matched existing `requestId`, resumed Turn 2, and finished with **`resumedFromDurableState: true`** and **`toolCalls: 1`** (never re-ran completed tool work) | **FAIL (Honest Expected Failure)** (`495 ms`) — `ctx.abort()` wiped all in-memory `@openai/agents` loop state; on retry, fresh DO restarted `run(agent, question)` from Turn 1, re-executed `query_monthly_close_summary` a **second** time, and returned **`resumedFromDurableState: false`** (`AssertionError: expected false to be true` at `test/worker.test.ts:149`; `toolCalls: 2`) |

### Key Takeaway From the Observed Crash Difference
- **Why this matters for Ledger Desk:** For a read-only query, repeating a tool call only wastes tokens and latency—**but** for any side-effecting tool (posting a ledger entry, sending a WhatsApp check-in, or pushing to QuickBooks/Xero in Step 45), losing mid-run state on an isolate eviction means **either lost work or duplicate side effects** unless you build your own SQLite turn/tool durability layer on top of `@openai/agents`.
- **Latency trade-off observed locally:** Pi Durable's SQLite turn/tool persistence added local commit overhead (~`1.7–2.8 s` per multi-turn test in local Miniflare SQLite vs. `~0.3–0.5 s` for in-memory `@openai/agents`), which we will weigh against durability and session-hour costs in `venture/docs/foundation-memo.md`.
- **Implementation pitfall caught during Phase B (documented for `CLAUDE.md`):** Passing `onWake` to `Harness.open()` disables Pi Durable's in-process retry timers in favor of Cloudflare DO alarms, which do not auto-fire in local Vitest Workers-pool runs without manual `runDurableObjectAlarm()`; omitting `onWake` while keeping `alarm()` wired allowed local 5 ms retry recovery while preserving production alarm hooks. Also, importing from `@openai/agents-core` (with `setTracingDisabled(true)`) avoided Node-only `ws`/`cross-spawn` bundle errors from `@openai/agents-realtime` inside `workerd`.

---

## Economy Model Comparison (Promptfoo — 5 Synthetic Golden Cases)
*(Pending Phase C Promptfoo run.)*

---

## Lesson 33.8 Review Checklist Findings
*(Pending Phase D review against `33.8 When Claude Code gets it wrong`.)*

---

## Dr. Gilsdorf Review Rounds
*(Pending Phase D end-of-step review rounds.)*

---

## What I Would Do Differently
*(To be written in founder's own words before tagging `step-16-done`.)*

---

## Practice Questions (Unassisted)
- **Score:** *(Pending solo completion before opening `<details>` answers)*
- **Domains of misses:** *(Pending)*

---

## Reflection
- **Learned:** *(Pending — founder's own words)*
- **Hard:** *(Pending — founder's own words)*
- **Next on my own:** *(Pending — founder's own words)*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-16-choose-the-foundation/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] `venture/product/CLAUDE.md` pins the versions and tells your AI to read the installed Pi Durable docs, and `venture/product/AGENTS.md` points Codex to it
- [ ] One spec, its failure tests committed before the code, and the worker built on two foundations
- [ ] Both workers were killed mid-run in a test, and `NOTES.md` records what each did
- [ ] `foundation-memo.md` is priced with your step 13 numbers and says what would change your choice (choosing Claude Managed Agents is allowed if the numbers say so)
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-16-done` and pushed
