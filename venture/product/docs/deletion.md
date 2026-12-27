# Data Retention & Verified Deletion Policy — Ledger Desk (`venture/product/docs/deletion.md`)

> **Legal Review Notice:** This document reflects the founder's locked Step 30 retention schedule (`venture/docs/decision-log.md`, `2026-12-25`) reconciled with [`venture/docs/privacy-notice.md`](../../docs/privacy-notice.md). Statutory retention periods below (including the 6-year accounting record baseline citing Pakistan Income Tax Ordinance 2001 s.174) are **drafts pending verification by a qualified ACCA/CA and lawyer before paid customer launch**.

**Last Updated:** `2026-12-27`  
**Inventory Source:** [`venture/product/docs/stores.md`](stores.md)  
**Deletion Scripts:** [`scripts/delete-conversation.ts`](../scripts/delete-conversation.ts) · [`scripts/delete-company.ts`](../scripts/delete-company.ts)

---

## 1. Founder-Locked Retention Schedule

| Record Category | On Explicit Deletion Request | After Cancellation (No Immediate Request) | Basis (Law / Contract / Product) |
| --- | --- | --- | --- |
| **Conversations, `ReviewDraftDO` drafts & MCP confirmations** | Deleted immediately (within `7 business days` SLA) | `14 days` TTL for inactive review drafts; `90-day` post-cancellation grace period, then permanently deleted | Product grace period (`privacy-notice.md` §5) so departing shops can download final PDFs/CSVs |
| **Privacy placeholder mappings (`privacy_placeholder_mappings`, migration `010`)** | **Deleted immediately** by `delete-conversation.ts` and `delete-company.ts` (`afterCount: 0`) | **`14 days` TTL** (`expires_at`, matching `ReviewDraftDO` draft expiry), auto-purged by scheduled retention cleanup job | Mapping table is itself personal data; kept no longer than `FLOW-03`/`FLOW-04` restoration needs (`personal-data-flows.md` §2) |
| **Uploaded shop policy documents & search embeddings (`documents`, `passages`, migration `011`)** | **Deleted immediately** by `delete-company.ts` (`afterCount: 0`; passages are also `FLOW-13`-masked before embedding) | `90-day` post-cancellation grace period, then permanently deleted | Customer-owned policy & ruling documents under Forced RLS; shared `knowledge_passages` holds only public `ksor build`-admitted rules (zero customer data) and is never deleted on offboarding |
| **Receipt images & PDFs in R2 (`org:<orgId>:*`)** | Deleted immediately under `org:<orgId>:` and `org:<orgId>/` prefixes (within `7 business days` SLA) | `90-day` post-cancellation grace period, then permanently deleted | Customer-owned supporting evidence; verified `0` R2 objects remaining after purge |
| **SSoR `case_records` personal content vs. append-only matter shape/decisions** | **Personal content erased immediately** (`case_record_personal_content` wiped) + immutable `erasure_records` row appended; **never rewrites history**. Anonymized matter shape & decision IDs kept for `6 years` | Same (`90-day` grace for personal content, then erased + `erasure_records` appended; anonymized matter shape/decision IDs kept `6 years`) | Append-only audit integrity (`SSOR-APPEND-03`) + draft business/audit trail *(for ACCA/lawyer sign-off)* |
| **DSoR `dsor_audit_decisions`, `dsor_intents`, `ledger_entries` & released `close_periods`** | **Personal text/notes erased immediately** (`dsor_personal_content` wiped) + immutable `erasure_records` row appended; anonymized audit & statutory accounting records kept for `6 years` | Same (`6 years` anonymized statutory retention) | Draft statutory bookkeeping baseline citing **Pakistan Income Tax Ordinance 2001 s.174** *(for ACCA/lawyer sign-off)* |
| **WhatsApp phone links, API keys, per-company connector credentials & outbound webhooks** | **Unlinked / revoked & deleted immediately** | **Unlinked / revoked immediately** upon cancellation | Immediate access revocation & breach-surface elimination (`SEC-07`, `XTEN-01`) |
| **WhatsApp link codes & dedup IDs** (`whatsapp_link_codes`, `whatsapp_processed_messages`) | Deleted immediately on company deletion | Expired link codes purged **`1 day`** after expiry; processed `wamid` dedup IDs purged after **`30 days`** by scheduled retention job | Minimize transient auth/webhook artifacts (`src/security/compliance.ts`) |
| **Monthly access reviews** (`access_reviews`, migration `012`) | **Deleted immediately** by `delete-company.ts` (`afterCount: 0`) | Active per-company monthly history; unconfirmed reviews flagged `overdue` after **`14 days`** | SOC 2 CC6.2/CC6.3 access review control (`security/framework-review.md`) |
| **Metadata-only operational, usage & routing logs** (`usage`, `routing_events`, `mcp_audit_logs`) | Retained `90 days` (contains zero PII, zero receipt text, zero customer amounts), then purged by scheduled retention job | Retained **`90 days`**, then purged automatically by scheduled retention job | Debugging, billing reconciliation, and security audit (`privacy-notice.md` §1) |
| **AI Gateway prompt/completion payload logs** | **0 days (disabled)** — payload logging disabled; `cf-aig-skip-cache: true` on all non-public flows | **0 days (disabled)** | Prevent unbounded prompt retention outside Neon (`personal-data-flows.md` `FLOW-06`) |
| **Append-only security audit log & retention/erasure proof** (`security_audit_logs`, `retention_runs`, `erasure_records`, `deletion_lineage_records`) | **Appended & never deleted** (contains zero personal customer content; DB zero-PII `CHECK` enforced) | Retained **`6 years`** (matching anonymized DSoR/SSoR statutory baseline) | Compliance & audit proof of access, admin actions, retention sweeps, and verified deletion |

