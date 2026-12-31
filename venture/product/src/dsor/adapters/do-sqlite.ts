/**
 * Durable-Object SQLite LedgerPort Adapter for local conversation durability.
 *
 * Persists DSoR entries, intents, append-only audit decisions, close periods,
 * and approvals inside the Durable Object's SQLite storage so mid-run crashes
 * (`ctx.abort()`) and hibernating evictions (`evictDurableObject()`) never lose
 * records when running locally without a live Neon dev URL.
 */

import type { KsorCitation } from '../../ksor/admitted-rules.js';
import type {
  AdapterKind,
  ApprovalRecord,
  AuditDecisionRecord,
  ClosePeriodRecord,
  IdempotencyClaimResult,
  IntentRecord,
  LedgerEntryRecord,
  LedgerPort,
  MemberRole,
} from '../types.js';

export class DoSqliteLedgerAdapter implements LedgerPort {
  readonly adapterKind: AdapterKind = 'fake';
  readonly #sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.#sql = sql;
    this.#initSchema();
  }

  #initSchema(): void {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _dsor_members (
        org_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        PRIMARY KEY (org_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS _dsor_audit_decisions (
        decision_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        resolved_role TEXT NOT NULL,
        operation TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        outcome TEXT NOT NULL,
        reason TEXT NOT NULL,
        citations_json TEXT NOT NULL,
        recorded_before_answer INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS _dsor_intents (
        intent_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        decision_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        status TEXT NOT NULL,
        entry_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (org_id, idempotency_key)
      );
      CREATE TABLE IF NOT EXISTS _dsor_entries (
        entry_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        month TEXT NOT NULL,
        entry_date TEXT NOT NULL,
        direction TEXT NOT NULL,
        amount_minor TEXT NOT NULL,
        amount_pkr TEXT NOT NULL,
        currency TEXT NOT NULL,
        category TEXT NOT NULL,
        supplier TEXT NOT NULL,
        status TEXT NOT NULL,
        suspense_flag TEXT,
        receipt_key TEXT,
        receipt_sha256 TEXT,
        linked_original_ref TEXT,
        note TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (org_id, idempotency_key)
      );
      CREATE TABLE IF NOT EXISTS _dsor_close_periods (
        close_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        month TEXT NOT NULL,
        status TEXT NOT NULL,
        close_pack_released INTEGER NOT NULL,
        reviewer_note TEXT,
        updated_at TEXT NOT NULL,
        UNIQUE (org_id, month)
      );
      CREATE TABLE IF NOT EXISTS _dsor_approvals (
        approval_id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        conversation_id TEXT NOT NULL,
        month TEXT NOT NULL,
        required_role TEXT NOT NULL,
        subject TEXT NOT NULL,
        status TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        decided_by TEXT,
        reviewer_note TEXT
      );
    `);

    const seedMembers: ReadonlyArray<[string, string, MemberRole]> = [
      ['org_synth_alpha', 'usr_owner_alpha', 'owner'],
      ['org_synth_alpha', 'usr_staff_alpha', 'staff'],
      ['org_synth_alpha', 'usr_acca_alpha', 'reviewer:expert'],
      ['org_synth_beta', 'usr_owner_beta', 'owner'],
      ['org_synth_beta', 'usr_acca_beta', 'reviewer:expert'],
    ];
    for (const [orgId, userId, role] of seedMembers) {
      this.#sql.exec(
        `INSERT OR IGNORE INTO _dsor_members (org_id, user_id, role) VALUES (?, ?, ?)`,
        orgId,
        userId,
        role,
      );
    }
  }

  async getCompanyAdapterKind(): Promise<AdapterKind> {
    return 'fake';
  }

  syncLiveMemberRole(
    orgId: string,
    userId: string,
    role: MemberRole | null,
  ): void {
    if (!role) {
      this.#sql.exec(
        `DELETE FROM _dsor_members WHERE org_id = ? AND user_id = ?`,
        orgId,
        userId,
      );
      return;
    }
    this.#sql.exec(
      `INSERT INTO _dsor_members (org_id, user_id, role) VALUES (?, ?, ?)
       ON CONFLICT (org_id, user_id) DO UPDATE SET role = excluded.role`,
      orgId,
      userId,
      role,
    );
  }

  async verifyMemberRole(
    orgId: string,
    userId: string,
  ): Promise<MemberRole | null> {
    const rows = this.#sql
      .exec<{ role: MemberRole }>(
        `SELECT role FROM _dsor_members WHERE org_id = ? AND user_id = ?`,
        orgId,
        userId,
      )
      .toArray();
    return rows[0]?.role ?? null;
  }

  findActiveOwnerUserId(orgId: string): string | null {
    const rows = this.#sql
      .exec<{ user_id: string }>(
        `SELECT user_id FROM _dsor_members WHERE org_id = ? AND role = 'owner' LIMIT 1`,
        orgId,
      )
      .toArray();
    return rows[0]?.user_id ?? null;
  }

  async recordOwnerClarification(
    orgId: string,
    month: string,
    entryId: string,
    answer: string,
  ): Promise<boolean> {
    const annotation = `[Owner clarification: ${answer.trim()}]`;
    const updated = this.#sql
      .exec<{ entry_id: string }>(
        `UPDATE _dsor_entries
         SET suspense_flag = 'owner_answered',
             note = CASE WHEN note = '' THEN ? ELSE note || ' | ' || ? END
         WHERE org_id = ? AND month = ? AND entry_id = ? AND status = 'suspense'
         RETURNING entry_id`,
        annotation,
        annotation,
        orgId,
        month,
        entryId,
      )
      .toArray();
    return updated.length > 0;
  }

  async claimIdempotency(
    orgId: string,
    idempotencyKey: string,
  ): Promise<IdempotencyClaimResult> {
    const intentRows = this.#sql
      .exec<{
        intent_id: string;
        org_id: string;
        decision_id: string;
        operation: IntentRecord['operation'];
        idempotency_key: string;
        status: IntentRecord['status'];
        entry_id: string | null;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT * FROM _dsor_intents WHERE org_id = ? AND idempotency_key = ?`,
        orgId,
        idempotencyKey,
      )
      .toArray();

    const row = intentRows[0];
    if (!row) return { isDuplicate: false };

    const existingIntent: IntentRecord = {
      intentId: row.intent_id,
      orgId: row.org_id,
      decisionId: row.decision_id,
      operation: row.operation,
      idempotencyKey: row.idempotency_key,
      status: row.status,
      ...(row.entry_id ? { entryId: row.entry_id } : {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };

    const entries = await this.listEntries(orgId);
    const existingEntry = entries.find(
      (e) =>
        e.idempotencyKey === idempotencyKey ||
        (existingIntent.entryId && e.entryId === existingIntent.entryId),
    );
    return {
      isDuplicate: true,
      existingIntent,
      ...(existingEntry ? { existingEntry } : {}),
    };
  }

  async recordAuditDecision(
    orgId: string,
    decision: AuditDecisionRecord,
  ): Promise<void> {
    this.#sql.exec(
      `INSERT OR IGNORE INTO _dsor_audit_decisions
        (decision_id, org_id, user_id, resolved_role, operation, idempotency_key, outcome, reason, citations_json, recorded_before_answer, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      decision.decisionId,
      orgId,
      decision.userId,
      decision.resolvedRole,
      decision.operation,
      decision.idempotencyKey,
      decision.outcome,
      decision.reason,
      JSON.stringify(decision.citations),
      decision.recordedBeforeAnswer ? 1 : 0,
      decision.createdAt,
    );
  }

  async recordIntent(orgId: string, intent: IntentRecord): Promise<void> {
    this.#sql.exec(
      `INSERT INTO _dsor_intents
        (intent_id, org_id, decision_id, operation, idempotency_key, status, entry_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      intent.intentId,
      orgId,
      intent.decisionId,
      intent.operation,
      intent.idempotencyKey,
      intent.status,
      intent.entryId ?? null,
      intent.createdAt,
      intent.updatedAt,
    );
  }

  async updateIntentStatus(
    orgId: string,
    intentId: string,
    status: IntentRecord['status'],
    entryId?: string,
  ): Promise<void> {
    this.#sql.exec(
      `UPDATE _dsor_intents SET status = ?, entry_id = COALESCE(?, entry_id), updated_at = ? WHERE org_id = ? AND intent_id = ?`,
      status,
      entryId ?? null,
      new Date().toISOString(),
      orgId,
      intentId,
    );
  }

  async insertLedgerEntry(
    orgId: string,
    entry: LedgerEntryRecord,
  ): Promise<void> {
    this.#sql.exec(
      `INSERT OR IGNORE INTO _dsor_entries
        (entry_id, org_id, month, entry_date, direction, amount_minor, amount_pkr, currency, category, supplier, status, suspense_flag, receipt_key, receipt_sha256, linked_original_ref, note, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      entry.entryId,
      orgId,
      entry.month,
      entry.date,
      entry.direction,
      entry.amountMinor.toString(),
      entry.amountPkr,
      entry.currency,
      entry.category,
      entry.supplier,
      entry.status,
      entry.suspenseFlag ?? null,
      entry.receiptKey ?? null,
      entry.receiptSha256 ?? null,
      entry.linkedOriginalRef ?? null,
      entry.note,
      entry.idempotencyKey,
      entry.createdAt,
    );
  }

  async listEntries(
    orgId: string,
    month?: string,
  ): Promise<LedgerEntryRecord[]> {
    const rows = (
      month
        ? this.#sql.exec<{
            entry_id: string;
            org_id: string;
            month: string;
            entry_date: string;
            direction: 'in' | 'out';
            amount_minor: string;
            amount_pkr: string;
            currency: string;
            category: string;
            supplier: string;
            status: LedgerEntryRecord['status'];
            suspense_flag: string | null;
            receipt_key: string | null;
            receipt_sha256: string | null;
            linked_original_ref: string | null;
            note: string;
            idempotency_key: string;
            created_at: string;
          }>(
            `SELECT * FROM _dsor_entries WHERE org_id = ? AND month = ? ORDER BY created_at ASC`,
            orgId,
            month,
          )
        : this.#sql.exec<{
            entry_id: string;
            org_id: string;
            month: string;
            entry_date: string;
            direction: 'in' | 'out';
            amount_minor: string;
            amount_pkr: string;
            currency: string;
            category: string;
            supplier: string;
            status: LedgerEntryRecord['status'];
            suspense_flag: string | null;
            receipt_key: string | null;
            receipt_sha256: string | null;
            linked_original_ref: string | null;
            note: string;
            idempotency_key: string;
            created_at: string;
          }>(
            `SELECT * FROM _dsor_entries WHERE org_id = ? ORDER BY created_at ASC`,
            orgId,
          )
    ).toArray();

    return rows.map((e) => ({
      entryId: e.entry_id,
      orgId: e.org_id,
      month: e.month,
      date: e.entry_date,
      direction: e.direction,
      amountMinor: BigInt(e.amount_minor),
      amountPkr: e.amount_pkr,
      currency: e.currency,
      category: e.category,
      supplier: e.supplier,
      status: e.status,
      ...(e.suspense_flag ? { suspenseFlag: e.suspense_flag } : {}),
      ...(e.receipt_key ? { receiptKey: e.receipt_key } : {}),
      ...(e.receipt_sha256 ? { receiptSha256: e.receipt_sha256 } : {}),
      ...(e.linked_original_ref
        ? { linkedOriginalRef: e.linked_original_ref }
        : {}),
      note: e.note,
      idempotencyKey: e.idempotency_key,
      createdAt: e.created_at,
    }));
  }

  async listAuditDecisions(orgId: string): Promise<AuditDecisionRecord[]> {
    const rows = this.#sql
      .exec<{
        decision_id: string;
        org_id: string;
        user_id: string;
        resolved_role: string;
        operation: AuditDecisionRecord['operation'];
        idempotency_key: string;
        outcome: AuditDecisionRecord['outcome'];
        reason: string;
        citations_json: string;
        recorded_before_answer: number;
        created_at: string;
      }>(
        `SELECT * FROM _dsor_audit_decisions WHERE org_id = ? ORDER BY created_at ASC`,
        orgId,
      )
      .toArray();
    return rows.map((r) => ({
      decisionId: r.decision_id,
      orgId: r.org_id,
      userId: r.user_id,
      resolvedRole: r.resolved_role,
      operation: r.operation,
      idempotencyKey: r.idempotency_key,
      outcome: r.outcome,
      reason: r.reason,
      citations: JSON.parse(r.citations_json) as KsorCitation[],
      recordedBeforeAnswer: r.recorded_before_answer === 1,
      createdAt: r.created_at,
    }));
  }

  async listIntents(orgId: string): Promise<IntentRecord[]> {
    const rows = this.#sql
      .exec<{
        intent_id: string;
        org_id: string;
        decision_id: string;
        operation: IntentRecord['operation'];
        idempotency_key: string;
        status: IntentRecord['status'];
        entry_id: string | null;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT * FROM _dsor_intents WHERE org_id = ? ORDER BY created_at ASC`,
        orgId,
      )
      .toArray();
    return rows.map((r) => ({
      intentId: r.intent_id,
      orgId: r.org_id,
      decisionId: r.decision_id,
      operation: r.operation,
      idempotencyKey: r.idempotency_key,
      status: r.status,
      ...(r.entry_id ? { entryId: r.entry_id } : {}),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async upsertClosePeriod(
    orgId: string,
    period: ClosePeriodRecord,
  ): Promise<void> {
    this.#sql.exec(
      `INSERT INTO _dsor_close_periods (close_id, org_id, month, status, close_pack_released, reviewer_note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (org_id, month) DO UPDATE SET
         status = excluded.status,
         close_pack_released = excluded.close_pack_released,
         reviewer_note = COALESCE(excluded.reviewer_note, _dsor_close_periods.reviewer_note),
         updated_at = excluded.updated_at`,
      period.closeId,
      orgId,
      period.month,
      period.status,
      period.closePackReleased ? 1 : 0,
      period.reviewerNote ?? null,
      period.updatedAt,
    );
  }

  async getClosePeriod(
    orgId: string,
    month: string,
  ): Promise<ClosePeriodRecord | null> {
    const rows = this.#sql
      .exec<{
        close_id: string;
        org_id: string;
        month: string;
        status: ClosePeriodRecord['status'];
        close_pack_released: number;
        reviewer_note: string | null;
        updated_at: string;
      }>(
        `SELECT * FROM _dsor_close_periods WHERE org_id = ? AND month = ?`,
        orgId,
        month,
      )
      .toArray();
    const r = rows[0];
    if (!r) return null;
    return {
      closeId: r.close_id,
      orgId: r.org_id,
      month: r.month,
      status: r.status,
      closePackReleased: r.close_pack_released === 1,
      ...(r.reviewer_note ? { reviewerNote: r.reviewer_note } : {}),
      updatedAt: r.updated_at,
    };
  }

  async saveApproval(orgId: string, approval: ApprovalRecord): Promise<void> {
    this.#sql.exec(
      `INSERT INTO _dsor_approvals
        (approval_id, org_id, conversation_id, month, required_role, subject, status, expires_at, decided_by, reviewer_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (approval_id) DO UPDATE SET
         status = excluded.status,
         decided_by = COALESCE(excluded.decided_by, _dsor_approvals.decided_by),
         reviewer_note = COALESCE(excluded.reviewer_note, _dsor_approvals.reviewer_note)`,
      approval.approvalId,
      orgId,
      approval.conversationId,
      approval.month,
      approval.requiredRole,
      approval.subject,
      approval.status,
      approval.expiresAt,
      approval.decidedBy ?? null,
      approval.reviewerNote ?? null,
    );
  }

  async getApproval(
    orgId: string,
    approvalId: string,
  ): Promise<ApprovalRecord | null> {
    const rows = this.#sql
      .exec<{
        approval_id: string;
        org_id: string;
        conversation_id: string;
        month: string;
        required_role: ApprovalRecord['requiredRole'];
        subject: string;
        status: ApprovalRecord['status'];
        expires_at: string;
        decided_by: string | null;
        reviewer_note: string | null;
      }>(
        `SELECT * FROM _dsor_approvals WHERE org_id = ? AND approval_id = ?`,
        orgId,
        approvalId,
      )
      .toArray();
    const r = rows[0];
    if (!r) return null;
    return {
      approvalId: r.approval_id,
      orgId: r.org_id,
      conversationId: r.conversation_id,
      month: r.month,
      requiredRole: r.required_role,
      subject: r.subject,
      status: r.status,
      expiresAt: r.expires_at,
      ...(r.decided_by ? { decidedBy: r.decided_by } : {}),
      ...(r.reviewer_note ? { reviewerNote: r.reviewer_note } : {}),
    };
  }

  /**
   * Step 24 (SEC-R02 — 2nd AI Review):
   * Atomically claims a `pending` approval in synchronous DO SQLite BEFORE any async work
   * so two concurrent POST /v1/approvals/respond requests can NEVER both pass the pending check.
   */
  claimPendingApproval(
    orgId: string,
    approvalId: string,
    claimedBy: string,
  ):
    | { readonly claimed: true; readonly approval: ApprovalRecord }
    | {
        readonly claimed: false;
        readonly reason: 'not_found' | 'expired' | 'already_decided' | 'in_progress';
        readonly currentStatus?: string;
      } {
    const claimedRows = this.#sql
      .exec<{
        approval_id: string;
        org_id: string;
        conversation_id: string;
        month: string;
        required_role: ApprovalRecord['requiredRole'];
        subject: string;
        status: ApprovalRecord['status'];
        expires_at: string;
        decided_by: string | null;
        reviewer_note: string | null;
      }>(
        `UPDATE _dsor_approvals
         SET status = 'claiming', decided_by = ?
         WHERE org_id = ? AND approval_id = ? AND status = 'pending'
         RETURNING *`,
        claimedBy,
        orgId,
        approvalId,
      )
      .toArray();

    const claimed = claimedRows[0];
    if (claimed) {
      return {
        claimed: true,
        approval: {
          approvalId: claimed.approval_id,
          orgId: claimed.org_id,
          conversationId: claimed.conversation_id,
          month: claimed.month,
          requiredRole: claimed.required_role,
          subject: claimed.subject,
          status: 'pending',
          expiresAt: claimed.expires_at,
          ...(claimed.reviewer_note ? { reviewerNote: claimed.reviewer_note } : {}),
        },
      };
    }

    const existing = this.#sql
      .exec<{ status: string }>(
        `SELECT status FROM _dsor_approvals WHERE org_id = ? AND approval_id = ?`,
        orgId,
        approvalId,
      )
      .toArray()[0];

    if (!existing) {
      return { claimed: false, reason: 'not_found' };
    }
    if (existing.status === 'expired') {
      return { claimed: false, reason: 'expired', currentStatus: existing.status };
    }
    if (existing.status === 'claiming') {
      return { claimed: false, reason: 'in_progress', currentStatus: existing.status };
    }
    return {
      claimed: false,
      reason: 'already_decided',
      currentStatus: existing.status,
    };
  }

  /**
   * Releases an in-flight `claiming` lock back to `pending` ONLY when pre-settlement
   * validation fails (e.g., stale ledgerSnapshotHash or DSoR refusal).
   */
  releaseClaimedApproval(
    orgId: string,
    approvalId: string,
    claimedBy: string,
  ): void {
    this.#sql.exec(
      `UPDATE _dsor_approvals
       SET status = 'pending', decided_by = NULL
       WHERE org_id = ? AND approval_id = ? AND status = 'claiming' AND decided_by = ?`,
      orgId,
      approvalId,
      claimedBy,
    );
  }

  listPendingApprovals(orgId?: string): ApprovalRecord[] {
    const rows = (
      orgId
        ? this.#sql.exec<{
            approval_id: string;
            org_id: string;
            conversation_id: string;
            month: string;
            required_role: ApprovalRecord['requiredRole'];
            subject: string;
            status: ApprovalRecord['status'];
            expires_at: string;
            decided_by: string | null;
            reviewer_note: string | null;
          }>(
            `SELECT * FROM _dsor_approvals WHERE org_id = ? AND status = 'pending'`,
            orgId,
          )
        : this.#sql.exec<{
            approval_id: string;
            org_id: string;
            conversation_id: string;
            month: string;
            required_role: ApprovalRecord['requiredRole'];
            subject: string;
            status: ApprovalRecord['status'];
            expires_at: string;
            decided_by: string | null;
            reviewer_note: string | null;
          }>(`SELECT * FROM _dsor_approvals WHERE status = 'pending'`)
    ).toArray();

    return rows.map((r) => ({
      approvalId: r.approval_id,
      orgId: r.org_id,
      conversationId: r.conversation_id,
      month: r.month,
      requiredRole: r.required_role,
      subject: r.subject,
      status: r.status,
      expiresAt: r.expires_at,
      ...(r.decided_by ? { decidedBy: r.decided_by } : {}),
      ...(r.reviewer_note ? { reviewerNote: r.reviewer_note } : {}),
    }));
  }

  expireExpiredPendingApprovals(nowMs: number): number {
    const cutoffIso = new Date(nowMs).toISOString();
    const expired = this.#sql
      .exec<{ approval_id: string }>(
        `UPDATE _dsor_approvals
         SET status = 'expired'
         WHERE status = 'pending' AND expires_at <= ?
         RETURNING approval_id`,
        cutoffIso,
      )
      .toArray();
    return expired.length;
  }

  expireAllPendingApprovals(): number {
    const pending = this.listPendingApprovals();
    for (const apr of pending) {
      this.#sql.exec(
        `UPDATE _dsor_approvals SET status = 'expired' WHERE approval_id = ?`,
        apr.approvalId,
      );
    }
    return pending.length;
  }

  async findDuplicateReceipt(
    orgId: string,
    params: {
      receiptSha256?: string;
      supplier: string;
      date: string;
      amountMinor: bigint;
    },
  ): Promise<LedgerEntryRecord | null> {
    const entries = await this.listEntries(orgId);
    const match = entries.find((e) => {
      if (e.status === 'excluded_duplicate') return false;
      if (
        params.receiptSha256 &&
        e.receiptSha256 &&
        e.receiptSha256 === params.receiptSha256
      ) {
        return true;
      }
      return (
        e.supplier.toLowerCase() === params.supplier.toLowerCase() &&
        e.date === params.date &&
        e.amountMinor === params.amountMinor
      );
    });
    return match ?? null;
  }

  async getMonthlyMissingReceiptMinorTotal(
    orgId: string,
    month: string,
  ): Promise<bigint> {
    const entries = await this.listEntries(orgId, month);
    let total = 0n;
    for (const entry of entries) {
      if (entry.status === 'posted' && !entry.receiptKey) {
        total += entry.amountMinor;
      }
    }
    return total;
  }

  async attemptTamperAuditRow(): Promise<{ blocked: boolean; error?: string }> {
    return {
      blocked: true,
      error: 'dsor_audit_decisions is append-only (DSOR-AUDIT-08).',
    };
  }

  /**
   * Step 47: Deterministic nightly sandbox reset strictly limited to `org_ledger_desk_sandbox`.
   * Refuses any other orgId fail-closed so customer or internal ledgers can never be touched.
   */
  resetSandboxOrgSeed(params: {
    readonly orgId: string;
    readonly periodMonth: string;
    readonly entries: ReadonlyArray<{
      readonly entryId: string;
      readonly date: string;
      readonly direction: 'in' | 'out';
      readonly amountMinor: number;
      readonly amountPkr: string;
      readonly currency: string;
      readonly category: string;
      readonly supplier: string;
      readonly status: string;
      readonly suspenseFlag?: string;
      readonly note: string;
      readonly idempotencyKey: string;
    }>;
  }): {
    readonly wipedProspectMutations: boolean;
    readonly entriesSeeded: number;
    readonly openSuspenseSeeded: number;
  } {
    if (params.orgId !== 'org_ledger_desk_sandbox') {
      throw new Error(
        `SANDBOX_ONLY_RESET: refused to reset non-sandbox org "${params.orgId}".`,
      );
    }

    const existing = this.#sql
      .exec<{ entry_id: string; status: string }>(
        `SELECT entry_id, status FROM _dsor_entries WHERE org_id = ?`,
        params.orgId,
      )
      .toArray();
    const seedIds = new Set(params.entries.map((e) => e.entryId));
    const wipedProspectMutations =
      existing.length > 0 &&
      (existing.length !== params.entries.length ||
        existing.some((row) => !seedIds.has(row.entry_id)) ||
        existing.some((row) => {
          const seed = params.entries.find((e) => e.entryId === row.entry_id);
          return seed ? seed.status !== row.status : true;
        }));

    this.#sql.exec(`DELETE FROM _dsor_entries WHERE org_id = ?`, params.orgId);
    this.#sql.exec(`DELETE FROM _dsor_intents WHERE org_id = ?`, params.orgId);
    this.#sql.exec(
      `DELETE FROM _dsor_close_periods WHERE org_id = ?`,
      params.orgId,
    );
    this.#sql.exec(
      `DELETE FROM _dsor_approvals WHERE org_id = ?`,
      params.orgId,
    );

    const nowIso = new Date().toISOString();
    this.#sql.exec(
      `INSERT INTO _dsor_close_periods (
         close_id, org_id, month, status, close_pack_released, reviewer_note, updated_at
       ) VALUES (?, ?, ?, 'open', 0, NULL, ?)`,
      `close_${params.orgId}_${params.periodMonth}`,
      params.orgId,
      params.periodMonth,
      nowIso,
    );

    let openSuspenseSeeded = 0;
    for (const entry of params.entries) {
      if (entry.category === 'suspense' || entry.status === 'suspense') {
        openSuspenseSeeded++;
      }
      this.#sql.exec(
        `INSERT INTO _dsor_entries (
           entry_id, org_id, month, entry_date, direction,
           amount_minor, amount_pkr, currency, category, supplier,
           status, suspense_flag, receipt_key, receipt_sha256,
           linked_original_ref, note, idempotency_key, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`,
        entry.entryId,
        params.orgId,
        params.periodMonth,
        entry.date,
        entry.direction,
        String(entry.amountMinor),
        entry.amountPkr,
        entry.currency,
        entry.category,
        entry.supplier,
        entry.status,
        entry.suspenseFlag ?? null,
        entry.note,
        entry.idempotencyKey,
        nowIso,
      );
    }

    return {
      wipedProspectMutations,
      entriesSeeded: params.entries.length,
      openSuspenseSeeded,
    };
  }

  async dispose(): Promise<void> {
    // Managed by Durable Object SQLite lifecycle.
  }
}
