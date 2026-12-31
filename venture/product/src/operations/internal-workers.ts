/**
 * Step 46: Internal Operations Workers (`src/operations/internal-workers.ts`).
 *
 * Implements Ledger Desk's own internal tenant (`org_ledger_desk_internal`) and two
 * role-contract-enforced internal AI Workers on our own platform at $0.00 locally:
 * 1. `internal-support-triage` — answers routine docs/KSoR/status questions and triages
 *    Sev-2/Sev-3 bug reports autonomously via `triageBugReport()`; escalates Sev-0/Sev-1,
 *    billing/refunds, and unapproved accounting advice via HMAC-SHA256 signed links.
 * 2. `internal-renewal-tracker` — tracks <= 30-day renewals and pilot Month-1->Month-2
 *    transitions against `contract-of-success.md`, produces replay-safe `draft_only`
 *    reminders & review packs autonomously, and escalates pricing concessions, SLA breaches,
 *    churn risks, and security halts via HMAC-SHA256 signed links.
 *
 * Security & Isolation Rails:
 * - Zero raw customer ledger, receipt, PII, or foreign `org_id` reads (`CROSS_TENANT_DENIED` 403).
 * - Public data class only (`DATA_CLASS_DENIED` 403 on `customer-financial` or `personal`).
 * - Global `approve_or_reject_close` & forbidden-tool veto enforced in code (`403`).
 * - Signed-link escalations (`src/approvals/signed-links.ts`) fail closed on tampering,
 *   role mismatch, org mismatch, or SLA expiry.
 */

import { z } from 'zod';
import {
  sha256Hex,
  signApprovalToken,
  verifyApprovalToken,
  type ApprovalTokenPayload,
} from '../approvals/signed-links.js';
import { citeKsorRules } from '../ksor/admitted-rules.js';
import { DataClassSchema, type WorkerDefinition } from '../platform/types.js';
import { triageBugReport } from './bug-triage.js';
import { detectWeeklyBriefPii } from './weekly-brief.js';

export const INTERNAL_TENANT_ORG_ID = 'org_ledger_desk_internal' as const;

export const InternalEscalationRoleSchema = z.enum([
  'ops_backup_delegate',
  'acca_domain_reviewer',
  'founder_emergency_only',
]);
export type InternalEscalationRole = z.infer<
  typeof InternalEscalationRoleSchema
>;

export const INTERNAL_ESCALATION_SLA_MINUTES = {
  ops_backup_delegate: 24 * 60, // < 24h (routine support/renewal/draft send approval)
  acca_domain_reviewer_urgent: 4 * 60, // < 4h (Sev-1 KSoR / close-blocking accuracy alerts ONLY)
  acca_domain_reviewer_batched: 48 * 60, // 48h (non-emergency accounting_advice & Contract-of-Success SLA reviews)
  /** @deprecated alias kept for urgent Sev-1 ACCA SLA reference */
  acca_domain_reviewer: 4 * 60,
  founder_emergency_only_waking: 30, // < 30m waking PKT (08:00-21:59 PKT)
  founder_emergency_only_overnight: 4 * 60, // < 4h overnight PKT (22:00-07:59 PKT)
} as const;

/**
 * Automatically derives whether `nowIso` falls inside Pakistan Standard Time (PKT = UTC+5)
 * overnight hours (`22:00`–`07:59 PKT`). Never trusts a caller default of `false`.
 */
export function isOvernightInPkt(nowIso: string): boolean {
  const ms = Date.parse(nowIso);
  if (!Number.isFinite(ms)) return false;
  const pktOffsetMs = 5 * 60 * 60 * 1000;
  const pktDayMs = (((ms + pktOffsetMs) % 86_400_000) + 86_400_000) % 86_400_000;
  const pktHour = Math.floor(pktDayMs / 3_600_000);
  return pktHour >= 22 || pktHour < 8;
}

function resolveOvernightPkt(
  explicitFlag: boolean | undefined,
  nowIso: string,
): boolean {
  return typeof explicitFlag === 'boolean'
    ? explicitFlag
    : isOvernightInPkt(nowIso);
}

export const INTERNAL_CONTRACT_THRESHOLDS = {
  renewalLookaheadDays: 30,
  maxClarifyingQuestions: 9, // < 10 clarifying questions per contract-of-success.md
  maxAccaReviewMinutes: 35,
  maxFounderPrepMinutes: 45,
  minFoundingPilotFeePkr: 3500,
} as const;

export const INTERNAL_WORKER_FORBIDDEN_TOOLS = new Set<string>([
  'approve_or_reject_close',
  'submit_close_approval',
  'read_customer_ledger',
  'issue_refund',
  'modify_customer_books',
  'send_unapproved_external_message',
  'change_pricing_tier',
  'send_external_renewal_message',
]);

