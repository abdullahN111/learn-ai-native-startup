/**
 * Step 33: Security & Compliance Core Contracts, Retention Policy & Helpers
 * (`venture/product/src/security/compliance.ts`).
 *
 * Worker-safe pure TypeScript module (zero `pg` import so Cloudflare `workerd` stays clean).
 * Implements all founder-locked Step 33 Decisions (2026-12-27):
 * - Decision 2: Append-only `security_audit_logs` capturing what the DSoR door does NOT see
 *   (zero duplication of `dsor_audit_decisions`), metadata-only (zero raw PII), 6-year baseline,
 *   readable by the company's `owner` ONLY.
 * - Decision 3: Monthly `access_reviews` snapshotting members & roles + masked WhatsApp links +
 *   active API key prefixes + active per-company connectors, flagging unconfirmed reviews > 14 days
 *   as `overdue`.
 * - Decision 4: Code-enforced data retention schedule per data class (`RETENTION_POLICY_BY_CLASS`).
 */

import { z } from 'zod';
import type { OrganizationRole } from '../auth/roles.js';
import type { AuditDecisionRecord } from '../dsor/types.js';

export const SECURITY_AUDIT_RETENTION_YEARS = 6;
export const ACCESS_REVIEW_OVERDUE_DAYS = 14;
export const ACCESS_REVIEW_OVERDUE_MS =
  ACCESS_REVIEW_OVERDUE_DAYS * 24 * 60 * 60 * 1000;

export const SecurityAuditActionSchema = z.enum([
  'sign_in',
  'role_change',
  'member_invited',
  'member_removed',
  'approval_decided',
  'data_export',
  'deletion_executed',
  'admin_action',
  'access_review_confirmed',
  'retention_purge',
  'skill_draft_created',
  'skill_version_approved',
  'connector_policy_updated',
  'connector_signin_denied',
]);
export type SecurityAuditAction = z.infer<typeof SecurityAuditActionSchema>;

export const SecurityAuditActorRoleSchema = z.enum([
  'owner',
  'reviewer',
  'viewer',
  'system',
  'platform_admin',
]);
export type SecurityAuditActorRole = z.infer<
  typeof SecurityAuditActorRoleSchema
>;

export const SecurityAuditOutcomeSchema = z.enum([
  'allowed',
  'denied',
  'completed',
  'failed',
]);
export type SecurityAuditOutcome = z.infer<typeof SecurityAuditOutcomeSchema>;

export const AppendSecurityAuditInputSchema = z
  .object({
    actorUserId: z.string().trim().min(1).max(128),
    actorRole: SecurityAuditActorRoleSchema,
    action: SecurityAuditActionSchema,
    targetType: z.string().trim().min(1).max(64),
    targetId: z.string().trim().min(1).max(160),
    outcome: SecurityAuditOutcomeSchema,
    summary: z.string().trim().min(1).max(500),
    metadata: z.record(z.string(), z.unknown()).optional(),
    occurredAt: z.string().datetime().optional(),
  })
  .strict();
export type AppendSecurityAuditInput = z.infer<
  typeof AppendSecurityAuditInputSchema
>;

export interface SecurityAuditEvent {
  readonly auditId: string;
  readonly orgId: string;
  readonly actorUserId: string;
  readonly actorRole: SecurityAuditActorRole;
  readonly action: SecurityAuditAction;
  readonly targetType: string;
  readonly targetId: string;
  readonly outcome: SecurityAuditOutcome;
  readonly summary: string;
  readonly metadata: Record<string, unknown>;
  readonly retentionYears: number;
  readonly occurredAt: string;
}

export interface OwnerAuditView {
  readonly orgId: string;
  readonly dsorSource: 'dsor_audit_decisions (non-duplicated)';
  readonly retentionYears: number;
  readonly securityEvents: readonly SecurityAuditEvent[];
  readonly dsorDecisions: readonly AuditDecisionRecord[];
}

export interface AccessReviewMemberItem {
  readonly userId: string;
  readonly role: string;
  readonly addedAt?: string;
}

export interface AccessReviewWhatsappItem {
  readonly phoneMasked: string;
  readonly userId: string;
  readonly optedIn: boolean;
  readonly createdAt?: string;
}

export interface AccessReviewApiKeyItem {
  readonly keyId: string;
  readonly name: string;
  readonly keyPrefix: string;
  readonly role: string;
  readonly scopes: readonly string[];
  readonly active: boolean;
  readonly createdAt?: string;
}

