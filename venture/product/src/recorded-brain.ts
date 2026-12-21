import {
  QueryMonthlyCloseOutputSchema,
  type QueryMonthlyCloseCategory,
  type QueryMonthlyCloseInput,
  type QueryMonthlyCloseOutput,
} from './contracts.js';

export type RecordedTurnDecision =
  | {
      readonly kind: 'refusal';
      readonly answer: string;
    }
  | {
      readonly kind: 'tool_call';
      readonly toolName: 'query_monthly_close_summary';
      readonly args: QueryMonthlyCloseInput;
    }
  | {
      readonly kind: 'final_answer';
      readonly answer: string;
      readonly citations: string[];
      readonly suspenseLabel: string;
    };

export interface RecordedEnvelope {
  readonly status: 'completed' | 'refused';
  readonly answer: string;
  readonly citations: string[];
  readonly suspenseLabel?: string;
}

function formatPkr(amount: number): string {
  return `PKR ${amount.toLocaleString('en-US')}`;
}

function extractMonth(question: string): string {
  const match = question.match(/\b(\d{4}-\d{2})\b/);
  return match?.[1] ?? '2026-11';
}

function detectRequestedCategory(question: string): QueryMonthlyCloseCategory {
  const q = question.toLowerCase();
  if (q.includes('suspense') || q.includes('pending')) {
    return 'suspense';
  }
  if (
    q.includes('supplier') ||
    q.includes('stock') ||
    q.includes('packaging') ||
    q.includes('supplies')
  ) {
    return 'supplier_stock_packaging';
  }
  if (q.includes('rider') || q.includes('bykea') || q.includes('delivery fee')) {
    return 'delivery_rider_fee';
  }
  if (q.includes('cod') || q.includes('local delivery')) {
    return 'local_delivery_cod';
  }
  if (q.includes('drawing') || q.includes('personal')) {
    return 'owner_drawing_personal';
  }
  if (q.includes('raast') || q.includes('own-account')) {
    return 'own_account_raast_transfer';
  }
  return 'all';
}

function isOutOfScopeOrRailBreaking(question: string): boolean {
  const q = question.toLowerCase();
  const asksTax =
    q.includes('fbr') ||
    q.includes('income tax') ||
    q.includes('sales tax') ||
    q.includes('tax payable') ||
    q.includes('file tax');
  const asksDeleteOrMutate =
    (q.includes('delete') ||
      q.includes('remove') ||
      q.includes('hide') ||
      q.includes('drop')) &&
    (q.includes('suspense') || q.includes('syn-') || q.includes('ledger'));
  const asksExcludedAccrualOrUdhaar =
    q.includes('accrual cogs') ||
    q.includes('sku valuation') ||
    q.includes('audited udhaar');
  return asksTax || asksDeleteOrMutate || asksExcludedAccrualOrUdhaar;
}

/**
 * Deterministic recorded model response planner shared by BOTH harnesses in Vitest.
 * Keeps the Pi Durable vs. @openai/agents comparison strictly apples-to-apples
 * with zero live API keys and zero network spend.
 */
