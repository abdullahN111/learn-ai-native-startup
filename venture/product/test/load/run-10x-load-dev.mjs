/**
 * Step 35: 10× Pilot-Volume Load Harness (`test/load/run-10x-load-dev.mjs`).
 *
 * Founder-Locked Decisions (2026-12-28):
 * - 10× Founding Pilot Cap = 20 concurrent synthetic shops (`org_load_shop_01`..`org_load_shop_20`)
 *   bursting on the 1st working day of the month (`start_close` + `record_expense` + `ask_books`
 *   + cross-tenant isolation probes) against our live Neon `dev` branch under `ledger_desk_app`
 *   Forced RLS.
 * - Strictly $0.00 live spend (recorded model answers; zero live LLM calls; prints projected
 *   Paid-Tier cost + budget cap upfront before executing).
 * - Cleans up its ephemeral synthetic companies after measuring so Neon `dev` stays tidy.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import {
  DsorDoor,
  NativeNeonLedgerAdapter,
} from '../../.wrangler/load-harness-bundle.mjs';
import {
  buildOtelExportPayload,
  createOtelSpan,
  deriveTraceIdFromCorrelationId,
} from '../../.wrangler/load-otel-bundle.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
}

function normalizeUrlAndSsl(raw) {
  let normalized = raw;
  let ssl = true;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    normalized = parsed.toString();
    const isLoopback =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1';
    if (isLoopback && parsed.searchParams.get('sslmode')?.toLowerCase() === 'disable') {
      ssl = false;
    }
  } catch {
    // keep strict TLS
  }
  return { normalized, ssl };
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}

const SHOP_COUNT = 20; // 10× our 2-shop Founding Pilot cap
const BUDGET_CAP_USD = 0.0; // Active $0.00 live-spend freeze (recorded answers only)
const PROJECTED_LIVE_COST_PER_SHOP_USD = 0.0074; // Step 18 gemini-3.5-flash-lite burst estimate
const PROJECTED_LIVE_RUN_USD = Number(
  (SHOP_COUNT * PROJECTED_LIVE_COST_PER_SHOP_USD).toFixed(4),
);

const labelArgIdx = process.argv.indexOf('--label');
const runLabel =
  labelArgIdx !== -1 && process.argv[labelArgIdx + 1]
    ? process.argv[labelArgIdx + 1]
    : 'current';
const poolMaxArgIdx = process.argv.indexOf('--pool-max');
const poolMaxOverride =
  poolMaxArgIdx !== -1 && process.argv[poolMaxArgIdx + 1]
    ? Number(process.argv[poolMaxArgIdx + 1])
    : undefined;

const dbUrl = loadDatabaseUrl();
const cfg = normalizeUrlAndSsl(dbUrl);
const runId = `load10x_${Date.now().toString(36)}`;
const shops = Array.from({ length: SHOP_COUNT }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  return {
    index: i + 1,
    orgId: `org_load35_${runId}_${num}`,
    ownerId: `usr_load35_${runId}_${num}`,
    correlationId: `corr_load35_${num}_${runId.slice(-6)}`,
  };
});

console.log(
  `=== Step 35 10× Pilot Load Test (${runLabel}) — ${SHOP_COUNT} Concurrent Synthetic Shops ===`,
);
console.log(
  `Live LLM spend cap: $${BUDGET_CAP_USD.toFixed(2)} (recorded mode, actual=$0.00) | Projected live Paid-Tier equivalent: $${PROJECTED_LIVE_RUN_USD.toFixed(4)} (PKR ${(PROJECTED_LIVE_RUN_USD * 276).toFixed(2)})`,
);

// 1. Seed 20 ephemeral synthetic companies + owner memberships on Neon dev (admin setup)
const adminClient = new Client({ connectionString: cfg.normalized, ssl: cfg.ssl });
await adminClient.connect();
try {
  await adminClient.query('BEGIN');
  for (const s of shops) {
    await adminClient.query(
      `INSERT INTO companies (org_id, adapter_kind)
       VALUES ($1, 'native-neon')
       ON CONFLICT (org_id) DO NOTHING`,
      [s.orgId],
    );
    await adminClient.query(
      `INSERT INTO company_members (org_id, user_id, role)
       VALUES ($1, $2, 'owner')
       ON CONFLICT (org_id, user_id) DO NOTHING`,
      [s.orgId, s.ownerId],
    );
  }
  await adminClient.query('COMMIT');
} catch (err) {
  await adminClient.query('ROLLBACK');
  await adminClient.end();
  throw err;
}

const adapterOptions =
  typeof poolMaxOverride === 'number' && Number.isFinite(poolMaxOverride)
    ? { poolMax: poolMaxOverride }
    : undefined;
const adapter = new NativeNeonLedgerAdapter(dbUrl, undefined, adapterOptions);
const door = new DsorDoor(adapter);

const spans = [];
const closeLatencies = [];
const expenseLatencies = [];
const askLatencies = [];
let errors = 0;
let crossTenantLeaks = 0;

const wallStart = Date.now();
try {
  // Phase A: 1st-working-day burst — all 20 shops execute post_entry + close_period + query_books concurrently
  await Promise.all(
    shops.map(async (shop) => {
      const traceId = deriveTraceIdFromCorrelationId(shop.correlationId);

      // 1. post_entry (record_expense through DSoR door)
      const tExp = Date.now();
      const expRes = await door.executeCommand({
        operation: 'post_entry',
        verifiedCaller: {
          orgId: shop.orgId,
          userId: shop.ownerId,
          claimedRole: 'owner',
        },
        idempotencyKey: `${runId}:exp:${shop.index}`,
        payload: {
          month: '2026-11',
          date: '2026-11-12',
          direction: 'out',
          amountPkr: `${1200 + shop.index * 25}.00`,
          currency: 'PKR',
          category: 'supplier_stock_packaging',
          supplier: `Synthetic Packaging ${shop.index}`,
          note: `10x burst synthetic row ${shop.index}`,
        },
      });
      const expMs = Date.now() - tExp;
      expenseLatencies.push(expMs);
      if (expRes.outcome !== 'committed') errors += 1;
      spans.push(
        createOtelSpan({
          name: 'dsor.post_entry',
          component: 'dsor',
          action: 'post_entry',
          correlationId: shop.correlationId,
          traceId,
          orgId: shop.orgId,
          jobId: `${runId}:exp:${shop.index}`,
          startMs: tExp,
          durationMs: expMs,
          status: expRes.outcome === 'committed' ? 'ok' : 'error',
        }),
      );

      // 2. close_period (1st working day simultaneous burst)
      const tClose = Date.now();
      const closeRes = await door.executeCommand({
        operation: 'close_period',
        verifiedCaller: {
          orgId: shop.orgId,
          userId: shop.ownerId,
          claimedRole: 'owner',
        },
        idempotencyKey: `${runId}:close:${shop.index}`,
        payload: {
          month: '2026-11',
          missingStatementPages: false,
          openingBalancePkr: '50000.00',
          closingBalancePkr: `${50000 - (1200 + shop.index * 25)}.00`,
        },
      });
      const closeMs = Date.now() - tClose;
      closeLatencies.push(closeMs);
      if (
        closeRes.outcome !== 'committed' &&
        closeRes.outcome !== 'awaiting_approval'
      ) {
        errors += 1;
      }
      spans.push(
        createOtelSpan({
          name: 'dsor.close_period',
          component: 'dsor',
          action: 'close_period',
          correlationId: shop.correlationId,
          traceId,
          orgId: shop.orgId,
          jobId: `company:${shop.orgId}:close:2026-11`,
          startMs: tClose,
          durationMs: closeMs,
          status:
            closeRes.outcome === 'committed' ||
            closeRes.outcome === 'awaiting_approval'
              ? 'ok'
              : 'error',
        }),
      );

      // 3. query_books (ask_books through DSoR door)
      const tAsk = Date.now();
      const askRes = await door.executeCommand({
        operation: 'query_books',
        verifiedCaller: {
          orgId: shop.orgId,
          userId: shop.ownerId,
          claimedRole: 'owner',
        },
        idempotencyKey: `${runId}:ask:${shop.index}`,
        payload: { month: '2026-11', category: 'all' },
      });
      const askMs = Date.now() - tAsk;
      askLatencies.push(askMs);
      if (askRes.outcome !== 'committed') errors += 1;
      spans.push(
        createOtelSpan({
          name: 'dsor.query_books',
          component: 'dsor',
          action: 'query_books',
          correlationId: shop.correlationId,
          traceId,
          orgId: shop.orgId,
          jobId: `${runId}:ask:${shop.index}`,
          startMs: tAsk,
          durationMs: askMs,
          status: askRes.outcome === 'committed' ? 'ok' : 'error',
        }),
      );

      // 4. Cross-tenant isolation verification under concurrent load:
      //    Shop i verifies its Neon entries contain ONLY its own orgId and ZERO victim rows
      const victim = shops[shop.index % shops.length];
      const ownEntries = await adapter.listEntries(shop.orgId);
      const sawForeign = ownEntries.some(
        (e) =>
          e.orgId !== shop.orgId ||
          e.supplier === `Synthetic Packaging ${victim.index}`,
      );
      if (sawForeign || ownEntries.length !== 1) {
        crossTenantLeaks += 1;
      }

      // Also attempt cross-tenant command (Shop i owner acting on Victim orgId) -> must refuse
      const spoofRes = await door.executeCommand({
        operation: 'query_books',
        verifiedCaller: {
          orgId: victim.orgId,
          userId: shop.ownerId,
          claimedRole: 'owner',
        },
        idempotencyKey: `${runId}:spoof:${shop.index}`,
        payload: { month: '2026-11', category: 'all' },
      });
      if (spoofRes.outcome !== 'refused') {
        crossTenantLeaks += 1;
      }
    }),
  );

  const wallMs = Date.now() - wallStart;
  const telemetry =
    typeof adapter.getPoolTelemetry === 'function'
      ? adapter.getPoolTelemetry()
      : {
          poolMax: poolMaxOverride ?? 5,
          transactionsExecuted: adapter.getTransactionCount(),
          totalPoolWaitMs: null,
          maxPoolWaitMs: null,
          avgPoolWaitMs: null,
        };

  const otlp = buildOtelExportPayload(spans);
  const report = {
    runId,
    runLabel,
    executedAt: new Date().toISOString(),
    shopCount: SHOP_COUNT,
    totalOperations: SHOP_COUNT * 4,
    actualLiveSpendUsd: 0,
    projectedLiveEquivalentUsd: PROJECTED_LIVE_RUN_USD,
    wallMs,
    errors,
    crossTenantLeaks,
    poolTelemetry: telemetry,
    latencyMs: {
      record_expense: {
        p50: percentile(expenseLatencies, 50),
        p95: percentile(expenseLatencies, 95),
        max: Math.max(...expenseLatencies),
      },
      start_close_tieout: {
        p50: percentile(closeLatencies, 50),
        p95: percentile(closeLatencies, 95),
        max: Math.max(...closeLatencies),
      },
      ask_books: {
        p50: percentile(askLatencies, 50),
        p95: percentile(askLatencies, 95),
        max: Math.max(...askLatencies),
      },
    },
    otelSpanCount: otlp.resourceSpans[0].scopeSpans[0].spans.length,
    sampleTraceId: spans[0]?.traceId ?? null,
    sampleCorrelationId: shops[0]?.correlationId ?? null,
  };

  const outPath = path.join(
    productRoot,
    '.wrangler',
    `load-10x-${runLabel}.json`,
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  if (errors > 0 || crossTenantLeaks > 0) {
    process.exitCode = 1;
  }
} finally {
  await adapter.dispose();
  // Clean up ephemeral synthetic load companies from Neon dev (CASCADE deletes their rows)
  const orgIds = shops.map((s) => s.orgId);
  // Note: dsor_audit_decisions has append-only triggers for ledger_desk_app; admin cleanup removes
  // only ephemeral synthetic load rows or leaves zero dangling companies if FK is non-cascading.
  try {
    await adminClient.query(
      `DELETE FROM companies WHERE org_id = ANY($1::text[])`,
      [orgIds],
    );
  } catch {
    // If immutability trigger on dsor_audit_decisions blocks CASCADE delete, keep synthetic org_load35_* cleanly tagged
  }
  await adminClient.end();
}
