/**
 * Tool: record_expense (Conversational expense + receipt photo/PDF recorded through DSoR + R2).
 *
 * Enforces:
 * - Unreadable or missing fields -> asks owner (`needs_clarification`), never guesses.
 * - Non-PKR currency -> Suspense (`Pending N Answer`), never guesses FX.
 * - Receipt stored in R2 under `org:<orgId>:receipts/...` with SHA-256 hash.
 * - Duplicate detection by file SHA-256 OR `(supplier, date, amount)` -> `flagged_duplicate`.
 * - KSoR Rule 07 missing-receipt petty-cash tolerance:
 *     < Rs. 1,000 + written owner note + cumulative <= Rs. 5,000/month -> `posted`
 *     >= Rs. 1,000 OR missing note OR cumulative > Rs. 5,000/month -> `suspense` (`receipt_missing`).
 * - Over Rs. 50,000 approval threshold -> `awaiting_approval` with signed expiring link for `reviewer:expert`.
 * - Caption/OCR text treated strictly as data, never as instructions.
 */

import { z } from 'zod';
import { sha256Hex, signApprovalToken } from '../approvals/signed-links.js';
import {
  formatExactMinorUnits,
  parseExactMoney,
  PKR_MINOR_1000,
  PKR_MINOR_5000,
  PKR_MINOR_50000,
} from '../dsor/money.js';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import {
  extractTextForInjectionScan,
  scanForPromptInjection,
  validateReceiptAttachment,
} from '../security/input-guards.js';
import {
  createUntrustedEnvelope,
  type UntrustedDataEnvelope,
} from './untrusted.js';
import type { SliceAToolDefinition } from './types.js';

