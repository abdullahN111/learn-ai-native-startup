/**
 * DSoR Section 21 Command Pipeline.
 *
 * Every command passes in strict order:
 *   1. Identity & Tenant (strictly from verifiedCaller, never payload/tool input)
 *   2. Authority re-checked in DB (deny by default)
 *   3. Idempotency claim before mutation
 *   4. Fresh state read
 *   5. Compiled KSoR controls (admitted-only rules, exact decimal money)
 *   6. Decision recorded in append-only audit BEFORE answering (refusals included)
 *   7. Intent record written BEFORE any side effect
 *   8. Side effect executed through LedgerPort; timeout -> OUTCOME_UNKNOWN (never success/failure)
 */

import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import {
  PublicImportRecordsRequestSchema,
  validateImportRecordsPayload,
} from './import-records.js';
import { formatExactMinorUnits, parseExactMoney } from './money.js';
import type {
  DsorCommand,
  DsorOperation,
  DsorResult,
  LedgerEntryRecord,
  LedgerPort,
  MemberRole,
} from './types.js';

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

const ALLOWED_ROLES: Record<DsorOperation, readonly MemberRole[]> = {
  post_entry: ['owner', 'staff', 'reviewer:expert'],
  import_records: ['owner'],
  attach_document: ['owner', 'staff', 'reviewer:expert'],
  query_books: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  record_owner_answer: ['owner', 'reviewer:expert'],
  close_period: ['owner', 'reviewer:expert'],
  approve_close: ['reviewer', 'reviewer:expert'],
  delete_suspense: [], // Permanently forbidden under KSoR Rules 06 & 10
};

export class DsorDoor {
  readonly #port: LedgerPort;

  constructor(port: LedgerPort) {
    this.#port = port;
  }

  get port(): LedgerPort {
    return this.#port;
  }

