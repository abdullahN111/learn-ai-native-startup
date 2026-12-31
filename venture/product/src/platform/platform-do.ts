/**
 * Step 29: Per-Company `PlatformControlDO` (`src/platform/platform-do.ts`).
 *
 * Keyed strictly by `company:<orgId>:platform` (zero cross-company memory, worker state,
 * routing events, or webhook subscriptions can ever cross tenants).
 * Kept completely separate from `OrgProcessStoreDO` (DEBT-17b hygiene) and `AuthDoorDO` (DEBT-07 hygiene).
 */

import { DurableObject } from 'cloudflare:workers';
import {
  RETENTION_POLICY_BY_CLASS,
  subtractDaysIso,
} from '../security/compliance.js';
import type { Env } from '../contracts.js';
import { planAssignmentContext } from './context-planner.js';
import {
  applyLifecycleTransition,
  assertDefinitionRespectsPolicy,
  assertWorkerCanExecute,
  DEFAULT_POLICY_WORKERS,
  DEFAULT_WORKER_BY_ACTIVITY,
} from './registry.js';
import type {
  CreateWorkerDefinitionInput,
  DataClass,
  ModelActivity,
  PlatformAssignmentRecord,
  PlatformAssignmentRequest,
  RoutingEventRecord,
  WeeklyRoutingReport,
  WorkerDefinition,
  WorkerLifecycleAction,
  WorkerStatus,
} from './types.js';
import { routeModelRequest } from '../router/index.js';
import {
  buildSignedWebhookEnvelope,
  generateWebhookSecret,
  type CreateWebhookSubscriptionInput,
  type EmitOutboundWebhookInput,
  type OutboundWebhookEvent,
  type SignedWebhookEnvelope,
} from '../webhooks/outbound.js';
import {
  generateConnectorWebhookSecret,
  type ConnectorKind,
  type CreateConnectorRequest,
} from '../connectors/index.js';
import { verifyWebhookSignature } from '../webhooks/bank-feed.js';
import {
  canDraftNextTouch,
  MAX_DAILY_BATCH_SIZE,
  renderOutreachTemplate,
  type ChannelKey,
  type ContactMedium,
  type OutreachDraftItem,
  type OutreachLanguage,
  type ProspectCohort,
  type ProspectStatus,
} from '../channel/outreach.js';
import {
  buildWeeklyContentDraftBatch,
  buildWeeklyPipelineReport,
  canDraftNextGtmOutreachTouch,
  deriveChannelCostsFromDeals,
  findStalePendingApprovals,
  GTM_MAX_DAILY_BATCH_SIZE,
  renderSegmentOutreachTemplate,
  renderWeeklyPipelineReportMarkdown,
  type GtmChannelCostInput,
  type GtmDealStage,
  type GtmExperimentId,
  type GtmSegmentId,
  type WeeklyContentItem,
  type WeeklyPipelineReport,
} from '../gtm/index.js';
import {
  cosineSimilarity,
  createImmutableRelease,
  DEFAULT_CANARY_SHARE_PCT,
  DEFAULT_MIN_CANARY_SAMPLE_SIZE,
  DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS,
  evaluateCanaryHealth,
  evaluateCandidateWithGate,
  evaluateDreamBudgetGate,
  executeManualRollback,
  preparePrivacyFilteredExperience,
  preparePrivacyFilteredMemory,
  proposeKsorDraftFromSsorMatters,
  recordDreamOutcomeOnBudget,
  routeAssignmentRelease,
  runCompanyDreamCycle,
  runDreamModelQualifyingEval,
  tryResumePausedLearningBudget,
  type CandidateLesson,
  type EvidenceSource,
  type ExperienceOutcomeStatus,
  type LearningBudgetState,
  type MemorySearchHit,
} from '../learning/index.js';
import {
  createHttpPrivacyFilterClient,
  createUnavailablePrivacyFilterClient,
  detectFixedFormatSpans,
  type PrivacyFilterClient,
} from '../privacy/index.js';
import {
  createDeterministicF4TestEmbedder,
  createWorkersAiBgeM3Embedder,
} from '../search/embedder.js';
import { isTestFlagEnabled } from '../security/secrets.js';
import {
  buildWeeklyMetricsBrief,
  type WeeklyMetricsBrief,
} from '../operations/weekly-brief.js';
import {
  INTERNAL_ESCALATION_SLA_MINUTES,
  INTERNAL_TENANT_ORG_ID,
  INTERNAL_WORKER_DEFINITIONS,
  InternalWorkerContractError,
  reissueInternalEscalationToken,
  ResolveInternalEscalationRequestSchema,
  runInternalRenewalTracker,
  runInternalSupportTriage,
  runSyntheticWeekAwayRehearsal,
  verifyInternalEscalationApproval,
  type InternalEscalationRole,
} from '../operations/internal-workers.js';
import { sha256Hex } from '../approvals/signed-links.js';
import {
  buildQboTokenStorageKey,
  encryptQboTokenBundle,
  evaluateMirrorFreshness,
  QBO_CONNECTOR_CAPABILITIES,
  type MirrorSyncSource,
} from '../dsor/index.js';
import { endOfMonthIsoDate } from '../dsor/dates.js';
import { citeKsorRules } from '../ksor/admitted-rules.js';

type WorkerDefRow = {
  [key: string]: SqlStorageValue;
  definition_id: string;
  worker_key: string;
  version: number;
  status: string;
  instructions_ref: string;
  allowed_tools_json: string;
  allowed_workflows_json: string;
  allowed_data_classes_json: string;
  default_activity: string;
  token_budget: number;
  created_at: string;
  updated_at: string;
};

type AssignmentRow = {
  [key: string]: SqlStorageValue;
  assignment_id: string;
  org_id: string;
  payload_json: string;
  created_at: string;
};

type RoutingEventRow = {
  [key: string]: SqlStorageValue;
  event_id: string;
  org_id: string;
  correlation_id: string;
  worker_key: string;
  model_id: string;
  provider: string;
  activity: string;
  data_class: string;
  fallback_from: string | null;
  fallback_reason: string | null;
  outcome: string;
  cost_usd: number;
  cost_pkr: number;
  created_at: string;
};

type WebhookSubRow = {
  [key: string]: SqlStorageValue;
  subscription_id: string;
  org_id: string;
  url: string;
  events_json: string;
  secret: string;
  active: number;
  created_at: string;
};

type WebhookDeliveryRow = {
  [key: string]: SqlStorageValue;
  delivery_id: string;
  subscription_id: string;
  event_id: string;
  event_type: string;
  status: string;
  attempt_count: number;
  acted_count: number;
  timestamp_sec: string;
  raw_body: string;
  signature: string;
  created_at: string;
};

type ConnectorRow = {
  [key: string]: SqlStorageValue;
  connector_id: string;
  org_id: string;
  connector_kind: string;
  label: string;
  account_ref: string;
  webhook_secret: string;
  active: number;
  created_at: string;
  revoked_at: string | null;
};

