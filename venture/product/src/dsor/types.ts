/**
 * DSoR (Decision / Domain System of Record) Types & Port Contract.
 *
 * Every tool in src/tools/ reaches customer books strictly through DSoR / LedgerPort.
 * Tools never import pg or query Neon directly.
 */

import type { KsorCitation } from '../ksor/admitted-rules.js';

export type AdapterKind = 'fake' | 'native-neon' | 'qbo';

/**
 * DSoR Section 35 Connector Contract capability declaration.
 * Every external adapter declares what its downstream vendor supports and cannot do.
 */
export interface DsorConnectorCapabilities {
  readonly vendor: string;
  readonly adapterKind: AdapterKind;
  readonly supportsDownstreamIdempotencyKey: boolean;
  readonly supportsOutcomeLookup: boolean;
  readonly reReadBeforeWrite: boolean;
  readonly rateLimitPerMinute: number;
  readonly unsupportedOperations: readonly string[];
}

export type MemberRole =
  | 'owner'
  | 'reviewer'
  | 'viewer'
  | 'staff'
  | 'reviewer:expert';

export interface VerifiedCaller {
  readonly userId: string;
  readonly orgId: string;
  readonly claimedRole: MemberRole;
}

export type DsorOperation =
  | 'post_entry'
  | 'import_records'
  | 'attach_document'
  | 'query_books'
  | 'record_owner_answer'
  | 'close_period'
  | 'approve_close'
  | 'delete_suspense';

export type DsorOutcome =
  | 'committed'
  | 'refused'
  | 'awaiting_approval'
  | 'OUTCOME_UNKNOWN';

export interface DsorCommand {
  readonly verifiedCaller: VerifiedCaller;
  readonly operation: DsorOperation;
  readonly idempotencyKey: string;
  readonly payload: Record<string, unknown>;
  readonly simulateTimeoutOnExternalSideEffect?: boolean;
}

export interface DsorResult {
  readonly outcome: DsorOutcome;
  readonly duplicate?: boolean;
  readonly decisionId: string;
  readonly intentId?: string;
  readonly evidenceId?: string;
  readonly entryId?: string;
  readonly amountPkr?: string;
  readonly currency?: string;
  readonly importedRowCount?: number;
  readonly importedAccountCount?: number;
  readonly computedClosingBalancePkr?: string;
  readonly reason?: string;
  readonly citations: KsorCitation[];
}

export interface LedgerEntryRecord {
  readonly entryId: string;
  readonly orgId: string;
  readonly month: string;
  readonly date: string;
  readonly direction: 'in' | 'out';
  readonly amountMinor: bigint;
  readonly amountPkr: string;
  readonly currency: string;
  readonly category: string;
  readonly supplier: string;
  readonly status:
    | 'posted'
    | 'suspense'
    | 'excluded_duplicate'
    | 'flagged_reviewer'
    | 'awaiting_approval';
  readonly suspenseFlag?: string;
  readonly receiptKey?: string;
  readonly receiptSha256?: string;
  readonly linkedOriginalRef?: string;
  readonly note: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
}

export interface AuditDecisionRecord {
  readonly decisionId: string;
  readonly orgId: string;
  readonly userId: string;
  readonly resolvedRole: string;
  readonly operation: DsorOperation;
  readonly idempotencyKey: string;
  readonly outcome: DsorOutcome;
  readonly reason: string;
  readonly citations: readonly KsorCitation[];
  readonly recordedBeforeAnswer: boolean;
  readonly createdAt: string;
}

export interface IntentRecord {
  readonly intentId: string;
  readonly orgId: string;
  readonly decisionId: string;
  readonly operation: DsorOperation;
  readonly idempotencyKey: string;
  readonly status: 'pending' | 'committed' | 'OUTCOME_UNKNOWN' | 'failed';
  readonly entryId?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ClosePeriodRecord {
  readonly closeId: string;
  readonly orgId: string;
  readonly month: string;
  readonly status:
    | 'open'
    | 'awaiting_owner'
    | 'awaiting_acca'
    | 'blocked_missing_pages'
    | 'blocked_materiality'
    | 'needs_revision'
    | 'approved';
  readonly closePackReleased: boolean;
  readonly reviewerNote?: string;
  readonly updatedAt: string;
}

export interface ApprovalRecord {
  readonly approvalId: string;
  readonly orgId: string;
  readonly conversationId: string;
  readonly month: string;
  readonly requiredRole: 'owner' | 'reviewer' | 'reviewer:expert';
  readonly targetUserId?: string;
  readonly subject: string;
  readonly status: 'pending' | 'approved' | 'rejected' | 'expired';
  readonly expiresAt: string;
  readonly decidedBy?: string;
  readonly reviewerNote?: string;
}

export interface IdempotencyClaimResult {
  readonly isDuplicate: boolean;
  readonly existingIntent?: IntentRecord;
  readonly existingEntry?: LedgerEntryRecord;
}

export interface LedgerPort {
  readonly adapterKind: AdapterKind;

  /**
   * Optional single-transaction batching hook (Step 18 carry-forward #1):
   * executes an entire DSoR Section 21 command inside ONE tenant-scoped DB transaction.
   */
  runInTransaction?<T>(
    orgId: string,
    fn: (txPort: LedgerPort) => Promise<T>,
  ): Promise<T>;

  /** Optional instrumentation for verifying transaction batching counts in tests/benchmarks. */
  getTransactionCount?(): number;

  getCompanyAdapterKind(orgId: string): Promise<AdapterKind>;

  verifyMemberRole(orgId: string, userId: string): Promise<MemberRole | null>;

  claimIdempotency(
    orgId: string,
    idempotencyKey: string,
  ): Promise<IdempotencyClaimResult>;

  recordAuditDecision(
    orgId: string,
    decision: AuditDecisionRecord,
  ): Promise<void>;

  recordIntent(orgId: string, intent: IntentRecord): Promise<void>;

  updateIntentStatus(
    orgId: string,
    intentId: string,
    status: IntentRecord['status'],
    entryId?: string,
  ): Promise<void>;

  insertLedgerEntry(orgId: string, entry: LedgerEntryRecord): Promise<void>;

  recordOwnerClarification(
    orgId: string,
    month: string,
    entryId: string,
    answer: string,
  ): Promise<boolean>;

  listEntries(orgId: string, month?: string): Promise<LedgerEntryRecord[]>;

  listAuditDecisions(orgId: string): Promise<AuditDecisionRecord[]>;

  listIntents(orgId: string): Promise<IntentRecord[]>;

  upsertClosePeriod(orgId: string, period: ClosePeriodRecord): Promise<void>;

  getClosePeriod(
    orgId: string,
    month: string,
  ): Promise<ClosePeriodRecord | null>;

  saveApproval(orgId: string, approval: ApprovalRecord): Promise<void>;

  getApproval(
    orgId: string,
    approvalId: string,
  ): Promise<ApprovalRecord | null>;

  findDuplicateReceipt(
    orgId: string,
    params: {
      receiptSha256?: string;
      supplier: string;
      date: string;
      amountMinor: bigint;
    },
  ): Promise<LedgerEntryRecord | null>;

  getMonthlyMissingReceiptMinorTotal(
    orgId: string,
    month: string,
  ): Promise<bigint>;

  attemptTamperAuditRow(
    orgId: string,
    decisionId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }>;

  dispose(): Promise<void>;
}
