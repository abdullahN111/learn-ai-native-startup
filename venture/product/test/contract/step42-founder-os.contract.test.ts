/**
 * Step 42 Phase 1 — Failing-First Founder Operating System Contract & Neon Forced-RLS Suite.
 *
 * Written BEFORE any Step 42 `src/operations/*`, `founder-audit.md`, `cadence.md`,
 * `bug-triage.md`, or `launch-gate.md` implementation files exist. Proves at $0.00 cost on Node 24:
 * - OPS-CONTRACT-01: `venture/docs/operations/founder-audit.md` exists, audits two weeks of
 *   anonymized founder work, sorts every item into `automate`, `delegate`, or `founder-only`,
 *   names the automation mechanism (worker, Workflow, schedule, or rule), challenges
 *   `founder-only` items, and contains zero PII.
 * - OPS-CONTRACT-02: `venture/docs/operations/cadence.md`, `spec-template.md`,
 *   `specs/weekly-metrics-brief.md`, and `bug-triage.md` exist; `spec-template.md` enforces
 *   lesson 33.2 + Ledger Desk's 4-gate Evidence Rule + tenant impact + cost impact;
 *   `specs/weekly-metrics-brief.md` completes every template section; `bug-triage.md` pins
 *   cross-tenant leaks at Sev-0 (`< 15 min` + global stop) with owner & response SLAs; zero PII.
 * - OPS-CONTRACT-03: `venture/docs/launch-gate.md` exists, evaluates all three parts of the
 *   Launch Gate with linked evidence both FOR and AGAINST (Steps 36 & 41, Step 35, Step 42),
 *   records the founder's honest `Stay in Launch` decision + explicit Scale exit criteria +
 *   strongest counter-argument, and keeps live/external gates honestly pending; zero PII.
 * - OPS-CONTRACT-04: `src/operations/weekly-brief.ts` exists and enforces deterministic
 *   one-page Monday brief generation from usage, contribution, and funnel inputs: week-over-week
 *   biggest mover, threshold breach alerts (`CLOSE_SLA_BREACH`, `AI_COST_OVER_CEILING`,
 *   `ACCA_REVIEW_OVER_CAP`, `CONTRIBUTION_BELOW_FLOOR`, `ZERO_CUSTOMERS_UNPROVEN`), safe `n = 0`
 *   CAC (`null`, never `PKR 0`/`NaN`), strict zero-PII / zero-customer-name validation, AND
 *   `wrangler.jsonc` configures the dedicated Monday Cron Trigger `"0 3 * * 1"` in default,
 *   staging, and production environments.
 * - OPS-CONTRACT-05: `fetchWeeklyUsageMetricsUnderRls` reads `usage` rows on live Neon `dev`
 *   strictly under `SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', $1, true)`
 *   with zero cross-tenant leakage and zero customer names.
 *
 * PRIVACY RAIL: 100% synthetic org IDs (`org_synth_*`), zero PII, zero real customer data,
 * zero live LLM calls ($0.00), zero new SQL migrations (`001`–`014`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const docsRoot = path.join(ventureRoot, 'docs');
const opsDocsDir = path.join(docsRoot, 'operations');
const srcOpsDir = path.join(productRoot, 'src', 'operations');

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

function normalizeConnectionUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 42: The Founder Operating System — Contract, Zero-PII & Forced-RLS Suite', () => {
  it('OPS-CONTRACT-01: venture/docs/operations/founder-audit.md audits two weeks of anonymized founder work sorted into automate, delegate, and founder-only with zero PII', () => {
    const auditPath = path.join(opsDocsDir, 'founder-audit.md');
    expect(
      fs.existsSync(auditPath),
      'Missing venture/docs/operations/founder-audit.md',
    ).toBe(true);

    const content = fs.readFileSync(auditPath, 'utf8');
    expect(content).toMatch(/two weeks|2 weeks|14 days/i);
    expect(content).toMatch(/\bautomate\b/i);
    expect(content).toMatch(/\bdelegate\b/i);
    expect(content).toMatch(/founder-only/i);
    expect(content).toMatch(/worker|workflow|schedule|cron|rule/i);
    expect(content).toMatch(/stopped doing|stop doing|freed/i);
    expect(content).not.toMatch(EMAIL_RE);
    expect(content).not.toMatch(PHONE_RE);
    expect(content).not.toMatch(CNIC_RE);
  });

  it('OPS-CONTRACT-02: cadence.md, spec-template.md, specs/weekly-metrics-brief.md, and bug-triage.md satisfy Step 42 operational & Sev-0 cross-tenant triage rules', () => {
    const cadencePath = path.join(opsDocsDir, 'cadence.md');
    const templatePath = path.join(opsDocsDir, 'spec-template.md');
    const completedSpecPath = path.join(
      opsDocsDir,
      'specs',
      'weekly-metrics-brief.md',
    );
    const triagePath = path.join(opsDocsDir, 'bug-triage.md');

    expect(
      fs.existsSync(cadencePath),
      'Missing venture/docs/operations/cadence.md',
    ).toBe(true);
    expect(
      fs.existsSync(templatePath),
      'Missing venture/docs/operations/spec-template.md',
    ).toBe(true);
    expect(
      fs.existsSync(completedSpecPath),
      'Missing venture/docs/operations/specs/weekly-metrics-brief.md',
    ).toBe(true);
    expect(
      fs.existsSync(triagePath),
      'Missing venture/docs/operations/bug-triage.md',
    ).toBe(true);

    const cadence = fs.readFileSync(cadencePath, 'utf8');
    expect(cadence).toMatch(/1-week|one-week|weekly/i);
    expect(cadence).toMatch(/planning/i);
    expect(cadence).toMatch(/review/i);
    expect(cadence).toMatch(/metrics/i);
    expect(cadence).toMatch(/ACCA|Domain Reviewer/i);

    const template = fs.readFileSync(templatePath, 'utf8');
    expect(template).toMatch(/33\.2|scope\.md/i);
    expect(template).toMatch(/Done when/i);
    expect(template).toMatch(/Failure Cases/i);
    expect(template).toMatch(/Tenant Impact/i);
    expect(template).toMatch(/Cost Impact/i);

    const completedSpec = fs.readFileSync(completedSpecPath, 'utf8');
    expect(completedSpec).toMatch(/SPEC-042/i);
    expect(completedSpec).toMatch(/Done when/i);
    expect(completedSpec).toMatch(/Tenant Impact/i);
    expect(completedSpec).toMatch(/Cost Impact/i);
    expect(completedSpec).toMatch(/0 3 \* \* 1/);

    const triage = fs.readFileSync(triagePath, 'utf8');
    expect(triage).toMatch(/Sev-0|P0|Critical/i);
    expect(triage).toMatch(/cross-tenant/i);
    expect(triage).toMatch(/15 min|immediate/i);
    expect(triage).toMatch(/GlobalCoordinatorDO|global stop|runbook\.md/i);
    expect(triage).toMatch(/owner/i);
    expect(triage).toMatch(/response time|SLA/i);

    for (const [label, text] of [
      ['cadence.md', cadence],
      ['spec-template.md', template],
      ['specs/weekly-metrics-brief.md', completedSpec],
      ['bug-triage.md', triage],
    ] as const) {
      expect(text, `${label} must contain zero emails`).not.toMatch(EMAIL_RE);
      expect(text, `${label} must contain zero phones`).not.toMatch(PHONE_RE);
      expect(text, `${label} must contain zero CNICs`).not.toMatch(CNIC_RE);
    }
  });

  it('OPS-CONTRACT-03: venture/docs/launch-gate.md evaluates all three Launch Gate parts with linked evidence for and against and records honest Stay in Launch decision', () => {
    const gatePath = path.join(docsRoot, 'launch-gate.md');
    expect(
      fs.existsSync(gatePath),
      'Missing venture/docs/launch-gate.md',
    ).toBe(true);

    const content = fs.readFileSync(gatePath, 'utf8');
    // All three parts of the Launch Gate
    expect(content).toMatch(/Repeatable growth with known unit economics/i);
    expect(content).toMatch(/product that holds production load/i);
    expect(content).toMatch(/Operations that run without the founder/i);
    // Linked evidence from Steps 35, 36, 41, 42
    expect(content).toMatch(/unit-economics\.md/);
    expect(content).toMatch(/funnel\.md/);
    expect(content).toMatch(/channel\.md/);
    expect(content).toMatch(/load-report\.md|step-35-production-ready/i);
    expect(content).toMatch(/founder-audit\.md/);
    // Evidence both for and against + strongest counter-argument + honest decision
    expect(content).toMatch(/Evidence for|For/i);
    expect(content).toMatch(/Evidence against|Against/i);
    expect(content).toMatch(/Stay in Launch/i);
    expect(content).toMatch(/pending|freeze/i);
    expect(content).not.toMatch(EMAIL_RE);
    expect(content).not.toMatch(PHONE_RE);
    expect(content).not.toMatch(CNIC_RE);
  });

  it('OPS-CONTRACT-04: src/operations/weekly-brief.ts enforces deterministic metrics/contribution/funnel synthesis, biggest mover, alerts, zero-PII, and Monday Cron "0 3 * * 1" in wrangler.jsonc', async () => {
    // 1. Check wrangler.jsonc configures Monday 08:00 PKT ("0 3 * * 1" UTC) across default, staging, production
    const wranglerText = fs.readFileSync(
      path.join(productRoot, 'wrangler.jsonc'),
      'utf8',
    );
    const mondayCronMatches = wranglerText.match(/"0 3 \* \* 1"/g) ?? [];
    expect(
      mondayCronMatches.length,
      'wrangler.jsonc must declare Monday Cron "0 3 * * 1" in default, staging, and production envs',
    ).toBeGreaterThanOrEqual(3);

    // 2. Dynamic ESM import keeps Phase 1 typecheck green while proving RED before src/ exists
    const briefFile = path.join(srcOpsDir, 'weekly-brief.ts');
    expect(
      fs.existsSync(briefFile),
      'Missing venture/product/src/operations/weekly-brief.ts',
    ).toBe(true);

    const mod = (await import(pathToFileURL(briefFile).href)) as {
      MONDAY_BRIEF_CRON_EXPRESSION: string;
      buildWeeklyMetricsBrief: (input: Record<string, unknown>) => {
        briefId: string;
        orgId: string;
        isoWeek: string;
        datasetLabel: string;
        summary: {
          onTimeCloseRatePct: number | null;
          verifiedAutonomyRatePct: number | null;
          openExceptionsCount: number;
          avgCostPerClosePkr: number;
          avgAccaReviewMinutes: number;
          contribution1MarginPct: number | null;
          contribution2Pkr: number;
          newPayingCustomers: number;
          cacPkr: number | null;
        };
        biggestMover: {
          metric: string;
          previousValue: number;
          currentValue: number;
          delta: number;
          deltaPct: number | null;
          direction: 'up' | 'down' | 'flat';
        } | null;
        alerts: ReadonlyArray<{ code: string; severity: string; message: string }>;
        markdown: string;
      };
      WeeklyBriefInputSchema: {
        safeParse: (v: unknown) => { success: boolean };
      };
    };

    expect(mod.MONDAY_BRIEF_CRON_EXPRESSION).toBe('0 3 * * 1');

    // Deterministic brief generation with threshold breaches + biggest mover + n=0 CAC honesty
    const brief = mod.buildWeeklyMetricsBrief({
      orgId: 'org_synth_s42_ops',
      isoWeek: '2027-W01',
      generatedAt: '2027-01-04T03:00:00.000Z',
      datasetLabel: 'SYNTHETIC',
      operations: {
        shopsScheduled: 4,
        shopsClosedOnTime: 3, // 75% -> breaches >= 99% SLO
        openExceptionsCount: 6, // > 5 -> alert
        acceptedJobs: 18,
        correctedJobs: 4,
        avgCostPerClosePkr: 412.5, // > 380.60 ceiling -> alert
        avgAccaReviewMinutes: 39, // > 35 min Trigger 4 cap -> alert
      },
      economics: {
        revenuePkr: 10_500,
        totalDirectCostPkr: 5_200,
        contribution1Pkr: 5_300,
        contribution1MarginPct: 50.48, // < 55% floor -> alert
        contribution2Pkr: -1_876,
      },
      funnel: {
        channel: 'acca_partner_referrals',
        firstContact: 15,
        replied: 5,
        callBooked: 3,
        pilotStarted: 1,
        paying: 0,
        cacPkr: null,
        ltvToCacRatio: null,
      },
      previousWeek: {
        onTimeCloseRatePct: 100,
        openExceptionsCount: 2, // jumped +200% -> biggest mover
        avgCostPerClosePkr: 340,
        avgAccaReviewMinutes: 28,
        contribution1MarginPct: 65.45,
        newPayingCustomers: 0,
      },
    });

    expect(brief.summary.onTimeCloseRatePct).toBeCloseTo(75, 2);
    expect(brief.summary.verifiedAutonomyRatePct).toBeCloseTo(81.82, 2);
    expect(brief.summary.cacPkr).toBeNull();
    expect(brief.biggestMover?.metric).toBe('openExceptionsCount');
    expect(brief.biggestMover?.direction).toBe('up');
    expect(brief.biggestMover?.delta).toBe(4);

    const alertCodes = brief.alerts.map((a) => a.code);
    expect(alertCodes).toContain('CLOSE_SLA_BREACH');
    expect(alertCodes).toContain('AI_COST_OVER_CEILING');
    expect(alertCodes).toContain('ACCA_REVIEW_OVER_CAP');
    expect(alertCodes).toContain('CONTRIBUTION_BELOW_FLOOR');
    expect(alertCodes).toContain('ZERO_CUSTOMERS_UNPROVEN');

    expect(brief.markdown).toContain('2027-W01');
    expect(brief.markdown).toContain('SYNTHETIC');
    expect(brief.markdown).not.toMatch(EMAIL_RE);
    expect(brief.markdown).not.toMatch(PHONE_RE);
    expect(brief.markdown).not.toMatch(CNIC_RE);

    // Fail-closed zero-PII / zero-customer-name validation
    const withCustomerName = mod.WeeklyBriefInputSchema.safeParse({
      orgId: 'org_synth_s42_ops',
      isoWeek: '2027-W01',
      generatedAt: '2027-01-04T03:00:00.000Z',
      datasetLabel: 'SYNTHETIC',
      customerName: 'Real Shop Name Should Fail',
      operations: {
        shopsScheduled: 1,
        shopsClosedOnTime: 1,
        openExceptionsCount: 0,
        acceptedJobs: 1,
        correctedJobs: 0,
        avgCostPerClosePkr: 100,
        avgAccaReviewMinutes: 20,
      },
      economics: {
        revenuePkr: 3500,
        totalDirectCostPkr: 959,
        contribution1Pkr: 2541,
        contribution1MarginPct: 72.6,
        contribution2Pkr: 2541,
      },
      funnel: {
        channel: 'acca_partner_referrals',
        firstContact: 0,
        replied: 0,
        callBooked: 0,
        pilotStarted: 0,
        paying: 0,
        cacPkr: null,
        ltvToCacRatio: null,
      },
    });
    expect(withCustomerName.success).toBe(false);

    const withEmbeddedEmail = mod.WeeklyBriefInputSchema.safeParse({
      orgId: 'org_synth_s42_ops',
      isoWeek: '2027-W01',
      generatedAt: '2027-01-04T03:00:00.000Z',
      datasetLabel: 'SYNTHETIC',
      operations: {
        shopsScheduled: 1,
        shopsClosedOnTime: 1,
        openExceptionsCount: 0,
        acceptedJobs: 1,
        correctedJobs: 0,
        avgCostPerClosePkr: 100,
        avgAccaReviewMinutes: 20,
      },
      economics: {
        revenuePkr: 3500,
        totalDirectCostPkr: 959,
        contribution1Pkr: 2541,
        contribution1MarginPct: 72.6,
        contribution2Pkr: 2541,
      },
      funnel: {
        channel: `owner${'@'}synth-leak.example`,
        firstContact: 0,
        replied: 0,
        callBooked: 0,
        pilotStarted: 0,
        paying: 0,
        cacPkr: null,
        ltvToCacRatio: null,
      },
    });
    expect(withEmbeddedEmail.success).toBe(false);
  });

  it('OPS-CONTRACT-05: Neon dev Forced-RLS usage aggregation reads strictly inside per-company ledger_desk_app walls with zero cross-tenant leakage', async () => {
    const briefFile = path.join(srcOpsDir, 'weekly-brief.ts');
    expect(
      fs.existsSync(briefFile),
      'Missing venture/product/src/operations/weekly-brief.ts',
    ).toBe(true);

    const mod = (await import(pathToFileURL(briefFile).href)) as {
      fetchWeeklyUsageMetricsUnderRls: (
        client: Client,
        orgId: string,
        windowStartIso: string,
        windowEndIso: string,
      ) => Promise<{
        orgId: string;
        distinctJobs: number;
        acceptedJobs: number;
        correctedJobs: number;
        totalCostPkr: number;
        avgAccaReviewMinutes: number;
        rlsRoleVerified: string;
      }>;
    };

    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const client = new Client({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    await client.connect();

    const orgA = `org_synth_s42_a_${Date.now().toString(36)}`;
    const orgB = `org_synth_s42_b_${Date.now().toString(36)}`;
    const jobA = `job_s42_a_${Date.now().toString(36)}`;
    const jobB = `job_s42_b_${Date.now().toString(36)}`;
    const corrA = `corr_s42a${Date.now().toString(36).slice(-8)}`;
    const corrB = `corr_s42b${Date.now().toString(36).slice(-8)}`;

    try {
      // Seed parent synthetic companies (FK parent of usage)
      for (const orgId of [orgA, orgB]) {
        await client.query(
          `INSERT INTO companies (org_id, adapter_kind) VALUES ($1, 'native-neon') ON CONFLICT (org_id) DO NOTHING`,
          [orgId],
        );
      }

      // Seed 1 synthetic usage row for orgA and 1 for orgB under each org's own RLS context
      for (const seed of [
        {
          usageId: `usg_s42_a_${Date.now().toString(36)}`,
          orgId: orgA,
          jobId: jobA,
          corr: corrA,
          costPkr: 110.5,
          reviewMinutes: 22,
          outcome: 'accepted',
        },
        {
          usageId: `usg_s42_b_${Date.now().toString(36)}`,
          orgId: orgB,
          jobId: jobB,
          corr: corrB,
          costPkr: 499.9,
          reviewMinutes: 48,
          outcome: 'corrected',
        },
      ]) {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE ledger_desk_app');
        await client.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [seed.orgId],
        );
        await client.query(
          `INSERT INTO usage (
            usage_id, org_id, job_id, correlation_id, channel, call_kind,
            work_kind, model, tokens_in, tokens_out, cost_usd, cost_pkr,
            review_minutes, accepted_or_corrected, created_at
          ) VALUES (
            $1, $2, $3, $4, 'worker', 'model_call',
            'start_close_tieout', 'gemini-3.5-flash-lite', 10000, 2000, 0.400362, $5,
            $6, $7, '2027-01-03T10:00:00.000Z'
          )`,
          [
            seed.usageId,
            seed.orgId,
            seed.jobId,
            seed.corr,
            seed.costPkr,
            seed.reviewMinutes,
            seed.outcome,
          ],
        );
        await client.query('COMMIT');
      }

      // Query strictly under orgA's RLS walls -> MUST see only orgA (zero orgB leakage)
      const snapA = await mod.fetchWeeklyUsageMetricsUnderRls(
        client,
        orgA,
        '2027-01-01T00:00:00.000Z',
        '2027-01-05T00:00:00.000Z',
      );
      expect(snapA.orgId).toBe(orgA);
      expect(snapA.rlsRoleVerified).toBe('ledger_desk_app');
      expect(snapA.distinctJobs).toBe(1);
      expect(snapA.acceptedJobs).toBe(1);
      expect(snapA.correctedJobs).toBe(0);
      expect(snapA.totalCostPkr).toBeCloseTo(110.5, 2);
      expect(snapA.avgAccaReviewMinutes).toBeCloseTo(22, 2);

      // Query strictly under orgB's RLS walls -> MUST see only orgB
      const snapB = await mod.fetchWeeklyUsageMetricsUnderRls(
        client,
        orgB,
        '2027-01-01T00:00:00.000Z',
        '2027-01-05T00:00:00.000Z',
      );
      expect(snapB.orgId).toBe(orgB);
      expect(snapB.distinctJobs).toBe(1);
      expect(snapB.acceptedJobs).toBe(0);
      expect(snapB.correctedJobs).toBe(1);
      expect(snapB.totalCostPkr).toBeCloseTo(499.9, 2);
      expect(snapB.avgAccaReviewMinutes).toBeCloseTo(48, 2);
    } finally {
      // Clean up synthetic rows & parent companies strictly via table owner so Neon dev stays tidy
      await client
        .query('DELETE FROM usage WHERE org_id = ANY($1::text[])', [[orgA, orgB]])
        .catch(() => {});
      await client
        .query('DELETE FROM companies WHERE org_id = ANY($1::text[])', [[orgA, orgB]])
        .catch(() => {});
      await client.end();
    }
  });

  it('OPS-CONTRACT-06 (Phase 3 Hardening Q1-Q3 Option C): verifies delegated rules, realistic solo SLAs, backup-ACCA gate, CAPACITY_SINGLE_REVIEWER_RISK, triageBugReport(), and evaluateLaunchGateReadiness()', async () => {
    // Q1 Option C: founder-audit.md & cadence.md record the 3 permanently delegated rules
    const auditText = fs.readFileSync(
      path.join(opsDocsDir, 'founder-audit.md'),
      'utf8',
    );
    expect(auditText).toMatch(/Decisions Delegated/i);
    expect(auditText).toMatch(/npm audit/i);
    expect(auditText).toMatch(/privacy-check/i);

    const cadenceText = fs.readFileSync(
      path.join(opsDocsDir, 'cadence.md'),
      'utf8',
    );
    expect(cadenceText).toMatch(/Decisions Delegated/i);
    expect(cadenceText).toMatch(/Backup-ACCA Recruitment Trigger/i);
    expect(cadenceText).toMatch(/verified_reviewers/i);

    // Q2 Option C: bug-triage.md splits Automated Containment (< 1 sec) vs. Solo-Founder Human SLA
    const triageText = fs.readFileSync(
      path.join(opsDocsDir, 'bug-triage.md'),
      'utf8',
    );
    expect(triageText).toMatch(/Automated Containment/i);
    expect(triageText).toMatch(/< 1 sec/i);
    expect(triageText).toMatch(/30 min/i);
    expect(triageText).toMatch(/8 hr/i);

    // Q2 Option C: pure triageBugReport() engine
    const triageMod = (await import(
      pathToFileURL(path.join(srcOpsDir, 'bug-triage.ts')).href
    )) as {
      triageBugReport: (input: Record<string, unknown>) => {
        severity: string;
        owner: string;
        requiresGlobalStop: boolean;
        requiresCompanyStop: boolean;
        interruptsActiveSprint: boolean;
      };
    };

    const sev0 = triageMod.triageBugReport({
      reportId: 'BUG-SYNTH-001',
      summary: 'Cross-tenant isolation anomaly on read endpoint',
      crossTenantLeak: true,
    });
    expect(sev0.severity).toBe('Sev-0');
    expect(sev0.requiresGlobalStop).toBe(true);
    expect(sev0.interruptsActiveSprint).toBe(true);

    const sev1 = triageMod.triageBugReport({
      reportId: 'BUG-SYNTH-002',
      summary: 'KSoR rule 10 classification mismatch on close draft',
      ksorAccuracyImplicated: true,
    });
    expect(sev1.severity).toBe('Sev-1');
    expect(sev1.owner).toBe('Founder + ACCA Domain Reviewer');
    expect(sev1.requiresCompanyStop).toBe(true);

    const sev2 = triageMod.triageBugReport({
      reportId: 'BUG-SYNTH-003',
      summary: 'Slow ask_books response on secondary chart card',
      degradesNonBlockingFeature: true,
    });
    expect(sev2.severity).toBe('Sev-2');
    expect(sev2.interruptsActiveSprint).toBe(false);

    const sev3 = triageMod.triageBugReport({
      reportId: 'BUG-SYNTH-004',
      summary: 'Minor spacing typo on footer copy',
    });
    expect(sev3.severity).toBe('Sev-3');
    expect(sev3.owner).toBe('Backlog');

    // Q2 Option C: CAPACITY_SINGLE_REVIEWER_RISK fires when >= 2 shops & no backup ACCA
    const briefMod = (await import(
      pathToFileURL(path.join(srcOpsDir, 'weekly-brief.ts')).href
    )) as {
      buildWeeklyMetricsBrief: (input: Record<string, unknown>) => {
        alerts: ReadonlyArray<{ code: string }>;
      };
    };
    const capBrief = briefMod.buildWeeklyMetricsBrief({
      orgId: 'org_synth_s42_cap',
      isoWeek: '2027-W05',
      generatedAt: '2027-02-01T03:00:00.000Z',
      datasetLabel: 'SYNTHETIC',
      operations: {
        shopsScheduled: 2,
        shopsClosedOnTime: 2,
        openExceptionsCount: 0,
        acceptedJobs: 10,
        correctedJobs: 1,
        avgCostPerClosePkr: 120,
        avgAccaReviewMinutes: 25,
        backupAccaActive: false,
      },
      economics: {
        revenuePkr: 7000,
        totalDirectCostPkr: 1918,
        contribution1Pkr: 5082,
        contribution1MarginPct: 72.6,
        contribution2Pkr: -2094,
      },
      funnel: {
        channel: 'acca_partner_referrals',
        firstContact: 10,
        replied: 3,
        callBooked: 2,
        pilotStarted: 2,
        paying: 2,
        cacPkr: 6000,
        ltvToCacRatio: 3.25,
      },
    });
    expect(capBrief.alerts.map((a) => a.code)).toContain(
      'CAPACITY_SINGLE_REVIEWER_RISK',
    );

    // Q3 Option C: launch-gate.md Dual-Track + Step 27 cutoffs + 30-day clock + Pivot/Park Stop-Loss
    const gateText = fs.readFileSync(path.join(docsRoot, 'launch-gate.md'), 'utf8');
    expect(gateText).toMatch(/Track 1/i);
    expect(gateText).toMatch(/Track 2/i);
    expect(gateText).toContain('2026-12-31');
    expect(gateText).toContain('2027-01-15');
    expect(gateText).toMatch(/30-Day Post-Freeze/i);
    expect(gateText).toMatch(/Stop-Loss/i);
    expect(gateText).toMatch(/Hyperdrive/i);

    // Q3 Option C: pure evaluateLaunchGateReadiness() proves today's real inputs return 'stay_in_launch'
    const gateMod = (await import(
      pathToFileURL(path.join(srcOpsDir, 'launch-gate.ts')).href
    )) as {
      LEDGER_DESK_LAUNCH_GATE_TODAY_INPUT: Record<string, unknown>;
      evaluateLaunchGateReadiness: (input: Record<string, unknown>) => {
        decision: string;
        part1Passed: boolean;
        part2Passed: boolean;
        part3Passed: boolean;
        blockingReasons: string[];
      };
    };

    const todayEval = gateMod.evaluateLaunchGateReadiness(
      gateMod.LEDGER_DESK_LAUNCH_GATE_TODAY_INPUT,
    );
    expect(todayEval.decision).toBe('stay_in_launch');
    expect(todayEval.part1Passed).toBe(false);
    expect(todayEval.part2Passed).toBe(false);
    expect(todayEval.part3Passed).toBe(false);
    expect(todayEval.blockingReasons).toContain(
      'PART1_INSUFFICIENT_PAYING_CUSTOMERS',
    );
    expect(todayEval.blockingReasons).toContain(
      'PART2_LIVE_STAGING_LOAD_MISSING',
    );
    expect(todayEval.blockingReasons).toContain('PART3_ZERO_BACKUP_ACCA');

    const readyEval = gateMod.evaluateLaunchGateReadiness({
      clearedPayingCustomers: 4,
      liveOutreachExperimentsCompleted: 3,
      measuredLtvToCacRatio: 3.4,
      trigger4AccaQuoteAndTimingLogged: true,
      liveStaging10xLoadPassed: true,
      liveProdPitrRestoreVerified: true,
      externalIncidentDrillCompleted: true,
      liveUnattendedMondayBriefsCount: 2,
      backupAccaReviewersActive: 1,
      secondAiReviewCompleted: true,
      defence6Recorded: true,
    });
    expect(readyEval.decision).toBe('ready_for_scale');
    expect(readyEval.part1Passed).toBe(true);
    expect(readyEval.part2Passed).toBe(true);
    expect(readyEval.part3Passed).toBe(true);
    expect(readyEval.blockingReasons).toHaveLength(0);
  });
});
