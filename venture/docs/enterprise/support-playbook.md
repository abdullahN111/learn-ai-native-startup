# Enterprise Support Playbook — Ledger Desk (`venture/docs/enterprise/support-playbook.md`)

**Date:** `2026-12-31`  
**Owner:** Founder (`Who Decided: Me`)  
**Aligned With:** [`venture/docs/operations/bug-triage.md`](../operations/bug-triage.md) · [`venture/product/docs/runbook.md`](../../product/docs/runbook.md) · [`venture/product/docs/internal-workers.md`](../../product/docs/internal-workers.md) · [`venture/docs/founders.md`](../founders.md)

> **Honest Staffing & Activation Notice:** A support promise we cannot keep destroys trust faster than saying no upfront. Today, Ledger Desk operates as a **solo founder (`12–16 hr/wk`) + `1` committed ACCA Domain Reviewer (`1–2 hr/wk`)**, with **`0` humans currently assigned to `ops_backup_delegate` and `0` Backup ACCA #2** ([`founders.md`](../founders.md) §3). Accordingly, **Table 2 states both our Honest Today (Founding Pilot) support targets and the Commercial Enterprise Tier targets that activate ONLY after lifting the deploy freeze and staffing `ops_backup_delegate` + Backup ACCA #2.** Zero personal emails or phone numbers are committed in Git; live customers receive role-based channels during onboarding.

---

## 1. Support Channels & Operating Hours

