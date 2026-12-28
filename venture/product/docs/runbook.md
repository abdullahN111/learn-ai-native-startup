# Ledger Desk Incident Runbook (`venture/product/docs/runbook.md`)

**Date:** `2026-12-28` *(hardened post-Phase 3 2:00 a.m. Tabletop Incident Drill)*  
**Audience:** Any authorized operator (founder, backup engineer, or domain operations partner) handling an incident at 2 a.m. without needing the founder on the phone.  
**Secrets Rule:** **ZERO passwords, API keys, or connection strings live in this file.** All credentials live in the company password manager (vault: `Ledger Desk Ops`) and Cloudflare Worker secrets (`wrangler secret list --env production`).

---

## 0. Access, Emergency Controls & Out-of-Band Communication

| Control | Exact Production Path / Location | Who Can Use It |
| --- | --- | --- |
| **Per-Company Stop Switch (`CompanyCoordinatorDO`)** | `POST /api/v1/coordinator/stop` (`{ "stopped": true, "reason": "<incident-id>" }`) | Company `owner` or verified ACCA `reviewer` |
| **Global Emergency Stop Switch (`GlobalCoordinatorDO`)** | **`POST /api/v1/admin/coordinator/global/stop`** (`x-platform-admin-secret: <PLATFORM_ADMIN_SECRET>`, body `{ "stopped": true, "confirmGlobalStop": true, "reason": "<incident-id + summary>" }`) — outside legacy test routes; logs append-only metadata in `GlobalCoordinatorDO._global_audit_log` + OTel span; automatically flips `/status` & `/api/v1/status.json` to **`HALTED`**, halts in-flight `MonthlyCloseWorkflow` checkpoints before `reconcile_accounts` / `deliver_close_pack`, and fails closed (`HTTP 503` + zero-PII maintenance notice) on signed approvals until resumed | **Founder / Platform Ops ONLY** (`PLATFORM_ADMIN_SECRET` from vault `Ledger Desk Ops`; never tenant roles) |
| **Worker Rollback** | `npx wrangler rollback --env production` | Founder / Platform Ops (Cloudflare account in vault `Ledger Desk Ops`) |
| **Logs & Traces** | Cloudflare Workers Observability (filter by `correlationId` or W3C `traceId`) + Neon `dsor_audit_decisions` & `security_audit_logs` | Founder / Platform Ops |
| **Public Status Page** | `GET /status` & `GET /api/v1/status.json` (linked from [`venture/docs/security/security-page.md`](../../docs/security/security-page.md)) | Customers & Partners (public, zero PII) |

> **Honest Status-Page Fate-Sharing Note & Out-of-Band Fallback (Hardened `2026-12-28`):**  
> Today, `GET /status` and `GET /api/v1/status.json` run inside the same Cloudflare Worker (`ledger-desk-prod`) and therefore **share fate** with the main Worker during a bad deploy or Cloudflare Workers outage. **Post-freeze plan:** move `status.ledgerdesk.pk` onto a separate zero-dependency static host (standalone Cloudflare Pages / external status page updated from GitHub Actions/ops workflow) decoupled from `ledger-desk-prod` and Hyperdrive.  
> **Active Karachi Pilot Out-of-Band Fallback (if `/status` is unreachable):** Within **15 minutes** of a confirmed outage, the operator sends:
> 1. A direct **WhatsApp Business broadcast** from our separate ops phone (never including customer PII or ledger amounts — strictly status, revised ETA, and *"Your books are intact and existing 48-hour approval links remain valid"*); AND
> 2. A short **status email** from our external email host to affected shop owners and ACCA reviewers using the same zero-PII template.

---

## 0.5 Mandatory 6-Step Ordered Resume Sequence (After Any Global Stop)

Never flip `GlobalCoordinatorDO` back to `stopped: false` blindly. Follow this exact order for `INC-01`, `INC-02`, `INC-03`, and `INC-04`:

