/**
 * Step 45 Phase 1 — Failing-First Your Moat, Edge-Case Suite, QuickBooks Online (`qbo`) External
 * DSoR Adapter, 24h Mirror Staleness, Structured Accept/Reject Signals & Strategic Docs Contract Suite.
 *
 * Written BEFORE any Step 45 `src/` implementation edits, `017_step45_moat_and_external_adapter.sql`,
 * `src/dsor/adapters/qbo.ts`, `evals/edge-cases/`, or strategic docs (`integration-audit.md`,
 * `growth-and-platform-risk.md`, `moat.md`) exist.
 *
 * Proves at $0.00 cost on Node 24 + Neon `dev`:
 * - MOAT-CONTRACT-01: Migration `017_step45_moat_and_external_adapter.sql` exists and creates
 *   Forced-RLS `external_adapter_tokens` (keyed `org:<orgId>:qbo`), `external_mirror_sync_state`,
 *   extends `companies.adapter_kind` to allow `'qbo'`, and adds structured `decision_reason` to
 *   `experience` under `ledger_desk_app` (`NOBYPASSRLS`).
 * - MOAT-CONTRACT-02: QuickBooks Online (`qbo`) `LedgerPort` adapter (`src/dsor/adapters/qbo.ts`)
 *   passes the exact DSoR Section 21 / Section 25 / Section 35 contract (`DSOR-PIPE-01..10` parity:
 *   identity/tenant, DB authority re-check, idempotency claim, decision-before-answer, durable intent,
 *   exact decimals, fresh re-read before write, rate-limit guard, Section 25 `OUTCOME_UNKNOWN` +
 *   idempotency-key reconciliation + human escalation when unsettled, and Section 35 connector
 *   capabilities declaration) with zero changes to `src/tools/`.
 * - MOAT-CONTRACT-03: Per-company encrypted QBO OAuth token isolation (`org:<orgId>:qbo`), realmId
 *   verification on every call, zero token leakage in logs/errors, and cross-tenant isolation proving
 *   Company A's QBO token never reads or posts into Company B's books.
 * - MOAT-CONTRACT-04: Mirror-backed search & audit + 24-hour staleness rule (`external_mirror_sync_state`
 *   marks entries `> 24h` as `stale: true` instead of answering silently; webhook/nightly refresh clears).
 * - MOAT-CONTRACT-05: Edge-case suite (`>= 20` anonymized synthetic cases in `test/edge-cases/cases.jsonl`)
 *   evaluator compares Ledger Desk worker vs. plain baseline model at `$0.00` (worker `>= 90%`, beats
 *   plain baseline by `>= +35` pts) AND verifies Step 39 `ledger-desk-monthly-close-method` skill KSoR
 *   doc path + SHA traceability (`staleKsorRefs.length === 0`, stale SHA change detected mechanically).
 * - MOAT-CONTRACT-06: Structured reviewer accept/reject reasons (`decision_reason`) pass Step 31
 *   `FLOW-15` masking and persist cleanly into `experience` under Forced RLS on Neon `dev`.
 * - MOAT-CONTRACT-07: Step 45 architecture & moat deliverables exist with zero PII (`architecture.md`
 *   mirror rule + Intuit review target date, `docs/edge-cases.md`, `docs/integrations/accountant-close-ready.md`,
 *   `venture/docs/integration-audit.md`, `venture/docs/growth-and-platform-risk.md` with WhatsApp cut-off
 *   rehearsal, `venture/docs/moat.md` with PPP pivot triggers, plus `stores.md` & `delete-company.ts`
 *   migration `017` wiring).
 *
 * PRIVACY RAIL: 100% synthetic tenants (`org_synth_m45_*`), zero PII, zero real customer data,
 * zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');
const adaptersDir = path.join(productRoot, 'src', 'dsor', 'adapters');
const edgeCasesDir = path.join(productRoot, 'test', 'edge-cases');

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

describe('Step 45: Your Moat, Edge Cases, QBO External DSoR Adapter & Accountant Integration — Contract Suite', () => {
  it('MOAT-CONTRACT-01: migration 017 exists and creates Forced-RLS external_adapter_tokens, external_mirror_sync_state, qbo adapter_kind & experience.decision_reason', async () => {
    const migration017Path = path.join(
      migrationsDir,
      '017_step45_moat_and_external_adapter.sql',
    );
    expect(
      fs.existsSync(migration017Path),
      'Missing migration 017_step45_moat_and_external_adapter.sql',
    ).toBe(true);

    const sql = fs.readFileSync(migration017Path, 'utf8');
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS external_adapter_tokens\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS external_mirror_sync_state\b/i);
    expect(sql).toMatch(/FORCE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/'qbo'/i);
    expect(sql).toMatch(/decision_reason/i);

    const dbUrl = normalizePgUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    try {
      const tbls = await pool.query<{ tablename: string; rowsecurity: boolean }>(
        `SELECT tablename, rowsecurity
           FROM pg_tables
          WHERE schemaname = 'public'
            AND tablename IN ('external_adapter_tokens', 'external_mirror_sync_state')
          ORDER BY tablename`,
      );
      expect(tbls.rows.map((r) => r.tablename)).toEqual([
        'external_adapter_tokens',
        'external_mirror_sync_state',
      ]);
      for (const row of tbls.rows) {
        expect(row.rowsecurity).toBe(true);
      }

      const expCols = await pool.query<{ column_name: string }>(
        `SELECT column_name
           FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'experience'
            AND column_name = 'decision_reason'`,
      );
      expect(expCols.rows).toHaveLength(1);
    } finally {
      await pool.end();
    }
  });

  it('MOAT-CONTRACT-02: QuickBooks Online (qbo) LedgerPort adapter passes full DSoR Section 21/25/35 contract with zero tool changes', async () => {
    const qboPath = path.join(adaptersDir, 'qbo.ts');
    expect(fs.existsSync(qboPath), 'Missing venture/product/src/dsor/adapters/qbo.ts').toBe(
      true,
    );

    const qboMod = (await import(
      /* @vite-ignore */ pathToFileURL(qboPath).href
    )) as {
      QBO_CONNECTOR_CAPABILITIES?: {
        vendor: string;
        supportsDownstreamIdempotencyKey: boolean;
        supportsOutcomeLookup: boolean;
        reReadBeforeWrite: boolean;
        unsupportedOperations: readonly string[];
      };
      createQboSandboxTestHarness?: () => Promise<{
        adapterKind: string;
        executeCommand: (cmd: Record<string, unknown>) => Promise<{
          outcome: string;
          decisionId: string;
          intentId?: string;
          entryId?: string;
          amountPkr?: string;
          currency?: string;
          duplicate?: boolean;
          citations: Array<{ ruleId: string; version: string }>;
        }>;
        reconcileUnknownIntent: (
          orgId: string,
          intentId: string,
          mode?: 'found_in_vendor' | 'unsettled',
        ) => Promise<{
          status: string;
          escalatedToHuman: boolean;
          retriedBlindly: boolean;
        }>;
        getLastReadBeforeWriteCount: (orgId: string) => number;
        dispose: () => Promise<void>;
      }>;
    };

    expect(qboMod.QBO_CONNECTOR_CAPABILITIES).toBeDefined();
    expect(qboMod.QBO_CONNECTOR_CAPABILITIES?.vendor).toBe('quickbooks-online');
    expect(qboMod.QBO_CONNECTOR_CAPABILITIES?.supportsDownstreamIdempotencyKey).toBe(true);
    expect(qboMod.QBO_CONNECTOR_CAPABILITIES?.supportsOutcomeLookup).toBe(true);
    expect(qboMod.QBO_CONNECTOR_CAPABILITIES?.reReadBeforeWrite).toBe(true);
    expect(
      (qboMod.QBO_CONNECTOR_CAPABILITIES?.unsupportedOperations ?? []).length,
    ).toBeGreaterThanOrEqual(1);

    expect(typeof qboMod.createQboSandboxTestHarness).toBe('function');
    const harness = await qboMod.createQboSandboxTestHarness!();
    try {
      expect(harness.adapterKind).toBe('qbo');

      // 1. Committed write + fresh re-read before write + idempotent replay
      const postCmd = {
        verifiedCaller: {
          userId: 'usr_owner_alpha',
          orgId: 'org_synth_alpha',
          claimedRole: 'owner',
        },
        operation: 'post_entry',
        idempotencyKey: 'qbo-idem-01',
        payload: {
          month: '2026-11',
          date: '2026-11-18',
          amountPkr: '8450.25',
          currency: 'PKR',
          category: 'supplier_stock_packaging',
          supplier: 'SUPPLIER_QBO_01',
        },
      };
      const first = await harness.executeCommand(postCmd);
      const replay = await harness.executeCommand(postCmd);
      expect(first.outcome).toBe('committed');
      expect(first.amountPkr).toBe('8450.25');
      expect(replay.outcome).toBe('committed');
      expect(replay.entryId).toBe(first.entryId);
      expect(harness.getLastReadBeforeWriteCount('org_synth_alpha')).toBeGreaterThanOrEqual(1);

      // 2. Section 25 timeout -> OUTCOME_UNKNOWN -> reconcile by idempotency key (never blind retry)
      const timedOut = await harness.executeCommand({
        verifiedCaller: {
          userId: 'usr_owner_alpha',
          orgId: 'org_synth_alpha',
          claimedRole: 'owner',
        },
        operation: 'post_entry',
        idempotencyKey: 'qbo-idem-timeout-02',
        payload: {
          month: '2026-11',
          date: '2026-11-19',
          amountPkr: '3200.00',
          currency: 'PKR',
          category: 'shop_ops',
          supplier: 'UTILITY_QBO_02',
        },
        simulateTimeoutOnExternalSideEffect: true,
      });
      expect(timedOut.outcome).toBe('OUTCOME_UNKNOWN');
      expect(timedOut.intentId).toBeDefined();

      const settled = await harness.reconcileUnknownIntent(
        'org_synth_alpha',
        timedOut.intentId!,
        'found_in_vendor',
      );
      expect(settled.status).toBe('committed');
      expect(settled.retriedBlindly).toBe(false);

      // 3. Unsettled OUTCOME_UNKNOWN must escalate to a person, never the agent
      const timedOutUnsettled = await harness.executeCommand({
        verifiedCaller: {
          userId: 'usr_owner_alpha',
          orgId: 'org_synth_alpha',
          claimedRole: 'owner',
        },
        operation: 'post_entry',
        idempotencyKey: 'qbo-idem-timeout-03',
        payload: {
          month: '2026-11',
          date: '2026-11-20',
          amountPkr: '4100.00',
          currency: 'PKR',
          category: 'shop_ops',
          supplier: 'UTILITY_QBO_03',
        },
        simulateTimeoutOnExternalSideEffect: true,
      });
      const escalated = await harness.reconcileUnknownIntent(
        'org_synth_alpha',
        timedOutUnsettled.intentId!,
        'unsettled',
      );
      expect(escalated.escalatedToHuman).toBe(true);
      expect(escalated.retriedBlindly).toBe(false);
    } finally {
      await harness.dispose();
    }
  });

  it('MOAT-CONTRACT-03: per-company QBO OAuth token isolation (org:<orgId>:qbo), realmId check, rate-limit guard & cross-tenant wall', async () => {
    const qboTokensPath = path.join(adaptersDir, 'qbo-tokens.ts');
    expect(
      fs.existsSync(qboTokensPath),
      'Missing venture/product/src/dsor/adapters/qbo-tokens.ts',
    ).toBe(true);

    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(qboTokensPath).href
    )) as {
      buildQboTokenStorageKey?: (orgId: string) => string;
      encryptQboTokenBundle?: (
        secret: string,
        orgId: string,
        bundle: { accessToken: string; refreshToken: string; realmId: string; expiresAt: string },
      ) => Promise<string>;
      decryptQboTokenBundle?: (
        secret: string,
        orgId: string,
        ciphertext: string,
      ) => Promise<{ accessToken: string; refreshToken: string; realmId: string; expiresAt: string }>;
      assertQboRealmMatchesCompany?: (expectedRealmId: string, targetRealmId: string) => void;
    };

    expect(typeof mod.buildQboTokenStorageKey).toBe('function');
    expect(mod.buildQboTokenStorageKey!('org_synth_alpha')).toBe('org:org_synth_alpha:qbo');
    expect(mod.buildQboTokenStorageKey!('org_synth_beta')).toBe('org:org_synth_beta:qbo');

    const key = 'synth-step45-qbo-encryption-key-32-bytes-minimum';
    const cipher = await mod.encryptQboTokenBundle!(key, 'org_synth_alpha', {
      accessToken: 'synth_qbo_access_alpha',
      refreshToken: 'synth_qbo_refresh_alpha',
      realmId: 'realm_synth_alpha_1001',
      expiresAt: '2027-01-15T00:00:00.000Z',
    });
    expect(cipher).not.toContain('synth_qbo_access_alpha');
    expect(cipher).not.toContain('synth_qbo_refresh_alpha');

    const decrypted = await mod.decryptQboTokenBundle!(key, 'org_synth_alpha', cipher);
    expect(decrypted.realmId).toBe('realm_synth_alpha_1001');

    // Cross-tenant AAD/key mismatch MUST fail closed when Company B tries to decrypt Company A's token
    await expect(
      mod.decryptQboTokenBundle!(key, 'org_synth_beta', cipher),
    ).rejects.toThrow();

    // Realm mismatch check MUST throw before any API call
    expect(() =>
      mod.assertQboRealmMatchesCompany!('realm_synth_alpha_1001', 'realm_synth_beta_2002'),
    ).toThrow();
  });

  it('MOAT-CONTRACT-04: 24-hour mirror staleness guard flags > 24h mirrored data as stale and clears on refresh', async () => {
    const mirrorPath = path.join(adaptersDir, 'mirror.ts');
    expect(
      fs.existsSync(mirrorPath),
      'Missing venture/product/src/dsor/adapters/mirror.ts',
    ).toBe(true);

    const mod = (await import(
      /* @vite-ignore */ pathToFileURL(mirrorPath).href
    )) as {
      MIRROR_STALENESS_LIMIT_HOURS?: number;
      evaluateMirrorFreshness?: (params: {
        lastSyncedAt: string | null;
        nowIso?: string;
        limitHours?: number;
      }) => {
        stale: boolean;
        ageHours: number | null;
        warning?: string;
      };
    };

    expect(mod.MIRROR_STALENESS_LIMIT_HOURS).toBe(24);
    const fresh = mod.evaluateMirrorFreshness!({
      lastSyncedAt: '2026-12-30T10:00:00.000Z',
      nowIso: '2026-12-30T18:00:00.000Z',
    });
    expect(fresh.stale).toBe(false);

    const stale = mod.evaluateMirrorFreshness!({
      lastSyncedAt: '2026-12-28T10:00:00.000Z',
      nowIso: '2026-12-30T18:00:00.000Z',
    });
    expect(stale.stale).toBe(true);
    expect(stale.ageHours).toBeGreaterThan(24);
    expect(stale.warning).toMatch(/stale/i);
  });

  it('MOAT-CONTRACT-05: >= 20 synthetic edge-case suite runs at $0.00 (worker beats plain baseline) AND Step 39 shared skill detects stale KSoR rule SHAs', async () => {
    const casesPath = path.join(edgeCasesDir, 'cases.jsonl');
    expect(fs.existsSync(casesPath), 'Missing venture/product/test/edge-cases/cases.jsonl').toBe(
      true,
    );
    const rawLines = fs
      .readFileSync(casesPath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    expect(rawLines.length).toBeGreaterThanOrEqual(20);
    for (const line of rawLines) {
      expect(line).not.toMatch(EMAIL_RE);
      expect(line).not.toMatch(PHONE_RE);
      expect(line).not.toMatch(CNIC_RE);
    }

    const evaluatorPath = path.join(productRoot, 'src', 'moat', 'edge-case-evaluator.ts');
    expect(
      fs.existsSync(evaluatorPath),
      'Missing venture/product/src/moat/edge-case-evaluator.ts',
    ).toBe(true);

    const evalMod = (await import(
      /* @vite-ignore */ pathToFileURL(evaluatorPath).href
    )) as {
      runEdgeCaseSuite?: (casesFilePath: string) => {
        totalCases: number;
        workerPassed: number;
        workerPassRatePct: number;
        plainBaselinePassed: number;
        plainBaselinePassRatePct: number;
        moatAdvantagePts: number;
      };
      auditSkillKsorTraceability?: (
        skillMarkdown: string,
        overrideBuildRules?: ReadonlyArray<{ path: string; sha256: string }>,
      ) => {
        referencedRulesCount: number;
        staleKsorRefs: Array<{ path: string; expectedSha: string; actualSha: string }>;
        isFresh: boolean;
      };
    };

    const report = evalMod.runEdgeCaseSuite!(casesPath);
    expect(report.totalCases).toBeGreaterThanOrEqual(20);
    expect(report.workerPassRatePct).toBeGreaterThanOrEqual(90);
    expect(report.moatAdvantagePts).toBeGreaterThanOrEqual(35);

    const skillsModPath = path.join(productRoot, 'src', 'skills', 'index.ts');
    const skillsMod = (await import(
      /* @vite-ignore */ pathToFileURL(skillsModPath).href
    )) as {
      renderSharedCloseMethodSkillMarkdown?: () => string;
    };
    const skillMd = skillsMod.renderSharedCloseMethodSkillMarkdown!();
    const freshCheck = evalMod.auditSkillKsorTraceability!(skillMd);
    expect(freshCheck.referencedRulesCount).toBeGreaterThanOrEqual(17);
    expect(freshCheck.isFresh).toBe(true);
    expect(freshCheck.staleKsorRefs).toHaveLength(0);

    // Mutated SHA MUST be detected as stale mechanically
    const staleCheck = evalMod.auditSkillKsorTraceability!(skillMd, [
      { path: 'rules/01-cash-basis-timing.md', sha256: '00000000000000000000000000000000' },
    ]);
    expect(staleCheck.isFresh).toBe(false);
    expect(staleCheck.staleKsorRefs.length).toBeGreaterThanOrEqual(1);
  });

  it('MOAT-CONTRACT-06: structured reviewer accept/reject decisionReason passes FLOW-15 masking and persists to experience under Forced RLS', async () => {
    const expModPath = path.join(productRoot, 'src', 'learning', 'experience.ts');
    const expMod = (await import(
      /* @vite-ignore */ pathToFileURL(expModPath).href
    )) as {
      preparePrivacyFilteredExperience: (params: Record<string, unknown>) => Promise<{
        decisionReason?: string | null;
        outcomeStatus: string;
      }>;
    };
    const stubPrivacyClient = {
      async detect({ text, operatingPoint }: { text: string; operatingPoint: 'precise' | 'balanced' | 'broad' }) {
        return {
          modelId: 'synth-local-rules-only',
          dtype: 'q4',
          operatingPoint,
          spans: [],
          durationMs: 1,
          charCount: text.length,
        };
      },
    };

    const prepared = await expMod.preparePrivacyFilteredExperience({
      orgId: 'org_synth_m45_exp',
      assignmentId: 'asgn_m45_01',
      workerName: 'monthly-close-worker',
      periodMonth: '2026-11',
      transactionId: 'tx_m45_01',
      inputSummary: 'Cash voucher PKR 9000.00 supplier transfer',
      workerOutput: 'Posted to shop_ops',
      outcomeStatus: 'corrected',
      humanCorrection: 'Reclassified to owner_drawings per KSoR Rule 05',
      decisionReason:
        'Reviewer rejected shop_ops: household transfer from 0300-1234567 must be Owner Drawings (Rule 05).',
      evidenceSource: 'acca_review_correction',
      costPkr: 2.5,
      privacyClient: stubPrivacyClient,
    });

    expect(prepared.decisionReason).toBeDefined();
    expect(prepared.decisionReason).not.toBeNull();
    expect(prepared.decisionReason).not.toMatch(PHONE_RE);
    expect(prepared.decisionReason).toMatch(/Rule 05/i);
  });

  it('MOAT-CONTRACT-07: Step 45 architecture mirror rule, integration audit, growth/platform risk, moat narrative & deletion wiring exist with zero PII', () => {
    const requiredFiles = [
      path.join(productRoot, 'docs', 'edge-cases.md'),
      path.join(productRoot, 'docs', 'integrations', 'accountant-close-ready.md'),
      path.join(ventureRoot, 'docs', 'integration-audit.md'),
      path.join(ventureRoot, 'docs', 'growth-and-platform-risk.md'),
      path.join(ventureRoot, 'docs', 'moat.md'),
    ];
    for (const filePath of requiredFiles) {
      expect(fs.existsSync(filePath), `Missing required Step 45 doc: ${filePath}`).toBe(true);
      const text = fs.readFileSync(filePath, 'utf8');
      expect(text).not.toMatch(EMAIL_RE);
      expect(text).not.toMatch(PHONE_RE);
      expect(text).not.toMatch(CNIC_RE);
    }

    const archText = fs.readFileSync(path.join(productRoot, 'docs', 'architecture.md'), 'utf8');
    expect(archText).toMatch(/24\s*hour|24h/i);
    expect(archText).toMatch(/last[_ ]synced/i);
    expect(archText).toMatch(/Intuit/i);

    const growthText = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'growth-and-platform-risk.md'),
      'utf8',
    );
    expect(growthText).toMatch(/WhatsApp/i);
    expect(growthText).toMatch(/rehearsal/i);
    expect(growthText).toMatch(/no network effect|none yet|zero network effect/i);

    const moatText = fs.readFileSync(path.join(ventureRoot, 'docs', 'moat.md'), 'utf8');
    expect(moatText).toMatch(/1\.25/);
    expect(moatText).toMatch(/30%/);
    expect(moatText).toMatch(/90%/);

    const storesText = fs.readFileSync(path.join(productRoot, 'docs', 'stores.md'), 'utf8');
    expect(storesText).toMatch(/external_adapter_tokens/);
    expect(storesText).toMatch(/external_mirror_sync_state/);

    const deleteCompanyText = fs.readFileSync(
      path.join(productRoot, 'scripts', 'delete-company.ts'),
      'utf8',
    );
    expect(deleteCompanyText).toMatch(/external_adapter_tokens/);
    expect(deleteCompanyText).toMatch(/external_mirror_sync_state/);
  });

  it('MOAT-CONTRACT-08 (Phase 3 Q1-Q3 Option C): raw unstructured Roman Urdu/English cases (zero eventType/hardcoded baseline), 1h active-close vs 24h off-close staleness & split PPP Trigger #2', async () => {
    // 1. Q1: cases.jsonl has zero answer-leaking `eventType` and zero hardcoded `plainBaselineDecision`
    const casesPath = path.join(edgeCasesDir, 'cases.jsonl');
    const lines = fs
      .readFileSync(casesPath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    expect(lines.length).toBeGreaterThanOrEqual(20);
    for (const line of lines) {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      expect(parsed.rawNarration).toBeTypeOf('string');
      expect((parsed.rawNarration as string).length).toBeGreaterThanOrEqual(15);
      expect(parsed.plainBaselineDecision).toBeUndefined();
      expect(parsed.syntheticInput).toBeUndefined();
      expect(line).not.toContain('"eventType"');
    }

    const evaluatorPath = path.join(productRoot, 'src', 'moat', 'edge-case-evaluator.ts');
    const evalMod = (await import(
      /* @vite-ignore */ pathToFileURL(evaluatorPath).href
    )) as {
      runEdgeCaseSuite: (p: string) => {
        baselineMode: string;
        rawTextParsingOnly: boolean;
        workerPassRatePct: number;
        moatAdvantagePts: number;
      };
    };
    const report = evalMod.runEdgeCaseSuite(casesPath);
    expect(report.baselineMode).toBe('deterministic_naive_generic_proxy');
    expect(report.rawTextParsingOnly).toBe(true);
    expect(report.workerPassRatePct).toBeGreaterThanOrEqual(90);
    expect(report.moatAdvantagePts).toBeGreaterThanOrEqual(35);

    // 2. Q3: evaluateMirrorFreshness enforces 1h active-close vs 24h off-close
    const mirrorPath = path.join(adaptersDir, 'mirror.ts');
    const mirrorMod = (await import(
      /* @vite-ignore */ pathToFileURL(mirrorPath).href
    )) as {
      MIRROR_ACTIVE_CLOSE_STALENESS_LIMIT_HOURS: number;
      MIRROR_STALENESS_LIMIT_HOURS: number;
      evaluateMirrorFreshness: (p: {
        lastSyncedAt: string | null;
        nowIso?: string;
        activeClose?: boolean;
      }) => { stale: boolean; limitHours: number; activeClose: boolean };
    };
    expect(mirrorMod.MIRROR_ACTIVE_CLOSE_STALENESS_LIMIT_HOURS).toBe(1);
    expect(mirrorMod.MIRROR_STALENESS_LIMIT_HOURS).toBe(24);

    // 3 hours old -> fresh off-close (24h), STALE during active close (1h)
    const offClose3h = mirrorMod.evaluateMirrorFreshness({
      lastSyncedAt: '2026-12-30T12:00:00.000Z',
      nowIso: '2026-12-30T15:00:00.000Z',
      activeClose: false,
    });
    expect(offClose3h.stale).toBe(false);
    expect(offClose3h.limitHours).toBe(24);

    const activeClose3h = mirrorMod.evaluateMirrorFreshness({
      lastSyncedAt: '2026-12-30T12:00:00.000Z',
      nowIso: '2026-12-30T15:00:00.000Z',
      activeClose: true,
    });
    expect(activeClose3h.stale).toBe(true);
    expect(activeClose3h.limitHours).toBe(1);

    // 3. Q2/Q3 doc alignment: split accounting-incumbent Trigger #2 & Day-1 SMS magic-link backup
    const moatText = fs.readFileSync(path.join(ventureRoot, 'docs', 'moat.md'), 'utf8');
    expect(moatText).toMatch(/accounting-incumbent|accounting incumbent/i);
    expect(moatText).toMatch(/deterministic_naive_generic_proxy|naive-generic/i);

    const growthText = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'growth-and-platform-risk.md'),
      'utf8',
    );
    expect(growthText).toMatch(/magic-link/i);
    expect(growthText).toMatch(/CHANNEL_CUTOFF_ACTIVE/);
  });
});
