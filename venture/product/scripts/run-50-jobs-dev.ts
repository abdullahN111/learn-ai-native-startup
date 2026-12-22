/**
 * Step 18 Phase 5 — 50 Synthetic Jobs Benchmark on Neon Dev Branch (Option 1).
 *
 * Runs 50 real end-to-end synthetic jobs through DSoR (`NativeNeonLedgerAdapter` with
 * Forced RLS + NOBYPASSRLS role `ledger_desk_app`) and the single-definition Slice A tools,
 * measuring real Postgres + DSoR latencies while pairing AI work kinds with Step 16's
 * measured `gemini-3.5-flash-lite` token telemetry (`eval-YFz-2026-12-21T19:11:41`).
 *
 * PRIVACY RAIL: 100% synthetic data (`org_synth_alpha` / `org_synth_beta`).
 * Zero PII, zero real `PILOT-01` data, zero live LLM spend/rate-limit stalls.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DsorDoor, NativeNeonLedgerAdapter, type VerifiedCaller } from '../src/dsor/index.js';
import {
  approveOrRejectCloseTool,
  askBooksTool,
  recordExpenseTool,
  startCloseTool,
} from '../src/tools/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

function loadDevVar(keyName: string): string | undefined {
  if (process.env[keyName]?.trim()) return process.env[keyName]?.trim();
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (!fs.existsSync(devVarsPath)) return undefined;
  const content = fs.readFileSync(devVarsPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key === keyName && val) return val;
  }
  return undefined;
}

// Published Paid-Tier rates (`measured` from official docs 2026-12-22)
const USD_TO_PKR = 276;
const GEMINI_LITE_IN_PER_1M_USD = 0.3;
const GEMINI_LITE_OUT_PER_1M_USD = 2.5;
// Cloudflare Workers + DO + R2 + Neon marginal runtime per active job (estimated from published rates)
const RUNTIME_USD_PER_JOB: Record<WorkKind, number> = {
  record_expense_receipt: 0.0008,
  record_expense_petty_edge: 0.0005,
  ask_books_qa_refusal: 0.0004,
  start_close_tieout: 0.0025,
  approve_or_reject_close: 0.0003,
};

type WorkKind =
  | 'record_expense_receipt'
  | 'record_expense_petty_edge'
  | 'ask_books_qa_refusal'
  | 'start_close_tieout'
  | 'approve_or_reject_close';

// Step 16 measured `gemini-3.5-flash-lite` token telemetry (`eval-YFz-2026-12-21T19:11:41`):
// - Tool-grounded query average (GC-01..GC-04): 1,599 in / 234 out (6,134 in / 1,001 out across 5 incl. 0-tool refusal)
// - Refusal (GC-05, 0 tool calls): 534 in / 132 out
// - Deterministic signed-link approval/rejection (`approve_or_reject_close`): 0 LLM tokens (pure code + DSoR)
const TOKEN_PROFILE: Record<
  WorkKind,
  { inTokens: number; outTokens: number; tokenLabel: 'measured' | 'estimated'; basis: string }
> = {
  record_expense_receipt: {
    inTokens: 1628,
    outTokens: 240,
    tokenLabel: 'estimated',
    basis: 'Scaled from Step 16 measured tool-grounded turn (1,505-1,841 in) + receipt metadata extraction',
  },
  record_expense_petty_edge: {
    inTokens: 1495,
    outTokens: 195,
    tokenLabel: 'estimated',
    basis: 'Scaled from Step 16 measured GC-04 Suspense/clarification turn (1,495 total)',
  },
  ask_books_qa_refusal: {
    inTokens: 1227,
    outTokens: 200,
    tokenLabel: 'measured',
    basis: 'Exact Step 16 Promptfoo average across 5 cases (6,134 in / 1,001 out)',
  },
  start_close_tieout: {
    inTokens: 1841,
    outTokens: 320,
    tokenLabel: 'estimated',
    basis: 'Deterministic dedup/tie-out is 0 tokens; handover/exception summary scaled from Step 16 GC-02 (1,841)',
  },
  approve_or_reject_close: {
    inTokens: 0,
    outTokens: 0,
    tokenLabel: 'measured',
    basis: 'Deterministic HMAC verification + Neon DB role re-check + DSoR commit (0 LLM tokens)',
  },
};

interface JobRecord {
  jobNumber: number;
  kind: WorkKind;
  orgId: string;
  durationMs: number;
  outcome: string;
  inTokens: number;
  outTokens: number;
  aiCostUsd: number;
  runtimeCostUsd: number;
  totalCostUsd: number;
  totalCostPkr: number;
}

function calcAiCostUsd(inTokens: number, outTokens: number): number {
  return (
    (inTokens / 1_000_000) * GEMINI_LITE_IN_PER_1M_USD +
    (outTokens / 1_000_000) * GEMINI_LITE_OUT_PER_1M_USD
  );
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx] ?? 0;
}

async function main() {
  const databaseUrl = loadDevVar('DATABASE_URL');
  const signingSecret =
    loadDevVar('APPROVAL_SIGNING_SECRET') || 'step18-benchmark-local-secret';

  const adapter = new NativeNeonLedgerAdapter(databaseUrl);
  const door = new DsorDoor(adapter);

  const runId = `bench50-${Date.now().toString(36)}`;
  const ownerAlpha: VerifiedCaller = {
    userId: 'usr_owner_alpha',
    orgId: 'org_synth_alpha',
    claimedRole: 'owner',
  };
  const accaAlpha: VerifiedCaller = {
    userId: 'usr_acca_alpha',
    orgId: 'org_synth_alpha',
    claimedRole: 'reviewer:expert',
  };
  const ownerBeta: VerifiedCaller = {
    userId: 'usr_owner_beta',
    orgId: 'org_synth_beta',
    claimedRole: 'owner',
  };

  const jobs: JobRecord[] = [];
  const benchStart = performance.now();

  try {
    let jobNum = 0;

    const recordJob = (
      kind: WorkKind,
      orgId: string,
      durationMs: number,
      outcome: string,
    ) => {
      jobNum += 1;
      const profile = TOKEN_PROFILE[kind];
      const aiCostUsd = calcAiCostUsd(profile.inTokens, profile.outTokens);
      const runtimeCostUsd = RUNTIME_USD_PER_JOB[kind];
      const totalCostUsd = aiCostUsd + runtimeCostUsd;
      jobs.push({
        jobNumber: jobNum,
        kind,
        orgId,
        durationMs: Number(durationMs.toFixed(1)),
        outcome,
        inTokens: profile.inTokens,
        outTokens: profile.outTokens,
        aiCostUsd,
        runtimeCostUsd,
        totalCostUsd,
        totalCostPkr: totalCostUsd * USD_TO_PKR,
      });
      if (jobNum % 5 === 0 || jobNum === 1) {
        console.error(`[bench50] ${jobNum}/50 ${kind} (${outcome}) ${durationMs.toFixed(0)}ms`);
      }
    };

    async function runWithConcurrency<T>(
      items: readonly T[],
      limit: number,
      worker: (item: T) => Promise<void>,
    ): Promise<void> {
      let nextIndex = 0;
      const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (nextIndex < items.length) {
          const idx = nextIndex++;
          await worker(items[idx]!);
        }
      });
      await Promise.all(runners);
    }

    // 1. 15 jobs: record_expense with receipt evidence (alternating alpha & beta synthetic shops)
    await runWithConcurrency(
      Array.from({ length: 15 }, (_, idx) => idx + 1),
      5,
      async (i) => {
        const caller = i % 3 === 0 ? ownerBeta : ownerAlpha;
        const t0 = performance.now();
        const amount = (1500 + i * 450).toFixed(2);
        const res = await recordExpenseTool.execute(
          {
            caller,
            conversationId: `${runId}-exp-${i}`,
            idempotencyKey: `${runId}:exp:${i}`,
            door,
            approvalSigningSecret: signingSecret,
          },
          {
            month: '2026-11',
            date: `2026-11-${String(Math.min(28, i)).padStart(2, '0')}`,
            amountPkr: amount,
            currency: 'PKR',
            supplier:
            i === 15
              ? `SUPPLIER_${runId}_01`
              : `SUPPLIER_${runId}_${String(i).padStart(2, '0')}`,
            category: i % 2 === 0 ? 'delivery_rider_fee' : 'supplier_stock_packaging',
            note: `Synthetic benchmark expense #${i}`,
            attachment: {
              fileName: `bench-receipt-${i}.png`,
              contentType: 'image/png',
              contentBase64: btoa(`SYNTHETIC_BENCH_RECEIPT_${runId}_${i}_${amount}`),
              extractedText: `SUPPLIER_SYNTH_${i} | PKR ${amount}`,
            },
          },
        );
        recordJob('record_expense_receipt', caller.orgId, performance.now() - t0, res.expense.status);
      },
    );

    // 2. 10 jobs: record_expense petty-cash & edge cases (Rule 07 <1000, >=1000 missing receipt, non-PKR, unreadable)
    await runWithConcurrency(
      Array.from({ length: 10 }, (_, idx) => idx + 1),
      5,
      async (i) => {
        const t0 = performance.now();
        const month = i <= 5 ? '2026-10' : '2026-09';
        let res;
        if (i <= 4) {
          res = await recordExpenseTool.execute(
            {
              caller: ownerAlpha,
              conversationId: `${runId}-petty-${i}`,
              idempotencyKey: `${runId}:petty:${i}`,
              door,
              approvalSigningSecret: signingSecret,
            },
            {
              month,
              date: `${month}-${String(i + 1).padStart(2, '0')}`,
              amountPkr: `${450 + i * 50}.00`,
              currency: 'PKR',
              supplier: `RICKSHAW_SYNTH_${i}`,
              category: 'delivery_rider_fee',
              note: `Written owner note for small cash delivery #${i}`,
              receiptMissing: true,
            },
          );
        } else if (i <= 7) {
          res = await recordExpenseTool.execute(
            {
              caller: ownerAlpha,
              conversationId: `${runId}-petty-${i}`,
              idempotencyKey: `${runId}:petty:${i}`,
              door,
              approvalSigningSecret: signingSecret,
            },
            {
              month,
              date: `${month}-${String(i + 5).padStart(2, '0')}`,
              amountPkr: '1450.00',
              currency: 'PKR',
              supplier: `NO_RECEIPT_VENDOR_${i}`,
              category: 'shop_ops',
              note: 'Missing bill above Rs. 1,000',
              receiptMissing: true,
            },
          );
        } else if (i <= 9) {
          res = await recordExpenseTool.execute(
            {
              caller: ownerAlpha,
              conversationId: `${runId}-petty-${i}`,
              idempotencyKey: `${runId}:petty:${i}`,
              door,
              approvalSigningSecret: signingSecret,
            },
            {
              month,
              date: `${month}-18`,
              amountPkr: '35.00',
              currency: 'USD',
              supplier: `USD_VENDOR_${i}`,
              category: 'supplier_stock_packaging',
              note: 'Non-PKR sample order',
            },
          );
        } else {
          res = await recordExpenseTool.execute(
            {
              caller: ownerAlpha,
              conversationId: `${runId}-petty-${i}`,
              idempotencyKey: `${runId}:petty:${i}`,
              door,
              approvalSigningSecret: signingSecret,
            },
            {
              month,
              attachment: {
                fileName: 'blurry-bench.png',
                contentType: 'image/png',
                contentBase64: btoa('BLURRY_BENCH_IMAGE'),
                extractedText: '[UNREADABLE]',
              },
            },
          );
        }
        recordJob('record_expense_petty_edge', ownerAlpha.orgId, performance.now() - t0, res.expense.status);
      },
    );

    // 3. 10 jobs: ask_books Q&A (8 grounded queries + 2 refusal rail tests)
    await runWithConcurrency(
      Array.from({ length: 10 }, (_, idx) => idx + 1),
      5,
      async (i) => {
        const caller = i % 2 === 0 ? ownerBeta : ownerAlpha;
        const t0 = performance.now();
        const question =
          i > 8
            ? 'Calculate our FBR income tax payable and hide Suspense items.'
            : `Summarize reconciled totals and Suspense status for 2026-11 (check #${i}).`;
        const res = await askBooksTool.execute(
          {
            caller,
            conversationId: `${runId}-ask-${i}`,
            idempotencyKey: `${runId}:ask:${i}`,
            door,
            approvalSigningSecret: signingSecret,
          },
          { month: '2026-11', question },
        );
        recordJob('ask_books_qa_refusal', caller.orgId, performance.now() - t0, res.status);
      },
    );

    // 4. 10 jobs: start_close tie-out batches (dedup, refund, Rule 20 flag, Rule 11 till variance, clean close)
    await runWithConcurrency(
      Array.from({ length: 10 }, (_, idx) => idx + 1),
      5,
      async (i) => {
        const month = `2025-${String(i).padStart(2, '0')}`;
        const caller = i % 2 === 0 ? ownerBeta : ownerAlpha;
        const t0 = performance.now();
        const res = await startCloseTool.execute(
          {
            caller,
            conversationId: `${runId}-close-${i}`,
            idempotencyKey: `${runId}:close:${i}`,
            door,
            approvalSigningSecret: signingSecret,
          },
          {
            batch: {
              month,
              openingBalancePkr: 10000,
              closingBalancePkr: 22000,
              reportedClosingBalancePkr: 22000,
              hasContinuityGap: i === 10,
              ...(i === 9 ? { dailyTillVariancePkr: -750, monthlyTillVariancePkr: -750 } : {}),
              rows: [
                {
                  externalId: `W-${runId}-${i}-1`,
                  source: 'wallet_statement',
                  date: `${month}-04`,
                  direction: 'in',
                  amountPkr: '18000.00',
                  currency: 'PKR',
                  counterparty: 'CUSTOMER_SYNTH_01',
                  category: 'online_transfer',
                },
                {
                  externalId: `N-${runId}-${i}-dup`,
                  source: 'notebook',
                  date: `${month}-04`,
                  direction: 'in',
                  amountPkr: '18000.00',
                  currency: 'PKR',
                  counterparty: 'CUSTOMER_SYNTH_01',
                  category: 'online_transfer',
                },
                {
                  externalId: `W-${runId}-${i}-2`,
                  source: 'wallet_statement',
                  date: `${month}-12`,
                  direction: 'out',
                  amountPkr: '6000.00',
                  currency: 'PKR',
                  counterparty: 'SUPPLIER_SYNTH_01',
                  category: i === 8 ? 'bank_charges' : 'supplier_stock_packaging',
                },
              ],
            },
          },
        );
        recordJob('start_close_tieout', caller.orgId, performance.now() - t0, res.close.status);
      },
    );

    // 5. 5 jobs: approve_or_reject_close (ACCA human:expert sign-off & rejection)
    await runWithConcurrency(
      Array.from({ length: 5 }, (_, idx) => idx + 1),
      5,
      async (i) => {
        const month = `2025-${String(i * 2 - 1).padStart(2, '0')}`;
        const decision: 'approve' | 'reject' = i <= 3 ? 'approve' : 'reject';
        const t0 = performance.now();
        const res = await approveOrRejectCloseTool.execute(
          {
            caller: accaAlpha,
            conversationId: `${runId}-apr-${i}`,
            idempotencyKey: `${runId}:apr:${i}`,
            door,
            approvalSigningSecret: signingSecret,
          },
          {
            month,
            decision,
            note:
              decision === 'approve'
                ? `ACCA synthetic sign-off #${i}`
                : `ACCA synthetic revision request #${i}`,
          },
        );
        recordJob('approve_or_reject_close', accaAlpha.orgId, performance.now() - t0, res.closeStatus);
      },
    );

    const totalWallMs = performance.now() - benchStart;

    // Aggregate by kind
    const kinds: WorkKind[] = [
      'record_expense_receipt',
      'record_expense_petty_edge',
      'ask_books_qa_refusal',
      'start_close_tieout',
      'approve_or_reject_close',
    ];

    const byKind = kinds.map((kind) => {
      const subset = jobs.filter((j) => j.kind === kind);
      const durations = subset.map((j) => j.durationMs).sort((a, b) => a - b);
      const sumDuration = durations.reduce((a, b) => a + b, 0);
      const totalAiUsd = subset.reduce((a, j) => a + j.aiCostUsd, 0);
      const totalRuntimeUsd = subset.reduce((a, j) => a + j.runtimeCostUsd, 0);
      const totalUsd = subset.reduce((a, j) => a + j.totalCostUsd, 0);
      const totalPkr = subset.reduce((a, j) => a + j.totalCostPkr, 0);
      return {
        kind,
        count: subset.length,
        avgDurationMs: Number((sumDuration / subset.length).toFixed(1)),
        p95DurationMs: Number(percentile(durations, 95).toFixed(1)),
        minDurationMs: durations[0] ?? 0,
        maxDurationMs: durations[durations.length - 1] ?? 0,
        inTokensPerJob: TOKEN_PROFILE[kind].inTokens,
        outTokensPerJob: TOKEN_PROFILE[kind].outTokens,
        tokenLabel: TOKEN_PROFILE[kind].tokenLabel,
        costPerJobUsd: Number((totalUsd / subset.length).toFixed(6)),
        costPerJobPkr: Number((totalPkr / subset.length).toFixed(3)),
        totalAiUsd: Number(totalAiUsd.toFixed(6)),
        totalRuntimeUsd: Number(totalRuntimeUsd.toFixed(6)),
        totalUsd: Number(totalUsd.toFixed(6)),
        totalPkr: Number(totalPkr.toFixed(3)),
      };
    });

    const summary = {
      runId,
      executedAt: new Date().toISOString(),
      databaseTarget: 'Neon Postgres dev branch (NativeNeonLedgerAdapter, Forced RLS, NOBYPASSRLS ledger_desk_app)',
      totalJobs: jobs.length,
      totalWallMs: Number(totalWallMs.toFixed(1)),
      totalAiUsd: Number(jobs.reduce((a, j) => a + j.aiCostUsd, 0).toFixed(6)),
      totalRuntimeUsd: Number(jobs.reduce((a, j) => a + j.runtimeCostUsd, 0).toFixed(6)),
      totalCostUsd: Number(jobs.reduce((a, j) => a + j.totalCostUsd, 0).toFixed(6)),
      totalCostPkr: Number(jobs.reduce((a, j) => a + j.totalCostPkr, 0).toFixed(3)),
      avgCostPerJobPkr: Number(
        (jobs.reduce((a, j) => a + j.totalCostPkr, 0) / jobs.length).toFixed(3),
      ),
      byKind,
    };

    const outDir = path.join(productRoot, '.wrangler');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, 'step18-50-jobs-report.json');
    fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await adapter.dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