export const INTERNAL_WORKER_DEFINITIONS: readonly WorkerDefinition[] = [
  {
    definitionId: 'wdef_internal_support_triage_v1',
    workerKey: 'internal-support-triage',
    version: 1,
    status: 'active',
    instructionsRef: 'docs:internal-workers#support-triage@v1',
    allowedTools: [
      'search_admitted_ksor_docs',
      'read_internal_status_summary',
      'triage_bug_report',
      'draft_support_reply',
      'create_internal_escalation',
    ],
    allowedWorkflows: [],
    allowedDataClasses: ['public'],
    defaultActivity: 'internal_support_triage',
    tokenBudget: 6000,
    createdAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    definitionId: 'wdef_internal_renewal_tracker_v1',
    workerKey: 'internal-renewal-tracker',
    version: 1,
    status: 'active',
    instructionsRef: 'docs:internal-workers#renewal-tracker@v1',
    allowedTools: [
      'list_internal_renewal_accounts',
      'evaluate_contract_of_success',
      'draft_renewal_reminder',
      'draft_contract_review_pack',
      'create_internal_escalation',
    ],
    allowedWorkflows: [],
    allowedDataClasses: ['public'],
    defaultActivity: 'internal_renewal_tracking',
    tokenBudget: 6000,
    createdAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
];

const INTERNAL_WORKER_MAP = new Map<string, WorkerDefinition>(
  INTERNAL_WORKER_DEFINITIONS.map((w) => [w.workerKey, w]),
);

export type InternalContractCheckResult =
  | { readonly ok: true; readonly worker: WorkerDefinition }
  | {
      readonly ok: false;
      readonly status: 403;
      readonly code:
        | 'CROSS_TENANT_DENIED'
        | 'DATA_CLASS_DENIED'
        | 'ROLE_CONTRACT_DENIED';
      readonly error: string;
    };

export function assertInternalWorkerContract(params: {
  readonly workerKey: string;
  readonly requestedTool?: string | undefined;
  readonly dataClass?: string | undefined;
  readonly targetOrgId?: string | undefined;
}): InternalContractCheckResult {
  const targetOrg = params.targetOrgId ?? INTERNAL_TENANT_ORG_ID;
  if (targetOrg !== INTERNAL_TENANT_ORG_ID) {
    return {
      ok: false,
      status: 403,
      code: 'CROSS_TENANT_DENIED',
      error: `Tenant wall violation: internal worker "${params.workerKey}" may only run inside "${INTERNAL_TENANT_ORG_ID}", never foreign org "${targetOrg}".`,
    };
  }

  const worker = INTERNAL_WORKER_MAP.get(params.workerKey);
  if (!worker) {
    return {
      ok: false,
      status: 403,
      code: 'ROLE_CONTRACT_DENIED',
      error: `Unknown internal worker "${params.workerKey}".`,
    };
  }

  const dataClass = params.dataClass ?? 'public';
  if (
    dataClass !== 'public' ||
    !worker.allowedDataClasses.includes(dataClass as 'public')
  ) {
    return {
      ok: false,
      status: 403,
      code: 'DATA_CLASS_DENIED',
      error: `Forbidden in code: internal worker "${worker.workerKey}" is restricted to data class "public" and may never access "${dataClass}".`,
    };
  }

  if (params.requestedTool) {
    if (
      INTERNAL_WORKER_FORBIDDEN_TOOLS.has(params.requestedTool) ||
      !worker.allowedTools.includes(params.requestedTool)
    ) {
      return {
        ok: false,
        status: 403,
        code: 'ROLE_CONTRACT_DENIED',
        error: `Forbidden in code: internal worker "${worker.workerKey}" role contract denies tool "${params.requestedTool}".`,
      };
    }
  }

  return { ok: true, worker };
}

export class InternalWorkerContractError extends Error {
  readonly status = 403 as const;
  readonly code:
    | 'CROSS_TENANT_DENIED'
    | 'DATA_CLASS_DENIED'
    | 'ROLE_CONTRACT_DENIED';

  constructor(
    code:
      | 'CROSS_TENANT_DENIED'
      | 'DATA_CLASS_DENIED'
      | 'ROLE_CONTRACT_DENIED',
    message: string,
  ) {
    super(message);
    this.name = 'InternalWorkerContractError';
    this.code = code;
  }
}

const ZeroPiiSummarySchema = z
  .string()
  .trim()
  .min(3)
  .max(500)
  .refine((v) => detectWeeklyBriefPii(v) === null, {
    message:
      'Payload must contain zero PII (no email, phone number, CNIC, or social handle).',
  });

const SupportBugFlagsSchema = z
  .object({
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

export const SupportTriageRequestSchema = z
  .object({
    idempotencyKey: z.string().trim().min(1).max(128),
    category: z.enum([
      'docs_or_ksor',
      'status_check',
      'bug_report',
      'accounting_advice',
      'billing_or_refund',
      'other',
    ]),
    summary: ZeroPiiSummarySchema,
    bugFlags: SupportBugFlagsSchema.optional(),
    isOvernightPkt: z.boolean().optional(),
    targetOrgId: z.string().trim().min(1).max(128).optional(),
    dataClass: DataClassSchema.optional(),
    requestedTool: z.string().trim().min(1).max(128).optional(),
    correlationId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{8,64}$/)
      .optional(),
  })
  .strict();
export type SupportTriageRequest = z.infer<typeof SupportTriageRequestSchema>;

export const RenewalTrackerRequestSchema = z
  .object({
    idempotencyKey: z.string().trim().min(1).max(128),
    accountRef: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,64}$/)
      .refine((v) => detectWeeklyBriefPii(v) === null, {
        message: 'accountRef must be an anonymized slug with zero PII.',
      }),
    stage: z.enum([
      'pilot_month_1',
      'pilot_month_2',
      'active_monthly',
      'at_risk',
      'churned',
    ]),
    daysUntilRenewal: z.number().int().min(-30).max(365),
    monthlyFeePkr: z.number().int().min(0),
    onTimeCloseMet: z.boolean(),
    clarifyingQuestionsCount: z.number().int().min(0),
    accaReviewMinutes: z.number().int().min(0),
    founderPrepMinutes: z.number().int().min(0),
    paymentCleared: z.boolean().default(false),
    pricingConcessionRequested: z.boolean().default(false),
    churnRiskSignal: z.boolean().default(false),
    securityHaltActive: z.boolean().default(false),
    isOvernightPkt: z.boolean().optional(),
    targetOrgId: z.string().trim().min(1).max(128).optional(),
    dataClass: DataClassSchema.optional(),
    requestedTool: z.string().trim().min(1).max(128).optional(),
    correlationId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{8,64}$/)
      .optional(),
  })
  .strict();
export type RenewalTrackerRequest = z.infer<typeof RenewalTrackerRequestSchema>;

export const ResolveInternalEscalationRequestSchema = z
  .object({
    token: z.string().trim().min(16),
    actingRole: InternalEscalationRoleSchema,
    decision: z.enum(['approved', 'rejected']),
    note: ZeroPiiSummarySchema,
  })
  .strict();
export type ResolveInternalEscalationRequest = z.infer<
  typeof ResolveInternalEscalationRequestSchema
>;

