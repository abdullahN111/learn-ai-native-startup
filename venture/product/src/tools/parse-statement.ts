/**
 * Step 44 Zero-Model Typed Tool: Bank / Easypaisa Statement Line Parser & Dedup Normalizer
 * (`venture/product/src/tools/parse-statement.ts`).
 *
 * Implements founder-approved spec `venture/product/docs/typed-tools/bank-easypaisa-statement-parser.md`:
 * - Strictly ZERO model calls (`modelCalls === 0`), zero LLM SDK imports, zero `fetch`/network calls.
 * - Exact minor-unit PKR integer parsing (integer paisa; zero floating-point rounding).
 * - Calendar-exact ISO dates (`YYYY-MM-DD`) supporting `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`,
 *   and `DD-MMM-YYYY`; flags out-of-period rows (`inPeriod: false`) without silently dropping them.
 * - Deterministic channel/counterparty tagging and canonical SHA-256 `dedupHash`; flags batch
 *   duplicates (`isDuplicateInBatch: true`) and excludes duplicates from summary sums.
 * - Structured malformed-row reporting (KSoR Rules 06 & 10: never hide/drop or hallucinate rows).
 * - Fixed-format PII masking (`detectFixedFormatSpans`) so Step 31 privacy canaries never leak.
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { detectFixedFormatSpans } from '../privacy/index.js';
import type { SliceAToolDefinition } from './types.js';

export const StatementSourceFormatSchema = z.enum([
  'meezan_csv',
  'hbl_csv',
  'easypaisa_csv',
  'jazzcash_csv',
  'generic_pipe_lines',
]);
export type StatementSourceFormat = z.infer<typeof StatementSourceFormatSchema>;

export const ParseStatementInputSchema = z
  .object({
    sourceFormat: StatementSourceFormatSchema,
    periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
    currency: z.literal('PKR').default('PKR'),
    accountLabel: z.string().trim().min(1).max(64).default('shop-primary-account'),
    rawContent: z.string().min(1).max(500_000),
  })
  .strict();
export type ParseStatementInput = z.infer<typeof ParseStatementInputSchema>;

export const StatementChannelTagSchema = z.enum([
  'ibft',
  'raast',
  'easypaisa',
  'jazzcash',
  'cash_deposit',
  'cash_withdrawal',
  'bank_fee',
  'cheque',
  'unknown',
]);
export type StatementChannelTag = z.infer<typeof StatementChannelTagSchema>;

export const MalformedRowErrorCodeSchema = z.enum([
  'MISSING_COLUMNS',
  'INVALID_DATE',
  'INVALID_AMOUNT',
  'AMBIGUOUS_DIRECTION',
  'NEGATIVE_OR_ZERO_AMOUNT',
  'NON_PKR_CURRENCY',
  'UNPARSEABLE_ROW',
]);
export type MalformedRowErrorCode = z.infer<typeof MalformedRowErrorCodeSchema>;

export const NormalizedStatementRowSchema = z
  .object({
    lineNumber: z.number().int().positive(),
    isoDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    inPeriod: z.boolean(),
    direction: z.enum(['credit', 'debit']),
    amountMinorPkr: z.number().int().positive(),
    currency: z.literal('PKR'),
    channelTag: StatementChannelTagSchema,
    counterpartyTag: z.string().min(1).max(80),
    referenceCode: z.string().min(1).max(80).nullable(),
    descriptionSanitized: z.string().min(1).max(240),
    dedupHash: z.string().regex(/^[a-f0-9]{64}$/),
    isDuplicateInBatch: z.boolean(),
    duplicateOfLineNumber: z.number().int().positive().nullable(),
  })
  .strict();
export type NormalizedStatementRow = z.infer<typeof NormalizedStatementRowSchema>;

export const MalformedStatementRowSchema = z
  .object({
    lineNumber: z.number().int().positive(),
    errorCode: MalformedRowErrorCodeSchema,
    reason: z.string().min(1).max(200),
  })
  .strict();
export type MalformedStatementRow = z.infer<typeof MalformedStatementRowSchema>;

export const ParseStatementOutputSchema = z
  .object({
    toolName: z.literal('parse_bank_easypaisa_statement'),
    toolVersion: z.literal('1.0.0'),
    modelCalls: z.literal(0),
    sourceFormat: StatementSourceFormatSchema,
    periodMonth: z.string().regex(/^\d{4}-\d{2}$/),
    currency: z.literal('PKR'),
    accountLabel: z.string().min(1).max(64),
    parsedRows: z.array(NormalizedStatementRowSchema),
    malformedRows: z.array(MalformedStatementRowSchema),
    summary: z
      .object({
        totalDataLines: z.number().int().nonnegative(),
        parsedCount: z.number().int().nonnegative(),
        uniqueCount: z.number().int().nonnegative(),
        duplicateInBatchCount: z.number().int().nonnegative(),
        outOfPeriodCount: z.number().int().nonnegative(),
        malformedCount: z.number().int().nonnegative(),
        totalCreditsMinorPkr: z.number().int().nonnegative(),
        totalDebitsMinorPkr: z.number().int().nonnegative(),
        netChangeMinorPkr: z.number().int(),
      })
      .strict(),
  })
  .strict();
export type ParseStatementOutput = z.infer<typeof ParseStatementOutputSchema>;

const MONTH_NAME_MAP: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function parseExactIsoDate(raw: string): string | null {
  const s = raw.trim();
  let year = 0;
  let month = 0;
  let day = 0;

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    // DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (dmyMatch) {
      day = Number(dmyMatch[1]);
      month = Number(dmyMatch[2]);
      year = Number(dmyMatch[3]);
    } else {
      // DD-MMM-YYYY (e.g. 19-Nov-2026)
      const dMonYMatch = /^(\d{1,2})[\s-]([A-Za-z]{3})[\s-](\d{4})$/.exec(s);
      if (!dMonYMatch) return null;
      day = Number(dMonYMatch[1]);
      const monNum = MONTH_NAME_MAP[dMonYMatch[2]!.toLowerCase()];
      if (!monNum) return null;
      month = monNum;
      year = Number(dMonYMatch[3]);
    }
  }

  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;

  return `${year.toString().padStart(4, '0')}-${month
    .toString()
    .padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

const FOREIGN_CURRENCY_RE =
  /(?:\b(?:USD|AED|EUR|GBP|SAR|CAD|AUD|INR)\b|[$€£])/i;

type AmountParseResult =
  | { readonly ok: true; readonly minorPkr: number }
  | { readonly ok: false; readonly code: MalformedRowErrorCode; readonly reason: string };

/**
 * Exact decimal string -> integer paisa parser (zero floating-point arithmetic).
 */