1. **Verify upstream recovery:** Confirm AI Gateway / Neon / Worker health via dashboard + **one synthetic canary request** traced end-to-end by `correlationId` (`0` errors).
2. **Set `/status` to Monitoring** (or announce recovery monitoring via out-of-band broadcast if `/status` was unreachable).
3. **Resume `GlobalCoordinatorDO` FIRST** (`POST /api/v1/admin/coordinator/global/stop` with `{ "stopped": false, "confirmGlobalStop": true, "reason": "<canary-verified-summary>" }`) **while keeping any noisy/corrupted shop paused on its own `CompanyCoordinatorDO`**.
4. **Watch for 10 minutes:** Verify **`0` new `503`s** and rolling job unit cost returns near **`PKR 0.527 / job`** baseline.
5. **Resume halted workflows / isolated shops & notify ACCA reviewers:** Re-enable isolated `CompanyCoordinatorDO` switches once fixed, resume checkpoint-halted `MonthlyCloseWorkflow` runs (idempotent from last committed DSoR checkpoint — zero duplicate postings), and notify waiting ACCA reviewers that their existing 48-hour HMAC approval links are live again.
6. **Resolve `/status` and log the post-incident review** in `venture/product/docs/incident-drill.md` / ops log.

---

## INC-01: Month-End Closes Stuck or Running Late

**Trigger:** `ALERT_CLOSE_RUNNING_LATE` (SLO 1 breached: active close past 48 business hours or on-time delivery `< 99%`) or 1st-working-day burst stall.

1. **Find (First 2-Minute Blast-Radius Triage):**
   - Pull affected `correlationId` traces in Workers Observability and query `usage` grouped by `(org_id, model, work_kind)` to separate **single-shop loop** from **multi-shop fleet outage**.
   - Follow the single `traceId` across Worker → `CompanyCoordinatorDO` → `MonthlyCloseWorkflow` → `dsor` / Neon to identify which step stalled (`reconcile_accounts`, `post_matches`, `wait_for_owner_review`, `wait_for_acca_signoff`, or DB timeout).
   - Check Neon Dashboard → Monitoring (pool saturation/compute) and Cloudflare Queues backlog depth (`ledger-desk-events-prod`).
2. **Stop:**
   - **Single noisy shop:** engage **`CompanyCoordinatorDO`** (`POST /api/v1/coordinator/stop`, `stopped: true`) immediately so healthy shops continue uninterrupted.
   - **Multiple distinct `org_id`s hitting `503`s / cost spikes:** escalate immediately to **`GlobalCoordinatorDO`** (`POST /api/v1/admin/coordinator/global/stop`, `stopped: true`, `confirmGlobalStop: true`, `reason`). In-flight `MonthlyCloseWorkflow` runs halt cleanly at their next checkpoint (`check_stop_gate_before_reconcile` / `check_stop_gate_before_deliver`) with `status: 'halted'` and `closePackReleased: false` (zero busy-retry loops, zero partial releases).
3. **Fix:**
   - Bad deploy: `npx wrangler rollback --env production`.
   - Orphaned outbox rows: run Cron orphan sweeper for affected orgs.
   - Owner Suspense / ACCA wait: **never** auto-expense Suspense or bypass ACCA sign-off (KSoR Rules 06 & 10).
   - Follow **§0.5 Mandatory 6-Step Ordered Resume Sequence**.
4. **Communicate:**
   - Confirm `/status` reflects `HALTED` during global stop (or send out-of-band WhatsApp/email fallback within 15 minutes if `/status` is unreachable). Notify any shop whose 3-business-day SLA is at risk with revised ETA.

---

## INC-02: Approvals or Stop-Switch Failing (`5xx` / Timeout)

**Trigger:** `ALERT_APPROVALS_FAILING` (SLO 2 `< 99.5%` valid approval/stop attempts) or ACCA reviewer reports broken signed approval link.

