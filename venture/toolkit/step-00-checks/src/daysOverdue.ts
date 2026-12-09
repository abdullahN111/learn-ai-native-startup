const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parseUtcMidnight(value: string): number {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    throw new Error("Invalid date");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(`${value}T00:00:00Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Invalid date");
  }

  return date.getTime();
}

export function daysOverdue(dueDate: string, today: string): number {
  const dueUtc = parseUtcMidnight(dueDate);
  const todayUtc = parseUtcMidnight(today);

  if (todayUtc <= dueUtc) {
    return 0;
  }

  return (todayUtc - dueUtc) / MS_PER_DAY;
}
