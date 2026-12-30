/**
 * Step 42 Phase 3 (Q2 Option C): Deterministic Bug-Triage Rule Engine (`src/operations/bug-triage.ts`).
 *
 * Encodes `venture/docs/operations/bug-triage.md` mechanically in pure TypeScript ($0.00):
 * - Cross-tenant leak, auth/RLS/SEC-02 bypass, secret/PII exposure, or unapproved close release
 *   ALWAYS classifies as `Sev-0` (top severity) with `< 1 sec` automated containment + realistic
 *   solo-founder human SLA (`< 30 min` waking PKT / `< 4 hr` overnight) + global stop switch.
 * - Close/billing/approval breakage, duplicate side effects, or >2x unit-cost spike -> `Sev-1`
 *   (same business day <= 8 hr PKT + `CompanyCoordinatorDO` isolation).
 * - Degraded non-blocking feature -> `Sev-2` (48 hr triage / next 1-week sprint; zero mid-sprint interruption).
 * - Cosmetic / backlog -> `Sev-3` (best-effort Friday hygiene).
 */

import { z } from 'zod';
import { detectWeeklyBriefPii } from './weekly-brief.js';

export const BugReportInputSchema = z
  .object({
    reportId: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-zA-Z0-9_-]+$/),
    summary: z
      .string()
      .min(3)
      .max(300)
      .refine((v) => detectWeeklyBriefPii(v) === null, {
        message: 'Bug report summary must contain zero PII (email, phone, CNIC, or handle).',
      }),
    crossTenantLeak: z.boolean().default(false),
    authOrRlsBypass: z.boolean().default(false),
    secretOrPiiExposed: z.boolean().default(false),
    unapprovedCloseRelease: z.boolean().default(false),
    blocksMonthlyCloseOrApproval: z.boolean().default(false),
    duplicateSideEffectRisk: z.boolean().default(false),
    unitCostSpikeOver2x: z.boolean().default(false),
    ksorAccuracyImplicated: z.boolean().default(false),
    degradesNonBlockingFeature: z.boolean().default(false),
    ambiguousBetweenTiers: z.boolean().default(false),
  })
  .strict();

export type BugReportInput = z.infer<typeof BugReportInputSchema>;

export interface BugTriageResult {
  readonly reportId: string;
  readonly severity: 'Sev-0' | 'Sev-1' | 'Sev-2' | 'Sev-3';
  readonly owner: 'Founder' | 'Founder + ACCA Domain Reviewer' | 'Backlog';
  readonly automatedContainment: string;
  readonly humanResponseSla: string;
  readonly immediateAction: string;
  readonly interruptsActiveSprint: boolean;
  readonly requiresGlobalStop: boolean;
  readonly requiresCompanyStop: boolean;
}

export function triageBugReport(rawInput: unknown): BugTriageResult {
  const input = BugReportInputSchema.parse(rawInput);

  // Q1: Sev-0 (Top Severity — Cross-Tenant / Auth / Secret / Unapproved Release)
  if (
    input.crossTenantLeak ||
    input.authOrRlsBypass ||
    input.secretOrPiiExposed ||
    input.unapprovedCloseRelease
  ) {
    return {
      reportId: input.reportId,
      severity: 'Sev-0',
      owner: 'Founder',
      automatedContainment:
        '< 1 sec fail-closed Forced RLS, spoof 403, auth/secret & spend-cap rails',
      humanResponseSla:
        'Best-effort < 30 min waking PKT / < 4 hr overnight (< 15 min immediate once acknowledged)',
      immediateAction:
        'POST /api/v1/admin/coordinator/global/stop (GlobalCoordinatorDO), rotate compromised secrets, assess PITR blast radius (runbook.md INC-04), freeze deploys.',
      interruptsActiveSprint: true,
      requiresGlobalStop: true,
      requiresCompanyStop: false,
    };
  }

  // Q2: Sev-1 (High — Close/Billing/Approval Breakage, Duplicate Side Effect, or >2x Cost Spike)
  if (
    input.blocksMonthlyCloseOrApproval ||
    input.duplicateSideEffectRisk ||
    input.unitCostSpikeOver2x ||
    input.ksorAccuracyImplicated
  ) {
    return {
      reportId: input.reportId,
      severity: 'Sev-1',
      owner: input.ksorAccuracyImplicated
        ? 'Founder + ACCA Domain Reviewer'
        : 'Founder',
      automatedContainment:
        '< 1 sec api.memo()/DSoR idempotency keys & per-company spend cap/lock',
      humanResponseSla:
        'Same business day (<= 8 hr PKT; onboarding paused during exam weeks)',
      immediateAction:
        'Isolate affected shop via CompanyCoordinatorDO stop switch (runbook.md INC-01/02), inspect correlationId OTel trace, hold affected close pack as Needs Revision.',
      interruptsActiveSprint: true,
      requiresGlobalStop: false,
      requiresCompanyStop: true,
    };
  }

  // Q3: Sev-2 (Medium — Degraded UX / Non-Blocking; also fail-closed escalation if ambiguous between Sev-2 and Sev-3)
  if (input.degradesNonBlockingFeature || input.ambiguousBetweenTiers) {
    return {
      reportId: input.reportId,
      severity: 'Sev-2',
      owner: 'Founder',
      automatedContainment: 'None needed (core close, RLS, and approval rails healthy)',
      humanResponseSla: '48 hr triage / scheduled into next 1-week sprint via spec-template.md',
      immediateAction:
        'Log anonymized reproduction steps + correlationId (zero PII); schedule in Monday planning without interrupting current sprint.',
      interruptsActiveSprint: false,
      requiresGlobalStop: false,
      requiresCompanyStop: false,
    };
  }

  // Q4: Sev-3 (Low — Cosmetic / Backlog)
  return {
    reportId: input.reportId,
    severity: 'Sev-3',
    owner: 'Backlog',
    automatedContainment: 'None needed',
    humanResponseSla: 'Best-effort Friday hygiene backlog (or dropped per scope.md)',
    immediateAction:
      'Record in backlog; batch during Friday 45-min hygiene or close if it fails scope.md 4-gate Evidence Rule.',
    interruptsActiveSprint: false,
    requiresGlobalStop: false,
    requiresCompanyStop: false,
  };
}