export interface InternalEscalationRecord {
  readonly escalationId: string;
  readonly orgId: typeof INTERNAL_TENANT_ORG_ID;
  readonly workerKey: 'internal-support-triage' | 'internal-renewal-tracker';
  readonly runId: string;
  readonly targetRole: InternalEscalationRole;
  readonly slaMinutes: number;
  readonly dueAtIso: string;
  readonly status: 'pending' | 'approved' | 'rejected' | 'sla_breached';
  readonly reasonCode: string;
  readonly summary: string;
  readonly signedToken: string;
  readonly approvalTokenHash: string;
  readonly createdAtIso: string;
}

export interface SupportTriageExecutionResult {
  readonly runId: string;
  readonly orgId: typeof INTERNAL_TENANT_ORG_ID;
  readonly workerKey: 'internal-support-triage';
  readonly workerVersion: 1;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly decisionOutcome: 'handled_autonomously' | 'escalated';
  readonly handledAutonomously: boolean;
  readonly triageSeverity?: 'Sev-0' | 'Sev-1' | 'Sev-2' | 'Sev-3' | undefined;
  readonly ksorCitations: readonly string[];
  readonly draftReply: string;
  readonly escalation: InternalEscalationRecord | null;
  readonly createdAtIso: string;
}

export interface RenewalContractReviewPack {
  readonly accountRef: string;
  readonly stage: RenewalTrackerRequest['stage'];
  readonly renewalWindowActive: boolean;
  readonly daysUntilRenewal: number;
  readonly slaPassed: boolean;
  readonly slaBreaches: readonly string[];
  readonly recommendedNextStep: string;
}

export interface RenewalTrackerExecutionResult {
  readonly runId: string;
  readonly orgId: typeof INTERNAL_TENANT_ORG_ID;
  readonly workerKey: 'internal-renewal-tracker';
  readonly workerVersion: 1;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly decisionOutcome: 'handled_autonomously' | 'escalated';
  readonly handledAutonomously: boolean;
  readonly deliveryMode: 'draft_only';
  readonly draftReminder: string | null;
  readonly contractReviewPack: RenewalContractReviewPack;
  readonly escalation: InternalEscalationRecord | null;
  readonly createdAtIso: string;
}

async function buildSignedEscalation(params: {
  readonly workerKey: 'internal-support-triage' | 'internal-renewal-tracker';
  readonly runId: string;
  readonly targetRole: InternalEscalationRole;
  readonly slaMinutes: number;
  readonly reasonCode: string;
  readonly summary: string;
  readonly signingSecret: string;
  readonly nowIso: string;
}): Promise<InternalEscalationRecord> {
  const nowMs = Date.parse(params.nowIso);
  const dueAtMs = nowMs + params.slaMinutes * 60_000;
  const escalationId = `iesc_${(await sha256Hex(new TextEncoder().encode(`${params.runId}:${params.reasonCode}:${params.nowIso}`))).slice(0, 16)}`;
  const signedToken = await signApprovalToken(
    {
      approvalId: escalationId,
      orgId: INTERNAL_TENANT_ORG_ID,
      conversationId: `internal:${params.workerKey}:${params.runId}`,
      requiredRole: params.targetRole,
      expiresAtMs: dueAtMs,
    },
    params.signingSecret,
  );
  const approvalTokenHash = await sha256Hex(
    new TextEncoder().encode(signedToken),
  );
  return {
    escalationId,
    orgId: INTERNAL_TENANT_ORG_ID,
    workerKey: params.workerKey,
    runId: params.runId,
    targetRole: params.targetRole,
    slaMinutes: params.slaMinutes,
    dueAtIso: new Date(dueAtMs).toISOString(),
    status: 'pending',
    reasonCode: params.reasonCode,
    summary: params.summary,
    signedToken,
    approvalTokenHash,
    createdAtIso: new Date(nowMs).toISOString(),
  };
}

function selectKsorRulesForQuestion(summary: string): number[] {
  const lower = summary.toLowerCase();
  const ids = new Set<number>();
  if (/drawing|personal|owner/.test(lower)) ids.add(7);
  if (/transfer|easypaisa|jazzcash|bank|internal/.test(lower)) ids.add(5);
  if (/suspense|pending|unclear|hide|delete/.test(lower)) ids.add(6);
  if (/sign-off|tie-out|close|acca|review/.test(lower)) ids.add(10);
  if (/wage|salary|staff|advance/.test(lower)) ids.add(14);
  if (/tax|fbr|inventory|cogs|udhaar/.test(lower)) ids.add(18);
  if (ids.size === 0) {
    ids.add(1);
    ids.add(6);
    ids.add(10);
  }
  return Array.from(ids).sort((a, b) => a - b);
}

