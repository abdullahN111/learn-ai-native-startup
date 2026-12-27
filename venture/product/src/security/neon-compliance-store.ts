/**
 * Step 33: Neon Postgres Forced-RLS Compliance Store (`src/security/neon-compliance-store.ts`).
 *
 * Node/Postgres implementation of:
 * 1. Append-only `security_audit_logs` + unified owner-only view beside `dsor_audit_decisions`
 *    (zero DSoR duplication).
 * 2. Monthly per-company `access_reviews` (members + masked WhatsApp links + API key prefixes +
 *    active connectors) with 14-day overdue flagging & owner confirmation.
 * 3. Scheduled data retention job enforcing every founder-locked Decision 4 TTL while preserving
 *    unexpired rows and 6-year statutory append-only records (`dsor_audit_decisions`, `case_records`,
 *    `erasure_records`, `security_audit_logs`).
 */

import crypto from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { OrganizationRole } from '../auth/roles.js';
import type { AuditDecisionRecord } from '../dsor/types.js';
import {
  ACCESS_REVIEW_OVERDUE_MS,
  AppendSecurityAuditInputSchema,
  assertMetadataOnlySummary,
  assertSecurityComplianceOwner,
  buildOwnerAuditView,
  computeEffectiveReviewStatus,
  maskPhoneLast4,
  RETENTION_POLICY_BY_CLASS,
  SECURITY_AUDIT_RETENTION_YEARS,
  subtractDaysIso,
  type AccessReviewApiKeyItem,
  type AccessReviewConnectorItem,
  type AccessReviewMemberItem,
  type AccessReviewReport,
  type AccessReviewStatus,
  type AccessReviewWhatsappItem,
  type AppendSecurityAuditInput,
  type OwnerAuditView,
  type RetentionRunResult,
  type SecurityAuditAction,
  type SecurityAuditActorRole,
  type SecurityAuditEvent,
  type SecurityAuditOutcome,
} from './compliance.js';

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : String(val);
}

