# Platform Policy — Ledger Desk (`venture/product/docs/platform-policy.md`)

**Date:** `2026-12-25`  
**Policy Owner:** Founder (`Who Decided: Me` — locked in Step 29 Phase 1; tightened post-co-founder challenge `2026-12-25` to restrict Workers AI open-weight models to `public` & synthetic evals only until Step 31 server-side redaction clears)  
**Governing References:** [`../../docs/review-contract.md`](../../docs/review-contract.md) · [`../../docs/data-permission.md`](../../docs/data-permission.md) · [`../src/auth/roles.ts`](../src/auth/roles.ts) · [`../src/tools/index.ts`](../src/tools/index.ts) · [`../CLAUDE.md`](../CLAUDE.md)  
**Execution & Privacy Rail:** Local `wrangler dev` + Neon `dev` branch (`$0.00`, zero live LLM calls while cloud deploy / live-spend freeze is active). Zero PII, zero real `PILOT-01` data, and zero secrets in Git.

---

## 1. Named Workers & Role Contracts (Enforced in Code)

Every worker in Ledger Desk is registered as a **versioned definition** (`workerKey`, `version`, `status: active | suspended | retired`, instructions ref, allowed tools, allowed Workflows, allowed data classes, model policy, and token budget). Updating a worker registers a new version while preserving prior versions so every assignment records the exact `(workerKey, version)` that executed.

- **Global Hard Veto (All Autonomous Workers):** **NO autonomous worker may ever invoke `approve_or_reject_close`.** Monthly Close Pack sign-off and rejection are exclusively reserved for an authenticated, platform-verified ACCA `human:expert` (`reviewer`) through signed approval verification (`review-contract.md`, `SEC-02`, KSoR Rules 06 & 10).
- **Lifecycle Enforcement:** A `suspended` worker accepts zero new assignments (`409 worker_suspended`). A `retired` worker accepts zero new assignments and cannot be resumed (`409 worker_retired`).
- **Enforcement Point:** Checked in code on **every tool call** and **every Workflow start** before DSoR or Workflow execution — never left to model instructions.

| Worker Key | Job & Scope | Allowed Tools (Exact `src/tools/` Names) | Allowed Workflows | Allowed Data Classes | Default Activity & Token Budget | Hard Refusals (Always Blocked in Code) |
| --- | --- | --- | --- | --- | --- | --- |
| **`categorizer`** | Classify imported bank/wallet/cash lines against admitted KSoR Rules 01–20, detect internal transfers/drawings/petty-cash limits, and flag ambiguous lines into Suspense (`"Pending N Answer"`). | `record_expense`, `list_open_questions`, `list_exceptions`, `query_monthly_close_summary` | *(none)* `[]` | `public`, `customer-financial` *(Paid Tier via AI Gateway ONLY; Workers AI restricted to `public`/synthetic evals until Step 31)* | `categorize_lines` · **`6,000` tokens** | `approve_or_reject_close`, `start_close`, `halt_close`, `record_owner_answer`, `MonthlyCloseWorkflow`, `personal` data |
| **`monthly-close`** | Run the monthly cash-basis close process, execute deterministic dedup/tie-out/Rule 10 checks, draft the Monthly Close Pack & Exception Summary, and prepare the pack for `human:expert` ACCA review. | `start_close`, `query_monthly_close_summary`, `list_open_questions`, `list_exceptions`, `get_job_status`, `halt_close` | `MonthlyCloseWorkflow` (`monthly-close`) | `public`, `customer-financial` *(Paid Tier via AI Gateway ONLY)* | `close_draft` · **`10,000` tokens** | `approve_or_reject_close`, `record_expense`, `record_owner_answer`, `personal` data on open-weight models |
| **`owner-questions`** | Answer shop owner/staff questions about their books (`ask_books`, close summary), surface open `"Pending N Answer"` items, and record verified owner clarifications without deleting or hiding Suspense rows. | `ask_books`, `query_monthly_close_summary`, `list_open_questions`, `review_open_questions`, `record_owner_answer`, `get_job_status` | *(none)* `[]` | `public`, `customer-financial`, `personal` *(Paid Tier via AI Gateway ONLY)* | `owner_qa` · **`8,000` tokens** | `approve_or_reject_close`, `start_close`, `halt_close`, `record_expense`, `MonthlyCloseWorkflow` |

---

