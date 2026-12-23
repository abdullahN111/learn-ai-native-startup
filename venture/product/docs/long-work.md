# Long Work in the Chat — Ledger Desk (`venture/product/docs/long-work.md`)

**Step:** Step 23 — Long Work in the Chat: Tasks, Events and Confirmations  
**Author:** Founder (initial choices locked pre-table-review, `2026-12-23`; post-table-review tightenings applied `2026-12-23`)  
**Stack:** Stateless `/mcp` (`createMcpHandler` + `@modelcontextprotocol/server` v2) backed by Step 19 `MonthlyCloseWorkflow`, Cloudflare `EVENTS_QUEUE`, Better Auth OAuth 2.1 + DB role re-check, and Web Crypto HMAC-SHA256 `requestState`.  
**Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, Neon `dev` branch); zero production/staging deploys, zero live LLM calls, zero PII.

---

## 1. Tools That Start Long Work (MCP Tasks + Polling Fallback)

| Tool | Role Allowed | Backing Engine | Tenant Envelope Passed to Workflow | Immediate Return | Status / Result Access |
| --- | --- | --- | --- | --- | --- |
| `start_close` | `owner` | Step 19 `MonthlyCloseWorkflow` (stable ID `company:<orgId>:close:<yyyy-mm>`) | `{ orgId, userId, role, requestId }` — derived strictly from verified Better Auth OAuth + live DB check (never tool input) | MCP Task handle (`taskId = workflowInstanceId`, status `working` or `input_required`) returned immediately without blocking the chat | Standard MCP `tasks/get` (and `tasks/result`) **plus** fallback tool `get_job_status(taskId)` returning identical company-scoped status and result |

### Task Lifecycle Mapping (`MonthlyCloseWorkflow` → MCP Task Status)
- `reconcile_accounts` / `post_matches` / `collect_exceptions` → `working`
- `awaiting_owner` (Suspense questions pending owner answers) → `input_required`
- `awaiting_acca` (ready for ACCA `human:expert` sign-off) → `input_required`
- `approved` (Close Pack released) → `completed`
- `needs_revision` / `blocked_missing_pages` / `blocked_materiality` / `timed_out_*` → `failed` (with actionable plain-English status message)
- `halted` (emergency stop switch `coordinator:stop` or mid-run revoked actor) → `cancelled` (with explicit halt reason)

### Fallback for Apps Without MCP Tasks
- **`get_job_status` tool** (`readOnlyHint: true`, allowed for `owner`, `reviewer`, `viewer` within their own company only): accepts `{ taskId }` (or `{ month }`) and returns the exact same structured status, stage, timestamps, and result summary as `tasks/get`. Refuses any `taskId` belonging to another company (`403` / `isError: true`).

---

## 2. Company-Scoped, Metadata-Only Events (via `EVENTS_QUEUE`)

All events are published asynchronously through Cloudflare `EVENTS_QUEUE` (so no tool call blocks on delivery) and delivered **only to subscribers belonging to the owning company (`orgId`)**.

**Hard Data-Minimization Rail:** Every event payload carries **ONLY** `{ eventId, eventType, orgId, taskId, month, stage, reasonCode?, timestamp, summary, deliveryChannel }` — **NEVER** supplier names, rupee amounts, receipt notes, `halt_close.reason` free text, `approve_or_reject_close.note` free text, transaction descriptions, or any customer record contents / PII.

- **`close.started` is intentionally kept:** Even though interactive `start_close` returns a task handle immediately, `close.started` provides consistent audit/notification visibility when the Step 19 first-working-day Cron dispatcher triggers a close automatically.
- **Fixed `reasonCode` enum for `close.halted`:** Only `'owner_requested' | 'reviewer_requested' | 'revoked_actor' | 'budget_exceeded' | 'policy_violation'` may appear in `close.halted` — user-entered free-text `reason` is logged internally to audit only and NEVER copied onto `EVENTS_QUEUE`.
- **Zero reviewer notes in `close.rejected`:** The reviewer's free-text `note` stays in DSoR/SSoR and is NEVER copied onto `EVENTS_QUEUE` (because notes often reference supplier names or PKR amounts).

| Event Name | When It Fires | Short Summary (Metadata Only) | Primary Audience |
| --- | --- | --- | --- |
| `close.started` | When `MonthlyCloseWorkflow` begins for a month | `"Monthly close started for {month}."` | `owner`, `reviewer` |
| `close.owner_input_required` | When Suspense questions are ready for the shop owner | `"Open questions are ready for owner review for {month}."` | `owner` |
| `close.awaiting_reviewer` | When the close passes tie-out and is ready for ACCA sign-off | `"Monthly close for {month} is ready for reviewer sign-off."` | `reviewer` |
| `close.completed` | When the ACCA reviewer approves and the Close Pack is released | `"Monthly close for {month} is approved and completed."` | `owner`, `reviewer` |
| `close.rejected` | When the ACCA reviewer rejects and returns the close to `needs_revision` | `"Monthly close for {month} was returned for revision."` | `owner`, `reviewer` |
| `close.halted` | When `coordinator:stop` or a mid-run revoked-actor check stops the Workflow | `"Monthly close for {month} was halted."` *(plus safe non-PII reason code)* | `owner`, `reviewer` |

