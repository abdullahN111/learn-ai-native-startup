/**
 * Exact calendar month-end date helper (`YYYY-MM` -> `YYYY-MM-DD`).
 *
 * Replaces hardcoded `${month}-30` strings across tools and MCP resources
 * so February (`2026-02-28`, leap `2028-02-29`) and 31-day months (`2026-12-31`)
 * always emit valid ISO-8601 dates.
 */

export function endOfMonthIsoDate(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error(`Invalid YYYY-MM month format: "${month}"`);
  }
  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  if (monthNum < 1 || monthNum > 12) {
    throw new Error(`Month out of range in "${month}"`);
  }
  return new Date(Date.UTC(year, monthNum, 0)).toISOString().slice(0, 10);
}
