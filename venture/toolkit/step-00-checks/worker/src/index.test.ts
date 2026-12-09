import { describe, it, expect } from "vitest";
import { countTenantRows, type QueryRunner } from "./index";

describe("countTenantRows", () => {
  it("sets app.tenant_id inside a transaction and returns the row count", async () => {
    const executed: string[] = [];
    const runner: QueryRunner = {
      async query<T extends Record<string, unknown>>(sql: string) {
        executed.push(sql);
        if (sql.includes("COUNT(*)")) {
          return { rows: [{ row_count: 3 } as unknown as T] };
        }
        return { rows: [] };
      },
    };

    const count = await countTenantRows(runner);
    expect(count).toBe(3);
    expect(executed[0]).toBe("BEGIN");
    expect(executed[1]).toContain("set_config('app.tenant_id'");
    expect(executed[2]).toContain("COUNT(*)");
    expect(executed[3]).toBe("COMMIT");
  });

  it("rolls back and rethrows on database error without fake fallback data", async () => {
    const executed: string[] = [];
    const runner: QueryRunner = {
      async query(sql: string) {
        executed.push(sql);
        if (sql.includes("COUNT(*)")) {
          throw new Error("connection failed");
        }
        return { rows: [] };
      },
    };

    await expect(countTenantRows(runner)).rejects.toThrow("connection failed");
    expect(executed.at(-1)).toBe("ROLLBACK");
  });
});