---

## 2. How a Customer Requests Deletion

1. **Written request from a verified `owner`:** The shop owner sends a written request from their verified account email or linked WhatsApp number saying **"Delete my shop data"** (or specifying a conversation ID for single-conversation deletion).
2. **Execution SLA:** Ledger Desk executes the verified deletion script within **7 business days** (access credentials, API keys, connectors, and WhatsApp links are revoked immediately).
3. **Proof returned to the customer:** Ledger Desk sends the customer a written deletion confirmation citing their `erasureId` and `lineageId`, listing every store deleted/erased, post-deletion verification counts (`afterCount: 0`), and the honest list of boundaries below.

### Operator Commands (`scripts/delete-conversation.ts` & `scripts/delete-company.ts`)

```bash
# Single conversation deletion (Neon + optional live Worker DO purge)
npm --prefix venture/product run delete:conversation -- \
  --org-id <orgId> --conversation-id <conversationId> \
  --requested-by owner:written-request --reason "Customer request" \
  [--worker-url https://ledger-desk-staging.workers.dev]

# Full departing company deletion (Neon + optional live Worker DO/R2/AuthDoor purge)
npm --prefix venture/product run delete:company -- \
  --org-id <orgId> --requested-by owner:written-request \
  --reason "Shop offboarded" \
  [--worker-url https://ledger-desk-staging.workers.dev]

# Synthetic verification dry-run on Neon dev ($0.00, cleans up throwaway org afterwards)
npm --prefix venture/product run delete:company -- --synthetic-dry-run
```

---

## 3. How Append-Only SSoR & DSoR Erasure Works (Without Rewriting History)

Both SSoR (`case_records`, protected by `trg_case_records_no_update/delete` — `SSOR-APPEND-03`) and DSoR (`dsor_audit_decisions`, protected by `trg_dsor_audit_no_update/delete` — `DSOR-AUDIT-08`) are **strictly append-only**:

1. Personal or customer-identifying text lives in separate, Forced-RLS tables (`case_record_personal_content` and `dsor_personal_content`, migration `009`).
2. When deletion runs, Ledger Desk **never** runs `UPDATE` or `DELETE` on `case_records` or `dsor_audit_decisions`.
3. Instead, it deletes the rows in `case_record_personal_content` and `dsor_personal_content`, verifies `0` personal rows remain, and **appends** an immutable row to `erasure_records` (recording `erasure_id`, `org_id`, `scope`, `target_ref`, `erased_stores`, `what_was_removed`, `requested_by`, `reason`, `erased_at`) plus a `deletion_lineage_records` verification proof.
4. The matter's shape, decision IDs, KSoR citations, and statutory accounting totals remain auditable without retaining erased personal content.

---

## 4. Where the Guarantee Stops (Honest Boundaries)

Ledger Desk **never** promises deletion of copies outside its control. Every deletion lineage report states these limits plainly:

| External / Platform Boundary | What Stays & Why | Mitigation |
| --- | --- | --- |
| **WhatsApp / Meta Cloud API** | Meta retains message and media copies on WhatsApp servers and on the owner's handset under Meta's platform terms. | Ledger Desk unlinks `whatsapp_links`, deletes `whatsapp_link_codes` & `whatsapp_processed_messages`, and stops accepting messages from that number immediately. |
| **AI Host Apps (Claude / ChatGPT via MCP)** | Conversations conducted inside a customer's own Claude or ChatGPT app live in that customer's Anthropic/OpenAI account; Ledger Desk cannot delete them. | Ledger Desk revokes MCP OAuth access and purges our server-side `mcp_audit_logs` & `ReviewDraftDO` drafts. Customers delete their host chat history inside Claude/ChatGPT directly. |
| **Cloudflare Workers Stdout / Tail Logs & Completed Workflow History** | Cloudflare platform logs and completed `MonthlyCloseWorkflow` instance metadata expire only on Cloudflare's retention window; no per-customer purge API exists. | Strict metadata-only structured logging (`src/usage/correlation.ts`): **zero** PII, **zero** receipt notes, **zero** supplier names, and **zero** PKR amounts ever enter stdout logs or `EVENTS_QUEUE`. |
| **Cloudflare AI Gateway & Paid-Tier Model Providers** | Paid-Tier providers (`google-ai-studio`, `anthropic`) contractually do not train on customer data, but may keep short-term abuse/safety logs (typically up to 30 days) outside Ledger Desk deletion APIs. AI Gateway logs (when enabled in live production) require Cloudflare API log deletion filtered by `cf-aig-metadata.orgId`. | Every non-public AI Gateway request sets `cf-aig-metadata` (`orgId`, `correlationId`) for tenant filtering and `cf-aig-skip-cache: true` so responses never enter shared caches. |
| **Statutory Anonymized SSoR / DSoR Records & Backups** | Anonymized decision IDs and statutory accounting totals are retained for `6 years` (draft pending ACCA/lawyer sign-off). Point-in-time database recovery snapshots (Neon PITR) age out automatically on Neon's backup retention window rather than via in-place rewriting. | Personal content is erased immediately from active tables and proved via immutable `erasure_records`. |
