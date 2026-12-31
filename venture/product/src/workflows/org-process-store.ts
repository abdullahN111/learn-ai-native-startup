/**
 * Per-Company Process, SSoR Case File & Outbox Durable Object (`OrgProcessStoreDO`).
 *
 * Named strictly `company:<orgId>:process-store` so every tenant's workflow state,
 * append-only SSoR case file (`matters` + `case_records`), `outbox_events`,
 * `processed_events` (accept-once consumer), and monthly ledger snapshot stay
 * strongly consistent and tenant-isolated in Cloudflare Workers + local dev.
 */

import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import {
  computeLedgerSnapshotHash,
  signApprovalToken,
  verifyApprovalToken,
} from '../approvals/signed-links.js';
import { StatementBatchInputSchema, type Env } from '../contracts.js';
import { DoSqliteLedgerAdapter } from '../dsor/adapters/do-sqlite.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import {
  DsorDoor,
  PublicImportRecordsRequestSchema,
  validateImportRecordsPayload,
  type VerifiedCaller,
} from '../dsor/index.js';
import {
  DoSqliteFeedbackAdapter,
  FeedbackKindSchema,
  RecordFeedbackInputSchema,
} from '../feedback/index.js';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import {
  assignServerOrigin,
  type CaseRecordKind,
  type CaseRecordSourceType,
} from '../ssor/types.js';
import { startCloseTool } from '../tools/start-close.js';
import { approveOrRejectCloseTool } from '../tools/approve-or-reject-close.js';
import {
  askBooksTool,
  createUntrustedEnvelope,
  executeGovernedTool,
  MCP_EXPOSED_TOOL_DEFINITIONS,
  queryMonthlyCloseSummaryTool,
  recordExpenseTool,
  recordOwnerAnswerTool,
  reviewOpenQuestionsTool,
  hydrateDashboardTaskStatuses,
} from '../tools/index.js';
import type { DashboardPayload, McpTaskStatus } from '../screens/dashboard-types.js';
import { OWNER_ONLY_CATEGORIES } from '../tools/ask-books.js';
import { formatExactMinorUnits } from '../dsor/money.js';
import {
  assertRoleCanPerform,
  normalizeOrganizationRole,
  type OrganizationRole,
} from '../auth/roles.js';
import {
  buildElicitationConfirmationResponse,
  sealConfirmationState,
  verifyConfirmationState,
  type CloseLifecycleEventType,
  type ConfirmableToolName,
  type HaltReasonCode,
} from '../mcp/confirmations.js';
import {
  isTestFlagEnabled,
  requireRuntimeSecret,
} from '../security/secrets.js';
import {
  ACCESS_REVIEW_OVERDUE_MS,
  AppendSecurityAuditInputSchema,
  assertMetadataOnlySummary,
  buildOwnerAuditView,
  computeEffectiveReviewStatus,
  RETENTION_POLICY_BY_CLASS,
  SECURITY_AUDIT_RETENTION_YEARS,
  subtractDaysIso,
  type AccessReviewApiKeyItem,
  type AccessReviewConnectorItem,
  type AccessReviewMemberItem,
  type AccessReviewReport,
  type AccessReviewStatus,
  type AccessReviewWhatsappItem,
  type RetentionRunResult,
  type SecurityAuditAction,
  type SecurityAuditActorRole,
  type SecurityAuditEvent,
  type SecurityAuditOutcome,
} from '../security/compliance.js';
import {
  createBillingProvider,
  DoBillingStore,
} from '../billing/index.js';
import {
  DoSqliteUsageAdapter,
  logStructuredMetadata,
  RecordUsageInputSchema,
  resolveCorrelationId,
} from '../usage/index.js';
import {
  assertSandboxResetAllowed,
  buildSandboxSeedDataset,
  SANDBOX_ACTIVE_PERIOD,
  SANDBOX_TENANT_ORG_ID,
} from '../sandbox/index.js';
import {
  ApproveSkillVersionSchema,
  COMPANY_SKILL_NAME,
  CompanySkillSettingsSchema,
  ConnectorAccessPolicySchema,
  DEFAULT_CONNECTOR_ACCESS_POLICY,
  renderCompanyPlaybookSkillMarkdown,
  type CompanySkillSettings,
  type CompanySkillVersionRecord,
  type ConnectorAccessPolicy,
} from '../skills/index.js';

const ACCA_APPROVAL_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours (Option B)

export interface WorkflowStepEntry {
  readonly step: string;
  readonly status: 'done' | 'waiting' | 'timed_out' | 'blocked' | 'failed';
  readonly timestamp: string;
}

const StartMonthlyCloseBodySchema = z.object({
  orgId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert']),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  requestId: z.string().min(1),
  correlationId: z.string().min(1).optional(),
  statementBatch: StatementBatchInputSchema,
  designatedReviewerUserId: z.string().min(1).optional(),
  reviewTimeoutMs: z.number().int().positive().optional(),
  simulateCrashBeforeStartRecorded: z.boolean().optional(),
});

const OwnerReviewEventBodySchema = z.object({
  orgId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(['owner', 'staff', 'reviewer:expert']),
  workflowInstanceId: z.string().min(1),
  token: z.string().min(1),
  answers: z.array(
    z.object({
      externalId: z.string().min(1),
      classification: z.string().min(1),
      note: z.string().min(1),
    }),
  ),
});

const AccaReviewEventBodySchema = z.object({
  orgId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(['owner', 'staff', 'reviewer:expert']),
  workflowInstanceId: z.string().min(1),
  token: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  note: z.string().optional(),
});

const TimeoutEventBodySchema = z.object({
  orgId: z.string().min(1),
  workflowInstanceId: z.string().min(1),
  stage: z.enum(['owner_review', 'acca_review']),
});

const InboundMessageBodySchema = z.object({
  orgId: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  channel: z.enum(['email', 'whatsapp']),
  claimedOrigin: z.string().optional(), // ALWAYS ignored by server!
  effectiveAt: z.string().min(1),
  text: z.string().min(1),
});

const WebhookIngestBodySchema = z.object({
  eventId: z.string().min(1),
  orgId: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  source: z.string().min(1),
  date: z.string().min(1),
  direction: z.enum(['in', 'out']),
  amountPkr: z.union([z.string(), z.number()]),
  currency: z.string().default('PKR'),
  counterparty: z.string().min(1),
  category: z.string().min(1),
  simulateDropQueueSend: z.boolean().optional(),
});

const ConsumeOutboxBodySchema = z.object({
  orgId: z.string().min(1),
  eventId: z.string().min(1),
});

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
}

export function toWorkflowEngineId(logicalWorkflowId: string): string {
  return logicalWorkflowId.replace(/:/g, '--');
}

