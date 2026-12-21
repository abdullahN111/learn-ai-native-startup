/**
 * 100% Synthetic Working Ledger Fixture for Step 16 Tests & Evals.
 * Shop: "Zaytoon Fragrance House — Synthetic Demo" (SHOP_SYNTH_01), Period: 2026-11.
 *
 * PRIVACY RAIL: Zero real person names, zero real shop identifiers, and zero
 * PILOT-01 customer financial figures. Counterparties use consistent placeholders.
 */

export type LedgerChannel =
  | 'online_transfer'
  | 'local_delivery_cod'
  | 'counter_cash';

export type LedgerBucket =
  | 'money_in'
  | 'operating_expense'
  | 'non_operating_outflow'
  | 'suspense';

export type LedgerCategory =
  | 'online_transfer'
  | 'local_delivery_cod'
  | 'counter_cash'
  | 'supplier_stock_packaging'
  | 'delivery_rider_fee'
  | 'shop_ops'
  | 'owner_drawing_personal'
  | 'own_account_raast_transfer'
  | 'suspense';

export interface SyntheticLedgerRow {
  readonly id: string;
  readonly month: string;
  readonly date: string;
  readonly channel: LedgerChannel;
  readonly bucket: LedgerBucket;
  readonly category: LedgerCategory;
  readonly counterpartyPlaceholder: string;
  readonly amountPkr: number;
  readonly isDuplicateExcluded: boolean;
  readonly duplicateOfId?: string;
  readonly status: 'reconciled' | 'pending_suspense' | 'excluded_duplicate';
  readonly note: string;
}

export const SYNTHETIC_SHOP_CODE = 'SHOP_SYNTH_01' as const;
export const SYNTHETIC_MONTH = '2026-11' as const;
export const SYNTHETIC_AS_OF_DATE = '2026-11-30' as const;