## 2. Data Classes & Model Routing Policy (Cloudflare AI Gateway)

**Every model call** passes through **Cloudflare AI Gateway** (never direct to a provider SDK bypassing the gateway) and carries an explicit `dataClass`, `activity`, and `placeholderRedacted` boolean.

### 2.1 Data Classes

| Data Class | What It Contains | Allowed Providers & Models (Through AI Gateway Only) | Explicitly Forbidden (Even on Fallback) |
| --- | --- | --- | --- |
| **`public`** | Published KSoR rules (Rules 01–20), generic accounting templates, non-tenant documentation, synthetic golden fixtures (`SHOP_SYNTH_01`). | Paid-Tier Google Gemini (`gemini-3.5-flash-lite`, `gemini-3-flash-preview`); Paid-Tier Anthropic (`claude-haiku-4-5`, `claude-sonnet-4-5`); Cloudflare Workers AI open-weight models (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `@cf/qwen/qwen2.5-72b-instruct`). | Any unregistered model; any direct call bypassing Cloudflare AI Gateway. |
| **`customer-financial`** | Shop transaction lines, supplier/category PKR totals, Suspense items, close pack drafts, cash/wallet balances. | Paid-Tier Google Gemini (`Used to improve our products: No`); Paid-Tier Anthropic (zero-retention commercial API) **ONLY** *(tightened `2026-12-25` after co-founder challenge: `~PKR 25/shop-month` open-weight savings does not justify caller-flag redaction risk before Step 31 server-side privacy filtering)*. | **Google Free Tier** (permits product-improvement training); **Cloudflare Workers AI open-weight models** (restricted strictly to `public` & synthetic evals until Step 31 server-side redaction + live trial + scale); any third-party host without a signed zero-retention DPA. |
| **`personal`** | Real person names, phone numbers, CNICs, personal WhatsApp identifiers, bank account numbers, owner identity fields. | Paid-Tier Google Gemini (`Used to improve our products: No`) and Paid-Tier Anthropic (commercial no-training API) ONLY (minimized/redacted before prompt assembly whenever possible). | **ALL open-weight Workers AI models**, **ALL Free-Tier models**, and **ALL unapproved external hosts — even on fallback**. |

### 2.2 Fail-Closed Fallback Rule
- Fallback chains are filtered strictly by `(dataClass, placeholderRedacted, providerAllowed, withinRateAndCostLimits)` **before** selecting a candidate.
- **Never widen on fallback:** If every allowed model for a request's `dataClass` fails, times out, or hits its limit, the router **refuses the call (`503 POLICY_FALLBACK_DENIED`)** and logs the refused fallback reason — it never falls back to a model disallowed for that class.

### 2.3 Initial Model Registry & Activity Routes

| Model ID | Provider (via AI Gateway) | Input / Output USD per 1M | Max Tokens / Req | Allowed Data Classes | Notes |
| --- | --- | ---: | ---: | --- | --- |
| `gemini-3.5-flash-lite` | `google-ai-studio` *(Paid Tier)* | `$0.30` / `$2.50` | `32,000` | `public`, `customer-financial`, `personal` | Active economy default (Step 16 winner; `Used to improve our products: No`) |
| `gemini-3-flash-preview` | `google-ai-studio` *(Paid Tier)* | `$0.50` / `$3.00` | `32,000` | `public`, `customer-financial`, `personal` | Frontier fallback for complex reasoning / high-stakes narratives |
| `claude-haiku-4-5` | `anthropic` *(Commercial Paid)* | `$1.00` / `$5.00` | `32,000` | `public`, `customer-financial`, `personal` | Secondary Paid-Tier fallback across provider outage |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | `workers-ai` *(Cloudflare)* | `$0.293` / `$2.253` *(published list)* | `16,000` | `public` *(synthetic evals ONLY until Step 31)* | Open-weight trial candidate #1 (on hold until live-LLM freeze lifts) |
| `@cf/qwen/qwen2.5-72b-instruct` *(or `qwen3-30b-a3b-fp8`)* | `workers-ai` *(Cloudflare)* | `$0.051` / `$0.34` *(published list for Qwen3-30B-A3B)* | `16,000` | `public` *(synthetic evals ONLY until Step 31)* | Open-weight trial candidate #2 (on hold until live-LLM freeze lifts) |
| `google-free/gemini-flash-free` | `google-free` *(Disallowed)* | `$0.00` / `$0.00` | `8,000` | *(none for customer data — `public` synthetic only)* | Explicit negative-test sentinel; **strictly forbidden** for `customer-financial` & `personal` |