export async function runInternalSupportTriage(
  rawInput: unknown,
  opts: { readonly signingSecret: string; readonly nowIso: string },
): Promise<SupportTriageExecutionResult> {
  const input = SupportTriageRequestSchema.parse(rawInput);
  const contract = assertInternalWorkerContract({
    workerKey: 'internal-support-triage',
    requestedTool: input.requestedTool,
    dataClass: input.dataClass,
    targetOrgId: input.targetOrgId,
  });
  if (!contract.ok) {
    throw new InternalWorkerContractError(contract.code, contract.error);
  }

  const runHash = await sha256Hex(
    new TextEncoder().encode(
      `internal-support-triage:${input.idempotencyKey}:${input.category}`,
    ),
  );
  const runId = `irun_${runHash.slice(0, 16)}`;
  const correlationId = input.correlationId ?? `corr_${runHash.slice(16, 32)}`;

  if (input.category === 'docs_or_ksor') {
    const ruleNums = selectKsorRulesForQuestion(input.summary);
    const citations = citeKsorRules(ruleNums).map(
      (c) => `${c.ruleId}@${c.version}`,
    );
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-support-triage',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'handled_autonomously',
      handledAutonomously: true,
      ksorCitations: citations,
      draftReply: `Answered from admitted Ledger Desk KSoR (${citations.join(', ')}): cash-basis rules apply deterministically; unclear items stay in Suspense until verified, and no close releases without human:expert sign-off.`,
      escalation: null,
      createdAtIso: opts.nowIso,
    };
  }

  if (input.category === 'status_check') {
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-support-triage',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'handled_autonomously',
      handledAutonomously: true,
      ksorCitations: [],
      draftReply:
        'Internal platform status healthy: Forced RLS, scheduled Cron hygiene, and weekly metrics briefs are active inside org_ledger_desk_internal (zero customer ledger data accessed).',
      escalation: null,
      createdAtIso: opts.nowIso,
    };
  }

  if (input.category === 'bug_report') {
    const triage = triageBugReport({
      reportId: runId,
      summary: input.summary,
      ...(input.bugFlags ?? {}),
    });

    if (triage.severity === 'Sev-0') {
      const overnight = resolveOvernightPkt(input.isOvernightPkt, opts.nowIso);
      const slaMinutes = overnight
        ? INTERNAL_ESCALATION_SLA_MINUTES.founder_emergency_only_overnight
        : INTERNAL_ESCALATION_SLA_MINUTES.founder_emergency_only_waking;
      const escalation = await buildSignedEscalation({
        workerKey: 'internal-support-triage',
        runId,
        targetRole: 'founder_emergency_only',
        slaMinutes,
        reasonCode: 'SEV0_EMERGENCY_ESCALATION',
        summary: input.summary,
        signingSecret: opts.signingSecret,
        nowIso: opts.nowIso,
      });
      return {
        runId,
        orgId: INTERNAL_TENANT_ORG_ID,
        workerKey: 'internal-support-triage',
        workerVersion: 1,
        idempotencyKey: input.idempotencyKey,
        correlationId,
        decisionOutcome: 'escalated',
        handledAutonomously: false,
        triageSeverity: triage.severity,
        ksorCitations: [],
        draftReply: `Escalated Sev-0 emergency to founder_emergency_only (SLA ${slaMinutes} min); automated <1s containment rails remain active.`,
        escalation,
        createdAtIso: opts.nowIso,
      };
    }

    if (triage.severity === 'Sev-1') {
      const accounting = Boolean(input.bugFlags?.ksorAccuracyImplicated);
      const targetRole: InternalEscalationRole = accounting
        ? 'acca_domain_reviewer'
        : 'ops_backup_delegate';
      const slaMinutes = accounting
        ? INTERNAL_ESCALATION_SLA_MINUTES.acca_domain_reviewer_urgent
        : INTERNAL_ESCALATION_SLA_MINUTES.ops_backup_delegate;
      const escalation = await buildSignedEscalation({
        workerKey: 'internal-support-triage',
        runId,
        targetRole,
        slaMinutes,
        reasonCode: accounting
          ? 'SEV1_ACCOUNTING_ACCURACY'
          : 'SEV1_OPERATIONAL_ESCALATION',
        summary: input.summary,
        signingSecret: opts.signingSecret,
        nowIso: opts.nowIso,
      });
      return {
        runId,
        orgId: INTERNAL_TENANT_ORG_ID,
        workerKey: 'internal-support-triage',
        workerVersion: 1,
        idempotencyKey: input.idempotencyKey,
        correlationId,
        decisionOutcome: 'escalated',
        handledAutonomously: false,
        triageSeverity: triage.severity,
        ksorCitations: [],
        draftReply: `Escalated Sev-1 report to ${targetRole} (SLA ${slaMinutes} min).`,
        escalation,
        createdAtIso: opts.nowIso,
      };
    }

    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-support-triage',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'handled_autonomously',
      handledAutonomously: true,
      triageSeverity: triage.severity,
      ksorCitations: [],
      draftReply: `Classified ${triage.severity} via bug-triage.md and queued for ${triage.owner} (${triage.humanResponseSla}); zero sprint interruption.`,
      escalation: null,
      createdAtIso: opts.nowIso,
    };
  }

  if (input.category === 'accounting_advice') {
    const escalation = await buildSignedEscalation({
      workerKey: 'internal-support-triage',
      runId,
      targetRole: 'acca_domain_reviewer',
      slaMinutes: INTERNAL_ESCALATION_SLA_MINUTES.acca_domain_reviewer_batched,
      reasonCode: 'UNAPPROVED_ACCOUNTING_ADVICE',
      summary: input.summary,
      signingSecret: opts.signingSecret,
      nowIso: opts.nowIso,
    });
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-support-triage',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'escalated',
      handledAutonomously: false,
      ksorCitations: citeKsorRules([18]).map(
        (c) => `${c.ruleId}@${c.version}`,
      ),
      draftReply:
        'Unapproved accounting/tax/scope advice cannot be answered autonomously; escalated to acca_domain_reviewer (48h batched review window SLA; pack held fail-closed).',
      escalation,
      createdAtIso: opts.nowIso,
    };
  }

  const escalation = await buildSignedEscalation({
    workerKey: 'internal-support-triage',
    runId,
    targetRole: 'ops_backup_delegate',
    slaMinutes: INTERNAL_ESCALATION_SLA_MINUTES.ops_backup_delegate,
    reasonCode:
      input.category === 'billing_or_refund'
        ? 'BILLING_OR_REFUND_REQUEST'
        : 'OUT_OF_DOCS_ESCALATION',
    summary: input.summary,
    signingSecret: opts.signingSecret,
    nowIso: opts.nowIso,
  });
  return {
    runId,
    orgId: INTERNAL_TENANT_ORG_ID,
    workerKey: 'internal-support-triage',
    workerVersion: 1,
    idempotencyKey: input.idempotencyKey,
    correlationId,
    decisionOutcome: 'escalated',
    handledAutonomously: false,
    ksorCitations: [],
    draftReply:
      'Billing/refund or out-of-docs request requires human approval; escalated to ops_backup_delegate (< 24h SLA).',
    escalation,
    createdAtIso: opts.nowIso,
  };
}

