export interface BankLine {
  date: string;
  description: string;
  amount: number;
}

export function parseCsvLine(line: string): BankLine | null {
  const parts = line.trim().split(",");
  if (parts.length < 3) {
    return null;
  }

  const date = parts[0]!.trim();
  const description = parts[1]!.trim();
  const amount = Number(parts[2]!.trim());

  if (!date || Number.isNaN(amount)) {
    return null;
  }

  return { date, description, amount };
}

export function totalByMonth(lines: BankLine[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const item of lines) {
    const month = item.date.slice(0, 7);
    totals[month] = (totals[month] ?? 0) + item.amount;
  }
  return totals;
}

export async function summarizeCsv(
  loadCsv: () => Promise<string>,
): Promise<Record<string, number>> {
  const raw = await loadCsv();
  const rows = raw.split(/\r?\n/).slice(1);
  const parsed = rows
    .map(parseCsvLine)
    .filter((row): row is BankLine => row !== null);
  return totalByMonth(parsed);
}
