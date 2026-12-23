/**
 * Edge Web Crypto HMAC-SHA256 Bank/Wallet Webhook Verification & First-Working-Day Cron Helper.
 *
 * Verifies signatures in <1 ms at the Worker edge before touching Neon or any DO.
 */

export async function computeHmacSha256Hex(
  rawBody: string,
  secret: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(rawBody),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): Promise<boolean> {
  const provided = signatureHeader?.trim().toLowerCase();
  if (!provided || !/^[0-9a-f]{64}$/.test(provided)) {
    return false;
  }
  const expected = await computeHmacSha256Hex(rawBody, secret);
  return constantTimeEqualHex(provided, expected);
}

/**
 * Returns true if `isoDate` (YYYY-MM-DD, UTC) is the first Monday-Friday working day of its month,
 * along with the previous close month (`YYYY-MM`) that should be closed.
 */
export function evaluateFirstWorkingDay(isoDate: string): {
  readonly isFirstWorkingDay: boolean;
  readonly targetCloseMonth: string;
} {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);

  let firstWorkingDayOfMonth = 1;
  for (let d = 1; d <= 7; d++) {
    const dow = new Date(Date.UTC(year, monthIndex, d)).getUTCDay();
    if (dow >= 1 && dow <= 5) {
      firstWorkingDayOfMonth = d;
      break;
    }
  }

  const prevYear = monthIndex === 0 ? year - 1 : year;
  const prevMonth = monthIndex === 0 ? 12 : monthIndex;
  const targetCloseMonth = `${String(prevYear).padStart(4, '0')}-${String(prevMonth).padStart(2, '0')}`;

  return {
    isFirstWorkingDay: day === firstWorkingDayOfMonth,
    targetCloseMonth,
  };
}
