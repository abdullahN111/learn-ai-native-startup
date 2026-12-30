import type { FlowId, FlowPolicy } from './types.js';

/**
 * Founder-locked placeholder mapping retention TTL (`14 days`, matching `ReviewDraftDO`
 * in `venture/docs/privacy-notice.md` §5 and `venture/product/docs/personal-data-flows.md` §2).
 */
export const PLACEHOLDER_RETENTION_DAYS = 14;
export const PLACEHOLDER_RETENTION_MS =
  PLACEHOLDER_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/**
 * Founder-locked policy table mirroring `venture/product/docs/personal-data-flows.md`.
 * Every `action`, `operatingPoint`, and `failClosedAction` here is enforced strictly in code
 * by `src/privacy/index.ts`.
 */
export const FLOW_POLICIES: Readonly<Record<FlowId, FlowPolicy>> = {
  'FLOW-01': {
    flowId: 'FLOW-01',
    name: 'Categorizer model call (Paid Tier via AI Gateway)',
    action: 'mask',
    operatingPoint: 'precise',
    useFixedFormatRules: true,
    failClosedAction: 'hold_in_suspense',
    reason:
      'KSoR classification does not need raw phones, CNICs, account numbers, or full person names.',
  },
  'FLOW-02': {
    flowId: 'FLOW-02',
    name: 'Categorizer model call (Workers AI open-weight via AI Gateway)',
    action: 'refuse',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'route_to_paid_masked_or_hold',
    reason:
      'Workers AI restricted strictly to public & synthetic evals until post-freeze live trial & scale.',
  },
  'FLOW-03': {
    flowId: 'FLOW-03',
    name: 'Monthly Close draft model call (Paid Tier via AI Gateway)',
    action: 'mask_and_restore',
    operatingPoint: 'precise',
    useFixedFormatRules: true,
    failClosedAction: 'hold_close_draft',
    reason:
      'Close commentary stays masked for the model; real payee is restored strictly from Neon/DSoR DB in code.',
  },
  'FLOW-04': {
    flowId: 'FLOW-04',
    name: 'Owner Q&A model call (Paid Tier via AI Gateway)',
    action: 'mask_and_restore',
    operatingPoint: 'balanced',
    useFixedFormatRules: true,
    failClosedAction: 'return_unavailable',
    reason:
      'Protects staff/supplier PII on the wire while letting the owner read real names restored from our DB.',
  },
  'FLOW-05': {
    flowId: 'FLOW-05',
    name: 'Structured operational logs & OpenTelemetry traces',
    action: 'mask',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'drop_body_metadata_only',
    reason: 'Cloudflare logs cannot be selectively deleted per customer.',
  },
  'FLOW-06': {
    flowId: 'FLOW-06',
    name: 'Cloudflare AI Gateway request/response logs',
    action: 'mask',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'refuse_unmasked_prompt',
    reason:
      'Prevents raw personal data from persisting in AI Gateway payload logs outside Neon.',
  },
  'FLOW-07': {
    flowId: 'FLOW-07',
    name: 'Cloudflare Queue (EVENTS_QUEUE) & signed outbound webhooks',
    action: 'refuse',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'reject_payload',
    reason:
      'Webhooks are strictly metadata-only and cannot be erased after external delivery.',
  },
  'FLOW-08': {
    flowId: 'FLOW-08',
    name: 'WhatsApp Business Cloud API webhook intake & replies',
    action: 'pass',
    operatingPoint: 'balanced',
    useFixedFormatRules: false,
    failClosedAction: 'enforce_intake_guards',
    reason:
      'Intake must store real receipt in R2 and real payee in Neon DSoR; downstream model calls mask via FLOW-01/03/04.',
  },
  'FLOW-09': {
    flowId: 'FLOW-09',
    name: 'Per-company bank / wallet feed webhook',
    action: 'pass',
    operatingPoint: 'balanced',
    useFixedFormatRules: false,
    failClosedAction: 'enforce_intake_guards',
    reason:
      'Verified financial events write real counterparty/wallet records to Neon DSoR for tie-out; narrations mask before FLOW-01.',
  },
  'FLOW-10': {
    flowId: 'FLOW-10',
    name: 'Customer HTTP & Public API intake',
    action: 'pass',
    operatingPoint: 'balanced',
    useFixedFormatRules: false,
    failClosedAction: 'enforce_intake_guards',
    reason:
      'System-of-record intake writes real company books/receipts to Neon + R2; downstream model calls mask.',
  },
  'FLOW-11': {
    flowId: 'FLOW-11',
    name: 'Remote MCP connector & MCP App screens',
    action: 'mask',
    operatingPoint: 'precise',
    useFixedFormatRules: true,
    failClosedAction: 'redact_and_drop_sensitive',
    reason:
      'Tool responses enter the customer Claude/ChatGPT chat history where Ledger Desk cannot delete them later (founder tightened to precise on 2026-12-27: identical 85.0% recall with 90.7% precision and 0/18 shop-name FPs).',
  },
  'FLOW-12': {
    flowId: 'FLOW-12',
    name: 'Eval sets & red-team suites',
    action: 'refuse',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'block_commit_ci',
    reason: 'Public/synthetic data only — zero real customer/pilot PII allowed in Git/CI.',
  },
  'FLOW-13': {
    flowId: 'FLOW-13',
    name: 'Search index (Step 32 pgvector + bge-m3)',
    action: 'mask',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'refuse_indexing',
    reason:
      'Shop policy docs might inadvertently include staff names, phones, emails, or accounts before embedding on Workers AI.',
  },
  'FLOW-14': {
    flowId: 'FLOW-14',
    name: 'Worker memory (PlatformControlDO & Step 43 Neon pgvector memory)',
    action: 'mask',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'refuse_memory_write',
    reason:
      'Persists across months, embeds into pgvector, and injects into future prompts; Step 43 extracts de-identified lessons only.',
  },
  'FLOW-15': {
    flowId: 'FLOW-15',
    name: 'Worker experience record (Step 43 Neon experience & Dream input)',
    action: 'mask',
    operatingPoint: 'broad',
    useFixedFormatRules: true,
    failClosedAction: 'refuse_experience_write',
    reason:
      'Stored per finished assignment and read weekly by DreamWorkflow; raw personal spans must never persist in experience or candidate lessons.',
  },
};