1. **Find:**
   - Filter Workers Observability by the reviewer's `x-correlation-id`.
   - Separate expected `503` maintenance responses (when `GlobalCoordinatorDO` is halted: `"Ledger Desk is temporarily paused for incident recovery; your approval link remains valid"`), legitimate `403`/`410`/`409` security blocks (wrong user, expired 48h link, stale `ledgerSnapshotHash`, unverified ACCA), and real `500`/`503` defects (`APPROVAL_SIGNING_SECRET`, `AuthDoorDO`, Neon).
2. **Stop:**
   - Engage **`CompanyCoordinatorDO`** for affected shops so no late writes mutate `ledgerSnapshotHash` while investigating.
   - If fleet-wide, engage **`GlobalCoordinatorDO`** (`POST /api/v1/admin/coordinator/global/stop`). **Never** bypass signed links, `ledgerSnapshotHash`, or `SEC-02` platform-verified ACCA checks.
3. **Fix:**
   - Missing/short secret (`src/security/secrets.ts` fail-closed): verify via `npx wrangler secret list --env production` and restore from vault `Ledger Desk Ops` via `wrangler secret put`.
   - Expired (`410`) or stale snapshot (`409`): reissue a fresh signed approval link for the verified ACCA after confirming final entries.
   - Bad Worker deploy: `npx wrangler rollback --env production`, verify `npm run eval:connector`, and resume via **§0.5**.
4. **Communicate:**
   - Notify waiting ACCA reviewers and owners once approval links are live again.

---

## INC-03: Unit-Cost Spike or Runaway Retry Loop

**Trigger:** `ALERT_UNIT_COST_SPIKE` (SLO 3: any close `> PKR 380.60` AI+runtime OR rolling 24h mean job cost `> PKR 1.054 / job` = `2×` baseline) or provider billing alert.

1. **Find:**
   - Query `usage` rows (last 24h) grouped by `(org_id, work_kind, model, correlation_id)` and inspect AI Gateway metadata logs (`orgId`, `correlationId`, `traceId`, status codes, token counts — zero prompt payloads).
2. **Stop:**
   - **One shop burning budget:** engage **`CompanyCoordinatorDO`** for that shop first so healthy shops keep closing.
   - **Multiple shops / fleet retry storm:** engage **`GlobalCoordinatorDO`** (`POST /api/v1/admin/coordinator/global/stop`, `stopped: true`, `confirmGlobalStop: true`) AND tighten the provider monthly/daily spend cap in Google AI Studio / Anthropic Console (vault `Ledger Desk Ops`).
3. **Fix:**
   - Trace the looping call by `correlationId`, fix the retry/prompt bug, add a regression test in `venture/product/test/`, verify `npm test` + `npm run eval:connector`, deploy staging → production, and follow **§0.5 Mandatory 6-Step Ordered Resume Sequence**.
4. **Communicate:**
   - Internal single-shop cost containment with zero SLA impact needs no broadcast; if `GlobalCoordinatorDO` was halted, `/status` updates automatically (with §0 out-of-band WhatsApp/email fallback if `/status` is unreachable).

---

## INC-04: Neon Database Exhaustion, Outage, or Data Corruption (PITR Blast-Radius Tree)

**Trigger:** Elevated Postgres `connectionTimeoutMillis` / `503` errors, Neon status outage, or bad write / data corruption.

1. **Find & Measure Blast Radius FIRST:**
   - Check Neon Status (`neonstatus.com`), Neon Console Monitoring, and Workers Observability spans (`dsor.*` & `maxPoolWaitMs`).
   - **Count distinct impacted `org_id`s** by querying affected rows/writes by `org_id` + `correlationId`/`traceId`/deploy timestamp window. **NEVER cut Hyperdrive over to an older PITR branch before confirming fleet-wide blast radius.**
