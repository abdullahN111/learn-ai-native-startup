/**
 * Step 26: Native-First Governed Existing-Records Import Parser & Validator (`src/dsor/import-records.ts`).
 *
 * Validates CSV/JSON bank & mobile-wallet (Easypaisa/JazzCash) statement batches and
 * Chart of Accounts (JSON/CSV) strictly with Zod 4, exact BigInt PKR minor-unit arithmetic,
 * KSoR Rule 10 balance tie-out, and fail-closed refusal before any ledger entry is written.
 */

import { z } from 'zod';
import { scanForPromptInjection } from '../security/input-guards.js';
import { formatExactMinorUnits, parseExactMoney } from './money.js';

export const ADMITTED_CASH_BASIS_CATEGORIES = [
  'online_transfer',
  'local_delivery_cod',
  'counter_cash',
  'supplier_stock_packaging',
  'delivery_rider_fee',
  'shop_ops',
  'cash_wages',
  'staff_advances',
  'owner_drawing_personal',
  'own_account_raast_transfer',
  'suspense',
] as const;

export const AdmittedCategorySchema = z.enum(ADMITTED_CASH_BASIS_CATEGORIES);
export type AdmittedCategory = z.infer<typeof AdmittedCategorySchema>;

export const ImportSourceChannelSchema = z.enum([
  'bank',
  'easypaisa',
  'jazzcash',
  'cash_notebook',
]);
export type ImportSourceChannel = z.infer<typeof ImportSourceChannelSchema>;

export const ChartOfAccountEntrySchema = z
  .object({
    code: z.string().trim().min(1).max(32),
    name: z.string().trim().min(1).max(120),
    category: AdmittedCategorySchema,
  })
  .strict();
export type ChartOfAccountEntry = z.infer<typeof ChartOfAccountEntrySchema>;

/**
 * Permissive raw row shape accepted at the HTTP boundary so malformed rows/currencies/dates
 * reach DSoR Section 21 and get logged as explicit audit refusals (HTTP 422 + decisionId)
 * rather than disappearing before audit logging.
 */
const RawStatementRowSchema = z
  .object({
    externalId: z.string(),
    date: z.string(),
    direction: z.string(),
    amountPkr: z.union([z.string(), z.number()]),
    currency: z.string().default('PKR'),
    counterparty: z.string(),
    category: z.string(),
    note: z.string().default(''),
  })
  .strict();

const RawCoaEntrySchema = z
  .object({
    code: z.string(),
    name: z.string(),
    category: z.string(),
  })
  .strict();

export const PublicImportRecordsRequestSchema = z
  .object({
    requestId: z.string().trim().min(1).max(128),
    month: z.string().regex(/^\d{4}-\d{2}$/, 'month must match YYYY-MM'),
    sourceChannel: ImportSourceChannelSchema,
    format: z.enum(['csv', 'json']),
    openingBalancePkr: z.union([z.string(), z.number()]),
    reportedClosingBalancePkr: z.union([z.string(), z.number()]),
    csvText: z.string().optional(),
    rows: z.array(RawStatementRowSchema).optional(),
    chartOfAccounts: z.array(RawCoaEntrySchema).optional(),
    chartOfAccountsCsv: z.string().optional(),
  })
  .strict();
export type PublicImportRecordsRequest = z.infer<
  typeof PublicImportRecordsRequestSchema
>;

export interface NormalizedImportRow {
  readonly externalId: string;
  readonly date: string;
  readonly direction: 'in' | 'out';
  readonly amountMinor: bigint;
  readonly amountPkr: string;
  readonly currency: 'PKR';
  readonly counterparty: string;
  readonly category: AdmittedCategory;
  readonly note: string;
  readonly promptInjectionFlagged: boolean;
}

