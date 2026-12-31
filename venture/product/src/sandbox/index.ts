/**
 * Step 47: Self-Serve Sandbox Tenant & Nightly Deterministic Reset (`src/sandbox/index.ts`).
 *
 * Provides `org_ledger_desk_sandbox` ("Synthetic Demo Fragrance House"):
 * - 100% made-up multi-channel fragrance shop dataset (`5` entries, `2` open Suspense questions,
 *   zero real people, zero real customer data, `$0.00` live LLM calls).
 * - Resets nightly via Cron `0 4 * * *` (and admin reset endpoint) back to the exact clean seed,
 *   strictly refusing to touch any `customer` or `internal` organization (`SANDBOX_ONLY_RESET`).
 * - Runs behind the exact same Forced-RLS + per-company DO tenant walls as every paying customer.
 */

import { z } from 'zod';

export const SANDBOX_TENANT_ORG_ID = 'org_ledger_desk_sandbox' as const;
export const SANDBOX_RESET_CRON_EXPRESSION = '0 4 * * *' as const;
export const SANDBOX_ACTIVE_PERIOD = '2026-12' as const;
export const SANDBOX_COMPANY_NAME = 'Synthetic Demo Fragrance House' as const;

export const SANDBOX_DEMO_DOMAIN = 'sandbox.ledgerdesk.test' as const;
export const SANDBOX_DEMO_OWNER_EMAIL = ['owner.demo', SANDBOX_DEMO_DOMAIN].join(
  '@',
);
export const SANDBOX_DEMO_VIEWER_EMAIL = [
  'viewer.demo',
  SANDBOX_DEMO_DOMAIN,
].join('@');

export const SandboxSessionRequestSchema = z
  .object({
    role: z.enum(['owner', 'viewer']).default('owner'),
  })
  .strict();

export const AdminSandboxResetRequestSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    triggeredBy: z.string().trim().min(1).max(128).default('admin:manual'),
  })
  .strict();

export interface SandboxSeedEntry {
  readonly entryId: string;
  readonly date: string;
  readonly direction: 'in' | 'out';
  readonly amountMinor: number;
  readonly amountPkr: string;
  readonly currency: 'PKR';
  readonly category: string;
  readonly supplier: string;
  readonly status: 'posted' | 'suspense';
  readonly suspenseFlag?: string;
  readonly note: string;
  readonly idempotencyKey: string;
}

export interface SandboxSeedDataset {
  readonly orgId: typeof SANDBOX_TENANT_ORG_ID;
  readonly companyName: typeof SANDBOX_COMPANY_NAME;
  readonly syntheticOnly: true;
  readonly resetSchedule: typeof SANDBOX_RESET_CRON_EXPRESSION;
  readonly periodMonth: typeof SANDBOX_ACTIVE_PERIOD;
  readonly demoAccounts: ReadonlyArray<{
    readonly email: string;
    readonly name: string;
    readonly role: 'owner' | 'viewer';
  }>;
  readonly entries: ReadonlyArray<SandboxSeedEntry>;
}

export function buildSandboxSeedDataset(): SandboxSeedDataset {
  return {
    orgId: SANDBOX_TENANT_ORG_ID,
    companyName: SANDBOX_COMPANY_NAME,
    syntheticOnly: true,
    resetSchedule: SANDBOX_RESET_CRON_EXPRESSION,
    periodMonth: SANDBOX_ACTIVE_PERIOD,
    demoAccounts: [
      {
        email: SANDBOX_DEMO_OWNER_EMAIL,
        name: 'Sandbox Demo Owner',
        role: 'owner',
      },
      {
        email: SANDBOX_DEMO_VIEWER_EMAIL,
        name: 'Sandbox Demo Viewer',
        role: 'viewer',
      },
    ],
    entries: [
      {
        entryId: 'SBX-01',
        date: '2026-12-03',
        direction: 'in',
        amountMinor: 48_500_000,
        amountPkr: '485000.00',
        currency: 'PKR',
        category: 'online_transfer',
        supplier: 'Synthetic Retail Counter & Raast',
        status: 'posted',
        note: 'Synthetic monthly counter cash and Easypaisa sales summary',
        idempotencyKey: 'sbx-seed-2026-12-01',
      },
      {
        entryId: 'SBX-02',
        date: '2026-12-05',
        direction: 'out',
        amountMinor: 11_250_000,
        amountPkr: '112500.00',
        currency: 'PKR',
        category: 'supplier_stock_packaging',
        supplier: 'Synthetic Bottle Supply Co',
        status: 'posted',
        note: 'Synthetic glass bottles and atomizer packaging batch',
        idempotencyKey: 'sbx-seed-2026-12-02',
      },
      {
        entryId: 'SBX-03',
        date: '2026-12-08',
        direction: 'out',
        amountMinor: 4_800_000,
        amountPkr: '48000.00',
        currency: 'PKR',
        category: 'cash_wages',
        supplier: 'Synthetic Counter Staff Payroll',
        status: 'posted',
        note: 'Synthetic counter staff monthly cash wages (owner/reviewer only)',
        idempotencyKey: 'sbx-seed-2026-12-03',
      },
      {
        entryId: 'SBX-04',
        date: '2026-12-11',
        direction: 'out',
        amountMinor: 1_450_000,
        amountPkr: '14500.00',
        currency: 'PKR',
        category: 'suspense',
        supplier: 'Synthetic Unmatched Transfer',
        status: 'suspense',
        suspenseFlag: 'unclassified_suspense',
        note: 'Unmatched Easypaisa transfer awaiting owner clarification',
        idempotencyKey: 'sbx-seed-2026-12-04',
      },
      {
        entryId: 'SBX-05',
        date: '2026-12-15',
        direction: 'out',
        amountMinor: 320_000,
        amountPkr: '3200.00',
        currency: 'PKR',
        category: 'suspense',
        supplier: 'Synthetic Counter Cash Outflow',
        status: 'suspense',
        suspenseFlag: 'receipt_missing',
        note: 'Cash outflow over PKR 1,000 missing receipt photo',
        idempotencyKey: 'sbx-seed-2026-12-05',
      },
    ],
  };
}

export function assertSandboxResetAllowed(
  orgId: string,
):
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: string; readonly reason: string } {
  if (orgId.trim() !== SANDBOX_TENANT_ORG_ID) {
    return {
      allowed: false,
      code: 'SANDBOX_ONLY_RESET',
      reason: `Forbidden: sandbox reset is strictly restricted to "${SANDBOX_TENANT_ORG_ID}" and refused for "${orgId}".`,
    };
  }
  return { allowed: true };
}
