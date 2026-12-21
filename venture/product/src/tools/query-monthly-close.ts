import {
  SYNTHETIC_AS_OF_DATE,
  SYNTHETIC_LEDGER_ROWS,
  SYNTHETIC_SHOP_CODE,
  type SyntheticLedgerRow,
} from '../../test/fixtures/synthetic-ledger.js';
import {
  QueryMonthlyCloseInputSchema,
  QueryMonthlyCloseOutputSchema,
  type QueryMonthlyCloseCategory,
  type QueryMonthlyCloseOutput,
} from '../contracts.js';

function sumRows(rows: readonly SyntheticLedgerRow[]): number {
  return rows.reduce((total, row) => total + row.amountPkr, 0);
}

function buildSuspenseLabel(pendingCount: number): string {
  if (pendingCount === 0) {
    return 'Pending: 0';
  }
  const noun = pendingCount === 1 ? 'Answer' : 'Answers';
  return `Pending ${pendingCount} ${noun} Before Final Sign-Off (Held in Suspense)`;
}

function selectRequestedCategory(
  activeRows: readonly SyntheticLedgerRow[],
  category: QueryMonthlyCloseCategory,
): { name: QueryMonthlyCloseCategory; totalPkr: number; rowIds: string[] } {
  if (category === 'all') {
    const reconciled = activeRows.filter((r) => r.status === 'reconciled');
    return {
      name: 'all',
      totalPkr: sumRows(reconciled),
      rowIds: activeRows.map((r) => r.id),
    };
  }
  const matching = activeRows.filter((r) => r.category === category);
  return {
    name: category,
    totalPkr: sumRows(matching),
    rowIds: matching.map((r) => r.id),
  };
}

/**
 * Deterministic, strictly read-only Monthly Close Pack summary tool.
 * Shared by both Pi Durable (Face 1) and @openai/agents (comparison harness).
 * Excludes duplicate wallet/notebook rows and separates operating vs. non-operating cash.
 */
export function executeQueryMonthlyCloseSummary(
  rawInput: unknown,
): QueryMonthlyCloseOutput {
  const input = QueryMonthlyCloseInputSchema.parse(rawInput);

  const monthRows = SYNTHETIC_LEDGER_ROWS.filter(
    (row) => row.month === input.month,
  );
  const excludedDuplicates = monthRows.filter((row) => row.isDuplicateExcluded);
  const activeRows = monthRows.filter((row) => !row.isDuplicateExcluded);

  const reconciled = activeRows.filter((row) => row.status === 'reconciled');
  const suspenseRows = activeRows.filter(
    (row) => row.status === 'pending_suspense' && row.bucket === 'suspense',
  );

  const onlineTransferPkr = sumRows(
    reconciled.filter(
      (r) => r.bucket === 'money_in' && r.category === 'online_transfer',
    ),
  );
  const localDeliveryCodPkr = sumRows(
    reconciled.filter(
      (r) => r.bucket === 'money_in' && r.category === 'local_delivery_cod',
    ),
  );
  const counterCashPkr = sumRows(
    reconciled.filter(
      (r) => r.bucket === 'money_in' && r.category === 'counter_cash',
    ),
  );
  const moneyInTotalPkr =
    onlineTransferPkr + localDeliveryCodPkr + counterCashPkr;

  const supplierStockPackagingPkr = sumRows(
    reconciled.filter(
      (r) =>
        r.bucket === 'operating_expense' &&
        r.category === 'supplier_stock_packaging',
    ),
  );
  const deliveryRiderFeePkr = sumRows(
    reconciled.filter(
      (r) =>
        r.bucket === 'operating_expense' && r.category === 'delivery_rider_fee',
    ),
  );
  const shopOpsPkr = sumRows(
    reconciled.filter(
      (r) => r.bucket === 'operating_expense' && r.category === 'shop_ops',
    ),
  );
  const operatingExpensesTotalPkr =
    supplierStockPackagingPkr + deliveryRiderFeePkr + shopOpsPkr;

  const operatingNetCashFlowPkr = moneyInTotalPkr - operatingExpensesTotalPkr;

  const ownerDrawingPersonalPkr = sumRows(
    reconciled.filter(
      (r) =>
        r.bucket === 'non_operating_outflow' &&
        r.category === 'owner_drawing_personal',
    ),
  );
  const ownAccountRaastTransferPkr = sumRows(
    reconciled.filter(
      (r) =>
        r.bucket === 'non_operating_outflow' &&
        r.category === 'own_account_raast_transfer',
    ),
  );
  const nonOperatingOutflowsTotalPkr =
    ownerDrawingPersonalPkr + ownAccountRaastTransferPkr;

  const walletNetChangePkr =
    operatingNetCashFlowPkr - nonOperatingOutflowsTotalPkr;

  const requestedCategory = selectRequestedCategory(activeRows, input.category);

  return QueryMonthlyCloseOutputSchema.parse({
    shopCode: SYNTHETIC_SHOP_CODE,
    month: input.month,
    currency: 'PKR',
    asOfDate: SYNTHETIC_AS_OF_DATE,
    activeRowCount: activeRows.length,
    excludedDuplicateCount: excludedDuplicates.length,
    moneyIn: {
      totalPkr: moneyInTotalPkr,
      onlineTransferPkr,
      localDeliveryCodPkr,
      counterCashPkr,
    },
    operatingExpenses: {
      totalPkr: operatingExpensesTotalPkr,
      supplierStockPackagingPkr,
      deliveryRiderFeePkr,
      shopOpsPkr,
    },
    operatingNetCashFlowPkr,
    nonOperatingOutflows: {
      totalPkr: nonOperatingOutflowsTotalPkr,
      ownerDrawingPersonalPkr,
      ownAccountRaastTransferPkr,
    },
    walletNetChangePkr,
    suspense: {
      pendingCount: suspenseRows.length,
      statusLabel: buildSuspenseLabel(suspenseRows.length),
      items: suspenseRows.map((row) => ({
        id: row.id,
        amountPkr: row.amountPkr,
        channel: row.channel,
        counterpartyPlaceholder: row.counterpartyPlaceholder,
        note: row.note,
      })),
    },
    requestedCategory,
  });
}