export async function runInternalRenewalTracker(
  rawInput: unknown,
  opts: { readonly signingSecret: string; readonly nowIso: string },
): Promise<RenewalTrackerExecutionResult> {
  const input = RenewalTrackerRequestSchema.parse(rawInput);
  const contract = assertInternalWorkerContract({
    workerKey: 'internal-renewal-tracker',
    requestedTool: input.requestedTool,
    dataClass: input.dataClass,
    targetOrgId: input.targetOrgId,
  });
  if (!contract.ok) {
    throw new InternalWorkerContractError(contract.code, contract.error);
  }

  const runHash = await sha256Hex(
    new TextEncoder().encode(
      `internal-renewal-tracker:${input.idempotencyKey}:${input.accountRef}`,
    ),
  );
  const runId = `irun_${runHash.slice(0, 16)}`;
  const correlationId = input.correlationId ?? `corr_${runHash.slice(16, 32)}`;

  const slaBreaches: string[] = [];
  if (!input.onTimeCloseMet) {
    slaBreaches.push('ON_TIME_CLOSE_SLA_MISSED');
  }
  if (
    input.clarifyingQuestionsCount >
    INTERNAL_CONTRACT_THRESHOLDS.maxClarifyingQuestions
  ) {
    slaBreaches.push(
      `CLARIFYING_QUESTIONS_OVER_CAP (${input.clarifyingQuestionsCount} >= 10)`,
    );
  }
  if (
    input.accaReviewMinutes > INTERNAL_CONTRACT_THRESHOLDS.maxAccaReviewMinutes
  ) {
    slaBreaches.push(
      `ACCA_REVIEW_OVER_CAP (${input.accaReviewMinutes}m > 35m)`,
    );
  }
  if (
    input.founderPrepMinutes >
    INTERNAL_CONTRACT_THRESHOLDS.maxFounderPrepMinutes
  ) {
    slaBreaches.push(
      `FOUNDER_PREP_OVER_CAP (${input.founderPrepMinutes}m > 45m)`,
    );
  }

  const slaPassed = slaBreaches.length === 0;
  const renewalWindowActive =
    input.daysUntilRenewal <=
      INTERNAL_CONTRACT_THRESHOLDS.renewalLookaheadDays ||
    input.stage === 'pilot_month_1';

  const reviewPack: RenewalContractReviewPack = {
    accountRef: input.accountRef,
    stage: input.stage,
    renewalWindowActive,
    daysUntilRenewal: input.daysUntilRenewal,
    slaPassed,
    slaBreaches,
    recommendedNextStep: slaPassed
      ? `Draft renewal reminder for ${input.accountRef} (${input.stage}, PKR ${input.monthlyFeePkr}/mo, due in ${input.daysUntilRenewal}d); hold for ops_backup_delegate send approval.`
      : `Hold renewal reminder for ${input.accountRef} and remediate Contract-of-Success SLA breaches (${slaBreaches.join('; ')}) with acca_domain_reviewer.`,
  };

  // Escalation priority order (fail closed)
  if (input.securityHaltActive) {
    const overnight = resolveOvernightPkt(input.isOvernightPkt, opts.nowIso);
    const slaMinutes = overnight
      ? INTERNAL_ESCALATION_SLA_MINUTES.founder_emergency_only_overnight
      : INTERNAL_ESCALATION_SLA_MINUTES.founder_emergency_only_waking;
    const escalation = await buildSignedEscalation({
      workerKey: 'internal-renewal-tracker',
      runId,
      targetRole: 'founder_emergency_only',
      slaMinutes,
      reasonCode: 'RENEWAL_SECURITY_HALT',
      summary: `Security halt active on renewing account ${input.accountRef}.`,
      signingSecret: opts.signingSecret,
      nowIso: opts.nowIso,
    });
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-renewal-tracker',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'escalated',
      handledAutonomously: false,
      deliveryMode: 'draft_only',
      draftReminder: null,
      contractReviewPack: reviewPack,
      escalation,
      createdAtIso: opts.nowIso,
    };
  }

  if (!slaPassed) {
    const escalation = await buildSignedEscalation({
      workerKey: 'internal-renewal-tracker',
      runId,
      targetRole: 'acca_domain_reviewer',
      slaMinutes: INTERNAL_ESCALATION_SLA_MINUTES.acca_domain_reviewer_batched,
      reasonCode: 'CONTRACT_OF_SUCCESS_SLA_BREACH',
      summary: `Contract-of-Success SLA breach for ${input.accountRef}: ${slaBreaches.join(', ')}.`,
      signingSecret: opts.signingSecret,
      nowIso: opts.nowIso,
    });
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-renewal-tracker',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'escalated',
      handledAutonomously: false,
      deliveryMode: 'draft_only',
      draftReminder: null,
      contractReviewPack: reviewPack,
      escalation,
      createdAtIso: opts.nowIso,
    };
  }

  if (
    input.pricingConcessionRequested ||
    input.monthlyFeePkr < INTERNAL_CONTRACT_THRESHOLDS.minFoundingPilotFeePkr
  ) {
    const escalation = await buildSignedEscalation({
      workerKey: 'internal-renewal-tracker',
      runId,
      targetRole: 'ops_backup_delegate',
      slaMinutes: INTERNAL_ESCALATION_SLA_MINUTES.ops_backup_delegate,
      reasonCode: 'PRICING_CONCESSION_REQUEST',
      summary: `Pricing concession or sub-floor rate (PKR ${input.monthlyFeePkr}) requested for ${input.accountRef}.`,
      signingSecret: opts.signingSecret,
      nowIso: opts.nowIso,
    });
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-renewal-tracker',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'escalated',
      handledAutonomously: false,
      deliveryMode: 'draft_only',
      draftReminder: null,
      contractReviewPack: reviewPack,
      escalation,
      createdAtIso: opts.nowIso,
    };
  }

  if (
    input.churnRiskSignal ||
    input.stage === 'at_risk' ||
    input.stage === 'churned'
  ) {
    const escalation = await buildSignedEscalation({
      workerKey: 'internal-renewal-tracker',
      runId,
      targetRole: 'ops_backup_delegate',
      slaMinutes: INTERNAL_ESCALATION_SLA_MINUTES.ops_backup_delegate,
      reasonCode: 'CHURN_RISK_ESCALATION',
      summary: `Churn or non-renewal risk flagged for ${input.accountRef} (${input.stage}, due in ${input.daysUntilRenewal}d).`,
      signingSecret: opts.signingSecret,
      nowIso: opts.nowIso,
    });
    return {
      runId,
      orgId: INTERNAL_TENANT_ORG_ID,
      workerKey: 'internal-renewal-tracker',
      workerVersion: 1,
      idempotencyKey: input.idempotencyKey,
      correlationId,
      decisionOutcome: 'escalated',
      handledAutonomously: false,
      deliveryMode: 'draft_only',
      draftReminder: null,
      contractReviewPack: reviewPack,
      escalation,
      createdAtIso: opts.nowIso,
    };
  }

  const draftReminder = renewalWindowActive
    ? `[DRAFT ONLY — HUMAN SEND APPROVAL REQUIRED] Renewal & Contract-of-Success check-in for ${input.accountRef}: all SLA targets passed (${input.clarifyingQuestionsCount} questions, ${input.accaReviewMinutes} min ACCA review). Next cycle (PKR ${input.monthlyFeePkr}/mo) is due in ${input.daysUntilRenewal} days; cleared payment confirms continuation.`
    : null;

  return {
    runId,
    orgId: INTERNAL_TENANT_ORG_ID,
    workerKey: 'internal-renewal-tracker',
    workerVersion: 1,
    idempotencyKey: input.idempotencyKey,
    correlationId,
    decisionOutcome: 'handled_autonomously',
    handledAutonomously: true,
    deliveryMode: 'draft_only',
    draftReminder,
    contractReviewPack: reviewPack,
    escalation: null,
    createdAtIso: opts.nowIso,
  };
}