2. **Stop:**
   - **Few-tenant corruption (e.g., 1–2 shops affected, rest healthy):** engage **`CompanyCoordinatorDO`** on the affected shop(s) only; keep healthy shops running safely.
   - **Fleet-wide outage or fleet-wide corruption:** engage **`GlobalCoordinatorDO`** (`POST /api/v1/admin/coordinator/global/stop`, `stopped: true`, `confirmGlobalStop: true`) immediately to protect clean PITR boundaries.
3. **Fix (Explicit Blast-Radius Decision Tree):**
   - **Branch A — Transient connection spike:** Verify Hyperdrive pooling & `poolMax` (`20`); never bypass `ledger_desk_app` Forced RLS or switch to a superuser role.
   - **Branch B — Few-tenant corruption (e.g., 2 shops bad, 16 healthy):**
     1. Keep `production` on the **live** Neon branch (do **NOT** cut Hyperdrive over — doing so would erase valid writes and append-only audit rows for the 16 innocent shops).
     2. Create a temporary **read-only forensic PITR branch** (`restore-drill-forensic-YYYY-MM-DD`) per [`docs/restore-drill.md`](restore-drill.md) §1 at the clean pre-incident timestamp and run `npm run restore:verify` on the affected org(s) to diff exact pre-corruption state.
     3. Repair the affected shop(s) **forward** using compensating/reversing DSoR ledger entries and owner/ACCA-approved adjustments — **never** deleting or mutating existing append-only `dsor_audit_decisions` or `case_records` rows.
     4. Delete the temporary forensic branch, verify books match, and resume only those shops' `CompanyCoordinatorDO`s.
   - **Branch C — Verified fleet-wide corruption (all/most shops impacted & forward repair unsafe):**
     1. Branch `production` to the clean PITR timestamp (`restore-drill-YYYY-MM-DD`), verify row counts + `checksumSha256` with `npm run restore:verify`.
     2. Before cutting Hyperdrive over, capture and replay any verified delta events for unaffected tenants so valid writes are never silently dropped.
     3. Cut Hyperdrive over to the verified restored branch and follow **§0.5 Mandatory 6-Step Ordered Resume Sequence**.
4. **Communicate:**
   - `/status` displays `HALTED` during global stop (use §0 WhatsApp/email fallback within 15 minutes if unreachable). Confirm honestly to affected shops once verified books are reconciled with zero unapproved changes.

---

## INC-05: Suspected Cross-Tenant Leak, Compromised Account, or Lost WhatsApp Device

**Trigger:** Customer report of unfamiliar data, unexpected `security_audit_logs` entry, cross-tenant CI/monitor failure, or lost/SIM-swapped WhatsApp phone.

1. **Find:**
   - Pull exact `correlationId` and inspect BOTH `dsor_audit_decisions` and `security_audit_logs` (`GET /api/v1/security/audit-log`) to confirm exact scope.
   - Run `npm --prefix venture/product run test -- test/cross-tenant/`.
2. **Stop:**
   - **Lost/compromised shop WhatsApp phone or staff account:** unlink phone (`POST /api/v1/channels/whatsapp/unlink`), revoke compromised API keys (`/api/v1/api-keys`), remove the member in Better Auth (instant session + OAuth + WhatsApp revocation), and engage **`CompanyCoordinatorDO`** for that shop.
   - **Suspected platform cross-tenant bug:** immediately engage **`GlobalCoordinatorDO`** (`POST /api/v1/admin/coordinator/global/stop`, `stopped: true`, `confirmGlobalStop: true`) and roll back (`npx wrangler rollback --env production`) — **a cross-tenant leak stops everything until proven closed**.
3. **Fix:**
   - Write a failing regression test reproducing the exact leak path in `venture/product/test/cross-tenant/`, fix root cause, verify all cross-tenant and Forced-RLS contract tests pass (`0` failures), rotate any exposed signing secrets (`wrangler secret put`), deploy staging → production, and follow **§0.5**.
4. **Communicate:**
   - Update `/status` (and use §0 out-of-band WhatsApp/email fallback if needed). Notify affected shop owner(s) honestly and promptly with exact scope, revoked access, and audit-log evidence.
