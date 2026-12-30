# Customer Integration & Switching-Cost Audit — Ledger Desk (`venture/docs/integration-audit.md`)

**Step:** Step 45 — Your Moat  
**Date:** `2026-12-30`  
**Evidence Honesty Disclosure (`SUBMITTING.md` §4):** Under our active Step 15 deploy & live-spend freeze, Ledger Desk currently has **`0` live paying production customers** (`PILOT-01` written WhatsApp `"Agreed"` for Month-1 Free Diagnostic; `0` cleared PKR payments; `0` live ACCA practice integrations deployed). Every "Today" entry below therefore states our **honest current reality** from discovery/pilot files (`INT-01`..`02`, `PROP-01`..`03`, `PILOT-01`, `channel.md`, `pmf-verdict.md`) separately from the **target workflow lock-in** built in Step 45.

---

## 1. Segment-by-Segment Audit: What Customers Depend On & Switching Cost

| Customer Segment | What They Have Built On Us Today *(Honest Current State)* | What They Depend On Once Active | Earned Switching Cost Today | Target Earned Switching Cost (12 Months) |
| --- | --- | --- | :---: | :---: |
| **Karachi 2–10 Staff Cash + Easypaisa Retail Shops** (`PILOT-01` beachhead) | **None yet in production** (`0` live closed months billed; `PILOT-01` awaiting complete Month-1 file set). Discovery (`PROP-01`–`03`) showed owners refuse manual app setup and rely on WhatsApp + bank/Easypaisa exports. | 1. Zero-setup monthly close rhythm (WhatsApp / direct web check-in → reconciled 1-page Close Pack PDF).<br>2. Per-shop `company-bookkeeping-playbook` tuned to their recurring fragrance/packaging suppliers & owner PKR approval limits.<br>3. Cumulative per-shop lessons from months of owner Suspense answers & ACCA corrections (Steps 43–44). | **Low today** *(an owner with 0–1 closed months can drop back to paper notebooks in 10 minutes).* | **Medium-High:** Leaving means losing 12+ months of shop-specific supplier/drawer categorizations, continuity-checked Exception Summaries, and their accountant's clean year-end handoff pack. |
| **Small Karachi ACCA & Tax-Adviser Practices** (Step 41 chosen channel) | **None live yet** (`n = 0` real practice interviews completed; `EXP-01..03` queued behind freeze). | 1. **Deep Step 45 Integration:** Signed `close.ready_to_sign` HMAC-SHA256 webhooks firing directly into their practice tracker when a client's close passes Rule 10 tie-out.<br>2. Scoped `GET /api/v1/integrations/accountant/close-packs/:month` JSON export feeding their client review & annual FBR filing workpapers.<br>3. Standard KSoR Rules 01–20 Exception Summary format reducing review time below `35 min/close`. | **Zero today** *(pre-outreach).* | **High (Multi-Client Workflow Lock-In):** Practices wire `close.ready_to_sign` webhooks + pack exports across 10–30 SME clients and train junior reviewers on Ledger Desk's MCP App / review screen. Replacing us means retraining staff and rebuilding multi-client close triage. |
| **Future UAE / UK SMEs on QuickBooks Online** (Step 45 PPP expansion) | **Zero customers today** (`0/6` observed Karachi shops use QBO; QBO adapter passes deterministic sandbox contract suite in CI; live Intuit Sandbox & production review scheduled post-freeze). | 1. External `QboLedgerAdapter` working directly inside their existing QBO books (`org:<orgId>:qbo` OAuth, live re-read before writes, Section 25 idempotent reconciliation).<br>2. Mirrored semantic search + immutable audit trail & ACCA/bookkeeper approval links.<br>3. Zero lock-in on their books (their ledger stays in QBO; our value is verified judgment & auditability). | **Zero today** *(pre-launch).* | **Medium-High:** Customers keep data portability (no hostage formats), while their month-end close workflow, custom playbook rules, and accountant webhook pipeline run on Ledger Desk. |

---

## 2. Deep Integration Built in Step 45 (`Accountant Month-Ready-to-Sign`)

Per Step 45's requirement to build **one deep integration on our Step 29 Public API that customers build on**:

- **Spec:** [`venture/product/docs/integrations/accountant-close-ready.md`](../product/docs/integrations/accountant-close-ready.md)
- **Primitives Delivered (Version `2026-12`):**
  1. **Signed Outbound Webhook (`close.ready_to_sign`):** Extends `src/webhooks/outbound.ts` and `PlatformControlDO` with per-subscription `HMAC-SHA256` signing (`x-ledgerdesk-signature`, `x-ledgerdesk-timestamp`, `x-ledgerdesk-event-id`, `x-ledgerdesk-api-version: 2026-12`), replay-safe idempotency, strict per-company subscription isolation, and zero PII in payloads.
  2. **Scoped Close-Pack Export (`GET /api/v1/integrations/accountant/close-packs/:month`):** Returns exact-PKR cash-basis totals, `asOfDate`, `adapterKind`, `ledgerSnapshotHash`, `mirrorFreshness` (with `24h` staleness flag when on external adapters), KSoR citations, and `signOffRequiredBy: "human:expert"`, strictly gated to `owner` / `reviewer` (denying `viewer` and cross-tenant spoofs with `403`).
- **Verification:** Proven end to end in `MOAT-WORKER-03` (`test/moat/moat-and-integrations.workers.test.ts`), confirming Company A receives only Company A's HMAC-signed `close.ready_to_sign` deliveries and Company B cannot read Company A's close-pack export (`403`).

---

## 3. Honest Switching-Cost Rules (What We Will Never Do)

Consistent with `docs/piggyback-protocol-pivot.md` and PCSF-F defensibility principles, Ledger Desk **refuses artificial lock-in**:
- **Never** trap customer records in proprietary formats (every company can export CSV/JSON close packs via `/api/v1/security/exports` and `/api/v1/integrations/accountant/close-packs/:month`, or keep books directly in QBO via `QboLedgerAdapter`).
- **Never** impose punitive cancellation fees.
- **Earn switching cost strictly through value:** accurate KSoR edge-case handling, months of verified per-shop corrections, and accountant workflow integrations (`close.ready_to_sign`) that save real hours every close.