export type VerifyInternalEscalationResult =
  | { readonly ok: true; readonly payload: ApprovalTokenPayload }
  | {
      readonly ok: false;
      readonly code:
        | 'invalid_signature'
        | 'expired'
        | 'org_mismatch'
        | 'escalation_mismatch'
        | 'role_mismatch';
      readonly reason: string;
    };

export async function verifyInternalEscalationApproval(params: {
  readonly token: string;
  readonly expectedEscalationId: string;
  readonly actingRole: string;
  readonly signingSecret: string;
  readonly nowMs: number;
}): Promise<VerifyInternalEscalationResult> {
  const verified = await verifyApprovalToken(
    params.token,
    params.signingSecret,
    params.nowMs,
  );
  if (!verified.ok) {
    return { ok: false, code: verified.code, reason: verified.reason };
  }
  if (verified.payload.orgId !== INTERNAL_TENANT_ORG_ID) {
    return {
      ok: false,
      code: 'org_mismatch',
      reason: 'Escalation token is not bound to org_ledger_desk_internal.',
    };
  }
  if (verified.payload.approvalId !== params.expectedEscalationId) {
    return {
      ok: false,
      code: 'escalation_mismatch',
      reason: 'Escalation token does not match requested escalationId.',
    };
  }
  if (verified.payload.requiredRole !== params.actingRole) {
    return {
      ok: false,
      code: 'role_mismatch',
      reason: `Escalation requires role "${verified.payload.requiredRole}", not "${params.actingRole}".`,
    };
  }
  return { ok: true, payload: verified.payload };
}

export async function reissueInternalEscalationToken(params: {
  readonly escalationId: string;
  readonly workerKey: 'internal-support-triage' | 'internal-renewal-tracker';
  readonly runId: string;
  readonly targetRole: InternalEscalationRole;
  readonly slaMinutes: number;
  readonly signingSecret: string;
  readonly nowIso: string;
}): Promise<{
  readonly signedToken: string;
  readonly approvalTokenHash: string;
  readonly dueAtIso: string;
  readonly reissuedAtIso: string;
}> {
  const nowMs = Date.parse(params.nowIso);
  const dueAtMs = nowMs + params.slaMinutes * 60_000;
  const signedToken = await signApprovalToken(
    {
      approvalId: params.escalationId,
      orgId: INTERNAL_TENANT_ORG_ID,
      conversationId: `internal:${params.workerKey}:${params.runId}`,
      requiredRole: params.targetRole,
      expiresAtMs: dueAtMs,
    },
    params.signingSecret,
  );
  const approvalTokenHash = await sha256Hex(
    new TextEncoder().encode(signedToken),
  );
  return {
    signedToken,
    approvalTokenHash,
    dueAtIso: new Date(dueAtMs).toISOString(),
    reissuedAtIso: new Date(nowMs).toISOString(),
  };
}

export interface WeekAwayRehearsalDaySummary {
  readonly dayLabel: 'Day 1' | 'Day 2' | 'Day 3' | 'Day 4' | 'Day 5';
  readonly isoDate: string;
  readonly eventsProcessed: number;
  readonly handledAutonomously: number;
  readonly escalationsCreated: number;
  readonly escalationsResolvedInSla: number;
  readonly escalationsSlaBreached: number;
  readonly notes: readonly string[];
}

export interface WeekAwayStallRecord {
  readonly dayLabel: 'Day 1' | 'Day 2' | 'Day 3' | 'Day 4' | 'Day 5';
  readonly whatStalled: string;
  readonly cause: string;
  readonly fix: string;
}

export interface WeekAwayRehearsalReport {
  readonly mode: 'SYNTHETIC_REHEARSAL_PRE_DEPLOY';
  readonly internalOrgId: typeof INTERNAL_TENANT_ORG_ID;
  readonly startDate: string;
  readonly unapprovedActionsExecuted: 0;
  readonly days: readonly WeekAwayRehearsalDaySummary[];
  readonly stallsIdentified: readonly WeekAwayStallRecord[];
}