export interface ValidatedImportBatch {
  readonly month: string;
  readonly sourceChannel: ImportSourceChannel;
  readonly openingBalanceMinor: bigint;
  readonly reportedClosingBalanceMinor: bigint;
  readonly computedClosingBalanceMinor: bigint;
  readonly computedClosingBalancePkr: string;
  readonly rows: readonly NormalizedImportRow[];
  readonly chartOfAccounts: readonly ChartOfAccountEntry[];
}

export type ImportValidationResult =
  | { readonly ok: true; readonly batch: ValidatedImportBatch }
  | { readonly ok: false; readonly reason: string; readonly ruleNumbers: number[] };

const EXPECTED_STATEMENT_HEADERS = [
  'externalId',
  'date',
  'direction',
  'amountPkr',
  'currency',
  'counterparty',
  'category',
  'note',
] as const;

const EXPECTED_COA_HEADERS = ['code', 'name', 'category'] as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Parse a single CSV line respecting double-quoted cells.
 */
function parseCsvLine(line: string): string[] | null {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      if (current.length > 0) return null; // malformed quote placement
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (inQuotes) return null; // unclosed quote
  fields.push(current.trim());
  return fields;
}

function parseStatementCsv(
  csvText: string,
): { ok: true; rows: z.infer<typeof RawStatementRowSchema>[] } | { ok: false; reason: string } {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (rawLines.length < 2) {
    return {
      ok: false,
      reason: 'Malformed CSV: expected a header row and at least one statement transaction row.',
    };
  }

  const headerFields = parseCsvLine(rawLines[0]!);
  if (
    !headerFields ||
    headerFields.length !== EXPECTED_STATEMENT_HEADERS.length ||
    EXPECTED_STATEMENT_HEADERS.some((col, idx) => headerFields[idx] !== col)
  ) {
    return {
      ok: false,
      reason: `Malformed CSV header: expected exact columns "${EXPECTED_STATEMENT_HEADERS.join(',')}".`,
    };
  }

  const rows: z.infer<typeof RawStatementRowSchema>[] = [];
  for (let i = 1; i < rawLines.length; i++) {
    const fields = parseCsvLine(rawLines[i]!);
    if (!fields || fields.length !== EXPECTED_STATEMENT_HEADERS.length) {
      return {
        ok: false,
        reason: `Malformed CSV row ${i + 1}: expected ${EXPECTED_STATEMENT_HEADERS.length} columns, got ${fields?.length ?? 'unparseable'}.`,
      };
    }
    rows.push({
      externalId: fields[0]!,
      date: fields[1]!,
      direction: fields[2]!,
      amountPkr: fields[3]!,
      currency: fields[4]!,
      counterparty: fields[5]!,
      category: fields[6]!,
      note: fields[7]!,
    });
  }
  return { ok: true, rows };
}

function parseCoaCsv(
  csvText: string,
): { ok: true; accounts: z.infer<typeof RawCoaEntrySchema>[] } | { ok: false; reason: string } {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (rawLines.length < 2) {
    return {
      ok: false,
      reason: 'Malformed Chart of Accounts CSV: expected header "code,name,category" and at least one account row.',
    };
  }

  const headerFields = parseCsvLine(rawLines[0]!);
  if (
    !headerFields ||
    headerFields.length !== EXPECTED_COA_HEADERS.length ||
    EXPECTED_COA_HEADERS.some((col, idx) => headerFields[idx] !== col)
  ) {
    return {
      ok: false,
      reason: 'Malformed Chart of Accounts CSV header: expected exact columns "code,name,category".',
    };
  }

  const accounts: z.infer<typeof RawCoaEntrySchema>[] = [];
  for (let i = 1; i < rawLines.length; i++) {
    const fields = parseCsvLine(rawLines[i]!);
    if (!fields || fields.length !== EXPECTED_COA_HEADERS.length) {
      return {
        ok: false,
        reason: `Malformed Chart of Accounts CSV row ${i + 1}: expected 3 columns.`,
      };
    }
    accounts.push({
      code: fields[0]!,
      name: fields[1]!,
      category: fields[2]!,
    });
  }
  return { ok: true, accounts };
}