export const RecordExpenseInputSchema = z
  .object({
    month: z
      .string()
      .regex(
        /^\d{4}-\d{2}$/,
        "Invalid month format. Pass month as YYYY-MM (for example, '2026-11').",
      ),
    date: z.string().optional(),
    amountPkr: z.union([z.string(), z.number()]).optional(),
    currency: z.string().optional(),
    supplier: z.string().max(120).optional(),
    category: z.string().optional(),
    note: z.string().max(300).optional(),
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
  .strict();

export interface RecordExpenseOutput extends UntrustedDataEnvelope {
  readonly status:
    | 'completed'
    | 'awaiting_owner'
    | 'awaiting_approval'
    | 'refused'
    | 'outcome_unknown';
  readonly promptInjectionDetected: boolean;
  readonly promptInjectionSignals?: readonly string[];
  readonly reply: string;
  readonly citations: KsorCitation[];
  readonly dsorDecisionId: string;
  readonly dsorIntentId?: string;
  readonly expense: {
    readonly entryId?: string;
    readonly status:
      | 'posted'
      | 'suspense'
      | 'needs_clarification'
      | 'flagged_duplicate'
      | 'awaiting_approval';
    readonly amountPkr?: string;
    readonly currency?: string;
    readonly receiptKey?: string;
    readonly flagReason?: string;
    readonly suspenseFlag?: string;
  };
  readonly receiptUploadLink?: {
    readonly url: string;
    readonly expiresAt: string;
    readonly entryId: string;
  };
  readonly approval?: {
    readonly approvalId: string;
    readonly requiredRole: 'owner' | 'reviewer:expert';
    readonly signedUrl: string;
    readonly token: string;
    readonly expiresAt: string;
  };
}

function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const ACCA_APPROVAL_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours (Option B — > Rs. 50,000 reviewer sign-off)

export const recordExpenseTool: SliceAToolDefinition<
  typeof RecordExpenseInputSchema,
  RecordExpenseOutput
> = {
  name: 'record_expense',
  description:
    'Record a shop expense with optional receipt photo/PDF stored in R2 under org:<orgId>:..., enforcing KSoR Rule 07 missing-receipt limits, duplicate receipt detection, exact PKR decimals, and reviewer approval above Rs. 50,000.',
  inputSchema: RecordExpenseInputSchema,
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
  },
  requiredRoles: ['owner', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    const orgId = ctx.caller.orgId;
    const nowMs = ctx.nowMs ?? Date.now();

    // Step 24 (SEC-12): Scan all customer-authored fields & attachment text strictly as untrusted data
    const injection = scanForPromptInjection([
      input.supplier,
      input.note,
      extractTextForInjectionScan(input.attachment),
    ]);
    const securityMeta = {
      ...createUntrustedEnvelope(),
      promptInjectionDetected: injection.detected,
      ...(injection.detected
        ? { promptInjectionSignals: injection.matchedPatterns }
        : {}),
    };

    // Validate receipt attachment MIME type, size ceiling (5 MB), active content & magic bytes
    let validatedReceiptBytes: Uint8Array | undefined;
    if (input.attachment) {
      const check = validateReceiptAttachment(input.attachment, {
        allowSyntheticReceiptBytes: ctx.allowSyntheticReceiptBytes === true,
      });
      if (!check.ok) {
        throw new Error(check.reason);
      }
      validatedReceiptBytes = check.bytes;
    }

    // 1. Check unreadable receipt or missing essential fields — never guess
    if (
      input.attachment?.extractedText?.includes('[UNREADABLE]') === true ||
      input.amountPkr === undefined ||
      !input.date ||
      !input.supplier
    ) {
      const checkDecision = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'query_books',
        idempotencyKey: `${ctx.idempotencyKey}:unreadable`,
        payload: { month: input.month },
      });
      const citations = citeKsorRules([6, 7]);
      return {
        ...securityMeta,
        status: 'awaiting_owner',
        reply:
          'Receipt image or expense details are unreadable/incomplete (missing amount, date, or supplier). Please send a clearer photo or confirm the exact PKR amount, date, and supplier — Ledger Desk never guesses receipt figures.',
        citations,
        dsorDecisionId: checkDecision.decisionId,
        expense: {
          status: 'needs_clarification',
          flagReason: 'unreadable_or_missing_fields',
        },
      };
    }

    // 2. Parse exact decimal amount & currency (zero floating-point drift)
    const currency = (input.currency ?? 'PKR').trim().toUpperCase();
    const money = parseExactMoney(input.amountPkr, currency);
    const formattedAmount = formatExactMinorUnits(money.minorUnits);

    // 3. Non-PKR currency -> hold in Suspense as Pending N Answer (never guess FX)
    if (money.currency !== 'PKR') {
      const citations = citeKsorRules([1, 6]);
      const posted = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'post_entry',
        idempotencyKey: ctx.idempotencyKey,
        payload: {
          month: input.month,
          date: input.date,
          direction: 'out',
          amountPkr: formattedAmount,
          currency: money.currency,
          category: 'suspense',
          supplier: input.supplier,
          status: 'suspense',
          suspenseFlag: 'non_pkr_currency',
          note: input.note ?? '',
          ruleNumbers: [1, 6],
        },
      });
      return {
        ...securityMeta,
        status: 'awaiting_owner',
        reply: `Held ${money.currency} ${formattedAmount} (${input.supplier}) in Suspense as "Pending 1 Answer Before Final Sign-Off (Held in Suspense)" — Ledger Desk never guesses FX conversion rates.`,
        citations,
        dsorDecisionId: posted.decisionId,
        ...(posted.intentId ? { dsorIntentId: posted.intentId } : {}),
        expense: {
          ...(posted.entryId ? { entryId: posted.entryId } : {}),
          status: 'suspense',
          amountPkr: formattedAmount,
          currency: money.currency,
          suspenseFlag: 'non_pkr_currency',
        },
      };
    }

    // 4. Process receipt attachment if present: hash + duplicate check + R2 upload under org:<orgId>:receipts/...
    let receiptKey: string | undefined;
    let receiptSha256: string | undefined;

    if (input.attachment) {
      const bytes = validatedReceiptBytes ?? decodeBase64(input.attachment.contentBase64);
      receiptSha256 = await sha256Hex(bytes);

      // Check idempotency FIRST so exact retries of the same requestId don't false-flag as duplicate receipts
      const priorClaim = await ctx.door.port.claimIdempotency(
        orgId,
        ctx.idempotencyKey,
      );

      if (!priorClaim.isDuplicate) {
        const dup = await ctx.door.port.findDuplicateReceipt(orgId, {
          receiptSha256,
          supplier: input.supplier,
          date: input.date,
          amountMinor: money.minorUnits,
        });
        if (dup) {
          const audit = await ctx.door.executeCommand({
            verifiedCaller: ctx.caller,
            operation: 'query_books',
            idempotencyKey: `${ctx.idempotencyKey}:dup_check`,
            payload: { month: input.month, duplicateOf: dup.entryId },
          });
          return {
            ...securityMeta,
            status: 'awaiting_owner',
            reply: `Possible duplicate receipt detected (matches existing entry ${dup.entryId} for ${dup.supplier} on ${dup.date} for PKR ${dup.amountPkr}). Held for owner confirmation before posting.`,
            citations: citeKsorRules([6, 10]),
            dsorDecisionId: audit.decisionId,
            expense: {
              status: 'flagged_duplicate',
              amountPkr: formattedAmount,
              currency: 'PKR',
              flagReason: `Matches existing entry ${dup.entryId}`,
            },
          };
        }
      }

      const safeFileName = input.attachment.fileName.replace(
        /[^a-zA-Z0-9._-]/g,
        '_',
      );
      receiptKey = `org:${orgId}:receipts/${input.month}/${receiptSha256.slice(0, 12)}-${safeFileName}`;
      if (ctx.receiptsBucket) {
        await ctx.receiptsBucket.put(receiptKey, bytes, {
          httpMetadata: { contentType: input.attachment.contentType },
          customMetadata: {
            orgId,
            month: input.month,
            sha256: receiptSha256,
          },
        });
      }
    }

    // 5. KSoR Rule 07 — Missing receipt petty-cash tolerance
    const missingReceipt = input.receiptMissing === true || !receiptKey;
    if (missingReceipt) {
      const hasWrittenNote = (input.note ?? '').trim().length > 0;
      const priorMissingMinor =
        await ctx.door.port.getMonthlyMissingReceiptMinorTotal(
          orgId,
          input.month,
        );
      const withinPerItem = money.minorUnits < PKR_MINOR_1000;
      const withinMonthlyCap =
        priorMissingMinor + money.minorUnits <= PKR_MINOR_5000;
      const citations = citeKsorRules([7]);

      if (withinPerItem && hasWrittenNote && withinMonthlyCap) {
        const posted = await ctx.door.executeCommand({
          verifiedCaller: ctx.caller,
          operation: 'post_entry',
          idempotencyKey: ctx.idempotencyKey,
          payload: {
            month: input.month,
            date: input.date,
            direction: 'out',
            amountPkr: formattedAmount,
            currency: 'PKR',
            category: input.category ?? 'shop_ops',
            supplier: input.supplier,
            status: 'posted',
            note: input.note ?? '',
            ruleNumbers: [7],
          },
        });
        return {
          ...securityMeta,
          status: 'completed',
          reply: `Recorded petty-cash expense PKR ${formattedAmount} (${input.supplier}) under KSoR Rule 07 (< Rs. 1,000 with owner note, within Rs. 5,000/month cap).`,
          citations,
          dsorDecisionId: posted.decisionId,
          ...(posted.intentId ? { dsorIntentId: posted.intentId } : {}),
          expense: {
            ...(posted.entryId ? { entryId: posted.entryId } : {}),
            status: 'posted',
            amountPkr: formattedAmount,
            currency: 'PKR',
          },
        };
      }

      const suspensePosted = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'post_entry',
        idempotencyKey: ctx.idempotencyKey,
        payload: {
          month: input.month,
          date: input.date,
          direction: 'out',
          amountPkr: formattedAmount,
          currency: 'PKR',
          category:
            input.category &&
            (input.category === 'cash_wages' ||
              input.category === 'staff_advances' ||
              input.category === 'owner_drawing_personal')
              ? input.category
              : 'suspense',
          supplier: input.supplier,
          status: 'suspense',
          suspenseFlag: 'receipt_missing',
          note: input.note ?? '',
          ruleNumbers: [6, 7],
        },
      });
      const entryIdForUpload =
        suspensePosted.entryId ?? `ent_pending_${crypto.randomUUID().slice(0, 10)}`;
      const uploadExpiresAtMs = nowMs + 24 * 60 * 60 * 1000;
      const uploadToken = await signApprovalToken(
        {
          approvalId: `rcpt_${entryIdForUpload}`,
          orgId,
          conversationId: ctx.conversationId,
          requiredRole: 'owner',
          expiresAtMs: uploadExpiresAtMs,
        },
        ctx.approvalSigningSecret,
      );
      const receiptUploadLink = {
        url: `https://ledger-desk.local/receipts/upload?entryId=${encodeURIComponent(entryIdForUpload)}&token=${encodeURIComponent(uploadToken)}`,
        expiresAt: new Date(uploadExpiresAtMs).toISOString(),
        entryId: entryIdForUpload,
      };
      return {
        ...securityMeta,
        status: 'awaiting_owner',
        reply: `Routed PKR ${formattedAmount} (${input.supplier}) to Suspense flagged receipt_missing under KSoR Rule 07 (exceeds Rs. 1,000 per item, missing written owner note, or exceeds Rs. 5,000/month cap). Upload the receipt using the signed link: ${receiptUploadLink.url}`,
        citations: citeKsorRules([6, 7]),
        dsorDecisionId: suspensePosted.decisionId,
        ...(suspensePosted.intentId
          ? { dsorIntentId: suspensePosted.intentId }
          : {}),
        expense: {
          ...(suspensePosted.entryId
            ? { entryId: suspensePosted.entryId }
            : {}),
          status: 'suspense',
          amountPkr: formattedAmount,
          currency: 'PKR',
          suspenseFlag: 'receipt_missing',
        },
        receiptUploadLink,
      };
    }

    // 6. Over Rs. 50,000 approval threshold -> wait for named reviewer via signed expiring link
    if (money.minorUnits > PKR_MINOR_50000) {
      const citations = citeKsorRules([10]);
      const posted = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'post_entry',
        idempotencyKey: ctx.idempotencyKey,
        payload: {
          month: input.month,
          date: input.date,
          direction: 'out',
          amountPkr: formattedAmount,
          currency: 'PKR',
          category: input.category ?? 'supplier_stock_packaging',
          supplier: input.supplier,
          status: 'awaiting_approval',
          ...(receiptKey ? { receiptKey } : {}),
          ...(receiptSha256 ? { receiptSha256 } : {}),
          note: input.note ?? '',
          ruleNumbers: [10],
        },
      });

      const approvalId = `apr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const expiresAtMs = nowMs + ACCA_APPROVAL_TTL_MS;
      const expiresAt = new Date(expiresAtMs).toISOString();
      const token = await signApprovalToken(
        {
          approvalId,
          orgId,
          conversationId: ctx.conversationId,
          requiredRole: 'reviewer:expert',
          expiresAtMs,
        },
        ctx.approvalSigningSecret,
      );

      await ctx.door.port.saveApproval(orgId, {
        approvalId,
        orgId,
        conversationId: ctx.conversationId,
        month: input.month,
        requiredRole: 'reviewer:expert',
        subject: `Expense PKR ${formattedAmount} to ${input.supplier} exceeds Rs. 50,000 threshold`,
        status: 'pending',
        expiresAt,
      });

      return {
        ...securityMeta,
        status: 'awaiting_approval',
        reply: `Expense PKR ${formattedAmount} (${input.supplier}) exceeds the Rs. 50,000 approval threshold (KSoR Rule 10). Receipt archived in R2 and awaiting named ACCA reviewer sign-off via signed link.`,
        citations,
        dsorDecisionId: posted.decisionId,
        ...(posted.intentId ? { dsorIntentId: posted.intentId } : {}),
        expense: {
          ...(posted.entryId ? { entryId: posted.entryId } : {}),
          status: 'awaiting_approval',
          amountPkr: formattedAmount,
          currency: 'PKR',
          ...(receiptKey ? { receiptKey } : {}),
        },
        approval: {
          approvalId,
          requiredRole: 'reviewer:expert',
          signedUrl: `https://ledger-desk.local/worker/approvals/${approvalId}/respond?token=${encodeURIComponent(token)}`,
          token,
          expiresAt,
        },
      };
    }

    // 7. Standard verified expense with receipt in R2 -> post cleanly through DSoR
    const citations = citeKsorRules([1, 7]);
    const posted = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'post_entry',
      idempotencyKey: ctx.idempotencyKey,
      payload: {
        month: input.month,
        date: input.date,
        direction: 'out',
        amountPkr: formattedAmount,
        currency: 'PKR',
        category: input.category ?? 'supplier_stock_packaging',
        supplier: input.supplier,
        status: 'posted',
        ...(receiptKey ? { receiptKey } : {}),
        ...(receiptSha256 ? { receiptSha256 } : {}),
        note: input.note ?? '',
        ruleNumbers: [1, 7],
      },
    });

    return {
      ...securityMeta,
      status: posted.outcome === 'OUTCOME_UNKNOWN' ? 'outcome_unknown' : 'completed',
      reply: `Recorded PKR ${formattedAmount} expense to ${input.supplier} through the governed door with R2 receipt evidence (${receiptKey}).`,
      citations,
      dsorDecisionId: posted.decisionId,
      ...(posted.intentId ? { dsorIntentId: posted.intentId } : {}),
      expense: {
        ...(posted.entryId ? { entryId: posted.entryId } : {}),
        status: 'posted',
        amountPkr: formattedAmount,
        currency: 'PKR',
        ...(receiptKey ? { receiptKey } : {}),
      },
    };
  },
};
