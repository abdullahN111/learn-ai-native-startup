# Public API & Integrations (`venture/docs/product/api-and-integrations.md`)

**Verified Against Code:** [`src/api/openapi.ts`](../../product/src/api/openapi.ts) · [`src/api/api-keys.ts`](../../product/src/api/api-keys.ts) · [`src/api/public-api.ts`](../../product/src/api/public-api.ts) · [`src/webhooks/outbound.ts`](../../product/src/webhooks/outbound.ts) · [`src/dsor/adapters/qbo.ts`](../../product/src/dsor/adapters/qbo.ts)

Ledger Desk's Public HTTP API (`/api/v1/*`) is the third door onto the exact same Zod 4 tool layer, DSoR governed pipeline, Forced-RLS database, and role contract used by the standalone Worker and `/mcp`.

---

## 1. Authentication, Scoped API Keys & Rate Limiting

- **OpenAPI 3.1 Spec:** Generated mechanically from live Zod 4 schemas at **`GET /api/v1/openapi.json`**.
- **Session Auth:** Authenticated browser / SSO sessions via Better Auth cookies (`/api/auth/*`).
- **Company-Scoped API Keys (`/api/v1/api-keys`, `owner` only):**
  - Bearer format: `Authorization: Bearer ld_live_<key>`.
  - Shown **once** at creation; stored strictly as a **SHA-256 hex digest** in Neon (`api_keys`, Forced RLS) and `ApiKeyDirectoryDO`.
  - **Hard Security Rule:** API keys are scoped to least-privilege actions and can **never** mint `close:approve` (ACCA close sign-off always requires an interactive, platform-verified `SEC-02` human session + signed approval link).
  - **Tenant-Keyed Rate Limiting:** Per-minute rate limits (`org:<orgId>:apikey:<keyId>`) return standard rate-limit headers and prevent noisy-neighbor impact.

---

## 2. Core Public Endpoints

| Endpoint | Role | Purpose |
| --- | :---: | --- |
| `GET /api/v1/me` | Any member | Returns verified `userId`, `orgId`, and live DB `role` |
| `POST /api/v1/imports/records` | `owner` | Governed idempotent batch import of monthly statements & Chart of Accounts (atomic fail-closed validation) |
| `POST /api/v1/expenses` | `owner` | Record expense + optional receipt attachment (`jpeg`/`png`/`webp`/`pdf`, max `5 MB`) |
| `POST /api/v1/books/ask` | Any member | Typed, exact-PKR financial Q&A (`viewer` redacts wages/advances/drawings) |
| `POST /api/v1/closes/start` | `owner` | Kick off durable `MonthlyCloseWorkflow` (`company:<orgId>:close:<yyyy-mm>`) |
| `POST /api/v1/search` | Any member | Hybrid keyword + `pgvector` search over company docs & read-only admitted KSoR rules |
| `POST /api/v1/coordinator/stop` | `owner` / `reviewer` | Immediately engage or release the company's emergency stop switch |
| `GET /api/v1/security/audit-log` | `owner` | Side-by-side append-only `securityEvents` + `dsorDecisions` |
| `GET`/`POST /api/v1/security/access-reviews` | `owner` | Monthly access review inspection & confirmation |
| `GET /api/v1/integrations/accountant/close-packs/:month` | `owner` / `reviewer` | Exact-PKR Monthly Close Pack export for accounting practices (incl. QBO `mirrorFreshness` when on `qbo`) |
| `GET /status` & `GET /api/v1/status.json` | Public | Live component health (zero PII) |

---

## 3. Outbound Webhooks & Accounting-Practice Integration (`close.ready_to_sign`)

Accounting practices managing 20–50 SMEs integrate directly into their month-end review queue without polling:
- **Subscription Management:** `owner` registers `https://` endpoints via `/api/v1/webhooks` (`008_step29_worker_platform.sql` enforces `https://` at the DB layer and stores webhook signing secrets hashed).
- **Signed Delivery (`HMAC-SHA256`):** Every event (including **`close.ready_to_sign`**) is persisted in transactional `outbox_events`, delivered asynchronously through `EVENTS_QUEUE` with accept-once dedup (`processed_events`), and signed with the company's per-subscription HMAC-SHA256 secret.
- **Metadata-Only Payloads:** Webhook payloads carry `orgId`, `month`, `correlationId`, and pack readiness status — **zero raw PII or customer bank narratives** — prompting the practice's system to fetch the authenticated export from `GET /api/v1/integrations/accountant/close-packs/:month`.

---

## 4. Per-Company Connectors & External DSoR Adapters (`native-neon` vs. `qbo`)

All tools interact with customer books strictly through our DSoR port (`src/dsor/`), never calling vendor APIs directly:
- **Per-Company Inbound Connectors (`/api/v1/connectors`):** Each company holds its own bank/wallet feed secret in `company_connectors` (Forced RLS) — zero shared global webhook secrets across companies.
- **QuickBooks Online External DSoR Adapter (`src/dsor/adapters/qbo.ts`):**
  - Chosen per company via `companies.adapter_kind = 'qbo'` (UAE/UK expansion path) while Ledger Desk's own operational/audit/case-file records remain in Neon.
  - Per-company OAuth tokens encrypted with **AES-256-GCM** bound to `org_id` AAD (`storage_key = org:<orgId>:qbo`, migration `017`), `realmId` verified on every call, live re-read before writes, and DSoR Section 25 `OUTCOME_UNKNOWN` reconciliation (never blindly retried).
  - **Mirror Freshness Guard:** Surfacing split **`1-hour` active-close / `24-hour` off-close** mirror staleness flags directly on `/api/v1/search` and accountant close-pack exports so no one closes on stale yesterday data.
  - *(Pre-launch status: verified in CI against our deterministic local QBO sandbox harness; live Intuit Developer Sandbox OAuth & Intuit App Store review await lifting the deploy freeze.)*
