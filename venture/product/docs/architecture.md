# Architecture — Ledger Desk (`venture/product/docs/architecture.md`)

**Date:** `2026-12-22`  
**Chosen MVP Slice:** **Slice A — Monthly Cash-Basis Close Pack** (plus `record_expense` and `ask_books` on the same core)  
**Foundation:** Pi Durable + Cloudflare Durable Objects (`gemini-3.5-flash-lite` economy default; [`../../docs/foundation-memo.md`](../../docs/foundation-memo.md))  
**Reference Guide:** [`../../../docs/universal-ai-application.md`](../../../docs/universal-ai-application.md)

---

## 1. Founder's Original Boxes-and-Arrows Sketch

*(Preserved as sketched by the founder before completion; four architectural fixes approved on `2026-12-22` are applied in Sections 2–5 below.)*

```text
[Channels]
AI Apps (Claude / ChatGPT via MCP)   |   Owner WhatsApp / Web Link (Approvals & Intake)
                  \                                       /
                   v                                     v
[Two Faces]
Face 1: Standalone AI Worker          |   Face 2: MCP Connector + MCP App Screen
(Pi Durable + Cloudflare Workflows)   |   (record_expense & ask_books inside AI apps)
                    \                                     /
                     v                                   v
[Shared Core]
Typed Tools (query_monthly_close_summary, record_expense, ask_books)
Skills & Role Contract (KSoR cash-basis rules + ACCA human:expert sign-off gate)
Memory (per-shop durable session state in SQLite DO)
3 Records: KSoR (accounting rules) | SSoR (active ledger & close packs) | DSoR port + adapters (redacted docs/receipts)
                                       |
                                       v
[Trust Layer]
Better Auth | Tenant Module + Neon Forced RLS | Audit Log | Privacy & Paid-Tier/Redaction Gate | Evals (Promptfoo)
                                       |
                                       v
[Accounts & Infrastructure I Own]
Cloudflare (Workers, DO, Workflows) | Neon (Postgres, dev + prod later) | Paid-Tier Gemini API / AI Gateway | Stripe (later)
```

### Approved Architectural Corrections Applied Below (`2026-12-22`)
1. **Corrected SSoR vs. DSoR boundary:** **SSoR (`tracks`)** holds append-only case files per monthly close matter (`matters` + `case_records` in Neon — episodes, claims with server-assigned origins, and pre-action decisions; never authorizes actions). **DSoR (`acts`)** is the governed door (`src/dsor/`) to the customer's **active ledger / books** (accounts, transactions, entries, periods, close packs, and receipts/documents in R2) with swappable adapters (`native-neon` for MVP, `fake` for tests, QBO/Xero in Step 45).
2. **Memory rail:** Per-shop DO SQLite session state & preferences **remember and point where to look, but never decide** (KSoR wins over memory on rules; DSoR wins over memory on current book facts).
3. **Complete Face 2 scope:** Added MCP App ACCA review/approval screen (`slice`, Step 22) and MCP Tasks/Events for long-running closes (`slice`, Step 23) plus generative UI / Skills over MCP / plugin (`later`, Steps 38–40), so no rule lives in one face and no customer record lives only inside a chat.
4. **Complete owned infrastructure & accounts:** Added **Cloudflare R2** (`org:<orgId>:...` receipt photos & Close Pack PDFs, `slice`, Step 18), **Cloudflare Queues + Cron Triggers** (`later`, Step 29), **OpenAI Privacy Filter Container** (`later`, Step 31), **Workers AI + Neon `pgvector`** (`later`, Step 32), and **external customer systems (QuickBooks / Xero)** reached strictly behind `src/dsor/` (`later`, Step 45).

---

## 2. Four-Layer Universal AI Application Mapping

Everything **above the ownership line** (the Claude/ChatGPT chat UI, host model, and directory) belongs to the host AI apps. Everything **below the ownership line** lives in one codebase (`venture/product/`), deploys as one Cloudflare Worker, and runs on accounts Ledger Desk owns.