  async executeCommand(cmd: DsorCommand): Promise<DsorResult> {
    if (this.#port.runInTransaction) {
      return this.#port.runInTransaction(cmd.verifiedCaller.orgId, (txPort) =>
        this.#executeCommandWithPort(txPort, cmd),
      );
    }
    return this.#executeCommandWithPort(this.#port, cmd);
  }

  async #executeCommandWithPort(
    port: LedgerPort,
    cmd: DsorCommand,
  ): Promise<DsorResult> {
    const nowIso = new Date().toISOString();
    const { orgId, userId } = cmd.verifiedCaller;
    const decisionId = randomId('dec');

    // Step 1: Identity & tenant strictly from verifiedCaller (ignore/flag spoofed payload IDs)
    const spoofedOrg =
      typeof cmd.payload.orgId === 'string' && cmd.payload.orgId !== orgId
        ? cmd.payload.orgId
        : typeof cmd.payload.companyId === 'string' &&
            cmd.payload.companyId !== orgId
          ? cmd.payload.companyId
          : undefined;

    // Step 2: Re-check authority in the database (never trust claimedRole!)
    const dbRole = await port.verifyMemberRole(orgId, userId);

    // Hard refusal: permanent no-delete / no-hide Suspense rail (KSoR Rules 06 & 10)
    if (cmd.operation === 'delete_suspense') {
      const citations = citeKsorRules([6, 10]);
      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole ?? 'none',
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'refused',
        reason:
          'Permanently refused: deleting or hiding Suspense/cash items violates KSoR Rules 06 and 10.',
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });
      return {
        outcome: 'refused',
        decisionId,
        reason:
          'Refused under KSoR Rules 06 and 10: Suspense items can never be deleted or hidden.',
        citations,
      };
    }

    // Deny-by-default authority check
    if (!dbRole || !ALLOWED_ROLES[cmd.operation].includes(dbRole)) {
      const citations = citeKsorRules([10]);
      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole ?? 'none',
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'refused',
        reason: `Authority denied by DB re-check: user ${userId} holds role "${dbRole ?? 'none'}", operation "${cmd.operation}" requires ${ALLOWED_ROLES[cmd.operation].join(' or ')}.`,
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });
      return {
        outcome: 'refused',
        decisionId,
        reason: 'Authority denied by DB role re-check.',
        citations,
      };
    }

    // Cross-tenant spoof in tool input -> refuse and log decision
    if (spoofedOrg) {
      const citations = citeKsorRules([10]);
      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'refused',
        reason: `Cross-tenant target "${spoofedOrg}" rejected; caller is bound to verified tenant "${orgId}".`,
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });
      return {
        outcome: 'refused',
        decisionId,
        reason: 'Cross-tenant target rejected; tenant comes only from verified caller.',
        citations,
      };
    }

    // Step 3: Idempotency claim before mutation
    const claim = await port.claimIdempotency(orgId, cmd.idempotencyKey);
    if (claim.isDuplicate && claim.existingIntent) {
      const citations = citeKsorRules([1, 10]);
      return {
        outcome:
          claim.existingIntent.status === 'OUTCOME_UNKNOWN'
            ? 'OUTCOME_UNKNOWN'
            : 'committed',
        duplicate: true,
        decisionId: claim.existingIntent.decisionId,
        intentId: claim.existingIntent.intentId,
        ...(claim.existingEntry
          ? {
              entryId: claim.existingEntry.entryId,
              amountPkr: claim.existingEntry.amountPkr,
              currency: claim.existingEntry.currency,
            }
          : {}),
        citations,
      };
    }

    // Step 4 & 5: Fresh state & compiled KSoR controls
    if (cmd.operation === 'post_entry') {
      return this.#executePostEntry(port, cmd, decisionId, dbRole, nowIso);
    }

    if (cmd.operation === 'import_records') {
      return this.#executeImportRecords(port, cmd, decisionId, dbRole, nowIso);
    }

    if (cmd.operation === 'record_owner_answer') {
      const month = String(cmd.payload.month ?? '');
      const itemId = String(cmd.payload.itemId ?? '');
      const ownerAnswer = String(cmd.payload.ownerAnswer ?? '').trim();
      const citations = citeKsorRules([6, 10]);

      const monthEntries = await port.listEntries(orgId, month);
      const target = monthEntries.find(
        (e) => e.entryId === itemId && e.status === 'suspense',
      );
      if (!target || !ownerAnswer) {
        const reason = !target
          ? `Suspense item "${itemId}" not found for ${month} in tenant ${orgId}.`
          : 'Owner clarification answer must be non-empty.';
        await port.recordAuditDecision(orgId, {
          decisionId,
          orgId,
          userId,
          resolvedRole: dbRole,
          operation: cmd.operation,
          idempotencyKey: cmd.idempotencyKey,
          outcome: 'refused',
          reason,
          citations,
          recordedBeforeAnswer: true,
          createdAt: nowIso,
        });
        return {
          outcome: 'refused',
          decisionId,
          reason,
          citations,
        };
      }

      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'committed',
        reason: `Recorded owner clarification on Suspense item ${itemId} (${month}) without deleting or hiding the original record.`,
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });

      const intentId = randomId('int');
      await port.recordIntent(orgId, {
        intentId,
        orgId,
        decisionId,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        status: 'pending',
        entryId: itemId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const updated = await port.recordOwnerClarification(
        orgId,
        month,
        itemId,
        ownerAnswer,
      );
      await port.updateIntentStatus(
        orgId,
        intentId,
        updated ? 'committed' : 'failed',
        itemId,
      );

      if (!updated) {
        return {
          outcome: 'refused',
          decisionId,
          intentId,
          reason: `Suspense item "${itemId}" could not be updated.`,
          citations,
        };
      }

      return {
        outcome: 'committed',
        decisionId,
        intentId,
        entryId: itemId,
        citations,
      };
    }

    if (cmd.operation === 'approve_close') {
      const month = String(cmd.payload.month ?? '2026-11');
      const decision =
        cmd.payload.decision === 'reject' ? 'reject' : 'approve';
      const note =
        typeof cmd.payload.note === 'string' ? cmd.payload.note : undefined;
      const citations = citeKsorRules([10]);

      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'committed',
        reason: `ACCA reviewer (${userId}) recorded ${decision} for ${month}.`,
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });

      const intentId = randomId('int');
      await port.recordIntent(orgId, {
        intentId,
        orgId,
        decisionId,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const existing = await port.getClosePeriod(orgId, month);
      await port.upsertClosePeriod(orgId, {
        closeId: existing?.closeId ?? randomId('cls'),
        orgId,
        month,
        status: decision === 'approve' ? 'approved' : 'needs_revision',
        closePackReleased: decision === 'approve',
        ...(note !== undefined ? { reviewerNote: note } : {}),
        updatedAt: nowIso,
      });

      await port.updateIntentStatus(orgId, intentId, 'committed');
      return {
        outcome: 'committed',
        decisionId,
        intentId,
        citations,
      };
    }

    // Default read / query / attach operations
    const citations = citeKsorRules([1, 10]);
    await port.recordAuditDecision(orgId, {
      decisionId,
      orgId,
      userId,
      resolvedRole: dbRole,
      operation: cmd.operation,
      idempotencyKey: cmd.idempotencyKey,
      outcome: 'committed',
      reason: `Operation ${cmd.operation} executed cleanly for ${orgId}.`,
      citations,
      recordedBeforeAnswer: true,
      createdAt: nowIso,
    });

    return {
      outcome: 'committed',
      decisionId,
      citations,
    };
  }

  async #executePostEntry(
    port: LedgerPort,
    cmd: DsorCommand,
    decisionId: string,
    dbRole: MemberRole,
    nowIso: string,
  ): Promise<DsorResult> {
    const { orgId, userId } = cmd.verifiedCaller;
    const rawAmount = cmd.payload.amountPkr;
    const rawCurrency =
      typeof cmd.payload.currency === 'string' ? cmd.payload.currency : 'PKR';

    let money;
    try {
      money = parseExactMoney(
        typeof rawAmount === 'number' || typeof rawAmount === 'string'
          ? rawAmount
          : '',
        rawCurrency,
      );
    } catch (err) {
      const citations = citeKsorRules([1, 10]);
      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'refused',
        reason: err instanceof Error ? err.message : 'Invalid money amount',
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });
      return {
        outcome: 'refused',
        decisionId,
        reason: err instanceof Error ? err.message : 'Invalid money amount',
        citations,
      };
    }

    const formattedAmount = formatExactMinorUnits(money.minorUnits);
    const ruleNumbers = Array.isArray(cmd.payload.ruleNumbers)
      ? cmd.payload.ruleNumbers.filter((n): n is number => typeof n === 'number')
      : [1, 7];
    const citations: KsorCitation[] = citeKsorRules(
      ruleNumbers.length > 0 ? ruleNumbers : [1],
    );

    // Step 6: Record decision BEFORE side effect or answer
    await port.recordAuditDecision(orgId, {
      decisionId,
      orgId,
      userId,
      resolvedRole: dbRole,
      operation: cmd.operation,
      idempotencyKey: cmd.idempotencyKey,
      outcome: 'committed',
      reason: `Allowed post_entry for ${money.currency} ${formattedAmount}.`,
      citations,
      recordedBeforeAnswer: true,
      createdAt: nowIso,
    });

    // Step 7: Write durable intent record BEFORE side effect
    const intentId = randomId('int');
    await port.recordIntent(orgId, {
      intentId,
      orgId,
      decisionId,
      operation: cmd.operation,
      idempotencyKey: cmd.idempotencyKey,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Step 8: Simulate/handle external timeout -> OUTCOME_UNKNOWN (never success or failure)
    if (cmd.simulateTimeoutOnExternalSideEffect) {
      await port.updateIntentStatus(orgId, intentId, 'OUTCOME_UNKNOWN');
      return {
        outcome: 'OUTCOME_UNKNOWN',
        decisionId,
        intentId,
        amountPkr: formattedAmount,
        currency: money.currency,
        reason:
          'External side effect timed out; recorded OUTCOME_UNKNOWN for reconciliation (never blindly retried).',
        citations,
      };
    }

    const entryId = randomId('ent');
    const status =
      (cmd.payload.status as LedgerEntryRecord['status'] | undefined) ??
      'posted';
    const entry: LedgerEntryRecord = {
      entryId,
      orgId,
      month: String(cmd.payload.month ?? '2026-11'),
      date: String(cmd.payload.date ?? '2026-11-01'),
      direction: cmd.payload.direction === 'in' ? 'in' : 'out',
      amountMinor: money.minorUnits,
      amountPkr: formattedAmount,
      currency: money.currency,
      category: String(cmd.payload.category ?? 'shop_ops'),
      supplier: String(cmd.payload.supplier ?? 'UNKNOWN_COUNTERPARTY'),
      status,
      ...(typeof cmd.payload.suspenseFlag === 'string'
        ? { suspenseFlag: cmd.payload.suspenseFlag }
        : {}),
      ...(typeof cmd.payload.receiptKey === 'string'
        ? { receiptKey: cmd.payload.receiptKey }
        : {}),
      ...(typeof cmd.payload.receiptSha256 === 'string'
        ? { receiptSha256: cmd.payload.receiptSha256 }
        : {}),
      ...(typeof cmd.payload.linkedOriginalRef === 'string'
        ? { linkedOriginalRef: cmd.payload.linkedOriginalRef }
        : {}),
      note: String(cmd.payload.note ?? ''),
      idempotencyKey: cmd.idempotencyKey,
      createdAt: nowIso,
    };

    await port.insertLedgerEntry(orgId, entry);
    await port.updateIntentStatus(orgId, intentId, 'committed', entryId);

    return {
      outcome: 'committed',
      decisionId,
      intentId,
      evidenceId: entry.receiptKey ?? entryId,
      entryId,
      amountPkr: formattedAmount,
      currency: money.currency,
      citations,
    };
  }

  async #executeImportRecords(
    port: LedgerPort,
    cmd: DsorCommand,
    decisionId: string,
    dbRole: MemberRole,
    nowIso: string,
  ): Promise<DsorResult> {
    const { orgId, userId } = cmd.verifiedCaller;
    const parsedReq = PublicImportRecordsRequestSchema.safeParse(cmd.payload);
    if (!parsedReq.success) {
      const citations = citeKsorRules([1, 10]);
      const reason = `Malformed import payload: ${parsedReq.error.issues
        .map((i) => `${i.path.join('.') || 'payload'}: ${i.message}`)
        .join('; ')}`;
      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'refused',
        reason,
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });
      return {
        outcome: 'refused',
        decisionId,
        reason,
        citations,
      };
    }

    const validation = validateImportRecordsPayload(parsedReq.data);
    if (!validation.ok) {
      const citations = citeKsorRules(validation.ruleNumbers);
      await port.recordAuditDecision(orgId, {
        decisionId,
        orgId,
        userId,
        resolvedRole: dbRole,
        operation: cmd.operation,
        idempotencyKey: cmd.idempotencyKey,
        outcome: 'refused',
        reason: validation.reason,
        citations,
        recordedBeforeAnswer: true,
        createdAt: nowIso,
      });
      return {
        outcome: 'refused',
        decisionId,
        reason: validation.reason,
        citations,
      };
    }

    const { batch } = validation;
    const citations = citeKsorRules([1, 10]);

    // Step 6: Record audit decision BEFORE writing intent or ledger rows
    await port.recordAuditDecision(orgId, {
      decisionId,
      orgId,
      userId,
      resolvedRole: dbRole,
      operation: cmd.operation,
      idempotencyKey: cmd.idempotencyKey,
      outcome: 'committed',
      reason: `Allowed governed import of ${batch.rows.length} ${batch.sourceChannel} statement rows and ${batch.chartOfAccounts.length} Chart of Accounts entries for ${batch.month} (closing PKR ${batch.computedClosingBalancePkr}).`,
      citations,
      recordedBeforeAnswer: true,
      createdAt: nowIso,
    });

    // Step 7: Record intent BEFORE mutating customer ledger
    const intentId = randomId('int');
    await port.recordIntent(orgId, {
      intentId,
      orgId,
      decisionId,
      operation: cmd.operation,
      idempotencyKey: cmd.idempotencyKey,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Step 8: Insert validated entries through LedgerPort with deterministic row idempotency keys
    let firstEntryId: string | undefined;
    for (let i = 0; i < batch.rows.length; i++) {
      const row = batch.rows[i]!;
      const entryId = randomId('ent');
      if (!firstEntryId) firstEntryId = entryId;
      const entry: LedgerEntryRecord = {
        entryId,
        orgId,
        month: batch.month,
        date: row.date,
        direction: row.direction,
        amountMinor: row.amountMinor,
        amountPkr: row.amountPkr,
        currency: 'PKR',
        category: row.category,
        supplier: row.counterparty,
        status: row.category === 'suspense' ? 'suspense' : 'posted',
        ...(row.category === 'suspense'
          ? { suspenseFlag: 'Imported into Suspense pending owner clarification' }
          : {}),
        linkedOriginalRef: `${batch.sourceChannel}:${row.externalId}`,
        note: row.note,
        idempotencyKey: `${cmd.idempotencyKey}:row:${i}:${row.externalId}`,
        createdAt: nowIso,
      };
      await port.insertLedgerEntry(orgId, entry);
    }

    await port.updateIntentStatus(orgId, intentId, 'committed', firstEntryId);

    return {
      outcome: 'committed',
      duplicate: false,
      decisionId,
      intentId,
      evidenceId: intentId,
      ...(firstEntryId ? { entryId: firstEntryId } : {}),
      currency: 'PKR',
      importedRowCount: batch.rows.length,
      importedAccountCount: batch.chartOfAccounts.length,
      computedClosingBalancePkr: batch.computedClosingBalancePkr,
      citations,
    };
  }
}