function parseExactMinorPkr(raw: string): AmountParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, code: 'INVALID_AMOUNT', reason: 'Empty amount field.' };
  }
  if (FOREIGN_CURRENCY_RE.test(trimmed)) {
    return {
      ok: false,
      code: 'NON_PKR_CURRENCY',
      reason: 'Non-PKR currency token detected; PKR cash-basis statements only.',
    };
  }
  // Strip optional PKR / Rs / Rs. prefix and thousands commas
  const stripped = trimmed
    .replace(/^(?:PKR|Rs\.?)\s*/i, '')
    .replace(/,/g, '')
    .trim();

  if (stripped.startsWith('-')) {
    return {
      ok: false,
      code: 'NEGATIVE_OR_ZERO_AMOUNT',
      reason: 'Negative monetary value is not permitted; use explicit direction columns.',
    };
  }

  const m = /^(\d+)(?:\.(\d+))?$/.exec(stripped);
  if (!m) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      reason: 'Amount is not a valid positive PKR decimal.',
    };
  }
  const wholeStr = m[1]!;
  const fracStr = m[2] ?? '';
  if (fracStr.length > 2) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      reason: 'PKR amount exceeds 2 decimal places (paisa precision).',
    };
  }

  const whole = Number.parseInt(wholeStr, 10);
  const frac = Number.parseInt(fracStr.padEnd(2, '0'), 10);
  const minor = whole * 100 + frac;
  if (!Number.isSafeInteger(minor) || minor <= 0) {
    return {
      ok: false,
      code: 'NEGATIVE_OR_ZERO_AMOUNT',
      reason: 'Amount must be strictly greater than zero PKR.',
    };
  }
  return { ok: true, minorPkr: minor };
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function maskFixedFormatPii(raw: string): string {
  const spans = detectFixedFormatSpans(raw);
  if (spans.length === 0) return raw;
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  let out = '';
  let cursor = 0;
  for (const sp of sorted) {
    if (sp.start < cursor) continue;
    out += raw.slice(cursor, sp.start);
    out += `[${sp.label.toUpperCase()}]`;
    cursor = sp.end;
  }
  out += raw.slice(cursor);
  return out;
}