| Layer | Component in Ledger Desk | Slice / Later | Built In |
| --- | --- | :---: | --- |
| **Channels** *(above line: AI hosts)* | Claude and ChatGPT via standard MCP & MCP Apps | **slice** | Steps 21, 22, 23 |
| **Channels** *(below line: owned)* | Owner WhatsApp (Cloud API) for intake, `record_expense`, and `"Pending N Answer"` check-ins; signed web links for owner confirmations & ACCA sign-off | **slice** | Step 20 |
| **Channels** *(owned / distribution)* | Public API (`/api/v1/` with hashed company keys & webhooks), Cron schedules, Claude/ChatGPT directories & incumbent marketplaces | **later** | Steps 29, 40, 41 |
| **Layer 1: Face 1 (Standalone AI Worker)** | Pi Durable harness (`1` Cloudflare Durable Object per conversation, `onWake` alarm hibernation at `$0` idle) + Cloudflare Workflow for the fixed monthly close process | **slice** | Steps 18, 19 |
| **Layer 1: Face 1** | Cloudflare Queues, Cron Triggers, self-improving worker loop & release evals | **later** | Steps 29, 43, 44 |
| **Layer 1: Face 2 (MCP Server & Apps)** | Stateless `createMcpHandler` at `/mcp` (`@modelcontextprotocol/server` v2) exposing shared tools (`query_monthly_close_summary`, `record_expense`, `ask_books`, close status), React MCP App review screen (`@modelcontextprotocol/ext-apps`), and long-running close Tasks/Events + sealed confirmations | **slice** | Steps 21, 22, 23 |
| **Layer 1: Face 2** | Cross-client CI evals (Claude & ChatGPT), generative UI charts/dashboards, Skills over MCP & plugin packaging | **later** | Steps 34, 38, 39, 40 |
| **Layer 2: Product Core** | Shared typed Zod 4 tool layer (`src/tools/`), Agent Skills (`venture/skills/`), Role Contract + mandatory ACCA `human:expert` veto, Memory (DO SQLite — remembers only, never decides), and the **three governed records** (KSoR, SSoR, DSoR — detailed in Section 4) | **slice** | Steps 4, 8, 17, 18, 19, 20 |
| **Layer 2: Product Core** | Cloudflare AI Gateway model router (`gemini-3.5-flash-lite` default + task routing), semantic search (`pgvector` + `bge-m3`), Stripe paid-plan check on every call, external QBO/Xero DSoR adapters | **later** | Steps 29, 32, 37, 45 |
| **Layer 3: Trust** | Better Auth (`organization()` plugin + MCP OAuth PKCE), tenant module (`orgId` + role from verified auth + DB re-check only, never tool input/model output), Neon Forced RLS (`NOBYPASSRLS`), pre-user security review, Vitest Workers-pool tests (recorded answers, `0` live keys), Promptfoo evals, Paid-Tier / external redaction gate before any real client data touches an LLM | **slice** | Steps 16, 20, 24 |
| **Layer 3: Trust** | Cross-tenant CI suite across every store & adapter, OpenAI Privacy Filter in a Cloudflare Container, immutable audit log + OpenTelemetry traces | **later** | Steps 30, 31, 33, 34, 35 |
| **Layer 4: Data & Infra (Owned Accounts)** | **Cloudflare** (Workers, Durable Objects, Workflows, R2 bucket keyed `org:<orgId>:...`), **Neon** (Postgres `dev` + `production` branches via Hyperdrive + `pg`), **Google AI / AI Gateway** (Paid Tier `gemini-3.5-flash-lite`, `Used to improve our products: No`) *(cloud deploys gated by Step 15 Triggers 3–4)* | **slice** | Steps 16, 18, 19, 20 |
| **Layer 4: Data & Infra** | Cloudflare Queues, Cron Triggers, Containers, Workers AI, Neon `pgvector`, **Stripe** (billing), customer external systems (QBO/Xero) reached strictly behind `src/dsor/` | **later** | Steps 29, 31, 32, 37, 45 |

---

## 3. Mapping Onto the Book's Six Layers, Six Verbs

