/**
 * Step 36 CLI: Monthly Contribution Statement & Provider-Bill Reconciliation (`npm run report:contribution`).
 *
 * Runs at $0.00 against Neon `dev` (or ephemeral Postgres 16 in CI):
 * - Idempotently seeds 4 synthetic shops (`org_synth_s36_shop01`..`04`) via Forced RLS.
 * - Reads monthly `usage` rows per company strictly under `SET LOCAL ROLE ledger_desk_app`
 *   + `set_config('app.current_org_id', ...)`.
 * - Outputs Option B side-by-side statements (Dev Freeze $0.00 actuals + Paid-Pilot $26/mo pro-forma)
 *   plus both `$0.00` actual-bill and synthetic paid-pilot `>5%` bill reconciliations.
 * - Zero PII, zero customer names, never prints connection strings.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import {
  buildMonthlyContributionFromNeon,
  DEV_FREEZE_PLATFORM_COSTS,
  DEV_FREEZE_ZERO_BILLS,
  PAID_PILOT_PLATFORM_COSTS,
  reconcileProviderBills,
  seedStep36SyntheticCohort,
  STEP36_FX_PKR_PER_USD,
  STEP36_SYNTHETIC_ORG_IDS,
  STEP36_SYNTHETIC_REVENUE_PKR,
  SYNTHETIC_PAID_PILOT_BILL_FIXTURE,
} from '../.wrangler/step36-contribution.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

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
  throw new Error('DATABASE_URL not found in env or venture/product/.dev.vars');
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
    // keep strict TLS default
  }
  return { normalized, ssl };
}

const monthArgIdx = process.argv.indexOf('--month');
const month =
  monthArgIdx !== -1 && process.argv[monthArgIdx + 1]
    ? process.argv[monthArgIdx + 1]
    : '2026-11';

const { normalized, ssl } = normalizeUrlAndSsl(loadDatabaseUrl());
const pool = new Pool({ connectionString: normalized, max: 5, ssl });

try {
  const seeded = await seedStep36SyntheticCohort(pool, month);

  const devFreezeStatement = await buildMonthlyContributionFromNeon(pool, {
    month,
    orgIds: [...STEP36_SYNTHETIC_ORG_IDS],
    revenueByOrgPkr: STEP36_SYNTHETIC_REVENUE_PKR,
    reviewerHourlyRatePkr: 2000,
    fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
    platformCosts: DEV_FREEZE_PLATFORM_COSTS,
    datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
  });

  const paidPilotStatement = await buildMonthlyContributionFromNeon(pool, {
    month,
    orgIds: [...STEP36_SYNTHETIC_ORG_IDS],
    revenueByOrgPkr: STEP36_SYNTHETIC_REVENUE_PKR,
    reviewerHourlyRatePkr: 2000,
    fxPkrPerUsd: STEP36_FX_PKR_PER_USD,
    platformCosts: PAID_PILOT_PLATFORM_COSTS,
    datasetLabel: 'Synthetic Dev Statement — Not Real Pilot Usage',
  });

  const actualZeroReconciliation = reconcileProviderBills({
    statementByProviderUsd: {
      google_ai_studio: 0,
      anthropic: 0,
      cloudflare_workers_runtime: 0,
      cloudflare_containers_privacy_filter: 0,
      neon_postgres: 0,
    },
    bills: DEV_FREEZE_ZERO_BILLS,
    thresholdPct: 5,
  });

  const syntheticPaidPilotReconciliation = reconcileProviderBills({
    statementByProviderUsd: paidPilotStatement.statementByProviderUsd,
    bills: SYNTHETIC_PAID_PILOT_BILL_FIXTURE,
    thresholdPct: 5,
  });

  const output = {
    seeded,
    devFreezeStatement,
    paidPilotStatement,
    actualZeroReconciliation,
    syntheticPaidPilotReconciliation,
  };

  console.log(JSON.stringify(output, null, 2));
  if (!actualZeroReconciliation.overallOk || !syntheticPaidPilotReconciliation.overallOk) {
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