function classifyChannel(
  sourceFormat: StatementSourceFormat,
  narration: string,
): StatementChannelTag {
  const lower = narration.toLowerCase();
  if (/\braast\b/.test(lower)) return 'raast';
  if (/\bibft\b|inter\s*bank|fund\s*transfer/.test(lower)) return 'ibft';
  if (/easypaisa|telenor\s*micro/.test(lower)) return 'easypaisa';
  if (/jazzcash|mobilink\s*micro/.test(lower)) return 'jazzcash';
  if (/bank\s*charges|sms\s*alert|fed\s*on\s*fee|wht\s*on\s*fee|service\s*fee/.test(lower)) {
    return 'bank_fee';
  }
  if (/\bcheque\b|\bchq\b/.test(lower)) return 'cheque';
  if (/cash\s*dep|cdm\s*dep/.test(lower)) return 'cash_deposit';
  if (/atm\s*wdl|cash\s*wdl|cash\s*withdraw/.test(lower)) return 'cash_withdrawal';
  if (sourceFormat === 'easypaisa_csv') return 'easypaisa';
  if (sourceFormat === 'jazzcash_csv') return 'jazzcash';
  return 'unknown';
}

function classifyCounterparty(
  channelTag: StatementChannelTag,
  sanitizedText: string,
): string {
  const lower = sanitizedText.toLowerCase();
  if (channelTag === 'bank_fee') return 'bank_charges';
  if (/supplier|packaging|vial|attar|carton|wholesale/.test(lower)) {
    return 'supplier_transfer';
  }
  if (/petrol|fuel|pso|shell|caltex/.test(lower)) return 'fuel_slip';
  if (/shop\s*rent|\brent\b/.test(lower)) return 'shop_rent';
  if (/electric|k-electric|wapda|\bgas\b|ssgc|utility/.test(lower)) {
    return 'utility_provider';
  }
  if (/\bcod\b|rider|delivery/.test(lower)) return 'delivery_cod';
  if (/buyer|customer|walk-in|sale/.test(lower)) return 'customer_receipt';
  return 'unclassified_counterparty';
}

