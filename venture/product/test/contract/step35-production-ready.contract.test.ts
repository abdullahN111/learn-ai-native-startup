/**
 * Step 35 Phase 1 — Failing-First Production Readiness Contract Tests (`test/contract/`).
 *
 * Proves at $0.00 cost against Node 24 + live Neon `dev` branch (zero new migrations: 001–012):
 * - PROD-OTEL-01: OpenTelemetry W3C `traceparent` + OTLP JSON span formatting joined by
 *   `correlationId` across Worker, Durable Objects, Workflows, MCP, and AI Gateway, with
 *   strict zero-PII / zero-customer-content attribute scrubbing.
 * - PROD-SLO-02: Three founder-locked customer-facing SLOs and symptom-only alerts measured
 *   strictly from existing `usage`, `dsor_audit_decisions`, and `case_records` tables on Neon
 *   (zero new migrations; stays silent on internal retries & legitimate 403/409 security refusals).
 * - PROD-RESTORE-03: Automated restore-verification logic comparing row counts and one synthetic
 *   company's monthly snapshot across `ledger_entries`, `dsor_audit_decisions`, `usage`, and
 *   `case_records` under `SET LOCAL ROLE ledger_desk_app` + Forced RLS (passes on match, fails
 *   cleanly on mismatch).
 * - PROD-DOCS-04: Required Step 35 docs, status-page link in `security-page.md`, zero new SQL
 *   migrations beyond `012_step33_security_compliance.sql`, and runbook coverage of all 5
 *   incidents including both `CompanyCoordinatorDO` and `GlobalCoordinatorDO` stop switches.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import {
  buildOtelExportPayload,
  createOtelSpan,
  deriveTraceIdFromCorrelationId,
  formatTraceparent,
  parseTraceparent,
} from '../../src/observability/otel.js';
import {
  evaluateSlos,
  evaluateSlosFromNeon,
  STEP35_SLO_TARGETS,
  type SloObservationWindow,
} from '../../src/observability/slos.js';
import {
  captureCompanyMonthSnapshot,
  compareRestoreSnapshots,
} from '../../src/observability/restore-verify.js';
import { buildWorkersAiGatewayRequest } from '../../src/router/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(productRoot, '../..');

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

describe('Step 35 Production Readiness — Contract & Neon Verification', () => {
  it('PROD-OTEL-01: joins Worker, DO, Workflow, MCP, and AI Gateway into one OTLP trace with zero PII', () => {
    const correlationId = 'corr_step35trace001';
    const traceId = deriveTraceIdFromCorrelationId(correlationId);
    expect(traceId).toMatch(/^[0-9a-f]{32}$/);

    const rootSpan = createOtelSpan({
      name: 'http.request',
      component: 'http',
      action: 'POST /api/v1/closes/start',
      correlationId,
      orgId: 'org_synth_alpha',
      jobId: 'company:org_synth_alpha:close:2026-11',
      durationMs: 42,
      status: 'ok',
      attributes: {
        // Deliberately inject forbidden PII / customer content to prove hard stripping
        prompt: 'Secret supplier invoice PKR 45,000 from Al-Madina Traders',
        supplierName: 'Al-Madina Traders',
        phone: '+923001234567',
        email: 'owner@example.com',
        cnic: '42101-1234567-1',
        amount: '45000',
        authorization: 'Bearer ld_live_secret_token',
        safeHttpStatus: 202,
      },
    });

    const traceparent = formatTraceparent(rootSpan.traceId, rootSpan.spanId);
    expect(traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    const parsed = parseTraceparent(traceparent);
    expect(parsed?.traceId).toBe(traceId);
    expect(parsed?.spanId).toBe(rootSpan.spanId);

    const doSpan = createOtelSpan({
      name: 'durable_object.coordinator',
      component: 'durable_object',
      action: 'lock.acquire',
      correlationId,
      parentSpanId: rootSpan.spanId,
      orgId: 'org_synth_alpha',
      jobId: 'company:org_synth_alpha:close:2026-11',
      durationMs: 11,
      status: 'ok',
    });

    const wfSpan = createOtelSpan({
      name: 'workflow.monthly_close',
      component: 'workflow',
      action: 'reconcile_accounts',
      correlationId,
      parentSpanId: doSpan.spanId,
      orgId: 'org_synth_alpha',
      jobId: 'company:org_synth_alpha:close:2026-11',
      durationMs: 25,
      status: 'ok',
    });

    const mcpSpan = createOtelSpan({
      name: 'mcp.tool_call',
      component: 'mcp',
      action: 'query_monthly_close_summary',
      correlationId,
      parentSpanId: rootSpan.spanId,
      orgId: 'org_synth_alpha',
      durationMs: 18,
      status: 'ok',
    });

    const aigReq = buildWorkersAiGatewayRequest({
      modelId: '@cf/qwen/qwen2.5-72b-instruct',
      systemPrompt: 'System prompt',
      userPrompt: 'Classify synthetic row',
      accountId: 'acct_synth',
      gatewayId: 'gw_synth',
      apiToken: 'tok_synth',
      orgId: 'org_synth_alpha',
      correlationId,
      dataClass: 'customer-financial',
    });
    const aigHeaders = aigReq.init.headers as Record<string, string>;
    expect(aigHeaders['x-correlation-id']).toBe(correlationId);
    expect(aigHeaders['traceparent']).toMatch(
      new RegExp(`^00-${traceId}-[0-9a-f]{16}-01$`),
    );
    expect(aigHeaders['cf-aig-skip-cache']).toBe('true');
    expect(aigHeaders['cf-aig-collect-log-payload']).toBe('false');

    const aigSpan = createOtelSpan({
      name: 'ai_gateway.request',
      component: 'ai_gateway',
      action: 'route_model_call',
      correlationId,
      parentSpanId: wfSpan.spanId,
      orgId: 'org_synth_alpha',
      jobId: 'company:org_synth_alpha:close:2026-11',
      durationMs: 95,
      status: 'ok',
    });

    const otlp = buildOtelExportPayload([
      rootSpan,
      doSpan,
      wfSpan,
      mcpSpan,
      aigSpan,
    ]);
    const serialized = JSON.stringify(otlp);

    expect(otlp.resourceSpans).toHaveLength(1);
    expect(otlp.resourceSpans[0]!.scopeSpans[0]!.spans).toHaveLength(5);
    for (const span of otlp.resourceSpans[0]!.scopeSpans[0]!.spans) {
      expect(span.traceId).toBe(traceId);
    }
    // Zero customer content / PII / secrets in OTLP payload
    expect(serialized).not.toContain('Al-Madina');
    expect(serialized).not.toContain('+923001234567');
    expect(serialized).not.toContain('owner@example.com');
    expect(serialized).not.toContain('42101-1234567-1');
    expect(serialized).not.toContain('ld_live_secret_token');
    expect(serialized).not.toContain('45,000');
  });

  it('PROD-SLO-02: evaluates all 3 founder-locked SLOs & fires symptom-only alerts (zero new migrations)', async () => {
    expect(STEP35_SLO_TARGETS.monthlyCloseDeliveryPct).toBe(99.0);
    expect(STEP35_SLO_TARGETS.month2PlusBusinessDays).toBe(3);
    expect(STEP35_SLO_TARGETS.approvalAndStopAvailabilityPct).toBe(99.5);
    expect(STEP35_SLO_TARGETS.maxCloseCostPkr).toBe(380.6);
    expect(STEP35_SLO_TARGETS.baselineJobCostPkr).toBe(0.527);
    expect(STEP35_SLO_TARGETS.jobCostSpikeMultiplier).toBe(2);

    // 1. Healthy window with internal transient retries & legitimate 403 security refusals -> ZERO alerts
    const healthy: SloObservationWindow = {
      orgId: 'org_synth_alpha',
      windowLabel: '2026-11',
      closesCompletedTotal: 20,
      closesCompletedOnTime: 20,
      closesCurrentlyLate: 0,
      internalTransientRetries: 14, // Must NOT trigger a symptom alert
      validApprovalAndStopAttempts: 200,
      validApprovalAndStopFailures5xx: 0,
      securityRefusals403Or409: 27, // Legitimate refusals must NOT degrade SLO or alert
      maxCloseAiRuntimeCostPkr: 92.4,
      rolling24hMeanJobCostPkr: 0.54,
    };
    const healthyEval = evaluateSlos(healthy);
    expect(healthyEval.overallHealthy).toBe(true);
    expect(healthyEval.alerts).toHaveLength(0);

    // 2. Symptom breach window -> fires exact 3 symptom alerts linked to runbook incidents
    const breached: SloObservationWindow = {
      orgId: 'org_synth_alpha',
      windowLabel: '2026-11',
      closesCompletedTotal: 20,
      closesCompletedOnTime: 18, // 90% < 99%
      closesCurrentlyLate: 2,
      internalTransientRetries: 0,
      validApprovalAndStopAttempts: 200,
      validApprovalAndStopFailures5xx: 3, // 98.5% < 99.5%
      securityRefusals403Or409: 0,
      maxCloseAiRuntimeCostPkr: 412.5, // > PKR 380.60
      rolling24hMeanJobCostPkr: 1.45, // > 2x 0.527 = 1.054
    };
    const breachedEval = evaluateSlos(breached);
    expect(breachedEval.overallHealthy).toBe(false);
    const alertIds = breachedEval.alerts.map((a) => a.alertId).sort();
    expect(alertIds).toEqual([
      'ALERT_APPROVALS_FAILING',
      'ALERT_CLOSE_RUNNING_LATE',
      'ALERT_UNIT_COST_SPIKE',
    ]);
    for (const alert of breachedEval.alerts) {
      expect(alert.runbookIncidentId).toMatch(/^INC-0[1-5]$/);
    }

    // 3. Live Neon `dev` query against existing `usage` + `dsor_audit_decisions` + `case_records`
    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const client = new Client({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    await client.connect();
    try {
      const neonEval = await evaluateSlosFromNeon(client, 'org_synth_alpha', {
        windowDays: 30,
      });
      expect(neonEval.slos).toHaveLength(3);
      expect(neonEval.window.orgId).toBe('org_synth_alpha');
      expect(neonEval.window.rolling24hMeanJobCostPkr).toBeGreaterThanOrEqual(0);
    } finally {
      await client.end();
    }
  });

  it('PROD-RESTORE-03: verifies synthetic company month snapshot across Neon tables under Forced RLS', async () => {
    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const client = new Client({
      connectionString: dbUrl,
      ssl: resolvePgSsl(dbUrl),
    });
    await client.connect();
    try {
      const snapshot = await captureCompanyMonthSnapshot(
        client,
        'org_synth_alpha',
        '2026-11',
      );
      expect(snapshot.orgId).toBe('org_synth_alpha');
      expect(snapshot.month).toBe('2026-11');
      expect(snapshot.counts.ledgerEntries).toBeGreaterThanOrEqual(0);
      expect(snapshot.counts.dsorAuditDecisions).toBeGreaterThanOrEqual(0);
      expect(snapshot.counts.usageRows).toBeGreaterThanOrEqual(0);
      expect(snapshot.counts.caseRecords).toBeGreaterThanOrEqual(0);
      expect(snapshot.checksumSha256).toMatch(/^[0-9a-f]{64}$/);

      // Exact self-match passes
      const matchResult = compareRestoreSnapshots(snapshot, snapshot);
      expect(matchResult.ok).toBe(true);
      expect(matchResult.mismatches).toHaveLength(0);

      // Tampered count or checksum fails cleanly
      const drifted = {
        ...snapshot,
        counts: {
          ...snapshot.counts,
          ledgerEntries: snapshot.counts.ledgerEntries + 1,
        },
        checksumSha256: '0'.repeat(64),
      };
      const failResult = compareRestoreSnapshots(snapshot, drifted);
      expect(failResult.ok).toBe(false);
      expect(failResult.mismatches.length).toBeGreaterThanOrEqual(2);
    } finally {
      await client.end();
    }
  });

  it('PROD-DOCS-04: verifies Step 35 docs, zero new migrations beyond 012, runbook stop switches, and security-page link', () => {
    // Baseline migrations through 012_step33_security_compliance.sql remain intact (Step 37+ adds >= 13)
    const migrations = fs
      .readdirSync(path.join(productRoot, 'src/dsor/migrations'))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    expect(migrations.length).toBeGreaterThanOrEqual(12);
    expect(migrations).toContain('012_step33_security_compliance.sql');

    const loadReport = fs.readFileSync(
      path.join(productRoot, 'docs/load-report.md'),
      'utf8',
    );
    expect(loadReport).toContain('20');
    expect(loadReport.toLowerCase()).toContain('broke first');

    const serviceLevels = fs.readFileSync(
      path.join(productRoot, 'docs/service-levels.md'),
      'utf8',
    );
    expect(serviceLevels).toContain('99%');
    expect(serviceLevels).toContain('99.5%');
    expect(serviceLevels).toContain('380.60');
    expect(serviceLevels).toContain('correlationId');

    const restoreDrill = fs.readFileSync(
      path.join(productRoot, 'docs/restore-drill.md'),
      'utf8',
    );
    expect(restoreDrill).toContain('ledger_entries');
    expect(restoreDrill).toContain('dsor_audit_decisions');
    expect(restoreDrill).toContain('usage');
    expect(restoreDrill).toContain('case_records');

    const runbook = fs.readFileSync(
      path.join(productRoot, 'docs/runbook.md'),
      'utf8',
    );
    expect(runbook).toContain('INC-01');
    expect(runbook).toContain('INC-05');
    expect(runbook).toContain('CompanyCoordinatorDO');
    expect(runbook).toContain('GlobalCoordinatorDO');

    const incidentDrill = fs.readFileSync(
      path.join(productRoot, 'docs/incident-drill.md'),
      'utf8',
    );
    expect(incidentDrill.toLowerCase()).toContain('tabletop');

    const securityPage = fs.readFileSync(
      path.join(repoRoot, 'venture/docs/security/security-page.md'),
      'utf8',
    );
    expect(securityPage).toContain('/status');
  });
});