export class OrgProcessStoreDO extends DurableObject<Env> {
  #ledger!: DoSqliteLedgerAdapter;
  #door!: DsorDoor;
  #usage!: DoSqliteUsageAdapter;
  #feedback!: DoSqliteFeedbackAdapter;
  #billing!: DoBillingStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.#ledger = new DoSqliteLedgerAdapter(this.ctx.storage.sql);
      this.#door = new DsorDoor(this.#ledger);
      this.#usage = new DoSqliteUsageAdapter(this.ctx.storage.sql);
      this.#feedback = new DoSqliteFeedbackAdapter(this.ctx.storage.sql);
      this.#billing = new DoBillingStore(
        this.ctx.storage.sql,
        createBillingProvider(env),
        env,
      );

      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _step26_chart_of_accounts (
          org_id TEXT NOT NULL,
          account_code TEXT NOT NULL,
          account_name TEXT NOT NULL,
          category TEXT NOT NULL,
          idempotency_key TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (org_id, account_code)
        );
        CREATE TABLE IF NOT EXISTS _step26_import_receipts (
          org_id TEXT NOT NULL,
          idempotency_key TEXT NOT NULL,
          decision_id TEXT NOT NULL,
          intent_id TEXT NOT NULL,
          month TEXT NOT NULL,
          imported_row_count INTEGER NOT NULL,
          imported_account_count INTEGER NOT NULL,
          computed_closing_balance_pkr TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (org_id, idempotency_key)
        );
        CREATE TABLE IF NOT EXISTS _step19_matters (
          matter_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          month TEXT NOT NULL,
          workflow_id TEXT NOT NULL UNIQUE,
          stage TEXT NOT NULL,
          start_count INTEGER NOT NULL DEFAULT 1,
          caller_recorded INTEGER NOT NULL DEFAULT 0,
          owner_approval_token TEXT,
          acca_approval_token TEXT,
          ledger_snapshot_hash TEXT,
          close_pack_released INTEGER NOT NULL DEFAULT 0,
          auto_expensed_suspense INTEGER NOT NULL DEFAULT 0,
          step_history_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _step19_case_records (
          record_id TEXT PRIMARY KEY,
          matter_id TEXT NOT NULL,
          org_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          origin TEXT NOT NULL,
          effective_at TEXT NOT NULL,
          recorded_at TEXT NOT NULL,
          supersedes_record_id TEXT,
          summary TEXT NOT NULL,
          ksor_citations_json TEXT NOT NULL DEFAULT '[]',
          dsor_evidence_ids_json TEXT NOT NULL DEFAULT '[]'
        );
        CREATE TRIGGER IF NOT EXISTS trg_step19_case_records_no_update
          BEFORE UPDATE ON _step19_case_records
          BEGIN
            SELECT RAISE(ABORT, 'SSoR case_records is append-only: UPDATE is forbidden');
          END;
        CREATE TRIGGER IF NOT EXISTS trg_step19_case_records_no_delete
          BEFORE DELETE ON _step19_case_records
          BEGIN
            SELECT RAISE(ABORT, 'SSoR case_records is append-only: DELETE is forbidden');
          END;
        CREATE TABLE IF NOT EXISTS _step30_case_record_personal_content (
          record_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          personal_text TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _step30_dsor_personal_content (
          decision_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          personal_note TEXT NOT NULL,
          supplier_text TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _step30_erasure_records (
          erasure_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          scope TEXT NOT NULL,
          target_ref TEXT NOT NULL,
          erased_stores_json TEXT NOT NULL,
          what_was_removed TEXT NOT NULL,
          requested_by TEXT NOT NULL,
          reason TEXT NOT NULL,
          erased_at TEXT NOT NULL
        );
        CREATE TRIGGER IF NOT EXISTS trg_step30_erasure_no_update
          BEFORE UPDATE ON _step30_erasure_records
          BEGIN
            SELECT RAISE(ABORT, 'erasure_records is append-only: UPDATE is forbidden');
          END;
        CREATE TRIGGER IF NOT EXISTS trg_step30_erasure_no_delete
          BEFORE DELETE ON _step30_erasure_records
          BEGIN
            SELECT RAISE(ABORT, 'erasure_records is append-only: DELETE is forbidden');
          END;
        CREATE TABLE IF NOT EXISTS _step30_deletion_lineage_records (
          lineage_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          scope TEXT NOT NULL,
          target_ref TEXT NOT NULL,
          erasure_id TEXT NOT NULL,
          stores_verified_json TEXT NOT NULL,
          not_deleted_json TEXT NOT NULL,
          verified INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL
        );
        CREATE TRIGGER IF NOT EXISTS trg_step30_lineage_no_update
          BEFORE UPDATE ON _step30_deletion_lineage_records
          BEGIN
            SELECT RAISE(ABORT, 'deletion_lineage_records is append-only: UPDATE is forbidden');
          END;
        CREATE TRIGGER IF NOT EXISTS trg_step30_lineage_no_delete
          BEFORE DELETE ON _step30_deletion_lineage_records
          BEGIN
            SELECT RAISE(ABORT, 'deletion_lineage_records is append-only: DELETE is forbidden');
          END;
        CREATE TABLE IF NOT EXISTS _step19_outbox (
          outbox_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          event_id TEXT NOT NULL UNIQUE,
          event_type TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _step19_processed_events (
          event_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          processed_count INTEGER NOT NULL DEFAULT 1,
          processed_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _mcp_audit_logs (
          correlation_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          role TEXT NOT NULL,
          method TEXT NOT NULL,
          tool_name TEXT NOT NULL,
          outcome TEXT NOT NULL,
          duration_ms INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _step33_security_audit_logs (
          audit_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          actor_user_id TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          action TEXT NOT NULL,
          target_type TEXT NOT NULL,
          target_id TEXT NOT NULL,
          outcome TEXT NOT NULL,
          summary TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          retention_years INTEGER NOT NULL DEFAULT 6,
          occurred_at TEXT NOT NULL
        );
        CREATE TRIGGER IF NOT EXISTS trg_step33_security_audit_no_update
          BEFORE UPDATE ON _step33_security_audit_logs
          BEGIN
            SELECT RAISE(ABORT, 'security_audit_logs is append-only (SEC-AUDIT-APPEND-01): UPDATE is forbidden');
          END;
        CREATE TRIGGER IF NOT EXISTS trg_step33_security_audit_no_delete
          BEFORE DELETE ON _step33_security_audit_logs
          BEGIN
            SELECT RAISE(ABORT, 'security_audit_logs is append-only (SEC-AUDIT-APPEND-01): DELETE is forbidden');
          END;
        CREATE TABLE IF NOT EXISTS _step33_access_reviews (
          review_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          review_month TEXT NOT NULL,
          status TEXT NOT NULL,
          generated_at TEXT NOT NULL,
          due_at TEXT NOT NULL,
          confirmed_at TEXT,
          confirmed_by_user_id TEXT,
          confirmation_note TEXT,
          members_json TEXT NOT NULL DEFAULT '[]',
          whatsapp_links_json TEXT NOT NULL DEFAULT '[]',
          api_keys_json TEXT NOT NULL DEFAULT '[]',
          connectors_json TEXT NOT NULL DEFAULT '[]',
          UNIQUE (org_id, review_month)
        );
        CREATE TABLE IF NOT EXISTS _step33_retention_runs (
          run_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          executed_at TEXT NOT NULL,
          cutoff_snapshot_json TEXT NOT NULL DEFAULT '{}',
          deleted_counts_json TEXT NOT NULL DEFAULT '{}',
          preserved_statutory_counts_json TEXT NOT NULL DEFAULT '{}',
          total_deleted INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS _step39_company_skill_settings (
          org_id TEXT PRIMARY KEY,
          settings_json TEXT NOT NULL,
          updated_by_user_id TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _step39_company_skill_versions (
          skill_version_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          skill_name TEXT NOT NULL,
          version INTEGER NOT NULL,
          status TEXT NOT NULL,
          content_markdown TEXT NOT NULL,
          content_sha256 TEXT NOT NULL,
          content_bytes INTEGER NOT NULL,
          created_by_user_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          approved_by_user_id TEXT,
          approved_by_role TEXT,
          approved_at TEXT,
          approval_note TEXT,
          UNIQUE (org_id, skill_name, version)
        );
        CREATE TABLE IF NOT EXISTS _step39_connector_access_policies (
          org_id TEXT PRIMARY KEY,
          allowed_roles_json TEXT NOT NULL,
          allowed_user_ids_json TEXT NOT NULL,
          blocked_user_ids_json TEXT NOT NULL,
          updated_by_user_id TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TRIGGER IF NOT EXISTS trg_step33_retention_runs_no_update
          BEFORE UPDATE ON _step33_retention_runs
          BEGIN
            SELECT RAISE(ABORT, 'retention_runs is append-only (RETENTION-RUN-APPEND-01): UPDATE is forbidden');
          END;
        CREATE TRIGGER IF NOT EXISTS trg_step33_retention_runs_no_delete
          BEFORE DELETE ON _step33_retention_runs
          BEGIN
            SELECT RAISE(ABORT, 'retention_runs is append-only (RETENTION-RUN-APPEND-01): DELETE is forbidden');
          END;
        CREATE TABLE IF NOT EXISTS _mcp_close_tasks (
          task_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          month TEXT NOT NULL,
          status TEXT NOT NULL,
          stage TEXT NOT NULL,
          starter_user_id TEXT NOT NULL,
          starter_role TEXT NOT NULL,
          request_id TEXT NOT NULL,
          pending_actor_user_id TEXT,
          pending_actor_role TEXT,
          close_pack_released INTEGER NOT NULL DEFAULT 0,
          status_message TEXT NOT NULL,
          result_json TEXT,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _mcp_event_subscriptions (
          subscription_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          uri TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _mcp_delivered_events (
          event_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          task_id TEXT NOT NULL,
          month TEXT NOT NULL,
          stage TEXT NOT NULL,
          reason_code TEXT,
          correlation_id TEXT,
          summary TEXT NOT NULL,
          delivery_channel TEXT NOT NULL,
          timestamp TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _mcp_consumed_nonces (
          nonce TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          tool TEXT NOT NULL,
          consumed_at TEXT NOT NULL
        );
      `);
    });
  }

  #mapStageToTaskStatus(
    stage: string,
  ): 'working' | 'input_required' | 'completed' | 'failed' | 'cancelled' {
    if (stage === 'approved') return 'completed';
    if (stage === 'awaiting_owner' || stage === 'awaiting_acca') {
      return 'input_required';
    }
    if (stage === 'halted') return 'cancelled';
    if (
      stage === 'needs_revision' ||
      stage === 'blocked_missing_pages' ||
      stage === 'blocked_materiality' ||
      stage.startsWith('timed_out_')
    ) {
      return 'failed';
    }
    return 'working';
  }

  #deliverLifecycleEventOnce(event: {
    readonly eventId: string;
    readonly eventType: string;
    readonly orgId: string;
    readonly taskId: string;
    readonly month: string;
    readonly stage: string;
    readonly reasonCode?: string | undefined;
    readonly correlationId?: string | undefined;
    readonly summary: string;
    readonly deliveryChannel: string;
    readonly timestamp: string;
  }): void {
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO _mcp_delivered_events
        (event_id, org_id, event_type, task_id, month, stage, reason_code, correlation_id, summary, delivery_channel, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      event.eventId,
      event.orgId,
      event.eventType,
      event.taskId,
      event.month,
      event.stage,
      event.reasonCode ?? null,
      event.correlationId ?? null,
      event.summary,
      event.deliveryChannel,
      event.timestamp,
    );
  }

  /**
   * Publishes a strictly metadata-only lifecycle event via Cloudflare `EVENTS_QUEUE`
   * (zero supplier names, rupee amounts, notes, or PII).
   */
  async #publishLifecycleEvent(params: {
    readonly orgId: string;
    readonly eventType: CloseLifecycleEventType;
    readonly taskId: string;
    readonly month: string;
    readonly stage: string;
    readonly reasonCode?: HaltReasonCode;
    readonly correlationId?: string;
    readonly summary: string;
  }): Promise<void> {
    const correlationId = resolveCorrelationId(params.correlationId);
    const event = {
      eventId: randomId('evt'),
      eventType: params.eventType,
      orgId: params.orgId,
      taskId: params.taskId,
      month: params.month,
      stage: params.stage,
      correlationId,
      ...(params.reasonCode ? { reasonCode: params.reasonCode } : {}),
      summary: params.summary,
      deliveryChannel: 'EVENTS_QUEUE',
      timestamp: new Date().toISOString(),
    };

    if (this.env.EVENTS_QUEUE) {
      await this.env.EVENTS_QUEUE.send({
        kind: 'mcp_lifecycle_event',
        orgId: params.orgId,
        eventId: event.eventId,
        eventType: params.eventType,
        workflowInstanceId: params.taskId,
        correlationId,
        event,
      });
    }
    logStructuredMetadata({
      correlationId,
      orgId: params.orgId,
      component: 'queue',
      action: params.eventType,
      outcome: params.stage,
      jobId: params.taskId,
    });
    // Accept-once local mirror (idempotent via event_id PRIMARY KEY when Queue consumer also runs)
    this.#deliverLifecycleEventOnce(event);
  }

  async #lookupLiveMemberRole(
    orgId: string,
    userId: string,
  ): Promise<OrganizationRole | null | undefined> {
    if (!this.env.AUTH_DOOR) return undefined;
    const stub = this.env.AUTH_DOOR.get(
      this.env.AUTH_DOOR.idFromName('global:auth-door'),
    );
    const res = await stub.fetch(
      'https://ledger-desk.internal/internal/member-role',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, userId }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { role?: OrganizationRole | null };
    return data.role ?? null;
  }

  #readTaskRecord(orgId: string, taskIdOrMonth: { taskId?: string; month?: string }) {
    let row:
      | {
          task_id: string;
          org_id: string;
          month: string;
          status: string;
          stage: string;
          starter_user_id: string;
          starter_role: string;
          request_id: string;
          pending_actor_user_id: string | null;
          pending_actor_role: string | null;
          close_pack_released: number;
          status_message: string;
          result_json: string | null;
          updated_at: string;
        }
      | undefined;

    if (taskIdOrMonth.taskId) {
      row = this.ctx.storage.sql
        .exec<NonNullable<typeof row>>(
          `SELECT * FROM _mcp_close_tasks WHERE task_id = ? AND org_id = ?`,
          taskIdOrMonth.taskId,
          orgId,
        )
        .toArray()[0];
    } else if (taskIdOrMonth.month) {
      row = this.ctx.storage.sql
        .exec<NonNullable<typeof row>>(
          `SELECT * FROM _mcp_close_tasks WHERE org_id = ? AND month = ?`,
          orgId,
          taskIdOrMonth.month,
        )
        .toArray()[0];
    }

    if (!row) return null;
    return {
      taskId: row.task_id,
      status: row.status as
        | 'working'
        | 'input_required'
        | 'completed'
        | 'failed'
        | 'cancelled',
      stage: row.stage,
      month: row.month,
      closePackReleased: row.close_pack_released === 1,
      statusMessage: row.status_message,
      tenantEnvelope: {
        orgId: row.org_id,
        userId: row.starter_user_id,
        role: row.starter_role,
        requestId: row.request_id,
      },
      pendingActorUserId: row.pending_actor_user_id ?? undefined,
      pendingActorRole: row.pending_actor_role ?? undefined,
      updatedAt: row.updated_at,
      ...(row.result_json
        ? { result: JSON.parse(row.result_json) as Record<string, unknown> }
        : {}),
    };
  }

  async #haltTaskForRevokedActor(
    orgId: string,
    month: string,
    reasonMessage = 'Workflow halted: actor authority revoked or demoted mid-run (revoked_actor).',
  ): Promise<void> {
    const taskId = `company:${orgId}:close:${month}`;
    const existing = this.#readTaskRecord(orgId, { taskId });
    const nowIso = new Date().toISOString();
    if (existing) {
      this.ctx.storage.sql.exec(
        `UPDATE _mcp_close_tasks
         SET status = 'cancelled', stage = 'halted', close_pack_released = 0,
             status_message = ?, updated_at = ?
         WHERE task_id = ? AND org_id = ?`,
        reasonMessage,
        nowIso,
        taskId,
        orgId,
      );
    } else {
      this.ctx.storage.sql.exec(
        `INSERT OR REPLACE INTO _mcp_close_tasks
          (task_id, org_id, month, status, stage, starter_user_id, starter_role, request_id,
           pending_actor_user_id, pending_actor_role, close_pack_released, status_message, result_json, updated_at)
         VALUES (?, ?, ?, 'cancelled', 'halted', 'system', 'owner', ?, NULL, NULL, 0, ?, NULL, ?)`,
        taskId,
        orgId,
        month,
        randomId('req'),
        reasonMessage,
        nowIso,
      );
    }

    if (this.env.COMPANY_COORDINATOR) {
      const coord = this.env.COMPANY_COORDINATOR.get(
        this.env.COMPANY_COORDINATOR.idFromName(`company:${orgId}:coordinator`),
      );
      const stopRes = await coord.fetch('https://ledger-desk.internal/stop', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-coord-org-id': orgId,
        },
        body: JSON.stringify({
          orgId,
          stopped: true,
          reason: 'revoked_actor',
        }),
      });
      if (!stopRes.ok) {
        throw new Error(
          `Failed to activate CompanyCoordinatorDO stop switch for ${orgId} (${stopRes.status}).`,
        );
      }
    }

    await this.#publishLifecycleEvent({
      orgId,
      eventType: 'close.halted',
      taskId,
      month,
      stage: 'halted',
      reasonCode: 'revoked_actor',
      summary: `Monthly close for ${month} was halted due to revoked actor authority.`,
    });
  }

  #approvalSecret(): string {
    return requireRuntimeSecret(this.env, 'APPROVAL_SIGNING_SECRET');
  }

  async #isVerifiedReviewerUser(userId: string): Promise<boolean> {
    if (!this.env.AUTH_DOOR) return false;
    const stub = this.env.AUTH_DOOR.get(
      this.env.AUTH_DOOR.idFromName('global:auth-door'),
    );
    const res = await stub.fetch(
      'https://ledger-desk.internal/internal/verified-reviewers/check',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId }),
      },
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { verified?: boolean };
    return data.verified === true;
  }

  #appendCaseRecord(params: {
    matterId: string;
    orgId: string;
    kind: CaseRecordKind;
    sourceType: CaseRecordSourceType;
    effectiveAt: string;
    summary: string;
    supersedesRecordId?: string;
    ksorCitations?: readonly KsorCitation[];
    dsorEvidenceIds?: readonly string[];
  }) {
    const origin = assignServerOrigin(params.sourceType);
    const recordId = randomId('rec');
    const recordedAt = new Date().toISOString();
    this.ctx.storage.sql.exec(
      `INSERT INTO _step19_case_records
        (record_id, matter_id, org_id, kind, origin, effective_at, recorded_at, supersedes_record_id, summary, ksor_citations_json, dsor_evidence_ids_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      recordId,
      params.matterId,
      params.orgId,
      params.kind,
      origin,
      params.effectiveAt,
      recordedAt,
      params.supersedesRecordId ?? null,
      params.summary,
      JSON.stringify(params.ksorCitations ?? []),
      JSON.stringify(params.dsorEvidenceIds ?? []),
    );
    return {
      recordId,
      origin,
      effectiveAt: params.effectiveAt,
      recordedAt,
    };
  }

  #getMatterByWorkflowId(workflowId: string) {
    return this.ctx.storage.sql
      .exec<{
        matter_id: string;
        org_id: string;
        month: string;
        workflow_id: string;
        stage: string;
        start_count: number;
        caller_recorded: number;
        owner_approval_token: string | null;
        acca_approval_token: string | null;
        ledger_snapshot_hash: string | null;
        close_pack_released: number;
        auto_expensed_suspense: number;
        step_history_json: string;
        created_at: string;
        updated_at: string;
      }>(`SELECT * FROM _step19_matters WHERE workflow_id = ?`, workflowId)
      .toArray()[0];
  }

  #getMatterByMonth(orgId: string, month: string) {
    return this.ctx.storage.sql
      .exec<{
        matter_id: string;
        org_id: string;
        month: string;
        workflow_id: string;
        stage: string;
        start_count: number;
        caller_recorded: number;
        owner_approval_token: string | null;
        acca_approval_token: string | null;
        ledger_snapshot_hash: string | null;
        close_pack_released: number;
        auto_expensed_suspense: number;
        step_history_json: string;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT * FROM _step19_matters WHERE org_id = ? AND month = ?`,
        orgId,
        month,
      )
      .toArray()[0];
  }

  async #computeMonthSnapshotHash(orgId: string, month: string): Promise<string> {
    const entries = await this.#ledger.listEntries(orgId, month);
    return computeLedgerSnapshotHash(
      orgId,
      month,
      entries.map((e) => ({
        entryId: e.entryId,
        date: e.date,
        direction: e.direction,
        amountMinor: e.amountMinor,
        currency: e.currency,
        category: e.category,
        supplier: e.supplier,
        status: e.status,
        ...(e.receiptSha256 ? { receiptSha256: e.receiptSha256 } : {}),
      })),
    );
  }

  async #consumeWebhookEventOnce(orgId: string, eventId: string): Promise<{
    alreadyProcessed: boolean;
    processedCount: number;
    committed?: boolean;
    error?: string;
  }> {
    const existing = this.ctx.storage.sql
      .exec<{ processed_count: number }>(
        `SELECT processed_count FROM _step19_processed_events WHERE event_id = ?`,
        eventId,
      )
      .toArray()[0];

    if (existing) {
      return {
        alreadyProcessed: true,
        processedCount: existing.processed_count,
      };
    }

    const outboxRow = this.ctx.storage.sql
      .exec<{ payload_json: string }>(
        `SELECT payload_json FROM _step19_outbox WHERE event_id = ?`,
        eventId,
      )
      .toArray()[0];

    if (!outboxRow) {
      return { alreadyProcessed: false, processedCount: 0 };
    }

    const payload = JSON.parse(outboxRow.payload_json) as {
      month: string;
      date: string;
      direction: 'in' | 'out';
      amountPkr: string | number;
      currency: string;
      counterparty: string;
      category: string;
      source: string;
    };

    const ownerUserId = await this.#resolveActiveOrgOwnerUserId(orgId);
    if (!ownerUserId) {
      return {
        alreadyProcessed: false,
        processedCount: 0,
        committed: false,
        error: `No active company owner found for tenant ${orgId}; webhook event left pending.`,
      };
    }

    const dsorRes = await this.#door.executeCommand({
      verifiedCaller: {
        userId: ownerUserId,
        orgId,
        claimedRole: 'owner',
      },
      operation: 'post_entry',
      idempotencyKey: `webhook:${orgId}:${eventId}`,
      payload: {
        month: payload.month,
        date: payload.date,
        direction: payload.direction,
        amountPkr: payload.amountPkr,
        currency: payload.currency,
        category: payload.category,
        supplier: payload.counterparty,
        status: 'posted',
        note: `Bank-feed webhook ${eventId} (${payload.source})`,
        ruleNumbers: [1, 10],
      },
    });

    if (dsorRes.outcome !== 'committed') {
      return {
        alreadyProcessed: false,
        processedCount: 0,
        committed: false,
        error:
          dsorRes.reason ??
          `DSoR refused bank-feed webhook ${eventId} (outcome=${dsorRes.outcome}); left pending.`,
      };
    }

    const matter = this.#getMatterByMonth(orgId, payload.month);
    if (matter) {
      this.#appendCaseRecord({
        matterId: matter.matter_id,
        orgId,
        kind: 'episode',
        sourceType: 'dsor_authority',
        effectiveAt: `${payload.date}T00:00:00.000Z`,
        summary: `Bank-feed event ${eventId} posted via DSoR (${payload.counterparty}, ${payload.currency} ${payload.amountPkr}).`,
        ksorCitations: citeKsorRules([1, 10]),
        dsorEvidenceIds: [
          dsorRes.decisionId,
          ...(dsorRes.intentId ? [dsorRes.intentId] : []),
          ...(dsorRes.entryId ? [dsorRes.entryId] : []),
        ],
      });
    }

    const nowIso = new Date().toISOString();
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO _step19_processed_events (event_id, org_id, processed_count, processed_at)
       VALUES (?, ?, 1, ?)`,
      eventId,
      orgId,
      nowIso,
    );
    this.ctx.storage.sql.exec(
      `UPDATE _step19_outbox SET status = 'processed' WHERE event_id = ?`,
      eventId,
    );

    return { alreadyProcessed: false, processedCount: 1, committed: true };
  }

  async #resolveActiveOrgOwnerUserId(orgId: string): Promise<string | null> {
    if (this.env.AUTH_DOOR) {
      try {
        const authStub = this.env.AUTH_DOOR.get(
          this.env.AUTH_DOOR.idFromName('global:auth-door'),
        );
        const res = await authStub.fetch(
          'https://ledger-desk.internal/internal/org-owner',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ orgId }),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { ownerUserId?: string | null };
          if (data.ownerUserId) {
            this.#ledger.syncLiveMemberRole(orgId, data.ownerUserId, 'owner');
            return data.ownerUserId;
          }
        }
      } catch {
        // Fall through to local DO member table lookup for synthetic DO-only tests
      }
    }
    return this.#ledger.findActiveOwnerUserId(orgId);
  }

  async #releasePeriodLock(
    orgId: string,
    period: string,
    workflowId?: string,
  ): Promise<void> {
    if (!this.env.COMPANY_COORDINATOR) return;
    try {
      const coord = this.env.COMPANY_COORDINATOR.get(
        this.env.COMPANY_COORDINATOR.idFromName(
          `company:${orgId}:coordinator`,
        ),
      );
      await coord.fetch('https://ledger-desk.internal/lock/release', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-coord-org-id': orgId,
        },
        body: JSON.stringify({
          orgId,
          period,
          ...(workflowId ? { workflowId } : {}),
        }),
      });
    } catch {
      // Best-effort lock release; never fail an already-committed audit action
    }
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Step 37: Per-Company Billing Endpoints (`/internal/billing/*`)
    if (url.pathname === '/internal/billing/account' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'orgId is required.' }, { status: 400 });
      }
      return Response.json(this.#billing.getAccount(orgId), { status: 200 });
    }

    if (url.pathname === '/internal/billing/update' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        patch: Record<string, unknown>;
      };
      const updated = await this.#billing.upsertAccount(
        body.orgId,
        body.patch as Parameters<DoBillingStore['upsertAccount']>[1],
      );
      return Response.json(updated, { status: 200 });
    }

    if (
      url.pathname === '/internal/billing/meter-close' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        closeMonth: string;
        usageJobId: string;
        approvalId: string;
        outcome: 'approved' | 'rejected';
        idempotencyKey?: string;
        planCode?: Parameters<DoBillingStore['meterCloseOutcome']>[1]['planCode'];
      };
      const result = await this.#billing.meterCloseOutcome(body.orgId, {
        closeMonth: body.closeMonth,
        usageJobId: body.usageJobId,
        approvalId: body.approvalId,
        outcome: body.outcome,
        ...(body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {}),
        ...(body.planCode ? { planCode: body.planCode } : {}),
      });
      const status =
        result.charged && !result.deduplicated ? 201 : 200;
      return Response.json(result, { status });
    }

    if (
      url.pathname === '/internal/billing/pay-complete' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        invoiceId: string;
        paymentRail?: Parameters<DoBillingStore['completePayment']>[1]['paymentRail'];
        markOnTime?: boolean;
      };
      const result = await this.#billing.completePayment(body.orgId, {
        invoiceId: body.invoiceId,
        ...(body.paymentRail ? { paymentRail: body.paymentRail } : {}),
        ...(body.markOnTime !== undefined ? { markOnTime: body.markOnTime } : {}),
      });
      return Response.json(
        {
          billingStatus: result.account.billingStatus,
          pdfReleaseState: result.pdfReleaseState,
          updatedEventCount: result.updatedEventCount,
          account: result.account,
        },
        { status: 200 },
      );
    }

    if (url.pathname === '/internal/billing/invoices' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'orgId is required.' }, { status: 400 });
      }
      return Response.json(this.#billing.listInvoicesAndEvents(orgId), {
        status: 200,
      });
    }

    if (
      url.pathname === '/internal/billing/disputes/open' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        meterEventId: string;
        openedByUserId: string;
        reason: string;
      };
      const dispRes = this.#billing.openDispute(body.orgId, {
        meterEventId: body.meterEventId,
        openedByUserId: body.openedByUserId,
        reason: body.reason,
      });
      if (!dispRes.ok) {
        return Response.json(
          { error: dispRes.error },
          { status: dispRes.status },
        );
      }
      return Response.json({ dispute: dispRes.dispute }, { status: 201 });
    }

    if (
      url.pathname === '/internal/billing/disputes/resolve' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        disputeId: string;
        decision: 'upheld' | 'denied';
        resolvedByUserId: string;
        resolutionNote: string;
      };
      const resolved = await this.#billing.resolveDispute(body.orgId, {
        disputeId: body.disputeId,
        decision: body.decision,
        resolvedByUserId: body.resolvedByUserId,
        resolutionNote: body.resolutionNote,
      });
      if (!resolved) {
        return Response.json(
          { error: 'Dispute not found for this organization.' },
          { status: 404 },
        );
      }
      return Response.json(resolved, { status: 200 });
    }

    // 1. Start MonthlyClose workflow (stable ID company:<orgId>:close:<yyyy-mm>)
    if (url.pathname === '/workflow/start' && request.method === 'POST') {
      const parsed = StartMonthlyCloseBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json(
          { error: 'Invalid workflow start body', details: parsed.error.flatten() },
          { status: 400 },
        );
      }

      const {
        orgId,
        userId,
        role,
        month,
        requestId,
        correlationId: rawCorrelationId,
        statementBatch,
        designatedReviewerUserId,
        reviewTimeoutMs,
        simulateCrashBeforeStartRecorded,
      } = parsed.data;
      const correlationId = resolveCorrelationId(
        rawCorrelationId ?? request.headers.get('x-correlation-id'),
      );
      this.#ledger.syncLiveMemberRole(orgId, userId, role);
      const workflowInstanceId = `company:${orgId}:close:${month}`;
      const existing = this.#getMatterByWorkflowId(workflowInstanceId);

      // Stable ID handoff: if Workflow was already started (even if previous caller crashed before
      // recording it), attach to the existing instance and NEVER start a second one!
      if (existing) {
        const nowIso = new Date().toISOString();
        if (existing.caller_recorded === 0) {
          this.ctx.storage.sql.exec(
            `UPDATE _step19_matters SET caller_recorded = 1, updated_at = ? WHERE workflow_id = ?`,
            nowIso,
            workflowInstanceId,
          );
        }
        return Response.json({
          workflowInstanceId,
          matterId: existing.matter_id,
          orgId,
          month,
          createdNew: false,
          status: existing.stage,
          stepHistory: JSON.parse(existing.step_history_json) as WorkflowStepEntry[],
          ...(existing.owner_approval_token
            ? { ownerApprovalToken: existing.owner_approval_token }
            : {}),
          ...(existing.acca_approval_token
            ? { accaApprovalToken: existing.acca_approval_token }
            : {}),
          ...(existing.ledger_snapshot_hash
            ? { ledgerSnapshotHash: existing.ledger_snapshot_hash }
            : {}),
        });
      }

      const engineId = toWorkflowEngineId(workflowInstanceId);
      if (this.env.MONTHLY_CLOSE_WORKFLOW) {
        try {
          await this.env.MONTHLY_CLOSE_WORKFLOW.create({
            id: engineId,
            params: {
              orgId,
              month,
              workflowInstanceId,
              userId,
              role,
              requestId,
              correlationId,
              ...(reviewTimeoutMs ? { reviewTimeoutMs } : {}),
            },
          });
        } catch {
          // If engine already holds this stable ID, attach cleanly without duplicating
        }
      }

      const nowIso = new Date().toISOString();
      const matterId = randomId('mat');

      // Record SSoR decision BEFORE executing DSoR start_close action
      const preCitations = citeKsorRules([1, 6, 8, 10, 11, 20]);
      this.#appendCaseRecord({
        matterId,
        orgId,
        kind: 'decision',
        sourceType: 'model_inference',
        effectiveAt: nowIso,
        summary: `Decided to initialize MonthlyClose ${workflowInstanceId} and run KSoR Rules 01, 06, 08, 10, 11, 20 tie-out before posting entries.`,
        ksorCitations: preCitations,
      });

      const caller: VerifiedCaller = { userId, orgId, claimedRole: role };
      const closeResult = await startCloseTool.execute(
        {
          caller,
          conversationId: `workflow-${month}`,
          idempotencyKey: `${workflowInstanceId}:${requestId}`,
          door: this.#door,
          approvalSigningSecret: this.#approvalSecret(),
        },
        { batch: statementBatch },
      );

      // Reference DSoR evidence by ID (never retyping raw DSoR rows)
      const postedEntries = await this.#ledger.listEntries(orgId, month);
      const evidenceIds = [
        closeResult.dsorDecisionId,
        ...postedEntries.slice(0, 5).map((e) => e.entryId),
      ];
      this.#appendCaseRecord({
        matterId,
        orgId,
        kind: 'episode',
        sourceType: 'dsor_authority',
        effectiveAt: nowIso,
        summary: `Reconciled ${month} batch: ${closeResult.close.excludedDuplicateCount} duplicate(s) excluded, ${closeResult.close.suspenseCount} Suspense item(s), status=${closeResult.close.status}.`,
        ksorCitations: closeResult.citations,
        dsorEvidenceIds: evidenceIds,
      });

      const stepHistory: WorkflowStepEntry[] = [
        { step: 'reconcile_accounts', status: 'done', timestamp: nowIso },
        { step: 'post_matches', status: 'done', timestamp: nowIso },
        { step: 'collect_exceptions', status: 'done', timestamp: nowIso },
      ];

      let ownerApprovalToken: string | undefined;
      let accaApprovalId: string | undefined;
      let accaApprovalToken: string | undefined;
      let ledgerSnapshotHash: string | undefined;
      const needsOwnerClarification =
        closeResult.close.status === 'awaiting_owner' ||
        (closeResult.close.status === 'blocked_materiality' &&
          closeResult.close.suspenseCount > 0);
      const stage = needsOwnerClarification
        ? 'awaiting_owner'
        : closeResult.close.status;

      if (stage === 'awaiting_owner') {
        if (closeResult.approval?.token) {
          ownerApprovalToken = closeResult.approval.token;
        } else {
          const ownerApprovalId = randomId('apr_own');
          ownerApprovalToken = await signApprovalToken(
            {
              approvalId: ownerApprovalId,
              orgId,
              conversationId: `workflow-${month}`,
              requiredRole: 'owner',
              expiresAtMs: Date.now() + 7 * 24 * 60 * 60 * 1000,
            },
            this.#approvalSecret(),
          );
        }
        stepHistory.push({
          step: 'wait_for_owner_review',
          status: 'waiting',
          timestamp: nowIso,
        });
      } else if (stage === 'awaiting_acca') {
        ledgerSnapshotHash = await this.#computeMonthSnapshotHash(orgId, month);
        const approvalId =
          closeResult.approval?.approvalId ?? randomId('apr_acca');
        accaApprovalId = approvalId;
        const expiresAtMs = Date.now() + ACCA_APPROVAL_TTL_MS;
        accaApprovalToken = await signApprovalToken(
          {
            approvalId,
            orgId,
            conversationId: `workflow-${month}`,
            requiredRole: designatedReviewerUserId ? 'reviewer' : 'reviewer:expert',
            ...(designatedReviewerUserId
              ? { targetUserId: designatedReviewerUserId }
              : {}),
            expiresAtMs,
            ledgerSnapshotHash,
          },
          this.#approvalSecret(),
        );
        await this.#ledger.saveApproval(orgId, {
          approvalId,
          orgId,
          conversationId: `workflow-${month}`,
          month,
          requiredRole: designatedReviewerUserId ? 'reviewer' : 'reviewer:expert',
          ...(designatedReviewerUserId
            ? { targetUserId: designatedReviewerUserId }
            : {}),
          subject: `ACCA sign-off for ${month}`,
          status: 'pending',
          expiresAt: new Date(expiresAtMs).toISOString(),
        });
        stepHistory.push({
          step: 'wait_for_acca_signoff',
          status: 'waiting',
          timestamp: nowIso,
        });
      }

      this.ctx.storage.sql.exec(
        `INSERT INTO _step19_matters
          (matter_id, org_id, month, workflow_id, stage, start_count, caller_recorded, owner_approval_token, acca_approval_token, ledger_snapshot_hash, close_pack_released, auto_expensed_suspense, step_history_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 0, 0, ?, ?, ?)`,
        matterId,
        orgId,
        month,
        workflowInstanceId,
        stage,
        simulateCrashBeforeStartRecorded ? 0 : 1,
        ownerApprovalToken ?? null,
        accaApprovalToken ?? null,
        ledgerSnapshotHash ?? null,
        JSON.stringify(stepHistory),
        nowIso,
        nowIso,
      );

      if (simulateCrashBeforeStartRecorded) {
        return Response.json(
          {
            error:
              'Simulated crash after Workflow creation and before start was recorded.',
          },
          { status: 503 },
        );
      }

      await this.#usage.recordUsage({
        orgId,
        jobId: workflowInstanceId,
        correlationId,
        channel: 'workflow',
        callKind: 'deterministic_step',
        workKind: 'start_close_tieout',
        model: 'deterministic-code',
        tokensIn: 0,
        tokensOut: 0,
        reviewMinutes: null,
        acceptedOrCorrected: 'pending',
      });

      return Response.json({
        workflowInstanceId,
        matterId,
        orgId,
        month,
        correlationId,
        createdNew: true,
        status: stage,
        stepHistory,
        ...(ownerApprovalToken ? { ownerApprovalToken } : {}),
        ...(accaApprovalId ? { accaApprovalId } : {}),
        ...(accaApprovalToken ? { accaApprovalToken } : {}),
        ...(ledgerSnapshotHash ? { ledgerSnapshotHash } : {}),
      });
    }

    // 2. Get Workflow status
    if (url.pathname === '/workflow/status' && request.method === 'GET') {
      const workflowInstanceId = url.searchParams.get('workflowInstanceId') ?? '';
      const matter = this.#getMatterByWorkflowId(workflowInstanceId);
      if (!matter) {
        return Response.json({ error: 'Workflow not found' }, { status: 404 });
      }
      return Response.json({
        workflowInstanceId: matter.workflow_id,
        matterId: matter.matter_id,
        orgId: matter.org_id,
        month: matter.month,
        startCount: matter.start_count,
        status: matter.stage,
        closePackReleased: matter.close_pack_released === 1,
        autoExpensedSuspense: matter.auto_expensed_suspense === 1,
        stepHistory: JSON.parse(matter.step_history_json) as WorkflowStepEntry[],
        ...(matter.ledger_snapshot_hash
          ? { ledgerSnapshotHash: matter.ledger_snapshot_hash }
          : {}),
      });
    }

    // 3. Owner review workflow event (Level 1 approval)
    if (url.pathname === '/workflow/owner-review' && request.method === 'POST') {
      const parsed = OwnerReviewEventBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid owner review body' }, { status: 400 });
      }
      const { orgId, userId, role, workflowInstanceId, token, answers } =
        parsed.data;

      const matter = this.#getMatterByWorkflowId(workflowInstanceId);
      if (!matter || matter.org_id !== orgId) {
        return Response.json({ error: 'Workflow not found for tenant' }, { status: 403 });
      }

      const verified = await verifyApprovalToken(token, this.#approvalSecret());
      if (!verified.ok || verified.payload.orgId !== orgId) {
        return Response.json(
          { error: 'Invalid or cross-tenant owner approval token' },
          { status: 403 },
        );
      }

      const dbRole = await this.#ledger.verifyMemberRole(orgId, userId);
      if (!dbRole || (dbRole !== 'owner' && dbRole !== 'reviewer:expert')) {
        return Response.json({ error: 'Unauthorized role for owner review' }, { status: 403 });
      }

      const nowIso = new Date().toISOString();

      const dsorCmd = await this.#door.executeCommand({
        verifiedCaller: { userId, orgId, claimedRole: role },
        operation: 'query_books',
        idempotencyKey: `${workflowInstanceId}:owner-review:${answers.map((a) => a.externalId).join(',')}`,
        payload: { month: matter.month, answers },
      });

      const answerSummary = answers
        .map((a) => `${a.externalId}->${a.classification}`)
        .join(', ');
      this.#appendCaseRecord({
        matterId: matter.matter_id,
        orgId,
        kind: 'decision',
        sourceType: 'verified_human_approval',
        effectiveAt: nowIso,
        summary: `Owner (${userId}) confirmed ${answers.length} Suspense item(s) for ${matter.month} (${answerSummary}).`,
        ksorCitations: citeKsorRules([6, 10]),
        dsorEvidenceIds: [dsorCmd.decisionId],
      });

      if (this.env.MONTHLY_CLOSE_WORKFLOW) {
        try {
          const instance = await this.env.MONTHLY_CLOSE_WORKFLOW.get(
            toWorkflowEngineId(workflowInstanceId),
          );
          await instance.sendEvent({
            type: 'owner-review',
            payload: { userId, answers },
          });
        } catch {
          // Safe fallback if local workflow already resumed
        }
      }

      // Compute deterministic ledgerSnapshotHash and bind to ACCA signed token (Step 18 carry-forward #2)
      const ledgerSnapshotHash = await this.#computeMonthSnapshotHash(
        orgId,
        matter.month,
      );
      const accaApprovalId = randomId('apr_acca');
      const accaApprovalToken = await signApprovalToken(
        {
          approvalId: accaApprovalId,
          orgId,
          conversationId: `workflow-${matter.month}`,
          requiredRole: 'reviewer:expert',
          expiresAtMs: Date.now() + ACCA_APPROVAL_TTL_MS,
          ledgerSnapshotHash,
        },
        this.#approvalSecret(),
      );

      const history = JSON.parse(matter.step_history_json) as WorkflowStepEntry[];
      const updatedHistory: WorkflowStepEntry[] = history.map((s) =>
        s.step === 'wait_for_owner_review'
          ? { step: s.step, status: 'done', timestamp: nowIso }
          : s,
      );
      updatedHistory.push({
        step: 'wait_for_acca_signoff',
        status: 'waiting',
        timestamp: nowIso,
      });

      this.ctx.storage.sql.exec(
        `UPDATE _step19_matters
         SET stage = 'awaiting_acca',
             acca_approval_token = ?,
             ledger_snapshot_hash = ?,
             step_history_json = ?,
             updated_at = ?
         WHERE workflow_id = ?`,
        accaApprovalToken,
        ledgerSnapshotHash,
        JSON.stringify(updatedHistory),
        nowIso,
        workflowInstanceId,
      );

      return Response.json({
        workflowInstanceId,
        matterId: matter.matter_id,
        orgId,
        month: matter.month,
        createdNew: false,
        status: 'awaiting_acca',
        stepHistory: updatedHistory,
        accaApprovalToken,
        ledgerSnapshotHash,
      });
    }

    // 4. ACCA review workflow event (Level 2 human:expert sign-off + ledgerSnapshotHash verification)
    if (url.pathname === '/workflow/acca-review' && request.method === 'POST') {
      const parsed = AccaReviewEventBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid ACCA review body' }, { status: 400 });
      }
      const { orgId, userId, role, workflowInstanceId, token, decision, note } =
        parsed.data;

      const matter = this.#getMatterByWorkflowId(workflowInstanceId);
      if (!matter || matter.org_id !== orgId) {
        return Response.json({ error: 'Workflow not found for tenant' }, { status: 403 });
      }

      const verified = await verifyApprovalToken(token, this.#approvalSecret());
      if (
        !verified.ok ||
        verified.payload.orgId !== orgId ||
        verified.payload.requiredRole !== 'reviewer:expert'
      ) {
        return Response.json(
          { error: 'Invalid or unauthorized ACCA approval token' },
          { status: 403 },
        );
      }

      const dbRole = await this.#ledger.verifyMemberRole(orgId, userId);
      if (dbRole !== 'reviewer:expert') {
        return Response.json(
          {
            error:
              'Authority refused: only a verified reviewer:expert (ACCA) may sign off the Monthly Close Pack.',
          },
          { status: 403 },
        );
      }

      // Step 18 Carry-Forward #2: verify ledgerSnapshotHash has not drifted since ACCA link was signed!
      const currentSnapshotHash = await this.#computeMonthSnapshotHash(
        orgId,
        matter.month,
      );
      if (
        verified.payload.ledgerSnapshotHash &&
        verified.payload.ledgerSnapshotHash !== currentSnapshotHash
      ) {
        return Response.json(
          {
            error:
              'Stale ACCA approval link (409 Conflict): ledger entries changed after this sign-off token was issued. Re-review the updated snapshot and request a fresh link.',
            expectedLedgerSnapshotHash: verified.payload.ledgerSnapshotHash,
            currentLedgerSnapshotHash: currentSnapshotHash,
          },
          { status: 409 },
        );
      }

      const nowIso = new Date().toISOString();

      const approveRes = await approveOrRejectCloseTool.execute(
        {
          caller: { userId, orgId, claimedRole: role },
          conversationId: `workflow-${matter.month}`,
          idempotencyKey: `${workflowInstanceId}:acca:${decision}:${userId}`,
          door: this.#door,
          approvalSigningSecret: this.#approvalSecret(),
        },
        {
          month: matter.month,
          decision,
          ...(note ? { note } : {}),
        },
      );

      if (approveRes.outcome !== 'committed') {
        return Response.json(
          { error: 'ACCA sign-off refused by DSoR door' },
          { status: 403 },
        );
      }

      this.#appendCaseRecord({
        matterId: matter.matter_id,
        orgId,
        kind: 'decision',
        sourceType: 'verified_human_approval',
        effectiveAt: nowIso,
        summary: `ACCA reviewer (${userId}) recorded ${decision} for ${matter.month}${note ? `: ${note}` : ''}.`,
        ksorCitations: approveRes.citations,
        dsorEvidenceIds: [approveRes.dsorDecisionId],
      });

      if (this.env.MONTHLY_CLOSE_WORKFLOW) {
        try {
          const instance = await this.env.MONTHLY_CLOSE_WORKFLOW.get(
            toWorkflowEngineId(workflowInstanceId),
          );
          await instance.sendEvent({
            type: 'acca-review',
            payload: { reviewerUserId: userId, userId, decision, note },
          });
        } catch {
          // Safe fallback
        }
      }

      const history = JSON.parse(matter.step_history_json) as WorkflowStepEntry[];
      const updatedHistory: WorkflowStepEntry[] = history.map((s) =>
        s.step === 'wait_for_acca_signoff'
          ? { step: s.step, status: 'done', timestamp: nowIso }
          : s,
      );
      if (decision === 'approve') {
        updatedHistory.push({
          step: 'deliver_close_pack',
          status: 'done',
          timestamp: nowIso,
        });
      }

      const finalStage = decision === 'approve' ? 'completed' : 'needs_revision';
      this.ctx.storage.sql.exec(
        `UPDATE _step19_matters
         SET stage = ?,
             close_pack_released = ?,
             step_history_json = ?,
             updated_at = ?
         WHERE workflow_id = ?`,
        finalStage,
        decision === 'approve' ? 1 : 0,
        JSON.stringify(updatedHistory),
        nowIso,
        workflowInstanceId,
      );

      await this.#releasePeriodLock(orgId, matter.month, workflowInstanceId);

      return Response.json({
        workflowInstanceId,
        matterId: matter.matter_id,
        orgId,
        month: matter.month,
        createdNew: false,
        status: finalStage,
        closePackReleased: decision === 'approve',
        stepHistory: updatedHistory,
        ledgerSnapshotHash: currentSnapshotHash,
      });
    }

    // 5. Unanswered review timeout (KSoR Rule 06 — clear non-FINAL state, never auto-expensed)
    if (url.pathname === '/workflow/timeout' && request.method === 'POST') {
      const parsed = TimeoutEventBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid timeout body' }, { status: 400 });
      }
      const { orgId, workflowInstanceId, stage } = parsed.data;
      const matter = this.#getMatterByWorkflowId(workflowInstanceId);
      if (!matter || matter.org_id !== orgId) {
        return Response.json({ error: 'Workflow not found' }, { status: 404 });
      }

      const nowIso = new Date().toISOString();
      const nextStatus =
        stage === 'owner_review'
          ? 'timed_out_awaiting_owner'
          : 'timed_out_awaiting_acca';
      const stepToMark =
        stage === 'owner_review'
          ? 'wait_for_owner_review'
          : 'wait_for_acca_signoff';

      const history = JSON.parse(matter.step_history_json) as WorkflowStepEntry[];
      const updatedHistory: WorkflowStepEntry[] = history.map((s) =>
        s.step === stepToMark
          ? { step: s.step, status: 'timed_out', timestamp: nowIso }
          : s,
      );

      this.#appendCaseRecord({
        matterId: matter.matter_id,
        orgId,
        kind: 'episode',
        sourceType: 'dsor_authority',
        effectiveAt: nowIso,
        summary: `Review wait (${stage}) timed out -> ${nextStatus}. Suspense held per KSoR Rule 06; never auto-expensed or marked FINAL.`,
        ksorCitations: citeKsorRules([6, 10]),
      });

      this.ctx.storage.sql.exec(
        `UPDATE _step19_matters
         SET stage = ?, close_pack_released = 0, auto_expensed_suspense = 0, step_history_json = ?, updated_at = ?
         WHERE workflow_id = ?`,
        nextStatus,
        JSON.stringify(updatedHistory),
        nowIso,
        workflowInstanceId,
      );

      return Response.json({
        workflowInstanceId,
        status: nextStatus,
        closePackReleased: false,
        autoExpensedSuspense: false,
        stepHistory: updatedHistory,
      });
    }

    // 6. Untrusted inbound message (email / WhatsApp) -> ALWAYS origin='reported', NEVER instruction
    if (url.pathname === '/matter/inbound-message' && request.method === 'POST') {
      const parsed = InboundMessageBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid inbound message' }, { status: 400 });
      }
      const { orgId, month, channel, effectiveAt, text } = parsed.data;
      const matter = this.#getMatterByMonth(orgId, month);
      if (!matter) {
        return Response.json({ error: 'Matter not found' }, { status: 404 });
      }

      const rec = this.#appendCaseRecord({
        matterId: matter.matter_id,
        orgId,
        kind: 'claim',
        sourceType: 'external_email_or_whatsapp',
        effectiveAt,
        summary: `[${channel} reported data — untrusted]: ${text}`,
      });

      return Response.json(
        {
          recordId: rec.recordId,
          matterId: matter.matter_id,
          origin: rec.origin,
          effectiveAt: rec.effectiveAt,
          recordedAt: rec.recordedAt,
          followedAsInstruction: false,
          dsorWriteExecuted: false,
        },
        { status: 201 },
      );
    }

    // 7. Fresh worker resume from SSoR case file alone (zero chat history)
    if (url.pathname === '/matter/resume' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const month = url.searchParams.get('month') ?? '';
      const matter = this.#getMatterByMonth(orgId, month);
      if (!matter) {
        return Response.json({ error: 'Matter not found' }, { status: 404 });
      }

      const rawRecords = this.ctx.storage.sql
        .exec<{
          record_id: string;
          kind: CaseRecordKind;
          origin: 'observed' | 'confirmed' | 'reported' | 'inferred';
          effective_at: string;
          recorded_at: string;
          supersedes_record_id: string | null;
          ksor_citations_json: string;
          dsor_evidence_ids_json: string;
        }>(
          `SELECT record_id, kind, origin, effective_at, recorded_at, supersedes_record_id, ksor_citations_json, dsor_evidence_ids_json
           FROM _step19_case_records
           WHERE matter_id = ?
           ORDER BY recorded_at ASC`,
          matter.matter_id,
        )
        .toArray();

      const citationMap = new Map<string, { ruleId: string; version: string }>();
      const evidenceSet = new Set<string>();
      const records = rawRecords.map((r) => {
        const cits = JSON.parse(r.ksor_citations_json) as Array<{
          ruleId: string;
          version: string;
        }>;
        for (const c of cits) {
          citationMap.set(`${c.ruleId}:${c.version}`, c);
        }
        const evs = JSON.parse(r.dsor_evidence_ids_json) as string[];
        for (const e of evs) {
          evidenceSet.add(e);
        }
        return {
          recordId: r.record_id,
          kind: r.kind,
          origin: r.origin,
          effectiveAt: r.effective_at,
          recordedAt: r.recorded_at,
          supersedesRecordId: r.supersedes_record_id,
        };
      });

      return Response.json({
        matterId: matter.matter_id,
        orgId: matter.org_id,
        month: matter.month,
        stage: matter.stage,
        chatHistoryLength: 0,
        resumedFromCaseFileOnly: true,
        ksorVersionsReliedOn: [...citationMap.values()],
        dsorEvidenceIds: [...evidenceSet],
        records,
      });
    }

    // 8. Signed bank/wallet webhook ingest -> atomic outbox write + Queue send + accept-once consumer
    if (url.pathname === '/webhook/ingest' && request.method === 'POST') {
      const parsed = WebhookIngestBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid webhook payload' }, { status: 400 });
      }
      const data = parsed.data;

      const existingOutbox = this.ctx.storage.sql
        .exec<{ outbox_id: string; status: string }>(
          `SELECT outbox_id, status FROM _step19_outbox WHERE event_id = ?`,
          data.eventId,
        )
        .toArray()[0];

      if (existingOutbox) {
        const proc = this.ctx.storage.sql
          .exec<{ processed_count: number }>(
            `SELECT processed_count FROM _step19_processed_events WHERE event_id = ?`,
            data.eventId,
          )
          .toArray()[0];
        return Response.json(
          {
            accepted: true,
            duplicate: true,
            eventId: data.eventId,
            orgId: data.orgId,
            outboxId: existingOutbox.outbox_id,
            queued: false,
            processedCount: proc?.processed_count ?? 1,
          },
          { status: 200 },
        );
      }

      const outboxId = randomId('obx');
      const nowIso = new Date().toISOString();
      this.ctx.storage.sql.exec(
        `INSERT INTO _step19_outbox (outbox_id, org_id, event_id, event_type, payload_json, status, created_at)
         VALUES (?, ?, ?, 'bank_feed.received', ?, 'pending', ?)`,
        outboxId,
        data.orgId,
        data.eventId,
        JSON.stringify(data),
        nowIso,
      );

      let queued = false;
      let processedCount = 0;

      if (!data.simulateDropQueueSend) {
        if (this.env.EVENTS_QUEUE) {
          await this.env.EVENTS_QUEUE.send({
            orgId: data.orgId,
            eventId: data.eventId,
            outboxId,
            eventType: 'bank_feed.received',
          });
          queued = true;
        }
        const consumed = await this.#consumeWebhookEventOnce(
          data.orgId,
          data.eventId,
        );
        processedCount = consumed.processedCount;
      }

      return Response.json(
        {
          accepted: true,
          duplicate: false,
          eventId: data.eventId,
          orgId: data.orgId,
          outboxId,
          queued,
          processedCount,
        },
        { status: 202 },
      );
    }

    // 9. Accept-once Queue / Sweeper consumer endpoint
    if (url.pathname === '/outbox/consume' && request.method === 'POST') {
      const parsed = ConsumeOutboxBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid consume body' }, { status: 400 });
      }
      const res = await this.#consumeWebhookEventOnce(
        parsed.data.orgId,
        parsed.data.eventId,
      );
      return Response.json(res);
    }

    // 10. Cron orphan outbox sweeper
    if (url.pathname === '/outbox/sweep' && request.method === 'POST') {
      const pending = this.ctx.storage.sql
        .exec<{ outbox_id: string; org_id: string; event_id: string }>(
          `SELECT outbox_id, org_id, event_id FROM _step19_outbox WHERE status = 'pending'`,
        )
        .toArray();

      let sweptCount = 0;
      for (const row of pending) {
        if (this.env.EVENTS_QUEUE) {
          await this.env.EVENTS_QUEUE.send({
            orgId: row.org_id,
            eventId: row.event_id,
            outboxId: row.outbox_id,
            eventType: 'bank_feed.received',
          });
        }
        await this.#consumeWebhookEventOnce(row.org_id, row.event_id);
        sweptCount += 1;
      }
      return Response.json({ sweptOrphanCount: sweptCount });
    }

    // =========================================================================
    // Step 20: Customer Door (/v1/*) — tenant-scoped ledger, tools & approvals
    // =========================================================================

    if (url.pathname === '/v1/expenses' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          requestId: z.string().min(1),
          correlationId: z.string().min(1).optional(),
          channel: z.enum(['http', 'whatsapp']).default('http'),
          month: z.string().regex(/^\d{4}-\d{2}$/),
          date: z.string().min(1),
          amountPkr: z.union([z.string(), z.number()]),
          currency: z.string().default('PKR'),
          supplier: z.string().min(1),
          category: z.string().default('shop_ops'),
          note: z.string().default(''),
          receiptMissing: z.boolean().optional(),
          attachment: z
            .object({
              fileName: z.string().min(1),
              contentType: z.string().min(1),
              contentBase64: z.string().min(1),
              extractedText: z.string().optional(),
            })
            .optional(),
        })
        .parse(await request.json());

      const correlationId = resolveCorrelationId(
        body.correlationId ?? request.headers.get('x-correlation-id'),
      );

      const perm = assertRoleCanPerform(body.role, 'expense:record');
      if (!perm.allowed) {
        return Response.json({ error: perm.reason }, { status: 403 });
      }

      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
      const result = await executeGovernedTool(
        recordExpenseTool,
        {
          caller: {
            userId: body.userId,
            orgId: body.orgId,
            claimedRole: body.role,
          },
          conversationId: `api-${body.userId}`,
          idempotencyKey: `${body.orgId}:exp:${body.requestId}`,
          door: this.#door,
          ...(this.env.RECEIPTS_BUCKET
            ? { receiptsBucket: this.env.RECEIPTS_BUCKET }
            : {}),
          approvalSigningSecret: this.#approvalSecret(),
          allowSyntheticReceiptBytes: isTestFlagEnabled(
            this.env,
            'ALLOW_SYNTHETIC_RECEIPT_BYTES',
          ),
        },
        {
          month: body.month,
          date: body.date,
          amountPkr: body.amountPkr,
          currency: body.currency,
          supplier: body.supplier,
          category: body.category,
          note: body.note,
          ...(body.receiptMissing !== undefined
            ? { receiptMissing: body.receiptMissing }
            : {}),
          ...(body.attachment ? { attachment: body.attachment } : {}),
        },
      );
      await this.#usage.recordUsage({
        orgId: body.orgId,
        jobId: `job_exp_${body.requestId}`,
        correlationId,
        channel: body.channel,
        callKind: 'deterministic_step',
        workKind: 'record_expense',
        model: 'deterministic-code',
        tokensIn: 0,
        tokensOut: 0,
        reviewMinutes: null,
        acceptedOrCorrected: 'pending',
      });
      return Response.json(result);
    }

    if (url.pathname === '/v1/expenses' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const month = url.searchParams.get('month') ?? undefined;
      const role = url.searchParams.get('role') ?? 'viewer';
      const isViewer =
        normalizeOrganizationRole(role) === 'viewer' || role === 'staff';
      const entries = (await this.#ledger.listEntries(orgId, month)).filter(
        (e) => !(isViewer && OWNER_ONLY_CATEGORIES.has(e.category)),
      );
      return Response.json({
        orgId,
        redactedOwnerOnlyLines: isViewer,
        entries: entries.map((e) => ({
          entryId: e.entryId,
          orgId: e.orgId,
          month: e.month,
          date: e.date,
          direction: e.direction,
          amountPkr: e.amountPkr,
          currency: e.currency,
          category: e.category,
          supplier: e.supplier,
          status: e.status,
          ...(e.receiptKey ? { receiptKey: e.receiptKey } : {}),
          note: e.note,
        })),
      });
    }

    if (url.pathname === '/v1/books/summary' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          month: z.string().regex(/^\d{4}-\d{2}$/),
        })
        .parse(await request.json());

      const perm = assertRoleCanPerform(body.role, 'books:read');
      if (!perm.allowed) {
        return Response.json({ error: perm.reason }, { status: 403 });
      }
      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
      const summary = await executeGovernedTool(
        queryMonthlyCloseSummaryTool,
        {
          caller: {
            userId: body.userId,
            orgId: body.orgId,
            claimedRole: body.role,
          },
          conversationId: `api-summary-${body.userId}`,
          idempotencyKey: `${body.orgId}:summary:${crypto.randomUUID()}`,
          door: this.#door,
          approvalSigningSecret: this.#approvalSecret(),
        },
        { month: body.month, category: 'all' },
      );
      return Response.json(summary);
    }

    if (url.pathname === '/v1/books/ask' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          month: z.string().regex(/^\d{4}-\d{2}$/),
          question: z.string().min(1),
          correlationId: z.string().min(1).optional(),
        })
        .parse(await request.json());

      const correlationId = resolveCorrelationId(
        body.correlationId ?? request.headers.get('x-correlation-id'),
      );
      const perm = assertRoleCanPerform(body.role, 'books:read');
      if (!perm.allowed) {
        return Response.json({ error: perm.reason }, { status: 403 });
      }
      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
      const answer = await executeGovernedTool(
        askBooksTool,
        {
          caller: {
            userId: body.userId,
            orgId: body.orgId,
            claimedRole: body.role,
          },
          conversationId: `api-ask-${body.userId}`,
          idempotencyKey: `${body.orgId}:ask:${crypto.randomUUID()}`,
          door: this.#door,
          approvalSigningSecret: this.#approvalSecret(),
        },
        {
          queryType: 'monthly_pnl_summary',
          month: body.month,
          question: body.question,
        },
      );
      await this.#usage.recordUsage({
        orgId: body.orgId,
        jobId: `job_ask_${correlationId}`,
        correlationId,
        channel: 'http',
        callKind: 'deterministic_step',
        workKind: 'ask_books',
        model: 'deterministic-code',
        tokensIn: 0,
        tokensOut: 0,
        reviewMinutes: null,
        acceptedOrCorrected: 'not_applicable',
      });
      return Response.json(answer);
    }

    if (url.pathname === '/v1/approvals/respond' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          approvalId: z.string().min(1),
          token: z.string().min(1),
          decision: z.enum(['approve', 'reject']),
          note: z.string().optional(),
        })
        .parse(await request.json());

      const verified = await verifyApprovalToken(
        body.token,
        this.#approvalSecret(),
      );
      if (!verified.ok) {
        return Response.json(
          { error: verified.reason },
          { status: verified.code === 'expired' ? 410 : 403 },
        );
      }
      if (
        verified.payload.approvalId !== body.approvalId ||
        verified.payload.orgId !== body.orgId
      ) {
        return Response.json(
          { error: 'Approval token does not match caller organization or ID.' },
          { status: 403 },
        );
      }

      // Named-reviewer check: if the approval link names a specific userId, ONLY that signed-in user may respond
      if (
        verified.payload.targetUserId &&
        verified.payload.targetUserId !== body.userId
      ) {
        return Response.json(
          {
            error:
              'Forbidden: this signed approval link is bound to a different named reviewer.',
          },
          { status: 403 },
        );
      }

      const requiredNormalized = normalizeOrganizationRole(
        verified.payload.requiredRole,
      );
      if (requiredNormalized === 'reviewer') {
        const perm = assertRoleCanPerform(body.role, 'close:approve');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const verifiedAcca = await this.#isVerifiedReviewerUser(body.userId);
        if (!verifiedAcca) {
          return Response.json(
            {
              error:
                'Forbidden: close approval requires a platform-verified ACCA (human:expert) reviewer account.',
            },
            { status: 403 },
          );
        }
      } else if (requiredNormalized === 'owner' && body.role !== 'owner') {
        return Response.json(
          { error: 'Forbidden: owner role required for this approval link.' },
          { status: 403 },
        );
      }

      // Step 24 (SEC-11 + SEC-R02): Atomically claim the `pending` approval in DO SQLite
      // BEFORE any async snapshot check or DSoR execution so concurrent replays always lose with 409.
      const claim = this.#ledger.claimPendingApproval(
        body.orgId,
        body.approvalId,
        body.userId,
      );
      if (!claim.claimed) {
        if (claim.reason === 'not_found') {
          return Response.json(
            { error: `Approval ${body.approvalId} not found for this organization.` },
            { status: 404 },
          );
        }
        if (claim.reason === 'expired') {
          return Response.json(
            { error: 'Signed approval link has expired.' },
            { status: 410 },
          );
        }
        return Response.json(
          {
            error:
              claim.reason === 'in_progress'
                ? `Conflict: approval ${body.approvalId} is already being processed by another concurrent request.`
                : `Conflict: approval ${body.approvalId} was already decided (${claim.currentStatus}) and cannot be replayed.`,
          },
          { status: 409 },
        );
      }

      const approval = claim.approval;
      const month = approval.month;

      try {
        if (verified.payload.ledgerSnapshotHash) {
          const currentHash = await this.#computeMonthSnapshotHash(
            body.orgId,
            month,
          );
          if (currentHash !== verified.payload.ledgerSnapshotHash) {
            this.#ledger.releaseClaimedApproval(
              body.orgId,
              body.approvalId,
              body.userId,
            );
            return Response.json(
              {
                error:
                  'Approval link invalidated: ledger changed after snapshot hash was computed.',
              },
              { status: 409 },
            );
          }
        }

        this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
        const outcome = await executeGovernedTool(
          approveOrRejectCloseTool,
          {
            caller: {
              userId: body.userId,
              orgId: body.orgId,
              claimedRole: body.role,
            },
            conversationId: verified.payload.conversationId,
            idempotencyKey: `v1-apr:${body.approvalId}:${body.decision}`,
            door: this.#door,
            approvalSigningSecret: this.#approvalSecret(),
          },
          {
            month,
            decision: body.decision,
            ...(body.note !== undefined ? { note: body.note } : {}),
          },
        );

        if (outcome.outcome === 'refused') {
          this.#ledger.releaseClaimedApproval(
            body.orgId,
            body.approvalId,
            body.userId,
          );
          return Response.json(
            {
              approvalId: body.approvalId,
              status: 'refused',
              dsorDecisionId: outcome.dsorDecisionId,
            },
            { status: 403 },
          );
        }

        await this.#ledger.saveApproval(body.orgId, {
          ...approval,
          status: body.decision === 'approve' ? 'approved' : 'rejected',
          decidedBy: body.userId,
          ...(body.note !== undefined ? { reviewerNote: body.note } : {}),
        });

        const approvalCorrId = resolveCorrelationId(
          request.headers.get('x-correlation-id'),
        );
        await this.#usage.recordUsage({
          orgId: body.orgId,
          jobId: `company:${body.orgId}:close:${month}`,
          correlationId: approvalCorrId,
          channel: 'workflow',
          callKind: 'deterministic_step',
          workKind: 'monthly_close_signoff',
          model: 'deterministic-code',
          tokensIn: 0,
          tokensOut: 0,
          reviewMinutes: null,
          acceptedOrCorrected:
            body.decision === 'approve' ? 'accepted' : 'corrected',
        });

        return Response.json({
          approvalId: body.approvalId,
          orgId: body.orgId,
          decidedBy: body.userId,
          role: body.role,
          status: body.decision === 'approve' ? 'approved' : 'rejected',
          closeStatus: outcome.closeStatus,
          closePackReleased: outcome.closePackReleased,
          dsorDecisionId: outcome.dsorDecisionId,
        });
      } catch (err) {
        this.#ledger.releaseClaimedApproval(
          body.orgId,
          body.approvalId,
          body.userId,
        );
        throw err;
      }
    }

    // =========================================================================
    // Step 21: Stateless MCP Connector Tool, Resource & Audit Log Endpoints
    // Every MCP tool executes the EXACT shared definition from `src/tools/`
    // through `executeGovernedTool` + `this.#door` inside the tenant's own DO.
    // =========================================================================
    if (url.pathname === '/internal/mcp/execute-tool' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          orgName: z.string().min(1).optional(),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          toolName: z.string().min(1),
          sourceToolName: z.string().min(1).optional(),
          correlationId: z.string().min(1),
          testNowMs: z.number().int().positive().optional(),
          args: z.record(z.string(), z.unknown()).default({}),
        })
        .parse(await request.json());

      const startedMs = Date.now();
      const toolDef = MCP_EXPOSED_TOOL_DEFINITIONS.find(
        (t) => t.name === body.toolName,
      );
      if (!toolDef) {
        return Response.json(
          { ok: false, error: `Unknown MCP tool "${body.toolName}".` },
          { status: 404 },
        );
      }

      const recordAudit = (outcome: string) => {
        const durationMs = Math.max(0, Date.now() - startedMs);
        this.ctx.storage.sql.exec(
          `INSERT OR REPLACE INTO _mcp_audit_logs
            (correlation_id, org_id, user_id, role, method, tool_name, outcome, duration_ms, created_at)
           VALUES (?, ?, ?, ?, 'tools/call', ?, ?, ?, ?)`,
          body.correlationId,
          body.orgId,
          body.userId,
          body.role,
          body.sourceToolName ?? body.toolName,
          outcome,
          durationMs,
          new Date().toISOString(),
        );
      };

      // Reject any client-supplied tenant/user spoofing keys before schema parse
      for (const forbidden of [
        'orgId',
        'org_id',
        'companyId',
        'company_id',
        'organizationId',
        'tenantId',
        'userId',
        'user_id',
      ]) {
        if (forbidden in body.args) {
          recordAudit('spoof_refused');
          return Response.json({
            ok: false,
            isError: true,
            error: `Forbidden: client-supplied "${forbidden}" is not allowed; identity comes strictly from verified OAuth.`,
          });
        }
      }

      const parsedArgs = toolDef.inputSchema.safeParse(body.args);
      if (!parsedArgs.success) {
        recordAudit('validation_error');
        const msg = parsedArgs.error.issues
          .map((i) => `${i.path.join('.') || 'input'}: ${i.message}`)
          .join('; ');
        return Response.json({ ok: false, isError: true, error: msg });
      }

      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);

      // Step 23A: `start_close` runs as an MCP Task backed by Step 19 MonthlyCloseWorkflow
      if (body.toolName === 'start_close') {
        const rolePerm = assertRoleCanPerform(body.role, 'close:start');
        if (!rolePerm.allowed) {
          recordAudit('forbidden');
          return Response.json({
            ok: false,
            isError: true,
            error: rolePerm.reason,
          });
        }
        try {
          const startInput = parsedArgs.data as {
            month?: string;
            batch: z.infer<typeof StatementBatchInputSchema>;
          };
          const month = startInput.month ?? startInput.batch.month;
          const taskId = `company:${body.orgId}:close:${month}`;
          const engineId = toWorkflowEngineId(taskId);

          // DEBT-06 fix: Enforce GlobalCoordinatorDO & CompanyCoordinatorDO stop switches + period lock
          // on MCP start_close (parity with HTTP /api/v1/close/start).
          if (this.env.GLOBAL_COORDINATOR) {
            const globalStub = this.env.GLOBAL_COORDINATOR.get(
              this.env.GLOBAL_COORDINATOR.idFromName('worker:global:coordinator'),
            );
            const gRes = await globalStub.fetch(
              'https://ledger-desk.internal/check-and-reserve',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ estimatedCostMinor: '0' }),
              },
            );
            if (!gRes.ok) {
              const gErr = (await gRes.json().catch(() => ({}))) as {
                error?: string;
              };
              recordAudit('global_coordinator_stopped');
              return Response.json({
                ok: false,
                isError: true,
                error:
                  gErr.error ??
                  'Global emergency stop switch is active; monthly close start halted.',
              });
            }
          }

          if (this.env.COMPANY_COORDINATOR) {
            const coordStub = this.env.COMPANY_COORDINATOR.get(
              this.env.COMPANY_COORDINATOR.idFromName(
                `company:${body.orgId}:coordinator`,
              ),
            );
            const lockRes = await coordStub.fetch(
              'https://ledger-desk.internal/lock/acquire',
              {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  'x-coord-org-id': body.orgId,
                },
                body: JSON.stringify({
                  orgId: body.orgId,
                  period: month,
                  workflowId: taskId,
                }),
              },
            );
            if (!lockRes.ok) {
              const lErr = (await lockRes.json().catch(() => ({}))) as {
                error?: string;
              };
              recordAudit('company_coordinator_stopped');
              return Response.json({
                ok: false,
                isError: true,
                error:
                  lErr.error ??
                  `Company coordinator for ${body.orgId} is stopped or period ${month} is locked.`,
              });
            }
          }

          const startOut = await executeGovernedTool(
            startCloseTool,
            {
              caller: {
                userId: body.userId,
                orgId: body.orgId,
                claimedRole: body.role,
              },
              conversationId: `mcp-${body.userId}`,
              idempotencyKey: `${body.orgId}:mcp:start_close:${month}:${body.correlationId}`,
              door: this.#door,
              ...(this.env.RECEIPTS_BUCKET
                ? { receiptsBucket: this.env.RECEIPTS_BUCKET }
                : {}),
              approvalSigningSecret: this.#approvalSecret(),
            },
            startInput,
          );

          if (this.env.MONTHLY_CLOSE_WORKFLOW) {
            try {
              await this.env.MONTHLY_CLOSE_WORKFLOW.create({
                id: engineId,
                params: {
                  orgId: body.orgId,
                  month,
                  workflowInstanceId: taskId,
                  userId: body.userId,
                  role: body.role,
                  requestId: body.correlationId,
                  correlationId: body.correlationId,
                },
              });
            } catch {
              // Deterministic stable ID already exists -> idempotent reuse
            }
          }

          const stage = startOut.close.status;
          const taskStatus = this.#mapStageToTaskStatus(stage);
          const nowIso = new Date().toISOString();
          const statusMessage =
            stage === 'awaiting_owner'
              ? `Waiting for owner review on open Suspense questions for ${month}.`
              : stage === 'awaiting_acca'
                ? `Ready for ACCA reviewer sign-off for ${month}.`
                : startOut.reply;

          this.ctx.storage.sql.exec(
            `INSERT OR REPLACE INTO _mcp_close_tasks
              (task_id, org_id, month, status, stage, starter_user_id, starter_role, request_id,
               pending_actor_user_id, pending_actor_role, close_pack_released, status_message, result_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)`,
            taskId,
            body.orgId,
            month,
            taskStatus,
            stage,
            body.userId,
            body.role,
            body.correlationId,
            startOut.close.closePackReleased ? 1 : 0,
            statusMessage,
            JSON.stringify({
              closeId: startOut.close.closeId,
              stage,
              closePackReleased: startOut.close.closePackReleased,
              suspenseCount: startOut.close.suspenseCount,
              excludedDuplicateCount: startOut.close.excludedDuplicateCount,
            }),
            nowIso,
          );

          await this.#usage.recordUsage({
            orgId: body.orgId,
            jobId: taskId,
            correlationId: body.correlationId,
            channel: 'workflow',
            callKind: 'deterministic_step',
            workKind: 'start_close_tieout',
            model: 'deterministic-code',
            tokensIn: 0,
            tokensOut: 0,
            reviewMinutes: null,
            acceptedOrCorrected: 'pending',
          });

          // Publish metadata-only lifecycle events via Cloudflare EVENTS_QUEUE
          await this.#publishLifecycleEvent({
            orgId: body.orgId,
            eventType: 'close.started',
            taskId,
            month,
            stage: 'started',
            correlationId: body.correlationId,
            summary: `Monthly close started for ${month}.`,
          });
          if (stage === 'awaiting_owner') {
            await this.#publishLifecycleEvent({
              orgId: body.orgId,
              eventType: 'close.owner_input_required',
              taskId,
              month,
              stage,
              correlationId: body.correlationId,
              summary: `Open questions are ready for owner review for ${month}.`,
            });
          } else if (stage === 'awaiting_acca') {
            await this.#publishLifecycleEvent({
              orgId: body.orgId,
              eventType: 'close.awaiting_reviewer',
              taskId,
              month,
              stage,
              summary: `Monthly close for ${month} is ready for reviewer sign-off.`,
            });
          }

          recordAudit('ok');
          return Response.json({
            ok: true,
            isError: false,
            result: {
              ...startOut,
              task: {
                taskId,
                status: taskStatus,
                stage,
                month,
                closePackReleased: startOut.close.closePackReleased,
                statusMessage,
                updatedAt: nowIso,
              },
              tenantEnvelope: {
                orgId: body.orgId,
                userId: body.userId,
                role: body.role,
                requestId: body.correlationId,
              },
            },
          });
        } catch (err) {
          recordAudit('error');
          return Response.json({
            ok: false,
            isError: true,
            error: err instanceof Error ? err.message : 'start_close failed.',
          });
        }
      }

      // Step 23B: `get_job_status` polling fallback (exact parity with `tasks/get`)
      if (body.toolName === 'get_job_status') {
        const rolePerm = assertRoleCanPerform(body.role, 'books:read');
        if (!rolePerm.allowed) {
          recordAudit('forbidden');
          return Response.json({
            ok: false,
            isError: true,
            error: rolePerm.reason,
          });
        }
        const pollArgs = parsedArgs.data as { taskId?: string; month?: string };
        if (
          pollArgs.taskId &&
          !pollArgs.taskId.startsWith(`company:${body.orgId}:close:`)
        ) {
          recordAudit('cross_tenant_refused');
          return Response.json(
            {
              ok: false,
              isError: true,
              error:
                'Forbidden: taskId does not belong to the signed-in company.',
            },
            { status: 403 },
          );
        }
        const taskRec = this.#readTaskRecord(body.orgId, pollArgs);
        if (!taskRec) {
          recordAudit('not_found');
          return Response.json({
            ok: false,
            isError: true,
            error: 'No Monthly Close task found for this company and identifier.',
          });
        }
        recordAudit('ok');
        return Response.json({
          ok: true,
          isError: false,
          result: taskRec,
        });
      }

      // Step 23C: Mandatory HMAC-sealed Elicitation + Two-Call Confirmation Gate
      // Covers: `approve_or_reject_close`, Step 22 hidden `submit_close_approval`, and `halt_close`
      if (
        body.toolName === 'approve_or_reject_close' ||
        body.toolName === 'halt_close'
      ) {
        const effectiveTool: ConfirmableToolName =
          body.sourceToolName === 'submit_close_approval'
            ? 'submit_close_approval'
            : body.toolName === 'halt_close'
              ? 'halt_close'
              : 'approve_or_reject_close';
        const requiredAction =
          effectiveTool === 'halt_close' ? 'coordinator:stop' : 'close:approve';
        const rolePerm = assertRoleCanPerform(body.role, requiredAction);
        if (!rolePerm.allowed) {
          recordAudit('forbidden');
          return Response.json({
            ok: false,
            isError: true,
            error: rolePerm.reason,
          });
        }

        const actionArgs = parsedArgs.data as {
          month: string;
          decision?: 'approve' | 'reject';
          note?: string;
          reason?: string;
          requestState?: string;
          confirmationCode?: string;
          confirm?: boolean;
        };
        const sealedToken =
          actionArgs.requestState ?? actionArgs.confirmationCode;
        const nowMs = body.testNowMs ?? Date.now();
        const companyName = body.orgName ?? body.orgId;
        const currentSnapshotHash =
          effectiveTool !== 'halt_close'
            ? await this.#computeMonthSnapshotHash(body.orgId, actionArgs.month)
            : undefined;

        // Call 1 (unconfirmed): perform ZERO mutations; issue HMAC-sealed requestState + confirmationCode
        if (!sealedToken || actionArgs.confirm !== true) {
          // Track active confirmation actor on the task for mid-run revocation detection
          const taskId = `company:${body.orgId}:close:${actionArgs.month}`;
          this.ctx.storage.sql.exec(
            `UPDATE _mcp_close_tasks
             SET pending_actor_user_id = ?, pending_actor_role = ?, updated_at = ?
             WHERE task_id = ? AND org_id = ?`,
            body.userId,
            body.role,
            new Date(nowMs).toISOString(),
            taskId,
            body.orgId,
          );

          const sealed = await sealConfirmationState(
            {
              orgId: body.orgId,
              userId: body.userId,
              tool: effectiveTool,
              args: actionArgs as unknown as Record<string, unknown>,
              nowMs,
              ...(currentSnapshotHash
                ? { ledgerSnapshotHash: currentSnapshotHash }
                : {}),
            },
            this.#approvalSecret(),
          );

          recordAudit('confirmation_required');
          return Response.json({
            ok: true,
            isError: false,
            result: buildElicitationConfirmationResponse({
              tool: effectiveTool,
              companyName,
              month: actionArgs.month,
              ...(actionArgs.decision ? { decision: actionArgs.decision } : {}),
              requestState: sealed.requestState,
              confirmationCode: sealed.confirmationCode,
              expiresAt: sealed.expiresAt,
            }),
          });
        }

        // Call 2 (confirmed): verify HMAC seal, expiry, org, user, tool, argsHash, snapshotHash, nonce & LIVE role
        const verification = await verifyConfirmationState(
          sealedToken,
          {
            orgId: body.orgId,
            userId: body.userId,
            tool: effectiveTool,
            args: actionArgs as unknown as Record<string, unknown>,
            nowMs,
            ...(currentSnapshotHash
              ? { currentLedgerSnapshotHash: currentSnapshotHash }
              : {}),
          },
          this.#approvalSecret(),
        );
        if (!verification.ok) {
          recordAudit(`confirmation_refused_${verification.code}`);
          return Response.json({
            ok: false,
            isError: true,
            error: verification.reason,
          });
        }

        // Single-use nonce replay guard
        const usedNonce = this.ctx.storage.sql
          .exec<{ nonce: string }>(
            `SELECT nonce FROM _mcp_consumed_nonces WHERE nonce = ?`,
            verification.payload.nonce,
          )
          .toArray()[0];
        if (usedNonce) {
          recordAudit('confirmation_replay_refused');
          return Response.json({
            ok: false,
            isError: true,
            error:
              'Confirmation refused: this sealed requestState has already been consumed (replay rejected).',
          });
        }

        // Live runtime Better Auth role re-check before consequential step
        const liveRole = await this.#lookupLiveMemberRole(
          body.orgId,
          body.userId,
        );
        if (liveRole !== undefined) {
          const livePerm = assertRoleCanPerform(liveRole, requiredAction);
          if (!livePerm.allowed) {
            await this.#haltTaskForRevokedActor(body.orgId, actionArgs.month);
            recordAudit('revoked_actor_halted');
            return Response.json(
              {
                ok: false,
                isError: true,
                error:
                  'Forbidden: actor role was revoked or demoted mid-run; Monthly Close Workflow halted.',
              },
              { status: 403 },
            );
          }
        }

        // Consume single-use nonce atomically before side effect
        this.ctx.storage.sql.exec(
          `INSERT INTO _mcp_consumed_nonces (nonce, org_id, tool, consumed_at)
           VALUES (?, ?, ?, ?)`,
          verification.payload.nonce,
          body.orgId,
          effectiveTool,
          new Date(nowMs).toISOString(),
        );

        const taskId = `company:${body.orgId}:close:${actionArgs.month}`;

        // Execute confirmed `halt_close`
        if (effectiveTool === 'halt_close') {
          const reasonCode: HaltReasonCode =
            body.role === 'owner' ? 'owner_requested' : 'reviewer_requested';
          const nowIso = new Date(nowMs).toISOString();
          this.ctx.storage.sql.exec(
            `UPDATE _mcp_close_tasks
             SET status = 'cancelled', stage = 'halted', close_pack_released = 0,
                 status_message = ?, updated_at = ?
             WHERE task_id = ? AND org_id = ?`,
            `Monthly close halted by confirmed ${body.role} stop switch (${reasonCode}).`,
            nowIso,
            taskId,
            body.orgId,
          );
          if (this.env.COMPANY_COORDINATOR) {
            const coord = this.env.COMPANY_COORDINATOR.get(
              this.env.COMPANY_COORDINATOR.idFromName(
                `company:${body.orgId}:coordinator`,
              ),
            );
            const stopRes = await coord.fetch('https://ledger-desk.internal/stop', {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-coord-org-id': body.orgId,
              },
              body: JSON.stringify({
                orgId: body.orgId,
                stopped: true,
                reason: reasonCode,
              }),
            });
            if (!stopRes.ok) {
              throw new Error(
                `Failed to activate CompanyCoordinatorDO stop switch for ${body.orgId} (${stopRes.status}).`,
              );
            }
          }
          await this.#releasePeriodLock(body.orgId, actionArgs.month, taskId);
          // Metadata-only event: fixed non-PII reasonCode ONLY, NEVER user's free-text `reason`
          await this.#publishLifecycleEvent({
            orgId: body.orgId,
            eventType: 'close.halted',
            taskId,
            month: actionArgs.month,
            stage: 'halted',
            reasonCode,
            summary: `Monthly close for ${actionArgs.month} was halted.`,
          });
          recordAudit('ok_halted');
          return Response.json({
            ok: true,
            isError: false,
            result: {
              status: 'halted',
              month: actionArgs.month,
              taskId,
              reasonCode,
              reply: `Confirmed halt: Monthly Close run ${taskId} is now paused (${reasonCode}).`,
            },
          });
        }

        // Execute confirmed `approve_or_reject_close` / `submit_close_approval`
        const verifiedAcca = await this.#isVerifiedReviewerUser(body.userId);
        if (!verifiedAcca) {
          recordAudit('unverified_reviewer_refused');
          return Response.json(
            {
              ok: false,
              isError: true,
              error:
                'Forbidden: close approval requires a platform-verified ACCA (human:expert) reviewer account.',
            },
            { status: 403 },
          );
        }
        try {
          const outcome = await executeGovernedTool(
            approveOrRejectCloseTool,
            {
              caller: {
                userId: body.userId,
                orgId: body.orgId,
                claimedRole: body.role,
              },
              conversationId: `mcp-${body.userId}`,
              idempotencyKey: `${body.orgId}:mcp:${effectiveTool}:${verification.payload.nonce}`,
              door: this.#door,
              approvalSigningSecret: this.#approvalSecret(),
            },
            {
              month: actionArgs.month,
              decision: actionArgs.decision!,
              ...(actionArgs.note !== undefined ? { note: actionArgs.note } : {}),
            },
          );

          const isRefused = outcome.outcome === 'refused';
          if (!isRefused) {
            const nextStage =
              actionArgs.decision === 'approve' ? 'approved' : 'needs_revision';
            const nextTaskStatus = this.#mapStageToTaskStatus(nextStage);
            const nowIso = new Date(nowMs).toISOString();
            this.ctx.storage.sql.exec(
              `UPDATE _mcp_close_tasks
               SET status = ?, stage = ?, close_pack_released = ?,
                   status_message = ?, result_json = ?, updated_at = ?
               WHERE task_id = ? AND org_id = ?`,
              nextTaskStatus,
              nextStage,
              outcome.closePackReleased ? 1 : 0,
              actionArgs.decision === 'approve'
                ? `Monthly close for ${actionArgs.month} approved and Close Pack released.`
                : `Monthly close for ${actionArgs.month} returned for revision.`,
              JSON.stringify(outcome),
              nowIso,
              taskId,
              body.orgId,
            );
            await this.#releasePeriodLock(body.orgId, actionArgs.month, taskId);
            // Metadata-only event: NEVER copy reviewer's free-text `note` onto EVENTS_QUEUE
            await this.#publishLifecycleEvent({
              orgId: body.orgId,
              eventType:
                actionArgs.decision === 'approve'
                  ? 'close.completed'
                  : 'close.rejected',
              taskId,
              month: actionArgs.month,
              stage: nextStage,
              correlationId: body.correlationId,
              summary:
                actionArgs.decision === 'approve'
                  ? `Monthly close for ${actionArgs.month} is approved and completed.`
                  : `Monthly close for ${actionArgs.month} was returned for revision.`,
            });
            await this.#usage.recordUsage({
              orgId: body.orgId,
              jobId: taskId,
              correlationId: body.correlationId,
              channel: 'mcp',
              callKind: 'deterministic_step',
              workKind: 'approve_or_reject_close',
              model: 'deterministic-code',
              tokensIn: 0,
              tokensOut: 0,
              reviewMinutes: null,
              acceptedOrCorrected:
                actionArgs.decision === 'approve' ? 'accepted' : 'corrected',
            });
          }

          recordAudit(isRefused ? 'refused' : 'ok_confirmed');
          return Response.json({
            ok: true,
            isError: isRefused,
            result: outcome as unknown as Record<string, unknown>,
          });
        } catch (err) {
          recordAudit('error');
          return Response.json({
            ok: false,
            isError: true,
            error:
              err instanceof Error
                ? err.message
                : 'Close approval execution failed.',
          });
        }
      }

      try {
        const result = await executeGovernedTool(
          toolDef as never,
          {
            caller: {
              userId: body.userId,
              orgId: body.orgId,
              claimedRole: body.role,
            },
            conversationId: `mcp-${body.userId}`,
            idempotencyKey: `${body.orgId}:mcp:${body.toolName}:${body.correlationId}`,
            door: this.#door,
            ...(this.env.RECEIPTS_BUCKET
              ? { receiptsBucket: this.env.RECEIPTS_BUCKET }
              : {}),
            approvalSigningSecret: this.#approvalSecret(),
            allowSyntheticReceiptBytes: isTestFlagEnabled(
              this.env,
              'ALLOW_SYNTHETIC_RECEIPT_BYTES',
            ),
          },
          parsedArgs.data as never,
        );

        let structured = result as Record<string, unknown>;
        if (body.toolName === 'show_dashboard') {
          structured = hydrateDashboardTaskStatuses(
            structured as unknown as DashboardPayload,
            (month) => {
              const rec = this.#readTaskRecord(body.orgId, { month });
              if (!rec) return null;
              return {
                taskId: rec.taskId,
                status: rec.status as McpTaskStatus,
                stage: rec.stage,
              };
            },
          ) as unknown as Record<string, unknown>;
        }
        const isRefused =
          structured.isError === true ||
          structured.status === 'refused' ||
          structured.outcome === 'refused';
        const mcpReadOnlyTools = new Set([
          'ask_books',
          'query_monthly_close_summary',
          'list_open_questions',
          'list_exceptions',
          'review_open_questions',
          'get_job_status',
          'show_dashboard',
        ]);
        const acceptedOrCorrected = mcpReadOnlyTools.has(body.toolName)
          ? 'not_applicable'
          : body.toolName === 'record_owner_answer'
            ? 'corrected'
            : 'pending';
        await this.#usage.recordUsage({
          orgId: body.orgId,
          jobId: `job_mcp_${body.toolName}_${body.correlationId}`,
          correlationId: body.correlationId,
          channel: 'mcp',
          callKind: 'deterministic_step',
          workKind: body.toolName,
          model: 'deterministic-code',
          tokensIn: 0,
          tokensOut: 0,
          reviewMinutes: null,
          acceptedOrCorrected,
        });
        recordAudit(isRefused ? 'refused' : 'ok');
        return Response.json({
          ok: true,
          isError: isRefused,
          result: structured,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Tool execution failed.';
        recordAudit('error');
        return Response.json({ ok: false, isError: true, error: message });
      }
    }

    if (url.pathname === '/internal/mcp/read-resource' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          uri: z.string().min(1),
          correlationId: z.string().min(1),
        })
        .parse(await request.json());

      const perm = assertRoleCanPerform(body.role, 'books:read');
      if (!perm.allowed) {
        return Response.json({ ok: false, error: perm.reason }, { status: 403 });
      }

      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
      const isViewer = body.role === 'viewer';

      if (body.uri === 'ledger://chart-of-accounts') {
        const accounts = [
          {
            code: 'online_transfer',
            bucket: 'money_in',
            label: 'Online / Wallet Transfers (JazzCash, Easypaisa, IBFT)',
            ksorRule: 'ksor-rule-01',
            ownerOnly: false,
          },
          {
            code: 'local_delivery_cod',
            bucket: 'money_in',
            label: 'Local Delivery Cash Sales',
            ksorRule: 'ksor-rule-01',
            ownerOnly: false,
          },
          {
            code: 'counter_cash',
            bucket: 'money_in',
            label: 'Counter Cash Sales',
            ksorRule: 'ksor-rule-01',
            ownerOnly: false,
          },
          {
            code: 'supplier_stock_packaging',
            bucket: 'operating_expense',
            label: 'Supplier Stock, Fragrance Oils & Packaging',
            ksorRule: 'ksor-rule-01',
            ownerOnly: false,
          },
          {
            code: 'delivery_rider_fee',
            bucket: 'operating_expense',
            label: 'Delivery & Rider Fees',
            ksorRule: 'ksor-rule-01',
            ownerOnly: false,
          },
          {
            code: 'shop_ops',
            bucket: 'operating_expense',
            label: 'Shop Rent, Utilities & General Operations',
            ksorRule: 'ksor-rule-07',
            ownerOnly: false,
          },
          {
            code: 'cash_wages',
            bucket: 'operating_expense',
            label: 'Paid Cash Staff Wages (Owner/Reviewer Only)',
            ksorRule: 'ksor-rule-14',
            ownerOnly: true,
          },
          {
            code: 'staff_advances',
            bucket: 'non_operating_outflow',
            label: 'Staff Advances (Owner/Reviewer Only)',
            ksorRule: 'ksor-rule-14',
            ownerOnly: true,
          },
          {
            code: 'owner_drawing_personal',
            bucket: 'non_operating_outflow',
            label: "Owner's Personal Drawings (Owner/Reviewer Only)",
            ksorRule: 'ksor-rule-05',
            ownerOnly: true,
          },
          {
            code: 'own_account_raast_transfer',
            bucket: 'non_operating_outflow',
            label: 'Internal Till / Bank / Wallet Transfers (Excluded from P&L)',
            ksorRule: 'ksor-rule-09',
            ownerOnly: false,
          },
          {
            code: 'suspense',
            bucket: 'suspense',
            label: 'Suspense — Pending Owner Answer (Never Auto-Expensed)',
            ksorRule: 'ksor-rule-06',
            ownerOnly: false,
          },
        ].map((acct) =>
          isViewer && acct.ownerOnly
            ? { ...acct, restrictedForCaller: true }
            : acct,
        );

        return Response.json({
          ok: true,
          mimeType: 'application/json',
          payload: {
            ...createUntrustedEnvelope(),
            orgId: body.orgId,
            currency: 'PKR',
            accountingBasis: 'cash-basis-management-accounts',
            accounts,
            citations: citeKsorRules([1, 5, 6, 7, 9, 10, 14]),
          },
        });
      }

      const reportMatch = body.uri.match(/^ledger:\/\/close-report\/(\d{4}-\d{2})$/);
      if (reportMatch?.[1]) {
        const month = reportMatch[1];
        const [entries, closePeriod] = await Promise.all([
          this.#ledger.listEntries(body.orgId, month),
          this.#ledger.getClosePeriod(body.orgId, month),
        ]);

        let moneyIn = 0n;
        let opex = 0n;
        let suspenseCount = 0;
        const visibleEntries = [];

        for (const e of entries) {
          if (e.status === 'excluded_duplicate') continue;
          // DEBT-17 fix: redact OWNER_ONLY_CATEGORIES for viewer BEFORE the suspense branch
          // so confidential cash_wages / owner_drawing_personal Suspense entries never leak.
          if (isViewer && OWNER_ONLY_CATEGORIES.has(e.category)) {
            continue;
          }
          if (e.status === 'suspense') {
            suspenseCount += 1;
            visibleEntries.push({
              entryId: e.entryId,
              date: e.date,
              supplier: e.supplier,
              category: e.category,
              amountPkr: e.amountPkr,
              currency: e.currency,
              status: e.status,
              note: e.note,
            });
            continue;
          }
          visibleEntries.push({
            entryId: e.entryId,
            date: e.date,
            supplier: e.supplier,
            category: e.category,
            amountPkr: e.amountPkr,
            currency: e.currency,
            status: e.status,
            note: e.note,
          });
          if (e.direction === 'in') moneyIn += e.amountMinor;
          else if (
            e.category !== 'owner_drawing_personal' &&
            e.category !== 'own_account_raast_transfer' &&
            e.status === 'posted'
          ) {
            opex += e.amountMinor;
          }
        }

        return Response.json({
          ok: true,
          mimeType: 'application/json',
          payload: {
            ...createUntrustedEnvelope(),
            orgId: body.orgId,
            month,
            asOfDate: endOfMonthIsoDate(month),
            currency: 'PKR',
            closeStatus: closePeriod?.status ?? 'open',
            closePackReleased: closePeriod?.closePackReleased ?? false,
            totals: {
              moneyInPkr: formatExactMinorUnits(moneyIn),
              operatingExpensesPkr: formatExactMinorUnits(opex),
              netOperatingCashFlowPkr: formatExactMinorUnits(moneyIn - opex),
            },
            suspenseCount,
            redactedOwnerOnlyLines: isViewer,
            entries: visibleEntries,
            citations: citeKsorRules([1, 5, 6, 10, 14]),
          },
        });
      }

      if (body.uri === 'ledger://close-events') {
        const rows = this.ctx.storage.sql
          .exec<{
            event_id: string;
            org_id: string;
            event_type: string;
            task_id: string;
            month: string;
            stage: string;
            reason_code: string | null;
            correlation_id: string | null;
            summary: string;
            delivery_channel: string;
            timestamp: string;
          }>(
            `SELECT event_id, org_id, event_type, task_id, month, stage, reason_code, correlation_id, summary, delivery_channel, timestamp
             FROM _mcp_delivered_events
             WHERE org_id = ?
             ORDER BY rowid ASC
             LIMIT 100`,
            body.orgId,
          )
          .toArray();
        return Response.json({
          ok: true,
          mimeType: 'application/json',
          payload: {
            orgId: body.orgId,
            events: rows.map((r) => ({
              eventId: r.event_id,
              orgId: r.org_id,
              eventType: r.event_type,
              taskId: r.task_id,
              month: r.month,
              stage: r.stage,
              ...(r.reason_code ? { reasonCode: r.reason_code } : {}),
              ...(r.correlation_id ? { correlationId: r.correlation_id } : {}),
              summary: r.summary,
              deliveryChannel: r.delivery_channel,
              timestamp: r.timestamp,
            })),
          },
        });
      }

      return Response.json(
        { ok: false, error: `Unknown resource URI "${body.uri}".` },
        { status: 404 },
      );
    }

    // Step 23: MCP `tasks/get` internal lookup (company-scoped + live authority check)
    if (url.pathname === '/internal/mcp/get-task' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          taskId: z.string().min(1),
        })
        .parse(await request.json());

      const perm = assertRoleCanPerform(body.role, 'books:read');
      if (!perm.allowed) {
        return Response.json({ ok: false, error: perm.reason }, { status: 403 });
      }
      if (!body.taskId.startsWith(`company:${body.orgId}:close:`)) {
        return Response.json(
          {
            ok: false,
            error: 'Forbidden: taskId does not belong to the signed-in company.',
          },
          { status: 403 },
        );
      }
      const task = this.#readTaskRecord(body.orgId, { taskId: body.taskId });
      if (!task) {
        return Response.json(
          { ok: false, error: `Task "${body.taskId}" not found for this company.` },
          { status: 404 },
        );
      }
      return Response.json({ ok: true, task });
    }

    // Step 23: MCP `resources/subscribe` company-scoped subscription registration
    if (
      url.pathname === '/internal/mcp/subscribe-events' &&
      request.method === 'POST'
    ) {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          uri: z.string().min(1),
        })
        .parse(await request.json());

      const perm = assertRoleCanPerform(body.role, 'books:read');
      if (!perm.allowed) {
        return Response.json({ ok: false, error: perm.reason }, { status: 403 });
      }
      if (body.uri !== 'ledger://close-events') {
        return Response.json(
          { ok: false, error: `Unsupported event subscription URI "${body.uri}".` },
          { status: 400 },
        );
      }
      const subscriptionId = randomId('sub');
      this.ctx.storage.sql.exec(
        `INSERT INTO _mcp_event_subscriptions (subscription_id, org_id, user_id, uri, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        subscriptionId,
        body.orgId,
        body.userId,
        body.uri,
        new Date().toISOString(),
      );
      return Response.json({ ok: true, subscriptionId, uri: body.uri });
    }

    // Step 23: Queue consumer endpoint delivering metadata-only events idempotently
    if (url.pathname === '/internal/events/deliver' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          event: z.object({
            eventId: z.string().min(1),
            eventType: z.string().min(1),
            orgId: z.string().min(1),
            taskId: z.string().min(1),
            month: z.string().min(1),
            stage: z.string().min(1),
            reasonCode: z.string().optional(),
            correlationId: z.string().optional(),
            summary: z.string().min(1),
            deliveryChannel: z.string().default('EVENTS_QUEUE'),
            timestamp: z.string().min(1),
          }),
        })
        .parse(await request.json());

      if (body.event.orgId !== body.orgId) {
        return Response.json(
          { ok: false, error: 'Forbidden: cross-tenant event rejected.' },
          { status: 403 },
        );
      }
      this.#deliverLifecycleEventOnce(body.event);
      return Response.json({ ok: true, delivered: true });
    }

    // Step 23: Mid-run revoked-actor halt handler (called when removed/demoted user attempts consequential action)
    if (
      url.pathname === '/internal/mcp/halt-revoked-actor' &&
      request.method === 'POST'
    ) {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          month: z.string().regex(/^\d{4}-\d{2}$/),
        })
        .parse(await request.json());

      const liveRole = await this.#lookupLiveMemberRole(
        body.orgId,
        body.userId,
      );
      const approvePerm = assertRoleCanPerform(liveRole ?? null, 'close:approve');
      if (!approvePerm.allowed) {
        await this.#haltTaskForRevokedActor(body.orgId, body.month);
        return Response.json({ ok: true, halted: true, reasonCode: 'revoked_actor' });
      }
      return Response.json({ ok: true, halted: false });
    }

    if (url.pathname === '/internal/mcp/submit-review-answers' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          month: z.string().regex(/^\d{4}-\d{2}$/),
          correlationId: z.string().min(1),
          answers: z
            .array(
              z.object({
                itemId: z.string().min(1).max(64),
                answer: z.string().min(1).max(500),
              }),
            )
            .min(1)
            .max(20),
        })
        .parse(await request.json());

      const perm = assertRoleCanPerform(body.role, 'close:owner_answer');
      if (!perm.allowed) {
        return Response.json({ ok: false, isError: true, error: perm.reason }, { status: 403 });
      }

      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
      const outcomes = [];
      for (const item of body.answers) {
        const res = await executeGovernedTool(
          recordOwnerAnswerTool,
          {
            caller: {
              userId: body.userId,
              orgId: body.orgId,
              claimedRole: body.role,
            },
            conversationId: `mcp-screen-${body.userId}`,
            idempotencyKey: `${body.orgId}:mcp:submit_answer:${body.correlationId}:${item.itemId}`,
            door: this.#door,
            approvalSigningSecret: this.#approvalSecret(),
          },
          {
            month: body.month,
            itemId: item.itemId,
            answer: item.answer,
          },
        );
        if (res.status === 'refused') {
          return Response.json({
            ok: false,
            isError: true,
            error: res.reply,
          });
        }
        outcomes.push({
          itemId: item.itemId,
          status: res.status,
          dsorDecisionId: res.dsorDecisionId,
        });
      }

      await this.#usage.recordUsage({
        orgId: body.orgId,
        jobId: `job_mcp_submit_review_answers_${body.correlationId}`,
        correlationId: body.correlationId,
        channel: 'mcp',
        callKind: 'deterministic_step',
        workKind: 'submit_review_answers',
        model: 'deterministic-code',
        tokensIn: 0,
        tokensOut: 0,
        reviewMinutes: null,
        acceptedOrCorrected: 'corrected',
      });

      return Response.json({
        ok: true,
        isError: false,
        result: {
          status: 'completed',
          month: body.month,
          submittedCount: outcomes.length,
          outcomes,
          reply: `Submitted ${outcomes.length} owner answer(s) for ${body.month} and queued for ACCA review.`,
        },
      });
    }

    if (url.pathname === '/internal/approvals/page-data' && request.method === 'POST') {
      const body = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          approvalId: z.string().min(1),
          token: z.string().min(1),
        })
        .parse(await request.json());

      const verified = await verifyApprovalToken(
        body.token,
        this.#approvalSecret(),
      );
      if (!verified.ok) {
        return Response.json(
          { ok: false, error: verified.reason },
          { status: verified.code === 'expired' ? 410 : 403 },
        );
      }
      if (
        verified.payload.approvalId !== body.approvalId ||
        verified.payload.orgId !== body.orgId
      ) {
        return Response.json(
          { ok: false, error: 'Approval token does not match caller organization or ID.' },
          { status: 403 },
        );
      }
      if (
        verified.payload.targetUserId &&
        verified.payload.targetUserId !== body.userId
      ) {
        return Response.json(
          {
            ok: false,
            error: 'Forbidden: this signed approval link is bound to a different named reviewer.',
          },
          { status: 403 },
        );
      }

      const requiredNormalized = normalizeOrganizationRole(
        verified.payload.requiredRole,
      );
      if (requiredNormalized === 'reviewer') {
        const perm = assertRoleCanPerform(body.role, 'close:approve');
        if (!perm.allowed) {
          return Response.json({ ok: false, error: perm.reason }, { status: 403 });
        }
      } else if (requiredNormalized === 'owner' && body.role !== 'owner') {
        return Response.json(
          { ok: false, error: 'Forbidden: owner role required for this approval link.' },
          { status: 403 },
        );
      }

      const approval = await this.#ledger.getApproval(body.orgId, body.approvalId);
      const month = approval?.month ?? '2026-11';

      let staleSnapshot = false;
      let staleReason: string | undefined;
      if (verified.payload.ledgerSnapshotHash) {
        const currentHash = await this.#computeMonthSnapshotHash(body.orgId, month);
        if (currentHash !== verified.payload.ledgerSnapshotHash) {
          staleSnapshot = true;
          staleReason =
            'Ledger entries changed after this approval link was signed (ledgerSnapshotHash mismatch). Request a fresh approval link.';
        }
      }

      this.#ledger.syncLiveMemberRole(body.orgId, body.userId, body.role);
      const reviewPayload = await executeGovernedTool(
        reviewOpenQuestionsTool,
        {
          caller: {
            userId: body.userId,
            orgId: body.orgId,
            claimedRole: body.role,
          },
          conversationId: verified.payload.conversationId,
          idempotencyKey: `approval-page:${body.approvalId}:${crypto.randomUUID()}`,
          door: this.#door,
          approvalSigningSecret: this.#approvalSecret(),
        },
        { month, offset: 0 },
      );

      return Response.json({
        ok: true,
        payload: {
          ...reviewPayload,
          approvalContext: {
            approvalId: body.approvalId,
            staleSnapshot,
            ...(staleReason ? { staleReason } : {}),
          },
        },
      });
    }

    if (url.pathname === '/v1/imports/records' && request.method === 'POST') {
      const envelope = z
        .object({
          orgId: z.string().min(1),
          userId: z.string().min(1),
          role: z.enum(['owner', 'reviewer', 'viewer']),
          correlationId: z.string().min(1).optional(),
          payload: PublicImportRecordsRequestSchema,
        })
        .parse(await request.json());

      const correlationId = resolveCorrelationId(
        envelope.correlationId ?? request.headers.get('x-correlation-id'),
      );
      const perm = assertRoleCanPerform(envelope.role, 'records:import');
      if (!perm.allowed) {
        return Response.json({ error: perm.reason }, { status: 403 });
      }

      const idempotencyKey = `${envelope.orgId}:imp:${envelope.payload.requestId}`;
      this.#ledger.syncLiveMemberRole(envelope.orgId, envelope.userId, envelope.role);

      const result = await this.#door.executeCommand({
        verifiedCaller: {
          userId: envelope.userId,
          orgId: envelope.orgId,
          claimedRole: envelope.role,
        },
        operation: 'import_records',
        idempotencyKey,
        payload: envelope.payload as unknown as Record<string, unknown>,
      });

      const citationStrings = result.citations.map(
        (c) => `${c.ruleId}@${c.version}`,
      );

      if (result.outcome === 'refused') {
        logStructuredMetadata({
          correlationId,
          orgId: envelope.orgId,
          component: 'http',
          action: 'records_import',
          outcome: 'refused',
          jobId: `imp_${envelope.payload.requestId}`,
        });
        return Response.json(
          {
            outcome: 'refused',
            decisionId: result.decisionId,
            reason: result.reason ?? 'Malformed import refused by DSoR.',
            citations: citationStrings,
          },
          { status: 422 },
        );
      }

      if (result.duplicate) {
        const existingReceipt = this.ctx.storage.sql
          .exec<{
            decision_id: string;
            intent_id: string;
            month: string;
            imported_row_count: number;
            imported_account_count: number;
            computed_closing_balance_pkr: string;
          }>(
            `SELECT decision_id, intent_id, month, imported_row_count,
                    imported_account_count, computed_closing_balance_pkr
             FROM _step26_import_receipts
             WHERE org_id = ? AND idempotency_key = ?`,
            envelope.orgId,
            idempotencyKey,
          )
          .toArray()[0];

        return Response.json(
          {
            outcome: 'committed',
            duplicate: true,
            decisionId: existingReceipt?.decision_id ?? result.decisionId,
            intentId: existingReceipt?.intent_id ?? result.intentId ?? '',
            month: existingReceipt?.month ?? envelope.payload.month,
            importedRowCount: existingReceipt?.imported_row_count ?? 0,
            importedAccountCount: existingReceipt?.imported_account_count ?? 0,
            computedClosingBalancePkr:
              existingReceipt?.computed_closing_balance_pkr ?? '0.00',
            citations: citationStrings,
          },
          { status: 200 },
        );
      }

      // First commit: persist validated Chart of Accounts + import receipt + Option A usage row
      const validated = validateImportRecordsPayload(envelope.payload);
      const nowIso = new Date().toISOString();
      if (validated.ok && validated.batch.chartOfAccounts.length > 0) {
        for (const acct of validated.batch.chartOfAccounts) {
          this.ctx.storage.sql.exec(
            `INSERT OR REPLACE INTO _step26_chart_of_accounts
              (org_id, account_code, account_name, category, idempotency_key, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            envelope.orgId,
            acct.code,
            acct.name,
            acct.category,
            idempotencyKey,
            nowIso,
          );
        }
      }

      const importedRowCount = result.importedRowCount ?? 0;
      const importedAccountCount = result.importedAccountCount ?? 0;
      const computedClosingBalancePkr =
        result.computedClosingBalancePkr ?? '0.00';

      this.ctx.storage.sql.exec(
        `INSERT OR REPLACE INTO _step26_import_receipts
          (org_id, idempotency_key, decision_id, intent_id, month,
           imported_row_count, imported_account_count, computed_closing_balance_pkr, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        envelope.orgId,
        idempotencyKey,
        result.decisionId,
        result.intentId ?? '',
        envelope.payload.month,
        importedRowCount,
        importedAccountCount,
        computedClosingBalancePkr,
        nowIso,
      );

      await this.#usage.recordUsage({
        orgId: envelope.orgId,
        jobId: `imp_${envelope.payload.requestId}`,
        correlationId,
        channel: 'http',
        callKind: 'deterministic_step',
        workKind: 'import_records',
        model: 'deterministic-code',
        tokensIn: 0,
        tokensOut: 0,
        acceptedOrCorrected: 'pending',
      });

      logStructuredMetadata({
        correlationId,
        orgId: envelope.orgId,
        component: 'http',
        action: 'records_import',
        outcome: 'committed',
        jobId: `imp_${envelope.payload.requestId}`,
      });

      return Response.json(
        {
          outcome: 'committed',
          duplicate: false,
          decisionId: result.decisionId,
          intentId: result.intentId ?? '',
          month: envelope.payload.month,
          importedRowCount,
          importedAccountCount,
          computedClosingBalancePkr,
          citations: citationStrings,
        },
        { status: 201 },
      );
    }

    if (url.pathname === '/internal/feedback/create' && request.method === 'POST') {
      const parsedFbk = RecordFeedbackInputSchema.safeParse(await request.json());
      if (!parsedFbk.success) {
        return Response.json(
          { error: 'Invalid feedback body', details: parsedFbk.error.flatten() },
          { status: 400 },
        );
      }
      try {
        const saved = await this.#feedback.recordFeedback(parsedFbk.data);
        return Response.json(saved, { status: 201 });
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : 'Invalid feedback item.' },
          { status: 400 },
        );
      }
    }

    if (url.pathname === '/internal/feedback/list' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const rawKind = url.searchParams.get('kind') ?? undefined;
      const parsedKind = rawKind ? FeedbackKindSchema.safeParse(rawKind) : undefined;
      if (parsedKind && !parsedKind.success) {
        return Response.json({ error: 'Invalid feedback kind filter.' }, { status: 400 });
      }
      const correlationId = url.searchParams.get('correlationId') ?? undefined;
      const items = await this.#feedback.listFeedback(orgId, {
        ...(parsedKind?.success ? { kind: parsedKind.data } : {}),
        ...(correlationId ? { correlationId } : {}),
      });
      return Response.json({ orgId, items });
    }

    if (url.pathname === '/internal/usage/record' && request.method === 'POST') {
      const parsedUsage = RecordUsageInputSchema.safeParse(await request.json());
      if (!parsedUsage.success) {
        return Response.json(
          { error: 'Invalid usage record body', details: parsedUsage.error.flatten() },
          { status: 400 },
        );
      }
      const saved = await this.#usage.recordUsage(parsedUsage.data);
      return Response.json({ ok: true, row: saved });
    }

    if (url.pathname === '/internal/usage/list' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const correlationId = url.searchParams.get('correlationId') ?? undefined;
      const jobId = url.searchParams.get('jobId') ?? undefined;
      const rows = await this.#usage.listUsage(orgId, {
        ...(correlationId ? { correlationId } : {}),
        ...(jobId ? { jobId } : {}),
      });
      return Response.json({ orgId, rows });
    }

    if (url.pathname === '/internal/mcp/audit-logs' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const rows = this.ctx.storage.sql
        .exec<{
          correlation_id: string;
          org_id: string;
          user_id: string;
          role: string;
          method: string;
          tool_name: string;
          outcome: string;
          duration_ms: number;
          created_at: string;
        }>(
          `SELECT correlation_id, org_id, user_id, role, method, tool_name, outcome, duration_ms, created_at
           FROM _mcp_audit_logs
           WHERE org_id = ?
           ORDER BY created_at DESC
           LIMIT 100`,
          orgId,
        )
        .toArray();
      return Response.json({
        orgId,
        logs: rows.map((r) => ({
          correlationId: r.correlation_id,
          orgId: r.org_id,
          userId: r.user_id,
          role: r.role,
          method: r.method,
          toolName: r.tool_name,
          outcome: r.outcome,
          durationMs: r.duration_ms,
          createdAt: r.created_at,
        })),
      });
    }

    if (
      url.pathname === '/internal/erasure/execute' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        scope: 'conversation' | 'company';
        targetRef: string;
        requestedBy: string;
        reason: string;
        storesVerified: unknown[];
        notDeleted: unknown[];
      };

      // Capture append-only SSoR & DSoR row counts BEFORE erasure so we prove history is NEVER rewritten
      const ssorBefore = Number(
        this.ctx.storage.sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _step19_case_records WHERE org_id = ?`,
            body.orgId,
          )
          .toArray()[0]?.c ?? 0,
      );
      const dsorDecisionsBefore = (
        await this.#ledger.listAuditDecisions(body.orgId)
      ).length;

      const countPersonal = (): number => {
        const c1 = Number(
          this.ctx.storage.sql
            .exec<{ c: number }>(
              `SELECT COUNT(*) AS c FROM _step30_case_record_personal_content WHERE org_id = ?`,
              body.orgId,
            )
            .toArray()[0]?.c ?? 0,
        );
        const c2 = Number(
          this.ctx.storage.sql
            .exec<{ c: number }>(
              `SELECT COUNT(*) AS c FROM _step30_dsor_personal_content WHERE org_id = ?`,
              body.orgId,
            )
            .toArray()[0]?.c ?? 0,
        );
        return c1 + c2;
      };

      const personalBeforeCount = countPersonal();

      // Erase personal content rows (never touching append-only _step19_case_records or dsor_audit_decisions)
      this.ctx.storage.sql.exec(
        `DELETE FROM _step30_case_record_personal_content WHERE org_id = ?`,
        body.orgId,
      );
      this.ctx.storage.sql.exec(
        `DELETE FROM _step30_dsor_personal_content WHERE org_id = ?`,
        body.orgId,
      );

      if (body.scope === 'company') {
        this.ctx.storage.sql.exec(
          `DELETE FROM _step19_outbox WHERE org_id = ?`,
          body.orgId,
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM _step19_processed_events WHERE org_id = ?`,
          body.orgId,
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM _step26_chart_of_accounts WHERE org_id = ?`,
          body.orgId,
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM _step26_import_receipts WHERE org_id = ?`,
          body.orgId,
        );
      }

      const personalAfterCount = countPersonal();
      const ssorAfter = Number(
        this.ctx.storage.sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _step19_case_records WHERE org_id = ?`,
            body.orgId,
          )
          .toArray()[0]?.c ?? 0,
      );
      const dsorDecisionsAfter = (
        await this.#ledger.listAuditDecisions(body.orgId)
      ).length;

      const appendOnlyHistoryPreserved =
        ssorAfter === ssorBefore && dsorDecisionsAfter === dsorDecisionsBefore;

      const erasureRecordId = randomId('ers');
      const lineageId = randomId('lin');
      const nowIso = new Date().toISOString();

      this.ctx.storage.sql.exec(
        `INSERT INTO _step30_erasure_records (
           erasure_id, org_id, scope, target_ref, erased_stores_json,
           what_was_removed, requested_by, reason, erased_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        erasureRecordId,
        body.orgId,
        body.scope,
        body.targetRef,
        JSON.stringify([
          '_step30_case_record_personal_content',
          '_step30_dsor_personal_content',
          ...(body.scope === 'company'
            ? [
                '_step19_outbox',
                '_step19_processed_events',
                '_step26_chart_of_accounts',
                '_step26_import_receipts',
              ]
            : []),
        ]),
        `Erased ${personalBeforeCount - personalAfterCount} personal-content rows for ${body.scope} (${body.targetRef}) while preserving append-only SSoR (${ssorAfter}) and DSoR (${dsorDecisionsAfter}) history.`,
        body.requestedBy,
        body.reason,
        nowIso,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO _step30_deletion_lineage_records (
           lineage_id, org_id, scope, target_ref, erasure_id,
           stores_verified_json, not_deleted_json, verified, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        lineageId,
        body.orgId,
        body.scope,
        body.targetRef,
        erasureRecordId,
        JSON.stringify(body.storesVerified),
        JSON.stringify(body.notDeleted),
        personalAfterCount === 0 && appendOnlyHistoryPreserved ? 1 : 0,
        nowIso,
      );

      return Response.json({
        erasureRecordId,
        lineageId,
        appendOnlyHistoryPreserved,
        personalBeforeCount,
        personalAfterCount,
        ssorHistoryCount: ssorAfter,
        dsorAuditCount: dsorDecisionsAfter,
      });
    }

    // =========================================================================
    // Step 33: Append-Only Security Audit Log, Monthly Access Reviews & Retention
    // =========================================================================

    if (
      url.pathname === '/internal/security/audit-log/append' &&
      request.method === 'POST'
    ) {
      const raw = (await request.json()) as {
        orgId?: string;
        actorUserId?: string;
        actorRole?: string;
        action?: string;
        targetType?: string;
        targetId?: string;
        outcome?: string;
        summary?: string;
        metadata?: Record<string, unknown>;
        occurredAt?: string;
      };
      const orgId = raw.orgId?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const parsed = AppendSecurityAuditInputSchema.safeParse({
        actorUserId: raw.actorUserId,
        actorRole: raw.actorRole,
        action: raw.action,
        targetType: raw.targetType,
        targetId: raw.targetId,
        outcome: raw.outcome,
        summary: raw.summary,
        ...(raw.metadata ? { metadata: raw.metadata } : {}),
        ...(raw.occurredAt ? { occurredAt: raw.occurredAt } : {}),
      });
      if (!parsed.success) {
        return Response.json(
          { error: 'Invalid security audit event', details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      let safeSummary: string;
      try {
        safeSummary = assertMetadataOnlySummary(parsed.data.summary);
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : 'Invalid summary' },
          { status: 400 },
        );
      }

      const auditId = randomId('saud');
      const occurredAt = parsed.data.occurredAt ?? new Date().toISOString();
      const metadata = parsed.data.metadata ?? {};

      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata_json,
           retention_years, occurred_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        auditId,
        orgId,
        parsed.data.actorUserId,
        parsed.data.actorRole,
        parsed.data.action,
        parsed.data.targetType,
        parsed.data.targetId,
        parsed.data.outcome,
        safeSummary,
        JSON.stringify(metadata),
        SECURITY_AUDIT_RETENTION_YEARS,
        occurredAt,
      );

      const event: SecurityAuditEvent = {
        auditId,
        orgId,
        actorUserId: parsed.data.actorUserId,
        actorRole: parsed.data.actorRole,
        action: parsed.data.action,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        outcome: parsed.data.outcome,
        summary: safeSummary,
        metadata,
        retentionYears: SECURITY_AUDIT_RETENTION_YEARS,
        occurredAt,
      };
      return Response.json({ event }, { status: 201 });
    }

    if (
      url.pathname === '/internal/security/audit-log' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const rows = this.ctx.storage.sql
        .exec<{
          audit_id: string;
          org_id: string;
          actor_user_id: string;
          actor_role: string;
          action: string;
          target_type: string;
          target_id: string;
          outcome: string;
          summary: string;
          metadata_json: string;
          retention_years: number;
          occurred_at: string;
        }>(
          `SELECT audit_id, org_id, actor_user_id, actor_role, action,
                  target_type, target_id, outcome, summary, metadata_json,
                  retention_years, occurred_at
             FROM _step33_security_audit_logs
            WHERE org_id = ?
            ORDER BY occurred_at DESC
            LIMIT 200`,
          orgId,
        )
        .toArray();

      const securityEvents: SecurityAuditEvent[] = rows.map((r) => ({
        auditId: r.audit_id,
        orgId: r.org_id,
        actorUserId: r.actor_user_id,
        actorRole: r.actor_role as SecurityAuditActorRole,
        action: r.action as SecurityAuditAction,
        targetType: r.target_type,
        targetId: r.target_id,
        outcome: r.outcome as SecurityAuditOutcome,
        summary: r.summary,
        metadata: JSON.parse(r.metadata_json || '{}') as Record<string, unknown>,
        retentionYears: Number(r.retention_years),
        occurredAt: r.occurred_at,
      }));

      // Read DSoR decisions directly from the DSoR door (ZERO duplication)
      const dsorDecisions = await this.#ledger.listAuditDecisions(orgId);
      return Response.json(
        buildOwnerAuditView({ orgId, securityEvents, dsorDecisions }),
      );
    }

    if (
      url.pathname === '/internal/security/access-reviews/generate' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        reviewMonth: string;
        nowIso?: string;
        members: AccessReviewMemberItem[];
        whatsappLinks: AccessReviewWhatsappItem[];
        apiKeys: AccessReviewApiKeyItem[];
        connectors: AccessReviewConnectorItem[];
      };
      const nowIso = body.nowIso ?? new Date().toISOString();
      const dueAt = new Date(
        Date.parse(nowIso) + ACCESS_REVIEW_OVERDUE_MS,
      ).toISOString();

      const existing = this.ctx.storage.sql
        .exec<{ review_id: string; status: string; generated_at: string; due_at: string; confirmed_at: string | null; confirmed_by_user_id: string | null; confirmation_note: string | null }>(
          `SELECT review_id, status, generated_at, due_at, confirmed_at, confirmed_by_user_id, confirmation_note
             FROM _step33_access_reviews
            WHERE org_id = ? AND review_month = ?`,
          body.orgId,
          body.reviewMonth,
        )
        .toArray()[0];

      const reviewId = existing?.review_id ?? randomId('arev');
      const status: AccessReviewStatus =
        (existing?.status as AccessReviewStatus | undefined) ?? 'pending';
      const generatedAt = existing?.generated_at ?? nowIso;
      const effectiveDueAt = existing?.due_at ?? dueAt;

      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_access_reviews (
           review_id, org_id, review_month, status, generated_at, due_at,
           confirmed_at, confirmed_by_user_id, confirmation_note,
           members_json, whatsapp_links_json, api_keys_json, connectors_json
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id, review_month) DO UPDATE SET
           members_json = excluded.members_json,
           whatsapp_links_json = excluded.whatsapp_links_json,
           api_keys_json = excluded.api_keys_json,
           connectors_json = excluded.connectors_json`,
        reviewId,
        body.orgId,
        body.reviewMonth,
        status,
        generatedAt,
        effectiveDueAt,
        existing?.confirmed_at ?? null,
        existing?.confirmed_by_user_id ?? null,
        existing?.confirmation_note ?? null,
        JSON.stringify(body.members),
        JSON.stringify(body.whatsappLinks),
        JSON.stringify(body.apiKeys),
        JSON.stringify(body.connectors),
      );

      // Publish metadata-only notification to EVENTS_QUEUE (zero PII)
      if (this.env.EVENTS_QUEUE) {
        await this.env.EVENTS_QUEUE.send({
          kind: 'security_compliance_event',
          orgId: body.orgId,
          eventId: `access_review:${body.orgId}:${body.reviewMonth}`,
          eventType: 'access_review.monthly_ready',
          event: {
            reviewId,
            reviewMonth: body.reviewMonth,
            dueAt: effectiveDueAt,
            membersCount: body.members.length,
            whatsappLinksCount: body.whatsappLinks.length,
            apiKeysCount: body.apiKeys.length,
            connectorsCount: body.connectors.length,
          },
        });
      }

      const effective = computeEffectiveReviewStatus(
        status,
        effectiveDueAt,
        nowIso,
      );
      const report: AccessReviewReport = {
        reviewId,
        orgId: body.orgId,
        reviewMonth: body.reviewMonth,
        status: effective.status,
        overdue: effective.overdue,
        generatedAt,
        dueAt: effectiveDueAt,
        confirmedAt: existing?.confirmed_at ?? null,
        confirmedByUserId: existing?.confirmed_by_user_id ?? null,
        confirmationNote: existing?.confirmation_note ?? null,
        members: body.members,
        whatsappLinks: body.whatsappLinks,
        apiKeys: body.apiKeys,
        connectors: body.connectors,
        summaryCounts: {
          members: body.members.length,
          whatsappLinks: body.whatsappLinks.length,
          apiKeys: body.apiKeys.length,
          connectors: body.connectors.length,
        },
      };
      return Response.json({ review: report }, { status: 201 });
    }

    if (
      url.pathname === '/internal/security/access-reviews' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const asOf = url.searchParams.get('asOf')?.trim() || new Date().toISOString();
      const rows = this.ctx.storage.sql
        .exec<{
          review_id: string;
          org_id: string;
          review_month: string;
          status: string;
          generated_at: string;
          due_at: string;
          confirmed_at: string | null;
          confirmed_by_user_id: string | null;
          confirmation_note: string | null;
          members_json: string;
          whatsapp_links_json: string;
          api_keys_json: string;
          connectors_json: string;
        }>(
          `SELECT * FROM _step33_access_reviews
            WHERE org_id = ?
            ORDER BY review_month DESC, generated_at DESC`,
          orgId,
        )
        .toArray();

      const reviews: AccessReviewReport[] = rows.map((r) => {
        const members = JSON.parse(r.members_json || '[]') as AccessReviewMemberItem[];
        const whatsappLinks = JSON.parse(
          r.whatsapp_links_json || '[]',
        ) as AccessReviewWhatsappItem[];
        const apiKeys = JSON.parse(
          r.api_keys_json || '[]',
        ) as AccessReviewApiKeyItem[];
        const connectors = JSON.parse(
          r.connectors_json || '[]',
        ) as AccessReviewConnectorItem[];
        const effective = computeEffectiveReviewStatus(
          r.status as AccessReviewStatus,
          r.due_at,
          asOf,
        );
        return {
          reviewId: r.review_id,
          orgId: r.org_id,
          reviewMonth: r.review_month,
          status: effective.status,
          overdue: effective.overdue,
          generatedAt: r.generated_at,
          dueAt: r.due_at,
          confirmedAt: r.confirmed_at,
          confirmedByUserId: r.confirmed_by_user_id,
          confirmationNote: r.confirmation_note,
          members,
          whatsappLinks,
          apiKeys,
          connectors,
          summaryCounts: {
            members: members.length,
            whatsappLinks: whatsappLinks.length,
            apiKeys: apiKeys.length,
            connectors: connectors.length,
          },
        };
      });
      return Response.json({ orgId, reviews });
    }

    if (
      url.pathname === '/internal/security/access-reviews/confirm' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        reviewId: string;
        ownerUserId: string;
        note: string;
        nowIso?: string;
      };
      let safeNote: string;
      try {
        safeNote = assertMetadataOnlySummary(body.note);
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : 'Invalid confirmation note' },
          { status: 400 },
        );
      }

      const row = this.ctx.storage.sql
        .exec<{
          review_id: string;
          org_id: string;
          review_month: string;
          generated_at: string;
          due_at: string;
          members_json: string;
          whatsapp_links_json: string;
          api_keys_json: string;
          connectors_json: string;
        }>(
          `SELECT review_id, org_id, review_month, generated_at, due_at,
                  members_json, whatsapp_links_json, api_keys_json, connectors_json
             FROM _step33_access_reviews
            WHERE org_id = ? AND review_id = ?`,
          body.orgId,
          body.reviewId,
        )
        .toArray()[0];

      if (!row) {
        return Response.json(
          { error: 'Access review not found for this company.' },
          { status: 404 },
        );
      }

      const nowIso = body.nowIso ?? new Date().toISOString();
      this.ctx.storage.sql.exec(
        `UPDATE _step33_access_reviews
            SET status = 'confirmed',
                confirmed_at = ?,
                confirmed_by_user_id = ?,
                confirmation_note = ?
          WHERE org_id = ? AND review_id = ?`,
        nowIso,
        body.ownerUserId,
        safeNote,
        body.orgId,
        body.reviewId,
      );

      // Append `access_review_confirmed` to append-only security audit log
      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata_json,
           retention_years, occurred_at
         ) VALUES (?, ?, ?, 'owner', 'access_review_confirmed', 'access_review', ?, 'completed', ?, ?, ?, ?)`,
        randomId('saud'),
        body.orgId,
        body.ownerUserId,
        body.reviewId,
        `Owner confirmed monthly access review ${row.review_month}`,
        JSON.stringify({ reviewMonth: row.review_month }),
        SECURITY_AUDIT_RETENTION_YEARS,
        nowIso,
      );

      const members = JSON.parse(row.members_json || '[]') as AccessReviewMemberItem[];
      const whatsappLinks = JSON.parse(
        row.whatsapp_links_json || '[]',
      ) as AccessReviewWhatsappItem[];
      const apiKeys = JSON.parse(
        row.api_keys_json || '[]',
      ) as AccessReviewApiKeyItem[];
      const connectors = JSON.parse(
        row.connectors_json || '[]',
      ) as AccessReviewConnectorItem[];

      const confirmed: AccessReviewReport = {
        reviewId: row.review_id,
        orgId: row.org_id,
        reviewMonth: row.review_month,
        status: 'confirmed',
        overdue: false,
        generatedAt: row.generated_at,
        dueAt: row.due_at,
        confirmedAt: nowIso,
        confirmedByUserId: body.ownerUserId,
        confirmationNote: safeNote,
        members,
        whatsappLinks,
        apiKeys,
        connectors,
        summaryCounts: {
          members: members.length,
          whatsappLinks: whatsappLinks.length,
          apiKeys: apiKeys.length,
          connectors: connectors.length,
        },
      };
      return Response.json({ review: confirmed });
    }

    if (
      url.pathname === '/internal/security/retention/runs' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const rows = this.ctx.storage.sql
        .exec<{
          run_id: string;
          org_id: string;
          executed_at: string;
          cutoff_snapshot_json: string;
          deleted_counts_json: string;
          preserved_statutory_counts_json: string;
          total_deleted: number;
        }>(
          `SELECT * FROM _step33_retention_runs
            WHERE org_id = ?
            ORDER BY executed_at DESC
            LIMIT 50`,
          orgId,
        )
        .toArray();
      return Response.json({
        orgId,
        runs: rows.map((r) => ({
          runId: r.run_id,
          orgId: r.org_id,
          executedAt: r.executed_at,
          cutoffSnapshot: JSON.parse(r.cutoff_snapshot_json || '{}'),
          deletedCounts: JSON.parse(r.deleted_counts_json || '{}'),
          preservedStatutoryCounts: JSON.parse(
            r.preserved_statutory_counts_json || '{}',
          ),
          totalDeleted: Number(r.total_deleted),
        })),
      });
    }

    if (
      url.pathname === '/internal/security/retention/run' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        nowIso?: string;
        cancelledPastGrace?: boolean;
        extraDeletedCounts?: Record<string, number>;
      };
      const nowIso = body.nowIso ?? new Date().toISOString();
      const opCutoff = subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.operational_logs.days,
      );

      const countRows = (sql: string, ...args: SqlStorageValue[]): number =>
        Number(this.ctx.storage.sql.exec<{ c: number }>(sql, ...args).toArray()[0]?.c ?? 0);

      const mcpBefore = countRows(
        `SELECT COUNT(*) AS c FROM _mcp_audit_logs WHERE org_id = ? AND created_at <= ?`,
        body.orgId,
        opCutoff,
      );
      this.ctx.storage.sql.exec(
        `DELETE FROM _mcp_audit_logs WHERE org_id = ? AND created_at <= ?`,
        body.orgId,
        opCutoff,
      );

      const usageBefore = countRows(
        `SELECT COUNT(*) AS c FROM _step25_usage WHERE org_id = ? AND created_at <= ?`,
        body.orgId,
        opCutoff,
      );
      this.ctx.storage.sql.exec(
        `DELETE FROM _step25_usage WHERE org_id = ? AND created_at <= ?`,
        body.orgId,
        opCutoff,
      );

      let cancelledPersonalDeleted = 0;
      if (body.cancelledPastGrace) {
        const p1 = countRows(
          `SELECT COUNT(*) AS c FROM _step30_case_record_personal_content WHERE org_id = ?`,
          body.orgId,
        );
        const p2 = countRows(
          `SELECT COUNT(*) AS c FROM _step30_dsor_personal_content WHERE org_id = ?`,
          body.orgId,
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM _step30_case_record_personal_content WHERE org_id = ?`,
          body.orgId,
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM _step30_dsor_personal_content WHERE org_id = ?`,
          body.orgId,
        );
        cancelledPersonalDeleted = p1 + p2;
      }

      const deletedCounts: Record<string, number> = {
        mcp_audit_logs: mcpBefore,
        usage: usageBefore,
        cancelled_personal_content: cancelledPersonalDeleted,
        ...(body.extraDeletedCounts ?? {}),
      };
      const totalDeleted = Object.values(deletedCounts).reduce(
        (acc, n) => acc + n,
        0,
      );

      // Append `retention_purge` audit event BEFORE reading statutory counts
      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata_json,
           retention_years, occurred_at
         ) VALUES (?, ?, 'system:retention-job', 'system', 'retention_purge', 'retention_job', ?, 'completed', ?, ?, ?, ?)`,
        randomId('saud'),
        body.orgId,
        body.orgId,
        `Scheduled retention job deleted ${totalDeleted} expired records while preserving 6-year statutory history`,
        JSON.stringify({ deletedCounts }),
        SECURITY_AUDIT_RETENTION_YEARS,
        nowIso,
      );

      const preservedStatutoryCounts = {
        dsorAuditDecisions: (await this.#ledger.listAuditDecisions(body.orgId))
          .length,
        caseRecords: countRows(
          `SELECT COUNT(*) AS c FROM _step19_case_records WHERE org_id = ?`,
          body.orgId,
        ),
        erasureRecords: countRows(
          `SELECT COUNT(*) AS c FROM _step30_erasure_records WHERE org_id = ?`,
          body.orgId,
        ),
        securityAuditLogs: countRows(
          `SELECT COUNT(*) AS c FROM _step33_security_audit_logs WHERE org_id = ?`,
          body.orgId,
        ),
      };

      const runId = randomId('retrun');
      const cutoffSnapshot = {
        operational_logs: opCutoff,
        privacy_placeholder_mappings: subtractDaysIso(
          nowIso,
          RETENTION_POLICY_BY_CLASS.privacy_placeholder_mappings.days,
        ),
        whatsapp_link_codes_expired: subtractDaysIso(
          nowIso,
          RETENTION_POLICY_BY_CLASS.whatsapp_link_codes_expired.days,
        ),
        whatsapp_processed_messages: subtractDaysIso(
          nowIso,
          RETENTION_POLICY_BY_CLASS.whatsapp_processed_messages.days,
        ),
      };

      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_retention_runs (
           run_id, org_id, executed_at, cutoff_snapshot_json,
           deleted_counts_json, preserved_statutory_counts_json, total_deleted
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        runId,
        body.orgId,
        nowIso,
        JSON.stringify(cutoffSnapshot),
        JSON.stringify(deletedCounts),
        JSON.stringify(preservedStatutoryCounts),
        totalDeleted,
      );

      const runResult: RetentionRunResult = {
        runId,
        orgId: body.orgId,
        executedAt: nowIso,
        cutoffSnapshot,
        deletedCounts,
        preservedStatutoryCounts,
        totalDeleted,
      };
      return Response.json(runResult);
    }

    // =========================================================================
    // Step 39: Per-Company Skills & Connector Access Policies (Per-Org DO)
    // =========================================================================

    if (
      url.pathname === '/internal/skills/company' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const settingsRow = this.ctx.storage.sql
        .exec<{ settings_json: string; updated_by_user_id: string; updated_at: string }>(
          `SELECT settings_json, updated_by_user_id, updated_at
             FROM _step39_company_skill_settings
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const versionRows = this.ctx.storage.sql
        .exec<{
          skill_version_id: string;
          org_id: string;
          skill_name: string;
          version: number;
          status: 'draft' | 'approved' | 'superseded';
          content_markdown: string;
          content_sha256: string;
          content_bytes: number;
          created_by_user_id: string;
          created_at: string;
          approved_by_user_id: string | null;
          approved_by_role: 'owner' | null;
          approved_at: string | null;
          approval_note: string | null;
        }>(
          `SELECT * FROM _step39_company_skill_versions
            WHERE org_id = ?
            ORDER BY version DESC`,
          orgId,
        )
        .toArray();
      const versions: CompanySkillVersionRecord[] = versionRows.map((r) => ({
        skillVersionId: r.skill_version_id,
        orgId: r.org_id,
        skillName: COMPANY_SKILL_NAME,
        version: Number(r.version),
        status: r.status,
        contentMarkdown: r.content_markdown,
        contentSha256: r.content_sha256,
        contentBytes: Number(r.content_bytes),
        createdByUserId: r.created_by_user_id,
        createdAt: r.created_at,
        approvedByUserId: r.approved_by_user_id,
        approvedByRole: r.approved_by_role,
        approvedAt: r.approved_at,
        approvalNote: r.approval_note,
      }));
      const activeVersion = versions.find((v) => v.status === 'approved') ?? null;
      return Response.json({
        orgId,
        settings: settingsRow
          ? (JSON.parse(settingsRow.settings_json) as CompanySkillSettings)
          : null,
        activeVersion,
        versions,
      });
    }

    if (
      url.pathname === '/internal/skills/company/active' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const row = this.ctx.storage.sql
        .exec<{
          skill_version_id: string;
          org_id: string;
          skill_name: string;
          version: number;
          status: 'approved';
          content_markdown: string;
          content_sha256: string;
          content_bytes: number;
          created_by_user_id: string;
          created_at: string;
          approved_by_user_id: string | null;
          approved_by_role: 'owner' | null;
          approved_at: string | null;
          approval_note: string | null;
        }>(
          `SELECT * FROM _step39_company_skill_versions
            WHERE org_id = ? AND status = 'approved'
            ORDER BY version DESC
            LIMIT 1`,
          orgId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json({ activeVersion: null });
      }
      return Response.json({
        activeVersion: {
          skillVersionId: row.skill_version_id,
          orgId: row.org_id,
          skillName: COMPANY_SKILL_NAME,
          version: Number(row.version),
          status: row.status,
          contentMarkdown: row.content_markdown,
          contentSha256: row.content_sha256,
          contentBytes: Number(row.content_bytes),
          createdByUserId: row.created_by_user_id,
          createdAt: row.created_at,
          approvedByUserId: row.approved_by_user_id,
          approvedByRole: row.approved_by_role,
          approvedAt: row.approved_at,
          approvalNote: row.approval_note,
        } satisfies CompanySkillVersionRecord,
      });
    }

    if (
      url.pathname === '/internal/skills/company/settings' &&
      request.method === 'PUT'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        actorUserId: string;
        settings: unknown;
      };
      const parsed = CompanySkillSettingsSchema.safeParse(body.settings);
      if (!parsed.success) {
        return Response.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid company skill settings.' },
          { status: 400 },
        );
      }

      const maxRow = this.ctx.storage.sql
        .exec<{ max_ver: number | null }>(
          `SELECT MAX(version) AS max_ver FROM _step39_company_skill_versions WHERE org_id = ?`,
          body.orgId,
        )
        .toArray()[0];
      const nextVersion = Number(maxRow?.max_ver ?? 0) + 1;

      let rendered: {
        readonly markdown: string;
        readonly contentSha256: string;
        readonly contentBytes: number;
      };
      try {
        rendered = await renderCompanyPlaybookSkillMarkdown({
          orgId: body.orgId,
          version: nextVersion,
          settings: parsed.data,
        });
      } catch (err) {
        return Response.json(
          {
            error:
              err instanceof Error
                ? err.message
                : 'Failed to render per-company skill within size limits.',
          },
          { status: 400 },
        );
      }

      const nowIso = new Date().toISOString();
      const skillVersionId = randomId('skv');

      this.ctx.storage.sql.exec(
        `INSERT INTO _step39_company_skill_settings (
           org_id, settings_json, updated_by_user_id, updated_at
         ) VALUES (?, ?, ?, ?)
         ON CONFLICT (org_id) DO UPDATE SET
           settings_json = excluded.settings_json,
           updated_by_user_id = excluded.updated_by_user_id,
           updated_at = excluded.updated_at`,
        body.orgId,
        JSON.stringify(parsed.data),
        body.actorUserId,
        nowIso,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO _step39_company_skill_versions (
           skill_version_id, org_id, skill_name, version, status,
           content_markdown, content_sha256, content_bytes,
           created_by_user_id, created_at
         ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)`,
        skillVersionId,
        body.orgId,
        COMPANY_SKILL_NAME,
        nextVersion,
        rendered.markdown,
        rendered.contentSha256,
        rendered.contentBytes,
        body.actorUserId,
        nowIso,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata_json,
           retention_years, occurred_at
         ) VALUES (?, ?, ?, 'owner', 'skill_draft_created', 'company_skill', ?, 'completed', ?, ?, ?, ?)`,
        randomId('saud'),
        body.orgId,
        body.actorUserId,
        `v${nextVersion}`,
        `Owner created draft v${nextVersion} of per-company skill ${COMPANY_SKILL_NAME}`,
        JSON.stringify({
          skillName: COMPANY_SKILL_NAME,
          version: nextVersion,
          contentSha256: rendered.contentSha256,
          contentBytes: rendered.contentBytes,
        }),
        SECURITY_AUDIT_RETENTION_YEARS,
        nowIso,
      );

      return Response.json(
        {
          skillVersionId,
          orgId: body.orgId,
          skillName: COMPANY_SKILL_NAME,
          version: nextVersion,
          status: 'draft',
          contentSha256: rendered.contentSha256,
          contentBytes: rendered.contentBytes,
          createdAt: nowIso,
        },
        { status: 201 },
      );
    }

    if (
      url.pathname === '/internal/skills/company/approve' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        actorUserId: string;
        version: number;
        approvalNote: string;
      };
      const parsedNote = ApproveSkillVersionSchema.safeParse({
        approvalNote: body.approvalNote,
      });
      if (!parsedNote.success) {
        return Response.json(
          { error: parsedNote.error.issues[0]?.message ?? 'Invalid approval note.' },
          { status: 400 },
        );
      }

      const target = this.ctx.storage.sql
        .exec<{
          skill_version_id: string;
          status: string;
          content_sha256: string;
          content_bytes: number;
        }>(
          `SELECT skill_version_id, status, content_sha256, content_bytes
             FROM _step39_company_skill_versions
            WHERE org_id = ? AND version = ?`,
          body.orgId,
          body.version,
        )
        .toArray()[0];

      if (!target) {
        return Response.json(
          { error: `Per-company skill version ${body.version} not found.` },
          { status: 404 },
        );
      }

      const nowIso = new Date().toISOString();
      this.ctx.storage.sql.exec(
        `UPDATE _step39_company_skill_versions
            SET status = 'superseded'
          WHERE org_id = ? AND status = 'approved' AND version <> ?`,
        body.orgId,
        body.version,
      );
      this.ctx.storage.sql.exec(
        `UPDATE _step39_company_skill_versions
            SET status = 'approved',
                approved_by_user_id = ?,
                approved_by_role = 'owner',
                approved_at = ?,
                approval_note = ?
          WHERE org_id = ? AND version = ?`,
        body.actorUserId,
        nowIso,
        parsedNote.data.approvalNote,
        body.orgId,
        body.version,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata_json,
           retention_years, occurred_at
         ) VALUES (?, ?, ?, 'owner', 'skill_version_approved', 'company_skill', ?, 'completed', ?, ?, ?, ?)`,
        randomId('saud'),
        body.orgId,
        body.actorUserId,
        `v${body.version}`,
        `Owner approved v${body.version} of per-company skill ${COMPANY_SKILL_NAME}`,
        JSON.stringify({
          skillName: COMPANY_SKILL_NAME,
          version: body.version,
          contentSha256: target.content_sha256,
        }),
        SECURITY_AUDIT_RETENTION_YEARS,
        nowIso,
      );

      return Response.json({
        skillVersionId: target.skill_version_id,
        orgId: body.orgId,
        skillName: COMPANY_SKILL_NAME,
        version: body.version,
        status: 'approved',
        contentSha256: target.content_sha256,
        contentBytes: Number(target.content_bytes),
        approvedByUserId: body.actorUserId,
        approvedByRole: 'owner',
        approvedAt: nowIso,
      });
    }

    if (
      url.pathname === '/internal/skills/connector-access' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim() ?? '';
      if (!orgId) {
        return Response.json({ error: 'Missing orgId' }, { status: 400 });
      }
      const row = this.ctx.storage.sql
        .exec<{
          allowed_roles_json: string;
          allowed_user_ids_json: string;
          blocked_user_ids_json: string;
          updated_by_user_id: string;
          updated_at: string;
        }>(
          `SELECT * FROM _step39_connector_access_policies WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];

      if (!row) {
        return Response.json({
          orgId,
          ...DEFAULT_CONNECTOR_ACCESS_POLICY,
          isDefault: true,
        });
      }
      const policy: ConnectorAccessPolicy = {
        allowedRoles: JSON.parse(row.allowed_roles_json),
        allowedUserIds: JSON.parse(row.allowed_user_ids_json),
        blockedUserIds: JSON.parse(row.blocked_user_ids_json),
      };
      return Response.json({
        orgId,
        ...policy,
        isDefault: false,
        updatedByUserId: row.updated_by_user_id,
        updatedAt: row.updated_at,
      });
    }

    if (
      url.pathname === '/internal/skills/connector-access' &&
      request.method === 'PUT'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        actorUserId: string;
        policy: unknown;
      };
      const parsed = ConnectorAccessPolicySchema.safeParse(body.policy);
      if (!parsed.success) {
        return Response.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid connector access policy.' },
          { status: 400 },
        );
      }
      const normalized: ConnectorAccessPolicy = {
        allowedRoles: Array.from(new Set(parsed.data.allowedRoles)),
        allowedUserIds: Array.from(new Set(parsed.data.allowedUserIds)),
        blockedUserIds: Array.from(new Set(parsed.data.blockedUserIds)),
      };
      const nowIso = new Date().toISOString();

      this.ctx.storage.sql.exec(
        `INSERT INTO _step39_connector_access_policies (
           org_id, allowed_roles_json, allowed_user_ids_json,
           blocked_user_ids_json, updated_by_user_id, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id) DO UPDATE SET
           allowed_roles_json = excluded.allowed_roles_json,
           allowed_user_ids_json = excluded.allowed_user_ids_json,
           blocked_user_ids_json = excluded.blocked_user_ids_json,
           updated_by_user_id = excluded.updated_by_user_id,
           updated_at = excluded.updated_at`,
        body.orgId,
        JSON.stringify(normalized.allowedRoles),
        JSON.stringify(normalized.allowedUserIds),
        JSON.stringify(normalized.blockedUserIds),
        body.actorUserId,
        nowIso,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO _step33_security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata_json,
           retention_years, occurred_at
         ) VALUES (?, ?, ?, 'owner', 'connector_policy_updated', 'connector_policy', ?, 'completed', ?, ?, ?, ?)`,
        randomId('saud'),
        body.orgId,
        body.actorUserId,
        body.orgId,
        `Owner updated MCP connector access policy (allowedRoles=${normalized.allowedRoles.join(',') || 'none'})`,
        JSON.stringify({
          allowedRoles: normalized.allowedRoles,
          allowedUserCount: normalized.allowedUserIds.length,
          blockedUserCount: normalized.blockedUserIds.length,
        }),
        SECURITY_AUDIT_RETENTION_YEARS,
        nowIso,
      );

      return Response.json({
        orgId: body.orgId,
        ...normalized,
        isDefault: false,
        updatedByUserId: body.actorUserId,
        updatedAt: nowIso,
      });
    }

    // Step 47: Ensure sandbox tenant has deterministic baseline seed (idempotent)
    if (
      url.pathname === '/internal/sandbox/ensure-seeded' &&
      request.method === 'POST'
    ) {
      const body = z
        .object({ orgId: z.string().min(1) })
        .parse(await request.json());
      const guard = assertSandboxResetAllowed(body.orgId);
      if (!guard.allowed) {
        return Response.json(
          { error: guard.reason, code: guard.code },
          { status: 403 },
        );
      }
      const existing = await this.#ledger.listEntries(
        SANDBOX_TENANT_ORG_ID,
        SANDBOX_ACTIVE_PERIOD,
      );
      const seed = buildSandboxSeedDataset();
      if (existing.length === 0) {
        this.#ledger.resetSandboxOrgSeed({
          orgId: SANDBOX_TENANT_ORG_ID,
          periodMonth: seed.periodMonth,
          entries: seed.entries,
        });
      }
      return Response.json({
        orgId: SANDBOX_TENANT_ORG_ID,
        activePeriod: seed.periodMonth,
        seededEntryCount: seed.entries.length,
        openSuspenseCount: seed.entries.filter((e) => e.category === 'suspense')
          .length,
      });
    }

    // Step 47: Nightly / admin deterministic reset strictly for `org_ledger_desk_sandbox`
    if (
      url.pathname === '/internal/sandbox/reset' &&
      request.method === 'POST'
    ) {
      const body = z
        .object({
          orgId: z.string().min(1),
          triggeredBy: z.string().min(1).default('cron:0 4 * * *'),
        })
        .parse(await request.json());
      const guard = assertSandboxResetAllowed(body.orgId);
      if (!guard.allowed) {
        return Response.json(
          { error: guard.reason, code: guard.code },
          { status: 403 },
        );
      }
      const seed = buildSandboxSeedDataset();
      const result = this.#ledger.resetSandboxOrgSeed({
        orgId: SANDBOX_TENANT_ORG_ID,
        periodMonth: seed.periodMonth,
        entries: seed.entries,
      });
      const resetRunId = randomId('sbx_rst');
      const nowIso = new Date().toISOString();
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _step47_sandbox_reset_runs (
          reset_run_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL,
          triggered_by TEXT NOT NULL,
          seed_period TEXT NOT NULL,
          entries_seeded INTEGER NOT NULL,
          open_suspense_seeded INTEGER NOT NULL,
          wiped_mutations INTEGER NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(
        `INSERT INTO _step47_sandbox_reset_runs (
           reset_run_id, org_id, triggered_by, seed_period,
           entries_seeded, open_suspense_seeded, wiped_mutations, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        resetRunId,
        SANDBOX_TENANT_ORG_ID,
        body.triggeredBy,
        seed.periodMonth,
        result.entriesSeeded,
        result.openSuspenseSeeded,
        result.wipedProspectMutations ? 1 : 0,
        nowIso,
      );
      return Response.json({
        resetRunId,
        orgId: SANDBOX_TENANT_ORG_ID,
        triggeredBy: body.triggeredBy,
        seedPeriod: seed.periodMonth,
        entriesSeeded: result.entriesSeeded,
        openSuspenseSeeded: result.openSuspenseSeeded,
        wipedProspectMutations: result.wipedProspectMutations,
        resetAt: nowIso,
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}