function computeDedupHash(params: {
  readonly isoDate: string;
  readonly direction: 'credit' | 'debit';
  readonly amountMinorPkr: number;
  readonly channelTag: StatementChannelTag;
  readonly referenceCode: string | null;
  readonly descriptionSanitized: string;
}): string {
  const normRef = (params.referenceCode ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  const normDescKey = params.descriptionSanitized
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const canonical = `v1|${params.isoDate}|${params.direction}|${params.amountMinorPkr}|${params.channelTag}|${normRef}|${normDescKey}`;
  return createHash('sha256').update(canonical).digest('hex');
}

function isHeaderLine(firstCell: string): boolean {
  return /^(?:date|posting\s*date|transaction\s*date|txn\s*date)$/i.test(
    firstCell.trim(),
  );
}

/**
 * Pure zero-model typed tool (`modelCalls === 0`, zero network/LLM calls).
 */
export async function parseBankEasypaisaStatement(
  rawInput: ParseStatementInput,
): Promise<ParseStatementOutput> {
  const input = ParseStatementInputSchema.parse(rawInput);
  const rawLines = input.rawContent.split(/\r?\n/);

  const parsedRows: NormalizedStatementRow[] = [];
  const malformedRows: MalformedStatementRow[] = [];
  const seenHashToLine = new Map<string, number>();

  let totalDataLines = 0;
  let duplicateInBatchCount = 0;
  let outOfPeriodCount = 0;
  let totalCreditsMinorPkr = 0;
  let totalDebitsMinorPkr = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const rawLine = rawLines[i]!.trim();
    const lineNumber = i + 1;
    if (!rawLine) continue;

    const cols =
      input.sourceFormat === 'generic_pipe_lines'
        ? rawLine.split('|').map((c) => c.trim())
        : splitCsvLine(rawLine);

    if (cols[0] && isHeaderLine(cols[0])) {
      continue;
    }

    totalDataLines += 1;

    let dateRaw = '';
    let descRaw = '';
    let refRaw = '';
    let direction: 'credit' | 'debit' | null = null;
    let amountRaw = '';

    if (input.sourceFormat === 'generic_pipe_lines') {
      if (cols.length < 5) {
        malformedRows.push({
          lineNumber,
          errorCode: 'MISSING_COLUMNS',
          reason: `Expected 5 pipe-delimited columns, found ${cols.length}.`,
        });
        continue;
      }
      dateRaw = cols[0]!;
      const dirToken = cols[1]!.toUpperCase();
      if (dirToken === 'CREDIT' || dirToken === 'CR') direction = 'credit';
      else if (dirToken === 'DEBIT' || dirToken === 'DR') direction = 'debit';
      else {
        malformedRows.push({
          lineNumber,
          errorCode: 'AMBIGUOUS_DIRECTION',
          reason: 'Direction column must be DEBIT/DR or CREDIT/CR.',
        });
        continue;
      }
      amountRaw = cols[2]!;
      refRaw = cols[3]!;
      descRaw = cols.slice(4).join(' | ');
    } else if (
      input.sourceFormat === 'easypaisa_csv' &&
      cols.length >= 6 &&
      /^(?:CREDIT|DEBIT|CR|DR)$/i.test(cols[5]!)
    ) {
      // Date,Type,TID,Counterparty,Amount,Direction
      dateRaw = cols[0]!;
      descRaw = `${cols[1]!} ${cols[3]!}`.trim();
      refRaw = cols[2]!;
      amountRaw = cols[4]!;
      direction = /^(?:CREDIT|CR)$/i.test(cols[5]!) ? 'credit' : 'debit';
    } else {
      // Standard 5+ column bank/wallet CSV: Date,Description,Reference,Debit,Credit[,Balance]
      if (cols.length < 5) {
        malformedRows.push({
          lineNumber,
          errorCode: 'MISSING_COLUMNS',
          reason: `Expected at least 5 CSV columns, found ${cols.length}.`,
        });
        continue;
      }
      // JazzCash 6-col layout: Date,Channel,TID,Description,Debit,Credit
      if (input.sourceFormat === 'jazzcash_csv' && cols.length >= 6) {
        dateRaw = cols[0]!;
        descRaw = `${cols[1]!} ${cols[3]!}`.trim();
        refRaw = cols[2]!;
        const dr = cols[4]!;
        const cr = cols[5]!;
        if (dr && cr) {
          malformedRows.push({
            lineNumber,
            errorCode: 'AMBIGUOUS_DIRECTION',
            reason: 'Both Debit and Credit columns are populated on the same row.',
          });
          continue;
        }
        if (!dr && !cr) {
          malformedRows.push({
            lineNumber,
            errorCode: 'INVALID_AMOUNT',
            reason: 'Neither Debit nor Credit amount is populated.',
          });
          continue;
        }
        direction = cr ? 'credit' : 'debit';
        amountRaw = cr || dr;
      } else {
        dateRaw = cols[0]!;
        descRaw = cols[1]!;
        refRaw = cols[2]!;
        const dr = cols[3]!;
        const cr = cols[4]!;
        if (dr && cr) {
          malformedRows.push({
            lineNumber,
            errorCode: 'AMBIGUOUS_DIRECTION',
            reason: 'Both Debit and Credit columns are populated on the same row.',
          });
          continue;
        }
        if (!dr && !cr) {
          malformedRows.push({
            lineNumber,
            errorCode: 'INVALID_AMOUNT',
            reason: 'Neither Debit nor Credit amount is populated.',
          });
          continue;
        }
        direction = cr ? 'credit' : 'debit';
        amountRaw = cr || dr;
      }
    }

    const isoDate = parseExactIsoDate(dateRaw);
    if (!isoDate) {
      malformedRows.push({
        lineNumber,
        errorCode: 'INVALID_DATE',
        reason: 'Date is malformed or not a valid calendar date.',
      });
      continue;
    }

    const parsedAmt = parseExactMinorPkr(amountRaw);
    if (!parsedAmt.ok) {
      malformedRows.push({
        lineNumber,
        errorCode: parsedAmt.code,
        reason: parsedAmt.reason,
      });
      continue;
    }

    const descriptionSanitized = maskFixedFormatPii(descRaw || 'Statement line')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
    const referenceClean = refRaw.trim()
      ? maskFixedFormatPii(refRaw.trim()).slice(0, 80)
      : null;
    const channelTag = classifyChannel(input.sourceFormat, descriptionSanitized);
    const counterpartyTag = classifyCounterparty(channelTag, descriptionSanitized);
    const inPeriod = isoDate.startsWith(input.periodMonth);
    if (!inPeriod) outOfPeriodCount += 1;

    const dedupHash = computeDedupHash({
      isoDate,
      direction,
      amountMinorPkr: parsedAmt.minorPkr,
      channelTag,
      referenceCode: referenceClean,
      descriptionSanitized,
    });

    const firstSeenLine = seenHashToLine.get(dedupHash) ?? null;
    const isDuplicateInBatch = firstSeenLine !== null;
    if (isDuplicateInBatch) {
      duplicateInBatchCount += 1;
    } else {
      seenHashToLine.set(dedupHash, lineNumber);
      if (direction === 'credit') {
        totalCreditsMinorPkr += parsedAmt.minorPkr;
      } else {
        totalDebitsMinorPkr += parsedAmt.minorPkr;
      }
    }

    parsedRows.push({
      lineNumber,
      isoDate,
      inPeriod,
      direction,
      amountMinorPkr: parsedAmt.minorPkr,
      currency: 'PKR',
      channelTag,
      counterpartyTag,
      referenceCode: referenceClean,
      descriptionSanitized,
      dedupHash,
      isDuplicateInBatch,
      duplicateOfLineNumber: firstSeenLine,
    });
  }

  return ParseStatementOutputSchema.parse({
    toolName: 'parse_bank_easypaisa_statement',
    toolVersion: '1.0.0',
    modelCalls: 0,
    sourceFormat: input.sourceFormat,
    periodMonth: input.periodMonth,
    currency: 'PKR',
    accountLabel: input.accountLabel,
    parsedRows,
    malformedRows,
    summary: {
      totalDataLines,
      parsedCount: parsedRows.length,
      uniqueCount: parsedRows.length - duplicateInBatchCount,
      duplicateInBatchCount,
      outOfPeriodCount,
      malformedCount: malformedRows.length,
      totalCreditsMinorPkr,
      totalDebitsMinorPkr,
      netChangeMinorPkr: totalCreditsMinorPkr - totalDebitsMinorPkr,
    },
  });
}

export const parseStatementTool: SliceAToolDefinition<
  typeof ParseStatementInputSchema,
  ParseStatementOutput
> = {
  name: 'parse_bank_easypaisa_statement',
  description:
    'Deterministic zero-model typed tool that parses recurring Pakistani bank (Meezan, HBL) and wallet (Easypaisa, JazzCash) statements into exact minor-unit PKR integers, ISO dates, channel/counterparty tags, and SHA-256 deduplication hashes with zero LLM calls.',
  inputSchema: ParseStatementInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'reviewer:expert'],
  async execute(_ctx, input) {
    return parseBankEasypaisaStatement(input);
  },
};
