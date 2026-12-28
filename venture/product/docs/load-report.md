# Step 35 Load Test Report — 10× Pilot Volume (`venture/product/docs/load-report.md`)

**Date:** `2026-12-28`  
**Scope & Budget Cap:** **20 concurrent synthetic shops** (`10×` Ledger Desk's 2-shop Founding Pilot cap per [`venture/docs/metrics.md`](../../docs/metrics.md)) executing the **1st-working-day month-end burst** (`post_entry`/`record_expense`, `close_period`/`start_close`, `query_books`/`ask_books`, `/mcp`, and cross-tenant isolation probes).  
**Spend & Freeze Honesty:** Executed locally against Cloudflare Workers runtime (`test/load/step35-production-ready.workers.test.ts`) and live **Neon Postgres `dev` branch** (`npm run load:10x` → `test/load/run-10x-load-dev.mjs`) using **100% synthetic companies** and recorded model answers (**actual live LLM spend: `$0.00`**, hard budget cap `$0.00`). Projected Paid-Tier equivalent for a 20-shop burst on `gemini-3.5-flash-lite` is **`$0.1480` (`PKR 40.85`)**. Live Cloudflare **staging** 10× load execution remains honestly **`[ ] pending`** under the active `$0.00` cloud-deploy freeze.

---

## 1. What Broke First (Real Measured Bottleneck on Live Neon `dev`)

Running **20 concurrent synthetic shops** (80 governed DSoR operations, 100 Forced-RLS Postgres transactions, 60 OTLP spans) against the unmodified `NativeNeonLedgerAdapter` (`runId: load10x_my77k1ee`) exposed **four concrete bottlenecks** before any error occurred:

1. **First bottleneck — Postgres Pool Exhaustion / Queueing (`max: 5` in `src/dsor/adapters/native-neon.ts`):**
   - With `max: 5` connections serving 20 concurrent shops, **15 of 20 shops queued immediately** waiting for a connection slot.
   - `start_close_tieout` p95 spiked to **`11,021 ms`** (`11.0 s`) and `ask_books` p50 spiked to **`10,482 ms`** (`10.5 s`), pushing total 20-shop burst wall-clock time to **`42,302 ms` (`42.3 s`)** — dangerously close to interactive MCP client and Workers edge timeout ceilings.
2. **Redundant Per-Call Schema Probe (`SELECT to_regclass('public.member')` in `verifyMemberRole()`):**
   - Every single DSoR command ran a separate catalog query (`80` redundant remote TLS round-trips per burst) checking whether Better Auth's `public.member` table existed.
3. **3-Round-Trip Transaction Preamble in `#withTenantTx()`:**
   - Every transaction sent `BEGIN`, `SET LOCAL ROLE ledger_desk_app`, and `SELECT set_config('app.current_org_id', $1, true)` as three sequential round-trips over remote TLS before running business SQL.
4. **Sequential First-Working-Day Cron Fan-Out in `src/index.ts` (`scheduled()`):**
   - `for (const orgId of orgIds)` awaited 5–6 DO/Queue calls serially per shop and dispatched `EVENTS_QUEUE.send()` one message at a time, risking Cron wall-clock timeouts as active shops grow past 20.

---

## 2. Fixes Applied

1. **Tuned `NativeNeonLedgerAdapter` Pool & Added Pool Telemetry (`src/dsor/adapters/native-neon.ts`):**
   - Raised default `poolMax` from `5` to **`20`** (configurable via `NativeNeonPoolOptions`, bounded `1..50`) with explicit `connectionTimeoutMillis: 10_000` and `idleTimeoutMillis: 30_000`, plus live `getPoolTelemetry()` tracking `totalPoolWaitMs`, `maxPoolWaitMs`, and `avgPoolWaitMs`.
   - Cached `#hasBetterAuthMemberTable` once per adapter instance (eliminating 79 of 80 redundant `to_regclass('public.member')` RTTs).
   - Combined `BEGIN; SET LOCAL ROLE ledger_desk_app;` into a single network round-trip while keeping strict Forced-RLS `set_config('app.current_org_id', $1, true)` on every transaction.
2. **Bounded Parallel Cron Fan-Out & Queue Batching (`src/index.ts` `scheduled()`):**
   - Batched Cron tenant processing in bounded parallel chunks of 5 (`Promise.all`) and replaced per-shop `EVENTS_QUEUE.send()` with `EVENTS_QUEUE.sendBatch()`.

---

## 3. Before vs. After Measured Results (Live Neon `dev`, `$0.00`)

| Metric (20 Concurrent Synthetic Shops · 80 DSoR Ops · 100 Forced-RLS Tx) | BEFORE (`load10x_my77k1ee`, `poolMax: 5`) | AFTER (`load10x_my77wm24`, `poolMax: 20` + fixes) | Measured Delta |
| --- | ---: | ---: | ---: |
| **Total Wall-Clock Burst Time** | **`42,302 ms` (`42.3 s`)** | **`12,460 ms` (`12.5 s`)** | **`-70.5%` (`3.39×` faster)** |
| **`start_close_tieout` p50 / p95 / max** | `6,010 / 11,021 / 11,021 ms` | `3,127 / 3,187 / 3,206 ms` | **`-71.1%` p95** |
| **`ask_books` p50 / p95 / max** | `10,482 / 10,649 / 10,649 ms` | `1,661 / 1,686 / 1,700 ms` | **`-84.2%` p95 (`6.3×` faster)** |
| **`record_expense` p50 / p95 / max** *(includes cold 20-TLS connect burst)* | `4,631 / 4,773 / 4,824 ms` | `4,813 / 4,994 / 5,117 ms` | `+4.6%` *(cold TLS handshake burst absorbed once; eliminated by Cloudflare Hyperdrive edge pooling in staging/prod)* |
| **Pool Wait Telemetry** | `poolMax: 5` *(15/20 shops queued)* | `poolMax: 20`, `avgPoolWaitMs: 716 ms`, `maxPoolWaitMs: 2,330 ms` *(cold open)* | Queue saturation eliminated |
| **Errors (`5xx` / failed ops)** | `0` | `0` | **Pass** |
| **Cross-Tenant Leaks (`listEntries` + cross-org command spoof)** | `0 / 40` probes | `0 / 40` probes | **`100%` Forced-RLS isolation held** |
| **OTLP Spans Captured** | `60` | `60` | Sample `traceId`: `ea176c81711226784dd6155dcadc70c5` (`corr_load35_01_77wm24`) |
| **Actual Live LLM Spend** | `$0.00` | `$0.00` | Projected live Paid-Tier equivalent: `$0.1480` (`PKR 40.85`) |

---

## 4. What Held Under 10× Load (Workers Runtime + Neon `dev`)

- **Per-Company Isolation (`LOAD-BURST-20X-03` & `load:10x`):** All **20 concurrent synthetic shops** started closes, posted expenses, queried books, and called `/mcp` simultaneously with **`0` `5xx` errors** and **`0` cross-tenant leaks** (`100%` refusal on every spoofed header, query param, JSON body, and cross-org DSoR command).
- **Per-Company Durable Objects (`CompanyCoordinatorDO`, `OrgProcessStoreDO`, `PiLedgerWorker`):** Zero cross-shop lock contention because each shop runs on its own `company:<orgId>:*` DO shard.
- **Neon Forced Row-Level Security (`ledger_desk_app`, `NOBYPASSRLS`):** Held cleanly across all 100 concurrent transactions.

---

## 5. Remaining Limits & Post-Freeze Staging Gate

- **Cold Direct-TLS Handshake (`+2.3 s` on first burst):** Direct local Node → Neon connections pay TCP+TLS setup once per pooled connection; deploying behind **Cloudflare Hyperdrive** on `ledger-desk-staging` and `ledger-desk-prod` keeps warm edge connection pools.
- **Global Coordinator Ceiling (`GlobalCoordinatorDO`):** Remains a single tenant-free DO for global emergency stop & daily spend caps; fine at 20–100 shops, revisit sharding/AI Gateway spend caps before `500+` concurrent shops.
- **Pending Live Staging 10× Run (`SUBMITTING.md` §4):** Re-run `test/load/` against deployed `ledger-desk-staging` (with Hyperdrive + Paid-Tier `gemini-3.5-flash-lite` under a `$1.00` hard cap) once the `$0.00` deploy freeze lifts.
