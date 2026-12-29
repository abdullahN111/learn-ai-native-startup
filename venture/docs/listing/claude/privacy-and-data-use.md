# Claude Connectors Directory — Privacy & Data-Use Statement (`venture/docs/listing/claude/privacy-and-data-use.md`)

**Last Updated:** `2026-12-29`  
**Source Register:** [`venture/docs/security/subprocessors.md`](../../security/subprocessors.md) (`2026-12-29`), [`venture/docs/security/security-page.md`](../../security/security-page.md), and [`venture/docs/privacy-notice.md`](../../privacy-notice.md)

---

## 1. Plain-English Trust Commitments (Publishable Copy)

1. **Never shared with FBR, competitors, or other shops:** Your daily cash sales, supplier prices, receipts, and close packs belong strictly to your business. Database-level per-company walls (PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY` under a restricted `NOBYPASSRLS` application role), tenant-prefixed R2 object storage (`org:<orgId>:...`), and per-company Durable Objects make cross-company reads impossible. We never sell your data and never share it with tax authorities, competitors, or advertising networks unless compelled by a binding legal order.
2. **You always own your books — never held hostage:** Read-only access to your prior books and statutory data exports remain open even if you pause, cancel, or have an overdue/disputed invoice. Departing customers keep a **90-day** post-cancellation export window (or immediate verified deletion within 7 business days upon written owner request).
3. **Zero AI model training on your books:** Ledger Desk processes customer financial text strictly under **Paid-Tier / Commercial AI API terms where providers do NOT train on inputs or outputs** (Google Gemini Paid Tier primary; optional Anthropic commercial API fallback). Free-tier AI keys are strictly forbidden on customer data, and every accounting sum executes in deterministic server-side code.
4. **Honest security & privacy limits:**
   - **Compliance status:** Ledger Desk is **not currently SOC 2 certified** (nor ISO 27001 / HIPAA certified); our security controls are tested continuously in CI and documented openly in our Trust & Security documentation.
   - **Measured Privacy Filter:** Before customer text leaves our infrastructure for model calls, logs, MCP responses, or embeddings, Ledger Desk runs a self-hosted **OpenAI Privacy Filter** (`openai/privacy-filter` q4 ONNX, Apache 2.0) paired with deterministic Pakistani format rules (CNICs, mobile numbers, IBANs, emails) entirely offline on our own container (`0` outbound calls to OpenAI). It is a **measured defense-in-depth pseudonymization control** (`90.7%` precision / `85.0%` recall on our synthetic eval set) — never claimed to be anonymization or a 100% guarantee.

---

## 2. What Customer Data Ledger Desk Processes

When a user connects Ledger Desk in Claude via OAuth 2.1 + PKCE, Ledger Desk processes only the records required for cash-basis monthly bookkeeping and close packs:
- **Account & access metadata:** User name, email, hashed password (100,000-iteration PBKDF2-SHA256), organization membership, role (`owner`, `reviewer`, `viewer`), and per-company `connector_access_policies`.
- **Financial & close records:** Cash/bank/wallet statement rows, receipt photos/PDFs (max 5 MB, validated for active content), owner confirmations on unclear items, ACCA review decisions, and reconciled Monthly Close Packs.
- **Metadata-only operational logs:** Correlation IDs, tool names, roles, timestamps, and outcomes — **zero PII, zero supplier notes, and zero rupee amounts** are written to operational logs or event queues.

We do **not** ask for bank login passwords, live banking credentials, or national ID numbers (CNICs).

---

## 3. Subprocessors & AI Model Providers (Explicit Processor Disclosure)

Every company that processes customer data on Ledger Desk's behalf matches [`venture/docs/security/subprocessors.md`](../../security/subprocessors.md) (`2026-12-29`):

| Processor | Role | Data Seen & Zero-Training / Privacy Commitment |
| --- | --- | --- |
| **Google LLC (Google Gemini Paid Tier API)** | **Primary AI model provider** (`gemini-3.5-flash-lite` default via Cloudflare AI Gateway) | Receives **privacy-filter-masked** narrations/questions only. **Hard gate:** Paid-Tier API ONLY (`Used to improve our products: No` — Google does NOT train on Paid-Tier customer inputs/outputs); free-tier keys are strictly forbidden on customer data. |
| **Anthropic, PBC (Anthropic Commercial API)** | **Configured optional / fallback AI model provider** via Cloudflare AI Gateway | Receives **privacy-filter-masked** prompts only when selected by model routing. Governed by Anthropic Commercial API terms (inputs/outputs NOT used for model training by default). |
| **Cloudflare, Inc.** | Edge compute (Workers, Durable Objects, Workflows, Queues), R2 storage (`org:<orgId>:...`), Hyperdrive, AI Gateway (`cf-aig-skip-cache: true`, `0`-day payload logging), Workers AI (`@cf/baai/bge-m3` on masked text), and self-hosted Privacy Filter Container (`standard-1`) | In-transit requests, tenant-prefixed receipts/PDFs, Durable Object state, and transient text inside our self-hosted privacy-filter container. |
| **Neon, Inc.** | Managed serverless PostgreSQL (`pgvector`, Forced Row-Level Security under `NOBYPASSRLS` role `ledger_desk_app`) | Structured ledger entries, case files, audit decisions, Better Auth identities, `security_audit_logs`, and `privacy_placeholder_mappings` (14-day TTL). |
| **Stripe, Inc.** *(active in architecture; local sandbox verified)* | Off-platform B2B invoicing, credit notes, and card payment collection at `/billing/pay` | Billing contact, invoice amounts, and payment status only (card credentials stay on Stripe; customer books never touch Stripe). |
| **Meta Platforms, Inc.** | WhatsApp Business Cloud API transport (standalone channel only) | Inbound/outbound WhatsApp messages & receipt media for explicitly linked shop owners. |

### Non-Subprocessor Clarifications
- **Self-hosted OpenAI Privacy Filter (Apache 2.0):** Executed offline inside Ledger Desk's own container (`0` outbound calls to OpenAI or Hugging Face). OpenAI is **not** a subprocessor for this filter.
- **Customer's Own Claude Account:** Tool inputs/outputs exchanged inside Claude are processed by Anthropic under the customer's own direct Claude plan terms.

---

## 4. Private Caching, Retention & Verified Deletion

- **Private caching:** All caller-dependent `/mcp` responses (including SEP-2640 skills) set `Cache-Control: private, no-store`, `Vary: Authorization, Origin`, and `cacheScope: 'private'`.
- **Retention schedule:** Privacy placeholder mappings & unfinished review drafts expire in **14 days**; metadata-only operational logs purge in **90 days**; departing customers receive a **90-day** export grace period (or immediate verified deletion within 7 business days upon written owner request); anonymized append-only audit/statutory records are retained for **6 years** (Pakistan ITO 2001 s.174 baseline).
- **External copy boundary:** Copies held outside Ledger Desk's infrastructure (messages inside the customer's Claude chat history or Meta WhatsApp servers) cannot be erased via Ledger Desk's API.

---

## Internal Pre-Submission Release Gate (Do Not Paste Into Portal)

> **STOP — Internal Checklist Only (Strip This Section Before Live Submission):**
> Do **not** paste this internal block into `claude.ai/directory/manage`. Before lifting the Step 15 deploy freeze and submitting live, the founder must clear all three gates tracked in [`rules-checklist.md`](rules-checklist.md) and [`framework-review.md`](../../security/framework-review.md):
> 1. Complete qualified lawyer review of [`privacy-notice.md`](../../privacy-notice.md) and [`terms.md`](../../terms.md) (including 6-year statutory retention wording).
> 2. Execute commercial vendor DPAs and enable Paid-Tier API billing (`REM-01`) plus live/test Stripe mode.
> 3. Host the finalized Privacy Policy & Terms publicly over HTTPS at production URLs before submitting.
