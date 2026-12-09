import { Client } from "pg";

export interface Env {
  HYPERDRIVE: Hyperdrive;
}

export interface QueryRunner {
  query<T extends Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
}

const TENANT_ID = "demo-shop";

export async function countTenantRows(runner: QueryRunner): Promise<number> {
  await runner.query("BEGIN");
  try {
    await runner.query("SELECT set_config('app.tenant_id', $1, true)", [TENANT_ID]);
    const result = await runner.query<{ row_count: number }>(
      "SELECT COUNT(*)::int AS row_count FROM readiness_check_items",
    );
    await runner.query("COMMIT");
    const first = result.rows[0];
    if (!first || typeof first.row_count !== "number") {
      throw new Error("Unexpected query result");
    }
    return first.row_count;
  } catch (err) {
    await runner.query("ROLLBACK").catch(() => undefined);
    throw err;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== "/") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    const client = new Client({ connectionString: env.HYPERDRIVE.connectionString });
    try {
      await client.connect();
      const rowCount = await countTenantRows(client);
      return Response.json({
        ok: true,
        tenant: TENANT_ID,
        rowCount,
        source: "neon-via-hyperdrive",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Database query failed";
      return Response.json({ ok: false, error: message }, { status: 500 });
    } finally {
      await client.end().catch(() => undefined);
    }
  },
} satisfies ExportedHandler<Env>;
