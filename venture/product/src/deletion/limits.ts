/**
 * Shared Pure-TypeScript Deletion Boundary Definitions (`src/deletion/limits.ts`).
 *
 * Kept free of `cloudflare:workers` imports so both the Cloudflare Worker runtime
 * (`src/deletion/index.ts`) and Node 24 CLI scripts (`scripts/delete-conversation.ts`,
 * `scripts/delete-company.ts`) share the exact same single source of truth.
 */

export interface StoreDeletionVerification {
  readonly store: string;
  readonly beforeCount: number;
  readonly deletedCount: number;
  readonly afterCount: number;
  readonly status: 'deleted' | 'erased_personal_only' | 'verified_empty';
}

export interface NotDeletedBoundary {
  readonly store: string;
  readonly reason: string;
}

export const HONEST_NON_DELETABLE_LIMITS: readonly NotDeletedBoundary[] = [
  {
    store: 'WhatsApp / Meta Cloud API Platform',
    reason:
      'Meta retains copies of WhatsApp messages and media on its servers and customer handsets under Meta platform terms; Ledger Desk unlinks the phone number and deletes our own records.',
  },
  {
    store: 'AI Host Apps (Claude / ChatGPT MCP Chat History)',
    reason:
      'Chat transcripts inside Claude or ChatGPT belong to the customer account with Anthropic or OpenAI and cannot be deleted via Ledger Desk.',
  },
  {
    store: 'Cloudflare Workers Stdout / Tail Logs & Workflows Completed History',
    reason:
      'Platform logs and completed Cloudflare Workflow metadata expire on Cloudflare retention windows and cannot be selectively purged per customer (mitigated by strict metadata-only logging with zero PII/amounts).',
  },
  {
    store: 'Cloudflare AI Gateway & Paid-Tier Model Provider Transient Safety Logs',
    reason:
      'Paid-Tier providers do not train on customer data, but may hold short-term abuse/safety logs (e.g., 30 days) outside Ledger Desk deletion APIs; AI Gateway payload logs require Cloudflare API purge when live gateway logging is enabled.',
  },
  {
    store: 'Append-Only Anonymized SSoR & DSoR Statutory Audit History',
    reason:
      'Personal content is erased and proved by an appended erasure record, while anonymized decision/matter IDs and statutory accounting totals are kept for 6 years (draft policy citing Pakistan Income Tax Ordinance 2001 s.174 pending ACCA/lawyer confirmation).',
  },
];
