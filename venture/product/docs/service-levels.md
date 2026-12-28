# Service Levels, Symptom Alerts & End-to-End Trace Guide (`venture/product/docs/service-levels.md`)

**Date:** `2026-12-28`  
**Implementation:** [`src/observability/slos.ts`](../src/observability/slos.ts) · [`src/observability/otel.ts`](../src/observability/otel.ts) · [`src/observability/status.ts`](../src/observability/status.ts)  
**Schema Discipline:** **Zero new SQL migrations** (keeps Neon migrations at `001`–`012`). All three SLOs are measured directly from existing Forced-RLS tables: `usage` (`006_step25_usage.sql`), `dsor_audit_decisions` (`001_step18_dsor_and_worker.sql`), and `case_records` (`002_step19_ssor_and_outbox.sql`).

---

## 1. Customer-Facing Service Levels (Founder-Locked `2026-12-28`)

| # | SLO ID | Job Customers Care About | Promise (Target) | Measured From |
| :---: | --- | --- | --- | --- |
| **1** | `slo_monthly_close_delivery` | **Monthly Close Delivery** | **`>= 99%` (`99.0%`)** of complete monthly handovers delivered within **3 business days** (Month 2+; **5–7 business days** for Month-1 Diagnostic pilots) and **`0`** active closes past deadline | `case_records` (`kind = 'decision'`, `recorded_at - effective_at <= 72h`) + active workflow age |
| **2** | `slo_approval_and_stop_availability` | **Approval & Stop-Switch Availability** | **`>= 99.5%`** of valid owner Suspense answers, ACCA signed close approvals, and `CompanyCoordinatorDO`/`GlobalCoordinatorDO` stop-switch actions succeed without `5xx`/timeout | `dsor_audit_decisions` (`operation IN ('approve_close', 'record_owner_answer', 'close_period')`, excluding legitimate `403`/`409` `refused` security blocks) |
| **3** | `slo_unit_cost_guardrail` | **Unit-Cost Guardrail** | Total AI + marginal runtime cost **`<= PKR 380.60 / close`** AND rolling 24h mean cost per job **`<= 2×`** Step 18 baseline (`PKR 0.527 / job` → alert above **`PKR 1.054 / job`**) | `usage` (`SUM(cost_pkr)` per `job_id` / close and rolling 24h `AVG(job_cost_pkr)`) |

---

## 2. Symptom-Only Alert Rules (Zero Noisy Internal-Error Alerts)

We alert **only** on symptoms a customer would feel (or a runaway-cost loop threatening service viability). Transient internal retries that still finish on time and legitimate `403`/`409` security refusals (wrong user, expired signed link, tampered snapshot hash, cross-tenant spoof) **never** page or degrade SLO availability.

