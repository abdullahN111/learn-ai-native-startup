/**
 * Deterministic in-memory Fake LedgerPort Adapter (for fast unit/contract tests).
 *
 * Enforces identical tenant walls, DB role checks, unique idempotency keys,
 * company-settings adapter lookup, and append-only audit protection as native-neon.
 */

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

interface OrgStore {
  adapterKind: AdapterKind;
  members: Map<string, MemberRole>;
  entries: LedgerEntryRecord[];
  auditDecisions: AuditDecisionRecord[];
  intents: IntentRecord[];
  closePeriods: Map<string, ClosePeriodRecord>;
  approvals: Map<string, ApprovalRecord>;
}

function createEmptyOrgStore(adapterKind: AdapterKind): OrgStore {
  return {
    adapterKind,
    members: new Map(),
    entries: [],
    auditDecisions: [],
    intents: [],
    closePeriods: new Map(),
    approvals: new Map(),
  };
}

export class FakeLedgerAdapter implements LedgerPort {
  readonly adapterKind: AdapterKind = 'fake';
  readonly #orgs = new Map<string, OrgStore>();
  #transactionCount = 0;

  constructor() {
    this.#seedSyntheticOrgs();
  }

  async runInTransaction<T>(
    _orgId: string,
    fn: (txPort: LedgerPort) => Promise<T>,
  ): Promise<T> {
    this.#transactionCount += 1;
    return fn(this);
  }

  getTransactionCount(): number {
    return this.#transactionCount;
  }

  #seedSyntheticOrgs(): void {
    const alpha = createEmptyOrgStore('fake');
    alpha.members.set('usr_owner_alpha', 'owner');
    alpha.members.set('usr_staff_alpha', 'staff');
    alpha.members.set('usr_acca_alpha', 'reviewer:expert');
    this.#orgs.set('org_synth_alpha', alpha);

