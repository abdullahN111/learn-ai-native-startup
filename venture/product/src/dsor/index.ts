/**
 * Public entry point for the Ledger Desk DSoR Governed Door (`src/dsor/`).
 */

import { FakeLedgerAdapter } from './adapters/fake.js';
import { NativeNeonLedgerAdapter } from './adapters/native-neon.js';
import { QboLedgerAdapter } from './adapters/qbo.js';
import { DsorDoor } from './pipeline.js';
import type { AdapterKind, DsorCommand, LedgerPort } from './types.js';

export * from './types.js';
export * from './money.js';
export * from './import-records.js';
export { DsorDoor } from './pipeline.js';
export { FakeLedgerAdapter } from './adapters/fake.js';
export { NativeNeonLedgerAdapter } from './adapters/native-neon.js';
export {
  QboLedgerAdapter,
  QBO_CONNECTOR_CAPABILITIES,
  DeterministicQboSandboxTransport,
  createQboSandboxTestHarness,
} from './adapters/qbo.js';
export * from './adapters/qbo-tokens.js';
export * from './adapters/mirror.js';

export function createLedgerAdapter(
  kind: AdapterKind,
  options?: { databaseUrl?: string; qboMasterSecret?: string },
): LedgerPort {
  if (kind === 'native-neon') {
    return new NativeNeonLedgerAdapter(options?.databaseUrl);
  }
  if (kind === 'qbo') {
    return new QboLedgerAdapter({ masterSecret: options?.qboMasterSecret });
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
    // Load DATABASE_URL strictly from Cloudflare Workers env, process.env, or git-ignored .dev.vars
    try {
      const cfSpec = 'cloudflare:workers';
      const cfWorkers = (await import(/* @vite-ignore */ cfSpec)) as {
        env?: { DATABASE_URL?: string };
      };
      databaseUrl = cfWorkers.env?.DATABASE_URL;
    } catch {
      databaseUrl = undefined;
    }
    if (!databaseUrl && typeof process !== 'undefined') {
      databaseUrl = process.env.DATABASE_URL;
    }
    if (!databaseUrl && typeof process !== 'undefined') {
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
              databaseUrl = val;
              break;
            }
          }
        }
      } catch {
        // Ignore in non-Node runtimes
      }
    }
  }

  const adapter = createLedgerAdapter(kind, {
    ...(databaseUrl !== undefined ? { databaseUrl } : {}),
  });
  if (adapter instanceof QboLedgerAdapter) {
    await adapter.registerCompany({
      orgId: 'org_synth_alpha',
      realmId: 'realm_synth_qbo_alpha_contract',
      accessToken: 'synth_qbo_access_alpha_contract',
      refreshToken: 'synth_qbo_refresh_alpha_contract',
      expiresAt: '2027-06-01T00:00:00.000Z',
      members: [
        { userId: 'usr_owner_alpha', role: 'owner' },
        { userId: 'usr_staff_alpha', role: 'staff' },
        { userId: 'usr_acca_alpha', role: 'reviewer:expert' },
      ],
    });
    await adapter.registerCompany({
      orgId: 'org_synth_beta',
      realmId: 'realm_synth_qbo_beta_contract',
      accessToken: 'synth_qbo_access_beta_contract',
      refreshToken: 'synth_qbo_refresh_beta_contract',
      expiresAt: '2027-06-01T00:00:00.000Z',
      members: [
        { userId: 'usr_owner_beta', role: 'owner' },
        { userId: 'usr_acca_beta', role: 'reviewer:expert' },
      ],
    });
  }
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