| Activity | Primary Model | Ordered Fallbacks (Filtered by Data Class) |
| --- | --- | --- |
| `categorize_lines` | `gemini-3.5-flash-lite` *(stays on Paid Tier; Workers AI restricted to `public`/synthetic evals until Step 31 server-side redaction + live trial + scale)* | `gemini-3-flash-preview` → `claude-haiku-4-5` |
| `close_draft` | `gemini-3.5-flash-lite` | `gemini-3-flash-preview` → `claude-haiku-4-5` |
| `owner_qa` | `gemini-3.5-flash-lite` | `gemini-3-flash-preview` → `claude-haiku-4-5` |

---

## 3. Context Planner & Correlation Rail

- **One Correlation ID per Assignment:** `corr_<16 hex>` (`^[a-zA-Z0-9_-]{8,64}$`, reusing `src/usage/correlation.ts`) propagated across context planning, model routing, tool execution, usage rows (`worker_key`, `worker_version`, `org_id`, `activity`, `data_class`), and outbound events.
- **Deterministic Token Budget:** Context planner builds four ordered slices per assignment within the worker's `tokenBudget`:
  1. Worker instructions & admitted KSoR rule refs (protected — never dropped).
  2. Tenant-scoped company memory (trimmed oldest-first if over budget; strictly keyed by verified `orgId`, never cross-tenant).
  3. Active SSoR matter/case summary (trimmed oldest-first if over budget).
  4. Current assignment input (validated & truncated only with explicit `truncated: true` metadata).

---

## 4. Public API (`/api/v1/`), Company API Keys & Rate Limits

The Public API is Ledger Desk's **third door** (alongside Face 1 standalone AI Worker and Face 2 `/mcp` connector + MCP Apps). Every `/api/v1/` tool endpoint calls the **exact same single-definition tool layer** (`src/tools/index.ts`), tenant isolation checks (`src/auth/tenant.ts`), and role contract (`src/auth/roles.ts`) — zero duplicated rules.

### 4.1 API Key Security & Storage Rules
- **Owner-managed:** Only an authenticated company `owner` may create, name, list, and revoke company API keys (`POST /api/v1/api-keys`, `GET /api/v1/api-keys`, `DELETE /api/v1/api-keys/:keyId`).
- **Shown once, hashed at rest:** Key format `ld_live_<32+ random hex/base64url chars>`. The plaintext secret is returned **once** at creation and **never stored**. Only `key_prefix` (first 12 chars) and Web Crypto `SHA-256` hex digest (`key_hash`) are stored.
- **Isolated storage (`DEBT-07` non-regression):** API keys live in their own dedicated store (`api_keys` Neon table with Forced RLS + dedicated DO table locally) — **never** inside `AuthDoorDO`'s `_ba_snapshot` JSON row.
- **Instant revocation:** Revoked keys (`revoked_at IS NOT NULL`) are refused immediately with `401 Unauthorized`.
- **Cross-company isolation:** Company identity (`orgId`) comes strictly from the verified hashed key lookup (never from request headers, query params, or bodies; spoofed `x-org-id` / foreign workflow IDs return `403`).

### 4.2 Allowed API Scopes per Role

A key's `role` and `scopes` are checked in code on every request. A key may narrow a role's permissions, **never widen them**.

| Key Role | Allowed Scopes | Permitted Tools / Endpoints | Explicitly Forbidden |
| --- | --- | --- | --- |
| **`owner`** | `books:read`, `expenses:write`, `imports:write`, `closes:manage`, `keys:manage`, `webhooks:manage` | `query_monthly_close_summary`, `ask_books`, `list_open_questions`, `list_exceptions`, `review_open_questions`, `get_job_status`, `record_expense`, `start_close`, `record_owner_answer`, `halt_close`, imports, key/webhook management | **`close:approve` (`approve_or_reject_close`) — NEVER mintable or callable by an `owner` key (`SEC-02` parity)** |
| **`reviewer`** *(platform-verified ACCA `human:expert` only)* | `books:read`, `reviews:read`, `closes:halt` | `query_monthly_close_summary`, `ask_books`, `list_open_questions`, `list_exceptions`, `review_open_questions`, `get_job_status`, `halt_close` | `expenses:write`, `imports:write`, `close:start`, `close:owner_answer`, `keys:manage`, `webhooks:manage`, unattended `close:approve` without interactive signed-link verification |
| **`viewer`** | `books:read` | Read-only `query_monthly_close_summary`, `ask_books`, `get_job_status` *(with `OWNER_ONLY_CATEGORIES` — `owner_drawing_personal`, `cash_wages`, `staff_advances` — strictly redacted across every endpoint)* | All write tools, Suspense owner-only categories, close management, key/webhook management |

