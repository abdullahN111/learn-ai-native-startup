/**
 * Step 25 Phase 2 — Weekly Report Script on 50 Synthetic Jobs (Neon `dev` Branch).
 *
 * Seeds exactly 50 distinct synthetic jobs across 5 synthetic shops (`org_synth_m25_shop01`..`05`)
 * and 5 weekly cohorts on Neon `dev`, writing every usage row strictly through
 * `NativeNeonUsageAdapter` (NOBYPASSRLS `ledger_desk_app` + Forced RLS), then executes
 * `src/usage/weekly-report.sql` and `src/usage/weekly-cohort-report.sql` to produce
 * `venture/product/docs/weekly-report-baseline.md`.
 *
 * PRIVACY & COST RAIL:
 * - 100% synthetic made-up jobs (`org_synth_m25_*`), zero PII, zero real PILOT-01 data.
 * - $0.00 cost, zero live LLM calls (uses Step 16 measured `gemini-3.5-flash-lite` token profile).
 * - Permanently labeled as a **Synthetic Dev Baseline**; real pilot telemetry starts in Step 26.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import {
  computeUsageCost,
  NativeNeonUsageAdapter,
  type AcceptedOrCorrected,
  type RecordUsageInput,
} from '../src/usage/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    const content = fs.readFileSync(devVarsPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error(
    'DATABASE_URL not found in process.env or venture/product/.dev.vars.',
  );
}

function normalizePgUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

function addDaysIso(baseIso: string, days: number, extraHours = 10): string {
  const d = new Date(baseIso);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(extraHours, 0, 0, 0);
  return d.toISOString();
}

interface SynthShopPlan {
  readonly orgId: string;
  readonly signupAt: string;
  readonly note: string;
}

const SYNTH_SHOPS: readonly SynthShopPlan[] = [
  {
    orgId: 'org_synth_m25_shop01',
    signupAt: '2026-10-12T08:00:00.000Z',
    note: 'Activated Day 4, retained D7 & D30 (high-autonomy shop)',
  },
  {
    orgId: 'org_synth_m25_shop02',
    signupAt: '2026-10-19T08:00:00.000Z',
    note: 'Activated Day 5 (corrected M1), retained D7 & D30 (accepted M2)',
  },
  {
    orgId: 'org_synth_m25_shop03',
    signupAt: '2026-10-26T08:00:00.000Z',
    note: 'Activated Day 6, retained D7, dropped before D30 close',
  },
  {
    orgId: 'org_synth_m25_shop04',
    signupAt: '2026-11-02T08:00:00.000Z',
    note: 'Activated Day 5, quiet D5-D9 (month-end-only), retained D30',
  },
  {
    orgId: 'org_synth_m25_shop05',
    signupAt: '2026-11-09T08:00:00.000Z',
    note: 'Non-activated false positive: partial expenses + ask_books only, 0 closes',
  },
];

function build50SyntheticJobs(): RecordUsageInput[] {
  const rows: RecordUsageInput[] = [];

  const pushModelJob = (params: {
    orgId: string;
    jobId: string;
    corrId: string;
    channel: 'worker' | 'mcp' | 'whatsapp';
    workKind: string;
    tokensIn: number;
    tokensOut: number;
    runtimeUsd: number;
    outcome: AcceptedOrCorrected;
    reviewMinutes?: number | null;
    createdAt: string;
  }) => {
    const cost = computeUsageCost({
      model: 'gemini-3.5-flash-lite',
      tokensIn: params.tokensIn,
      tokensOut: params.tokensOut,
      runtimeUsd: params.runtimeUsd,
    });
    rows.push({
      orgId: params.orgId,
      jobId: params.jobId,
      correlationId: params.corrId,
      channel: params.channel,
      callKind: 'model_call',
      workKind: params.workKind,
      model: 'gemini-3.5-flash-lite',
      tokensIn: params.tokensIn,
      tokensOut: params.tokensOut,
      costUsd: cost.costUsd,
      costPkr: cost.costPkr,
      reviewMinutes: params.reviewMinutes ?? null,
      acceptedOrCorrected: params.outcome,
      createdAt: params.createdAt,
    });
  };

  // Option A multi-row close job: 1 model_call (tie-out summary) + 1 deterministic_step (ACCA signoff)
  const pushCloseJob = (params: {
    orgId: string;
    jobId: string;
    corrId: string;
    outcome: 'accepted' | 'corrected';
    reviewMinutes: number;
    createdAt: string;
  }) => {
    const aiCost = computeUsageCost({
      model: 'gemini-3.5-flash-lite',
      tokensIn: 1841,
      tokensOut: 320,
      runtimeUsd: 0.0025,
    });
    rows.push({
      orgId: params.orgId,
      jobId: params.jobId,
      correlationId: params.corrId,
      channel: 'worker',
      callKind: 'model_call',
      workKind: 'start_close_tieout',
      model: 'gemini-3.5-flash-lite',
      tokensIn: 1841,
      tokensOut: 320,
      costUsd: aiCost.costUsd,
      costPkr: aiCost.costPkr,
      reviewMinutes: null,
      acceptedOrCorrected: params.outcome,
      createdAt: params.createdAt,
    });
    const detCost = computeUsageCost({
      model: 'deterministic-code',
      tokensIn: 0,
      tokensOut: 0,
      runtimeUsd: 0.0003,
    });
    rows.push({
      orgId: params.orgId,
      jobId: params.jobId,
      correlationId: params.corrId,
      channel: 'workflow',
      callKind: 'deterministic_step',
      workKind: 'monthly_close_signoff',
      model: 'deterministic-code',
      tokensIn: 0,
      tokensOut: 0,
      costUsd: detCost.costUsd,
      costPkr: detCost.costPkr,
      reviewMinutes: params.reviewMinutes,
      acceptedOrCorrected: params.outcome,
      createdAt: params.createdAt,
    });
  };

  // --- Shop 01 (10 distinct jobs: 2 closes + 5 expenses + 3 ask_books) ---
  {
    const s = SYNTH_SHOPS[0]!;
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s01_01', corrId: 'corr_m25_s01_01', outcome: 'accepted', reviewMinutes: 21, createdAt: addDaysIso(s.signupAt, 4) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_02', corrId: 'corr_m25_s01_02', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 11) }); // Day +7 after activation
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_03', corrId: 'corr_m25_s01_03', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 15) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_04', corrId: 'corr_m25_s01_04', channel: 'worker', workKind: 'record_expense_petty_edge', tokensIn: 1495, tokensOut: 195, runtimeUsd: 0.0005, outcome: 'corrected', reviewMinutes: 3, createdAt: addDaysIso(s.signupAt, 19) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_05', corrId: 'corr_m25_s01_05', channel: 'mcp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 24) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_06', corrId: 'corr_m25_s01_06', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 29) });
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s01_07', corrId: 'corr_m25_s01_07', outcome: 'accepted', reviewMinutes: 18, createdAt: addDaysIso(s.signupAt, 34) }); // Day +30 after activation
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_08', corrId: 'corr_m25_s01_08', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 12) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_09', corrId: 'corr_m25_s01_09', channel: 'worker', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 22) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s01_10', corrId: 'corr_m25_s01_10', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 35) });
  }

  // --- Shop 02 (10 distinct jobs: 2 closes + 5 expenses/answers + 3 ask_books) ---
  {
    const s = SYNTH_SHOPS[1]!;
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s02_01', corrId: 'corr_m25_s02_01', outcome: 'corrected', reviewMinutes: 31, createdAt: addDaysIso(s.signupAt, 5) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_02', corrId: 'corr_m25_s02_02', channel: 'mcp', workKind: 'record_owner_answer', tokensIn: 1495, tokensOut: 195, runtimeUsd: 0.0005, outcome: 'corrected', reviewMinutes: 4, createdAt: addDaysIso(s.signupAt, 11) }); // Day +6 after activation
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_03', corrId: 'corr_m25_s02_03', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 16) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_04', corrId: 'corr_m25_s02_04', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 21) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_05', corrId: 'corr_m25_s02_05', channel: 'worker', workKind: 'record_expense_petty_edge', tokensIn: 1495, tokensOut: 195, runtimeUsd: 0.0005, outcome: 'corrected', reviewMinutes: 2.5, createdAt: addDaysIso(s.signupAt, 26) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_06', corrId: 'corr_m25_s02_06', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 31) });
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s02_07', corrId: 'corr_m25_s02_07', outcome: 'accepted', reviewMinutes: 23, createdAt: addDaysIso(s.signupAt, 36) }); // Day +31 after activation
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_08', corrId: 'corr_m25_s02_08', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 14) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_09', corrId: 'corr_m25_s02_09', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 28) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s02_10', corrId: 'corr_m25_s02_10', channel: 'worker', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 37) });
  }

  // --- Shop 03 (10 distinct jobs: 1 close + 6 expenses + 3 ask_books; retained D7, churned before D30) ---
  {
    const s = SYNTH_SHOPS[2]!;
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s03_01', corrId: 'corr_m25_s03_01', outcome: 'accepted', reviewMinutes: 26, createdAt: addDaysIso(s.signupAt, 6) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_02', corrId: 'corr_m25_s03_02', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 14) }); // Day +8 after activation
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_03', corrId: 'corr_m25_s03_03', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 17) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_04', corrId: 'corr_m25_s03_04', channel: 'worker', workKind: 'record_expense_petty_edge', tokensIn: 1495, tokensOut: 195, runtimeUsd: 0.0005, outcome: 'corrected', reviewMinutes: 5, createdAt: addDaysIso(s.signupAt, 19) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_05', corrId: 'corr_m25_s03_05', channel: 'mcp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 21) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_06', corrId: 'corr_m25_s03_06', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'corrected', reviewMinutes: 3.5, createdAt: addDaysIso(s.signupAt, 23) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_07', corrId: 'corr_m25_s03_07', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'pending', createdAt: addDaysIso(s.signupAt, 24) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_08', corrId: 'corr_m25_s03_08', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 15) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_09', corrId: 'corr_m25_s03_09', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 20) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s03_10', corrId: 'corr_m25_s03_10', channel: 'worker', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 25) });
  }

  // --- Shop 04 (10 distinct jobs: 2 closes + 5 expenses + 3 ask_books; quiet D5-D9, retained D30!) ---
  {
    const s = SYNTH_SHOPS[3]!;
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s04_01', corrId: 'corr_m25_s04_01', outcome: 'accepted', reviewMinutes: 24, createdAt: addDaysIso(s.signupAt, 5) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_02', corrId: 'corr_m25_s04_02', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 25) }); // Quiet during days 5-9
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_03', corrId: 'corr_m25_s04_03', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 27) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_04', corrId: 'corr_m25_s04_04', channel: 'worker', workKind: 'record_expense_petty_edge', tokensIn: 1495, tokensOut: 195, runtimeUsd: 0.0005, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 29) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_05', corrId: 'corr_m25_s04_05', channel: 'mcp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'corrected', reviewMinutes: 3, createdAt: addDaysIso(s.signupAt, 31) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_06', corrId: 'corr_m25_s04_06', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 32) });
    pushCloseJob({ orgId: s.orgId, jobId: 'job_m25_s04_07', corrId: 'corr_m25_s04_07', outcome: 'accepted', reviewMinutes: 19, createdAt: addDaysIso(s.signupAt, 34) }); // Day +29 after activation
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_08', corrId: 'corr_m25_s04_08', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 26) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_09', corrId: 'corr_m25_s04_09', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 33) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s04_10', corrId: 'corr_m25_s04_10', channel: 'worker', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 35) });
  }

  // --- Shop 05 (10 distinct jobs: 0 closes + 5 partial expenses + 5 ask_books -> NOT activated) ---
  {
    const s = SYNTH_SHOPS[4]!;
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_01', corrId: 'corr_m25_s05_01', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'pending', createdAt: addDaysIso(s.signupAt, 1) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_02', corrId: 'corr_m25_s05_02', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'pending', createdAt: addDaysIso(s.signupAt, 2) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_03', corrId: 'corr_m25_s05_03', channel: 'worker', workKind: 'record_expense_petty_edge', tokensIn: 1495, tokensOut: 195, runtimeUsd: 0.0005, outcome: 'corrected', reviewMinutes: 4, createdAt: addDaysIso(s.signupAt, 3) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_04', corrId: 'corr_m25_s05_04', channel: 'mcp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'accepted', createdAt: addDaysIso(s.signupAt, 4) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_05', corrId: 'corr_m25_s05_05', channel: 'whatsapp', workKind: 'record_expense_receipt', tokensIn: 1628, tokensOut: 240, runtimeUsd: 0.0008, outcome: 'pending', createdAt: addDaysIso(s.signupAt, 5) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_06', corrId: 'corr_m25_s05_06', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 1) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_07', corrId: 'corr_m25_s05_07', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 2) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_08', corrId: 'corr_m25_s05_08', channel: 'worker', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 3) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_09', corrId: 'corr_m25_s05_09', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 4) });
    pushModelJob({ orgId: s.orgId, jobId: 'job_m25_s05_10', corrId: 'corr_m25_s05_10', channel: 'mcp', workKind: 'ask_books', tokensIn: 1227, tokensOut: 200, runtimeUsd: 0.0004, outcome: 'not_applicable', createdAt: addDaysIso(s.signupAt, 6) });
  }

  return rows;
}

async function main(): Promise<void> {
  const dbUrl = normalizePgUrl(loadDatabaseUrl());
  const pool = new Pool({ connectionString: dbUrl, ssl: true });
  const adapter = new NativeNeonUsageAdapter(dbUrl);
  const orgIds = SYNTH_SHOPS.map((s) => s.orgId);

  try {
    // 1. Idempotent reset of strictly synthetic `org_synth_m25_*` shops
    await pool.query('DELETE FROM companies WHERE org_id = ANY($1)', [orgIds]);
    for (const shop of SYNTH_SHOPS) {
      await pool.query(
        `INSERT INTO companies (org_id, adapter_kind, created_at)
         VALUES ($1, 'native-neon', $2)`,
        [shop.orgId, shop.signupAt],
      );
    }

    // 2. Write all 50 synthetic jobs (57 Option A rows) strictly via Forced-RLS NativeNeonUsageAdapter
    const usageRows = build50SyntheticJobs();
    for (const row of usageRows) {
      await adapter.recordUsage(row);
    }

    // 3. Run the two production SQL queries against Neon `dev`
    const summarySql = fs.readFileSync(
      path.join(productRoot, 'src/usage/weekly-report.sql'),
      'utf8',
    );
    const cohortSql = fs.readFileSync(
      path.join(productRoot, 'src/usage/weekly-cohort-report.sql'),
      'utf8',
    );

    const summaryRes = await pool.query<{
      active_companies: number;
      total_jobs: number;
      accepted_jobs: number;
      corrected_jobs: number;
      pending_jobs: number;
      not_applicable_jobs: number;
      verified_autonomy_rate_pct: string | null;
      avg_cost_usd_per_job: string;
      avg_cost_pkr_per_job: string;
      total_cost_pkr: string;
      avg_review_minutes: string | null;
    }>(summarySql, [orgIds]);

    const cohortRes = await pool.query<{
      cohort_week: string;
      onboarded_shops: number;
      activated_shops: number;
      activation_rate_pct: string;
      d7_retained_shops: number;
      d7_retention_pct: string;
      d30_retained_shops: number;
      d30_retention_pct: string;
    }>(cohortSql, [orgIds]);

    const s = summaryRes.rows[0]!;
    const cohorts = cohortRes.rows;

    const totalOnboarded = cohorts.reduce((a, c) => a + Number(c.onboarded_shops), 0);
    const totalActivated = cohorts.reduce((a, c) => a + Number(c.activated_shops), 0);
    const totalD7 = cohorts.reduce((a, c) => a + Number(c.d7_retained_shops), 0);
    const totalD30 = cohorts.reduce((a, c) => a + Number(c.d30_retained_shops), 0);

    const mdLines = [
      '# Weekly Report — Synthetic Dev Baseline (50 Made-Up Jobs on Neon `dev`)',
      '',
      '> **SYNTHETIC DEV BASELINE — NOT REAL PILOT DATA:** Generated on `2026-12-24` from **50 made-up jobs** (`57` Option A `usage` rows across `5` synthetic `org_synth_m25_*` shops and `5` weekly cohorts) on the Neon `dev` branch at `$0.00` live LLM cost. **Real pilot metrics start separately in Step 26.**',
      '',
      '## 1. Executive Summary (from `src/usage/weekly-report.sql`)',
      '',
      '| Metric | Synthetic Dev Baseline Value | Notes |',
      '| --- | --- | --- |',
      `| **Active Companies** | **${s.active_companies}** | 5 synthetic shops (\`org_synth_m25_shop01\`–\`05\`) |`,
      `| **Total Distinct Jobs** | **${s.total_jobs}** (${usageRows.length} Option A rows) | Multi-row close jobs counted once by \`(org_id, job_id)\` |`,
      `| **Finalized Human-Decided Jobs** | **${Number(s.accepted_jobs) + Number(s.corrected_jobs)}** (${s.accepted_jobs} accepted, ${s.corrected_jobs} corrected) | Excludes ${s.pending_jobs} \`pending\` & ${s.not_applicable_jobs} read-only \`not_applicable\` |`,
      `| **Verified Autonomy Rate (Synthetic Baseline)** | **${s.verified_autonomy_rate_pct ?? 'N/A'}%** (${s.accepted_jobs} / ${Number(s.accepted_jobs) + Number(s.corrected_jobs)}) | Share of decided jobs accepted without human correction |`,
      `| **Average Cost per Job** | **PKR ${s.avg_cost_pkr_per_job}** (\`$${s.avg_cost_usd_per_job}\`) | \`gemini-3.5-flash-lite\` profile + marginal runtime |`,
      `| **Total Synthetic 50-Job Cost** | **PKR ${s.total_cost_pkr}** | Across all 50 synthetic jobs |`,
      `| **Average Human Review Minutes** | **${s.avg_review_minutes ?? 'N/A'} min** | Across jobs with logged review time (all closes ≤ 35 min cap) |`,
      '',
      '## 2. Activation & Weekly Cohort Retention (from `src/usage/weekly-cohort-report.sql`)',
      '',
      `- **Overall Activation:** **${totalActivated} / ${totalOnboarded}** (${((totalActivated / totalOnboarded) * 100).toFixed(1)}%) — Shop 05 ran only partial expenses + \`ask_books\` (false positive correctly excluded from activation).`,
      `- **Overall Day 7 Retention (of Activated):** **${totalD7} / ${totalActivated}** (${((totalD7 / totalActivated) * 100).toFixed(1)}%) — Shop 04 was quiet in days 5–9 (month-end-only behavior).`,
      `- **Overall Day 30 Retention (of Activated):** **${totalD30} / ${totalActivated}** (${((totalD30 / totalActivated) * 100).toFixed(1)}%) — Shop 03 churned before its second close.`,
      '',
      '| Cohort Week | Onboarded | Activated (`k/n`, %) | Day 7 Retained (`k/n`, %) | Day 30 Retained (`k/n`, %) |',
      '| --- | ---: | ---: | ---: | ---: |',
      ...cohorts.map(
        (c) =>
          `| ${c.cohort_week} | ${c.onboarded_shops} | ${c.activated_shops}/${c.onboarded_shops} (${c.activation_rate_pct}%) | ${c.d7_retained_shops}/${c.activated_shops} (${c.d7_retention_pct}%) | ${c.d30_retained_shops}/${c.activated_shops} (${c.d30_retention_pct}%) |`,
      ),
      '',
      '## 3. Verification Provenance',
      '',
      '- **Write path:** Every row written through `NativeNeonUsageAdapter` (`SET LOCAL ROLE ledger_desk_app` + Forced RLS `set_config`).',
      '- **Queries executed:** `venture/product/src/usage/weekly-report.sql` and `venture/product/src/usage/weekly-cohort-report.sql`.',
      '- **Synthetic shops:** `org_synth_m25_shop01` through `org_synth_m25_shop05` (zero PII, zero real customer records).',
      '',
    ];

    const reportText = mdLines.join('\n');
    const outPath = path.join(productRoot, 'docs/weekly-report-baseline.md');
    fs.writeFileSync(outPath, reportText, 'utf8');
    console.log(reportText);
    console.log(`Saved synthetic baseline report to ${outPath}`);
  } finally {
    await adapter.dispose();
    await pool.end();
  }
}

await main();