export class NeonComplianceStore {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async #withTenantTx<T>(
    orgId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await client.query(
        `SELECT set_config('app.current_org_id', $1, true)`,
        [orgId],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async appendSecurityAuditEvent(
    orgId: string,
    rawInput: AppendSecurityAuditInput,
  ): Promise<SecurityAuditEvent> {
    const input = AppendSecurityAuditInputSchema.parse(rawInput);
    const summary = assertMetadataOnlySummary(input.summary);
    const auditId = randomId('saud');
    const occurredAt = input.occurredAt ?? new Date().toISOString();
    const metadata = input.metadata ?? {};

    return this.#withTenantTx(orgId, async (client) => {
      await client.query(
        `INSERT INTO security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata,
           retention_years, occurred_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12::timestamptz)`,
        [
          auditId,
          orgId,
          input.actorUserId,
          input.actorRole,
          input.action,
          input.targetType,
          input.targetId,
          input.outcome,
          summary,
          JSON.stringify(metadata),
          SECURITY_AUDIT_RETENTION_YEARS,
          occurredAt,
        ],
      );

      return {
        auditId,
        orgId,
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        outcome: input.outcome,
        summary,
        metadata,
        retentionYears: SECURITY_AUDIT_RETENTION_YEARS,
        occurredAt,
      };
    });
  }

  async getOwnerAuditView(
    orgId: string,
    callerRole: OrganizationRole,
    limit = 200,
  ): Promise<OwnerAuditView> {
    assertSecurityComplianceOwner(callerRole, 'security audit log');

    return this.#withTenantTx(orgId, async (client) => {
      const secRes = await client.query<{
        audit_id: string;
        org_id: string;
        actor_user_id: string;
        actor_role: SecurityAuditActorRole;
        action: SecurityAuditAction;
        target_type: string;
        target_id: string;
        outcome: SecurityAuditOutcome;
        summary: string;
        metadata: Record<string, unknown>;
        retention_years: number;
        occurred_at: Date | string;
      }>(
        `SELECT audit_id, org_id, actor_user_id, actor_role, action,
                target_type, target_id, outcome, summary, metadata,
                retention_years, occurred_at
           FROM security_audit_logs
          WHERE org_id = $1
          ORDER BY occurred_at DESC
          LIMIT $2`,
        [orgId, limit],
      );

      // Read DSoR decisions directly from dsor_audit_decisions (ZERO duplication)
      const dsorRes = await client.query<{
        decision_id: string;
        org_id: string;
        user_id: string;
        resolved_role: string;
        operation: string;
        idempotency_key: string;
        outcome: string;
        reason: string;
        citations: unknown;
        recorded_before_answer: boolean;
        created_at: Date | string;
      }>(
        `SELECT decision_id, org_id, user_id, resolved_role, operation,
                idempotency_key, outcome, reason, citations,
                recorded_before_answer, created_at
           FROM dsor_audit_decisions
          WHERE org_id = $1
          ORDER BY created_at DESC
          LIMIT $2`,
        [orgId, limit],
      );

      const securityEvents: SecurityAuditEvent[] = secRes.rows.map((r) => ({
        auditId: r.audit_id,
        orgId: r.org_id,
        actorUserId: r.actor_user_id,
        actorRole: r.actor_role,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        outcome: r.outcome,
        summary: r.summary,
        metadata: r.metadata ?? {},
        retentionYears: Number(r.retention_years),
        occurredAt: toIso(r.occurred_at),
      }));

      const dsorDecisions: AuditDecisionRecord[] = dsorRes.rows.map((r) => ({
        decisionId: r.decision_id,
        orgId: r.org_id,
        userId: r.user_id,
        resolvedRole: r.resolved_role as AuditDecisionRecord['resolvedRole'],
        operation: r.operation as AuditDecisionRecord['operation'],
        idempotencyKey: r.idempotency_key,
        outcome: r.outcome as AuditDecisionRecord['outcome'],
        reason: r.reason,
        citations: Array.isArray(r.citations)
          ? (r.citations as AuditDecisionRecord['citations'])
          : [],
        recordedBeforeAnswer: Boolean(r.recorded_before_answer),
        createdAt: toIso(r.created_at),
      }));

      return buildOwnerAuditView({ orgId, securityEvents, dsorDecisions });
    });
  }

  #rowToAccessReview(
    row: {
      review_id: string;
      org_id: string;
      review_month: string;
      status: AccessReviewStatus;
      generated_at: Date | string;
      due_at: Date | string;
      confirmed_at: Date | string | null;
      confirmed_by_user_id: string | null;
      confirmation_note: string | null;
      members_snapshot: AccessReviewMemberItem[];
      whatsapp_links_snapshot: AccessReviewWhatsappItem[];
      api_keys_snapshot: AccessReviewApiKeyItem[];
      connectors_snapshot: AccessReviewConnectorItem[];
      summary_counts: {
        members: number;
        whatsappLinks: number;
        apiKeys: number;
        connectors: number;
      };
    },
    nowIso: string,
  ): AccessReviewReport {
    const dueAt = toIso(row.due_at);
    const effective = computeEffectiveReviewStatus(row.status, dueAt, nowIso);
    const members = Array.isArray(row.members_snapshot)
      ? row.members_snapshot
      : [];
    const whatsappLinks = Array.isArray(row.whatsapp_links_snapshot)
      ? row.whatsapp_links_snapshot
      : [];
    const apiKeys = Array.isArray(row.api_keys_snapshot)
      ? row.api_keys_snapshot
      : [];
    const connectors = Array.isArray(row.connectors_snapshot)
      ? row.connectors_snapshot
      : [];
    return {
      reviewId: row.review_id,
      orgId: row.org_id,
      reviewMonth: row.review_month,
      status: effective.status,
      overdue: effective.overdue,
      generatedAt: toIso(row.generated_at),
      dueAt,
      confirmedAt: row.confirmed_at ? toIso(row.confirmed_at) : null,
      confirmedByUserId: row.confirmed_by_user_id,
      confirmationNote: row.confirmation_note,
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
  }

  async generateMonthlyAccessReview(
    orgId: string,
    reviewMonth: string,
    nowIso = new Date().toISOString(),
  ): Promise<AccessReviewReport> {
    return this.#withTenantTx(orgId, async (client) => {
      // 1. Organization members & roles
      const memRes = await client.query<{
        user_id: string;
        role: string;
        created_at: Date | string;
      }>(
        `SELECT user_id, role, created_at
           FROM company_members
          WHERE org_id = $1
          ORDER BY user_id ASC`,
        [orgId],
      );
      const members: AccessReviewMemberItem[] = memRes.rows.map((m) => ({
        userId: m.user_id,
        role: m.role,
        addedAt: toIso(m.created_at),
      }));

      // 2. Active WhatsApp links (masked to ***1234 — zero raw phone numbers)
      const waRes = await client.query<{
        phone_e164: string;
        user_id: string;
        opted_in: boolean;
        created_at: Date | string;
      }>(
        `SELECT phone_e164, user_id, opted_in, created_at
           FROM whatsapp_links
          WHERE org_id = $1
          ORDER BY created_at ASC`,
        [orgId],
      );
      const whatsappLinks: AccessReviewWhatsappItem[] = waRes.rows.map((w) => ({
        phoneMasked: maskPhoneLast4(w.phone_e164),
        userId: w.user_id,
        optedIn: Boolean(w.opted_in),
        createdAt: toIso(w.created_at),
      }));

      // 3. Active scoped API keys (prefix only — never key_hash or plaintext)
      const keyRes = await client.query<{
        key_id: string;
        name: string;
        key_prefix: string;
        role: string;
        scopes: string[];
        created_at: Date | string;
      }>(
        `SELECT key_id, name, key_prefix, role, scopes, created_at
           FROM api_keys
          WHERE org_id = $1 AND revoked_at IS NULL
          ORDER BY created_at ASC`,
        [orgId],
      );
      const apiKeys: AccessReviewApiKeyItem[] = keyRes.rows.map((k) => ({
        keyId: k.key_id,
        name: k.name,
        keyPrefix: k.key_prefix,
        role: k.role,
        scopes: Array.isArray(k.scopes) ? k.scopes : [],
        active: true,
        createdAt: toIso(k.created_at),
      }));

      // 4. Active per-company connectors (zero secrets)
      const connRes = await client.query<{
        connector_id: string;
        connector_kind: string;
        label: string;
        account_ref: string;
        active: boolean;
        created_at: Date | string;
      }>(
        `SELECT connector_id, connector_kind, label, account_ref, active, created_at
           FROM company_connectors
          WHERE org_id = $1 AND active = true AND revoked_at IS NULL
          ORDER BY created_at ASC`,
        [orgId],
      );
      const connectors: AccessReviewConnectorItem[] = connRes.rows.map((c) => ({
        connectorId: c.connector_id,
        connectorKind: c.connector_kind,
        label: c.label,
        accountRef: c.account_ref,
        active: Boolean(c.active),
        createdAt: toIso(c.created_at),
      }));

      const reviewId = randomId('arev');
      const dueAt = new Date(
        Date.parse(nowIso) + ACCESS_REVIEW_OVERDUE_MS,
      ).toISOString();
      const summaryCounts = {
        members: members.length,
        whatsappLinks: whatsappLinks.length,
        apiKeys: apiKeys.length,
        connectors: connectors.length,
      };

      const upsertRes = await client.query<{
        review_id: string;
        org_id: string;
        review_month: string;
        status: AccessReviewStatus;
        generated_at: Date | string;
        due_at: Date | string;
        confirmed_at: Date | string | null;
        confirmed_by_user_id: string | null;
        confirmation_note: string | null;
        members_snapshot: AccessReviewMemberItem[];
        whatsapp_links_snapshot: AccessReviewWhatsappItem[];
        api_keys_snapshot: AccessReviewApiKeyItem[];
        connectors_snapshot: AccessReviewConnectorItem[];
        summary_counts: {
          members: number;
          whatsappLinks: number;
          apiKeys: number;
          connectors: number;
        };
      }>(
        `INSERT INTO access_reviews (
           review_id, org_id, review_month, status, generated_at, due_at,
           members_snapshot, whatsapp_links_snapshot, api_keys_snapshot,
           connectors_snapshot, summary_counts
         ) VALUES ($1, $2, $3, 'pending', $4::timestamptz, $5::timestamptz, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb)
         ON CONFLICT (org_id, review_month)
         DO UPDATE SET
           members_snapshot = excluded.members_snapshot,
           whatsapp_links_snapshot = excluded.whatsapp_links_snapshot,
           api_keys_snapshot = excluded.api_keys_snapshot,
           connectors_snapshot = excluded.connectors_snapshot,
           summary_counts = excluded.summary_counts
         RETURNING *`,
        [
          reviewId,
          orgId,
          reviewMonth,
          nowIso,
          dueAt,
          JSON.stringify(members),
          JSON.stringify(whatsappLinks),
          JSON.stringify(apiKeys),
          JSON.stringify(connectors),
          JSON.stringify(summaryCounts),
        ],
      );

      return this.#rowToAccessReview(upsertRes.rows[0]!, nowIso);
    });
  }

  async listAccessReviews(
    orgId: string,
    callerRole: OrganizationRole,
    nowIso = new Date().toISOString(),
  ): Promise<readonly AccessReviewReport[]> {
    assertSecurityComplianceOwner(callerRole, 'monthly access reviews');

    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        review_id: string;
        org_id: string;
        review_month: string;
        status: AccessReviewStatus;
        generated_at: Date | string;
        due_at: Date | string;
        confirmed_at: Date | string | null;
        confirmed_by_user_id: string | null;
        confirmation_note: string | null;
        members_snapshot: AccessReviewMemberItem[];
        whatsapp_links_snapshot: AccessReviewWhatsappItem[];
        api_keys_snapshot: AccessReviewApiKeyItem[];
        connectors_snapshot: AccessReviewConnectorItem[];
        summary_counts: {
          members: number;
          whatsappLinks: number;
          apiKeys: number;
          connectors: number;
        };
      }>(
        `SELECT * FROM access_reviews
          WHERE org_id = $1
          ORDER BY review_month DESC, generated_at DESC`,
        [orgId],
      );
      return res.rows.map((r) => this.#rowToAccessReview(r, nowIso));
    });
  }

  async confirmAccessReview(
    orgId: string,
    reviewId: string,
    ownerUserId: string,
    callerRole: OrganizationRole,
    note: string,
    nowIso = new Date().toISOString(),
  ): Promise<AccessReviewReport> {
    assertSecurityComplianceOwner(callerRole, 'monthly access review confirmation');
    const safeNote = assertMetadataOnlySummary(note);

    return this.#withTenantTx(orgId, async (client) => {
      const res = await client.query<{
        review_id: string;
        org_id: string;
        review_month: string;
        status: AccessReviewStatus;
        generated_at: Date | string;
        due_at: Date | string;
        confirmed_at: Date | string | null;
        confirmed_by_user_id: string | null;
        confirmation_note: string | null;
        members_snapshot: AccessReviewMemberItem[];
        whatsapp_links_snapshot: AccessReviewWhatsappItem[];
        api_keys_snapshot: AccessReviewApiKeyItem[];
        connectors_snapshot: AccessReviewConnectorItem[];
        summary_counts: {
          members: number;
          whatsappLinks: number;
          apiKeys: number;
          connectors: number;
        };
      }>(
        `UPDATE access_reviews
            SET status = 'confirmed',
                confirmed_at = $3::timestamptz,
                confirmed_by_user_id = $4,
                confirmation_note = $5
          WHERE org_id = $1 AND review_id = $2
          RETURNING *`,
        [orgId, reviewId, nowIso, ownerUserId, safeNote],
      );
      if (res.rows.length === 0) {
        throw new Error(`Access review "${reviewId}" not found for company.`);
      }

      const auditId = randomId('saud');
      await client.query(
        `INSERT INTO security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata,
           retention_years, occurred_at
         ) VALUES ($1, $2, $3, 'owner', 'access_review_confirmed', 'access_review', $4, 'completed', $5, $6::jsonb, $7, $8::timestamptz)`,
        [
          auditId,
          orgId,
          ownerUserId,
          reviewId,
          `Owner confirmed monthly access review ${res.rows[0]!.review_month}`,
          JSON.stringify({ reviewMonth: res.rows[0]!.review_month }),
          SECURITY_AUDIT_RETENTION_YEARS,
          nowIso,
        ],
      );

      return this.#rowToAccessReview(res.rows[0]!, nowIso);
    });
  }

  /**
   * Scheduled Data Retention Job per Company (Founder Decision 4):
   * Deletes expired records across every operational/temporary class and post-90d cancelled
   * company personal/book data while NEVER touching unexpired rows or 6-year statutory append-only
   * tables (`dsor_audit_decisions`, `case_records`, `erasure_records`, `security_audit_logs`).
   *
   * Runs on the privileged scheduled-job connection (since `DELETE` on `usage` is revoked from
   * `ledger_desk_app`) and records immutable proof in `retention_runs` + `security_audit_logs`.
   */
  async runScheduledRetentionForOrg(
    orgId: string,
    nowIso = new Date().toISOString(),
  ): Promise<RetentionRunResult> {
    const cutoffs = {
      privacy_placeholder_mappings: nowIso,
      whatsapp_link_codes_expired: subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.whatsapp_link_codes_expired.days,
      ),
      whatsapp_processed_messages: subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.whatsapp_processed_messages.days,
      ),
      operational_logs: subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.operational_logs.days,
      ),
      cancelled_company_data: subtractDaysIso(
        nowIso,
        RETENTION_POLICY_BY_CLASS.cancelled_company_data.days,
      ),
    };

    const deletedCounts: Record<string, number> = {};

    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Privacy placeholder mappings (14-day TTL -> expires_at <= now)
      deletedCounts.privacy_placeholder_mappings =
        (
          await client.query(
            `DELETE FROM privacy_placeholder_mappings
              WHERE org_id = $1 AND expires_at <= $2::timestamptz`,
            [orgId, cutoffs.privacy_placeholder_mappings],
          )
        ).rowCount ?? 0;

      // 2. Expired WhatsApp link codes (1 day past expires_at)
      deletedCounts.whatsapp_link_codes_expired =
        (
          await client.query(
            `DELETE FROM whatsapp_link_codes
              WHERE org_id = $1 AND expires_at <= $2::timestamptz`,
            [orgId, cutoffs.whatsapp_link_codes_expired],
          )
        ).rowCount ?? 0;

      // 3. WhatsApp processed message dedup IDs (30 days)
      deletedCounts.whatsapp_processed_messages =
        (
          await client.query(
            `DELETE FROM whatsapp_processed_messages
              WHERE org_id = $1 AND processed_at <= $2::timestamptz`,
            [orgId, cutoffs.whatsapp_processed_messages],
          )
        ).rowCount ?? 0;

      // 4. Metadata-only operational, routing, MCP & usage logs (90 days)
      deletedCounts.mcp_audit_logs =
        (
          await client.query(
            `DELETE FROM mcp_audit_logs
              WHERE org_id = $1 AND created_at <= $2::timestamptz`,
            [orgId, cutoffs.operational_logs],
          )
        ).rowCount ?? 0;

      deletedCounts.routing_events =
        (
          await client.query(
            `DELETE FROM routing_events
              WHERE org_id = $1 AND created_at <= $2::timestamptz`,
            [orgId, cutoffs.operational_logs],
          )
        ).rowCount ?? 0;

      deletedCounts.usage =
        (
          await client.query(
            `DELETE FROM usage
              WHERE org_id = $1 AND created_at <= $2::timestamptz`,
            [orgId, cutoffs.operational_logs],
          )
        ).rowCount ?? 0;

      // 5. Cancelled-company personal/book data past 90-day grace period
      const compRes = await client.query<{ cancelled_at: Date | string | null }>(
        `SELECT cancelled_at FROM companies WHERE org_id = $1`,
        [orgId],
      );
      const cancelledAt = compRes.rows[0]?.cancelled_at
        ? toIso(compRes.rows[0].cancelled_at)
        : null;
      const pastCancelledGrace =
        cancelledAt !== null &&
        Date.parse(cancelledAt) <= Date.parse(cutoffs.cancelled_company_data);

      if (pastCancelledGrace) {
        deletedCounts.cancelled_passages =
          (
            await client.query(`DELETE FROM passages WHERE org_id = $1`, [orgId])
          ).rowCount ?? 0;
        deletedCounts.cancelled_documents =
          (
            await client.query(`DELETE FROM documents WHERE org_id = $1`, [
              orgId,
            ])
          ).rowCount ?? 0;
        deletedCounts.cancelled_dsor_personal_content =
          (
            await client.query(
              `DELETE FROM dsor_personal_content WHERE org_id = $1`,
              [orgId],
            )
          ).rowCount ?? 0;
        deletedCounts.cancelled_case_record_personal_content =
          (
            await client.query(
              `DELETE FROM case_record_personal_content WHERE org_id = $1`,
              [orgId],
            )
          ).rowCount ?? 0;
      } else {
        deletedCounts.cancelled_passages = 0;
        deletedCounts.cancelled_documents = 0;
        deletedCounts.cancelled_dsor_personal_content = 0;
        deletedCounts.cancelled_case_record_personal_content = 0;
      }

      const totalDeleted = Object.values(deletedCounts).reduce(
        (acc, n) => acc + n,
        0,
      );

      // 6. Append `retention_purge` event to security_audit_logs BEFORE counting preserved statutory records
      const auditId = randomId('saud');
      await client.query(
        `INSERT INTO security_audit_logs (
           audit_id, org_id, actor_user_id, actor_role, action,
           target_type, target_id, outcome, summary, metadata,
           retention_years, occurred_at
         ) VALUES ($1, $2, 'system:retention-job', 'system', 'retention_purge', 'retention_job', $3, 'completed', $4, $5::jsonb, $6, $7::timestamptz)`,
        [
          auditId,
          orgId,
          orgId,
          `Scheduled retention job deleted ${totalDeleted} expired records while preserving 6-year statutory history`,
          JSON.stringify({ deletedCounts, pastCancelledGrace }),
          SECURITY_AUDIT_RETENTION_YEARS,
          nowIso,
        ],
      );

      // 7. Count preserved 6-year statutory append-only tables (proving zero mutation/deletion)
      const dsorC = await client.query<{ c: string }>(
        `SELECT COUNT(*) AS c FROM dsor_audit_decisions WHERE org_id = $1`,
        [orgId],
      );
      const caseC = await client.query<{ c: string }>(
        `SELECT COUNT(*) AS c FROM case_records WHERE org_id = $1`,
        [orgId],
      );
      const eraC = await client.query<{ c: string }>(
        `SELECT COUNT(*) AS c FROM erasure_records WHERE org_id = $1`,
        [orgId],
      );
      const secC = await client.query<{ c: string }>(
        `SELECT COUNT(*) AS c FROM security_audit_logs WHERE org_id = $1`,
        [orgId],
      );

      const preservedStatutoryCounts = {
        dsorAuditDecisions: Number(dsorC.rows[0]?.c ?? 0),
        caseRecords: Number(caseC.rows[0]?.c ?? 0),
        erasureRecords: Number(eraC.rows[0]?.c ?? 0),
        securityAuditLogs: Number(secC.rows[0]?.c ?? 0),
      };

      const runId = randomId('retrun');
      await client.query(
        `INSERT INTO retention_runs (
           run_id, org_id, executed_at, cutoff_snapshot,
           deleted_counts, preserved_statutory_counts, total_deleted
         ) VALUES ($1, $2, $3::timestamptz, $4::jsonb, $5::jsonb, $6::jsonb, $7)`,
        [
          runId,
          orgId,
          nowIso,
          JSON.stringify(cutoffs),
          JSON.stringify(deletedCounts),
          JSON.stringify(preservedStatutoryCounts),
          totalDeleted,
        ],
      );

      await client.query('COMMIT');

      return {
        runId,
        orgId,
        executedAt: nowIso,
        cutoffSnapshot: cutoffs,
        deletedCounts,
        preservedStatutoryCounts,
        totalDeleted,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
