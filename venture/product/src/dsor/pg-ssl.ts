/**
 * Safe Postgres connection URL & TLS helper for Neon and ephemeral CI Postgres.
 *
 * Security invariant (Step 24 & Step 28):
 * - Every remote host (Neon dev/staging/prod, Hyperdrive, any non-loopback host)
 *   ALWAYS enforces strict TLS (`ssl: true`, never `rejectUnauthorized: false`).
 * - Disables TLS (`ssl: false`) ONLY when the target host is loopback (`127.0.0.1`
 *   or `localhost`) AND the connection string explicitly specifies `sslmode=disable`
 *   (used strictly for GitHub Actions' ephemeral `postgres:16` CI service container).
 */

export function normalizePgConnectionString(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

export function resolvePgSsl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const isLoopback =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1';
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (isLoopback && sslMode === 'disable') {
      return false;
    }
  } catch {
    // Fail closed to strict TLS if URL parsing fails
  }
  return true;
}