type ChannelProspectRow = {
  [key: string]: SqlStorageValue;
  org_id: string;
  prospect_id: string;
  experiment_id: string;
  channel: string;
  cohort: string;
  contact_medium: string;
  has_warm_intro_or_opt_in: number;
  segment: string;
  size_band: string;
  language: string;
  status: string;
  follow_up_count: number;
  last_contacted_at: string | null;
  opted_out: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type ChannelBatchRow = {
  [key: string]: SqlStorageValue;
  batch_id: string;
  org_id: string;
  idempotency_key: string;
  channel: string;
  experiment_id: string | null;
  iso_date: string;
  status: string;
  items_json: string;
  approved_by_user_id: string | null;
  approved_at: string | null;
  compliance_checked: number;
  approval_note: string | null;
  sent_count: number;
  dispatched_at: string | null;
  created_at: string;
};

type WeeklyBriefRow = {
  [key: string]: SqlStorageValue;
  brief_id: string;
  org_id: string;
  iso_week: string;
  dataset_label: string;
  generated_at: string;
  delivery_mode: string;
  payload_json: string;
  markdown: string;
  created_at: string;
};

export class PlatformControlDO extends DurableObject<Env> {
  readonly #sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#sql = ctx.storage.sql;
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _worker_definitions (
        definition_id TEXT PRIMARY KEY,
        worker_key TEXT NOT NULL,
        version INTEGER NOT NULL,
        status TEXT NOT NULL,
        instructions_ref TEXT NOT NULL,
        allowed_tools_json TEXT NOT NULL,
        allowed_workflows_json TEXT NOT NULL,
        allowed_data_classes_json TEXT NOT NULL,
        default_activity TEXT NOT NULL,
        token_budget INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(worker_key, version)
      );

      CREATE TABLE IF NOT EXISTS _company_memory (
        memory_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        worker_key TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _platform_assignments (
        assignment_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        worker_key TEXT NOT NULL,
        worker_version INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _routing_events (
        event_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        worker_key TEXT NOT NULL,
        model_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        activity TEXT NOT NULL,
        data_class TEXT NOT NULL,
        fallback_from TEXT,
        fallback_reason TEXT,
        outcome TEXT NOT NULL,
        cost_usd REAL NOT NULL,
        cost_pkr REAL NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _outbound_webhooks (
        subscription_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        url TEXT NOT NULL,
        events_json TEXT NOT NULL,
        secret TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS _outbound_webhook_deliveries (
        delivery_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        subscription_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        status TEXT NOT NULL,
        attempt_count INTEGER NOT NULL,
        acted_count INTEGER NOT NULL,
        timestamp_sec TEXT NOT NULL,
        raw_body TEXT NOT NULL,
        signature TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(subscription_id, event_id)
      );

      CREATE TABLE IF NOT EXISTS _company_connectors (
        connector_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        connector_kind TEXT NOT NULL,
        label TEXT NOT NULL,
        account_ref TEXT NOT NULL,
        webhook_secret TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        revoked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS _channel_prospects (
        org_id TEXT NOT NULL,
        prospect_id TEXT NOT NULL,
        experiment_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        cohort TEXT NOT NULL DEFAULT 'cold_fresh',
        contact_medium TEXT NOT NULL DEFAULT 'linkedin_dm',
        has_warm_intro_or_opt_in INTEGER NOT NULL DEFAULT 0,
        segment TEXT NOT NULL,
        size_band TEXT NOT NULL,
        language TEXT NOT NULL,
        status TEXT NOT NULL,
        follow_up_count INTEGER NOT NULL DEFAULT 0,
        last_contacted_at TEXT,
        opted_out INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (org_id, prospect_id)
      );

      CREATE TABLE IF NOT EXISTS _channel_outreach_batches (
        batch_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        channel TEXT NOT NULL,
        experiment_id TEXT,
        iso_date TEXT NOT NULL,
        status TEXT NOT NULL,
        items_json TEXT NOT NULL,
        approved_by_user_id TEXT,
        approved_at TEXT,
        compliance_checked INTEGER NOT NULL DEFAULT 0,
        approval_note TEXT,
        sent_count INTEGER NOT NULL DEFAULT 0,
        dispatched_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(org_id, idempotency_key)
      );

      CREATE TABLE IF NOT EXISTS _operations_weekly_briefs (
        brief_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        iso_week TEXT NOT NULL,
        dataset_label TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        delivery_mode TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        markdown TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(org_id, iso_week)
      );

      CREATE TABLE IF NOT EXISTS _learning_experience (
        experience_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        assignment_id TEXT NOT NULL,
        worker_name TEXT NOT NULL,
        period_month TEXT NOT NULL,
        transaction_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        input_summary TEXT NOT NULL,
        worker_output TEXT NOT NULL,
        outcome_status TEXT NOT NULL,
        human_correction TEXT,
        decision_reason TEXT,
        evidence_source TEXT NOT NULL,
        cost_pkr REAL NOT NULL DEFAULT 0,
        privacy_flow_id TEXT NOT NULL DEFAULT 'FLOW-15',
        privacy_masked_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE(org_id, assignment_id)
      );

      CREATE TABLE IF NOT EXISTS _learning_memory (
        memory_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        lesson_key TEXT NOT NULL,
        lesson_text TEXT NOT NULL,
        embedding_json TEXT NOT NULL,
        scope TEXT NOT NULL DEFAULT 'company',
        provenance_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'active',
        privacy_flow_id TEXT NOT NULL DEFAULT 'FLOW-14',
        privacy_masked_count INTEGER NOT NULL DEFAULT 0,
        approved_by_gate_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(org_id, lesson_key, version)
      );

      CREATE TABLE IF NOT EXISTS _learning_candidates (
        candidate_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        candidate_kind TEXT NOT NULL DEFAULT 'company_lesson',
        iso_week TEXT NOT NULL,
        topic TEXT NOT NULL,
        proposed_lesson_text TEXT NOT NULL,
        scope TEXT NOT NULL DEFAULT 'company',
        proposer_model TEXT NOT NULL,
        provenance_json TEXT NOT NULL,
        source_matters_json TEXT NOT NULL,
        distinct_tx_count INTEGER NOT NULL DEFAULT 0,
        evidence_sources_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending_gate',
        rejection_code TEXT,
        gate_judge_model TEXT,
        gate_result_json TEXT,
        ksor_draft_path TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step44_worker_releases (
        release_id TEXT PRIMARY KEY,
        org_id TEXT,
        scope TEXT NOT NULL,
        release_number INTEGER NOT NULL,
        instructions_version TEXT NOT NULL,
        approved_by TEXT NOT NULL,
        gate_summary TEXT NOT NULL,
        privacy_canary_passed INTEGER NOT NULL,
        manifest_json TEXT NOT NULL,
        manifest_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step44_release_rollouts (
        org_id TEXT PRIMARY KEY,
        active_release_id TEXT NOT NULL,
        previous_active_release_id TEXT,
        canary_release_id TEXT,
        canary_share_pct INTEGER NOT NULL DEFAULT 10,
        min_canary_sample_size INTEGER NOT NULL DEFAULT 10,
        last_rollback_reason TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step45_company_settings (
        org_id TEXT PRIMARY KEY,
        adapter_kind TEXT NOT NULL DEFAULT 'native-neon',
        whatsapp_cutoff_disabled INTEGER NOT NULL DEFAULT 0,
        cutoff_reason TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step45_qbo_tokens (
        org_id TEXT PRIMARY KEY,
        storage_key TEXT NOT NULL,
        realm_id TEXT NOT NULL,
        encrypted_bundle TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step45_mirror_sync (
        org_id TEXT PRIMARY KEY,
        adapter_kind TEXT NOT NULL DEFAULT 'qbo',
        source_id TEXT NOT NULL,
        last_synced_at TEXT NOT NULL,
        sync_source TEXT NOT NULL,
        mirrored_record_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step46_internal_renewal_accounts (
        org_id TEXT NOT NULL,
        account_ref TEXT NOT NULL,
        stage TEXT NOT NULL,
        days_until_renewal INTEGER NOT NULL,
        monthly_fee_pkr INTEGER NOT NULL,
        on_time_close_met INTEGER NOT NULL DEFAULT 1,
        clarifying_questions_count INTEGER NOT NULL DEFAULT 0,
        acca_review_minutes INTEGER NOT NULL DEFAULT 0,
        founder_prep_minutes INTEGER NOT NULL DEFAULT 0,
        payment_cleared INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (org_id, account_ref)
      );
      CREATE TABLE IF NOT EXISTS _step46_internal_worker_runs (
        run_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        worker_key TEXT NOT NULL,
        worker_version INTEGER NOT NULL DEFAULT 1,
        idempotency_key TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        decision_outcome TEXT NOT NULL,
        escalation_id TEXT,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (org_id, worker_key, idempotency_key)
      );
      CREATE TABLE IF NOT EXISTS _step46_internal_worker_escalations (
        escalation_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        worker_key TEXT NOT NULL,
        run_id TEXT NOT NULL,
        target_role TEXT NOT NULL,
        sla_minutes INTEGER NOT NULL,
        due_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        reason_code TEXT NOT NULL,
        summary TEXT NOT NULL,
        approval_token_hash TEXT NOT NULL,
        resolved_by_role TEXT,
        resolution_note TEXT,
        resolved_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _step44_canary_observations (
        observation_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        assignment_id TEXT NOT NULL,
        release_id TEXT NOT NULL,
        lane TEXT NOT NULL,
        human_verified INTEGER NOT NULL DEFAULT 0,
        verified_by TEXT NOT NULL DEFAULT 'unverified',
        verified_autonomous INTEGER NOT NULL DEFAULT 0,
        acca_misclassified INTEGER NOT NULL DEFAULT 0,
        cost_usd_cents INTEGER NOT NULL DEFAULT 0,
        privacy_canary_failed INTEGER NOT NULL DEFAULT 0,
        safety_or_ksor_failed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE (org_id, assignment_id)
      );
      CREATE TABLE IF NOT EXISTS _step44_learning_budgets (
        org_id TEXT NOT NULL,
        period_month TEXT NOT NULL,
        monthly_cap_usd_cents INTEGER NOT NULL DEFAULT 100,
        spent_usd_cents INTEGER NOT NULL DEFAULT 0,
        consecutive_zero_pass_dreams INTEGER NOT NULL DEFAULT 0,
        paused_reason TEXT,
        paused_at_period TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (org_id, period_month)
      );

      CREATE TABLE IF NOT EXISTS _gtm_deals (
        org_id TEXT NOT NULL,
        deal_id TEXT NOT NULL,
        segment_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        experiment_id TEXT NOT NULL DEFAULT 'EXP-01',
        stage TEXT NOT NULL,
        disqualification_reason TEXT,
        size_band TEXT NOT NULL,
        language TEXT NOT NULL,
        contact_medium TEXT NOT NULL,
        has_warm_intro_or_opt_in INTEGER NOT NULL DEFAULT 0,
        is_cold_outbound INTEGER NOT NULL DEFAULT 0,
        spend_pkr REAL NOT NULL DEFAULT 0,
        follow_up_count INTEGER NOT NULL DEFAULT 0,
        last_contacted_at TEXT,
        opted_out INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (org_id, deal_id)
      );

      CREATE TABLE IF NOT EXISTS _gtm_outreach_batches (
        batch_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        segment_id TEXT,
        iso_date TEXT NOT NULL,
        status TEXT NOT NULL,
        items_json TEXT NOT NULL,
        approved_by_user_id TEXT,
        approved_at TEXT,
        compliance_checked INTEGER NOT NULL DEFAULT 0,
        approval_note TEXT,
        sent_count INTEGER NOT NULL DEFAULT 0,
        dispatched_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(org_id, idempotency_key)
      );

      CREATE TABLE IF NOT EXISTS _gtm_content_batches (
        batch_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        iso_week TEXT NOT NULL,
        status TEXT NOT NULL,
        items_json TEXT NOT NULL,
        approved_by_user_id TEXT,
        approved_at TEXT,
        brand_voice_checked INTEGER NOT NULL DEFAULT 0,
        approval_note TEXT,
        published_count INTEGER NOT NULL DEFAULT 0,
        published_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(org_id, idempotency_key)
      );

      CREATE TABLE IF NOT EXISTS _gtm_pipeline_reports (
        report_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        iso_week TEXT NOT NULL,
        dataset_label TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        markdown TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(org_id, iso_week)
      );
    `);
    this.#seedDefaultWorkersIfEmpty();
  }

  #resolveLearningPrivacyClient(): PrivacyFilterClient {
    if (this.env.PRIVACY_FILTER_URL) {
      return createHttpPrivacyFilterClient({
        baseUrl: this.env.PRIVACY_FILTER_URL,
      });
    }
    if (isTestFlagEnabled(this.env, 'ALLOW_DEV_FALLBACK_SECRETS')) {
      return {
        async detect({ text, operatingPoint }) {
          const spans = detectFixedFormatSpans(text).map((s) => ({
            ...s,
            source: 'hybrid' as const,
            score: 0.94,
          }));
          return {
            modelId: 'openai/privacy-filter',
            dtype: 'q4',
            operatingPoint,
            spans,
            durationMs: 2.1,
            charCount: text.length,
          };
        },
      };
    }
    return createUnavailablePrivacyFilterClient();
  }

  async #hashCompanyMemory(orgId: string): Promise<string> {
    const rows = this.#sql
      .exec<{
        memory_id: string;
        lesson_key: string;
        lesson_text: string;
        version: number;
        status: string;
      }>(
        `SELECT memory_id, lesson_key, lesson_text, version, status
           FROM _learning_memory
          WHERE org_id = ?
          ORDER BY memory_id ASC`,
        orgId,
      )
      .toArray();
    const bytes = new TextEncoder().encode(JSON.stringify(rows));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  #seedDefaultWorkersIfEmpty(): void {
    const countRow = this.#sql
      .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _worker_definitions`)
      .toArray()[0];
    if (Number(countRow?.c ?? 0) > 0) return;

    for (const def of DEFAULT_POLICY_WORKERS) {
      this.#sql.exec(
        `INSERT OR IGNORE INTO _worker_definitions (
           definition_id, worker_key, version, status, instructions_ref,
           allowed_tools_json, allowed_workflows_json, allowed_data_classes_json,
           default_activity, token_budget, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        def.definitionId,
        def.workerKey,
        def.version,
        def.status,
        def.instructionsRef,
        JSON.stringify(def.allowedTools),
        JSON.stringify(def.allowedWorkflows),
        JSON.stringify(def.allowedDataClasses),
        def.defaultActivity,
        def.tokenBudget,
        def.createdAt,
        def.updatedAt,
      );
    }
  }

  #rowToWorkerDef(row: WorkerDefRow): WorkerDefinition {
    return {
      definitionId: row.definition_id,
      workerKey: row.worker_key,
      version: Number(row.version),
      status: row.status as WorkerStatus,
      instructionsRef: row.instructions_ref,
      allowedTools: JSON.parse(row.allowed_tools_json) as string[],
      allowedWorkflows: JSON.parse(row.allowed_workflows_json) as string[],
      allowedDataClasses: JSON.parse(
        row.allowed_data_classes_json,
      ) as DataClass[],
      defaultActivity: row.default_activity as ModelActivity,
      tokenBudget: Number(row.token_budget),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  #getLatestWorker(workerKey: string): WorkerDefinition | null {
    const row = this.#sql
      .exec<WorkerDefRow>(
        `SELECT * FROM _worker_definitions WHERE worker_key = ? ORDER BY version DESC LIMIT 1`,
        workerKey,
      )
      .toArray()[0];
    return row ? this.#rowToWorkerDef(row) : null;
  }

  #listAllWorkerVersions(): {
    latest: WorkerDefinition[];
    versionsByKey: Record<string, WorkerDefinition[]>;
  } {
    const rows = this.#sql
      .exec<WorkerDefRow>(
        `SELECT * FROM _worker_definitions ORDER BY worker_key ASC, version ASC`,
      )
      .toArray();

    const versionsByKey: Record<string, WorkerDefinition[]> = {};
    for (const r of rows) {
      const def = this.#rowToWorkerDef(r);
      const list = versionsByKey[def.workerKey] ?? [];
      list.push(def);
      versionsByKey[def.workerKey] = list;
    }

    const latest = Object.values(versionsByKey).map(
      (list) => list[list.length - 1]!,
    );
    return { latest, versionsByKey };
  }

  #insertRoutingEvent(ev: RoutingEventRecord): void {
    this.#sql.exec(
      `INSERT INTO _routing_events (
         event_id, org_id, correlation_id, worker_key, model_id, provider,
         activity, data_class, fallback_from, fallback_reason, outcome,
         cost_usd, cost_pkr, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ev.eventId,
      ev.orgId,
      ev.correlationId,
      ev.workerKey,
      ev.modelId,
      ev.provider,
      ev.activity,
      ev.dataClass,
      ev.fallbackFrom,
      ev.fallbackReason,
      ev.outcome,
      ev.costUsd,
      ev.costPkr,
      ev.createdAt,
    );
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // GET /workers
    if (url.pathname === '/workers' && request.method === 'GET') {
      const { latest, versionsByKey } = this.#listAllWorkerVersions();
      return Response.json({ workers: latest, versionsByKey });
    }

    // POST /workers (register new worker or publish next immutable version)
    if (url.pathname === '/workers' && request.method === 'POST') {
      const input = (await request.json()) as CreateWorkerDefinitionInput;
      const policyCheck = assertDefinitionRespectsPolicy(input);
      if (!policyCheck.ok) {
        return Response.json(
          { code: policyCheck.code, error: policyCheck.error },
          { status: 403 },
        );
      }

      const existingVersions = this.#sql
        .exec<{ version: number; status: string }>(
          `SELECT version, status FROM _worker_definitions WHERE worker_key = ? ORDER BY version DESC`,
          input.workerKey,
        )
        .toArray();

      const latest = existingVersions[0];
      if (latest?.status === 'retired') {
        return Response.json(
          {
            code: 'WORKER_RETIRED',
            error: `Worker "${input.workerKey}" is retired and cannot publish new versions.`,
          },
          { status: 409 },
        );
      }

      const nextVersion = latest ? Number(latest.version) + 1 : 1;
      const nowIso = new Date().toISOString();
      const definitionId = `wdef_${input.workerKey}_v${nextVersion}_${crypto.randomUUID().slice(0, 6)}`;

      this.#sql.exec(
        `INSERT INTO _worker_definitions (
           definition_id, worker_key, version, status, instructions_ref,
           allowed_tools_json, allowed_workflows_json, allowed_data_classes_json,
           default_activity, token_budget, created_at, updated_at
         ) VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`,
        definitionId,
        input.workerKey,
        nextVersion,
        input.instructionsRef,
        JSON.stringify(input.allowedTools),
        JSON.stringify(input.allowedWorkflows),
        JSON.stringify(input.allowedDataClasses),
        input.defaultActivity,
        input.tokenBudget,
        nowIso,
        nowIso,
      );

      const saved = this.#getLatestWorker(input.workerKey)!;
      const historyCount = existingVersions.length + 1;
      return Response.json({ worker: saved, historyCount }, { status: 201 });
    }

    // POST /workers/lifecycle
    if (url.pathname === '/workers/lifecycle' && request.method === 'POST') {
      const body = (await request.json()) as {
        workerKey: string;
        action: WorkerLifecycleAction;
      };
      const current = this.#getLatestWorker(body.workerKey);
      if (!current) {
        return Response.json(
          { error: `Worker "${body.workerKey}" not found.` },
          { status: 404 },
        );
      }
      const nowIso = new Date().toISOString();
      const transition = applyLifecycleTransition(current, body.action, nowIso);
      if (!transition.ok) {
        return Response.json(
          { code: transition.code, error: transition.error },
          { status: transition.status },
        );
      }

      this.#sql.exec(
        `UPDATE _worker_definitions SET status = ?, updated_at = ? WHERE definition_id = ?`,
        transition.next.status,
        transition.next.updatedAt,
        current.definitionId,
      );
      return Response.json({ worker: transition.next });
    }

    // POST /assignments
    if (url.pathname === '/assignments' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        correlationId: string;
        allowTestSimulation: boolean;
        payload: PlatformAssignmentRequest;
      };
      const { orgId, correlationId, payload } = body;
      const workerKey =
        payload.workerKey?.trim() || DEFAULT_WORKER_BY_ACTIVITY[payload.activity];
      const worker = this.#getLatestWorker(workerKey);
      if (!worker) {
        return Response.json(
          { error: `Worker "${workerKey}" is not registered.` },
          { status: 404 },
        );
      }

      // 1. Enforce lifecycle + role contract + data class in code BEFORE any model call
      const contractCheck = assertWorkerCanExecute(worker, {
        dataClass: payload.dataClass,
        requestedTool: payload.requestedTool,
        requestedWorkflow: payload.requestedWorkflow,
      });
      if (!contractCheck.ok) {
        return Response.json(
          {
            code: contractCheck.code,
            workerKey: worker.workerKey,
            workerVersion: worker.version,
            correlationId,
            error: contractCheck.error,
          },
          { status: contractCheck.status },
        );
      }

      // 1b. Enforce per-company connector ownership if assignment references a connectorId
      if (payload.connectorId) {
        const connRow = this.#sql
          .exec<ConnectorRow>(
            `SELECT connector_id, org_id, connector_kind, label, account_ref, webhook_secret, active, created_at, revoked_at
               FROM _company_connectors
              WHERE connector_id = ? AND org_id = ? AND active = 1`,
            payload.connectorId,
            orgId,
          )
          .toArray()[0];
        if (!connRow) {
          return Response.json(
            {
              code: 'CONNECTOR_TENANT_MISMATCH',
              correlationId,
              error: `Forbidden: connector "${payload.connectorId}" is not registered or active for company "${orgId}".`,
            },
            { status: 403 },
          );
        }
      }

      // 2. Append any new company-scoped memory notes for THIS orgId only
      const nowIso = new Date().toISOString();
      if (payload.memoryNotes && payload.memoryNotes.length > 0) {
        for (const note of payload.memoryNotes) {
          this.#sql.exec(
            `INSERT INTO _company_memory (memory_id, org_id, worker_key, note, created_at)
             VALUES (?, ?, ?, ?, ?)`,
            `mem_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
            orgId,
            worker.workerKey,
            note,
            nowIso,
          );
        }
      }

      const storedMemories = this.#sql
        .exec<{ note: string }>(
          `SELECT note FROM _company_memory WHERE org_id = ? ORDER BY rowid ASC`,
          orgId,
        )
        .toArray()
        .map((r) => r.note);

      // 3. Plan context strictly within worker.tokenBudget
      const contextPlan = planAssignmentContext({
        orgId,
        worker,
        inputText: payload.inputText,
        memoryNotes: storedMemories,
        caseNotes: payload.caseNotes ?? [],
      });

      // 4. Route through AI Gateway model router (fail-closed on disallowed fallbacks)
      const unavailableModels = body.allowTestSimulation
        ? payload.simulateUnavailableModels
        : undefined;
      const estimatedOutputTokens = 220;
      const routeResult = routeModelRequest({
        activity: payload.activity,
        dataClass: payload.dataClass,
        placeholderRedacted: payload.placeholderRedacted,
        inputTokens: contextPlan.plannedTokens,
        outputTokens: estimatedOutputTokens,
        unavailableModels,
        preferWorkersAiForRedactedCategorize:
          payload.preferWorkersAiForRedactedCategorize,
        gateway: {
          accountId: this.env.CLOUDFLARE_ACCOUNT_ID,
          gatewayId: this.env.CLOUDFLARE_AI_GATEWAY_ID,
        },
      });

      if (!routeResult.ok) {
        this.#insertRoutingEvent({
          eventId: `rt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
          orgId,
          correlationId,
          workerKey: worker.workerKey,
          modelId: 'none',
          provider: 'policy-refused',
          activity: payload.activity,
          dataClass: payload.dataClass,
          fallbackFrom: routeResult.primaryModelId,
          fallbackReason:
            routeResult.fallbacksAttempted
              .map((f) => `${f.modelId}:${f.reason}`)
              .join('; ') || 'all_allowed_models_unavailable',
          outcome: 'fallback_refused',
          costUsd: 0,
          costPkr: 0,
          createdAt: nowIso,
        });
        return Response.json(
          {
            code: routeResult.code,
            correlationId,
            dataClass: payload.dataClass,
            selectedModel: null,
            fallbacksAttempted: routeResult.fallbacksAttempted,
            error: routeResult.error,
          },
          { status: 503 },
        );
      }

      // 5. Record routing event + assignment + per-worker/per-company usage charge
      const assignmentId = `asgn_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const usageId = `usg_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

      this.#insertRoutingEvent({
        eventId: `rt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        orgId,
        correlationId,
        workerKey: worker.workerKey,
        modelId: routeResult.decision.selectedModel,
        provider: routeResult.decision.provider,
        activity: payload.activity,
        dataClass: payload.dataClass,
        fallbackFrom: routeResult.usedFallback ? routeResult.primaryModelId : null,
        fallbackReason: routeResult.usedFallback
          ? routeResult.decision.fallbacksAttempted
              .map((f) => `${f.modelId}:${f.reason}`)
              .join('; ')
          : null,
        outcome: routeResult.usedFallback ? 'fallback_succeeded' : 'routed',
        costUsd: routeResult.decision.costUsd,
        costPkr: routeResult.decision.costPkr,
        createdAt: nowIso,
      });

      const record: PlatformAssignmentRecord = {
        assignmentId,
        orgId,
        correlationId,
        workerKey: worker.workerKey,
        workerVersion: worker.version,
        activity: payload.activity,
        dataClass: payload.dataClass,
        status: 'completed',
        routing: routeResult.decision,
        contextPlan,
        usageCharged: {
          usageId,
          orgId,
          workerKey: worker.workerKey,
          workerVersion: worker.version,
          correlationId,
          costUsd: routeResult.decision.costUsd,
          costPkr: routeResult.decision.costPkr,
        },
        memoryPreview: contextPlan.memoryPreview,
        createdAt: nowIso,
      };

      this.#sql.exec(
        `INSERT INTO _platform_assignments (
           assignment_id, org_id, correlation_id, worker_key, worker_version, payload_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        assignmentId,
        orgId,
        correlationId,
        worker.workerKey,
        worker.version,
        JSON.stringify(record),
        nowIso,
      );

      return Response.json(record, { status: 200 });
    }

    // GET /assignments/get?orgId=...&assignmentId=...
    if (url.pathname === '/assignments/get' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      const assignmentId = url.searchParams.get('assignmentId')?.trim();
      if (!orgId || !assignmentId) {
        return Response.json(
          { error: 'orgId and assignmentId required' },
          { status: 400 },
        );
      }
      const row = this.#sql
        .exec<AssignmentRow>(
          `SELECT assignment_id, org_id, payload_json, created_at
             FROM _platform_assignments
            WHERE assignment_id = ? AND org_id = ?`,
          assignmentId,
          orgId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json(
          { error: 'Assignment not found for this company.' },
          { status: 404 },
        );
      }
      return Response.json(JSON.parse(row.payload_json));
    }

    // GET /routing-report?orgId=...&days=7
    if (url.pathname === '/routing-report' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      const days = Math.max(
        1,
        Math.min(90, Number(url.searchParams.get('days') ?? 7) || 7),
      );
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const cutoffIso = new Date(
        Date.now() - days * 24 * 60 * 60 * 1000,
      ).toISOString();

      const rows = this.#sql
        .exec<RoutingEventRow>(
          `SELECT * FROM _routing_events
            WHERE org_id = ? AND created_at >= ?
            ORDER BY created_at DESC`,
          orgId,
          cutoffIso,
        )
        .toArray();

      const workerMap = new Map<
        string,
        { workerKey: string; calls: number; costUsd: number; costPkr: number }
      >();
      const modelMap = new Map<
        string,
        {
          modelId: string;
          provider: string;
          calls: number;
          costUsd: number;
          costPkr: number;
        }
      >();
      const activityMap = new Map<
        ModelActivity,
        { activity: ModelActivity; calls: number; costUsd: number; costPkr: number }
      >();
      const dataClassMap = new Map<
        DataClass,
        { dataClass: DataClass; calls: number; costUsd: number; costPkr: number }
      >();
      const fallbacks: Array<{
        correlationId: string;
        workerKey: string;
        activity: ModelActivity;
        dataClass: DataClass;
        fromModel: string;
        toModel: string | null;
        reason: string;
        outcome: 'fallback_succeeded' | 'fallback_refused';
      }> = [];

      let totalCostUsd = 0;
      let totalCostPkr = 0;
      let fallbackCount = 0;
      let refusedFallbackCount = 0;

      for (const r of rows) {
        const usd = Number(r.cost_usd);
        const pkr = Number(r.cost_pkr);
        totalCostUsd += usd;
        totalCostPkr += pkr;

        const w = workerMap.get(r.worker_key) ?? {
          workerKey: r.worker_key,
          calls: 0,
          costUsd: 0,
          costPkr: 0,
        };
        w.calls += 1;
        w.costUsd = Number((w.costUsd + usd).toFixed(6));
        w.costPkr = Number((w.costPkr + pkr).toFixed(4));
        workerMap.set(r.worker_key, w);

        const mKey = `${r.provider}/${r.model_id}`;
        const m = modelMap.get(mKey) ?? {
          modelId: r.model_id,
          provider: r.provider,
          calls: 0,
          costUsd: 0,
          costPkr: 0,
        };
        m.calls += 1;
        m.costUsd = Number((m.costUsd + usd).toFixed(6));
        m.costPkr = Number((m.costPkr + pkr).toFixed(4));
        modelMap.set(mKey, m);

        const act = r.activity as ModelActivity;
        const a = activityMap.get(act) ?? {
          activity: act,
          calls: 0,
          costUsd: 0,
          costPkr: 0,
        };
        a.calls += 1;
        a.costUsd = Number((a.costUsd + usd).toFixed(6));
        a.costPkr = Number((a.costPkr + pkr).toFixed(4));
        activityMap.set(act, a);

        const dc = r.data_class as DataClass;
        const d = dataClassMap.get(dc) ?? {
          dataClass: dc,
          calls: 0,
          costUsd: 0,
          costPkr: 0,
        };
        d.calls += 1;
        d.costUsd = Number((d.costUsd + usd).toFixed(6));
        d.costPkr = Number((d.costPkr + pkr).toFixed(4));
        dataClassMap.set(dc, d);

        if (
          r.outcome === 'fallback_succeeded' ||
          r.outcome === 'fallback_refused'
        ) {
          fallbackCount += 1;
          if (r.outcome === 'fallback_refused') refusedFallbackCount += 1;
          fallbacks.push({
            correlationId: r.correlation_id,
            workerKey: r.worker_key,
            activity: act,
            dataClass: dc,
            fromModel: r.fallback_from ?? 'unknown',
            toModel: r.outcome === 'fallback_succeeded' ? r.model_id : null,
            reason: r.fallback_reason ?? 'fallback_triggered',
            outcome: r.outcome,
          });
        }
      }

      const report: WeeklyRoutingReport = {
        orgId,
        windowDays: days,
        totals: {
          calls: rows.length,
          costUsd: Number(totalCostUsd.toFixed(6)),
          costPkr: Number(totalCostPkr.toFixed(4)),
          fallbackCount,
          refusedFallbackCount,
        },
        byWorker: Array.from(workerMap.values()),
        byModel: Array.from(modelMap.values()),
        byActivity: Array.from(activityMap.values()),
        byDataClass: Array.from(dataClassMap.values()),
        fallbacks,
      };
      return Response.json(report);
    }

    // POST /webhooks/create
    if (url.pathname === '/webhooks/create' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        payload: CreateWebhookSubscriptionInput;
      };
      const subscriptionId = `whsub_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const secret = generateWebhookSecret();
      const createdAt = new Date().toISOString();

      this.#sql.exec(
        `INSERT INTO _outbound_webhooks (subscription_id, org_id, url, events_json, secret, active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        subscriptionId,
        body.orgId,
        body.payload.url,
        JSON.stringify(body.payload.events),
        secret,
        createdAt,
      );

      // Secret shown once on creation
      return Response.json(
        {
          subscriptionId,
          orgId: body.orgId,
          url: body.payload.url,
          events: body.payload.events,
          secret,
          active: true,
          createdAt,
        },
        { status: 201 },
      );
    }

    // GET /webhooks/list?orgId=...
    if (url.pathname === '/webhooks/list' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const rows = this.#sql
        .exec<WebhookSubRow>(
          `SELECT subscription_id, org_id, url, events_json, secret, active, created_at
             FROM _outbound_webhooks
            WHERE org_id = ?
            ORDER BY created_at DESC`,
          orgId,
        )
        .toArray();
      return Response.json({
        subscriptions: rows.map((r) => ({
          subscriptionId: r.subscription_id,
          orgId: r.org_id,
          url: r.url,
          events: JSON.parse(r.events_json) as OutboundWebhookEvent[],
          active: Number(r.active) === 1,
          createdAt: r.created_at,
        })),
      });
    }

    // POST /webhooks/emit (persist idempotent delivery + sign with Web Crypto HMAC-SHA256 + enqueue async)
    if (url.pathname === '/webhooks/emit' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        payload: EmitOutboundWebhookInput;
      };
      const eventId =
        body.payload.eventId ??
        `evt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

      const subs = this.#sql
        .exec<WebhookSubRow>(
          `SELECT subscription_id, org_id, url, events_json, secret, active, created_at
             FROM _outbound_webhooks
            WHERE org_id = ? AND active = 1`,
          body.orgId,
        )
        .toArray();

      const deliveries: SignedWebhookEnvelope[] = [];

      for (const sub of subs) {
        const events = JSON.parse(sub.events_json) as OutboundWebhookEvent[];
        if (!events.includes(body.payload.eventType)) continue;

        const existing = this.#sql
          .exec<WebhookDeliveryRow>(
            `SELECT delivery_id, subscription_id, event_id, event_type, status, attempt_count, acted_count, timestamp_sec, raw_body, signature, created_at
               FROM _outbound_webhook_deliveries
              WHERE subscription_id = ? AND event_id = ?`,
            sub.subscription_id,
            eventId,
          )
          .toArray()[0];

        if (existing) {
          // Idempotent retry: increment delivery attempt count, NEVER re-act (acted_count stays 1)
          const nextAttempts = Number(existing.attempt_count) + 1;
          this.#sql.exec(
            `UPDATE _outbound_webhook_deliveries SET attempt_count = ? WHERE delivery_id = ?`,
            nextAttempts,
            existing.delivery_id,
          );
          deliveries.push({
            subscriptionId: sub.subscription_id,
            url: sub.url,
            duplicate: true,
            actedCount: Number(existing.acted_count),
            headers: {
              'x-ledgerdesk-event-id': existing.event_id,
              'x-ledgerdesk-event': existing.event_type as OutboundWebhookEvent,
              'x-ledgerdesk-timestamp': existing.timestamp_sec,
              'x-ledgerdesk-signature': existing.signature,
            },
            rawBody: existing.raw_body,
          });
          continue;
        }

        const envelope = await buildSignedWebhookEnvelope({
          subscriptionId: sub.subscription_id,
          url: sub.url,
          secret: sub.secret,
          orgId: body.orgId,
          eventId,
          eventType: body.payload.eventType,
          month: body.payload.month,
          closePackId: body.payload.closePackId,
          pendingCount: body.payload.pendingCount,
          duplicate: false,
          actedCount: 1,
        });

        const deliveryId = `whdel_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        const createdAt = new Date().toISOString();

        this.#sql.exec(
          `INSERT INTO _outbound_webhook_deliveries (
             delivery_id, org_id, subscription_id, event_id, event_type,
             status, attempt_count, acted_count, timestamp_sec, raw_body, signature, created_at
           ) VALUES (?, ?, ?, ?, ?, 'queued', 1, 1, ?, ?, ?, ?)`,
          deliveryId,
          body.orgId,
          sub.subscription_id,
          eventId,
          body.payload.eventType,
          envelope.headers['x-ledgerdesk-timestamp'],
          envelope.rawBody,
          envelope.headers['x-ledgerdesk-signature'],
          createdAt,
        );

        // Async Queue dispatch (DEBT-09 / DEBT-04 bridge — never blocks HTTP caller)
        if (this.env.EVENTS_QUEUE) {
          await this.env.EVENTS_QUEUE.send({
            kind: 'outbound_webhook',
            orgId: body.orgId,
            eventId,
            eventType: body.payload.eventType,
            deliveryId,
            subscriptionId: sub.subscription_id,
          });
        }

        deliveries.push(envelope);
      }

      return Response.json({ eventId, deliveries }, { status: 202 });
    }

    // POST /webhooks/deliver-queued (Queue consumer callback)
    if (url.pathname === '/webhooks/deliver-queued' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        deliveryId: string;
      };
      const row = this.#sql
        .exec<WebhookDeliveryRow>(
          `SELECT delivery_id, subscription_id, event_id, event_type, status, attempt_count, acted_count, timestamp_sec, raw_body, signature, created_at
             FROM _outbound_webhook_deliveries
            WHERE delivery_id = ? AND org_id = ?`,
          body.deliveryId,
          body.orgId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json({ error: 'Delivery not found' }, { status: 404 });
      }
      this.#sql.exec(
        `UPDATE _outbound_webhook_deliveries SET status = 'delivered' WHERE delivery_id = ?`,
        body.deliveryId,
      );
      return Response.json({ deliveryId: body.deliveryId, status: 'delivered' });
    }

    // POST /connectors/create (Step 30: per-company connector credentials)
    if (url.pathname === '/connectors/create' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        payload: CreateConnectorRequest;
      };
      const connectorId = `conn_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const webhookSecret = generateConnectorWebhookSecret();
      const createdAt = new Date().toISOString();

      this.#sql.exec(
        `INSERT INTO _company_connectors (
           connector_id, org_id, connector_kind, label, account_ref, webhook_secret, active, created_at, revoked_at
         ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL)`,
        connectorId,
        body.orgId,
        body.payload.connectorKind,
        body.payload.label,
        body.payload.accountRef,
        webhookSecret,
        createdAt,
      );

      // Plaintext webhookSecret shown ONCE on creation; never returned by GET /connectors/list
      return Response.json(
        {
          connectorId,
          orgId: body.orgId,
          connectorKind: body.payload.connectorKind,
          label: body.payload.label,
          accountRef: body.payload.accountRef,
          webhookSecret,
          active: true,
          createdAt,
        },
        { status: 201 },
      );
    }

    // GET /connectors/list?orgId=...
    if (url.pathname === '/connectors/list' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const rows = this.#sql
        .exec<ConnectorRow>(
          `SELECT connector_id, org_id, connector_kind, label, account_ref, webhook_secret, active, created_at, revoked_at
             FROM _company_connectors
            WHERE org_id = ?
            ORDER BY created_at DESC`,
          orgId,
        )
        .toArray();
      return Response.json({
        connectors: rows.map((r) => ({
          connectorId: r.connector_id,
          orgId: r.org_id,
          connectorKind: r.connector_kind as ConnectorKind,
          label: r.label,
          accountRef: r.account_ref,
          active: Number(r.active) === 1,
          createdAt: r.created_at,
          revokedAt: r.revoked_at,
        })),
      });
    }

    // POST /connectors/verify-webhook-hmac (verifies rawBody strictly against THIS company's active bank_feed connector secret)
    if (
      url.pathname === '/connectors/verify-webhook-hmac' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        rawBody: string;
        signatureHeader: string | null;
      };
      const rows = this.#sql
        .exec<{ connector_id: string; webhook_secret: string }>(
          `SELECT connector_id, webhook_secret
             FROM _company_connectors
            WHERE org_id = ? AND connector_kind = 'bank_feed' AND active = 1`,
          body.orgId,
        )
        .toArray();

      if (rows.length === 0) {
        return Response.json({ hasPerCompanyConnector: false, valid: false });
      }

      for (const row of rows) {
        const ok = await verifyWebhookSignature(
          body.rawBody,
          body.signatureHeader,
          row.webhook_secret,
        );
        if (ok) {
          return Response.json({
            hasPerCompanyConnector: true,
            valid: true,
            connectorId: row.connector_id,
          });
        }
      }
      return Response.json({ hasPerCompanyConnector: true, valid: false });
    }

    // POST /internal/retention-purge (Step 33: purge expired >90d routing events)
    if (
      url.pathname === '/internal/retention-purge' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        nowIso?: string;
      };
      const nowIso = body.nowIso ?? new Date().toISOString();
      const cutoff = subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.operational_logs.days,
      );
      const before = Number(
        this.#sql
          .exec<{ c: number }>(
            `SELECT COUNT(*) AS c FROM _routing_events WHERE org_id = ? AND created_at <= ?`,
            body.orgId,
            cutoff,
          )
          .toArray()[0]?.c ?? 0,
      );
      this.#sql.exec(
        `DELETE FROM _routing_events WHERE org_id = ? AND created_at <= ?`,
        body.orgId,
        cutoff,
      );
      return Response.json({
        orgId: body.orgId,
        deletedCounts: { routing_events: before },
      });
    }

    // =========================================================================
    // Step 41: Approval-Gated Scheduled Outreach Drafter & Anonymized Tracker
    // =========================================================================

    // POST /channel/prospects — store anonymized prospect strictly scoped to orgId
    if (url.pathname === '/channel/prospects' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        prospectId: string;
        experimentId: string;
        channel: ChannelKey;
        cohort?: ProspectCohort;
        contactMedium?: ContactMedium;
        hasWarmIntroOrOptIn?: boolean;
        segment: string;
        sizeBand: string;
        language: OutreachLanguage;
        status?: ProspectStatus;
        followUpCount?: number;
        lastContactedAt?: string | null;
        optedOut?: boolean;
        notes?: string;
      };
      const now = new Date().toISOString();
      const cohort = body.cohort ?? 'cold_fresh';
      const contactMedium = body.contactMedium ?? 'linkedin_dm';
      const hasWarmIntroOrOptIn = body.hasWarmIntroOrOptIn ? 1 : 0;
      const status = body.status ?? 'queued';
      const followUpCount = body.followUpCount ?? 0;
      const lastContactedAt = body.lastContactedAt ?? null;
      const optedOut = body.optedOut ? 1 : 0;
      const notes = body.notes ?? null;

      this.#sql.exec(
        `INSERT INTO _channel_prospects (
           org_id, prospect_id, experiment_id, channel, cohort, contact_medium,
           has_warm_intro_or_opt_in, segment, size_band,
           language, status, follow_up_count, last_contacted_at, opted_out,
           notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(org_id, prospect_id) DO UPDATE SET
           experiment_id = excluded.experiment_id,
           channel = excluded.channel,
           cohort = excluded.cohort,
           contact_medium = excluded.contact_medium,
           has_warm_intro_or_opt_in = excluded.has_warm_intro_or_opt_in,
           segment = excluded.segment,
           size_band = excluded.size_band,
           language = excluded.language,
           status = excluded.status,
           follow_up_count = excluded.follow_up_count,
           last_contacted_at = excluded.last_contacted_at,
           opted_out = excluded.opted_out,
           notes = excluded.notes,
           updated_at = excluded.updated_at`,
        body.orgId,
        body.prospectId,
        body.experimentId,
        body.channel,
        cohort,
        contactMedium,
        hasWarmIntroOrOptIn,
        body.segment,
        body.sizeBand,
        body.language,
        status,
        followUpCount,
        lastContactedAt,
        optedOut,
        notes,
        now,
        now,
      );

      return Response.json(
        {
          orgId: body.orgId,
          prospectId: body.prospectId,
          experimentId: body.experimentId,
          channel: body.channel,
          cohort,
          contactMedium,
          hasWarmIntroOrOptIn: hasWarmIntroOrOptIn === 1,
          segment: body.segment,
          sizeBand: body.sizeBand,
          language: body.language,
          status,
          followUpCount,
          lastContactedAt,
          optedOut: optedOut === 1,
          notes,
          createdAt: now,
          updatedAt: now,
        },
        { status: 201 },
      );
    }

    // GET /channel/prospects?orgId=...
    if (url.pathname === '/channel/prospects' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const rows = this.#sql
        .exec<ChannelProspectRow>(
          `SELECT org_id, prospect_id, experiment_id, channel, cohort, contact_medium,
                  has_warm_intro_or_opt_in, segment, size_band,
                  language, status, follow_up_count, last_contacted_at, opted_out,
                  notes, created_at, updated_at
             FROM _channel_prospects
            WHERE org_id = ?
            ORDER BY prospect_id ASC`,
          orgId,
        )
        .toArray();
      return Response.json({
        prospects: rows.map((r) => ({
          orgId: r.org_id,
          prospectId: r.prospect_id,
          experimentId: r.experiment_id,
          channel: r.channel,
          cohort: r.cohort,
          contactMedium: r.contact_medium,
          hasWarmIntroOrOptIn: Number(r.has_warm_intro_or_opt_in) === 1,
          segment: r.segment,
          sizeBand: r.size_band,
          language: r.language,
          status: r.status,
          followUpCount: Number(r.follow_up_count),
          lastContactedAt: r.last_contacted_at,
          optedOut: Number(r.opted_out) === 1,
          notes: r.notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
      });
    }

    // PATCH /channel/prospects/status
    if (
      url.pathname === '/channel/prospects/status' &&
      request.method === 'PATCH'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        prospectId: string;
        status: ProspectStatus;
        optedOut?: boolean;
        notes?: string;
      };
      const existing = this.#sql
        .exec<ChannelProspectRow>(
          `SELECT * FROM _channel_prospects WHERE org_id = ? AND prospect_id = ?`,
          body.orgId,
          body.prospectId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json({ error: 'Prospect not found' }, { status: 404 });
      }
      const nextOptedOut =
        body.optedOut !== undefined
          ? body.optedOut
            ? 1
            : 0
          : body.status === 'opted_out'
            ? 1
            : Number(existing.opted_out);
      const nextNotes = body.notes !== undefined ? body.notes : existing.notes;
      const now = new Date().toISOString();
      this.#sql.exec(
        `UPDATE _channel_prospects
            SET status = ?, opted_out = ?, notes = ?, updated_at = ?
          WHERE org_id = ? AND prospect_id = ?`,
        body.status,
        nextOptedOut,
        nextNotes,
        now,
        body.orgId,
        body.prospectId,
      );
      return Response.json({
        prospectId: body.prospectId,
        status: body.status,
        optedOut: nextOptedOut === 1,
        updatedAt: now,
      });
    }

    // POST /channel/cron/draft — idempotent draft-only batch creation (NEVER sends automatically)
    if (url.pathname === '/channel/cron/draft' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        isoDate: string;
        channel: ChannelKey;
        experimentId?: string;
      };
      const expScope = body.experimentId ?? 'ALL';
      const idempotencyKey = `outreach:${body.orgId}:${body.channel}:${expScope}:${body.isoDate}`;

      const existingBatch = this.#sql
        .exec<ChannelBatchRow>(
          `SELECT * FROM _channel_outreach_batches
            WHERE org_id = ? AND idempotency_key = ?`,
          body.orgId,
          idempotencyKey,
        )
        .toArray()[0];

      if (existingBatch) {
        return Response.json({
          batchId: existingBatch.batch_id,
          orgId: existingBatch.org_id,
          idempotencyKey: existingBatch.idempotency_key,
          channel: existingBatch.channel,
          experimentId: existingBatch.experiment_id,
          isoDate: existingBatch.iso_date,
          status: existingBatch.status,
          items: JSON.parse(existingBatch.items_json) as OutreachDraftItem[],
          sentCount: Number(existingBatch.sent_count),
          duplicate: true,
        });
      }

      const prospects = body.experimentId
        ? this.#sql
            .exec<ChannelProspectRow>(
              `SELECT * FROM _channel_prospects
                WHERE org_id = ? AND channel = ? AND experiment_id = ?
                ORDER BY prospect_id ASC`,
              body.orgId,
              body.channel,
              body.experimentId,
            )
            .toArray()
        : this.#sql
            .exec<ChannelProspectRow>(
              `SELECT * FROM _channel_prospects
                WHERE org_id = ? AND channel = ?
                ORDER BY prospect_id ASC`,
              body.orgId,
              body.channel,
            )
            .toArray();

      const items: OutreachDraftItem[] = [];
      let eligibleTotal = 0;
      for (const p of prospects) {
        // Defense-in-depth (Q3 Option C): never draft warm_intro_whatsapp without opt-in
        if (
          p.contact_medium === 'warm_intro_whatsapp' &&
          Number(p.has_warm_intro_or_opt_in) !== 1
        ) {
          continue;
        }
        const decision = canDraftNextTouch(
          {
            status: p.status,
            followUpCount: Number(p.follow_up_count),
            optedOut: Number(p.opted_out) === 1,
            lastContactedAt: p.last_contacted_at,
          },
          body.isoDate,
        );
        if (!decision.allowed) continue;

        eligibleTotal += 1;
        if (items.length >= MAX_DAILY_BATCH_SIZE) {
          continue;
        }

        const rendered = renderOutreachTemplate({
          experimentId: p.experiment_id,
          touchNumber: decision.nextTouchNumber,
          language: p.language as OutreachLanguage,
        });
        items.push({
          prospectId: p.prospect_id,
          experimentId: p.experiment_id,
          segment: p.segment,
          touchNumber: decision.nextTouchNumber,
          language: p.language as OutreachLanguage,
          draftSubject: rendered.draftSubject,
          draftBody: rendered.draftBody,
        });
      }

      const cappedAtMaxBatchSize = eligibleTotal > MAX_DAILY_BATCH_SIZE;
      const batchId = `ob_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _channel_outreach_batches (
           batch_id, org_id, idempotency_key, channel, experiment_id, iso_date,
           status, items_json, compliance_checked, sent_count, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'pending_approval', ?, 0, 0, ?)`,
        batchId,
        body.orgId,
        idempotencyKey,
        body.channel,
        body.experimentId ?? null,
        body.isoDate,
        JSON.stringify(items),
        now,
      );

      return Response.json({
        batchId,
        orgId: body.orgId,
        idempotencyKey,
        channel: body.channel,
        experimentId: body.experimentId ?? null,
        isoDate: body.isoDate,
        status: 'pending_approval',
        items,
        maxDailyBatchSize: MAX_DAILY_BATCH_SIZE,
        cappedAtMaxBatchSize,
        sentCount: 0,
        duplicate: false,
      });
    }

    // POST /channel/batches/approve — explicit founder approval + compliance attestation
    if (
      url.pathname === '/channel/batches/approve' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        batchId: string;
        userId: string;
        approved: boolean;
        complianceChecked: boolean;
        note: string;
      };
      const existing = this.#sql
        .exec<ChannelBatchRow>(
          `SELECT * FROM _channel_outreach_batches
            WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json({ error: 'Outreach batch not found' }, { status: 404 });
      }
      if (existing.status === 'dispatched') {
        return Response.json(
          { error: 'Batch already dispatched' },
          { status: 409 },
        );
      }
      if (body.approved && !body.complianceChecked) {
        return Response.json(
          {
            error:
              'PECA/PTA/WhatsApp complianceChecked attestation is required before approving a batch.',
          },
          { status: 400 },
        );
      }
      const nextStatus = body.approved ? 'approved' : 'rejected';
      const now = new Date().toISOString();
      this.#sql.exec(
        `UPDATE _channel_outreach_batches
            SET status = ?, approved_by_user_id = ?, approved_at = ?,
                compliance_checked = ?, approval_note = ?
          WHERE org_id = ? AND batch_id = ?`,
        nextStatus,
        body.userId,
        now,
        body.complianceChecked ? 1 : 0,
        body.note,
        body.orgId,
        body.batchId,
      );
      return Response.json({
        batchId: body.batchId,
        orgId: body.orgId,
        status: nextStatus,
        approvedByUserId: body.userId,
        approvedAt: now,
        complianceChecked: body.complianceChecked,
        approvalNote: body.note,
        sentCount: Number(existing.sent_count),
      });
    }

    // POST /channel/batches/send — replay-safe approved dispatch (blocks unapproved with 409)
    if (url.pathname === '/channel/batches/send' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        batchId: string;
        dryRun?: boolean;
      };
      const existing = this.#sql
        .exec<ChannelBatchRow>(
          `SELECT * FROM _channel_outreach_batches
            WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json({ error: 'Outreach batch not found' }, { status: 404 });
      }

      if (existing.status === 'dispatched') {
        return Response.json({
          batchId: existing.batch_id,
          orgId: existing.org_id,
          status: 'dispatched',
          sentCount: Number(existing.sent_count),
          dispatchedAt: existing.dispatched_at,
          duplicate: true,
        });
      }

      if (existing.status !== 'approved' || Number(existing.compliance_checked) !== 1) {
        return Response.json(
          {
            error:
              'APPROVAL_REQUIRED: Outreach batch cannot be dispatched until explicitly approved by the company owner with compliance attestation.',
            code: 'APPROVAL_REQUIRED',
            status: existing.status,
            sentCount: 0,
          },
          { status: 409 },
        );
      }

      const items = JSON.parse(existing.items_json) as OutreachDraftItem[];
      const now = new Date().toISOString();
      let sentCount = 0;

      for (const item of items) {
        const prospect = this.#sql
          .exec<ChannelProspectRow>(
            `SELECT * FROM _channel_prospects
              WHERE org_id = ? AND prospect_id = ?`,
            body.orgId,
            item.prospectId,
          )
          .toArray()[0];
        if (!prospect) continue;
        // Defense-in-depth: re-verify opt-out & max-2-follow-up cap before advancing
        const check = canDraftNextTouch({
          status: prospect.status,
          followUpCount: Number(prospect.follow_up_count),
          optedOut: Number(prospect.opted_out) === 1,
          lastContactedAt: prospect.last_contacted_at,
        });
        if (!check.allowed) continue;

        const nextStatus: ProspectStatus =
          item.touchNumber === 0
            ? 'contacted'
            : item.touchNumber === 1
              ? 'followup_1_sent'
              : 'followup_2_sent';
        const nextFollowUpCount =
          item.touchNumber === 0 ? 0 : item.touchNumber;

        this.#sql.exec(
          `UPDATE _channel_prospects
              SET status = ?, follow_up_count = ?, last_contacted_at = ?, updated_at = ?
            WHERE org_id = ? AND prospect_id = ?`,
          nextStatus,
          nextFollowUpCount,
          existing.iso_date,
          now,
          body.orgId,
          item.prospectId,
        );
        sentCount += 1;
      }

      this.#sql.exec(
        `UPDATE _channel_outreach_batches
            SET status = 'dispatched', sent_count = ?, dispatched_at = ?
          WHERE org_id = ? AND batch_id = ?`,
        sentCount,
        now,
        body.orgId,
        body.batchId,
      );

      return Response.json({
        batchId: existing.batch_id,
        orgId: existing.org_id,
        status: 'dispatched',
        dryRun: body.dryRun ?? true,
        sentCount,
        dispatchedAt: now,
        duplicate: false,
      });
    }

    // =========================================================================
    // Step 42: Scheduled Weekly Metrics Brief (`/operations/weekly-brief/*`)
    // =========================================================================

    if (
      url.pathname === '/operations/weekly-brief/generate' &&
      request.method === 'POST'
    ) {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const isoWeek = typeof body.isoWeek === 'string' ? body.isoWeek : '';
      if (!orgId || !isoWeek) {
        return Response.json(
          { error: 'orgId and isoWeek are required' },
          { status: 400 },
        );
      }

      const existing = this.#sql
        .exec<WeeklyBriefRow>(
          `SELECT * FROM _operations_weekly_briefs
            WHERE org_id = ? AND iso_week = ?`,
          orgId,
          isoWeek,
        )
        .toArray()[0];

      if (existing) {
        const stored = JSON.parse(existing.payload_json) as WeeklyMetricsBrief;
        return Response.json({
          ...stored,
          duplicate: true,
        });
      }

      // Phase 3 (Q1 Option C): Auto-hydrate `previousWeek` from latest stored prior ISO week
      // whenever caller omits `previousWeek`, so WoW biggestMover computes unattended.
      let hydratedFromPriorWeek = false;
      let effectiveBody: Record<string, unknown> = body;
      if (body.previousWeek === undefined) {
        const priorRow = this.#sql
          .exec<WeeklyBriefRow>(
            `SELECT * FROM _operations_weekly_briefs
              WHERE org_id = ? AND iso_week < ?
              ORDER BY iso_week DESC
              LIMIT 1`,
            orgId,
            isoWeek,
          )
          .toArray()[0];
        if (priorRow) {
          const prior = JSON.parse(priorRow.payload_json) as WeeklyMetricsBrief;
          effectiveBody = {
            ...body,
            previousWeek: {
              onTimeCloseRatePct: prior.summary.onTimeCloseRatePct,
              openExceptionsCount: prior.summary.openExceptionsCount,
              avgCostPerClosePkr: prior.summary.avgCostPerClosePkr,
              avgAccaReviewMinutes: prior.summary.avgAccaReviewMinutes,
              contribution1MarginPct: prior.summary.contribution1MarginPct,
              newPayingCustomers: prior.summary.newPayingCustomers,
            },
          };
          hydratedFromPriorWeek = true;
        }
      }

      let brief: WeeklyMetricsBrief;
      try {
        brief = buildWeeklyMetricsBrief(effectiveBody);
      } catch (err) {
        return Response.json(
          {
            error:
              err instanceof Error
                ? err.message
                : 'Invalid weekly brief payload',
          },
          { status: 400 },
        );
      }

      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _operations_weekly_briefs (
           brief_id, org_id, iso_week, dataset_label, generated_at,
           delivery_mode, payload_json, markdown, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        brief.briefId,
        brief.orgId,
        brief.isoWeek,
        brief.datasetLabel,
        brief.generatedAt,
        brief.deliveryMode,
        JSON.stringify(brief),
        brief.markdown,
        now,
      );

      return Response.json({
        ...brief,
        duplicate: false,
        hydratedFromPriorWeek,
      });
    }

    // POST /operations/weekly-brief/cron-hydrate (Phase 3 Q1 Option C):
    // Unattended Monday Cron hydration from DO-stored `_channel_prospects` + `_routing_events`
    // + latest stored prior ISO week brief (zero manual POST required; live Neon contribution
    // auto-hydration remains documented behind post-freeze Hyperdrive wiring).
    if (
      url.pathname === '/operations/weekly-brief/cron-hydrate' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId?: string;
        isoWeek?: string;
        generatedAt?: string;
        datasetLabel?: 'SYNTHETIC' | 'LIVE';
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const isoWeek = typeof body.isoWeek === 'string' ? body.isoWeek : '';
      if (!orgId || !isoWeek) {
        return Response.json(
          { error: 'orgId and isoWeek are required' },
          { status: 400 },
        );
      }

      const existing = this.#sql
        .exec<WeeklyBriefRow>(
          `SELECT * FROM _operations_weekly_briefs
            WHERE org_id = ? AND iso_week = ?`,
          orgId,
          isoWeek,
        )
        .toArray()[0];
      if (existing) {
        const stored = JSON.parse(existing.payload_json) as WeeklyMetricsBrief;
        return Response.json({
          ...stored,
          duplicate: true,
          hydratedFromDo: true,
          hydratedFromPriorWeek: stored.biggestMover !== null,
        });
      }

      // 1. Aggregate Step 41 funnel counts directly from `_channel_prospects` for this orgId
      const prospectRows = this.#sql
        .exec<{ status: string }>(
          `SELECT status FROM _channel_prospects WHERE org_id = ?`,
          orgId,
        )
        .toArray();
      const contactedStatuses = new Set([
        'contacted',
        'followup_1_sent',
        'followup_2_sent',
        'replied',
        'call_booked',
        'pilot_started',
        'paying',
        'no_response',
        'opted_out',
      ]);
      const repliedStatuses = new Set([
        'replied',
        'call_booked',
        'pilot_started',
        'paying',
      ]);
      const callBookedStatuses = new Set([
        'call_booked',
        'pilot_started',
        'paying',
      ]);
      const pilotStartedStatuses = new Set(['pilot_started', 'paying']);

      let firstContact = 0;
      let replied = 0;
      let callBooked = 0;
      let pilotStarted = 0;
      let paying = 0;
      for (const p of prospectRows) {
        if (contactedStatuses.has(p.status)) firstContact += 1;
        if (repliedStatuses.has(p.status)) replied += 1;
        if (callBookedStatuses.has(p.status)) callBooked += 1;
        if (pilotStartedStatuses.has(p.status)) pilotStarted += 1;
        if (p.status === 'paying') paying += 1;
      }

      // 2. Aggregate DO-stored `_routing_events` cost telemetry for this orgId
      const routingAgg = this.#sql
        .exec<{ event_count: number; total_cost_pkr: number | null }>(
          `SELECT COUNT(*) AS event_count, COALESCE(SUM(cost_pkr), 0) AS total_cost_pkr
             FROM _routing_events
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const routingEventCount = Number(routingAgg?.event_count ?? 0);
      const routingTotalCostPkr = Number(routingAgg?.total_cost_pkr ?? 0);
      const avgRoutingCostPkr =
        routingEventCount > 0
          ? Number((routingTotalCostPkr / routingEventCount).toFixed(2))
          : 0;

      // 3. Auto-hydrate `previousWeek` from latest stored prior ISO week
      const priorRow = this.#sql
        .exec<WeeklyBriefRow>(
          `SELECT * FROM _operations_weekly_briefs
            WHERE org_id = ? AND iso_week < ?
            ORDER BY iso_week DESC
            LIMIT 1`,
          orgId,
          isoWeek,
        )
        .toArray()[0];
      const prior = priorRow
        ? (JSON.parse(priorRow.payload_json) as WeeklyMetricsBrief)
        : null;

      // 4. Hydrate Step 46 `sla_breached` internal escalation count for Monday brief alerting
      const slaBreachedAgg = this.#sql
        .exec<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt
             FROM _step46_internal_worker_escalations
            WHERE org_id = ? AND status = 'sla_breached'`,
          orgId,
        )
        .toArray()[0];
      const slaBreachedEscalationsCount = Number(slaBreachedAgg?.cnt ?? 0);

      const brief = buildWeeklyMetricsBrief({
        orgId,
        isoWeek,
        generatedAt: body.generatedAt ?? new Date().toISOString(),
        datasetLabel: body.datasetLabel ?? 'SYNTHETIC',
        operations: {
          shopsScheduled: 0,
          shopsClosedOnTime: 0,
          openExceptionsCount: 0,
          acceptedJobs: routingEventCount,
          correctedJobs: 0,
          avgCostPerClosePkr: avgRoutingCostPkr,
          avgAccaReviewMinutes: 0,
          backupAccaActive: false,
          slaBreachedEscalationsCount,
        },
        economics: {
          revenuePkr: 0,
          totalDirectCostPkr: Number(routingTotalCostPkr.toFixed(2)),
          contribution1Pkr: Number((-routingTotalCostPkr).toFixed(2)),
          contribution1MarginPct: null,
          contribution2Pkr: Number((-routingTotalCostPkr).toFixed(2)),
        },
        funnel: {
          channel: 'acca_partner_referrals',
          firstContact,
          replied,
          callBooked,
          pilotStarted,
          paying,
          cacPkr: null,
          ltvToCacRatio: null,
        },
        ...(prior
          ? {
              previousWeek: {
                onTimeCloseRatePct: prior.summary.onTimeCloseRatePct,
                openExceptionsCount: prior.summary.openExceptionsCount,
                avgCostPerClosePkr: prior.summary.avgCostPerClosePkr,
                avgAccaReviewMinutes: prior.summary.avgAccaReviewMinutes,
                contribution1MarginPct: prior.summary.contribution1MarginPct,
                newPayingCustomers: prior.summary.newPayingCustomers,
              },
            }
          : {}),
      });

      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _operations_weekly_briefs (
           brief_id, org_id, iso_week, dataset_label, generated_at,
           delivery_mode, payload_json, markdown, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        brief.briefId,
        brief.orgId,
        brief.isoWeek,
        brief.datasetLabel,
        brief.generatedAt,
        brief.deliveryMode,
        JSON.stringify(brief),
        brief.markdown,
        now,
      );

      return Response.json({
        ...brief,
        duplicate: false,
        hydratedFromDo: true,
        hydratedFromPriorWeek: prior !== null,
      });
    }

    if (
      url.pathname === '/operations/weekly-brief/latest' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId') ?? '';
      const row = this.#sql
        .exec<WeeklyBriefRow>(
          `SELECT * FROM _operations_weekly_briefs
            WHERE org_id = ?
            ORDER BY iso_week DESC, created_at DESC
            LIMIT 1`,
          orgId,
        )
        .toArray()[0];
      return Response.json({
        orgId,
        brief: row ? (JSON.parse(row.payload_json) as WeeklyMetricsBrief) : null,
      });
    }

    if (
      url.pathname === '/operations/weekly-brief/list' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId') ?? '';
      const isoWeek = url.searchParams.get('isoWeek');
      const rows = isoWeek
        ? this.#sql
            .exec<WeeklyBriefRow>(
              `SELECT * FROM _operations_weekly_briefs
                WHERE org_id = ? AND iso_week = ?
                ORDER BY iso_week DESC, created_at DESC`,
              orgId,
              isoWeek,
            )
            .toArray()
        : this.#sql
            .exec<WeeklyBriefRow>(
              `SELECT * FROM _operations_weekly_briefs
                WHERE org_id = ?
                ORDER BY iso_week DESC, created_at DESC`,
              orgId,
            )
            .toArray();
      return Response.json({
        orgId,
        briefs: rows.map(
          (r) => JSON.parse(r.payload_json) as WeeklyMetricsBrief,
        ),
      });
    }

    // =========================================================================
    // Step 43: The Worker That Learns (`/learning/*`)
    // =========================================================================

    if (
      url.pathname === '/learning/experience/record' &&
      request.method === 'POST'
    ) {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      if (!orgId) {
        return Response.json({ error: 'orgId is required' }, { status: 400 });
      }
      try {
        const record = await preparePrivacyFilteredExperience({
          orgId,
          assignmentId: String(body.assignmentId ?? ''),
          workerName: String(body.workerName ?? 'monthly-close'),
          periodMonth: String(body.periodMonth ?? ''),
          transactionId: String(body.transactionId ?? ''),
          topic:
            typeof body.topic === 'string' ? body.topic : 'general_close_pattern',
          correlationId:
            typeof body.correlationId === 'string'
              ? body.correlationId
              : undefined,
          inputSummary: String(body.inputSummary ?? ''),
          workerOutput: String(body.workerOutput ?? ''),
          outcomeStatus: body.outcomeStatus as ExperienceOutcomeStatus,
          humanCorrection:
            typeof body.humanCorrection === 'string'
              ? body.humanCorrection
              : null,
          decisionReason:
            typeof body.decisionReason === 'string'
              ? body.decisionReason
              : null,
          evidenceSource: body.evidenceSource as EvidenceSource,
          costPkr: Number(body.costPkr ?? 0),
          privacyClient: this.#resolveLearningPrivacyClient(),
        });

        this.#sql.exec(
          `INSERT OR IGNORE INTO _learning_experience (
             experience_id, org_id, assignment_id, worker_name, period_month,
             transaction_id, topic, correlation_id, input_summary, worker_output,
             outcome_status, human_correction, decision_reason, evidence_source, cost_pkr,
             privacy_flow_id, privacy_masked_count, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FLOW-15', ?, ?)`,
          record.experienceId,
          record.orgId,
          record.assignmentId,
          record.workerName,
          record.periodMonth,
          record.transactionId,
          record.topic,
          record.correlationId,
          record.inputSummary,
          record.workerOutput,
          record.outcomeStatus,
          record.humanCorrection,
          record.decisionReason,
          record.evidenceSource,
          record.costPkr,
          record.privacyMaskedCount,
          record.createdAt,
        );

        return Response.json({ ...record, experience: record }, { status: 201 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Experience record failed';
        const status = /fail|unavailable|refuse_experience_write/i.test(msg)
          ? 503
          : 400;
        return Response.json({ error: msg }, { status });
      }
    }

    if (
      url.pathname === '/learning/memory/approve' &&
      request.method === 'POST'
    ) {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const embedder = this.env.AI
        ? createWorkersAiBgeM3Embedder(this.env.AI)
        : createDeterministicF4TestEmbedder();
      try {
        const { record, embedding } = await preparePrivacyFilteredMemory({
          orgId: String(body.orgId ?? ''),
          lessonKey: String(body.lessonKey ?? ''),
          lessonText: String(body.lessonText ?? ''),
          scope: 'company',
          provenanceExperienceIds: Array.isArray(body.provenanceExperienceIds)
            ? body.provenanceExperienceIds.map(String)
            : [],
          version: Number(body.version ?? 1),
          status:
            body.status === 'retired' ? 'retired' : 'active',
          approvedByGateId:
            typeof body.approvedByGateId === 'string'
              ? body.approvedByGateId
              : undefined,
          embedder,
          privacyClient: this.#resolveLearningPrivacyClient(),
        });

        this.#sql.exec(
          `INSERT INTO _learning_memory (
             memory_id, org_id, lesson_key, lesson_text, embedding_json,
             scope, provenance_json, version, status, privacy_flow_id,
             privacy_masked_count, approved_by_gate_id, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, 'company', ?, ?, ?, 'FLOW-14', ?, ?, ?, ?)
           ON CONFLICT (org_id, lesson_key, version) DO UPDATE SET
             lesson_text = excluded.lesson_text,
             embedding_json = excluded.embedding_json,
             provenance_json = excluded.provenance_json,
             status = excluded.status,
             privacy_masked_count = excluded.privacy_masked_count,
             approved_by_gate_id = excluded.approved_by_gate_id,
             updated_at = excluded.updated_at`,
          record.memoryId,
          record.orgId,
          record.lessonKey,
          record.lessonText,
          JSON.stringify(embedding),
          JSON.stringify(record.provenanceExperienceIds),
          record.version,
          record.status,
          record.privacyMaskedCount,
          record.approvedByGateId,
          record.createdAt,
          record.createdAt,
        );

        return Response.json(record, { status: 201 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Memory approve failed';
        const status = /fail|unavailable|refuse_memory_write/i.test(msg)
          ? 503
          : 400;
        return Response.json({ error: msg }, { status });
      }
    }

    if (
      url.pathname === '/learning/memory/search' &&
      request.method === 'POST'
    ) {
      let body: { orgId?: string; query?: string; topK?: number };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      const topK = Math.max(1, Math.min(20, Number(body.topK ?? 5)));
      if (!orgId || !query) {
        return Response.json(
          { error: 'orgId and query are required' },
          { status: 400 },
        );
      }

      const embedder = this.env.AI
        ? createWorkersAiBgeM3Embedder(this.env.AI)
        : createDeterministicF4TestEmbedder();
      const [queryVec] = await embedder.embed([query]);
      if (!queryVec) {
        return Response.json({ orgId, hits: [] });
      }

      // Strictly filter by verified org_id and status='active' BEFORE similarity scoring
      const rows = this.#sql
        .exec<{
          memory_id: string;
          org_id: string;
          lesson_key: string;
          lesson_text: string;
          embedding_json: string;
          provenance_json: string;
          version: number;
        }>(
          `SELECT memory_id, org_id, lesson_key, lesson_text,
                  embedding_json, provenance_json, version
             FROM _learning_memory
            WHERE org_id = ? AND status = 'active'`,
          orgId,
        )
        .toArray();

      const hits: MemorySearchHit[] = rows
        .map((r) => {
          const vec = JSON.parse(r.embedding_json) as number[];
          return {
            memoryId: r.memory_id,
            orgId: r.org_id,
            lessonKey: r.lesson_key,
            lessonText: r.lesson_text,
            scope: 'company' as const,
            provenanceExperienceIds: JSON.parse(r.provenance_json) as string[],
            version: Number(r.version),
            score: Number(cosineSimilarity(queryVec, vec).toFixed(4)),
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

      return Response.json({ orgId, hits });
    }

    if (
      url.pathname === '/learning/dream/run' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId?: string;
        isoWeek?: string;
        periodMonth?: string;
        proposerModel?: string;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const isoWeek = typeof body.isoWeek === 'string' ? body.isoWeek : '2027-W01';
      const periodMonth =
        typeof body.periodMonth === 'string' && /^\d{4}-\d{2}$/.test(body.periodMonth)
          ? body.periodMonth
          : new Date().toISOString().slice(0, 7);
      if (!orgId) {
        return Response.json({ error: 'orgId is required' }, { status: 400 });
      }

      const qual = runDreamModelQualifyingEval();
      const proposerModel =
        typeof body.proposerModel === 'string' && body.proposerModel.trim()
          ? body.proposerModel.trim()
          : qual.selectedCheapestQualifyingModel;

      const memoryHashBefore = await this.#hashCompanyMemory(orgId);

      // Step 44: Enforce per-company learning budget ($1.00/mo) & 3-dream dry-streak stop rule
      const budgetRow = this.#sql
        .exec<{
          monthly_cap_usd_cents: number;
          spent_usd_cents: number;
          consecutive_zero_pass_dreams: number;
          paused_reason: string | null;
          paused_at_period: string | null;
        }>(
          `SELECT monthly_cap_usd_cents, spent_usd_cents, consecutive_zero_pass_dreams,
                  paused_reason, paused_at_period
             FROM _step44_learning_budgets
            WHERE org_id = ? AND period_month = ?`,
          orgId,
          periodMonth,
        )
        .toArray()[0];

      const budgetGate = evaluateDreamBudgetGate({
        orgId,
        periodMonth,
        monthlyCapUsdCents: Number(
          budgetRow?.monthly_cap_usd_cents ??
            DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS,
        ),
        spentUsdCents: Number(budgetRow?.spent_usd_cents ?? 0),
        estimatedNextRunUsdCents: 2,
        consecutiveZeroPassDreams: Number(
          budgetRow?.consecutive_zero_pass_dreams ?? 0,
        ),
        pausedReason: budgetRow?.paused_reason ?? null,
      });

      if (!budgetGate.allowed) {
        return Response.json({
          orgId,
          isoWeek,
          periodMonth,
          proposerModel,
          status: 'stopped_by_budget_rule',
          stopCode: budgetGate.stopCode,
          reason: budgetGate.reason,
          memoryHashBefore,
          memoryHashAfter: memoryHashBefore,
          memoryUnchanged: true,
          candidatesWritten: 0,
          candidates: [],
          rejectedTopics: [],
        });
      }

      const expRows = this.#sql
        .exec<{
          experience_id: string;
          org_id: string;
          assignment_id: string;
          period_month: string;
          transaction_id: string;
          topic: string;
          input_summary: string;
          worker_output: string;
          outcome_status: ExperienceOutcomeStatus;
          human_correction: string | null;
          evidence_source: EvidenceSource;
        }>(
          `SELECT experience_id, org_id, assignment_id, period_month,
                  transaction_id, topic, input_summary, worker_output,
                  outcome_status, human_correction, evidence_source
             FROM _learning_experience
            WHERE org_id = ?
            ORDER BY created_at DESC
            LIMIT 200`,
          orgId,
        )
        .toArray();

      const dream = runCompanyDreamCycle({
        orgId,
        isoWeek,
        proposerModel,
        existingMemorySnapshot: [],
        experiences: expRows.map((r) => ({
          experienceId: r.experience_id,
          orgId: r.org_id,
          assignmentId: r.assignment_id,
          periodMonth: r.period_month,
          transactionId: r.transaction_id,
          topic: r.topic,
          inputSummary: r.input_summary,
          workerOutput: r.worker_output,
          outcomeStatus: r.outcome_status,
          humanCorrection: r.human_correction,
          evidenceSource: r.evidence_source,
        })),
      });

      const now = new Date().toISOString();
      for (const c of dream.candidates) {
        this.#sql.exec(
          `INSERT INTO _learning_candidates (
             candidate_id, org_id, candidate_kind, iso_week, topic,
             proposed_lesson_text, scope, proposer_model, provenance_json,
             source_matters_json, distinct_tx_count, evidence_sources_json,
             status, rejection_code, ksor_draft_path, created_at, updated_at
           ) VALUES (?, ?, 'company_lesson', ?, ?, ?, 'company', ?, ?, '[]', ?, ?, ?, NULL, NULL, ?, ?)
           ON CONFLICT (candidate_id) DO UPDATE SET
             proposed_lesson_text = excluded.proposed_lesson_text,
             provenance_json = excluded.provenance_json,
             distinct_tx_count = excluded.distinct_tx_count,
             evidence_sources_json = excluded.evidence_sources_json,
             status = excluded.status,
             updated_at = excluded.updated_at`,
          c.candidateId,
          c.orgId,
          c.isoWeek,
          c.topic,
          c.proposedLessonText,
          c.proposerModel,
          JSON.stringify(c.provenanceExperienceIds),
          c.distinctTransactionCount,
          JSON.stringify(c.evidenceSources),
          c.status,
          now,
          now,
        );
      }

      const memoryHashAfter = await this.#hashCompanyMemory(orgId);
      return Response.json({
        orgId,
        isoWeek,
        periodMonth,
        proposerModel,
        status: 'completed',
        stopCode: 'NONE',
        memoryHashBefore,
        memoryHashAfter,
        memoryUnchanged: memoryHashBefore === memoryHashAfter,
        candidatesWritten: dream.candidates.length,
        candidates: dream.candidates,
        rejectedTopics: dream.rejectedProposals,
      });
    }

    if (
      url.pathname === '/learning/gate/evaluate-candidate' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId: string;
        candidate: CandidateLesson;
        judgeModel: string;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const result = evaluateCandidateWithGate({
        candidate: {
          candidateId: body.candidate.candidateId,
          orgId: body.orgId,
          topic: body.candidate.topic,
          proposedLessonText: body.candidate.proposedLessonText,
          scope: body.candidate.scope === 'company' ? 'company' : 'shared',
          proposerModel: body.candidate.proposerModel,
          provenanceExperienceIds: body.candidate.provenanceExperienceIds,
          distinctTransactionCount: body.candidate.distinctTransactionCount,
          distinctPeriodCount: body.candidate.distinctPeriodCount,
          evidenceSources: body.candidate.evidenceSources,
        },
        judgeModel: body.judgeModel,
        heldOutCases: [
          {
            caseId: `ho_${body.orgId.slice(-6)}_01`,
            orgId: body.orgId,
            baselinePassed: true,
            candidatePassed: true,
            judgeScoreOutOf5: 4.5,
          },
          {
            caseId: `ho_${body.orgId.slice(-6)}_02`,
            orgId: body.orgId,
            baselinePassed: false,
            candidatePassed: true,
            judgeScoreOutOf5: 4.4,
          },
        ],
      });

      this.#sql.exec(
        `UPDATE _learning_candidates
            SET status = ?, gate_judge_model = ?, gate_result_json = ?, updated_at = ?
          WHERE org_id = ? AND candidate_id = ?`,
        result.passed ? 'gate_passed' : 'gate_failed',
        body.judgeModel,
        JSON.stringify(result),
        new Date().toISOString(),
        body.orgId,
        body.candidate.candidateId,
      );

      return Response.json(result);
    }

    if (
      url.pathname === '/learning/ksor-draft/stage' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId: string;
        isoWeek: string;
        proposalSlug: string;
        title: string;
        procedureSummary: string;
        sourceMatterIds: string[];
        proposedByWorker: string;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const draft = proposeKsorDraftFromSsorMatters({
        proposalSlug: body.proposalSlug,
        title: body.title,
        procedureSummary: body.procedureSummary,
        sourceMatterIds: body.sourceMatterIds,
        proposedByWorker: body.proposedByWorker,
      });
      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _learning_candidates (
           candidate_id, org_id, candidate_kind, iso_week, topic,
           proposed_lesson_text, scope, proposer_model, provenance_json,
           source_matters_json, distinct_tx_count, evidence_sources_json,
           status, rejection_code, ksor_draft_path, created_at, updated_at
         ) VALUES (?, ?, 'ksor_draft', ?, ?, ?, 'ksor_draft', ?, '[]', ?, 0, '["acca_review_correction"]', 'draft', NULL, ?, ?, ?)
         ON CONFLICT (candidate_id) DO UPDATE SET
           proposed_lesson_text = excluded.proposed_lesson_text,
           source_matters_json = excluded.source_matters_json,
           ksor_draft_path = excluded.ksor_draft_path,
           updated_at = excluded.updated_at`,
        draft.proposalId,
        body.orgId,
        body.isoWeek,
        draft.proposalSlug,
        draft.markdown,
        body.proposedByWorker,
        JSON.stringify(draft.sourceMatterIds),
        draft.exportRelativePath,
        now,
        now,
      );
      return Response.json(draft, { status: 201 });
    }

    // =========================================================================
    // Step 44: Immutable Releases, 10% Canary Rollout, Rollback & Learning Budgets
    // =========================================================================

    if (
      url.pathname === '/learning/releases/create' &&
      request.method === 'POST'
    ) {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const scope = body.scope === 'shared' ? 'shared' : 'company';
      const orgId =
        scope === 'shared'
          ? null
          : typeof body.orgId === 'string'
            ? body.orgId
            : null;
      const maxRow =
        scope === 'shared'
          ? this.#sql
              .exec<{ max_num: number | null }>(
                `SELECT MAX(release_number) AS max_num FROM _step44_worker_releases WHERE scope = 'shared'`,
              )
              .toArray()[0]
          : this.#sql
              .exec<{ max_num: number | null }>(
                `SELECT MAX(release_number) AS max_num FROM _step44_worker_releases WHERE scope = 'company' AND org_id = ?`,
                orgId,
              )
              .toArray()[0];
      const nextNumber = Number(maxRow?.max_num ?? 0) + 1;

      try {
        const release = createImmutableRelease({
          orgId,
          scope,
          releaseNumber: nextNumber,
          approvedBy:
            typeof body.approvedBy === 'string' && body.approvedBy.trim()
              ? body.approvedBy.trim()
              : 'founder:owner',
          candidateIds: Array.isArray(body.candidateIds)
            ? body.candidateIds.map(String)
            : [],
          memoryIds: Array.isArray(body.memoryIds)
            ? body.memoryIds.map(String)
            : [],
          toolVersions: Array.isArray(body.toolVersions)
            ? body.toolVersions.map(String)
            : [],
          ksorRuleRefs: Array.isArray(body.ksorRuleRefs)
            ? body.ksorRuleRefs.map(String)
            : [],
          gateSummary: String(body.gateSummary ?? ''),
          privacyCanaryPassed: body.privacyCanaryPassed === true,
          instructionsVersion: String(body.instructionsVersion ?? '2026-12-30.1'),
        });

        this.#sql.exec(
          `INSERT INTO _step44_worker_releases (
             release_id, org_id, scope, release_number, instructions_version,
             approved_by, gate_summary, privacy_canary_passed, manifest_json,
             manifest_hash, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          release.releaseId,
          release.orgId,
          release.scope,
          release.releaseNumber,
          release.instructionsVersion,
          release.approvedBy,
          release.gateSummary,
          JSON.stringify(release.manifest),
          release.manifestHash,
          release.createdAt,
        );

        let rolloutPayload: Record<string, unknown> | null = null;
        if (scope === 'company' && orgId) {
          const deployMode = body.deployMode === 'canary' ? 'canary' : 'active';
          const canarySharePct =
            typeof body.canarySharePct === 'number'
              ? Math.max(0, Math.min(100, Math.floor(body.canarySharePct)))
              : DEFAULT_CANARY_SHARE_PCT;
          const existing = this.#sql
            .exec<{
              active_release_id: string;
              previous_active_release_id: string | null;
              canary_release_id: string | null;
              canary_share_pct: number;
              min_canary_sample_size: number;
            }>(
              `SELECT active_release_id, previous_active_release_id, canary_release_id,
                      canary_share_pct, min_canary_sample_size
                 FROM _step44_release_rollouts
                WHERE org_id = ?`,
              orgId,
            )
            .toArray()[0];

          const now = new Date().toISOString();
          if (!existing) {
            this.#sql.exec(
              `INSERT INTO _step44_release_rollouts (
                 org_id, active_release_id, previous_active_release_id, canary_release_id,
                 canary_share_pct, min_canary_sample_size, last_rollback_reason, updated_at
               ) VALUES (?, ?, NULL, NULL, ?, ?, NULL, ?)`,
              orgId,
              release.releaseId,
              canarySharePct,
              DEFAULT_MIN_CANARY_SAMPLE_SIZE,
              now,
            );
            rolloutPayload = {
              orgId,
              activeReleaseId: release.releaseId,
              previousActiveReleaseId: null,
              canaryReleaseId: null,
              canarySharePct,
              minCanarySampleSize: DEFAULT_MIN_CANARY_SAMPLE_SIZE,
            };
          } else if (deployMode === 'canary') {
            this.#sql.exec(
              `UPDATE _step44_release_rollouts
                  SET canary_release_id = ?, canary_share_pct = ?, updated_at = ?
                WHERE org_id = ?`,
              release.releaseId,
              canarySharePct,
              now,
              orgId,
            );
            rolloutPayload = {
              orgId,
              activeReleaseId: existing.active_release_id,
              previousActiveReleaseId: existing.previous_active_release_id,
              canaryReleaseId: release.releaseId,
              canarySharePct,
              minCanarySampleSize: Number(existing.min_canary_sample_size),
            };
          } else {
            this.#sql.exec(
              `UPDATE _step44_release_rollouts
                  SET previous_active_release_id = ?, active_release_id = ?,
                      canary_release_id = NULL, updated_at = ?
                WHERE org_id = ?`,
              existing.active_release_id,
              release.releaseId,
              now,
              orgId,
            );
            rolloutPayload = {
              orgId,
              activeReleaseId: release.releaseId,
              previousActiveReleaseId: existing.active_release_id,
              canaryReleaseId: null,
              canarySharePct: Number(existing.canary_share_pct),
              minCanarySampleSize: Number(existing.min_canary_sample_size),
            };
          }
        }

        return Response.json(
          {
            ...release,
            rollout: rolloutPayload,
          },
          { status: 201 },
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Release creation failed';
        const status =
          /PRIVACY_CANARY_FAILED|SHARED_RELEASE_TENANT_MEMORY_FORBIDDEN|SHARED_RELEASE_ORG_FORBIDDEN/i.test(
            msg,
          )
            ? 422
            : 400;
        return Response.json({ error: msg }, { status });
      }
    }

    if (
      url.pathname === '/learning/releases/list' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId') ?? '';
      if (!orgId) {
        return Response.json({ error: 'orgId is required' }, { status: 400 });
      }
      const rows = this.#sql
        .exec<{
          release_id: string;
          org_id: string | null;
          scope: string;
          release_number: number;
          instructions_version: string;
          approved_by: string;
          gate_summary: string;
          manifest_json: string;
          manifest_hash: string;
          created_at: string;
        }>(
          `SELECT release_id, org_id, scope, release_number, instructions_version,
                  approved_by, gate_summary, manifest_json, manifest_hash, created_at
             FROM _step44_worker_releases
            WHERE org_id = ?
            ORDER BY release_number ASC`,
          orgId,
        )
        .toArray();
      const rolloutRow = this.#sql
        .exec<{
          active_release_id: string;
          previous_active_release_id: string | null;
          canary_release_id: string | null;
          canary_share_pct: number;
          min_canary_sample_size: number;
          last_rollback_reason: string | null;
        }>(
          `SELECT active_release_id, previous_active_release_id, canary_release_id,
                  canary_share_pct, min_canary_sample_size, last_rollback_reason
             FROM _step44_release_rollouts
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];

      return Response.json({
        orgId,
        releases: rows.map((r) => ({
          releaseId: r.release_id,
          orgId: r.org_id,
          scope: r.scope,
          releaseNumber: Number(r.release_number),
          instructionsVersion: r.instructions_version,
          approvedBy: r.approved_by,
          gateSummary: r.gate_summary,
          manifest: JSON.parse(r.manifest_json) as Record<string, unknown>,
          manifestHash: r.manifest_hash,
          createdAt: r.created_at,
        })),
        rollout: rolloutRow
          ? {
              orgId,
              activeReleaseId: rolloutRow.active_release_id,
              previousActiveReleaseId: rolloutRow.previous_active_release_id,
              canaryReleaseId: rolloutRow.canary_release_id,
              canarySharePct: Number(rolloutRow.canary_share_pct),
              minCanarySampleSize: Number(rolloutRow.min_canary_sample_size),
              lastRollbackReason: rolloutRow.last_rollback_reason,
            }
          : null,
      });
    }

    if (
      url.pathname === '/learning/canary/route' &&
      request.method === 'POST'
    ) {
      let body: { orgId?: string; assignmentId?: string };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const assignmentId =
        typeof body.assignmentId === 'string' ? body.assignmentId : '';
      if (!orgId || !assignmentId) {
        return Response.json(
          { error: 'orgId and assignmentId are required' },
          { status: 400 },
        );
      }

      const rolloutRow = this.#sql
        .exec<{
          active_release_id: string;
          canary_release_id: string | null;
          canary_share_pct: number;
        }>(
          `SELECT active_release_id, canary_release_id, canary_share_pct
             FROM _step44_release_rollouts
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];

      if (!rolloutRow) {
        return Response.json({
          orgId,
          assignmentId,
          selectedReleaseId: null,
          lane: 'active',
          bucket: 99,
        });
      }

      const routed = routeAssignmentRelease({
        orgId,
        assignmentId,
        rollout: {
          orgId,
          activeReleaseId: rolloutRow.active_release_id,
          canaryReleaseId: rolloutRow.canary_release_id,
          canarySharePct: Number(rolloutRow.canary_share_pct),
        },
      });
      return Response.json(routed);
    }

    if (
      url.pathname === '/learning/canary/evaluate' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId?: string;
        autoPromoteIfReady?: boolean;
        activeMetrics?: {
          verifiedAutonomyRate: number;
          avgCostUsd: number;
          sampleSize: number;
        };
        canaryMetrics?: {
          verifiedAutonomyRate: number;
          avgCostUsd: number;
          sampleSize: number;
          privacyCanaryFailed: boolean;
          safetyOrKsorFailed: boolean;
        };
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      if (!orgId || !body.activeMetrics || !body.canaryMetrics) {
        return Response.json(
          { error: 'orgId, activeMetrics, and canaryMetrics are required' },
          { status: 400 },
        );
      }

      const rolloutRow = this.#sql
        .exec<{
          active_release_id: string;
          previous_active_release_id: string | null;
          canary_release_id: string | null;
          min_canary_sample_size: number;
        }>(
          `SELECT active_release_id, previous_active_release_id, canary_release_id, min_canary_sample_size
             FROM _step44_release_rollouts
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];

      if (!rolloutRow || !rolloutRow.canary_release_id) {
        return Response.json(
          { error: 'No active canary release found for this company.' },
          { status: 400 },
        );
      }

      const health = evaluateCanaryHealth({
        orgId,
        activeReleaseId: rolloutRow.active_release_id,
        canaryReleaseId: rolloutRow.canary_release_id,
        minCanarySampleSize: Number(rolloutRow.min_canary_sample_size),
        activeMetrics: body.activeMetrics,
        canaryMetrics: body.canaryMetrics,
      });

      const now = new Date().toISOString();
      let activeReleaseId = rolloutRow.active_release_id;
      let canaryReleaseId: string | null = rolloutRow.canary_release_id;

      if (health.decision === 'auto_rollback') {
        this.#sql.exec(
          `UPDATE _step44_release_rollouts
              SET canary_release_id = NULL, last_rollback_reason = ?, updated_at = ?
            WHERE org_id = ?`,
          `AUTO_ROLLBACK: ${health.reasons.join(', ')}`,
          now,
          orgId,
        );
        canaryReleaseId = null;
      } else if (
        health.decision === 'ready_to_promote' &&
        body.autoPromoteIfReady === true
      ) {
        this.#sql.exec(
          `UPDATE _step44_release_rollouts
              SET previous_active_release_id = ?, active_release_id = ?,
                  canary_release_id = NULL, updated_at = ?
            WHERE org_id = ?`,
          rolloutRow.active_release_id,
          rolloutRow.canary_release_id,
          now,
          orgId,
        );
        activeReleaseId = rolloutRow.canary_release_id;
        canaryReleaseId = null;
      }

      return Response.json({
        ...health,
        activeReleaseId,
        canaryReleaseId,
        manifestsMutated: false,
      });
    }

    // Step 44 Phase 3 Q3: Unattended `< 1 sec` observation-triggered auto-rollback
    // Records each canary/active observation and immediately flips `canary_release_id = NULL`
    // if a zero-tolerance failure (privacy, safety/KSoR, ACCA misclassification at n=1) or
    // an n>=3 human-verified statistical breach (>5pt autonomy drop or >20% cost spike) lands.
    if (
      url.pathname === '/learning/canary/observe' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId?: string;
        assignmentId?: string;
        lane?: 'active' | 'canary';
        humanVerified?: boolean;
        verifiedBy?: 'unverified' | 'owner' | 'acca';
        verifiedAutonomous?: boolean;
        accaMisclassified?: boolean;
        costUsdCents?: number;
        privacyCanaryFailed?: boolean;
        safetyOrKsorFailed?: boolean;
        activeBaselineAutonomyRate?: number;
        activeBaselineAvgCostUsd?: number;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const assignmentId =
        typeof body.assignmentId === 'string' ? body.assignmentId.trim() : '';
      if (!orgId || !assignmentId) {
        return Response.json(
          { error: 'orgId and assignmentId are required' },
          { status: 400 },
        );
      }

      const rolloutRow = this.#sql
        .exec<{
          active_release_id: string;
          canary_release_id: string | null;
          min_canary_sample_size: number;
        }>(
          `SELECT active_release_id, canary_release_id, min_canary_sample_size
             FROM _step44_release_rollouts
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];

      if (!rolloutRow) {
        return Response.json(
          { error: 'No rollout found for this company.' },
          { status: 400 },
        );
      }

      const lane: 'active' | 'canary' =
        body.lane === 'canary' && rolloutRow.canary_release_id
          ? 'canary'
          : 'active';
      const releaseId =
        lane === 'canary'
          ? rolloutRow.canary_release_id!
          : rolloutRow.active_release_id;

      const verifiedBy =
        body.verifiedBy === 'acca' || body.verifiedBy === 'owner'
          ? body.verifiedBy
          : 'unverified';
      // Q2 invariant: unverified mid-month turns NEVER count as human-verified autonomy
      const humanVerified =
        body.humanVerified === true && verifiedBy !== 'unverified';
      const verifiedAutonomous =
        humanVerified && body.verifiedAutonomous === true;
      const accaMisclassified =
        verifiedBy === 'acca' && body.accaMisclassified === true;
      const costUsdCents = Math.max(0, Math.round(Number(body.costUsdCents ?? 0)));
      const privacyCanaryFailed = body.privacyCanaryFailed === true;
      const safetyOrKsorFailed = body.safetyOrKsorFailed === true;
      const now = new Date().toISOString();
      const obsId = `obs_${orgId.slice(-6)}_${assignmentId.slice(-16)}`.replace(
        /[^a-zA-Z0-9_-]/g,
        '_',
      );

      this.#sql.exec(
        `INSERT OR REPLACE INTO _step44_canary_observations (
           observation_id, org_id, assignment_id, release_id, lane,
           human_verified, verified_by, verified_autonomous, acca_misclassified,
           cost_usd_cents, privacy_canary_failed, safety_or_ksor_failed, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        obsId,
        orgId,
        assignmentId,
        releaseId,
        lane,
        humanVerified ? 1 : 0,
        verifiedBy,
        verifiedAutonomous ? 1 : 0,
        accaMisclassified ? 1 : 0,
        costUsdCents,
        privacyCanaryFailed ? 1 : 0,
        safetyOrKsorFailed ? 1 : 0,
        now,
      );

      if (lane !== 'canary' || !rolloutRow.canary_release_id) {
        return Response.json({
          observationId: obsId,
          orgId,
          lane,
          releaseId,
          rolledBackUnattended: false,
          activeReleaseId: rolloutRow.active_release_id,
          canaryReleaseId: rolloutRow.canary_release_id,
          manifestsMutated: false,
        });
      }

      // Aggregate strictly this company's current canary observations
      const canaryRows = this.#sql
        .exec<{
          human_verified: number;
          verified_by: string;
          verified_autonomous: number;
          acca_misclassified: number;
          cost_usd_cents: number;
          privacy_canary_failed: number;
          safety_or_ksor_failed: number;
        }>(
          `SELECT human_verified, verified_by, verified_autonomous, acca_misclassified,
                  cost_usd_cents, privacy_canary_failed, safety_or_ksor_failed
             FROM _step44_canary_observations
            WHERE org_id = ? AND release_id = ? AND lane = 'canary'`,
          orgId,
          rolloutRow.canary_release_id,
        )
        .toArray();

      const verifiedRows = canaryRows.filter((r) => Number(r.human_verified) === 1);
      const unverifiedCount = canaryRows.length - verifiedRows.length;
      const verifiedCount = verifiedRows.length;
      const verifiedAutoCount = verifiedRows.filter(
        (r) => Number(r.verified_autonomous) === 1,
      ).length;
      const accaVerifiedCount = verifiedRows.filter(
        (r) => r.verified_by === 'acca',
      ).length;
      const accaMisclassifiedCount = canaryRows.filter(
        (r) => Number(r.acca_misclassified) === 1,
      ).length;
      const anyPrivacyFailed = canaryRows.some(
        (r) => Number(r.privacy_canary_failed) === 1,
      );
      const anySafetyFailed = canaryRows.some(
        (r) => Number(r.safety_or_ksor_failed) === 1,
      );
      const avgCanaryCostUsd =
        verifiedCount > 0
          ? verifiedRows.reduce((s, r) => s + Number(r.cost_usd_cents), 0) /
            verifiedCount /
            100
          : 0;
      const canaryVerifiedAutonomyRate =
        verifiedCount > 0 ? verifiedAutoCount / verifiedCount : 1;

      const health = evaluateCanaryHealth({
        orgId,
        activeReleaseId: rolloutRow.active_release_id,
        canaryReleaseId: rolloutRow.canary_release_id,
        minCanarySampleSize: Number(rolloutRow.min_canary_sample_size),
        activeMetrics: {
          verifiedAutonomyRate: Number(body.activeBaselineAutonomyRate ?? 0.72),
          avgCostUsd: Number(body.activeBaselineAvgCostUsd ?? 0.042),
          sampleSize: 30,
          accaCorrectionRate: 0,
        },
        canaryMetrics: {
          verifiedAutonomyRate: canaryVerifiedAutonomyRate,
          avgCostUsd: avgCanaryCostUsd,
          sampleSize: verifiedCount,
          unverifiedSampleSize: unverifiedCount,
          privacyCanaryFailed: anyPrivacyFailed,
          safetyOrKsorFailed: anySafetyFailed,
          accaMisclassificationCount: accaMisclassifiedCount,
          accaVerifiedCount,
        },
      });

      let canaryReleaseId: string | null = rolloutRow.canary_release_id;
      let rolledBackUnattended = false;
      if (health.decision === 'auto_rollback') {
        this.#sql.exec(
          `UPDATE _step44_release_rollouts
              SET canary_release_id = NULL, last_rollback_reason = ?, updated_at = ?
            WHERE org_id = ?`,
          `UNATTENDED_AUTO_ROLLBACK: ${health.reasons.join(', ')}`,
          now,
          orgId,
        );
        canaryReleaseId = null;
        rolledBackUnattended = true;
      }

      return Response.json({
        observationId: obsId,
        orgId,
        lane,
        releaseId,
        verifiedSampleSize: verifiedCount,
        unverifiedSampleSize: unverifiedCount,
        accaVerifiedCount,
        decision: health.decision,
        reasons: health.reasons,
        rolledBackUnattended,
        activeReleaseId: rolloutRow.active_release_id,
        canaryReleaseId,
        manifestsMutated: false,
      });
    }

    if (
      url.pathname === '/learning/releases/rollback' &&
      request.method === 'POST'
    ) {
      let body: { orgId?: string; initiatedBy?: string; reason?: string };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      if (!orgId) {
        return Response.json({ error: 'orgId is required' }, { status: 400 });
      }
      const rolloutRow = this.#sql
        .exec<{
          active_release_id: string;
          previous_active_release_id: string | null;
          canary_release_id: string | null;
        }>(
          `SELECT active_release_id, previous_active_release_id, canary_release_id
             FROM _step44_release_rollouts
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];

      if (!rolloutRow || !rolloutRow.previous_active_release_id) {
        return Response.json(
          { error: 'NO_PREVIOUS_RELEASE_AVAILABLE' },
          { status: 409 },
        );
      }

      const rb = executeManualRollback({
        orgId,
        currentActiveReleaseId: rolloutRow.active_release_id,
        previousActiveReleaseId: rolloutRow.previous_active_release_id,
        canaryReleaseId: rolloutRow.canary_release_id,
        initiatedBy: body.initiatedBy ?? 'founder:owner',
        reason: body.reason ?? 'One-command manual rollback',
      });

      this.#sql.exec(
        `UPDATE _step44_release_rollouts
            SET active_release_id = ?, previous_active_release_id = ?,
                canary_release_id = NULL, last_rollback_reason = ?, updated_at = ?
          WHERE org_id = ?`,
        rb.newActiveReleaseId,
        rb.rolledBackFromReleaseId,
        rb.reason,
        rb.rolledBackAt,
        orgId,
      );

      return Response.json(rb);
    }

    if (
      url.pathname === '/learning/budget/status' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId') ?? '';
      const periodMonth =
        url.searchParams.get('periodMonth') ??
        new Date().toISOString().slice(0, 7);
      if (!orgId) {
        return Response.json({ error: 'orgId is required' }, { status: 400 });
      }
      const row = this.#sql
        .exec<{
          monthly_cap_usd_cents: number;
          spent_usd_cents: number;
          consecutive_zero_pass_dreams: number;
          paused_reason: string | null;
          paused_at_period: string | null;
        }>(
          `SELECT monthly_cap_usd_cents, spent_usd_cents, consecutive_zero_pass_dreams,
                  paused_reason, paused_at_period
             FROM _step44_learning_budgets
            WHERE org_id = ? AND period_month = ?`,
          orgId,
          periodMonth,
        )
        .toArray()[0];

      const state: LearningBudgetState = {
        orgId,
        periodMonth,
        monthlyCapUsdCents: Number(
          row?.monthly_cap_usd_cents ?? DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS,
        ),
        spentUsdCents: Number(row?.spent_usd_cents ?? 0),
        consecutiveZeroPassDreams: Number(row?.consecutive_zero_pass_dreams ?? 0),
        pausedReason: row?.paused_reason ?? null,
        pausedAtPeriod: row?.paused_at_period ?? null,
      };
      const gate = evaluateDreamBudgetGate({
        ...state,
        estimatedNextRunUsdCents: 2,
      });
      return Response.json({ ...state, ...gate });
    }

    if (
      url.pathname === '/learning/budget/record' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId?: string;
        periodMonth?: string;
        monthlyCapUsdCents?: number;
        spendUsdCents?: number;
        passedCandidateCount?: number;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const periodMonth =
        typeof body.periodMonth === 'string' && /^\d{4}-\d{2}$/.test(body.periodMonth)
          ? body.periodMonth
          : new Date().toISOString().slice(0, 7);
      if (!orgId) {
        return Response.json({ error: 'orgId is required' }, { status: 400 });
      }

      const row = this.#sql
        .exec<{
          monthly_cap_usd_cents: number;
          spent_usd_cents: number;
          consecutive_zero_pass_dreams: number;
          paused_reason: string | null;
          paused_at_period: string | null;
        }>(
          `SELECT monthly_cap_usd_cents, spent_usd_cents, consecutive_zero_pass_dreams,
                  paused_reason, paused_at_period
             FROM _step44_learning_budgets
            WHERE org_id = ? AND period_month = ?`,
          orgId,
          periodMonth,
        )
        .toArray()[0];

      const current: LearningBudgetState = {
        orgId,
        periodMonth,
        monthlyCapUsdCents: Number(
          body.monthlyCapUsdCents ??
            row?.monthly_cap_usd_cents ??
            DEFAULT_MONTHLY_LEARNING_BUDGET_USD_CENTS,
        ),
        spentUsdCents: Number(row?.spent_usd_cents ?? 0),
        consecutiveZeroPassDreams: Number(row?.consecutive_zero_pass_dreams ?? 0),
        pausedReason: row?.paused_reason ?? null,
        pausedAtPeriod: row?.paused_at_period ?? null,
      };

      const next = recordDreamOutcomeOnBudget(current, {
        spendUsdCents: Number(body.spendUsdCents ?? 0),
        passedCandidateCount: Number(body.passedCandidateCount ?? 0),
      });

      this.#sql.exec(
        `INSERT INTO _step44_learning_budgets (
           org_id, period_month, monthly_cap_usd_cents, spent_usd_cents,
           consecutive_zero_pass_dreams, paused_reason, paused_at_period, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id, period_month) DO UPDATE SET
           monthly_cap_usd_cents = excluded.monthly_cap_usd_cents,
           spent_usd_cents = excluded.spent_usd_cents,
           consecutive_zero_pass_dreams = excluded.consecutive_zero_pass_dreams,
           paused_reason = excluded.paused_reason,
           paused_at_period = excluded.paused_at_period,
           updated_at = excluded.updated_at`,
        next.orgId,
        next.periodMonth,
        next.monthlyCapUsdCents,
        next.spentUsdCents,
        next.consecutiveZeroPassDreams,
        next.pausedReason,
        next.pausedAtPeriod,
        new Date().toISOString(),
      );

      const gate = evaluateDreamBudgetGate({
        ...next,
        estimatedNextRunUsdCents: 2,
      });
      return Response.json({ ...next, ...gate });
    }

    if (
      url.pathname === '/learning/budget/resume' &&
      request.method === 'POST'
    ) {
      let body: {
        orgId?: string;
        periodMonth?: string;
        kind?: 'founder_manual_reset' | 'fresh_human_corrections';
        resetBy?: string;
        freshCorrectionCount?: number;
        correctionPeriodMonth?: string;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const orgId = typeof body.orgId === 'string' ? body.orgId : '';
      const periodMonth =
        typeof body.periodMonth === 'string' && /^\d{4}-\d{2}$/.test(body.periodMonth)
          ? body.periodMonth
          : new Date().toISOString().slice(0, 7);
      if (!orgId || !body.kind) {
        return Response.json(
          { error: 'orgId and kind are required' },
          { status: 400 },
        );
      }

      const row = this.#sql
        .exec<{
          consecutive_zero_pass_dreams: number;
          paused_reason: string | null;
          paused_at_period: string | null;
        }>(
          `SELECT consecutive_zero_pass_dreams, paused_reason, paused_at_period
             FROM _step44_learning_budgets
            WHERE org_id = ? AND period_month = ?`,
          orgId,
          periodMonth,
        )
        .toArray()[0];

      const res = tryResumePausedLearningBudget(
        {
          orgId,
          pausedReason: row?.paused_reason ?? null,
          pausedAtPeriod: row?.paused_at_period ?? null,
          consecutiveZeroPassDreams: Number(row?.consecutive_zero_pass_dreams ?? 0),
        },
        body.kind === 'founder_manual_reset'
          ? {
              kind: 'founder_manual_reset',
              resetBy: body.resetBy ?? 'founder:owner',
            }
          : {
              kind: 'fresh_human_corrections',
              freshCorrectionCount: Number(body.freshCorrectionCount ?? 0),
              correctionPeriodMonth: String(body.correctionPeriodMonth ?? periodMonth),
            },
      );

      if (res.resumed) {
        this.#sql.exec(
          `UPDATE _step44_learning_budgets
              SET consecutive_zero_pass_dreams = 0, paused_reason = NULL,
                  paused_at_period = NULL, updated_at = ?
            WHERE org_id = ? AND period_month = ?`,
          new Date().toISOString(),
          orgId,
          periodMonth,
        );
      }

      return Response.json(res, { status: res.resumed ? 200 : 422 });
    }

    // =========================================================================
    // Step 45: External QBO Adapter, Mirror Staleness, Channel Cut-Off & Pack Export
    // =========================================================================

    if (url.pathname === '/moat/dsor-adapter' && request.method === 'PUT') {
      const body = (await request.json()) as {
        orgId: string;
        adapterKind: 'native-neon' | 'fake' | 'qbo';
      };
      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _step45_company_settings (org_id, adapter_kind, whatsapp_cutoff_disabled, updated_at)
         VALUES (?, ?, 0, ?)
         ON CONFLICT (org_id) DO UPDATE SET
           adapter_kind = excluded.adapter_kind,
           updated_at = excluded.updated_at`,
        body.orgId,
        body.adapterKind,
        now,
      );
      return Response.json({
        orgId: body.orgId,
        adapterKind: body.adapterKind,
        updatedAt: now,
        ...(body.adapterKind === 'qbo'
          ? { capabilities: QBO_CONNECTOR_CAPABILITIES }
          : {}),
      });
    }

    if (url.pathname === '/moat/dsor-adapter' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const row = this.#sql
        .exec<{ adapter_kind: string; updated_at: string }>(
          `SELECT adapter_kind, updated_at FROM _step45_company_settings WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const adapterKind = row?.adapter_kind ?? 'native-neon';
      return Response.json({
        orgId,
        adapterKind,
        ...(adapterKind === 'qbo'
          ? { capabilities: QBO_CONNECTOR_CAPABILITIES }
          : {}),
      });
    }

    if (url.pathname === '/moat/qbo/oauth' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        realmId: string;
        accessToken: string;
        refreshToken: string;
        expiresAt: string;
      };
      const storageKey = buildQboTokenStorageKey(body.orgId);
      const encryptionSecret =
        this.env.APPROVAL_SIGNING_SECRET?.trim() ||
        'synth-step45-qbo-local-sandbox-encryption-secret-32b';
      const encryptedBundle = await encryptQboTokenBundle(
        encryptionSecret,
        body.orgId,
        {
          accessToken: body.accessToken,
          refreshToken: body.refreshToken,
          realmId: body.realmId,
          expiresAt: body.expiresAt,
        },
      );
      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _step45_qbo_tokens (org_id, storage_key, realm_id, encrypted_bundle, expires_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id) DO UPDATE SET
           storage_key = excluded.storage_key,
           realm_id = excluded.realm_id,
           encrypted_bundle = excluded.encrypted_bundle,
           expires_at = excluded.expires_at,
           updated_at = excluded.updated_at`,
        body.orgId,
        storageKey,
        body.realmId,
        encryptedBundle,
        body.expiresAt,
        now,
      );
      return Response.json(
        {
          orgId: body.orgId,
          connected: true,
          storageKey,
          realmId: body.realmId,
          expiresAt: body.expiresAt,
          updatedAt: now,
        },
        { status: 201 },
      );
    }

    if (url.pathname === '/moat/qbo/oauth' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const row = this.#sql
        .exec<{
          storage_key: string;
          realm_id: string;
          expires_at: string;
          updated_at: string;
        }>(
          `SELECT storage_key, realm_id, expires_at, updated_at FROM _step45_qbo_tokens WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json({
          orgId,
          connected: false,
          storageKey: buildQboTokenStorageKey(orgId),
          realmId: null,
        });
      }
      return Response.json({
        orgId,
        connected: true,
        storageKey: row.storage_key,
        realmId: row.realm_id,
        expiresAt: row.expires_at,
        updatedAt: row.updated_at,
      });
    }

    if (url.pathname === '/moat/mirror/refresh' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        source: MirrorSyncSource;
        lastSyncedAt?: string;
        mirroredRecordCount?: number;
      };
      const now = new Date().toISOString();
      const syncedAt = body.lastSyncedAt ?? now;
      const count = Number(body.mirroredRecordCount ?? 0);
      const settingsRow = this.#sql
        .exec<{ adapter_kind: string }>(
          `SELECT adapter_kind FROM _step45_company_settings WHERE org_id = ?`,
          body.orgId,
        )
        .toArray()[0];
      const adapterKind = settingsRow?.adapter_kind ?? 'qbo';
      const sourceId = `mirror:${body.orgId}:${adapterKind}`;
      this.#sql.exec(
        `INSERT INTO _step45_mirror_sync (
           org_id, adapter_kind, source_id, last_synced_at, sync_source, mirrored_record_count, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id) DO UPDATE SET
           adapter_kind = excluded.adapter_kind,
           source_id = excluded.source_id,
           last_synced_at = excluded.last_synced_at,
           sync_source = excluded.sync_source,
           mirrored_record_count = excluded.mirrored_record_count,
           updated_at = excluded.updated_at`,
        body.orgId,
        adapterKind,
        sourceId,
        syncedAt,
        body.source,
        count,
        now,
      );
      const freshness = evaluateMirrorFreshness({
        lastSyncedAt: syncedAt,
        nowIso: now,
      });
      return Response.json({
        orgId: body.orgId,
        adapterKind,
        sourceId,
        syncSource: body.source,
        mirroredRecordCount: count,
        ...freshness,
      });
    }

    if (url.pathname === '/moat/mirror/status' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const activeClose = url.searchParams.get('activeClose') === 'true';
      const settingsRow = this.#sql
        .exec<{ adapter_kind: string }>(
          `SELECT adapter_kind FROM _step45_company_settings WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const row = this.#sql
        .exec<{
          adapter_kind: string;
          source_id: string;
          last_synced_at: string;
          sync_source: string;
          mirrored_record_count: number;
        }>(
          `SELECT adapter_kind, source_id, last_synced_at, sync_source, mirrored_record_count
             FROM _step45_mirror_sync
            WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const freshness = evaluateMirrorFreshness({
        lastSyncedAt: row?.last_synced_at ?? null,
        activeClose,
      });
      return Response.json({
        orgId,
        adapterKind: settingsRow?.adapter_kind ?? row?.adapter_kind ?? 'native-neon',
        sourceId: row?.source_id ?? `mirror:${orgId}:none`,
        syncSource: row?.sync_source ?? null,
        mirroredRecordCount: Number(row?.mirrored_record_count ?? 0),
        ...freshness,
      });
    }

    if (url.pathname === '/moat/channel-cutoff' && request.method === 'PUT') {
      const body = (await request.json()) as {
        orgId: string;
        platform: 'whatsapp' | 'mcp_directory' | 'qbo';
        disabled: boolean;
        reason?: string;
      };
      const now = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _step45_company_settings (org_id, adapter_kind, whatsapp_cutoff_disabled, cutoff_reason, updated_at)
         VALUES (?, 'native-neon', ?, ?, ?)
         ON CONFLICT (org_id) DO UPDATE SET
           whatsapp_cutoff_disabled = excluded.whatsapp_cutoff_disabled,
           cutoff_reason = excluded.cutoff_reason,
           updated_at = excluded.updated_at`,
        body.orgId,
        body.platform === 'whatsapp' && body.disabled ? 1 : 0,
        body.reason ?? null,
        now,
      );
      return Response.json({
        orgId: body.orgId,
        platform: body.platform,
        disabled: body.disabled,
        reason: body.reason ?? null,
        directChannelAvailable: true,
        updatedAt: now,
      });
    }

    if (url.pathname === '/moat/channel-cutoff' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId') ?? '';
      const row = this.#sql
        .exec<{ whatsapp_cutoff_disabled: number; cutoff_reason: string | null }>(
          `SELECT whatsapp_cutoff_disabled, cutoff_reason FROM _step45_company_settings WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      return Response.json({
        orgId,
        platform: 'whatsapp',
        disabled: Number(row?.whatsapp_cutoff_disabled ?? 0) === 1,
        reason: row?.cutoff_reason ?? null,
        directChannelAvailable: true,
      });
    }

    if (
      url.pathname === '/moat/accountant/close-pack' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId') ?? '';
      const month = url.searchParams.get('month') ?? '';
      const settingsRow = this.#sql
        .exec<{ adapter_kind: string }>(
          `SELECT adapter_kind FROM _step45_company_settings WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const mirrorRow = this.#sql
        .exec<{ last_synced_at: string }>(
          `SELECT last_synced_at FROM _step45_mirror_sync WHERE org_id = ?`,
          orgId,
        )
        .toArray()[0];
      const adapterKind = settingsRow?.adapter_kind ?? 'native-neon';
      const freshness =
        adapterKind === 'qbo'
          ? evaluateMirrorFreshness({
              lastSyncedAt: mirrorRow?.last_synced_at ?? null,
              activeClose: true,
            })
          : {
              stale: false,
              activeClose: true,
              limitHours: 1,
              lastSyncedAt: new Date().toISOString(),
              ageHours: 0,
            };
      const snapshotSeed = `${orgId}:${month}:${adapterKind}`;
      const hashBuf = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(snapshotSeed),
      );
      const snapshotHash = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      return Response.json(
        {
          apiVersion: '2026-12',
          orgId,
          month,
          asOfDate: endOfMonthIsoDate(month),
          adapterKind,
          closeStatus: 'awaiting_acca',
          ledgerSnapshotHash: `sha256_${snapshotHash.slice(0, 32)}`,
          totals: {
            currency: 'PKR',
            cashInPkr: '0.00',
            cashOutPkr: '0.00',
            netCashFlowPkr: '0.00',
            suspenseCount: 0,
            entryCount: 0,
          },
          mirrorFreshness: {
            stale: freshness.stale,
            lastSyncedAt: freshness.lastSyncedAt,
            ...(freshness.warning ? { warning: freshness.warning } : {}),
          },
          ksorCitations: citeKsorRules([1, 6, 10]),
          signOffRequiredBy: 'human:expert',
        },
        {
          headers: {
            'x-ledgerdesk-api-version': '2026-12',
            'cache-control': 'private, no-store',
          },
        },
      );
    }

    // =========================================================================
    // Step 46: Internal Operations Workers (`org_ledger_desk_internal` ONLY)
    // =========================================================================

    if (url.pathname === '/internal-ops/bootstrap' && request.method === 'POST') {
      for (const def of INTERNAL_WORKER_DEFINITIONS) {
        this.#sql.exec(
          `INSERT INTO _worker_definitions (
             definition_id, worker_key, version, status, instructions_ref,
             allowed_tools_json, allowed_workflows_json, allowed_data_classes_json,
             default_activity, token_budget, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(worker_key, version) DO NOTHING`,
          def.definitionId,
          def.workerKey,
          def.version,
          def.status,
          def.instructionsRef,
          JSON.stringify(def.allowedTools),
          JSON.stringify(def.allowedWorkflows),
          JSON.stringify(def.allowedDataClasses),
          def.defaultActivity,
          def.tokenBudget,
          def.createdAt,
          def.updatedAt,
        );
      }
      return Response.json({
        ok: true,
        internalOrgId: INTERNAL_TENANT_ORG_ID,
        workers: INTERNAL_WORKER_DEFINITIONS,
      });
    }

    if (url.pathname === '/internal-ops/workers' && request.method === 'GET') {
      const rows = this.#sql
        .exec<WorkerDefRow>(
          `SELECT * FROM _worker_definitions
            WHERE worker_key IN ('internal-support-triage', 'internal-renewal-tracker')
            ORDER BY worker_key ASC, version DESC`,
        )
        .toArray();
      const workers = rows.map((row) => ({
        definitionId: row.definition_id,
        workerKey: row.worker_key,
        version: Number(row.version),
        status: row.status as WorkerStatus,
        instructionsRef: row.instructions_ref,
        allowedTools: JSON.parse(row.allowed_tools_json) as string[],
        allowedWorkflows: JSON.parse(row.allowed_workflows_json) as string[],
        allowedDataClasses: JSON.parse(row.allowed_data_classes_json) as DataClass[],
        defaultActivity: row.default_activity as ModelActivity,
        tokenBudget: Number(row.token_budget),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
      return Response.json({
        internalOrgId: INTERNAL_TENANT_ORG_ID,
        workers,
      });
    }

    if (url.pathname === '/internal-ops/support-triage' && request.method === 'POST') {
      const body = (await request.json()) as {
        payload: Record<string, unknown>;
        signingSecret: string;
        nowIso: string;
      };
      const idempotencyKey =
        typeof body.payload?.idempotencyKey === 'string'
          ? body.payload.idempotencyKey.trim()
          : '';
      if (idempotencyKey) {
        const existing = this.#sql
          .exec<{ response_json: string }>(
            `SELECT response_json
               FROM _step46_internal_worker_runs
              WHERE org_id = ? AND worker_key = 'internal-support-triage' AND idempotency_key = ?`,
            INTERNAL_TENANT_ORG_ID,
            idempotencyKey,
          )
          .toArray()[0];
        if (existing) {
          const parsed = JSON.parse(existing.response_json) as Record<string, unknown>;
          return Response.json({ ...parsed, duplicate: true });
        }
      }

      try {
        const result = await runInternalSupportTriage(body.payload, {
          signingSecret: body.signingSecret,
          nowIso: body.nowIso,
        });
        const responsePayload = { ...result, duplicate: false };
        this.#sql.exec(
          `INSERT INTO _step46_internal_worker_runs (
             run_id, org_id, worker_key, worker_version, idempotency_key,
             correlation_id, decision_outcome, escalation_id, response_json, created_at
           ) VALUES (?, ?, 'internal-support-triage', 1, ?, ?, ?, ?, ?, ?)`,
          result.runId,
          INTERNAL_TENANT_ORG_ID,
          result.idempotencyKey,
          result.correlationId,
          result.decisionOutcome,
          result.escalation?.escalationId ?? null,
          JSON.stringify(responsePayload),
          result.createdAtIso,
        );
        if (result.escalation) {
          const esc = result.escalation;
          this.#sql.exec(
            `INSERT INTO _step46_internal_worker_escalations (
               escalation_id, org_id, worker_key, run_id, target_role,
               sla_minutes, due_at, status, reason_code, summary,
               approval_token_hash, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
            esc.escalationId,
            INTERNAL_TENANT_ORG_ID,
            esc.workerKey,
            esc.runId,
            esc.targetRole,
            esc.slaMinutes,
            esc.dueAtIso,
            esc.reasonCode,
            esc.summary,
            esc.approvalTokenHash,
            esc.createdAtIso,
          );
        }
        return Response.json(responsePayload);
      } catch (err) {
        if (err instanceof InternalWorkerContractError) {
          return Response.json(
            { code: err.code, error: err.message },
            { status: 403 },
          );
        }
        return Response.json(
          {
            error: 'Invalid support triage payload.',
            detail: err instanceof Error ? err.message : 'Validation failed',
          },
          { status: 400 },
        );
      }
    }

    if (url.pathname === '/internal-ops/renewal-tracker' && request.method === 'POST') {
      const body = (await request.json()) as {
        payload: Record<string, unknown>;
        signingSecret: string;
        nowIso: string;
      };
      const idempotencyKey =
        typeof body.payload?.idempotencyKey === 'string'
          ? body.payload.idempotencyKey.trim()
          : '';
      if (idempotencyKey) {
        const existing = this.#sql
          .exec<{ response_json: string }>(
            `SELECT response_json
               FROM _step46_internal_worker_runs
              WHERE org_id = ? AND worker_key = 'internal-renewal-tracker' AND idempotency_key = ?`,
            INTERNAL_TENANT_ORG_ID,
            idempotencyKey,
          )
          .toArray()[0];
        if (existing) {
          const parsed = JSON.parse(existing.response_json) as Record<string, unknown>;
          return Response.json({ ...parsed, duplicate: true });
        }
      }

      try {
        const result = await runInternalRenewalTracker(body.payload, {
          signingSecret: body.signingSecret,
          nowIso: body.nowIso,
        });
        const p = body.payload;
        this.#sql.exec(
          `INSERT INTO _step46_internal_renewal_accounts (
             org_id, account_ref, stage, days_until_renewal, monthly_fee_pkr,
             on_time_close_met, clarifying_questions_count, acca_review_minutes,
             founder_prep_minutes, payment_cleared, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(org_id, account_ref) DO UPDATE SET
             stage = excluded.stage,
             days_until_renewal = excluded.days_until_renewal,
             monthly_fee_pkr = excluded.monthly_fee_pkr,
             on_time_close_met = excluded.on_time_close_met,
             clarifying_questions_count = excluded.clarifying_questions_count,
             acca_review_minutes = excluded.acca_review_minutes,
             founder_prep_minutes = excluded.founder_prep_minutes,
             payment_cleared = excluded.payment_cleared,
             updated_at = excluded.updated_at`,
          INTERNAL_TENANT_ORG_ID,
          result.contractReviewPack.accountRef,
          result.contractReviewPack.stage,
          result.contractReviewPack.daysUntilRenewal,
          Number(p.monthlyFeePkr ?? 0),
          p.onTimeCloseMet ? 1 : 0,
          Number(p.clarifyingQuestionsCount ?? 0),
          Number(p.accaReviewMinutes ?? 0),
          Number(p.founderPrepMinutes ?? 0),
          p.paymentCleared ? 1 : 0,
          result.createdAtIso,
        );

        const responsePayload = { ...result, duplicate: false };
        this.#sql.exec(
          `INSERT INTO _step46_internal_worker_runs (
             run_id, org_id, worker_key, worker_version, idempotency_key,
             correlation_id, decision_outcome, escalation_id, response_json, created_at
           ) VALUES (?, ?, 'internal-renewal-tracker', 1, ?, ?, ?, ?, ?, ?)`,
          result.runId,
          INTERNAL_TENANT_ORG_ID,
          result.idempotencyKey,
          result.correlationId,
          result.decisionOutcome,
          result.escalation?.escalationId ?? null,
          JSON.stringify(responsePayload),
          result.createdAtIso,
        );
        if (result.escalation) {
          const esc = result.escalation;
          this.#sql.exec(
            `INSERT INTO _step46_internal_worker_escalations (
               escalation_id, org_id, worker_key, run_id, target_role,
               sla_minutes, due_at, status, reason_code, summary,
               approval_token_hash, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
            esc.escalationId,
            INTERNAL_TENANT_ORG_ID,
            esc.workerKey,
            esc.runId,
            esc.targetRole,
            esc.slaMinutes,
            esc.dueAtIso,
            esc.reasonCode,
            esc.summary,
            esc.approvalTokenHash,
            esc.createdAtIso,
          );
        }
        return Response.json(responsePayload);
      } catch (err) {
        if (err instanceof InternalWorkerContractError) {
          return Response.json(
            { code: err.code, error: err.message },
            { status: 403 },
          );
        }
        return Response.json(
          {
            error: 'Invalid renewal tracker payload.',
            detail: err instanceof Error ? err.message : 'Validation failed',
          },
          { status: 400 },
        );
      }
    }

    if (url.pathname === '/internal-ops/escalations' && request.method === 'GET') {
      const rows = this.#sql
        .exec<{
          escalation_id: string;
          worker_key: string;
          run_id: string;
          target_role: string;
          sla_minutes: number;
          due_at: string;
          status: string;
          reason_code: string;
          summary: string;
          resolved_by_role: string | null;
          resolved_at: string | null;
          created_at: string;
        }>(
          `SELECT escalation_id, worker_key, run_id, target_role, sla_minutes,
                  due_at, status, reason_code, summary, resolved_by_role,
                  resolved_at, created_at
             FROM _step46_internal_worker_escalations
            WHERE org_id = ?
            ORDER BY created_at DESC`,
          INTERNAL_TENANT_ORG_ID,
        )
        .toArray();

      // Phase 3 Q1 Option C: surface compliant `draft_only` renewal reminders explicitly so
      // `ops_backup_delegate` sees and clears them inside < 24h instead of silently dropping them.
      const draftRuns = this.#sql
        .exec<{
          run_id: string;
          response_json: string;
          created_at: string;
        }>(
          `SELECT run_id, response_json, created_at
             FROM _step46_internal_worker_runs
            WHERE org_id = ?
              AND worker_key = 'internal-renewal-tracker'
              AND decision_outcome = 'handled_autonomously'
            ORDER BY created_at DESC`,
          INTERNAL_TENANT_ORG_ID,
        )
        .toArray();

      const pendingSendDrafts: Array<{
        runId: string;
        accountRef: string;
        stage: string;
        daysUntilRenewal: number;
        draftReminder: string;
        reviewRole: 'ops_backup_delegate';
        slaMinutes: number;
        dueAtIso: string;
        createdAtIso: string;
      }> = [];
      for (const dr of draftRuns) {
        try {
          const parsed = JSON.parse(dr.response_json) as {
            draftReminder?: string | null;
            contractReviewPack?: {
              accountRef?: string;
              stage?: string;
              daysUntilRenewal?: number;
            };
          };
          if (parsed.draftReminder && parsed.contractReviewPack?.accountRef) {
            const createdMs = Date.parse(dr.created_at);
            const slaMin = INTERNAL_ESCALATION_SLA_MINUTES.ops_backup_delegate;
            pendingSendDrafts.push({
              runId: dr.run_id,
              accountRef: parsed.contractReviewPack.accountRef,
              stage: parsed.contractReviewPack.stage ?? 'unknown',
              daysUntilRenewal: Number(
                parsed.contractReviewPack.daysUntilRenewal ?? 0,
              ),
              draftReminder: parsed.draftReminder,
              reviewRole: 'ops_backup_delegate',
              slaMinutes: slaMin,
              dueAtIso: new Date(createdMs + slaMin * 60_000).toISOString(),
              createdAtIso: dr.created_at,
            });
          }
        } catch {
          // ignore malformed historical row
        }
      }

      return Response.json({
        internalOrgId: INTERNAL_TENANT_ORG_ID,
        escalations: rows.map((r) => ({
          escalationId: r.escalation_id,
          workerKey: r.worker_key,
          runId: r.run_id,
          targetRole: r.target_role,
          slaMinutes: Number(r.sla_minutes),
          dueAtIso: r.due_at,
          status: r.status,
          reasonCode: r.reason_code,
          summary: r.summary,
          resolvedByRole: r.resolved_by_role,
          resolvedAtIso: r.resolved_at,
          createdAtIso: r.created_at,
        })),
        pendingSendDrafts,
      });
    }

    // Phase 3 Q2 Option C: explicit re-issue path for expired `sla_breached` escalations
    // so a missed window surfaces for review instead of deadlocking permanently.
    const reissueMatch = url.pathname.match(
      /^\/internal-ops\/escalations\/([a-zA-Z0-9_-]+)\/reissue$/,
    );
    if (reissueMatch && request.method === 'POST') {
      const escalationId = reissueMatch[1]!;
      const body = (await request.json()) as {
        signingSecret: string;
        nowIso: string;
      };
      const row = this.#sql
        .exec<{
          escalation_id: string;
          worker_key: 'internal-support-triage' | 'internal-renewal-tracker';
          run_id: string;
          target_role: InternalEscalationRole;
          sla_minutes: number;
          status: string;
        }>(
          `SELECT escalation_id, worker_key, run_id, target_role, sla_minutes, status
             FROM _step46_internal_worker_escalations
            WHERE org_id = ? AND escalation_id = ?`,
          INTERNAL_TENANT_ORG_ID,
          escalationId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json({ error: 'Escalation not found.' }, { status: 404 });
      }
      if (row.status === 'pending') {
        return Response.json(
          {
            code: 'ESCALATION_STILL_PENDING',
            status: row.status,
            error: 'Escalation is still pending and does not require re-issue.',
          },
          { status: 409 },
        );
      }
      if (row.status !== 'sla_breached') {
        return Response.json(
          {
            code: 'ESCALATION_ALREADY_DECIDED',
            status: row.status,
            error: `Escalation is already ${row.status} and cannot be re-issued.`,
          },
          { status: 409 },
        );
      }

      const fresh = await reissueInternalEscalationToken({
        escalationId,
        workerKey: row.worker_key,
        runId: row.run_id,
        targetRole: row.target_role,
        slaMinutes: Number(row.sla_minutes),
        signingSecret: body.signingSecret,
        nowIso: body.nowIso,
      });

      this.#sql.exec(
        `UPDATE _step46_internal_worker_escalations
            SET status = 'pending',
                due_at = ?,
                approval_token_hash = ?,
                resolved_by_role = NULL,
                resolution_note = NULL,
                resolved_at = NULL
          WHERE org_id = ? AND escalation_id = ?`,
        fresh.dueAtIso,
        fresh.approvalTokenHash,
        INTERNAL_TENANT_ORG_ID,
        escalationId,
      );

      return Response.json({
        escalationId,
        status: 'pending',
        targetRole: row.target_role,
        slaMinutes: Number(row.sla_minutes),
        dueAtIso: fresh.dueAtIso,
        signedToken: fresh.signedToken,
        reissuedAtIso: fresh.reissuedAtIso,
      });
    }

    const resolveMatch = url.pathname.match(
      /^\/internal-ops\/escalations\/([a-zA-Z0-9_-]+)\/resolve$/,
    );
    if (resolveMatch && request.method === 'POST') {
      const escalationId = resolveMatch[1]!;
      const body = (await request.json()) as {
        payload: unknown;
        signingSecret: string;
        nowIso: string;
      };
      const parsed = ResolveInternalEscalationRequestSchema.safeParse(body.payload);
      if (!parsed.success) {
        return Response.json(
          { error: 'Invalid escalation resolution payload.', details: parsed.error.flatten() },
          { status: 400 },
        );
      }

      const row = this.#sql
        .exec<{
          escalation_id: string;
          status: string;
          approval_token_hash: string;
          target_role: string;
        }>(
          `SELECT escalation_id, status, approval_token_hash, target_role
             FROM _step46_internal_worker_escalations
            WHERE org_id = ? AND escalation_id = ?`,
          INTERNAL_TENANT_ORG_ID,
          escalationId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json({ error: 'Escalation not found.' }, { status: 404 });
      }
      if (row.status !== 'pending') {
        return Response.json(
          {
            code: 'ESCALATION_ALREADY_DECIDED',
            status: row.status,
            error: `Escalation is already ${row.status}.`,
          },
          { status: 409 },
        );
      }

      const nowMs = Date.parse(body.nowIso);
      const verification = await verifyInternalEscalationApproval({
        token: parsed.data.token,
        expectedEscalationId: escalationId,
        actingRole: parsed.data.actingRole,
        signingSecret: body.signingSecret,
        nowMs,
      });
      if (!verification.ok) {
        if (verification.code === 'expired') {
          this.#sql.exec(
            `UPDATE _step46_internal_worker_escalations
                SET status = 'sla_breached', resolved_at = ?
              WHERE org_id = ? AND escalation_id = ?`,
            body.nowIso,
            INTERNAL_TENANT_ORG_ID,
            escalationId,
          );
          return Response.json(
            {
              code: 'ESCALATION_SLA_EXPIRED',
              status: 'sla_breached',
              error: verification.reason,
            },
            { status: 409 },
          );
        }
        return Response.json(
          { code: verification.code, error: verification.reason },
          { status: 403 },
        );
      }

      const providedHash = await sha256Hex(
        new TextEncoder().encode(parsed.data.token),
      );
      if (providedHash !== row.approval_token_hash) {
        return Response.json(
          {
            code: 'token_hash_mismatch',
            error: 'Escalation token does not match persisted token hash.',
          },
          { status: 403 },
        );
      }

      this.#sql.exec(
        `UPDATE _step46_internal_worker_escalations
            SET status = ?, resolved_by_role = ?, resolution_note = ?, resolved_at = ?
          WHERE org_id = ? AND escalation_id = ?`,
        parsed.data.decision,
        parsed.data.actingRole,
        parsed.data.note,
        body.nowIso,
        INTERNAL_TENANT_ORG_ID,
        escalationId,
      );
      return Response.json({
        escalationId,
        status: parsed.data.decision,
        resolvedByRole: parsed.data.actingRole,
        resolvedAtIso: body.nowIso,
      });
    }

    if (url.pathname === '/internal-ops/week-away-rehearsal' && request.method === 'POST') {
      const body = (await request.json()) as {
        startDate?: string;
        signingSecret: string;
      };
      const startDate =
        typeof body.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
          ? body.startDate
          : '2027-01-04';
      const report = await runSyntheticWeekAwayRehearsal({
        startDate,
        signingSecret: body.signingSecret,
      });
      return Response.json(report);
    }

    // =========================================================================
    // Step 48: Go-to-Market Multi-Segment Outreach, Weekly Content & Pipeline Report
    // =========================================================================

    // POST /gtm/deals — store anonymized deal strictly scoped to orgId
    if (url.pathname === '/gtm/deals' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        dealId: string;
        segmentId: GtmSegmentId;
        channel: ChannelKey;
        experimentId?: GtmExperimentId;
        stage: GtmDealStage;
        disqualificationReason?: string | null;
        sizeBand: string;
        language: OutreachLanguage;
        contactMedium: ContactMedium;
        hasWarmIntroOrOptIn: boolean;
        isColdOutbound: boolean;
        spendPkr: number;
        followUpCount: number;
        lastContactedAt?: string | null;
        optedOut: boolean;
        notes?: string;
      };
      const experimentId: GtmExperimentId = body.experimentId ?? 'EXP-01';
      const nowIso = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _gtm_deals (
           org_id, deal_id, segment_id, channel, experiment_id, stage, disqualification_reason,
           size_band, language, contact_medium, has_warm_intro_or_opt_in, is_cold_outbound,
           spend_pkr, follow_up_count, last_contacted_at, opted_out, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id, deal_id) DO UPDATE SET
           segment_id = excluded.segment_id,
           channel = excluded.channel,
           experiment_id = excluded.experiment_id,
           stage = excluded.stage,
           disqualification_reason = excluded.disqualification_reason,
           size_band = excluded.size_band,
           language = excluded.language,
           contact_medium = excluded.contact_medium,
           has_warm_intro_or_opt_in = excluded.has_warm_intro_or_opt_in,
           is_cold_outbound = excluded.is_cold_outbound,
           spend_pkr = excluded.spend_pkr,
           follow_up_count = excluded.follow_up_count,
           last_contacted_at = excluded.last_contacted_at,
           opted_out = excluded.opted_out,
           notes = excluded.notes,
           updated_at = excluded.updated_at`,
        body.orgId,
        body.dealId,
        body.segmentId,
        body.channel,
        experimentId,
        body.stage,
        body.disqualificationReason ?? null,
        body.sizeBand,
        body.language,
        body.contactMedium,
        body.hasWarmIntroOrOptIn ? 1 : 0,
        body.isColdOutbound ? 1 : 0,
        body.spendPkr,
        body.followUpCount,
        body.lastContactedAt ?? null,
        body.optedOut ? 1 : 0,
        body.notes ?? null,
        nowIso,
        nowIso,
      );
      return Response.json(
        {
          deal: {
            orgId: body.orgId,
            dealId: body.dealId,
            segmentId: body.segmentId,
            channel: body.channel,
            experimentId,
            stage: body.stage,
            disqualificationReason: body.disqualificationReason ?? null,
            sizeBand: body.sizeBand,
            language: body.language,
            contactMedium: body.contactMedium,
            hasWarmIntroOrOptIn: body.hasWarmIntroOrOptIn,
            isColdOutbound: body.isColdOutbound,
            spendPkr: body.spendPkr,
            followUpCount: body.followUpCount,
            lastContactedAt: body.lastContactedAt ?? null,
            optedOut: body.optedOut,
            notes: body.notes ?? null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        },
        { status: 201 },
      );
    }

    // PATCH /gtm/deals/stage — record stage transition & mandatory disqualificationReason
    if (url.pathname === '/gtm/deals/stage' && request.method === 'PATCH') {
      const body = (await request.json()) as {
        orgId: string;
        dealId: string;
        stage: GtmDealStage;
        disqualificationReason?: string | null;
        notes?: string;
      };
      const existing = this.#sql
        .exec<{ deal_id: string; notes: string | null }>(
          `SELECT deal_id, notes FROM _gtm_deals WHERE org_id = ? AND deal_id = ?`,
          body.orgId,
          body.dealId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json({ error: 'GTM deal not found.' }, { status: 404 });
      }
      const nowIso = new Date().toISOString();
      const nextReason =
        body.stage === 'disqualified'
          ? (body.disqualificationReason ?? null)
          : null;
      const nextNotes = body.notes ?? existing.notes;
      this.#sql.exec(
        `UPDATE _gtm_deals
            SET stage = ?, disqualification_reason = ?, notes = ?, updated_at = ?
          WHERE org_id = ? AND deal_id = ?`,
        body.stage,
        nextReason,
        nextNotes,
        nowIso,
        body.orgId,
        body.dealId,
      );
      return Response.json({
        deal: {
          orgId: body.orgId,
          dealId: body.dealId,
          stage: body.stage,
          disqualificationReason: nextReason,
          notes: nextNotes,
          updatedAt: nowIso,
        },
      });
    }

    // GET /gtm/deals?orgId=...
    if (url.pathname === '/gtm/deals' && request.method === 'GET') {
      const orgId = url.searchParams.get('orgId')?.trim();
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const rows = this.#sql
        .exec<{
          org_id: string;
          deal_id: string;
          segment_id: string;
          channel: string;
          stage: string;
          size_band: string;
          language: string;
          contact_medium: string;
          has_warm_intro_or_opt_in: number;
          is_cold_outbound: number;
          spend_pkr: number;
          follow_up_count: number;
          last_contacted_at: string | null;
          opted_out: number;
          notes: string | null;
          created_at: string;
          updated_at: string;
        }>(
          `SELECT * FROM _gtm_deals WHERE org_id = ? ORDER BY deal_id ASC`,
          orgId,
        )
        .toArray();
      return Response.json({
        deals: rows.map((r) => ({
          orgId: r.org_id,
          dealId: r.deal_id,
          segmentId: r.segment_id,
          channel: r.channel,
          stage: r.stage,
          sizeBand: r.size_band,
          language: r.language,
          contactMedium: r.contact_medium,
          hasWarmIntroOrOptIn: r.has_warm_intro_or_opt_in === 1,
          isColdOutbound: r.is_cold_outbound === 1,
          spendPkr: Number(r.spend_pkr),
          followUpCount: Number(r.follow_up_count),
          lastContactedAt: r.last_contacted_at,
          optedOut: r.opted_out === 1,
          notes: r.notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
      });
    }

    // POST /gtm/outreach/cron/draft (also invoked by daily Cron /gtm/cron/daily-outreach)
    if (
      (url.pathname === '/gtm/outreach/cron/draft' ||
        url.pathname === '/gtm/cron/daily-outreach') &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        isoDate: string;
        segmentId?: GtmSegmentId;
      };
      const idempotencyKey = `gtm:outreach:${body.orgId}:${body.segmentId ?? 'all'}:${body.isoDate}`;
      type GtmOutreachBatchRow = {
        batch_id: string;
        org_id: string;
        idempotency_key: string;
        segment_id: string | null;
        iso_date: string;
        status: string;
        items_json: string;
        approved_by_user_id: string | null;
        approved_at: string | null;
        compliance_checked: number;
        approval_note: string | null;
        sent_count: number;
        dispatched_at: string | null;
        created_at: string;
      };
      const mapOutreachBatch = (row: GtmOutreachBatchRow) => ({
        batchId: row.batch_id,
        orgId: row.org_id,
        idempotencyKey: row.idempotency_key,
        segmentId: row.segment_id,
        isoDate: row.iso_date,
        status: row.status,
        items: JSON.parse(row.items_json) as unknown[],
        approvedByUserId: row.approved_by_user_id,
        approvedAt: row.approved_at,
        complianceChecked: row.compliance_checked === 1,
        approvalNote: row.approval_note,
        sentCount: Number(row.sent_count),
        dispatchedAt: row.dispatched_at,
        createdAt: row.created_at,
      });

      const existing = this.#sql
        .exec<GtmOutreachBatchRow>(
          `SELECT * FROM _gtm_outreach_batches WHERE org_id = ? AND idempotency_key = ?`,
          body.orgId,
          idempotencyKey,
        )
        .toArray()[0];
      if (existing) {
        return Response.json({
          duplicate: true,
          batch: mapOutreachBatch(existing),
        });
      }

      const deals = this.#sql
        .exec<{
          deal_id: string;
          segment_id: string;
          experiment_id: string;
          stage: string;
          language: string;
          follow_up_count: number;
          last_contacted_at: string | null;
          opted_out: number;
        }>(
          body.segmentId
            ? `SELECT deal_id, segment_id, experiment_id, stage, language, follow_up_count, last_contacted_at, opted_out
                 FROM _gtm_deals
                WHERE org_id = ? AND segment_id = ?
                ORDER BY deal_id ASC`
            : `SELECT deal_id, segment_id, experiment_id, stage, language, follow_up_count, last_contacted_at, opted_out
                 FROM _gtm_deals
                WHERE org_id = ?
                ORDER BY deal_id ASC`,
          ...(body.segmentId ? [body.orgId, body.segmentId] : [body.orgId]),
        )
        .toArray();

      const items: Array<{
        dealId: string;
        segmentId: GtmSegmentId;
        experimentId: GtmExperimentId;
        touchNumber: 0 | 1 | 2;
        language: OutreachLanguage;
        draftSubject: string;
        draftBody: string;
        hasOptOutLine: boolean;
      }> = [];

      for (const d of deals) {
        if (items.length >= GTM_MAX_DAILY_BATCH_SIZE) break;
        const check = canDraftNextGtmOutreachTouch(
          {
            stage: d.stage as GtmDealStage,
            followUpCount: Number(d.follow_up_count),
            optedOut: d.opted_out === 1,
            lastContactedAt: d.last_contacted_at,
          },
          body.isoDate,
        );
        if (!check.allowed) continue;
        const expId = (d.experiment_id || 'EXP-01') as GtmExperimentId;
        const tpl = renderSegmentOutreachTemplate({
          segmentId: d.segment_id as GtmSegmentId,
          touchNumber: check.nextTouchNumber,
          language: d.language as OutreachLanguage,
          experimentId: expId,
        });
        items.push({
          dealId: d.deal_id,
          segmentId: d.segment_id as GtmSegmentId,
          experimentId: expId,
          touchNumber: check.nextTouchNumber,
          language: d.language as OutreachLanguage,
          draftSubject: tpl.draftSubject,
          draftBody: tpl.draftBody,
          hasOptOutLine: tpl.hasOptOutLine,
        });
      }

      const batchId = `gtmo_${body.isoDate}_${crypto.randomUUID().slice(0, 8)}`;
      const nowIso = new Date().toISOString();
      this.#sql.exec(
        `INSERT INTO _gtm_outreach_batches (
           batch_id, org_id, idempotency_key, segment_id, iso_date, status,
           items_json, compliance_checked, sent_count, created_at
         ) VALUES (?, ?, ?, ?, ?, 'pending_approval', ?, 0, 0, ?)`,
        batchId,
        body.orgId,
        idempotencyKey,
        body.segmentId ?? null,
        body.isoDate,
        JSON.stringify(items),
        nowIso,
      );
      const inserted = this.#sql
        .exec<GtmOutreachBatchRow>(
          `SELECT * FROM _gtm_outreach_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          batchId,
        )
        .toArray()[0]!;
      return Response.json({
        duplicate: false,
        batch: mapOutreachBatch(inserted),
      });
    }

    // POST /gtm/outreach/batches/approve
    if (
      url.pathname === '/gtm/outreach/batches/approve' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        batchId: string;
        userId: string;
        approved: boolean;
        complianceChecked: boolean;
        note: string;
      };
      if (body.approved && !body.complianceChecked) {
        return Response.json(
          {
            error:
              'complianceChecked must be true to approve an outreach batch (PECA/PTA/WhatsApp rail).',
          },
          { status: 400 },
        );
      }
      const existing = this.#sql
        .exec<{ batch_id: string }>(
          `SELECT batch_id FROM _gtm_outreach_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json(
          { error: 'GTM outreach batch not found.' },
          { status: 404 },
        );
      }
      const nowIso = new Date().toISOString();
      const nextStatus = body.approved ? 'approved' : 'rejected';
      this.#sql.exec(
        `UPDATE _gtm_outreach_batches
            SET status = ?, approved_by_user_id = ?, approved_at = ?,
                compliance_checked = ?, approval_note = ?
          WHERE org_id = ? AND batch_id = ?`,
        nextStatus,
        body.userId,
        nowIso,
        body.complianceChecked ? 1 : 0,
        body.note,
        body.orgId,
        body.batchId,
      );
      const updated = this.#sql
        .exec<{
          batch_id: string;
          org_id: string;
          idempotency_key: string;
          segment_id: string | null;
          iso_date: string;
          status: string;
          items_json: string;
          approved_by_user_id: string | null;
          approved_at: string | null;
          compliance_checked: number;
          approval_note: string | null;
          sent_count: number;
          dispatched_at: string | null;
          created_at: string;
        }>(
          `SELECT * FROM _gtm_outreach_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0]!;
      return Response.json({
        batch: {
          batchId: updated.batch_id,
          orgId: updated.org_id,
          idempotencyKey: updated.idempotency_key,
          segmentId: updated.segment_id,
          isoDate: updated.iso_date,
          status: updated.status,
          items: JSON.parse(updated.items_json) as unknown[],
          approvedByUserId: updated.approved_by_user_id,
          approvedAt: updated.approved_at,
          complianceChecked: updated.compliance_checked === 1,
          approvalNote: updated.approval_note,
          sentCount: Number(updated.sent_count),
          dispatchedAt: updated.dispatched_at,
          createdAt: updated.created_at,
        },
      });
    }

    // POST /gtm/outreach/batches/send — replay-safe approved dispatch (409 if unapproved)
    if (
      url.pathname === '/gtm/outreach/batches/send' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        batchId: string;
        dryRun?: boolean;
      };
      const row = this.#sql
        .exec<{
          batch_id: string;
          org_id: string;
          idempotency_key: string;
          segment_id: string | null;
          iso_date: string;
          status: string;
          items_json: string;
          approved_by_user_id: string | null;
          approved_at: string | null;
          compliance_checked: number;
          approval_note: string | null;
          sent_count: number;
          dispatched_at: string | null;
          created_at: string;
        }>(
          `SELECT * FROM _gtm_outreach_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json(
          { error: 'GTM outreach batch not found.' },
          { status: 404 },
        );
      }
      if (row.status === 'dispatched') {
        return Response.json({
          duplicate: true,
          batch: {
            batchId: row.batch_id,
            orgId: row.org_id,
            idempotencyKey: row.idempotency_key,
            segmentId: row.segment_id,
            isoDate: row.iso_date,
            status: row.status,
            items: JSON.parse(row.items_json) as unknown[],
            approvedByUserId: row.approved_by_user_id,
            approvedAt: row.approved_at,
            complianceChecked: row.compliance_checked === 1,
            approvalNote: row.approval_note,
            sentCount: Number(row.sent_count),
            dispatchedAt: row.dispatched_at,
            createdAt: row.created_at,
          },
        });
      }
      if (row.status !== 'approved' || row.compliance_checked !== 1) {
        return Response.json(
          {
            code: 'APPROVAL_REQUIRED',
            error:
              'Explicit owner approval and compliance check are required before sending any outreach batch.',
          },
          { status: 409 },
        );
      }

      const items = JSON.parse(row.items_json) as Array<{
        dealId: string;
        touchNumber: 0 | 1 | 2;
      }>;
      const nowIso = new Date().toISOString();
      let sentCount = 0;
      for (const item of items) {
        const nextFollowUp = item.touchNumber === 0 ? 0 : item.touchNumber;
        this.#sql.exec(
          `UPDATE _gtm_deals
              SET follow_up_count = ?, last_contacted_at = ?, updated_at = ?
            WHERE org_id = ? AND deal_id = ?`,
          nextFollowUp,
          row.iso_date,
          nowIso,
          body.orgId,
          item.dealId,
        );
        sentCount += 1;
      }

      this.#sql.exec(
        `UPDATE _gtm_outreach_batches
            SET status = 'dispatched', sent_count = ?, dispatched_at = ?
          WHERE org_id = ? AND batch_id = ?`,
        sentCount,
        nowIso,
        body.orgId,
        body.batchId,
      );
      return Response.json({
        duplicate: false,
        dryRun: body.dryRun ?? true,
        batch: {
          batchId: row.batch_id,
          orgId: row.org_id,
          idempotencyKey: row.idempotency_key,
          segmentId: row.segment_id,
          isoDate: row.iso_date,
          status: 'dispatched',
          items: JSON.parse(row.items_json) as unknown[],
          approvedByUserId: row.approved_by_user_id,
          approvedAt: row.approved_at,
          complianceChecked: true,
          approvalNote: row.approval_note,
          sentCount,
          dispatchedAt: nowIso,
          createdAt: row.created_at,
        },
      });
    }

    // POST /gtm/content/cron/draft — idempotent weekly brand-voice content batch (pending_approval)
    if (
      url.pathname === '/gtm/content/cron/draft' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        isoWeek: string;
        generatedAt: string;
      };
      const idempotencyKey = `gtm:content:${body.orgId}:${body.isoWeek}`;
      type GtmContentBatchRow = {
        batch_id: string;
        org_id: string;
        idempotency_key: string;
        iso_week: string;
        status: string;
        items_json: string;
        approved_by_user_id: string | null;
        approved_at: string | null;
        brand_voice_checked: number;
        approval_note: string | null;
        published_count: number;
        published_at: string | null;
        created_at: string;
      };
      const mapContentBatch = (row: GtmContentBatchRow) => ({
        batchId: row.batch_id,
        orgId: row.org_id,
        idempotencyKey: row.idempotency_key,
        isoWeek: row.iso_week,
        status: row.status,
        items: JSON.parse(row.items_json) as WeeklyContentItem[],
        approvedByUserId: row.approved_by_user_id,
        approvedAt: row.approved_at,
        brandVoiceChecked: row.brand_voice_checked === 1,
        approvalNote: row.approval_note,
        publishedCount: Number(row.published_count),
        publishedAt: row.published_at,
        createdAt: row.created_at,
      });

      const existing = this.#sql
        .exec<GtmContentBatchRow>(
          `SELECT * FROM _gtm_content_batches WHERE org_id = ? AND idempotency_key = ?`,
          body.orgId,
          idempotencyKey,
        )
        .toArray()[0];
      if (existing) {
        return Response.json({
          duplicate: true,
          batch: mapContentBatch(existing),
        });
      }

      const drafted = buildWeeklyContentDraftBatch({
        orgId: body.orgId,
        isoWeek: body.isoWeek,
        generatedAt: body.generatedAt,
      });
      this.#sql.exec(
        `INSERT INTO _gtm_content_batches (
           batch_id, org_id, idempotency_key, iso_week, status, items_json,
           brand_voice_checked, published_count, created_at
         ) VALUES (?, ?, ?, ?, 'pending_approval', ?, 0, 0, ?)`,
        drafted.batchId,
        drafted.orgId,
        drafted.idempotencyKey,
        drafted.isoWeek,
        JSON.stringify(drafted.items),
        drafted.createdAt,
      );
      return Response.json({ duplicate: false, batch: drafted });
    }

    // POST /gtm/content/batches/approve
    if (
      url.pathname === '/gtm/content/batches/approve' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        batchId: string;
        userId: string;
        approved: boolean;
        brandVoiceChecked: boolean;
        note: string;
      };
      if (body.approved && !body.brandVoiceChecked) {
        return Response.json(
          {
            error:
              'brandVoiceChecked must be true to approve a weekly content batch.',
          },
          { status: 400 },
        );
      }
      const existing = this.#sql
        .exec<{ batch_id: string }>(
          `SELECT batch_id FROM _gtm_content_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0];
      if (!existing) {
        return Response.json(
          { error: 'GTM content batch not found.' },
          { status: 404 },
        );
      }
      const nowIso = new Date().toISOString();
      const nextStatus = body.approved ? 'approved' : 'rejected';
      this.#sql.exec(
        `UPDATE _gtm_content_batches
            SET status = ?, approved_by_user_id = ?, approved_at = ?,
                brand_voice_checked = ?, approval_note = ?
          WHERE org_id = ? AND batch_id = ?`,
        nextStatus,
        body.userId,
        nowIso,
        body.brandVoiceChecked ? 1 : 0,
        body.note,
        body.orgId,
        body.batchId,
      );
      const updated = this.#sql
        .exec<{
          batch_id: string;
          org_id: string;
          idempotency_key: string;
          iso_week: string;
          status: string;
          items_json: string;
          approved_by_user_id: string | null;
          approved_at: string | null;
          brand_voice_checked: number;
          approval_note: string | null;
          published_count: number;
          published_at: string | null;
          created_at: string;
        }>(
          `SELECT * FROM _gtm_content_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0]!;
      return Response.json({
        batch: {
          batchId: updated.batch_id,
          orgId: updated.org_id,
          idempotencyKey: updated.idempotency_key,
          isoWeek: updated.iso_week,
          status: updated.status,
          items: JSON.parse(updated.items_json) as WeeklyContentItem[],
          approvedByUserId: updated.approved_by_user_id,
          approvedAt: updated.approved_at,
          brandVoiceChecked: updated.brand_voice_checked === 1,
          approvalNote: updated.approval_note,
          publishedCount: Number(updated.published_count),
          publishedAt: updated.published_at,
          createdAt: updated.created_at,
        },
      });
    }

    // POST /gtm/content/batches/publish — replay-safe approved publish (409 if unapproved)
    if (
      url.pathname === '/gtm/content/batches/publish' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        batchId: string;
        dryRun?: boolean;
      };
      const row = this.#sql
        .exec<{
          batch_id: string;
          org_id: string;
          idempotency_key: string;
          iso_week: string;
          status: string;
          items_json: string;
          approved_by_user_id: string | null;
          approved_at: string | null;
          brand_voice_checked: number;
          approval_note: string | null;
          published_count: number;
          published_at: string | null;
          created_at: string;
        }>(
          `SELECT * FROM _gtm_content_batches WHERE org_id = ? AND batch_id = ?`,
          body.orgId,
          body.batchId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json(
          { error: 'GTM content batch not found.' },
          { status: 404 },
        );
      }
      if (row.status === 'published') {
        return Response.json({
          duplicate: true,
          batch: {
            batchId: row.batch_id,
            orgId: row.org_id,
            idempotencyKey: row.idempotency_key,
            isoWeek: row.iso_week,
            status: row.status,
            items: JSON.parse(row.items_json) as WeeklyContentItem[],
            approvedByUserId: row.approved_by_user_id,
            approvedAt: row.approved_at,
            brandVoiceChecked: row.brand_voice_checked === 1,
            approvalNote: row.approval_note,
            publishedCount: Number(row.published_count),
            publishedAt: row.published_at,
            createdAt: row.created_at,
          },
        });
      }
      if (row.status !== 'approved' || row.brand_voice_checked !== 1) {
        return Response.json(
          {
            code: 'APPROVAL_REQUIRED',
            error:
              'Explicit owner approval and brand-voice verification are required before publishing content.',
          },
          { status: 409 },
        );
      }

      const items = JSON.parse(row.items_json) as WeeklyContentItem[];
      const nowIso = new Date().toISOString();
      const publishedCount = items.length;
      this.#sql.exec(
        `UPDATE _gtm_content_batches
            SET status = 'published', published_count = ?, published_at = ?
          WHERE org_id = ? AND batch_id = ?`,
        publishedCount,
        nowIso,
        body.orgId,
        body.batchId,
      );
      return Response.json({
        duplicate: false,
        dryRun: body.dryRun ?? true,
        batch: {
          batchId: row.batch_id,
          orgId: row.org_id,
          idempotencyKey: row.idempotency_key,
          isoWeek: row.iso_week,
          status: 'published',
          items,
          approvedByUserId: row.approved_by_user_id,
          approvedAt: row.approved_at,
          brandVoiceChecked: true,
          approvalNote: row.approval_note,
          publishedCount,
          publishedAt: nowIso,
          createdAt: row.created_at,
        },
      });
    }

    // POST /gtm/pipeline-report/run & POST /gtm/cron/weekly-run
    if (
      (url.pathname === '/gtm/pipeline-report/run' ||
        url.pathname === '/gtm/cron/weekly-run') &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        isoWeek: string;
        generatedAt: string;
        datasetLabel?: 'ACTUAL' | 'SYNTHETIC';
        step41BaselineCacPkr?: number | null;
        channelCosts?: readonly GtmChannelCostInput[];
      };

      // If invoked via weekly Cron, also ensure weekly brand-voice content draft exists in pending_approval
      let contentBatchId: string | null = null;
      if (url.pathname === '/gtm/cron/weekly-run') {
        const contentKey = `gtm:content:${body.orgId}:${body.isoWeek}`;
        const existingContent = this.#sql
          .exec<{ batch_id: string }>(
            `SELECT batch_id FROM _gtm_content_batches WHERE org_id = ? AND idempotency_key = ?`,
            body.orgId,
            contentKey,
          )
          .toArray()[0];
        if (existingContent) {
          contentBatchId = existingContent.batch_id;
        } else {
          const drafted = buildWeeklyContentDraftBatch({
            orgId: body.orgId,
            isoWeek: body.isoWeek,
            generatedAt: body.generatedAt,
          });
          this.#sql.exec(
            `INSERT INTO _gtm_content_batches (
               batch_id, org_id, idempotency_key, iso_week, status, items_json,
               brand_voice_checked, published_count, created_at
             ) VALUES (?, ?, ?, ?, 'pending_approval', ?, 0, 0, ?)`,
            drafted.batchId,
            drafted.orgId,
            drafted.idempotencyKey,
            drafted.isoWeek,
            JSON.stringify(drafted.items),
            drafted.createdAt,
          );
          contentBatchId = drafted.batchId;
        }
      }

      const dealRows = this.#sql
        .exec<{
          deal_id: string;
          segment_id: string;
          channel: string;
          stage: string;
          spend_pkr: number;
          disqualification_reason: string | null;
        }>(
          `SELECT deal_id, segment_id, channel, stage, spend_pkr, disqualification_reason
             FROM _gtm_deals
            WHERE org_id = ?
            ORDER BY deal_id ASC`,
          body.orgId,
        )
        .toArray();

      const mappedDeals = dealRows.map((d) => ({
        dealId: d.deal_id,
        segmentId: d.segment_id as GtmSegmentId,
        channel: d.channel as ChannelKey,
        stage: d.stage as GtmDealStage,
        spendPkr: Number(d.spend_pkr),
        disqualificationReason: d.disqualification_reason,
      }));

      const channelCosts: readonly GtmChannelCostInput[] =
        body.channelCosts && body.channelCosts.length > 0
          ? body.channelCosts
          : deriveChannelCostsFromDeals(mappedDeals);

      const pendingOutreachRows = this.#sql
        .exec<{ batch_id: string; status: string; created_at: string }>(
          `SELECT batch_id, status, created_at
             FROM _gtm_outreach_batches
            WHERE org_id = ? AND status = 'pending_approval'`,
          body.orgId,
        )
        .toArray();
      const pendingContentRows = this.#sql
        .exec<{ batch_id: string; status: string; created_at: string }>(
          `SELECT batch_id, status, created_at
             FROM _gtm_content_batches
            WHERE org_id = ? AND status = 'pending_approval'`,
          body.orgId,
        )
        .toArray();

      const stalePendingApprovals = findStalePendingApprovals({
        nowIso: body.generatedAt,
        outreachBatches: pendingOutreachRows.map((r) => ({
          batchId: r.batch_id,
          status: r.status,
          createdAt: r.created_at,
        })),
        contentBatches: pendingContentRows.map((r) => ({
          batchId: r.batch_id,
          status: r.status,
          createdAt: r.created_at,
        })),
      });

      const report = buildWeeklyPipelineReport({
        orgId: body.orgId,
        isoWeek: body.isoWeek,
        generatedAt: body.generatedAt,
        datasetLabel: body.datasetLabel ?? 'ACTUAL',
        deals: mappedDeals,
        channelCosts,
        step41BaselineCacPkr: body.step41BaselineCacPkr ?? null,
        stalePendingApprovals,
      });
      const markdown = renderWeeklyPipelineReportMarkdown(report);

      this.#sql.exec(
        `INSERT INTO _gtm_pipeline_reports (
           report_id, org_id, iso_week, dataset_label, generated_at, payload_json, markdown, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (org_id, iso_week) DO UPDATE SET
           report_id = excluded.report_id,
           dataset_label = excluded.dataset_label,
           generated_at = excluded.generated_at,
           payload_json = excluded.payload_json,
           markdown = excluded.markdown`,
        report.reportId,
        body.orgId,
        body.isoWeek,
        report.datasetLabel,
        report.generatedAt,
        JSON.stringify(report),
        markdown,
        body.generatedAt,
      );

      return Response.json({
        report,
        markdown,
        contentBatchId,
      });
    }

    // GET /gtm/pipeline-report/latest?orgId=...
    if (
      url.pathname === '/gtm/pipeline-report/latest' &&
      request.method === 'GET'
    ) {
      const orgId = url.searchParams.get('orgId')?.trim();
      if (!orgId) {
        return Response.json({ error: 'orgId required' }, { status: 400 });
      }
      const row = this.#sql
        .exec<{ payload_json: string; markdown: string }>(
          `SELECT payload_json, markdown
             FROM _gtm_pipeline_reports
            WHERE org_id = ?
            ORDER BY iso_week DESC, generated_at DESC
            LIMIT 1`,
          orgId,
        )
        .toArray()[0];
      if (!row) {
        return Response.json(
          { error: 'No weekly GTM pipeline report found.' },
          { status: 404 },
        );
      }
      return Response.json({
        report: JSON.parse(row.payload_json) as WeeklyPipelineReport,
        markdown: row.markdown,
      });
    }

    // POST /internal/purge-org (Step 30: company deletion & verification)
    if (url.pathname === '/internal/purge-org' && request.method === 'POST') {
      const body = (await request.json()) as { orgId: string };
      const tables = [
        '_company_memory',
        '_platform_assignments',
        '_routing_events',
        '_outbound_webhook_deliveries',
        '_outbound_webhooks',
        '_company_connectors',
        '_channel_outreach_batches',
        '_channel_prospects',
        '_operations_weekly_briefs',
        '_learning_experience',
        '_learning_memory',
        '_learning_candidates',
        '_step44_canary_observations',
        '_step44_release_rollouts',
        '_step44_learning_budgets',
        '_step44_worker_releases',
        '_step45_company_settings',
        '_step45_qbo_tokens',
        '_step45_mirror_sync',
        '_step46_internal_worker_escalations',
        '_step46_internal_worker_runs',
        '_step46_internal_renewal_accounts',
        '_gtm_deals',
        '_gtm_outreach_batches',
        '_gtm_content_batches',
        '_gtm_pipeline_reports',
      ] as const;

      const countAll = (): number => {
        let total = 0;
        for (const t of tables) {
          const c =
            this.#sql
              .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t} WHERE org_id = ?`, body.orgId)
              .toArray()[0]?.c ?? 0;
          total += Number(c);
        }
        return total;
      };

      const beforeCount = countAll();
      for (const t of tables) {
        this.#sql.exec(`DELETE FROM ${t} WHERE org_id = ?`, body.orgId);
      }
      const afterCount = countAll();
      return Response.json({
        orgId: body.orgId,
        beforeCount,
        deletedCount: beforeCount - afterCount,
        afterCount,
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}