| Book Layer | Verb | Ledger Desk Implementation | Slice / Later | Step(s) |
| --- | --- | --- | :---: | --- |
| **Channels** | **connect** | Owner WhatsApp, signed approval links, Claude & ChatGPT via MCP *(Public API, schedules, directories later)* | slice / later | 20, 21 / 29, 40 |
| **Runtime** | **executes** | Face 1 (Pi Durable DO + Cloudflare Workflows) and Face 2 (stateless `/mcp` server) running on one Cloudflare Worker via AI Gateway | slice | 18, 19, 21, 29 |
| **Memory** | **remembers** | Per-shop DO SQLite session state & preferences; points the worker where to look and **never decides** rules or book facts | slice / later | 18 / 43 |
| **KSoR** | **knows** | Expert-approved rules in `venture/ksor/knowledge/rules/` (Rules 01–20, all `stable`, `human:expert` approved); cited by doc + version or worker abstains | slice / later | 8, 18 / 32, 43, 45 |
| **SSoR** | **tracks** | Append-only `matters` + `case_records` in Neon (one case file per shop-month close with server-assigned origins & decisions before acting) | slice / later | 19 / 33, 43 |
| **DSoR** | **acts** | Governed door port `src/dsor/` for all reads/writes to the customer's books & receipts, with swappable adapters (`native-neon`, `fake`, QBO/Xero later) | slice / later | 17, 18, 20 / 30, 33, 45 |

---

## 4. The Three Governed Records in Slice A

### 1. KSoR — Approved Knowledge (`knows`)
- **Location & governance:** `venture/ksor/knowledge/rules/` (`ksor build` lockfile `venture/ksor/build.lock.json`, `drafts: "hidden"`, `owner: human:expert`). Claude/Codex never approves a rule.
- **Rules active in Slice A (all `status: stable`, `human:expert` approved):**
  - Core cash-basis & close rules: **Rule 01** (cash-basis timing), **Rule 05** (Owner Drawings vs. business expenses), **Rule 06** (mixed receipts, 2 follow-ups, 1-month Suspense cap, mandatory Exception Summary disclosure), **Rule 07** (missing-receipt petty-cash tolerance: `< Rs. 1,000`/item + owner note, `≤ ~Rs. 5,000`/month; above → Suspense), **Rule 08** (customer refunds to *Sales Returns & Refunds*), **Rule 09** (till/bank/wallet internal transfers excluded from sales/expenses), **Rule 10** (five mandatory month-end tie-out & sign-off checks incl. continuity & `min(Rs. 50,000, 5% expenses)` materiality gate), **Rule 11** (till over/short `> Rs. 500`/day or `> Rs. 2,000`/month), **Rule 14** (paid cash staff wages & staff advances), **Rule 20** (bank charges, loans, and BC payments always flagged, never auto-posted).
  - Boundary / memo / later-channel rules referenced for scope refusal or memos: **Rules 02–03** (POS/COD — deferred until real pilot channel demand), **Rules 04, 12, 13, 15–19** (closing stock/damaged stock/prepayment/tax-adviser memos & explicit non-certification boundaries).
- **Slice vs. Later:** Admitted rules loaded directly into worker/controls in Step 18 (**slice**); indexed into read-only `knowledge_passages` (`pgvector`) with citations/abstention in Step 32 (**later**); observed procedures proposed only as expert-reviewed drafts in Step 43 (**later**).

