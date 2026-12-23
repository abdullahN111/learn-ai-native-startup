/**
 * Public entry point for Ledger Desk's SSoR Case File & Outbox module (`src/ssor/`).
 */

import {
  createLedgerAdapter,
  DsorDoor,
  type AdapterKind,
} from '../dsor/index.js';
import { FakeSsorStore } from './adapters/fake.js';
import { NativeNeonSsorStore } from './adapters/native-neon.js';
import type { SsorStore } from './types.js';

export * from './types.js';
export { FakeSsorStore } from './adapters/fake.js';
export { NativeNeonSsorStore } from './adapters/native-neon.js';

async function resolveDatabaseUrl(): Promise<string | undefined> {
  try {
    const cfSpec = 'cloudflare:workers';
    const cfWorkers = (await import(/* @vite-ignore */ cfSpec)) as {
      env?: { DATABASE_URL?: string };
    };
    if (cfWorkers.env?.DATABASE_URL) {
      return cfWorkers.env.DATABASE_URL;
    }
  } catch {
    // Running in Node contract tests
  }
  if (typeof process !== 'undefined' && process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  if (typeof process !== 'undefined') {
    try {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const devVarsPath = path.resolve(process.cwd(), '.dev.vars');
      if (fs.existsSync(devVarsPath)) {
        const content = fs.readFileSync(devVarsPath, 'utf8');
        for (const rawLine of content.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line || line.startsWith('#')) continue;
          const eq = line.indexOf('=');
          if (eq === -1) continue;
          const key = line.slice(0, eq).trim();
          const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
          if (key === 'DATABASE_URL' && val) {
            return val;
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return undefined;
}

export function createSsorStore(
  kind: AdapterKind,
  options?: { databaseUrl?: string },
): SsorStore {
  if (kind === 'native-neon') {
    return new NativeNeonSsorStore(options?.databaseUrl);
  }
  return new FakeSsorStore();
}

/**
 * Contract & Forced RLS test harness used by test/contract/ssor-and-outbox-contract.test.ts.
 * Parameterized identically across both `fake` and `native-neon`.
 */
export async function createStep19ContractHarness(kind: AdapterKind) {
  const databaseUrl =
    kind === 'native-neon' ? await resolveDatabaseUrl() : undefined;
  const ssor = createSsorStore(kind, {
    ...(databaseUrl !== undefined ? { databaseUrl } : {}),
  });
  const ledgerAdapter = createLedgerAdapter(kind, {
    ...(databaseUrl !== undefined ? { databaseUrl } : {}),
  });
  const door = new DsorDoor(ledgerAdapter);

  return {
    adapterKind: kind,
    ensureMatter: ssor.ensureMatter.bind(ssor),
    appendCaseRecord: ssor.appendCaseRecord.bind(ssor),
    listCaseRecords: ssor.listCaseRecords.bind(ssor),
    listActiveCaseRecords: ssor.listActiveCaseRecords.bind(ssor),
    attemptTamperCaseRecord: ssor.attemptTamperCaseRecord.bind(ssor),
    writeMatterAndOutboxAtomically:
      ssor.writeMatterAndOutboxAtomically.bind(ssor),
    listOutboxEvents: ssor.listOutboxEvents.bind(ssor),
    consumeEventOnce: ssor.consumeEventOnce.bind(ssor),
    async measureDsorPostEntryTransactions(orgId: string) {
      const before = ledgerAdapter.getTransactionCount?.() ?? 0;
      const res = await door.executeCommand({
        verifiedCaller: {
          userId: 'usr_owner_alpha',
          orgId,
          claimedRole: 'owner',
        },
        operation: 'post_entry',
        idempotencyKey: `step19-batch-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        payload: {
          month: '2026-11',
          date: '2026-11-20',
          direction: 'out',
          amountPkr: '1850.00',
          currency: 'PKR',
          category: 'supplier_stock_packaging',
          supplier: 'SYNTH_BATCH_SUPPLIER',
          note: 'Step 19 single-tx Section 21 batching proof',
          ruleNumbers: [1, 7],
        },
      });
      const after = ledgerAdapter.getTransactionCount?.() ?? 0;
      return {
        outcome: res.outcome,
        transactionCount: after - before,
      };
    },
    async dispose() {
      await Promise.all([ssor.dispose(), ledgerAdapter.dispose()]);
    },
  };
}
