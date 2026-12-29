# ChatGPT Apps Directory — Privacy Policy & Data-Use Disclosure (`venture/docs/listing/chatgpt/privacy-and-data-use.md`)

**Last Updated:** `2026-12-29`  
**Source Register:** [`venture/docs/security/subprocessors.md`](../../security/subprocessors.md) (`2026-12-29`), [`venture/docs/security/security-page.md`](../../security/security-page.md), [`venture/docs/privacy-notice.md`](../../privacy-notice.md), and [`venture/docs/terms.md`](../../terms.md)

---

## 1. Plain-English Trust Commitments (Publishable Copy)

1. **Never shared with FBR, competitors, or other shops:** Your daily cash sales, supplier prices, receipts, and Monthly Close Packs belong exclusively to your company. Every database table enforces PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY` (`NOBYPASSRLS` role `ledger_desk_app`), receipts stay under tenant-prefixed R2 keys (`org:<orgId>:...`), and Durable Objects partition strictly per company. We never sell your data and never share it with tax authorities, competitors, or advertising networks unless compelled by a binding legal order.
2. **You always own your books — never held hostage:** Read-only access to prior books and 90-day post-cancellation exports stay open even if you pause, cancel, or dispute an invoice. We never delete customer records as payment leverage, and verified immediate deletion completes within 7 business days of a written owner request.
3. **Zero AI model training on your books:** Customer financial text is processed strictly under **Paid-Tier / Commercial AI API terms where providers do NOT train on inputs or outputs** (Google Gemini Paid Tier primary; optional Anthropic commercial API fallback). Free-tier keys are strictly forbidden on customer data, and all ledger math executes deterministically in server-side TypeScript code.
4. **Honest security & privacy limits:**
   - **Compliance status:** Ledger Desk is **not currently SOC 2 certified** (nor ISO 27001 / HIPAA certified); controls are verified automatically in CI and documented openly in our security pack.
   - **Measured Privacy Filter:** Before customer text leaves our infrastructure for model calls, logs, MCP outputs, or embeddings, Ledger Desk runs a self-hosted **OpenAI Privacy Filter** (`openai/privacy-filter` q4 ONNX, Apache 2.0) paired with deterministic Pakistani format rules offline on our own container (`0` outbound calls to OpenAI). It is a **measured defense-in-depth pseudonymization layer** (`90.7%` precision / `85.0%` recall on our synthetic eval set) — never claimed to be anonymization or a 100% guarantee.

---

## 2. Data Collected & Purpose

Ledger Desk accesses only the workspace records belonging to the authenticated organization (`orgId` derived strictly from Better Auth OAuth 2.1 + PKCE and live DB membership re-check):
- **Identity & access control:** Name, email, PBKDF2-SHA256 hashed password, organization role (`owner`, `reviewer`, `viewer`), and per-company `connector_access_policies`.
- **Bookkeeping & close evidence:** Cash/bank/wallet statement entries, receipt images/PDFs (`<= 5 MB`, active-content validated), owner confirmations on unclear items, ACCA sign-off records, and Monthly Close Pack PDFs.
- **Zero-PII operational telemetry:** Correlation IDs, tool names, roles, durations, and pass/fail status only. Never logs rupee amounts, supplier notes, or free-text answers in operational logs or queues.

---

## 3. Subprocessors & AI Model Providers (Exact Alignment With `subprocessors.md`)

| Subprocessor | Function | Data Scope & Privacy Terms |
| --- | --- | --- |
| **Google LLC (Google Gemini Paid Tier API)** | **Primary AI model provider** (`gemini-3.5-flash-lite` via Cloudflare AI Gateway) | Receives **privacy-filter-masked** narrations/questions only under **Paid-Tier API terms (`Used to improve our products: No`)**. Free-tier API keys are strictly prohibited on customer data. |
| **Anthropic, PBC (Anthropic Commercial API)** | **Optional fallback AI model provider** via Cloudflare AI Gateway | Receives **privacy-filter-masked** prompts only when configured in model routing; commercial zero-training-by-default terms apply. |
| **Cloudflare, Inc.** | Edge compute (Workers, Durable Objects, Workflows, Queues), R2 object storage (`org:<orgId>:...`), Hyperdrive, AI Gateway (`0`-day payload logging, `cf-aig-skip-cache: true`), Workers AI (`@cf/baai/bge-m3` embeddings on masked text), and self-hosted Privacy Filter Container (`standard-1`) | Transient HTTP/MCP traffic, tenant-scoped R2 files, Durable Object state, and offline privacy-filter container execution. |
| **Neon, Inc.** | Managed serverless PostgreSQL (`pgvector`, Forced RLS under `ledger_desk_app` `NOBYPASSRLS`) | Customer ledger rows, case files, audit decisions, Better Auth records, `security_audit_logs`, and 14-day `privacy_placeholder_mappings`. |
| **Stripe, Inc.** *(active in architecture; local sandbox verified)* | Off-platform B2B service invoicing, credit notes, and card checkout at `/billing/pay` | Billing contact, invoice amounts, and payment status only (zero card numbers stored by Ledger Desk; zero customer ledger rows sent to Stripe). |
| **Meta Platforms, Inc.** | WhatsApp Business Cloud API (standalone channel only) | Messages and receipt media exchanged only by explicitly linked WhatsApp shop owners. |

### OpenAI Relationship Clarification
- **ChatGPT as customer's chosen host:** When a user invokes Ledger Desk inside ChatGPT, tool inputs/outputs in that conversation are governed by the user's own agreement with OpenAI. Ledger Desk minimizes and masks personal fields returned in MCP tool outputs (`FLOW-11`) and marks record text as untrusted data.
- **Self-hosted Apache-2.0 Privacy Filter (`openai/privacy-filter` q4 ONNX):** Runs completely offline inside Ledger Desk's own container (`PRIVACY_FILTER_OFFLINE=true`, `0` outbound calls to OpenAI). OpenAI is **not** a Ledger Desk subprocessor for this filter, and Ledger Desk is **not** using OpenAI's API as a production LLM subprocessor.

---

## 4. Private Caching, Retention & Deletion

- **Private caching:** Every caller-dependent `/mcp` call sets `Cache-Control: private, no-store` and `Vary: Authorization, Origin`.
- **Retention schedule:** Privacy placeholder mappings & unfinished review drafts purge after **14 days**; metadata-only operational logs purge after **90 days**; cancelled customers receive a **90-day** export grace period (or immediate verified deletion within 7 business days upon written owner request); anonymized append-only statutory/audit logs retain for **6 years** (Pakistan ITO 2001 s.174 baseline).
- **External copy boundary:** Copies inside the user's own ChatGPT conversation history or Meta WhatsApp servers are outside Ledger Desk's deletion API.

---

## Internal Pre-Submission Release Gate (Do Not Paste Into Portal)

> **STOP — Internal Checklist Only (Strip This Section Before Live Submission):**
> Do **not** paste this internal block into `platform.openai.com/apps-manage`. Before lifting the Step 15 deploy freeze and submitting live, the founder must clear all three gates tracked in [`rules-checklist.md`](rules-checklist.md) and [`framework-review.md`](../../security/framework-review.md):
> 1. Complete qualified lawyer review of [`privacy-notice.md`](../../privacy-notice.md) and [`terms.md`](../../terms.md).
> 2. Execute commercial vendor DPAs and enable Paid-Tier API billing (`REM-01`) plus live/test Stripe mode.
> 3. Host finalized Privacy Policy (`https://ledger-desk-prod.workers.dev/privacy`) and Terms (`https://ledger-desk-prod.workers.dev/terms`) publicly over HTTPS before submitting.