/**
 * Signed exact PKR decimal parser for opening/closing statement balances (may be 0 or negative).
 */
function parseSignedExactPkrMinor(raw: string | number, label: string): bigint {
  const normalized =
    typeof raw === 'number'
      ? Number.isFinite(raw)
        ? raw.toFixed(2)
        : ''
      : raw.trim().replace(/,/g, '');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error(`Invalid ${label}: "${String(raw)}" must be an exact PKR decimal (max 2 decimal places).`);
  }
  const neg = normalized.startsWith('-');
  const unsigned = neg ? normalized.slice(1) : normalized;
  const [whole, frac = ''] = unsigned.split('.');
  const minor = BigInt(whole!) * 100n + BigInt(frac.padEnd(2, '0'));
  return neg ? -minor : minor;
}

/**
 * Validate an entire Native-First import payload atomically before writing any ledger rows.
 */
export function validateImportRecordsPayload(
  input: PublicImportRecordsRequest,
): ImportValidationResult {
  // 1. Parse opening & reported closing balances in exact BigInt minor units
  let openingMinor: bigint;
  let reportedClosingMinor: bigint;
  try {
    openingMinor = parseSignedExactPkrMinor(
      input.openingBalancePkr,
      'openingBalancePkr',
    );
    reportedClosingMinor = parseSignedExactPkrMinor(
      input.reportedClosingBalancePkr,
      'reportedClosingBalancePkr',
    );
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Invalid balance amount.',
      ruleNumbers: [1, 10],
    };
  }

  // 2. Extract raw statement rows from CSV or JSON
  let rawRows: z.infer<typeof RawStatementRowSchema>[];
  if (input.format === 'csv') {
    if (!input.csvText?.trim()) {
      return {
        ok: false,
        reason: 'Malformed import: format "csv" requires non-empty csvText.',
        ruleNumbers: [10],
      };
    }
    const parsedCsv = parseStatementCsv(input.csvText);
    if (!parsedCsv.ok) {
      return { ok: false, reason: parsedCsv.reason, ruleNumbers: [10] };
    }
    rawRows = parsedCsv.rows;
  } else {
    if (!input.rows || input.rows.length === 0) {
      return {
        ok: false,
        reason: 'Malformed import: format "json" requires at least one row in rows[].',
        ruleNumbers: [10],
      };
    }
    rawRows = input.rows;
  }

  // 3. Validate Chart of Accounts (optional JSON and/or CSV)
  const rawCoaList: z.infer<typeof RawCoaEntrySchema>[] = [
    ...(input.chartOfAccounts ?? []),
  ];
  if (input.chartOfAccountsCsv !== undefined) {
    const parsedCoa = parseCoaCsv(input.chartOfAccountsCsv);
    if (!parsedCoa.ok) {
      return { ok: false, reason: parsedCoa.reason, ruleNumbers: [1, 10] };
    }
    rawCoaList.push(...parsedCoa.accounts);
  }

  const normalizedCoa: ChartOfAccountEntry[] = [];
  const seenCodes = new Set<string>();
  for (let i = 0; i < rawCoaList.length; i++) {
    const raw = rawCoaList[i]!;
    const parsed = ChartOfAccountEntrySchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        reason: `Malformed Chart of Accounts entry #${i + 1}: category "${raw.category}" is invalid or out of Ledger Desk cash-basis scope (allowed: ${ADMITTED_CASH_BASIS_CATEGORIES.join(', ')}).`,
        ruleNumbers: [1, 10],
      };
    }
    if (seenCodes.has(parsed.data.code)) {
      return {
        ok: false,
        reason: `Malformed Chart of Accounts: duplicate account code "${parsed.data.code}".`,
        ruleNumbers: [10],
      };
    }
    seenCodes.add(parsed.data.code);
    normalizedCoa.push(parsed.data);
  }

  // 4. Validate every statement row atomically & compute exact BigInt running tie-out
  const normalizedRows: NormalizedImportRow[] = [];
  const seenExternalIds = new Set<string>();
  let computedClosingMinor = openingMinor;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i]!;
    const rowNum = i + 1;

    const extId = r.externalId.trim();
    if (!extId || extId.length > 64) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: externalId must be 1..64 characters.`,
        ruleNumbers: [10],
      };
    }
    if (seenExternalIds.has(extId)) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: duplicate externalId "${extId}" inside the same import batch.`,
        ruleNumbers: [10],
      };
    }
    seenExternalIds.add(extId);

    const dateStr = r.date.trim();
    if (!isValidIsoCalendarDate(dateStr)) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: invalid ISO calendar date "${dateStr}".`,
        ruleNumbers: [1, 10],
      };
    }
    if (!dateStr.startsWith(`${input.month}-`)) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: date "${dateStr}" falls outside import month "${input.month}".`,
        ruleNumbers: [1, 10],
      };
    }

    const dir = r.direction.trim().toLowerCase();
    if (dir !== 'in' && dir !== 'out') {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: direction "${r.direction}" must be "in" or "out".`,
        ruleNumbers: [1, 10],
      };
    }

    const currency = r.currency.trim().toUpperCase();
    if (currency !== 'PKR') {
      return {
        ok: false,
        reason: `Refused row ${rowNum}: unsupported currency "${currency}". Cash-basis statement imports accept strictly PKR (no silent FX conversion).`,
        ruleNumbers: [1, 10],
      };
    }

    let parsedMoney;
    try {
      parsedMoney = parseExactMoney(r.amountPkr, 'PKR');
    } catch (err) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: ${err instanceof Error ? err.message : 'invalid amountPkr'}.`,
        ruleNumbers: [1, 10],
      };
    }

    const counterparty = r.counterparty.trim();
    if (!counterparty || counterparty.length > 120) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: counterparty must be 1..120 characters.`,
        ruleNumbers: [10],
      };
    }

    const catParsed = AdmittedCategorySchema.safeParse(r.category.trim());
    if (!catParsed.success) {
      return {
        ok: false,
        reason: `Malformed row ${rowNum}: unsupported category "${r.category}".`,
        ruleNumbers: [1, 10],
      };
    }

    const note = r.note.trim().slice(0, 500);
    const injection = scanForPromptInjection([counterparty, note]);

    computedClosingMinor =
      dir === 'in'
        ? computedClosingMinor + parsedMoney.minorUnits
        : computedClosingMinor - parsedMoney.minorUnits;

    normalizedRows.push({
      externalId: extId,
      date: dateStr,
      direction: dir,
      amountMinor: parsedMoney.minorUnits,
      amountPkr: formatExactMinorUnits(parsedMoney.minorUnits),
      currency: 'PKR',
      counterparty,
      category: catParsed.data,
      note,
      promptInjectionFlagged: injection.detected,
    });
  }

  // 5. KSoR Rule 10 opening-to-closing balance tie-out check (exact BigInt comparison)
  const formatSignedMinor = (minor: bigint): string => {
    if (minor < 0n) return `-${formatExactMinorUnits(-minor)}`;
    return formatExactMinorUnits(minor);
  };

  if (computedClosingMinor !== reportedClosingMinor) {
    return {
      ok: false,
      reason: `Balance tie-out mismatch (KSoR Rule 10): computed closing balance PKR ${formatSignedMinor(computedClosingMinor)} does not match reported closing balance PKR ${formatSignedMinor(reportedClosingMinor)}. Refused entire import batch atomically (0 rows written).`,
      ruleNumbers: [10],
    };
  }

  return {
    ok: true,
    batch: {
      month: input.month,
      sourceChannel: input.sourceChannel,
      openingBalanceMinor: openingMinor,
      reportedClosingBalanceMinor: reportedClosingMinor,
      computedClosingBalanceMinor: computedClosingMinor,
      computedClosingBalancePkr: formatSignedMinor(computedClosingMinor),
      rows: normalizedRows,
      chartOfAccounts: normalizedCoa,
    },
  };
}