### 2. SSoR — Append-Only Case Files (`tracks`)
- **What one case file holds (1 matter = 1 shop's monthly close, e.g. `orgId + 2026-11`):**
  - Stored in Neon `matters` and append-only `case_records` under Forced RLS (Step 19, **slice**).
  - Records **episodes** (intake received, dedup run, tie-out checks, owner check-in sent, ACCA review requested, rejection/revision cycle), **claims** with server-assigned origins (`observed` from statement/receipt, `confirmed` by owner/ACCA signed action, `reported` from WhatsApp message, `inferred` by AI worker), and **decisions** logged *before* any action with the exact KSoR document versions relied on and DSoR evidence IDs by reference (never retyped).
  - Corrections append superseding rows (nothing edited or deleted). **The case file never authorizes a DSoR action** — it lets a crashed worker resume and lets the ACCA reviewer or auditor replay the entire close.

### 3. DSoR — The Governed Door (`acts`)
- **Port location:** `venture/product/src/dsor/` (tools in `src/tools/` never query Neon or external vendor APIs directly).
- **Door operations for Slice A (1-to-1 with [`../spec.md`](../spec.md) tools):**
  - `start_close` / `import_statement_batch` (initializes the monthly close episode in SSoR, ingests complete monthly bank/wallet + cash/notebook batch, enforces Rule 10 continuity & deterministic dedup)
  - `record_expense` (writes cash/wallet expense draft/entry with Rule 07 petty-cash tolerance check + links R2 receipt evidence key under `org:<orgId>:...`)
  - `record_owner_answer` / `resolve_suspense_item` (logs owner response as an append-only SSoR claim before updating DSoR classification; forbids deletion/hiding)
  - `prepare_close_pack` (computes deterministic exact-PKR totals & runs Rule 10 five-check gate; blocks release if any check fails)
  - `approve_or_reject_close` (records `human:expert` sign-off or `Needs Revision` veto; neither the agent nor the shop owner may self-approve)
  - `query_books` (powers `query_monthly_close_summary` and `ask_books` with exact-PKR totals, KSoR rule citations, `"Pending N Answer"` status, and `asOfDate`)
- **Mandatory DSoR Section 21 pipeline (every command, in order):**
  1. **Identity & Tenant:** Extract verified user + `orgId` strictly from Better Auth token / signed-link binding (never tool input or model output).
  2. **Authority & Permission:** Re-check active role (`owner`, `staff`, `reviewer:expert`) in Neon; deny by default.
  3. **Idempotency Claim:** Claim `requestId` atomically (`api.memo()` + DB uniqueness) before mutating or messaging.
  4. **Fresh State Read:** Read current period/balance/Suspense state live through the active adapter.
  5. **KSoR Controls:** Evaluate compiled deterministic controls (exact PKR minor units/decimals, Rules 05–11, 14, 20; no floating-point money), citing KSoR doc + version.
  6. **Decision Logged Before Answer:** Write allow, require-approval, or refusal decision to append-only audit before returning.
  7. **Proposal / Approval Re-Check:** Wait for `human:expert` or owner approval where required; re-check authority at execution.
  8. **Intent & Evidence:** Write intent record *before* any external side effect (WhatsApp send, PDF release, future QBO write); on timeout/ambiguity return **`OUTCOME_UNKNOWN`** and reconcile — never blindly retry.
- **Adapters (swappable per company via settings, held to one contract test suite):**
  - **Slice (Step 18):** `native-neon` (Ledger Desk's own Neon Postgres ledger tables under Forced RLS + Cloudflare R2 receipt/PDF objects) and `fake` (deterministic in-memory synthetic adapter for Vitest Workers-pool tests).
  - **Later (Step 45 — UAE/UK expansion):** External adapters for **QuickBooks Online**, **Xero**, and **Zoho Books** (per-company OAuth tokens looked up strictly by verified `orgId`, verified by the cross-tenant test suite).

---

## 5. Non-Negotiable Architecture Invariants

- **Zero rule duplication across faces:** Every accounting rule lives in `venture/ksor/` (and compiled controls inside `src/dsor/`), never copied into an MCP prompt or WhatsApp handler alone.
- **Zero records trapped inside a host chat:** Every expense, owner answer, approval, and close pack lives in Neon / R2 behind `src/dsor/` and `matters`/`case_records`.
- **Every call passes Layer 3 Trust:** No HTTP route, WhatsApp webhook, signed link, or `/mcp` call reaches a tool without verified identity, DB-rechecked role, and tenant scoping.
- **Privacy & Paid-Tier gate:** Real customer data never touches a Free-Tier LLM key; Paid Tier (`Used to improve our products: No`) or external consistent-placeholder redaction is required before running `PILOT-01`+ data through any model.

---

## 6. External DSoR Mirror Rule, 24-Hour Staleness Limit & Intuit Review Schedule (`Step 45`, `2026-12-30`)

When a company switches its DSoR adapter in company settings from `native-neon` to an external accounting system (`qbo` — QuickBooks Online, implemented in `src/dsor/adapters/qbo.ts` with zero changes to `src/tools/`):

1. **Vendor Records Are the Source of Truth (Read Live Before Every Write):**
   - Customer ledger records live inside the customer's QuickBooks Online company (`realmId`).
   - Because the customer's accountant may edit QuickBooks directly outside Ledger Desk, `QboLedgerAdapter` **re-reads live entries before every write**, passes a per-request idempotency key (`requestid`), respects Intuit's `500` requests/minute rate limit, and treats any timeout as **`OUTCOME_UNKNOWN`** (DSoR Section 25: never retried blindly; reconciled by `requestid` lookup; unresolved outcomes escalated to a person, never the agent).
   - Isolation without Postgres RLS rests on per-company AES-256-GCM encrypted OAuth tokens stored under `org:<orgId>:qbo` (`external_adapter_tokens`, Forced RLS + `orgId` bound as AAD) and verified against the company's connected `realmId` on every external call (`assertQboRealmMatchesCompany`).
2. **What Ledger Desk Mirrors in Neon (and What It Never Mirrors):**
   - **Kept in Neon:**
     1. Append-only **audit log** of every DSoR decision, refusal, intent, and reconciliation (`dsor_audit_decisions`, `dsor_intents`, `security_audit_logs`);
     2. **Search embeddings** (`passages`) used by Step 32 semantic search, paired with `external_mirror_sync_state` (`source_id`, `last_synced_at`, `sync_source`, `mirrored_record_count`);
     3. Anonymized, synthetic **golden-set and edge-case fixtures** (`test/edge-cases/`).
   - **Never treated as authoritative ledger truth in Neon:** live QBO balances, un-synced account edits, or raw OAuth tokens in logs/tool inputs.
3. **Refresh Cadence & Split Staleness Limits (`1h` Active Close / `24h` Off-Close — Phase 3 Q3 Option C):**
   - The mirror refreshes from vendor change notifications (**QuickBooks webhooks / Change Data Capture feed**) plus a **nightly sync job** (`nightly_sync`).
   - **Off-close (`activeClose: false`):** Any mirrored data older than **`24 hours`** (`MIRROR_STALENESS_LIMIT_HOURS = 24`) — or never synced — is flagged **`stale: true`**.
   - **Active close (`activeClose: true`):** During month-end close week (when external accountants edit QBO frequently) and on every accountant close-pack export (`GET /api/v1/integrations/accountant/close-packs/:month`), the staleness threshold tightens to **`1 hour`** (`MIRROR_ACTIVE_CLOSE_STALENESS_LIMIT_HOURS = 1`) so a dropped QBO webhook never answers silently from yesterday's mirror.
   - `mirrorFreshness` (`stale`, `activeClose`, `limitHours`, `lastSyncedAt`, `warning`) is surfaced directly on `GET /api/v1/dsor/mirror/status`, `POST /api/v1/search`, and `GET /api/v1/integrations/accountant/close-packs/:month` for `qbo` companies.
4. **CI vs. Live Intuit Sandbox & Production/Marketplace Review Schedule:**
   - **Blocking push/PR CI (`$0.00`):** Runs `DSOR-PIPE-01..DSOR-ADAPTER-10` and cross-tenant tests against the deterministic local QBO Sandbox simulator (`DeterministicQboSandboxTransport`) so CI stays fast and free.
   - **Nightly / manual real Intuit Sandbox job (`.github/workflows/qbo-sandbox-nightly.yml`):** Secret-guarded (`QBO_SANDBOX_*`) so it never hits network/rate limits on push and skips cleanly while the Step 15 deploy freeze is active.
   - **Intuit Production Access & QuickBooks App Store Review Target Start Date:** Intuit production app approval and QuickBooks Marketplace review typically require 3–6 weeks; Ledger Desk's target start date is **within 5 business days of lifting the Step 15 deploy freeze (planned target window: `2027-01-15`)**, immediately after the first live Intuit Developer Sandbox contract run passes green.
