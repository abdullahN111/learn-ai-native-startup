/**
 * Reusable Per-Key / Per-Tenant Fixed-Minute Rate Limiter (`src/api/rate-limiter.ts`).
 *
 * Step 29 Public API requirement & DEBT-15 non-regression bridge:
 * - Stored in DO SQLite (`_rate_limit_windows`), prunes stale windows automatically
 *   so metadata never grows unbounded (DEBT-11 hygiene).
 * - Returns standard Retry-After + X-RateLimit-* values for HTTP 429 responses.
 */

export interface RateLimitCheckResult {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
  readonly resetEpochSeconds: number;
}

export class SqliteMinuteRateLimiter {
  readonly #sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.#sql = sql;
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS _rate_limit_windows (
        bucket_key TEXT NOT NULL,
        window_minute INTEGER NOT NULL,
        request_count INTEGER NOT NULL,
        PRIMARY KEY (bucket_key, window_minute)
      );
    `);
  }

  consume(
    bucketKey: string,
    limitPerMinute: number,
    nowMs = Date.now(),
  ): RateLimitCheckResult {
    const safeLimit = Math.max(1, Math.min(120, Math.floor(limitPerMinute)));
    const windowMinute = Math.floor(nowMs / 60_000);
    const resetEpochSeconds = (windowMinute + 1) * 60;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetEpochSeconds * 1000 - nowMs) / 1000),
    );

    // Prune windows older than 2 minutes to keep table tiny
    this.#sql.exec(
      `DELETE FROM _rate_limit_windows WHERE window_minute < ?`,
      windowMinute - 2,
    );

    const existing = this.#sql
      .exec<{ request_count: number }>(
        `SELECT request_count FROM _rate_limit_windows WHERE bucket_key = ? AND window_minute = ?`,
        bucketKey,
        windowMinute,
      )
      .toArray()[0];

    const currentCount = Number(existing?.request_count ?? 0);
    if (currentCount >= safeLimit) {
      return {
        allowed: false,
        limit: safeLimit,
        remaining: 0,
        retryAfterSeconds,
        resetEpochSeconds,
      };
    }

    const nextCount = currentCount + 1;
    if (existing) {
      this.#sql.exec(
        `UPDATE _rate_limit_windows SET request_count = ? WHERE bucket_key = ? AND window_minute = ?`,
        nextCount,
        bucketKey,
        windowMinute,
      );
    } else {
      this.#sql.exec(
        `INSERT INTO _rate_limit_windows (bucket_key, window_minute, request_count) VALUES (?, ?, ?)`,
        bucketKey,
        windowMinute,
        nextCount,
      );
    }

    return {
      allowed: true,
      limit: safeLimit,
      remaining: Math.max(0, safeLimit - nextCount),
      retryAfterSeconds,
      resetEpochSeconds,
    };
  }
}

export function attachRateLimitHeaders(
  response: Response,
  rate: RateLimitCheckResult,
): Response {
  const headers = new Headers(response.headers);
  headers.set('x-ratelimit-limit', String(rate.limit));
  headers.set('x-ratelimit-remaining', String(rate.remaining));
  headers.set('x-ratelimit-reset', String(rate.resetEpochSeconds));
  if (!rate.allowed) {
    headers.set('retry-after', String(rate.retryAfterSeconds));
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