export interface AccessReviewConnectorItem {
  readonly connectorId: string;
  readonly connectorKind: string;
  readonly label: string;
  readonly accountRef: string;
  readonly active: boolean;
  readonly createdAt?: string;
}

export type AccessReviewStatus = 'pending' | 'confirmed' | 'overdue';

export interface AccessReviewReport {
  readonly reviewId: string;
  readonly orgId: string;
  readonly reviewMonth: string;
  readonly status: AccessReviewStatus;
  readonly overdue: boolean;
  readonly generatedAt: string;
  readonly dueAt: string;
  readonly confirmedAt: string | null;
  readonly confirmedByUserId: string | null;
  readonly confirmationNote: string | null;
  readonly members: readonly AccessReviewMemberItem[];
  readonly whatsappLinks: readonly AccessReviewWhatsappItem[];
  readonly apiKeys: readonly AccessReviewApiKeyItem[];
  readonly connectors: readonly AccessReviewConnectorItem[];
  readonly summaryCounts: {
    readonly members: number;
    readonly whatsappLinks: number;
    readonly apiKeys: number;
    readonly connectors: number;
  };
}

export interface RetentionPolicyEntry {
  readonly dataClass: string;
  readonly days: number;
  readonly enforcement: 'scheduled_delete' | 'disabled_payload_logging' | 'statutory_preserve';
  readonly tablesOrStores: readonly string[];
  readonly basis: string;
}

/**
 * Founder-locked Step 33 Decision 4 Data Retention Schedule (2026-12-27).
 * Reconciled with `venture/product/docs/deletion.md` and `venture/docs/privacy-notice.md`.
 */
export const RETENTION_POLICY_BY_CLASS = {
  privacy_placeholder_mappings: {
    dataClass: 'privacy_placeholder_mappings',
    days: 14,
    enforcement: 'scheduled_delete',
    tablesOrStores: ['neon:privacy_placeholder_mappings'],
    basis: 'Step 31 founder-locked 14-day TTL for temporary FLOW-03/FLOW-04 restoration mappings',
  },
  review_drafts: {
    dataClass: 'review_drafts',
    days: 14,
    enforcement: 'scheduled_delete',
    tablesOrStores: ['do:ReviewDraftDO._review_drafts'],
    basis: 'Inactive Suspense review draft TTL (privacy-notice.md §5)',
  },
  whatsapp_link_codes_expired: {
    dataClass: 'whatsapp_link_codes_expired',
    days: 1,
    enforcement: 'scheduled_delete',
    tablesOrStores: ['neon:whatsapp_link_codes', 'do:AuthDoorDO._wa_link_codes'],
    basis: 'Short-lived 10-minute linking codes purged 1 day after expiry',
  },
  whatsapp_processed_messages: {
    dataClass: 'whatsapp_processed_messages',
    days: 30,
    enforcement: 'scheduled_delete',
    tablesOrStores: [
      'neon:whatsapp_processed_messages',
      'do:AuthDoorDO._wa_processed_messages',
    ],
    basis: 'Meta webhook accept-once wamid dedup window bounded to 30 days',
  },
  operational_logs: {
    dataClass: 'operational_logs',
    days: 90,
    enforcement: 'scheduled_delete',
    tablesOrStores: [
      'neon:mcp_audit_logs',
      'neon:routing_events',
      'neon:usage',
      'do:OrgProcessStoreDO._mcp_audit_logs',
      'do:OrgProcessStoreDO._step25_usage',
      'do:PlatformControlDO._routing_events',
    ],
    basis: 'Metadata-only operational, routing, MCP, and usage telemetry bounded to 90 days (deletion.md §1)',
  },
  cancelled_company_data: {
    dataClass: 'cancelled_company_data',
    days: 90,
    enforcement: 'scheduled_delete',
    tablesOrStores: [
      'neon:documents',
      'neon:passages',
      'neon:dsor_personal_content',
      'neon:case_record_personal_content',
      'r2:org:<orgId>:*',
    ],
    basis: '90-day post-cancellation grace period for departing shops to export final PDFs/CSVs (deletion.md §1)',
  },
  ai_gateway_prompt_logs: {
    dataClass: 'ai_gateway_prompt_logs',
    days: 0,
    enforcement: 'disabled_payload_logging',
    tablesOrStores: ['cloudflare:ai_gateway_payload_logs'],
    basis: 'Prompt/completion payload logging disabled (0 days); cf-aig-skip-cache: true on all non-public flows',
  },
  statutory_append_only_records: {
    dataClass: 'statutory_append_only_records',
    days: 2190,
    enforcement: 'statutory_preserve',
    tablesOrStores: [
      'neon:dsor_audit_decisions',
      'neon:case_records',
      'neon:erasure_records',
      'neon:deletion_lineage_records',
      'neon:security_audit_logs',
      'neon:retention_runs',
    ],
    basis: '6-year anonymized statutory/audit baseline citing draft Pakistan ITO 2001 s.174 (pending ACCA/lawyer sign-off)',
  },
} as const satisfies Record<string, RetentionPolicyEntry>;

