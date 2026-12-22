/**
 * Public entry point for the Ledger Desk DSoR Governed Door (`src/dsor/`).
 */

import { FakeLedgerAdapter } from './adapters/fake.js';
import { NativeNeonLedgerAdapter } from './adapters/native-neon.js';
import { DsorDoor } from './pipeline.js';
import type { AdapterKind, DsorCommand, LedgerPort } from './types.js';

export * from './types.js';
export * from './money.js';
export { DsorDoor } from './pipeline.js';
export { FakeLedgerAdapter } from './adapters/fake.js';
export { NativeNeonLedgerAdapter } from './adapters/native-neon.js';

export function createLedgerAdapter(
  kind: AdapterKind,
  options?: { databaseUrl?: string },
): LedgerPort {
  if (kind === 'native-neon') {
    return new NativeNeonLedgerAdapter(options?.databaseUrl);
  }
  return new FakeLedgerAdapter();
}

export function createDsorDoor(
  kind: AdapterKind,
  options?: { databaseUrl?: string },
): DsorDoor {
  return new DsorDoor(createLedgerAdapter(kind, options));
}

/**
 * Contract & cross-tenant test harness used by test/contract/dsor-contract.test.ts.
 * Parameterized identically across both `fake` and `native-neon`.
 */
export async function createDsorTestHarness(kind: AdapterKind) {
  let databaseUrl: string | undefined;
  if (kind === 'native-neon') {
    // Load DATABASE_URL strictly from Cloudflare Workers test env (.dev.vars) or process.env
    try {
      const cfWorkers = (await import('cloudflare:workers')) as {
        env?: { DATABASE_URL?: string };
      };
      databaseUrl = cfWorkers.env?.DATABASE_URL;
    } catch {
      databaseUrl = undefined;
    }
    if (!databaseUrl && typeof process !== 'undefined') {
      databaseUrl = process.env.DATABASE_URL;
    }
  }

  const adapter = createLedgerAdapter(kind, {
    ...(databaseUrl !== undefined ? { databaseUrl } : {}),
  });
  const door = new DsorDoor(adapter);

  // Use unique test-run suffix so repeated contract runs against persistent Neon dev branch
  // stay cleanly isolated from previous runs while still testing exact replay within each test.
  const runPrefix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    adapterKind: kind,
    executeCommand(cmd: DsorCommand) {
      return door.executeCommand({
        ...cmd,
        idempotencyKey: `${runPrefix}:${cmd.idempotencyKey}`,
      });
    },
    async listAuditDecisions(orgId: string) {
      const all = await adapter.listAuditDecisions(orgId);
      return all.filter((d) => d.idempotencyKey.startsWith(`${runPrefix}:`));
    },
    async listIntents(orgId: string) {
      const all = await adapter.listIntents(orgId);
      return all
        .filter((i) => i.idempotencyKey.startsWith(`${runPrefix}:`))
        .map((i) => ({
          ...i,
          idempotencyKey: i.idempotencyKey.slice(runPrefix.length + 1),
        }));
    },
    async listEntries(orgId: string) {
      const all = await adapter.listEntries(orgId);
      return all.filter((e) => e.idempotencyKey.startsWith(`${runPrefix}:`));
    },
    attemptTamperAuditRow(
      orgId: string,
      decisionId: string,
      mode: 'update' | 'delete',
    ) {
      return adapter.attemptTamperAuditRow(orgId, decisionId, mode);
    },
    getCompanyAdapterKind(orgId: string) {
      return adapter.getCompanyAdapterKind(orgId);
    },
    dispose() {
      return adapter.dispose();
    },
  };
}
