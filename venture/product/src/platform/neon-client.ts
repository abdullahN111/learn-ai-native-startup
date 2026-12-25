/**
 * Shared Neon Postgres helper for Step 29+ adapters (DEBT-10 non-regression bridge).
 * Reuses `resolvePgSsl()` so remote hosts always enforce TLS and loopback CI
 * containers (`127.0.0.1`/`localhost` + `sslmode=disable`) work cleanly without
 * duplicating pg.Pool setup across adapters.
 */

import { Pool, type PoolClient } from 'pg';
import { resolvePgSsl } from '../dsor/pg-ssl.js';

export function normalizeNeonConnectionString(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

export function createSharedNeonPool(connectionString: string, max = 3): Pool {
  const normalized = normalizeNeonConnectionString(connectionString);
  return new Pool({
    connectionString: normalized,
    ssl: resolvePgSsl(normalized),
    max,
  });
}

export async function withTenantRlsTransaction<T>(
  pool: Pool,
  orgId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE ledger_desk_app');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      orgId,
    ]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