| Alert ID | SLO | Severity | Customer Symptom | Firing Condition | Runbook |
| --- | --- | :---: | --- | --- | :---: |
| **`ALERT_CLOSE_RUNNING_LATE`** | `slo_monthly_close_delivery` | `warning` / `critical` | Shops will miss their 3-business-day close promise | On-time rate `< 99.0%` OR any active close past SLA window (`closesCurrentlyLate > 0`) | [`INC-01`](runbook.md#inc-01-month-end-closes-stuck-or-running-late) |
| **`ALERT_APPROVALS_FAILING`** | `slo_approval_and_stop_availability` | `critical` | Owners or ACCA reviewers cannot submit valid answers, sign off closes, or pull the stop switch | Valid approval/stop-switch availability `< 99.5%` (counting `5xx`/timeout/`OUTCOME_UNKNOWN`, never `403`/`409` refusals) | [`INC-02`](runbook.md#inc-02-approvals-or-stop-switch-failing-5xx--timeout) |
| **`ALERT_UNIT_COST_SPIKE`** | `slo_unit_cost_guardrail` | `warning` / `critical` | Runaway retry loop, prompt regression, or unexpected model fallback inflating unit cost | Any close `> PKR 380.60` AI+runtime OR rolling 24h mean job cost `> PKR 1.054 / job` (`2×` baseline) | [`INC-03`](runbook.md#inc-03-unit-cost-spike-or-runaway-retry-loop) |

---

## 3. OpenTelemetry Traces & Logs Tied by `correlationId` (Zero Customer Content)

- **Format:** Standard **W3C Trace Context** (`traceparent: 00-<32-hex traceId>-<16-hex spanId>-01`) and **OTLP/JSON v1** (`resourceSpans → scopeSpans → spans`) via [`src/observability/otel.ts`](../src/observability/otel.ts), plus Cloudflare Workers native `"observability": { "enabled": true, "head_sampling_rate": 1 }` in [`wrangler.jsonc`](../wrangler.jsonc).
- **Automatic Join:** `deriveTraceIdFromCorrelationId(correlationId)` maps every validated `x-correlation-id` (`corr_<16 hex>`) deterministically to a 32-hex OTel `traceId`, joining Worker HTTP, Durable Objects, Workflows, stateless `/mcp`, Queue, and AI Gateway (`x-correlation-id`, `traceparent`, `cf-aig-metadata`) into **one trace**.
- **Zero-PII / Zero-Customer-Content Guarantee:** Every span attribute and structured log line is filtered through `FORBIDDEN_ATTRIBUTE_KEY_REGEX` (stripping `prompt`, `completion`, `receipt`, `supplier`, `phone`, `email`, `cnic`, `iban`, `amount`, `note`, `authorization`, `cookie`, `token`, `secret`) AND `sanitizeStructuredLogEntry()`. AI Gateway sets `cf-aig-skip-cache: true` and `cf-aig-collect-log-payload: false` on all non-public data.

---

## 4. One Complete Job Followed End-to-End by `correlationId`

Verified in `PROD-OTEL-01` ([`step35-production-ready.contract.test.ts`](../test/contract/step35-production-ready.contract.test.ts)) and `LOAD-TRACE-02` ([`step35-production-ready.workers.test.ts`](../test/load/step35-production-ready.workers.test.ts)):

- **Shared `correlationId`:** `corr_step35trace001`
- **Shared OTel `traceId`:** `deriveTraceIdFromCorrelationId('corr_step35trace001')` (identical 32-hex ID across all 5 hops)
- **Shared `jobId`:** `company:org_synth_alpha:close:2026-11`

| Hop | Component | Span Name / Action | Propagation Carrier | Customer PII / Amounts Logged |
| :---: | --- | --- | --- | :---: |
| **1** | Cloudflare Worker (`src/index.ts`) | `http.request` (`POST /api/v1/closes/start`) | `x-correlation-id` + W3C `traceparent` echoed on HTTP response | **None (`0`)** |
| **2** | Durable Object (`src/coordinator/index.ts`) | `durable_object.coordinator` (`lock.acquire` / `coordinator.stop`) | `x-correlation-id` + `traceparent` headers on DO stub fetch & response | **None (`0`)** |
| **3** | Cloudflare Workflow (`src/workflows/monthly-close.ts`) | `workflow.monthly_close` (`monthly_close.run` / `reconcile_accounts`) | `event.payload.correlationId` persisted across durable workflow steps | **None (`0`)** |
| **4** | Stateless MCP Server (`src/mcp/server.ts`) | `mcp.tool_call` (`query_monthly_close_summary`) | `x-correlation-id` + `traceparent` in MCP CORS & response headers | **None (`0`)** |
| **5** | Cloudflare AI Gateway (`src/router/index.ts`) | `ai_gateway.request` (`route_model_call`) | `x-correlation-id`, `traceparent`, `cf-aig-metadata: { orgId, correlationId, traceId }`, `cf-aig-skip-cache: true`, `cf-aig-collect-log-payload: false` | **None (`0`)** |