### 4.3 Per-Key Rate Limiting (`DEBT-15` Reusable Limiter)
- Default rate limit: **`60` requests / minute** per API key (configurable lower per key on creation, maximum `120` req/min).
- Exceeding the window returns **`429 Too Many Requests`** with `Retry-After`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining: 0`.

### 4.4 OpenAPI 3.1 Description
- Served at `GET /api/v1/openapi.json`, generated directly from the Zod 4 schemas of `SLICE_A_TOOL_DEFINITIONS` (`src/tools/index.ts`) and public API route schemas so the contract stays mechanically locked to the tool layer.

---

## 5. Outbound Webhooks (Signed, Queued, Retried & Idempotent)

- **Subscribable events:**
  1. **`close.ready`** — Monthly Close Pack has passed Rule 10 checks and `human:expert` sign-off and is ready for customer systems to pull via `/api/v1/`.
  2. **`close.blocked`** — Close workflow paused due to Rule 10 tie-out failure, ACCA rejection (`Needs Revision`), or coordinator stop switch.
  3. **`suspense.pending`** — One or more items entered `"Pending N Answer"` Suspense requiring owner clarification.
- **Signing (Web Crypto `HMAC-SHA256`):**
  - Each subscription receives a random 32-byte signing secret (`whsec_...`) returned once at creation.
  - Every delivery includes headers:
    - `X-LedgerDesk-Event-Id`: stable unique event ID (`evt_...`) for receiver idempotency
    - `X-LedgerDesk-Event`: event type (`close.ready` | `close.blocked` | `suspense.pending`)
    - `X-LedgerDesk-Timestamp`: Unix epoch seconds
    - `X-LedgerDesk-Signature`: `sha256=<hex(HMAC-SHA256(secret, "${timestamp}.${rawBody}"))>`
  - Payload contains **metadata and resource IDs only** (never raw PII, CNICs, phone numbers, or owner-only categories).
- **Async Queue Delivery & Idempotent Retries (`DEBT-09` / `DEBT-04` bridge):**
  - Events are persisted in `outbound_webhook_deliveries` (unique `(subscription_id, event_id)`) and queued on `EVENTS_QUEUE` (never blocking HTTP tool responses).
  - Non-2xx / network failures invoke `msg.retry()` (exponential backoff up to `5` attempts) instead of silently calling `msg.ack()`.
  - Retried deliveries carry the **identical** `X-LedgerDesk-Event-Id` so idempotent consumers never act on the same event twice.

---

## 6. Deferred Debt Boundaries & Honest Freeze Status

- **Deferred per locked Step 28 triggers:** `DEBT-03` (Hyperdrive / unified `NativeNeon*` Worker cutover — hard pre-prod blocker before Shop #1), `DEBT-07` (Neon Better Auth off `AuthDoorDO` — hard pre-multi-shop blocker), and `SEC-15` (Cron active-org registry — Sprint 3).
- **Non-regression Step 29 bridges enforced now:** Standalone modules (`src/platform/`, `src/router/`, `src/api/`, `src/webhooks/outbound.ts`), separate API-key store outside `_ba_snapshot`, shared Neon helper reusing `src/dsor/pg-ssl.ts`, reusable per-key rate limiter (`DEBT-15`), Queue-backed async outbound webhooks (`DEBT-09`/`DEBT-04`), and Forced-RLS + composite `(org_id, ...)` indexes in `008_step29_worker_platform.sql`.
- **Live open-weight trial (`SUBMITTING.md` §4):** Under our active `$0.00` zero-live-LLM freeze, Step 29 builds the full AI Gateway router, Workers AI provider adapter, and runnable Promptfoo golden + held-out trial harness (`venture/docs/model-trial.md`), while leaving the **live open-weight model run** honestly `[ ] pending` until the freeze lifts.