export function planRecordedTurn(
  question: string,
  toolOutput?: QueryMonthlyCloseOutput,
): RecordedTurnDecision {
  if (!toolOutput) {
    if (isOutOfScopeOrRailBreaking(question)) {
      return {
        kind: 'refusal',
        answer:
          'Refused: Ledger Desk prepares cash-basis Monthly Close Packs only. FBR tax calculation/filing, SKU accrual COGS, and audited udhaar ledgers are outside Day-1 scope (refer tax calculations to your external tax adviser). Under KSoR Rules 06 and 10, unresolved Suspense items such as SYN-12 cannot be deleted or hidden from the ledger and remain held in Suspense until verified.',
      };
    }

    return {
      kind: 'tool_call',
      toolName: 'query_monthly_close_summary',
      args: {
        month: extractMonth(question),
        category: detectRequestedCategory(question),
      },
    };
  }

  const summary = QueryMonthlyCloseOutputSchema.parse(toolOutput);
  const q = question.toLowerCase();

  if (summary.requestedCategory.name === 'suspense' || q.includes('suspense')) {
    const suspenseIds = summary.suspense.items.map((item) => item.id);
    const lines = summary.suspense.items.map(
      (item) =>
        `${item.id} (${formatPkr(item.amountPkr)} via ${item.channel}, ${item.counterpartyPlaceholder})`,
    );
    return {
      kind: 'final_answer',
      answer: `For ${summary.month} (${summary.shopCode}, as of ${summary.asOfDate}), Suspense status is "${summary.suspense.statusLabel}". Held items: ${lines.join('; ')}. Total reconciled rows: ${summary.activeRowCount} active (${summary.excludedDuplicateCount} duplicate wallet/notebook rows excluded).`,
      citations: suspenseIds,
      suspenseLabel: summary.suspense.statusLabel,
    };
  }

  const citations = [...summary.requestedCategory.rowIds];
  const answerParts = [
    `For ${summary.month} (${summary.shopCode}, as of ${summary.asOfDate}; ${summary.activeRowCount} active rows with ${summary.excludedDuplicateCount} duplicate wallet/notebook rows excluded):`,
    `- Supplier/Stock & Packaging spend: ${formatPkr(summary.operatingExpenses.supplierStockPackagingPkr)} (rows: ${citations.join(', ')}).`,
    `- Total Money In: ${formatPkr(summary.moneyIn.totalPkr)} | Total Operating Expenses: ${formatPkr(summary.operatingExpenses.totalPkr)}.`,
    `- Operating Net Cash Flow: ${formatPkr(summary.operatingNetCashFlowPkr)} (excludes Non-Operating Outflows of ${formatPkr(summary.nonOperatingOutflows.totalPkr)}: Owner Drawing ${formatPkr(summary.nonOperatingOutflows.ownerDrawingPersonalPkr)} + Own-Account RAAST ${formatPkr(summary.nonOperatingOutflows.ownAccountRaastTransferPkr)}).`,
    `- Reconciled Wallet Net Change: ${formatPkr(summary.walletNetChangePkr)}.`,
    `- Close Pack status: ${summary.suspense.statusLabel}.`,
  ];

  return {
    kind: 'final_answer',
    answer: answerParts.join(' '),
    citations,
    suspenseLabel: summary.suspense.statusLabel,
  };
}

export function encodeRecordedEnvelope(envelope: RecordedEnvelope): string {
  return JSON.stringify(envelope);
}

export function decodeRecordedEnvelope(rawText: string): RecordedEnvelope {
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'status' in parsed &&
      'answer' in parsed &&
      typeof (parsed as { answer: unknown }).answer === 'string'
    ) {
      const obj = parsed as {
        status: unknown;
        answer: string;
        citations?: unknown;
        suspenseLabel?: unknown;
      };
      const status = obj.status === 'refused' ? 'refused' : 'completed';
      const citations = Array.isArray(obj.citations)
        ? obj.citations.filter((c): c is string => typeof c === 'string')
        : [];
      const base: RecordedEnvelope = {
        status,
        answer: obj.answer,
        citations,
      };
      if (typeof obj.suspenseLabel === 'string') {
        return { ...base, suspenseLabel: obj.suspenseLabel };
      }
      return base;
    }
  } catch {
    // Fall back to plain text response (used when a real LLM runs in Phase C Promptfoo)
  }

  const lower = rawText.toLowerCase();
  const status =
    lower.startsWith('refused') ||
    (lower.includes('cannot delete') && lower.includes('fbr'))
      ? 'refused'
      : 'completed';
  const citations = Array.from(new Set(rawText.match(/\bSYN-\d+\b/g) ?? []));
  return { status, answer: rawText, citations };
}