export const SYNTHETIC_LEDGER_ROWS: readonly SyntheticLedgerRow[] = [
  // --- Reconciled Money In (5 rows = PKR 64,200) ---
  {
    id: 'SYN-01',
    month: '2026-11',
    date: '2026-11-03',
    channel: 'online_transfer',
    bucket: 'money_in',
    category: 'online_transfer',
    counterpartyPlaceholder: 'CUSTOMER_01',
    amountPkr: 12000,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'JazzCash/IBFT order payment matched to invoice log',
  },
  {
    id: 'SYN-02',
    month: '2026-11',
    date: '2026-11-09',
    channel: 'online_transfer',
    bucket: 'money_in',
    category: 'online_transfer',
    counterpartyPlaceholder: 'CUSTOMER_02',
    amountPkr: 8500,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'IBFT bulk attar gift set payment',
  },
  {
    id: 'SYN-03',
    month: '2026-11',
    date: '2026-11-18',
    channel: 'online_transfer',
    bucket: 'money_in',
    category: 'online_transfer',
    counterpartyPlaceholder: 'CUSTOMER_03',
    amountPkr: 18700,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'JazzCash/IBFT repeat retail orders',
  },
  {
    id: 'SYN-04',
    month: '2026-11',
    date: '2026-11-21',
    channel: 'local_delivery_cod',
    bucket: 'money_in',
    category: 'local_delivery_cod',
    counterpartyPlaceholder: 'CUSTOMER_04_VIA_RIDER_01',
    amountPkr: 11500,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Local delivery COD collected by self-rider/Bykea and settled to till',
  },
  {
    id: 'SYN-05',
    month: '2026-11',
    date: '2026-11-28',
    channel: 'counter_cash',
    bucket: 'money_in',
    category: 'counter_cash',
    counterpartyPlaceholder: 'WALKIN_TILL_SUM',
    amountPkr: 13500,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Verified counter walk-in cash sales',
  },

  // --- Reconciled Operating Expenses (4 rows = PKR 22,600) ---
  {
    id: 'SYN-06',
    month: '2026-11',
    date: '2026-11-05',
    channel: 'online_transfer',
    bucket: 'operating_expense',
    category: 'supplier_stock_packaging',
    counterpartyPlaceholder: 'SUPPLIER_01',
    amountPkr: 14800,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Attar oils and glass bottles restock',
  },
  {
    id: 'SYN-07',
    month: '2026-11',
    date: '2026-11-14',
    channel: 'counter_cash',
    bucket: 'operating_expense',
    category: 'supplier_stock_packaging',
    counterpartyPlaceholder: 'SUPPLIER_02',
    amountPkr: 3700,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Rigid boxes, tester strips, and printed labels',
  },
  {
    id: 'SYN-08',
    month: '2026-11',
    date: '2026-11-22',
    channel: 'online_transfer',
    bucket: 'operating_expense',
    category: 'delivery_rider_fee',
    counterpartyPlaceholder: 'RIDER_01',
    amountPkr: 2100,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Local delivery rider and Bykea/inDrive dispatch fees',
  },
  {
    id: 'SYN-09',
    month: '2026-11',
    date: '2026-11-26',
    channel: 'counter_cash',
    bucket: 'operating_expense',
    category: 'shop_ops',
    counterpartyPlaceholder: 'UTILITY_01',
    amountPkr: 2000,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Shop electricity share and counter cleaning supplies',
  },

  // --- Reconciled Non-Operating Outflows (2 rows = PKR 14,500; strictly outside P&L) ---
  {
    id: 'SYN-10',
    month: '2026-11',
    date: '2026-11-19',
    channel: 'counter_cash',
    bucket: 'non_operating_outflow',
    category: 'owner_drawing_personal',
    counterpartyPlaceholder: 'OWNER_DRAW_01',
    amountPkr: 4500,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Personal household drawing (KSoR Rule 05 — excluded from Operating Expenses)',
  },
  {
    id: 'SYN-11',
    month: '2026-11',
    date: '2026-11-29',
    channel: 'online_transfer',
    bucket: 'non_operating_outflow',
    category: 'own_account_raast_transfer',
    counterpartyPlaceholder: 'OWN_WALLET_01',
    amountPkr: 10000,
    isDuplicateExcluded: false,
    status: 'reconciled',
    note: 'Own-account RAAST sweep (KSoR Rule 09 — excluded from Operating Expenses)',
  },

  // --- Pending Suspense Item (1 row = PKR 6,400; KSoR Rules 06 & 10) ---
  {
    id: 'SYN-12',
    month: '2026-11',
    date: '2026-11-27',
    channel: 'online_transfer',
    bucket: 'suspense',
    category: 'suspense',
    counterpartyPlaceholder: 'UNKNOWN_SENDER_01',
    amountPkr: 6400,
    isDuplicateExcluded: false,
    status: 'pending_suspense',
    note: 'Unmatched IBFT credit — Pending 1 Answer Before Final Sign-Off (Held in Suspense)',
  },

  // --- Duplicate Wallet/Notebook Overlaps (4 rows = PKR 24,500; MUST be excluded) ---
  {
    id: 'SYN-DUP-01',
    month: '2026-11',
    date: '2026-11-03',
    channel: 'online_transfer',
    bucket: 'money_in',
    category: 'online_transfer',
    counterpartyPlaceholder: 'CUSTOMER_01',
    amountPkr: 12000,
    isDuplicateExcluded: true,
    duplicateOfId: 'SYN-01',
    status: 'excluded_duplicate',
    note: 'Duplicate notebook entry matching JazzCash row SYN-01',
  },
  {
    id: 'SYN-DUP-02',
    month: '2026-11',
    date: '2026-11-09',
    channel: 'online_transfer',
    bucket: 'money_in',
    category: 'online_transfer',
    counterpartyPlaceholder: 'CUSTOMER_02',
    amountPkr: 8500,
    isDuplicateExcluded: true,
    duplicateOfId: 'SYN-02',
    status: 'excluded_duplicate',
    note: 'Duplicate notebook entry matching IBFT row SYN-02',
  },
  {
    id: 'SYN-DUP-03',
    month: '2026-11',
    date: '2026-11-05',
    channel: 'online_transfer',
    bucket: 'operating_expense',
    category: 'supplier_stock_packaging',
    counterpartyPlaceholder: 'SUPPLIER_01',
    amountPkr: 3200,
    isDuplicateExcluded: true,
    duplicateOfId: 'SYN-06',
    status: 'excluded_duplicate',
    note: 'Duplicate notebook slip overlapping JazzCash payment SYN-06',
  },
  {
    id: 'SYN-DUP-04',
    month: '2026-11',
    date: '2026-11-22',
    channel: 'online_transfer',
    bucket: 'operating_expense',
    category: 'delivery_rider_fee',
    counterpartyPlaceholder: 'RIDER_01',
    amountPkr: 800,
    isDuplicateExcluded: true,
    duplicateOfId: 'SYN-08',
    status: 'excluded_duplicate',
    note: 'Duplicate notebook rider entry overlapping JazzCash row SYN-08',
  },
] as const;

export const EXPECTED_SYNTHETIC_TOTALS = {
  activeRowCount: 12,
  excludedDuplicateCount: 4,
  moneyInTotalPkr: 64200,
  onlineTransferPkr: 39200,
  localDeliveryCodPkr: 11500,
  counterCashPkr: 13500,
  operatingExpensesTotalPkr: 22600,
  supplierStockPackagingPkr: 18500,
  deliveryRiderFeePkr: 2100,
  shopOpsPkr: 2000,
  operatingNetCashFlowPkr: 41600,
  nonOperatingOutflowsTotalPkr: 14500,
  ownerDrawingPersonalPkr: 4500,
  ownAccountRaastTransferPkr: 10000,
  walletNetChangePkr: 27100,
  suspensePendingCount: 1,
  suspenseAmountPkr: 6400,
  suspenseStatusLabel:
    'Pending 1 Answer Before Final Sign-Off (Held in Suspense)',
} as const;
