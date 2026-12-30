/**
 * Step 43: SSoR -> KSoR Draft Proposal Stager (`venture/product/src/learning/ksor-drafts.ts`).
 *
 * Founder Decision 4:
 * - Recurring ways of working observed across SSoR `matters` / `case_records` may be proposed
 *   ONLY as de-identified `status: draft` KSoR proposals stored in `memory_candidates`
 *   (`candidate_kind = 'ksor_draft'`) and exported as Markdown to `venture/product/docs/ksor-drafts/`.
 * - `venture/ksor/` stays untouched so `npm run ksor:check` remains cleanly `20 / 20` admitted
 *   (`0` drafts admitted).
 * - The worker NEVER approves its own procedure (`approvedBy: null`, `admittedToKsor: false`);
 *   only `human:expert` review, approval, and `ksor build` can ever admit a rule.
 */

import type { KsorDraftProposal } from './types.js';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const ORG_ID_RE = /\borg_[a-z0-9_-]{4,}\b/i;
/** Phase 3 Q3 guard: blocks tenant-specific supplier/vendor codes (e.g. VIAL_DIST_02, PACKAGING_VENDOR_01) & shop rupee amounts. */
const TENANT_SUPPLIER_CODE_RE = /\b[A-Z]{2,}(?:_[A-Z0-9]{2,}){1,}\b/;
const SHOP_RUPEE_AMOUNT_RE = /(?:PKR|Rs\.?)\s*[\d,]+(?:\.\d+)?\b/i;

export interface ProposeKsorDraftParams {
  readonly proposalSlug: string;
  readonly title: string;
  readonly procedureSummary: string;
  readonly sourceMatterIds: readonly string[];
  readonly proposedByWorker: string;
  readonly proposedDateIso?: string | undefined;
}

/**
 * Generates a de-identified `status: draft` KSoR proposal from recurring SSoR matter evidence.
 * Mechanically enforces zero PII, zero tenant/org identifiers, >= 2 source matters, and
 * `approvedBy: null` / `admittedToKsor: false`.
 */
export function proposeKsorDraftFromSsorMatters(
  params: ProposeKsorDraftParams,
): KsorDraftProposal {
  const slug = params.proposalSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) {
    throw new Error('proposalSlug must contain at least one alphanumeric character.');
  }

  const uniqueMatters = Array.from(
    new Set(params.sourceMatterIds.map((m) => m.trim()).filter(Boolean)),
  );
  if (uniqueMatters.length < 2) {
    throw new Error(
      `KSoR draft proposal "${slug}" requires >= 2 recurring SSoR source matter IDs; got ${uniqueMatters.length}.`,
    );
  }

  const combined = `${params.title}\n${params.procedureSummary}`;
  if (
    EMAIL_RE.test(combined) ||
    PHONE_RE.test(combined) ||
    CNIC_RE.test(combined)
  ) {
    throw new Error(
      `Refused KSoR draft "${slug}": contains raw PII. Only de-identified procedures may be staged.`,
    );
  }
  if (ORG_ID_RE.test(combined)) {
    throw new Error(
      `Refused KSoR draft "${slug}": contains tenant org_id. Cross-company KSoR drafts must be strictly de-identified.`,
    );
  }
  const supplierMatch = combined.match(TENANT_SUPPLIER_CODE_RE);
  if (supplierMatch) {
    throw new Error(
      `Refused KSoR draft "${slug}": contains tenant-specific supplier/vendor code "${supplierMatch[0]}". Cross-company KSoR drafts must strip all vendor identifiers.`,
    );
  }
  const amountMatch = combined.match(SHOP_RUPEE_AMOUNT_RE);
  if (amountMatch) {
    throw new Error(
      `Refused KSoR draft "${slug}": contains shop-specific rupee amount "${amountMatch[0]}". Cross-company KSoR drafts must state general procedures, not shop-specific figures.`,
    );
  }

  const proposalId = `ksor_draft_${slug.slice(0, 32)}`;
  const dateStr = (params.proposedDateIso ?? '2026-12-30').slice(0, 10);
  const exportRelativePath = `venture/product/docs/ksor-drafts/${slug}.md`;

  const markdown = [
    '---',
    `title: "${params.title.replace(/"/g, '\\"')}"`,
    'status: draft',
    'audience: internal_expert_review_only',
    `proposed_by: "${params.proposedByWorker}"`,
    `proposed_date: "${dateStr}"`,
    'approved_by: null',
    'admitted_to_ksor: false',
    'source_matters:',
    ...uniqueMatters.map((m) => `  - "${m}"`),
    '---',
    '',
    `# DRAFT KSoR Proposal: ${params.title}`,
    '',
    '> **UNAPPROVED DRAFT — NOT ADMITTED TO `venture/ksor/`.**  ',
    '> Observed recurring procedure staged from anonymized SSoR case files (`matters`/`case_records`).  ',
    '> Workers NEVER approve their own procedures. Only a qualified `human:expert` (ACCA reviewer) may review, edit, approve, move into `venture/ksor/knowledge/rules/`, and run `ksor build`.',
    '',
    '## Proposed Procedure (De-Identified)',
    '',
    params.procedureSummary.trim(),
    '',
    '## SSoR Evidence Cited (Anonymized Matter IDs)',
    '',
    ...uniqueMatters.map((m) => `- \`${m}\``),
    '',
    '## Admission Checklist (Human Expert Only)',
    '',
    '- [ ] Reviewed and verified against Ledger Desk cash-basis scope and KSoR Rules 01–20 by `human:expert` (ACCA)',
    '- [ ] Confirmed zero customer-identifying details or tenant-specific pricing/contacts',
    '- [ ] Explicitly approved and admitted via `venture/ksor/` + `ksor build`',
    '',
  ].join('\n');

  return {
    proposalId,
    proposalSlug: slug,
    title: params.title.trim(),
    status: 'draft',
    approvedBy: null,
    admittedToKsor: false,
    proposedByWorker: params.proposedByWorker,
    sourceMatterIds: uniqueMatters,
    exportRelativePath,
    markdown,
  };
}