| Channel | Intended Use | Who Handles First | Operating Hours |
| --- | --- | --- | --- |
| **In-App / API Feedback & Support Intake (`POST /api/v1/feedback` / Support Portal)** | Routine product questions, `Sev-2`/`Sev-3` issues, documentation lookups, feature requests | **Internal Support Triage Worker** (`internal-support-triage`, automated 24/7 for admitted KSoR/docs lookups & deterministic `triageBugReport()` routing) | Automated 24/7; human follow-up **Mon–Fri `09:00–18:00 PKT` (`UTC+5`)** |
| **Dedicated Enterprise Support Email *(role-based alias issued at onboarding)*** | `Sev-1` operational issues, billing/contract questions, SSO configuration, access review requests | **Named Support Contact** (Founder today; `ops_backup_delegate` once staffed) | **Mon–Fri `09:00–18:00 PKT` (`UTC+5`)** *(excl. Pakistani gazetted holidays)* |
| **Verified Ops WhatsApp / Out-of-Band Incident Line *(issued privately at onboarding)*** | `Sev-0` critical security/outage paging and 15-minute out-of-band outage broadcasts if `/status` is unreachable ([`runbook.md`](../../product/docs/runbook.md) §0) | **`founder_emergency_only`** (waking hours + overnight best-effort paging) | `Sev-0` waking **`08:00–21:59 PKT`**; overnight **`22:00–07:59 PKT`** |
| **Public Status Page ([`https://abdullahN111.github.io/ledger-desk-status/`](https://abdullahN111.github.io/ledger-desk-status/) + `GET /status`)** | Live component status (`Worker & Public API`, `MCP Connector & Apps`, `Monthly Close Workflows`, `Approvals & Stop Switches`, `Privacy Filter`) | Automated + independent static host (GitHub Pages, zero fate-sharing with main Worker) | 24/7 *(live decoupled static host at [`https://abdullahN111.github.io/ledger-desk-status/`](https://abdullahN111.github.io/ledger-desk-status/), built from [`venture/status-page/index.html`](../../status-page/index.html))* |

**Zero-PII Ticket Hygiene:** Customers and operators reference tickets strictly by `orgId`, `correlationId` (`corr_<16 hex>`), `jobId`, and error codes — never pasting raw CNICs, passwords, API keys, or unredacted bank statements into support threads.

---

## 2. Severity Levels, Response Times & Resolution Targets

Severity definitions match [`venture/docs/operations/bug-triage.md`](../operations/bug-triage.md) and `triageBugReport()` in [`venture/product/src/operations/bug-triage.ts`](../../product/src/operations/bug-triage.ts) **1-to-1** (evaluated top-to-bottom; ambiguous cases always escalate up one tier):

| Severity | Definition & Concrete Triggers | Automated Containment (`src/` Enforced) | Honest First Human Response (Today — Solo Founder) | Target First Human Response (Enterprise Tier — Post-Staffing Gate) | Target Resolution / Workaround |
| :---: | --- | --- | --- | --- | --- |
| **`Sev-0`** *(Critical / Stop-the-Line)* | Cross-tenant data leak, spoofed `x-org-id` acceptance, SSO cross-org join or domain hijack, Forced RLS bypass, `SEC-02` self-approval bypass, secret/PII leak, unapproved Close Pack release, or fleet-wide outage. | **`< 1 sec`** (Forced RLS `ledger_desk_app`, spoof `403`, fail-closed auth/SSO/secret guards, daily spend caps) | **Best-effort `< 30 min` waking PKT (`08:00–21:59`) / `< 4 hr` overnight (`22:00–07:59`)** | **`< 30 min` waking PKT / `< 2 hr` overnight** *(with staffed backup on-call)* | Immediate containment (`GlobalCoordinatorDO` stop / rollback) **`<= 1 hr`**; verified root fix & failing-first regression test before resuming (`runbook.md` §0.5). |
| **`Sev-1`** *(High / Close-Blocking)* | Active Monthly Close Workflow stuck (`ALERT_CLOSE_RUNNING_LATE`), broken owner/ACCA approval link, SSO login outage for one company, duplicate DSoR post / Stripe charge, unit cost spike `> 2×` baseline, or live KSoR misclassification blocking close sign-off. | **`< 1 sec`** (`api.memo()` & DSoR idempotency keys, per-company `CompanyCoordinatorDO` stop & budget lock) | **Same business day (`<= 8 hr` PKT)** *(urgent KSoR/close-blocking ACCA alerts `< 4 hr` once Backup ACCA #2 is active)* | **`<= 4 business hours` PKT** (`< 4 hr` urgent ACCA escalation) | Same business day workaround or isolated tenant pause; permanent fix within **1–2 business days** (never releasing an unverified close pack). |
| **`Sev-2`** *(Medium / Degraded)* | Slow `ask_books` latency, MCP App formatting glitch, non-critical Cron retry noise, sandbox reset hiccup, or non-blocking export formatting issue while core closes, isolation, and approvals remain healthy. | Automated triage logged by `internal-support-triage` | **`<= 48 business hours`** triage; scheduled into next 1-week sprint | **`<= 1 business day` (`<= 8 business hours`)** | Next weekly sprint (**`<= 5–7 business days`**) via `spec-template.md`. |
| **`Sev-3`** *(Low / How-To & Polish)* | Copy typo, minor UI alignment, general documentation question, or enhancement request with zero operational impact. | Automated KSoR/docs reply draft by `internal-support-triage` | **Best-effort (`<= 3–5 business days`)** | **`<= 2 business days`** | Batched during Friday hygiene or tracked on product roadmap. |

---

## 3. Escalation Matrix & Signed-Link Governance

Every escalation from our Support Triage Worker (`internal-support-triage`) or human inbox follows our role-based HMAC-SHA256 signed-link chain ([`internal-workers.md`](../../product/docs/internal-workers.md)):

| Escalation Level | Role Owner | Triggers Routed Here | SLA Window (Enforced in Code) | Authority Boundary |
| :---: | --- | --- | :---: | --- |
| **Tier 0 — Automated Triage** | `internal-support-triage` (inside `org_ledger_desk_internal`) | Routine docs/KSoR questions, status checks, `Sev-2`/`Sev-3` bug classification | Immediate (`< 5 sec`) | Strictly `public` data class; **zero** customer ledger/PII access; **cannot** issue refunds, change pricing, give unapproved accounting advice, or approve closes (`403 ROLE_CONTRACT_DENIED`). |
| **Tier 1 — Operations & Account Escalation** | `ops_backup_delegate` *(Named Support Contact slot — currently `0` humans; Founder covers until staffed)* | Billing/invoice disputes, non-accounting `Sev-1` tickets, SSO onboarding requests, SLA credit requests, renewal/pricing escalations | **`< 24 hr` (`1,440 min`)** | Manages support communication, tenant onboarding coordination, and documented commercial escalations; **cannot** sign off accounting closes or flip `GlobalCoordinatorDO`. |
| **Tier 2 — Accounting & KSoR Escalation** | `acca_domain_reviewer` *(Primary ACCA + Backup ACCA #2 before Shop #3)* | Urgent `Sev-1` KSoR/close-blocking accuracy alerts (**`< 4 hr`**); non-emergency accounting treatment advice & Contract-of-Success review (**`48 hr`** batched Wednesday cadence) | **`< 4 hr` (`240 min`)** urgent `Sev-1` · **`48 hr` (`2,880 min`)** non-emergency | Holds strict `human:expert` accounting accuracy veto (`founders.md` §2); no close pack ever ships unapproved. |
| **Tier 3 — Security, Infrastructure & Executive Escalation** | `founder_emergency_only` *(Founder / Platform Ops)* | All `Sev-0` incidents (cross-tenant/SSO/RLS/secret leak), `GlobalCoordinatorDO` emergency halts, Neon PITR restore (`INC-04`), breached SLA escalations (`INTERNAL_ESCALATION_SLA_BREACHED`) | **`< 30 min` waking PKT (`08:00–21:59`)** · **`< 4 hr` overnight (`22:00–07:59`)** *(computed automatically via `isOvernightInPkt()`)* | Sole authority for `GlobalCoordinatorDO` halt/resume (`runbook.md` §0.5), secret rotation, Wrangler rollback, and breach notification. |

**Escalation Safety Net:** If any signed escalation misses its SLA window, it fails closed to `sla_breached`, fires `INTERNAL_ESCALATION_SLA_BREACHED` (`Sev-1`) into Monday's Weekly Metrics Brief, and can be cleanly reopened via `POST /api/v1/admin/internal-ops/escalations/:id/reissue` without deadlocking.

---

## 4. Customer Self-Service Emergency Controls & Closure Standard

Enterprise customers never wait on support to contain a suspected issue:
1. **Company Emergency Stop Switch:** `owner` or verified `reviewer` calls `POST /api/v1/coordinator/stop` (or MCP `halt_close`) to pause all automated close runs for their company immediately.
2. **Instant Credential Revocation:** `owner` revokes compromised API keys (`/api/v1/api-keys`), unlinks lost WhatsApp phones (`POST /api/v1/channels/whatsapp/unlink`), removes departing staff (or disables them at their OIDC/SAML IdP), or updates `PUT /api/v1/settings/connector-access` (`blockedUserIds`) for immediate `403` cutoff.
3. **Incident Closure & Postmortem Standard:** Every `Sev-0` and `Sev-1` closes only after (a) a failing regression test reproduces the bug, (b) full CI passes on protected `main`, (c) the customer receives a plain-English root-cause summary (zero cross-tenant details), (d) immediate machine-readable ledger/audit export is made available if a close is delayed (we explicitly do **not** promise unstaffed manual bookkeeping recovery labor), and (e) any SLA credit or 2-consecutive-missed-month exit right is reviewed against [`service-levels.md`](service-levels.md).