    const beta = createEmptyOrgStore('fake');
    beta.members.set('usr_owner_beta', 'owner');
    beta.members.set('usr_acca_beta', 'reviewer:expert');
    this.#orgs.set('org_synth_beta', beta);
  }

  #requireOrg(orgId: string): OrgStore {
    let org = this.#orgs.get(orgId);
    if (!org) {
      org = createEmptyOrgStore('fake');
      this.#orgs.set(orgId, org);
    }
    return org;
  }

  async getCompanyAdapterKind(orgId: string): Promise<AdapterKind> {
    return this.#requireOrg(orgId).adapterKind;
  }

  async verifyMemberRole(
    orgId: string,
    userId: string,
  ): Promise<MemberRole | null> {
    return this.#requireOrg(orgId).members.get(userId) ?? null;
  }

  async claimIdempotency(
    orgId: string,
    idempotencyKey: string,
  ): Promise<IdempotencyClaimResult> {
    const org = this.#requireOrg(orgId);
    const existingIntent = org.intents.find(
      (intent) => intent.idempotencyKey === idempotencyKey,
    );
    if (!existingIntent) {
      return { isDuplicate: false };
    }
    const existingEntry = existingIntent.entryId
      ? org.entries.find((e) => e.entryId === existingIntent.entryId)
      : org.entries.find((e) => e.idempotencyKey === idempotencyKey);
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
    if (decision.orgId !== orgId) {
      throw new Error('Cross-tenant write blocked in FakeLedgerAdapter');
    }
    // Store frozen copy so audit history is strictly append-only.
    this.#requireOrg(orgId).auditDecisions.push(Object.freeze({ ...decision }));
  }

  async recordIntent(orgId: string, intent: IntentRecord): Promise<void> {
    if (intent.orgId !== orgId) {
      throw new Error('Cross-tenant intent write blocked');
    }
    const org = this.#requireOrg(orgId);
    if (org.intents.some((i) => i.idempotencyKey === intent.idempotencyKey)) {
      throw new Error(
        `Duplicate idempotency key in intent store: ${intent.idempotencyKey}`,
      );
    }
    org.intents.push({ ...intent });
  }

  async updateIntentStatus(
    orgId: string,
    intentId: string,
    status: IntentRecord['status'],
    entryId?: string,
  ): Promise<void> {
    const org = this.#requireOrg(orgId);
    const idx = org.intents.findIndex((i) => i.intentId === intentId);
    if (idx === -1) return;
    const prev = org.intents[idx]!;
    org.intents[idx] = {
      ...prev,
      status,
      ...(entryId !== undefined ? { entryId } : {}),
      updatedAt: new Date().toISOString(),
    };
  }

  async insertLedgerEntry(
    orgId: string,
    entry: LedgerEntryRecord,
  ): Promise<void> {
    if (entry.orgId !== orgId) {
      throw new Error('Cross-tenant ledger insert blocked');
    }
    const org = this.#requireOrg(orgId);
    if (org.entries.some((e) => e.idempotencyKey === entry.idempotencyKey)) {
      return;
    }
    org.entries.push({ ...entry });
  }

  async recordOwnerClarification(
    orgId: string,
    month: string,
    entryId: string,
    answer: string,
  ): Promise<boolean> {
    const org = this.#requireOrg(orgId);
    const idx = org.entries.findIndex(
      (e) =>
        e.orgId === orgId &&
        e.month === month &&
        e.entryId === entryId &&
        e.status === 'suspense',
    );
    if (idx === -1) return false;
    const prev = org.entries[idx]!;
    const annotation = `[Owner clarification: ${answer.trim()}]`;
    org.entries[idx] = {
      ...prev,
      suspenseFlag: 'owner_answered',
      note: prev.note ? `${prev.note} | ${annotation}` : annotation,
    };
    return true;
  }

  async listEntries(
    orgId: string,
    month?: string,
  ): Promise<LedgerEntryRecord[]> {
    const entries = this.#requireOrg(orgId).entries;
    if (!month) return entries.map((e) => ({ ...e }));
    return entries.filter((e) => e.month === month).map((e) => ({ ...e }));
  }

  async listAuditDecisions(orgId: string): Promise<AuditDecisionRecord[]> {
    return this.#requireOrg(orgId).auditDecisions.map((d) => ({ ...d }));
  }

  async listIntents(orgId: string): Promise<IntentRecord[]> {
    return this.#requireOrg(orgId).intents.map((i) => ({ ...i }));
  }

  async upsertClosePeriod(
    orgId: string,
    period: ClosePeriodRecord,
  ): Promise<void> {
    if (period.orgId !== orgId) {
      throw new Error('Cross-tenant close period write blocked');
    }
    this.#requireOrg(orgId).closePeriods.set(period.month, { ...period });
  }

  async getClosePeriod(
    orgId: string,
    month: string,
  ): Promise<ClosePeriodRecord | null> {
    const found = this.#requireOrg(orgId).closePeriods.get(month);
    return found ? { ...found } : null;
  }

  async saveApproval(orgId: string, approval: ApprovalRecord): Promise<void> {
    if (approval.orgId !== orgId) {
      throw new Error('Cross-tenant approval write blocked');
    }
    this.#requireOrg(orgId).approvals.set(approval.approvalId, { ...approval });
  }

  async getApproval(
    orgId: string,
    approvalId: string,
  ): Promise<ApprovalRecord | null> {
    const found = this.#requireOrg(orgId).approvals.get(approvalId);
    return found ? { ...found } : null;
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
    const entries = this.#requireOrg(orgId).entries;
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
    return match ? { ...match } : null;
  }

  async getMonthlyMissingReceiptMinorTotal(
    orgId: string,
    month: string,
  ): Promise<bigint> {
    const entries = this.#requireOrg(orgId).entries;
    let total = 0n;
    for (const entry of entries) {
      if (
        entry.month === month &&
        entry.status === 'posted' &&
        !entry.receiptKey
      ) {
        total += entry.amountMinor;
      }
    }
    return total;
  }

  async attemptTamperAuditRow(
    orgId: string,
    decisionId: string,
    mode: 'update' | 'delete',
  ): Promise<{ blocked: boolean; error?: string }> {
    const exists = this.#requireOrg(orgId).auditDecisions.some(
      (d) => d.decisionId === decisionId,
    );
    if (!exists) {
      return {
        blocked: true,
        error: 'Audit row not found under tenant scope',
      };
    }
    return {
      blocked: true,
      error: `Audit table dsor_audit_decisions is append-only; ${mode.toUpperCase()} is forbidden by DSOR-AUDIT-08`,
    };
  }

  async dispose(): Promise<void> {
    // Nothing to release in memory.
  }
}
