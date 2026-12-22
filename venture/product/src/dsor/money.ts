/**
 * Exact decimal money arithmetic using integer minor units (paisa = 1/100 PKR).
 * Zero IEEE-754 floating-point drift (DSoR DSOR-MONEY-07 rail).
 */

export interface ExactMoney {
  readonly minorUnits: bigint; // 100 minor units = 1.00 major unit
  readonly currency: string;
}

const DECIMAL_RE = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

export function parseExactMoney(
  input: string | number,
  currency: string,
): ExactMoney {
  const normalizedCurrency = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
    throw new Error(`Invalid ISO-4217 currency code: ${currency}`);
  }

  const raw = typeof input === 'number' ? input.toFixed(2) : input.trim();
  const match = raw.match(DECIMAL_RE);
  if (!match) {
    throw new Error(`Invalid exact decimal money amount: ${String(input)}`);
  }

  const negative = match[1] === '-';
  const majorStr = match[2] ?? '0';
  const fracRaw = match[3] ?? '';
  const fracStr = fracRaw.padEnd(2, '0');

  const major = BigInt(majorStr);
  const frac = BigInt(fracStr);
  const absMinor = major * 100n + frac;
  const minorUnits = negative ? -absMinor : absMinor;

  return {
    minorUnits,
    currency: normalizedCurrency,
  };
}

export function formatExactMinorUnits(minorUnits: bigint): string {
  const negative = minorUnits < 0n;
  const abs = negative ? -minorUnits : minorUnits;
  const major = abs / 100n;
  const frac = abs % 100n;
  return `${negative ? '-' : ''}${major.toString()}.${frac.toString().padStart(2, '0')}`;
}

export function formatPkrDisplay(minorUnits: bigint): string {
  const negative = minorUnits < 0n;
  const abs = negative ? -minorUnits : minorUnits;
  const major = Number(abs / 100n);
  const frac = abs % 100n;
  const majorFormatted = major.toLocaleString('en-US');
  if (frac === 0n) {
    return `${negative ? '-' : ''}PKR ${majorFormatted}`;
  }
  return `${negative ? '-' : ''}PKR ${majorFormatted}.${frac.toString().padStart(2, '0')}`;
}

export const PKR_MINOR_1000 = 100_000n; // Rs. 1,000.00 (KSoR Rule 07 per-item cap)
export const PKR_MINOR_5000 = 500_000n; // Rs. 5,000.00 (KSoR Rule 07 monthly cap)
export const PKR_MINOR_500 = 50_000n; // Rs. 500.00 (KSoR Rule 11 daily till cap)
export const PKR_MINOR_2000 = 200_000n; // Rs. 2,000.00 (KSoR Rule 11 monthly till cap)
export const PKR_MINOR_50000 = 5_000_000n; // Rs. 50,000.00 (KSoR Rule 10 materiality & approval cap)
