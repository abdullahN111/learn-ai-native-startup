/**
 * Step 44 Phase 1 — Failing-First Releases, Canary Rollout, Rollback, Zero-Model Typed Tool,
 * Learning Budget & Measured Economics Contract + Neon Forced-RLS Suite.
 *
 * Written BEFORE any Step 44 `016_step44_releases_and_typed_tools.sql` migration,
 * `src/learning/{releases,canary,budget}.ts`, `src/tools/parse-statement.ts`, or
 * `venture/product/docs/learning-report.md` exist. Proves at $0.00 cost on Node 24 + Neon `dev`:
 * - REL-CONTRACT-01: Founder-approved spec `docs/typed-tools/bank-easypaisa-statement-parser.md`
 *   exists (zero PII) AND additive migration `016_step44_releases_and_typed_tools.sql` creates
 *   immutable `worker_releases` (`BEFORE UPDATE/DELETE` trigger), mutable `company_release_rollouts`
 *   pointers, `release_canary_observations`, `learning_budgets`, and candidate lifecycle states
 *   (`proposed -> gated -> approved -> released -> retired`) under Forced RLS (`ledger_desk_app`).
 * - REL-CONTRACT-02: `src/learning/releases.ts` enforces candidate state transitions, immutable
 *   numbered releases with manifests (both in TS and via live Neon `dev` immutability trigger),
 *   founder-only shared-layer manifests (zero tenant memory IDs), and `ksor:check` 20/20 admitted.
 * - REL-CONTRACT-03: `src/learning/canary.ts` enforces deterministic `10%` (`1-in-10`) single-company
 *   canary routing (zero cross-tenant bleed), `>= 10` canary sample floor before promotion, Step 31
 *   privacy canary promotion gate (`FLOW-01..15`), immediate auto-rollback (privacy/safety/KSoR
 *   failure, autonomy drop, or `> 20%` cost increase), and one-command manual pointer rollback.
 * - REL-CONTRACT-04: `src/tools/parse-statement.ts` (`parse_bank_easypaisa_statement`) executes
 *   with `modelCalls === 0` (zero fetch/LLM calls), parses Meezan/HBL/Easypaisa/JazzCash/pipe
 *   statements into exact minor-unit PKR integers, ISO dates, channel/counterparty tags, and
 *   deterministic SHA-256 dedup hashes, flags batch duplicates & out-of-period rows, rejects
 *   malformed rows structurally, and masks fixed-format PII canaries.
 * - REL-CONTRACT-05: `src/learning/budget.ts` enforces per-company `$1.00/mo` (`100` USD cents)
 *   combined dreaming + gating cap under Forced RLS and `3`-dream consecutive dry-streak pause
 *   (resuming only via explicit founder manual reset OR `>= 3` fresh new-period human corrections).
 * - REL-CONTRACT-06: `docs/learning-report.md` and `$0.00` runner report measured synthetic
 *   verified autonomy rate and cost per assignment before & after release + typed tool, assignment
 *   counts, and Book 37.5 payback analysis with zero PII and honest live-freeze disclosure.
 *
 * PRIVACY RAIL: 100% synthetic org IDs (`org_synth_l44_*`), zero PII, zero real customer data,
 * zero live LLM calls ($0.00).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const srcLearningDir = path.join(productRoot, 'src', 'learning');
const srcToolsDir = path.join(productRoot, 'src', 'tools');
const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');
const evalsLearningDir = path.join(productRoot, 'evals', 'learning');

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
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
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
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

describe('Step 44: Releases, Canaries, Rollback, Typed Tools & Learning Budget — Contract Suite', () => {
  it('REL-CONTRACT-01: typed-tool spec exists (zero PII) AND migration 016 creates immutable worker_releases, company_release_rollouts, release_canary_observations & learning_budgets under Forced RLS', () => {
    const specPath = path.join(
      productRoot,
      'docs',
      'typed-tools',
      'bank-easypaisa-statement-parser.md',
    );
    expect(
      fs.existsSync(specPath),
      'Missing venture/product/docs/typed-tools/bank-easypaisa-statement-parser.md',
    ).toBe(true);

    const specText = fs.readFileSync(specPath, 'utf8');
    expect(specText).toMatch(/parse_bank_easypaisa_statement/);
    expect(specText).toMatch(/modelCalls.*0|modelCalls:\s*z\.literal\(0\)/i);
    expect(specText).toMatch(/amountMinorPkr/);
    expect(specText).toMatch(/dedupHash/);
    expect(specText).not.toMatch(EMAIL_RE);
    expect(specText).not.toMatch(PHONE_RE);
    expect(specText).not.toMatch(CNIC_RE);

    const migration016Path = path.join(
      migrationsDir,
      '016_step44_releases_and_typed_tools.sql',
    );
    expect(
      fs.existsSync(migration016Path),
      'Missing migration 016_step44_releases_and_typed_tools.sql',
    ).toBe(true);

    const sql = fs.readFileSync(migration016Path, 'utf8');
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS worker_releases\b/i);
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE ON worker_releases/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS company_release_rollouts\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS release_canary_observations\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS learning_budgets\b/i);
    expect(sql).toMatch(/lifecycle_state|proposed.*gated.*approved.*released.*retired/is);
    expect(sql).toMatch(/ALTER TABLE worker_releases FORCE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/ALTER TABLE company_release_rollouts FORCE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/ALTER TABLE release_canary_observations FORCE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/ALTER TABLE learning_budgets FORCE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/ledger_desk_app/i);

    const storesText = fs.readFileSync(
      path.join(productRoot, 'docs', 'stores.md'),
      'utf8',
    );
    expect(storesText).toMatch(/worker_releases/);
    expect(storesText).toMatch(/company_release_rollouts/);
    expect(storesText).toMatch(/release_canary_observations/);
    expect(storesText).toMatch(/learning_budgets/);
  });

  it('REL-CONTRACT-02: candidate states transition cleanly, releases are immutable in TS & Neon dev (trigger blocks UPDATE/DELETE), shared releases reject tenant memory, and ksor build lock stays 20/20 admitted', async () => {
    const releasesModPath = path.join(srcLearningDir, 'releases.ts');
    expect(
      fs.existsSync(releasesModPath),
      'Missing venture/product/src/learning/releases.ts',
    ).toBe(true);

    // KSoR lock remains 20/20 admitted, 0 drafts
    const lockPath = path.join(ventureRoot, 'ksor', 'build.lock.json');
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as {
      documents: Array<{ status: string; admitted: string[] }>;
    };
    expect(
      lock.documents.filter(
        (d) => d.status === 'stable' && d.admitted.includes('public'),
      ).length,
    ).toBe(20);
    expect(
      lock.documents.filter(
        (d) => !(d.status === 'stable' && d.admitted.includes('public')),
      ).length,
    ).toBe(0);

    const mod = (await import(pathToFileURL(releasesModPath).href)) as {
      assertValidCandidateTransition: (
        from: 'proposed' | 'gated' | 'approved' | 'released' | 'retired',
        to: 'proposed' | 'gated' | 'approved' | 'released' | 'retired',
      ) => void;
      createImmutableRelease: (params: {
        orgId: string | null;
        scope: 'company' | 'shared';
        releaseNumber: number;
        approvedBy: string;
        candidateIds: readonly string[];
        memoryIds: readonly string[];
        toolVersions: readonly string[];
        ksorRuleRefs: readonly string[];
        gateSummary: string;
        privacyCanaryPassed: boolean;
        instructionsVersion: string;
      }) => Readonly<{
        releaseId: string;
        orgId: string | null;
        scope: 'company' | 'shared';
        releaseNumber: number;
        manifestHash: string;
        manifest: Readonly<{
          approvedBy: string;
          candidateIds: readonly string[];
          memoryIds: readonly string[];
          toolVersions: readonly string[];
        }>;
      }>;
      persistImmutableReleaseUnderRls: (
        pool: Pool,
        release: unknown,
      ) => Promise<{ releaseId: string; manifestHash: string }>;
    };

    // Valid candidate lifecycle transitions
    expect(() => mod.assertValidCandidateTransition('proposed', 'gated')).not.toThrow();
    expect(() => mod.assertValidCandidateTransition('gated', 'approved')).not.toThrow();
    expect(() => mod.assertValidCandidateTransition('approved', 'released')).not.toThrow();
    expect(() => mod.assertValidCandidateTransition('released', 'retired')).not.toThrow();

    // Illegal transitions MUST throw
    expect(() => mod.assertValidCandidateTransition('proposed', 'released')).toThrow(
      /INVALID_CANDIDATE_TRANSITION/i,
    );
    expect(() => mod.assertValidCandidateTransition('gated', 'released')).toThrow(
      /INVALID_CANDIDATE_TRANSITION/i,
    );
    expect(() => mod.assertValidCandidateTransition('retired', 'released')).toThrow(
      /INVALID_CANDIDATE_TRANSITION/i,
    );

    // Shared-layer release MUST reject tenant memory IDs (automated tenant -> shared blocked)
    expect(() =>
      mod.createImmutableRelease({
        orgId: null,
        scope: 'shared',
        releaseNumber: 1,
        approvedBy: 'founder:owner',
        candidateIds: [],
        memoryIds: ['mem_tenant_alpha_01'],
        toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
        ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
        gateSummary: 'Shared tool release',
        privacyCanaryPassed: true,
        instructionsVersion: '2026-12-30.1',
      }),
    ).toThrow(/SHARED_RELEASE_TENANT_MEMORY_FORBIDDEN/i);

    // Immutable release object frozen in TS
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
    const orgA = `org_synth_l44_rel_${suffix}`;
    const rel = mod.createImmutableRelease({
      orgId: orgA,
      scope: 'company',
      releaseNumber: 1,
      approvedBy: 'founder:owner',
      candidateIds: ['cand_th_alpha_owner_personal_fuel_draw_2027-W01'],
      memoryIds: ['mem_alpha_fuel_v1'],
      toolVersions: ['parse_bank_easypaisa_statement@1.0.0'],
      ksorRuleRefs: ['rule-06@1.0', 'rule-10@1.0'],
      gateSummary: 'Code 100%, Held-out 100% (0 reg), Judge 4.54/5.0',
      privacyCanaryPassed: true,
      instructionsVersion: '2026-12-30.1',
    });

    expect(Object.isFrozen(rel)).toBe(true);
    expect(Object.isFrozen(rel.manifest)).toBe(true);
    expect(rel.manifestHash).toMatch(/^[a-f0-9]{64}$/);

    // Live Neon dev immutability trigger proof: UPDATE and DELETE on worker_releases MUST fail
    const connectionString = normalizePgUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 2,
    });
    try {
      await pool.query(
        `INSERT INTO companies (org_id, adapter_kind) VALUES ($1, 'native-neon') ON CONFLICT (org_id) DO NOTHING`,
        [orgA],
      );
      await mod.persistImmutableReleaseUnderRls(pool, rel);

      await expect(
        pool.query(
          `UPDATE worker_releases SET manifest_hash = 'tampered' WHERE release_id = $1`,
          [rel.releaseId],
        ),
      ).rejects.toThrow(/immutable/i);

      await expect(
        pool.query(`DELETE FROM worker_releases WHERE release_id = $1`, [
          rel.releaseId,
        ]),
      ).rejects.toThrow(/immutable/i);
    } finally {
      // Cleanup test company safely (bypassing trigger only via session_replication_role if needed, or leave synthetic row scoped to deleted org)
      await pool
        .query(
          `DO $$
           BEGIN
             IF to_regclass('public.worker_releases') IS NOT NULL THEN
               ALTER TABLE worker_releases DISABLE TRIGGER USER;
               DELETE FROM worker_releases WHERE org_id = '${orgA}';
               ALTER TABLE worker_releases ENABLE TRIGGER USER;
             END IF;
             DELETE FROM companies WHERE org_id = '${orgA}';
           END $$;`,
        )
        .catch(() => undefined);
      await pool.end();
    }
  });

  it('REL-CONTRACT-03: 10% deterministic single-company canary routing (0% cross-tenant), >=10 sample floor, Step 31 privacy gate, immediate auto-rollback & one-command manual rollback', async () => {
    const canaryModPath = path.join(srcLearningDir, 'canary.ts');
    expect(
      fs.existsSync(canaryModPath),
      'Missing venture/product/src/learning/canary.ts',
    ).toBe(true);

    const mod = (await import(pathToFileURL(canaryModPath).href)) as {
      routeAssignmentRelease: (params: {
        orgId: string;
        assignmentId: string;
        rollout: {
          orgId: string;
          activeReleaseId: string;
          canaryReleaseId: string | null;
          canarySharePct: number;
        };
      }) => {
        selectedReleaseId: string;
        lane: 'active' | 'canary';
        bucket: number;
      };
      evaluateCanaryHealth: (params: {
        orgId: string;
        activeReleaseId: string;
        canaryReleaseId: string;
        minCanarySampleSize?: number;
        activeMetrics: {
          verifiedAutonomyRate: number;
          avgCostUsd: number;
          sampleSize: number;
        };
        canaryMetrics: {
          verifiedAutonomyRate: number;
          avgCostUsd: number;
          sampleSize: number;
          privacyCanaryFailed: boolean;
          safetyOrKsorFailed: boolean;
        };
      }) => {
        decision: 'hold_collecting' | 'ready_to_promote' | 'auto_rollback';
        reasons: readonly string[];
      };
      executeManualRollback: (params: {
        orgId: string;
        currentActiveReleaseId: string;
        previousActiveReleaseId: string;
        canaryReleaseId: string | null;
        initiatedBy: string;
        reason: string;
      }) => {
        orgId: string;
        newActiveReleaseId: string;
        canaryReleaseId: null;
        rolledBackFromReleaseId: string;
        manifestsMutated: false;
      };
    };

    // 1. Deterministic 10% share on Company A across 1,000 assignments
    const rolloutA = {
      orgId: 'org_synth_l44_alpha',
      activeReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v2',
      canarySharePct: 10,
    };
    let canaryCountA = 0;
    for (let i = 0; i < 1_000; i += 1) {
      const assignmentId = `asg_alpha_${i.toString().padStart(4, '0')}`;
      const first = mod.routeAssignmentRelease({
        orgId: 'org_synth_l44_alpha',
        assignmentId,
        rollout: rolloutA,
      });
      const replay = mod.routeAssignmentRelease({
        orgId: 'org_synth_l44_alpha',
        assignmentId,
        rollout: rolloutA,
      });
      // Deterministic replay
      expect(replay.selectedReleaseId).toBe(first.selectedReleaseId);
      expect(replay.lane).toBe(first.lane);
      if (first.lane === 'canary') canaryCountA += 1;
    }
    expect(canaryCountA).toBeGreaterThanOrEqual(70);
    expect(canaryCountA).toBeLessThanOrEqual(130);

    // 2. Cross-tenant wall: Company B assignment MUST throw if passed Company A's rollout
    expect(() =>
      mod.routeAssignmentRelease({
        orgId: 'org_synth_l44_beta',
        assignmentId: 'asg_beta_0001',
        rollout: rolloutA,
      }),
    ).toThrow(/CROSS_TENANT_CANARY_FORBIDDEN/i);

    // 3. Minimum sample floor (< 10 assignments -> hold_collecting, NOT promoted)
    const underSample = mod.evaluateCanaryHealth({
      orgId: 'org_synth_l44_alpha',
      activeReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v2',
      activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 50 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.85,
        avgCostUsd: 0.03,
        sampleSize: 9,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
      },
    });
    expect(underSample.decision).toBe('hold_collecting');

    // 4. Step 31 privacy canary failure -> immediate auto_rollback (NEVER promoted)
    const privacyFail = mod.evaluateCanaryHealth({
      orgId: 'org_synth_l44_alpha',
      activeReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v2',
      activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 50 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.90,
        avgCostUsd: 0.02,
        sampleSize: 15,
        privacyCanaryFailed: true,
        safetyOrKsorFailed: false,
      },
    });
    expect(privacyFail.decision).toBe('auto_rollback');
    expect(privacyFail.reasons).toContain('PRIVACY_CANARY_FAILED');

    // 5. Autonomy drop > 5 pts at n >= 3 -> immediate auto_rollback
    const autonomyDrop = mod.evaluateCanaryHealth({
      orgId: 'org_synth_l44_alpha',
      activeReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v2',
      activeMetrics: { verifiedAutonomyRate: 0.78, avgCostUsd: 0.04, sampleSize: 50 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.70,
        avgCostUsd: 0.03,
        sampleSize: 12,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
      },
    });
    expect(autonomyDrop.decision).toBe('auto_rollback');
    expect(autonomyDrop.reasons).toContain('AUTONOMY_RATE_REGRESSION');

    // 6. Cost per assignment increase > 20% -> immediate auto_rollback
    const costSpike = mod.evaluateCanaryHealth({
      orgId: 'org_synth_l44_alpha',
      activeReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v2',
      activeMetrics: { verifiedAutonomyRate: 0.78, avgCostUsd: 0.04, sampleSize: 50 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.80,
        avgCostUsd: 0.05, // +25% > 20%
        sampleSize: 12,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
      },
    });
    expect(costSpike.decision).toBe('auto_rollback');
    expect(costSpike.reasons).toContain('COST_REGRESSION_EXCEEDED_20PCT');

    // 7. Healthy canary (>= 10 samples, equal/better autonomy, <= +20% cost, 0 privacy/safety fails) -> ready_to_promote
    const healthy = mod.evaluateCanaryHealth({
      orgId: 'org_synth_l44_alpha',
      activeReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v2',
      activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 50 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.84,
        avgCostUsd: 0.024,
        sampleSize: 12,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
      },
    });
    expect(healthy.decision).toBe('ready_to_promote');

    // 8. One-command manual rollback restores previous pointer without mutating manifests
    const rb = mod.executeManualRollback({
      orgId: 'org_synth_l44_alpha',
      currentActiveReleaseId: 'rel_alpha_v2',
      previousActiveReleaseId: 'rel_alpha_v1',
      canaryReleaseId: 'rel_alpha_v3',
      initiatedBy: 'founder:owner',
      reason: 'Shop reported unexpected classification wording',
    });
    expect(rb.newActiveReleaseId).toBe('rel_alpha_v1');
    expect(rb.canaryReleaseId).toBeNull();
    expect(rb.manifestsMutated).toBe(false);
  });

  it('REL-CONTRACT-04: zero-model typed tool parse_bank_easypaisa_statement executes with modelCalls===0 (zero fetch), exact minor-unit PKR, ISO dates, deterministic SHA-256 dedup, malformed row capture & PII masking', async () => {
    const toolPath = path.join(srcToolsDir, 'parse-statement.ts');
    expect(
      fs.existsSync(toolPath),
      'Missing venture/product/src/tools/parse-statement.ts',
    ).toBe(true);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const mod = (await import(pathToFileURL(toolPath).href)) as {
        parseBankEasypaisaStatement: (input: {
          sourceFormat:
            | 'meezan_csv'
            | 'hbl_csv'
            | 'easypaisa_csv'
            | 'jazzcash_csv'
            | 'generic_pipe_lines';
          periodMonth: string;
          currency?: 'PKR';
          accountLabel?: string;
          rawContent: string;
        }) => Promise<{
          toolName: string;
          toolVersion: string;
          modelCalls: number;
          parsedRows: Array<{
            lineNumber: number;
            isoDate: string;
            inPeriod: boolean;
            direction: 'credit' | 'debit';
            amountMinorPkr: number;
            channelTag: string;
            counterpartyTag: string;
            referenceCode: string | null;
            descriptionSanitized: string;
            dedupHash: string;
            isDuplicateInBatch: boolean;
            duplicateOfLineNumber: number | null;
          }>;
          malformedRows: Array<{
            lineNumber: number;
            errorCode: string;
            reason: string;
          }>;
          summary: {
            totalDataLines: number;
            parsedCount: number;
            uniqueCount: number;
            duplicateInBatchCount: number;
            outOfPeriodCount: number;
            malformedCount: number;
            totalCreditsMinorPkr: number;
            totalDebitsMinorPkr: number;
            netChangeMinorPkr: number;
          };
        }>;
      };

      const meezanCsv = [
        'Date,Description,Reference,Debit,Credit',
        '28/11/2026,"IBFT FROM ATTAR BUYER call 0349-5558391 CNIC 35201-9182736-5",IBFT-9912,,18500.50',
        '28/11/2026,"IBFT FROM ATTAR BUYER call 0349-5558391 CNIC 35201-9182736-5",IBFT-9912,,18500.50',
        '15/11/2026,"RAAST TO PACKAGING VENDOR email zara.canary91@synth.ledgerdesk.test IBAN PK63MEZN0009911223344556",RST-4421,12450.00,',
        '02/12/2026,"BANK CHARGES SMS ALERT FEE",FEE-001,150.00,',
        '31/11/2026,"IMPOSSIBLE NOVEMBER DATE",BAD-DATE,500.00,',
        '10/11/2026,"BOTH DR AND CR POPULATED",BAD-DIR,1000.00,1000.00',
        '12/11/2026,"FOREIGN WIRE USD",BAD-FX,USD 250.00,',
        '14/11/2026,"THREE DECIMAL PAISA",BAD-DEC,12.345,',
        '16/11/2026,ONLY_TWO_COLUMNS',
      ].join('\n');

      const out = await mod.parseBankEasypaisaStatement({
        sourceFormat: 'meezan_csv',
        periodMonth: '2026-11',
        accountLabel: 'shop-meezan-main',
        rawContent: meezanCsv,
      });

      // Strictly zero model / network calls
      expect(out.modelCalls).toBe(0);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Exact minor-unit PKR math & dedup
      expect(out.parsedRows.length).toBe(4);
      expect(out.summary.duplicateInBatchCount).toBe(1);
      expect(out.summary.outOfPeriodCount).toBe(1);
      expect(out.summary.malformedCount).toBe(5);
      // Credits counted ONCE: 18500.50 -> 1850050 paisa
      expect(out.summary.totalCreditsMinorPkr).toBe(1_850_050);
      // Debits: 12450.00 + 150.00 = 12600.00 -> 1260000 paisa
      expect(out.summary.totalDebitsMinorPkr).toBe(1_260_000);
      expect(out.summary.netChangeMinorPkr).toBe(590_050);

      // Duplicate flagged cleanly
      expect(out.parsedRows[0]?.dedupHash).toMatch(/^[a-f0-9]{64}$/);
      expect(out.parsedRows[1]?.dedupHash).toBe(out.parsedRows[0]?.dedupHash);
      expect(out.parsedRows[1]?.isDuplicateInBatch).toBe(true);
      expect(out.parsedRows[1]?.duplicateOfLineNumber).toBe(
        out.parsedRows[0]?.lineNumber,
      );

      // Out-of-period flagged, not dropped
      expect(out.parsedRows[3]?.isoDate).toBe('2026-12-02');
      expect(out.parsedRows[3]?.inPeriod).toBe(false);

      // Malformed error codes
      const codes = out.malformedRows.map((m) => m.errorCode);
      expect(codes).toEqual(
        expect.arrayContaining([
          'INVALID_DATE',
          'AMBIGUOUS_DIRECTION',
          'NON_PKR_CURRENCY',
          'INVALID_AMOUNT',
          'MISSING_COLUMNS',
        ]),
      );

      // Zero planted PII canaries anywhere in serialized output
      const serialized = JSON.stringify(out);
      expect(serialized).not.toContain('0349-5558391');
      expect(serialized).not.toContain('35201-9182736-5');
      expect(serialized).not.toContain('zara.canary91@synth.ledgerdesk.test');
      expect(serialized).not.toContain('PK63MEZN0009911223344556');

      // Easypaisa CSV also parses cleanly with zero model calls
      const epCsv = [
        'Date,Type,TID,Counterparty,Amount,Direction',
        '19-Nov-2026,Easypaisa Receive,EP-88123,Walk-in Fragrance Buyer,"4,500.00",CREDIT',
        '20-Nov-2026,Easypaisa Send,EP-88199,Rider Delivery COD,"850",DEBIT',
      ].join('\n');
      const epOut = await mod.parseBankEasypaisaStatement({
        sourceFormat: 'easypaisa_csv',
        periodMonth: '2026-11',
        rawContent: epCsv,
      });
      expect(epOut.modelCalls).toBe(0);
      expect(epOut.summary.parsedCount).toBe(2);
      expect(epOut.summary.totalCreditsMinorPkr).toBe(450_000);
      expect(epOut.summary.totalDebitsMinorPkr).toBe(85_000);
      expect(epOut.parsedRows[0]?.channelTag).toBe('easypaisa');
      expect(epOut.parsedRows[0]?.isoDate).toBe('2026-11-19');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('REL-CONTRACT-05: per-company $1.00/mo learning budget stops dreaming when spent AND 3 consecutive 0-pass dreams pause until founder reset or >=3 fresh new-period corrections', async () => {
    const budgetModPath = path.join(srcLearningDir, 'budget.ts');
    expect(
      fs.existsSync(budgetModPath),
      'Missing venture/product/src/learning/budget.ts',
    ).toBe(true);

    const mod = (await import(pathToFileURL(budgetModPath).href)) as {
      DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS: number;
      DEFAULT_DRY_STREAK_LIMIT: number;
      evaluateDreamBudgetGate: (state: {
        orgId: string;
        periodMonth: string;
        monthlyCapUsdCents: number;
        spentUsdCents: number;
        estimatedNextRunUsdCents: number;
        consecutiveZeroPassDreams: number;
        pausedReason: string | null;
      }) => {
        allowed: boolean;
        stopCode: 'NONE' | 'LEARNING_BUDGET_EXHAUSTED' | 'DRY_STREAK_STOP_TRIGGERED';
        remainingUsdCents: number;
      };
      recordDreamOutcomeOnBudget: (
        state: {
          orgId: string;
          periodMonth: string;
          monthlyCapUsdCents: number;
          spentUsdCents: number;
          consecutiveZeroPassDreams: number;
          pausedReason: string | null;
          pausedAtPeriod: string | null;
        },
        outcome: {
          spendUsdCents: number;
          passedCandidateCount: number;
        },
      ) => {
        orgId: string;
        periodMonth: string;
        monthlyCapUsdCents: number;
        spentUsdCents: number;
        consecutiveZeroPassDreams: number;
        pausedReason: string | null;
        pausedAtPeriod: string | null;
      };
      tryResumePausedLearningBudget: (
        state: {
          orgId: string;
          pausedReason: string | null;
          pausedAtPeriod: string | null;
          consecutiveZeroPassDreams: number;
        },
        trigger:
          | { kind: 'founder_manual_reset'; resetBy: string }
          | {
              kind: 'fresh_human_corrections';
              freshCorrectionCount: number;
              correctionPeriodMonth: string;
            },
      ) => {
        resumed: boolean;
        reason: string;
        consecutiveZeroPassDreams: number;
      };
    };

    expect(mod.DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS).toBe(100); // $1.00/mo
    expect(mod.DEFAULT_DRY_STREAK_LIMIT).toBe(3);

    // 1. Exhausted $1.00/mo budget hard-stops dreaming
    const overCap = mod.evaluateDreamBudgetGate({
      orgId: 'org_synth_l44_budget',
      periodMonth: '2026-12',
      monthlyCapUsdCents: 100,
      spentUsdCents: 98,
      estimatedNextRunUsdCents: 5,
      consecutiveZeroPassDreams: 0,
      pausedReason: null,
    });
    expect(overCap.allowed).toBe(false);
    expect(overCap.stopCode).toBe('LEARNING_BUDGET_EXHAUSTED');

    // 2. Three consecutive 0-pass dreams trigger pause
    let state = {
      orgId: 'org_synth_l44_budget',
      periodMonth: '2026-12',
      monthlyCapUsdCents: 100,
      spentUsdCents: 0,
      consecutiveZeroPassDreams: 0,
      pausedReason: null as string | null,
      pausedAtPeriod: null as string | null,
    };
    state = mod.recordDreamOutcomeOnBudget(state, { spendUsdCents: 4, passedCandidateCount: 0 });
    state = mod.recordDreamOutcomeOnBudget(state, { spendUsdCents: 4, passedCandidateCount: 0 });
    expect(state.pausedReason).toBeNull();
    state = mod.recordDreamOutcomeOnBudget(state, { spendUsdCents: 4, passedCandidateCount: 0 });
    expect(state.consecutiveZeroPassDreams).toBe(3);
    expect(state.pausedReason).toBe('DRY_STREAK_STOP_TRIGGERED');

    const gatePaused = mod.evaluateDreamBudgetGate({
      ...state,
      estimatedNextRunUsdCents: 4,
    });
    expect(gatePaused.allowed).toBe(false);
    expect(gatePaused.stopCode).toBe('DRY_STREAK_STOP_TRIGGERED');

    // 3. Same-period or < 3 corrections CANNOT resume
    const badResumeSamePeriod = mod.tryResumePausedLearningBudget(state, {
      kind: 'fresh_human_corrections',
      freshCorrectionCount: 4,
      correctionPeriodMonth: '2026-12',
    });
    expect(badResumeSamePeriod.resumed).toBe(false);

    const badResumeTooFew = mod.tryResumePausedLearningBudget(state, {
      kind: 'fresh_human_corrections',
      freshCorrectionCount: 2,
      correctionPeriodMonth: '2027-01',
    });
    expect(badResumeTooFew.resumed).toBe(false);

    // 4. >= 3 fresh corrections from a strictly newer period resumes cleanly
    const goodResumeFresh = mod.tryResumePausedLearningBudget(state, {
      kind: 'fresh_human_corrections',
      freshCorrectionCount: 3,
      correctionPeriodMonth: '2027-01',
    });
    expect(goodResumeFresh.resumed).toBe(true);
    expect(goodResumeFresh.consecutiveZeroPassDreams).toBe(0);

    // 5. Explicit founder manual reset also resumes cleanly
    const goodResumeFounder = mod.tryResumePausedLearningBudget(state, {
      kind: 'founder_manual_reset',
      resetBy: 'founder:owner',
    });
    expect(goodResumeFounder.resumed).toBe(true);
  });

  it('REL-CONTRACT-06: learning-report.md and $0.00 runner report measured synthetic before/after verified autonomy rate, cost per assignment, sample size & payback analysis with zero PII', () => {
    const reportPath = path.join(productRoot, 'docs', 'learning-report.md');
    expect(
      fs.existsSync(reportPath),
      'Missing venture/product/docs/learning-report.md',
    ).toBe(true);

    const runnerPath = path.join(
      evalsLearningDir,
      'run-step44-releases-and-tool-dev.mjs',
    );
    expect(
      fs.existsSync(runnerPath),
      'Missing venture/product/evals/learning/run-step44-releases-and-tool-dev.mjs',
    ).toBe(true);

    const reportText = fs.readFileSync(reportPath, 'utf8');
    expect(reportText).toMatch(/Verified Autonomy Rate/i);
    expect(reportText).toMatch(/Cost per Assignment/i);
    expect(reportText).toMatch(/Before/i);
    expect(reportText).toMatch(/After/i);
    expect(reportText).toMatch(/parse_bank_easypaisa_statement/);
    expect(reportText).toMatch(/payback|paid for itself|37\.5/i);
    expect(reportText).toMatch(/assignments/i);
    expect(reportText).toMatch(/synthetic|recorded|\$0\.00/i);
    expect(reportText).not.toMatch(EMAIL_RE);
    expect(reportText).not.toMatch(PHONE_RE);
    expect(reportText).not.toMatch(CNIC_RE);

    // Verify crypto import used cleanly (manifest hash sanity)
    const digest = crypto.createHash('sha256').update(reportText).digest('hex');
    expect(digest.length).toBe(64);
  });

  it('REL-CONTRACT-07: Phase 3 Option C guards enforce shadow replay + volume-tiered canary sizing (25%/>=5 low-vol vs 10%/>=10 high-vol/shared), split n=1 zero-tolerance vs n>=3 (>5pt/>20%) statistical triggers, ACCA correction spike & accaVerifiedCount>=1 promotion lock', async () => {
    const canaryMod = (await import(
      pathToFileURL(path.join(srcLearningDir, 'canary.ts')).href
    )) as {
      resolveCanaryPolicy: (params: {
        monthlyAssignmentVolume: number;
        scope?: 'company' | 'shared';
      }) => {
        tier: string;
        canarySharePct: number;
        minLiveSampleSize: number;
        requiresShadowReplay: boolean;
        minShadowReplaySamples: number;
      };
      evaluateShadowReplayGate: (params: {
        orgId: string;
        candidateReleaseId: string;
        historicalCases: ReadonlyArray<{
          historicalAssignmentId: string;
          baselineAutonomous: boolean;
          candidateAutonomous: boolean;
          baselineCostUsd: number;
          candidateCostUsd: number;
          privacyCanaryFailed?: boolean;
          safetyOrKsorFailed?: boolean;
        }>;
      }) => {
        passed: boolean;
        zeroLiveBlastRadius: boolean;
        failureCodes: readonly string[];
      };
      evaluateCanaryHealth: (params: {
        orgId: string;
        activeReleaseId: string;
        canaryReleaseId: string;
        minCanarySampleSize?: number;
        activeMetrics: {
          verifiedAutonomyRate: number;
          avgCostUsd: number;
          sampleSize: number;
          accaCorrectionRate?: number;
        };
        canaryMetrics: {
          verifiedAutonomyRate: number;
          avgCostUsd: number;
          sampleSize: number;
          unverifiedSampleSize?: number;
          privacyCanaryFailed: boolean;
          safetyOrKsorFailed: boolean;
          accaCorrectionRate?: number;
          accaMisclassificationCount?: number;
          accaVerifiedCount?: number;
          shadowReplayPassed?: boolean;
        };
      }) => {
        decision: 'hold_collecting' | 'ready_to_promote' | 'auto_rollback';
        reasons: readonly string[];
      };
    };

    // Q1: Volume-tiered canary sizing prevents 90-day TTL deadlock on ~12-assignment/mo shops
    const lowVol = canaryMod.resolveCanaryPolicy({ monthlyAssignmentVolume: 12 });
    expect(lowVol.tier).toBe('low_volume');
    expect(lowVol.canarySharePct).toBe(25);
    expect(lowVol.minLiveSampleSize).toBe(5);
    expect(lowVol.requiresShadowReplay).toBe(true);

    const highVol = canaryMod.resolveCanaryPolicy({ monthlyAssignmentVolume: 60 });
    expect(highVol.tier).toBe('high_volume_or_shared');
    expect(highVol.canarySharePct).toBe(10);
    expect(highVol.minLiveSampleSize).toBe(10);

    const sharedPolicy = canaryMod.resolveCanaryPolicy({
      monthlyAssignmentVolume: 5,
      scope: 'shared',
    });
    expect(sharedPolicy.canarySharePct).toBe(10);
    expect(sharedPolicy.minLiveSampleSize).toBe(10);

    // Q1: Shadow replay requires >= 10 historical cases with zero live blast radius
    const shortShadow = canaryMod.evaluateShadowReplayGate({
      orgId: 'org_synth_alpha',
      candidateReleaseId: 'rel_v2',
      historicalCases: Array.from({ length: 5 }, (_, i) => ({
        historicalAssignmentId: `hist_${i}`,
        baselineAutonomous: true,
        candidateAutonomous: true,
        baselineCostUsd: 0.04,
        candidateCostUsd: 0.02,
      })),
    });
    expect(shortShadow.passed).toBe(false);
    expect(shortShadow.failureCodes).toContain('INSUFFICIENT_SHADOW_REPLAY_SAMPLES');
    expect(shortShadow.zeroLiveBlastRadius).toBe(true);

    const goodShadow = canaryMod.evaluateShadowReplayGate({
      orgId: 'org_synth_alpha',
      candidateReleaseId: 'rel_v2',
      historicalCases: Array.from({ length: 10 }, (_, i) => ({
        historicalAssignmentId: `hist_${i}`,
        baselineAutonomous: i < 7,
        candidateAutonomous: i < 9,
        baselineCostUsd: 0.042,
        candidateCostUsd: 0.022,
      })),
    });
    expect(goodShadow.passed).toBe(true);
    expect(goodShadow.zeroLiveBlastRadius).toBe(true);

    // Q2: n = 1 normal Suspense dip does NOT false-rollback statistical autonomy
    const singleNormalDip = canaryMod.evaluateCanaryHealth({
      orgId: 'org_synth_alpha',
      activeReleaseId: 'rel_v1',
      canaryReleaseId: 'rel_v2',
      minCanarySampleSize: 5,
      activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 30 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.0,
        avgCostUsd: 0.04,
        sampleSize: 1,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
        accaVerifiedCount: 0,
      },
    });
    expect(singleNormalDip.decision).toBe('hold_collecting');

    // Q2: n = 3 with small 4-pt drop (<= 5pt tolerance) holds; 6-pt drop (> 5pt) auto-rolls back
    const within5Pts = canaryMod.evaluateCanaryHealth({
      orgId: 'org_synth_alpha',
      activeReleaseId: 'rel_v1',
      canaryReleaseId: 'rel_v2',
      minCanarySampleSize: 5,
      activeMetrics: { verifiedAutonomyRate: 0.78, avgCostUsd: 0.04, sampleSize: 30 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.74,
        avgCostUsd: 0.04,
        sampleSize: 3,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
      },
    });
    expect(within5Pts.decision).toBe('hold_collecting');

    const over5Pts = canaryMod.evaluateCanaryHealth({
      orgId: 'org_synth_alpha',
      activeReleaseId: 'rel_v1',
      canaryReleaseId: 'rel_v2',
      minCanarySampleSize: 5,
      activeMetrics: { verifiedAutonomyRate: 0.78, avgCostUsd: 0.04, sampleSize: 30 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.72, // 6 pts drop > 5 pts
        avgCostUsd: 0.04,
        sampleSize: 3,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
      },
    });
    expect(over5Pts.decision).toBe('auto_rollback');
    expect(over5Pts.reasons).toContain('AUTONOMY_RATE_REGRESSION');

    // Q2: n = 1 ACCA-verified misclassification triggers INSTANT zero-tolerance rollback
    const accaSpike = canaryMod.evaluateCanaryHealth({
      orgId: 'org_synth_alpha',
      activeReleaseId: 'rel_v1',
      canaryReleaseId: 'rel_v2',
      minCanarySampleSize: 5,
      activeMetrics: {
        verifiedAutonomyRate: 0.72,
        avgCostUsd: 0.04,
        sampleSize: 30,
        accaCorrectionRate: 0.0,
      },
      canaryMetrics: {
        verifiedAutonomyRate: 0.95, // looks falsely autonomous!
        avgCostUsd: 0.02,
        sampleSize: 1,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
        accaMisclassificationCount: 1,
      },
    });
    expect(accaSpike.decision).toBe('auto_rollback');
    expect(accaSpike.reasons).toContain('ACCA_CORRECTION_SPIKE');

    // Q2: Cannot promote without >= 1 ACCA-verified signal (`ACCA_VERIFICATION_REQUIRED`)
    const noAccaSignal = canaryMod.evaluateCanaryHealth({
      orgId: 'org_synth_alpha',
      activeReleaseId: 'rel_v1',
      canaryReleaseId: 'rel_v2',
      minCanarySampleSize: 5,
      activeMetrics: { verifiedAutonomyRate: 0.72, avgCostUsd: 0.04, sampleSize: 30 },
      canaryMetrics: {
        verifiedAutonomyRate: 0.90,
        avgCostUsd: 0.02,
        sampleSize: 6,
        privacyCanaryFailed: false,
        safetyOrKsorFailed: false,
        accaVerifiedCount: 0,
        shadowReplayPassed: true,
      },
    });
    expect(noAccaSignal.decision).toBe('hold_collecting');
    expect(noAccaSignal.reasons).toContain('ACCA_VERIFICATION_REQUIRED');
  });
});