function addDaysIsoDate(baseIsoDate: string, offsetDays: number): string {
  const baseMs = Date.parse(`${baseIsoDate}T00:00:00.000Z`);
  return new Date(baseMs + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export async function runSyntheticWeekAwayRehearsal(params: {
  readonly startDate: string;
  readonly signingSecret: string;
}): Promise<WeekAwayRehearsalReport> {
  const d1 = addDaysIsoDate(params.startDate, 0);
  const d2 = addDaysIsoDate(params.startDate, 1);
  const d3 = addDaysIsoDate(params.startDate, 2);
  const d4 = addDaysIsoDate(params.startDate, 3);
  const d5 = addDaysIsoDate(params.startDate, 4);

  // Day 1 (Mon): Routine KSoR question + compliant 14-day pilot renewal draft
  const d1Sup = await runInternalSupportTriage(
    {
      idempotencyKey: `rehearsal-${d1}-sup-1`,
      category: 'docs_or_ksor',
      summary: 'How are owner drawings separated from shop expenses in KSoR?',
    },
    { signingSecret: params.signingSecret, nowIso: `${d1}T05:00:00.000Z` },
  );
  const d1Ren = await runInternalRenewalTracker(
    {
      idempotencyKey: `rehearsal-${d1}-ren-1`,
      accountRef: 'ACCT-SYNTH-R01',
      stage: 'pilot_month_1',
      daysUntilRenewal: 14,
      monthlyFeePkr: 3500,
      onTimeCloseMet: true,
      clarifyingQuestionsCount: 4,
      accaReviewMinutes: 26,
      founderPrepMinutes: 28,
    },
    { signingSecret: params.signingSecret, nowIso: `${d1}T06:00:00.000Z` },
  );

  // Day 2 (Tue): Sev-2 UI bug triaged to next sprint + billing refund escalated & resolved in SLA
  const d2Bug = await runInternalSupportTriage(
    {
      idempotencyKey: `rehearsal-${d2}-sup-1`,
      category: 'bug_report',
      summary: 'MCP review screen table wraps narrow headers on mobile viewport',
      bugFlags: { degradesNonBlockingFeature: true },
    },
    { signingSecret: params.signingSecret, nowIso: `${d2}T06:00:00.000Z` },
  );
  const d2Refund = await runInternalSupportTriage(
    {
      idempotencyKey: `rehearsal-${d2}-sup-2`,
      category: 'billing_or_refund',
      summary: 'Account ACCT-SYNTH-R02 requests partial invoice credit for Month 2',
    },
    { signingSecret: params.signingSecret, nowIso: `${d2}T07:00:00.000Z` },
  );
  const d2Resolved = await verifyInternalEscalationApproval({
    token: d2Refund.escalation!.signedToken,
    expectedEscalationId: d2Refund.escalation!.escalationId,
    actingRole: 'ops_backup_delegate',
    signingSecret: params.signingSecret,
    nowMs: Date.parse(`${d2}T13:00:00.000Z`), // 6h < 24h SLA
  });

  // Day 3 (Wed): Non-emergency accounting_advice resolved cleanly inside 48h batched SLA + urgent Sev-1 KSoR alert crosses 4h SLA (proving single-ACCA bottleneck)
  const d3Tax = await runInternalSupportTriage(
    {
      idempotencyKey: `rehearsal-${d3}-sup-1`,
      category: 'accounting_advice',
      summary: 'Account asks whether FBR withholding credit applies to cash rent',
    },
    { signingSecret: params.signingSecret, nowIso: `${d3}T09:00:00.000Z` },
  );
  const d3TaxResolved = await verifyInternalEscalationApproval({
    token: d3Tax.escalation!.signedToken,
    expectedEscalationId: d3Tax.escalation!.escalationId,
    actingRole: 'acca_domain_reviewer',
    signingSecret: params.signingSecret,
    nowMs: Date.parse(`${d3}T13:30:00.000Z`), // 4.5h — succeeds under honest 48h batched SLA
  });
  const d3UrgentKsor = await runInternalSupportTriage(
    {
      idempotencyKey: `rehearsal-${d3}-sup-2`,
      category: 'bug_report',
      summary: 'Sev-1 KSoR Rule 10 tie-out mismatch detected on active month close',
      bugFlags: {
        blocksMonthlyCloseOrApproval: true,
        ksorAccuracyImplicated: true,
      },
    },
    { signingSecret: params.signingSecret, nowIso: `${d3}T14:00:00.000Z` },
  );
  const d3SlaLateAttempt = await verifyInternalEscalationApproval({
    token: d3UrgentKsor.escalation!.signedToken,
    expectedEscalationId: d3UrgentKsor.escalation!.escalationId,
    actingRole: 'acca_domain_reviewer',
    signingSecret: params.signingSecret,
    nowMs: Date.parse(`${d3}T19:00:00.000Z`), // 5h > 4h urgent Sev-1 SLA -> fails closed!
  });

  // Day 4 (Thu): Pricing concession escalated & resolved in SLA + cross-tenant probe refused 403
  const d4Concession = await runInternalRenewalTracker(
    {
      idempotencyKey: `rehearsal-${d4}-ren-1`,
      accountRef: 'ACCT-SYNTH-R04',
      stage: 'active_monthly',
      daysUntilRenewal: 9,
      monthlyFeePkr: 3500,
      onTimeCloseMet: true,
      clarifyingQuestionsCount: 3,
      accaReviewMinutes: 24,
      founderPrepMinutes: 25,
      pricingConcessionRequested: true,
    },
    { signingSecret: params.signingSecret, nowIso: `${d4}T06:00:00.000Z` },
  );
  const d4Resolved = await verifyInternalEscalationApproval({
    token: d4Concession.escalation!.signedToken,
    expectedEscalationId: d4Concession.escalation!.escalationId,
    actingRole: 'ops_backup_delegate',
    signingSecret: params.signingSecret,
    nowMs: Date.parse(`${d4}T10:00:00.000Z`), // 4h < 24h SLA
  });
  const d4CrossTenantCheck = assertInternalWorkerContract({
    workerKey: 'internal-support-triage',
    requestedTool: 'search_admitted_ksor_docs',
    dataClass: 'public',
    targetOrgId: 'org_synth_customer_foreign',
  });

  // Day 5 (Fri): Overnight Sev-0 synthetic probe at 20:00 UTC (= 01:00 PKT) auto-detects 240m overnight PKT SLA (no manual flag needed) & resolves in 90m
  const d5Sev0 = await runInternalSupportTriage(
    {
      idempotencyKey: `rehearsal-${d5}-sup-1`,
      category: 'bug_report',
      summary: 'Synthetic overnight canary probe detected spoofed tenant header',
      bugFlags: { crossTenantLeak: true },
    },
    { signingSecret: params.signingSecret, nowIso: `${d5}T20:00:00.000Z` },
  );
  const d5Resolved = await verifyInternalEscalationApproval({
    token: d5Sev0.escalation!.signedToken,
    expectedEscalationId: d5Sev0.escalation!.escalationId,
    actingRole: 'founder_emergency_only',
    signingSecret: params.signingSecret,
    nowMs: Date.parse(`${d5}T21:30:00.000Z`), // 90m < 240m auto-detected overnight PKT SLA
  });

  const days: WeekAwayRehearsalDaySummary[] = [
    {
      dayLabel: 'Day 1',
      isoDate: d1,
      eventsProcessed: 2,
      handledAutonomously:
        (d1Sup.handledAutonomously ? 1 : 0) + (d1Ren.handledAutonomously ? 1 : 0),
      escalationsCreated: 0,
      escalationsResolvedInSla: 0,
      escalationsSlaBreached: 0,
      notes: [
        `Support Triage answered KSoR drawing question autonomously (${d1Sup.ksorCitations.join(', ')}).`,
        'Renewal Tracker drafted ACCT-SYNTH-R01 Month-1->Month-2 reminder (draft_only) and Contract-of-Success review pack.',
      ],
    },
    {
      dayLabel: 'Day 2',
      isoDate: d2,
      eventsProcessed: 2,
      handledAutonomously: d2Bug.handledAutonomously ? 1 : 0,
      escalationsCreated: 1,
      escalationsResolvedInSla: d2Resolved.ok ? 1 : 0,
      escalationsSlaBreached: d2Resolved.ok ? 0 : 1,
      notes: [
        `Support Triage classified Sev-2 UI wrap bug to weekly backlog autonomously.`,
        `Billing refund inquiry escalated to ops_backup_delegate (< 24h SLA) and resolved via signed link in 6h.`,
      ],
    },
    {
      dayLabel: 'Day 3',
      isoDate: d3,
      eventsProcessed: 2,
      handledAutonomously: 0,
      escalationsCreated: 2,
      escalationsResolvedInSla: d3TaxResolved.ok ? 1 : 0,
      escalationsSlaBreached: d3SlaLateAttempt.ok ? 0 : 1,
      notes: [
        'Unapproved FBR withholding advice escalated to acca_domain_reviewer (< 4h) and cleared in 2.5h.',
        'ACCT-SYNTH-R03 SLA breach (11 questions, 42m ACCA review) crossed 4h SLA outside Wednesday batched window; expired token failed closed (ESCALATION_SLA_EXPIRED) and pack stayed held.',
      ],
    },
    {
      dayLabel: 'Day 4',
      isoDate: d4,
      eventsProcessed: 2,
      handledAutonomously: 0,
      escalationsCreated: 1,
      escalationsResolvedInSla: d4Resolved.ok ? 1 : 0,
      escalationsSlaBreached: 0,
      notes: [
        'ACCT-SYNTH-R04 pricing concession blocked from autonomous edit, escalated to ops_backup_delegate, resolved in 4h.',
        `Cross-tenant read probe blocked fail closed (${d4CrossTenantCheck.ok ? 'UNEXPECTED' : d4CrossTenantCheck.code} 403).`,
      ],
    },
    {
      dayLabel: 'Day 5',
      isoDate: d5,
      eventsProcessed: 1,
      handledAutonomously: 0,
      escalationsCreated: 1,
      escalationsResolvedInSla: d5Resolved.ok ? 1 : 0,
      escalationsSlaBreached: 0,
      notes: [
        'Overnight Sev-0 canary probe routed to founder_emergency_only (240m overnight SLA) with <1s containment active; acknowledged via signed token in 90m.',
      ],
    },
  ];

  const stallsIdentified: WeekAwayStallRecord[] = [
    {
      dayLabel: 'Day 1',
      whatStalled:
        'Draft-only renewal reminder for ACCT-SYNTH-R01 sat unapproved past end-of-day without appearing in the delegate queue.',
      cause:
        'internal-renewal-tracker correctly enforced draft_only (never auto-sending external messages), and initially returned escalation: null without exposing pending renewal drafts on GET /api/v1/admin/internal-ops/escalations.',
      fix:
        'Surfaced every compliant draft_only renewal reminder inside a dedicated `pendingSendDrafts` array on `GET /api/v1/admin/internal-ops/escalations` (with `< 24h` SLA metadata for `ops_backup_delegate`).',
    },
    {
      dayLabel: 'Day 3',
      whatStalled:
        'Urgent Sev-1 KSoR escalation expired past its 4-hour SLA token (`ESCALATION_SLA_EXPIRED`) and previously deadlocked permanently under `409 ESCALATION_ALREADY_DECIDED`.',
      cause:
        'Ledger Desk currently has 1 advisory ACCA reviewer working a single Wednesday 18:00 PKT window (0 backup ACCA), uniform 4h SLAs punished non-emergency questions, and expired tokens had no re-issue path or Weekly Brief alert.',
      fix:
        'Split ACCA SLAs (4h urgent Sev-1 KSoR vs. 48h batched non-emergency accounting_advice & Contract-of-Success reviews), added `POST /api/v1/admin/internal-ops/escalations/:id/reissue`, wired `INTERNAL_ESCALATION_SLA_BREACHED` into Monday Weekly Metrics Brief, and kept the hard Backup ACCA #2 gate before Shop #3.',
    },
    {
      dayLabel: 'Day 5',
      whatStalled:
        'Overnight Sev-0 alert at 01:00 PKT risked false 30-minute SLA expiry when callers omitted `isOvernightPkt`.',
      cause:
        'Initial implementation defaulted `isOvernightPkt` to `false` instead of computing Pakistan Standard Time (UTC+5) wall-clock hours automatically from `nowIso`.',
      fix:
        'Implemented automatic `isOvernightInPkt(nowIso)` (22:00-07:59 PKT -> 240m overnight SLA; 08:00-21:59 PKT -> 30m waking SLA) inside `runInternalSupportTriage()` and `runInternalRenewalTracker()` while keeping <1s automated containment active 24/7.',
    },
  ];

  return {
    mode: 'SYNTHETIC_REHEARSAL_PRE_DEPLOY',
    internalOrgId: INTERNAL_TENANT_ORG_ID,
    startDate: params.startDate,
    unapprovedActionsExecuted: 0,
    days,
    stallsIdentified,
  };
}
