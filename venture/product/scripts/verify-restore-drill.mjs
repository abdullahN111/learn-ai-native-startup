/**
 * Step 35: Automated Neon Restore-Drill Verification Script (`scripts/verify-restore-drill.mjs`).
 *
 * Usage:
 *   - Local synthetic dry-run against Neon `dev` (`$0.00`):
 *       node scripts/verify-restore-drill.mjs --org org_synth_alpha --month 2026-11
 *   - Real PITR restored-branch verification (founder supplies restored branch URL via env):
 *       $env:RESTORE_TARGET_DATABASE_URL = "<NEON_RESTORED_BRANCH_URL>"
 *       node scripts/verify-restore-drill.mjs --org org_synth_alpha --month 2026-11
 *
 * Never prints or logs connection strings. Executes strictly under `ledger_desk_app` Forced RLS.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import {
  captureCompanyMonthSnapshot,
  compareRestoreSnapshots,
} from '../.wrangler/restore-verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

function loadEnvUrl(varName) {
  if (process.env[varName]?.trim()) {
    return process.env[varName].trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === varName && val) return val;
    }
  }
  return undefined;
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

function parseArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const orgId = parseArg('--org', 'org_synth_alpha');
const month = parseArg('--month', '2026-11');

const sourceUrl = loadEnvUrl('DATABASE_URL');
if (!sourceUrl) {
  console.error('ERROR: DATABASE_URL not found in env or venture/product/.dev.vars');
  process.exit(1);
}
const targetUrl = loadEnvUrl('RESTORE_TARGET_DATABASE_URL') ?? sourceUrl;
const isSameBranchDryRun = targetUrl === sourceUrl;

const srcCfg = normalizeUrlAndSsl(sourceUrl);
const dstCfg = normalizeUrlAndSsl(targetUrl);

const srcClient = new Client({ connectionString: srcCfg.normalized, ssl: srcCfg.ssl });
const dstClient = new Client({ connectionString: dstCfg.normalized, ssl: dstCfg.ssl });

await srcClient.connect();
await dstClient.connect();
try {
  const sourceSnap = await captureCompanyMonthSnapshot(srcClient, orgId, month);
  const restoredSnap = await captureCompanyMonthSnapshot(dstClient, orgId, month);
  const comparison = compareRestoreSnapshots(sourceSnap, restoredSnap);

  const report = {
    mode: isSameBranchDryRun
      ? 'synthetic_dev_dry_run (live PITR branch restore pending founder Neon CLI/Console execution)'
      : 'live_pitr_branch_verification',
    orgId,
    month,
    verifiedAt: new Date().toISOString(),
    counts: restoredSnap.counts,
    ledgerNetMinorSum: restoredSnap.ledgerNetMinorSum,
    checksumSha256: restoredSnap.checksumSha256,
    comparison,
  };

  console.log(JSON.stringify(report, null, 2));
  if (!comparison.ok) {
    process.exitCode = 1;
  }
} finally {
  await srcClient.end();
  await dstClient.end();
}