export interface RetentionRunResult {
  readonly runId: string;
  readonly orgId: string;
  readonly executedAt: string;
  readonly cutoffSnapshot: Record<string, string>;
  readonly deletedCounts: Record<string, number>;
  readonly preservedStatutoryCounts: {
    readonly dsorAuditDecisions: number;
    readonly caseRecords: number;
    readonly erasureRecords: number;
    readonly securityAuditLogs: number;
  };
  readonly totalDeleted: number;
}

export const GenerateAccessReviewRequestSchema = z
  .object({
    reviewMonth: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'reviewMonth must be YYYY-MM')
      .optional(),
    nowIso: z.string().datetime().optional(),
  })
  .strict();

export const ConfirmAccessReviewRequestSchema = z
  .object({
    note: z.string().trim().min(1).max(500),
    nowIso: z.string().datetime().optional(),
  })
  .strict();

export const DataExportRequestSchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
      .optional(),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .strict();

export const RunRetentionRequestSchema = z
  .object({
    orgIds: z.array(z.string().trim().min(1).max(128)).min(1).max(200),
    nowIso: z.string().datetime().optional(),
    cancelledOrgIds: z.array(z.string().trim().min(1).max(128)).max(200).optional(),
  })
  .strict();

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PK_PHONE_RE = /(\+92|0092|03)[0-9\-\s]{8,14}/;
const CNIC_RE = /\b[0-9]{5}-[0-9]{7}-[0-9]\b/;

/**
 * Enforces metadata-only zero-PII hygiene before persisting any audit log summary.
 */
export function assertMetadataOnlySummary(summary: string): string {
  const trimmed = summary.trim();
  if (!trimmed) {
    throw new Error('Audit summary must be non-empty.');
  }
  if (
    EMAIL_RE.test(trimmed) ||
    PK_PHONE_RE.test(trimmed) ||
    CNIC_RE.test(trimmed)
  ) {
    throw new Error(
      'Security audit summary rejected: raw email, phone number, or CNIC is forbidden (metadata-only rail).',
    );
  }
  return trimmed;
}

/**
 * Masks a phone number down to `***<last4>` so access-review snapshots never expose raw phone PII.
 */
export function maskPhoneLast4(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const tail = digits.slice(-4).padStart(4, '0');
  return `***${tail}`;
}

/**
 * Evaluates whether an unconfirmed access review has crossed the 14-day overdue threshold.
 */
export function computeEffectiveReviewStatus(
  rawStatus: AccessReviewStatus,
  dueAtIso: string,
  nowIso = new Date().toISOString(),
): { readonly status: AccessReviewStatus; readonly overdue: boolean } {
  if (rawStatus === 'confirmed') {
    return { status: 'confirmed', overdue: false };
  }
  const dueMs = Date.parse(dueAtIso);
  const nowMs = Date.parse(nowIso);
  if (Number.isFinite(dueMs) && Number.isFinite(nowMs) && nowMs > dueMs) {
    return { status: 'overdue', overdue: true };
  }
  return { status: 'pending', overdue: false };
}

/**
 * Enforces Step 33 owner-only read/confirm access on security audit logs and monthly access reviews.
 */
export function assertSecurityComplianceOwner(
  role: OrganizationRole | null | undefined,
  resourceName: string,
): void {
  if (role !== 'owner') {
    throw new Error(
      `Forbidden: ${resourceName} is strictly restricted to the company owner (role "${role ?? 'none'}" denied).`,
    );
  }
}

export function buildOwnerAuditView(params: {
  readonly orgId: string;
  readonly securityEvents: readonly SecurityAuditEvent[];
  readonly dsorDecisions: readonly AuditDecisionRecord[];
}): OwnerAuditView {
  return {
    orgId: params.orgId,
    dsorSource: 'dsor_audit_decisions (non-duplicated)',
    retentionYears: SECURITY_AUDIT_RETENTION_YEARS,
    securityEvents: params.securityEvents,
    dsorDecisions: params.dsorDecisions,
  };
}

export function subtractDaysIso(nowIso: string, days: number): string {
  const ms = Date.parse(nowIso) - days * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString();
}