### Fallback for Apps Without MCP Events
- Status and next action remain visible on the **Step 22 review screen** (`review_open_questions`) and via **`get_job_status`**, so clients that cannot subscribe to server-pushed Events never get stuck.

---

## 3. Irreversible & Consequential Actions Requiring Confirmation

Every action below **does nothing on the first unconfirmed call**. Instead, it asks the signed-in person via **MCP Elicitation (form mode)** with an **HMAC-SHA256 sealed `requestState`** (TTL: **5 minutes / 300 s**) bound to:
- `orgId` (verified company)
- `userId` (verified signed-in actor)
- `tool` (exact tool name)
- `argsHash` (SHA-256 canonical digest of tool arguments)
- `nonce` (single-use anti-replay ID)
- `exp` (**5 minutes / 300 s** expiry timestamp)
- `ledgerSnapshotHash` *(for `approve_or_reject_close` and `submit_close_approval`)* — any ledger edit between Call 1 and Call 2 automatically invalidates the confirmation seal.

### Actions & Exact Confirmation Questions

| Action / Tool | Role Allowed | Exact Plain-English Confirmation Question | Effect Once Confirmed |
| --- | --- | --- | --- |
| `approve_or_reject_close` (`decision: 'approve'`) | `reviewer` | *"Approve and release the finalized Monthly Close Pack for **{company}** ({month})? This action cannot be undone."* | Locks the month, releases the Monthly Close Pack, logs DSoR + SSoR decision, and emits `close.completed`. |
| `approve_or_reject_close` (`decision: 'reject'`) | `reviewer` | *"Reject the Monthly Close for **{company}** ({month}) and return it to needs_revision with your note?"* | Transitions close to `needs_revision` with required reviewer note, blocks PDF release, and emits `close.rejected`. |
| `submit_close_approval` *(Step 22 hidden screen tool — closes direct-call backdoor)* | `reviewer` | Uses the exact same `approve` / `reject` question, 5-minute TTL, `ledgerSnapshotHash` binding, and HMAC-sealed `requestState` rail as `approve_or_reject_close`. | Prevents any direct MCP `tools/call` from bypassing `approve_or_reject_close`'s confirmation gate. |
| `coordinator:stop` (halting an active close run — `halt_close`) | `owner`, `reviewer` | *"Halt the active Monthly Close run for **{company}** ({month})? In-progress work will pause immediately."* | Engages company stop switch / halts the active `MonthlyCloseWorkflow` run, logs audit record, and emits `close.halted` with a fixed non-PII `reasonCode`. |

### Why Reversible Tools Do Not Require Two-Step Confirmation
- **`start_close`:** Idempotent per `(orgId, month)` via stable Workflow ID (`company:<orgId>:close:<yyyy-mm>`) and never locks the period or releases a Close Pack without human sign-off.
- **`record_expense`:** Reversible before month lock via superseding DSoR entry; keeps `destructiveHint: true` (Step 21) for host awareness without adding friction to every receipt capture.
- **`record_owner_answer` / `submit_review_answers`:** Appends an owner clarification to SSoR and updates Suspense classification before month lock; reversible by superseding entry and still gated by mandatory ACCA `human:expert` review.

### Two-Call Confirmation Fallback (for Clients Without Elicitation)
1. **Call 1 (unconfirmed):** Server validates auth, live role, and arguments, computes the exact company/month confirmation question, mints an HMAC-sealed `requestState` / `confirmationCode` bound to `(orgId, userId, tool, argsHash, nonce, exp)`, performs **zero mutations**, and returns `{ status: 'confirmation_required', question, confirmationCode, requestState, expiresAt }`.
2. **Call 2 (confirmed):** Client submits the same tool call with `{ confirmationCode, confirm: true }` (or `requestState` in MCP elicitation response). Server verifies the HMAC signature, expiry, single-use nonce, `(orgId, userId, tool, argsHash)` binding, and **re-checks live DB role** before executing. Any replay by another user, for another company, with altered arguments, after expiry, or a second time is refused with zero side effects.

---

## 4. Runtime Authority Re-Check (Mid-Run Revocation / Demotion)

Authority is checked **when each consequential step runs**, never cached from when `start_close` began:
- Before executing consequential steps (such as applying an owner review transition, processing ACCA approval, or releasing the Close Pack), the Workflow and tool layer re-check the actor's **current** organization membership and role in Better Auth / Neon (`AUTH_DOOR`).
- If the actor was removed from the company or demoted (for example, `reviewer` demoted to `viewer` mid-run), the Workflow immediately stops before the consequential step, refuses the action with a clear reason (`revoked_actor`), keeps `closePackReleased: false`, records the refusal, and publishes a `close.halted` event via `EVENTS_QUEUE`.
