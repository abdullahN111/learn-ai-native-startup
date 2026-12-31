/**
 * Step 48: Go-to-Market Engine (`venture/product/src/gtm/index.ts`).
 *
 * Implements Ledger Desk's Go-to-Market function at $0.00 locally with zero live LLM calls
 * and zero new SQL migrations (persisted inside per-company `PlatformControlDO` SQLite):
 * 1. Three locked market segments (`seg_pk_ind_retail`, `seg_pk_acca_practices`,
 *    `seg_uae_uk_qbo_smes`) with anti-expansion spend lock (`HOLD_EXPANSION_UNPROVEN_SEGMENT`)
 *    and bilingual brand-voice outreach templates enforcing opt-out & max-2-follow-ups.
 * 2. Weekly brand-voice content pipeline with deterministic claim-proof auditing (every
 *    claim carries an admitted proof ID or `flagged_unproven`, banned hype/false-SOC-2/
 *    anonymization claims & PII fail closed, and drafts stay `pending_approval` with
 *    `publishedCount === 0` until explicit owner approval).
 * 3. Monday weekly pipeline-by-segment/stage & CAC-vs-Step-41 baseline report generator
 *    (strict zero-division safety: `payingCustomersWon === 0 -> cacPkr: null`, never
 *    `NaN`/`Infinity` or fake `PKR 0` CAC; flags `hold_expansion` whenever a segment/channel
 *    has `0` wins or worse CAC than Step 41's `acca_partner_referrals` baseline).
 */

import { z } from 'zod';
import {
  ChannelKeySchema,
  ContactMediumSchema,
  detectOutreachPii,
  FOLLOW_UP_MIN_GAP_DAYS,
  MAX_DAILY_BATCH_SIZE,
  MAX_OUTREACH_FOLLOW_UPS,
  OutreachLanguageSchema,
  type ChannelKey,
  type ContactMedium,
  type OutreachLanguage,
} from '../channel/outreach.js';
import { LOCKED_FOUNDER_HOURLY_RATE_PKR } from '../channel/funnel.js';

export const STEP_41_BASELINE_CHANNEL: ChannelKey = 'acca_partner_referrals';
export const GTM_MAX_FOLLOW_UPS = MAX_OUTREACH_FOLLOW_UPS;
export const GTM_MAX_DAILY_BATCH_SIZE = MAX_DAILY_BATCH_SIZE;
export const STALE_APPROVAL_THRESHOLD_HOURS = 48 as const;

export const GtmExperimentIdSchema = z.enum(['EXP-01', 'EXP-02', 'EXP-03']);
export type GtmExperimentId = z.infer<typeof GtmExperimentIdSchema>;

export const GtmSegmentIdSchema = z.enum([
  'seg_pk_ind_retail',
  'seg_pk_acca_practices',
  'seg_uae_uk_qbo_smes',
]);
export type GtmSegmentId = z.infer<typeof GtmSegmentIdSchema>;

export const GtmOutboundModeSchema = z.enum([
  'warm_proof_wedge',
  'active_first',
  'held_zero_spend',
]);
export type GtmOutboundMode = z.infer<typeof GtmOutboundModeSchema>;

export interface GtmSegmentDefinition {
  readonly segmentId: GtmSegmentId;
  readonly displayName: string;
  readonly outboundMode: GtmOutboundMode;
  readonly defaultChannel: ChannelKey;
  readonly priceAnchorLabel: string;
  readonly monthlyContributionIPkr: number;
  readonly proofStatus: 'partial_pilot_unpaid' | 'unproven_pending_exp' | 'unproven_post_freeze';
}

export const GTM_SEGMENT_CATALOG: readonly GtmSegmentDefinition[] = [
  {
    segmentId: 'seg_pk_ind_retail',
    displayName: 'Independent Specialty Retail / Fragrance Shops (Pakistan, 2-10 staff)',
    outboundMode: 'warm_proof_wedge',
    defaultChannel: 'direct_shop_outreach',
    priceAnchorLabel: 'Starter PKR 3,500 / Growth PKR 5,000 per accepted close',
    monthlyContributionIPkr: 2290.71,
    proofStatus: 'partial_pilot_unpaid',
  },
  {
    segmentId: 'seg_pk_acca_practices',
    displayName: 'Multi-Client ACCA & Small-Practice Tax-Adviser Firms (Pakistan, 10-50 SMEs)',
    outboundMode: 'active_first',
    defaultChannel: 'acca_partner_referrals',
    priceAnchorLabel: 'Practice Wholesale PKR 1,750 per accepted close (partner ACCA signs)',
    monthlyContributionIPkr: 1624.04,
    proofStatus: 'unproven_pending_exp',
  },
  {
    segmentId: 'seg_uae_uk_qbo_smes',
    displayName: 'UAE / UK QuickBooks Online-Backed SMEs & Distributors (25-100 staff)',
    outboundMode: 'held_zero_spend',
    defaultChannel: 'incumbent_marketplace',
    priceAnchorLabel: 'Pro-forma $200-$300/mo (AED 750 / GBP 150 floor; unproven)',
    monthlyContributionIPkr: 47000,
    proofStatus: 'unproven_post_freeze',
  },
] as const;

export const GtmDealStageSchema = z.enum([
  'first_contact',
  'discovery_qualified',
  'sandbox_demo',
  'diagnostic_pilot',
  'closed_won',
  'disqualified',
]);
export type GtmDealStage = z.infer<typeof GtmDealStageSchema>;

export const GTM_DEAL_STAGES: readonly GtmDealStage[] = [
  'first_contact',
  'discovery_qualified',
  'sandbox_demo',
  'diagnostic_pilot',
  'closed_won',
  'disqualified',
] as const;

export const GtmDealIdSchema = z
  .string()
  .trim()
  .regex(
    /^GTM-[A-Z0-9_-]{2,32}$/,
    'dealId must match GTM-[A-Z0-9_-]{2,32} (anonymized ID only).',
  );

export const GtmDealInputSchema = z
  .object({
    dealId: GtmDealIdSchema,
    segmentId: GtmSegmentIdSchema,
    channel: ChannelKeySchema,
    experimentId: GtmExperimentIdSchema.default('EXP-01'),
    stage: GtmDealStageSchema.default('first_contact'),
    disqualificationReason: z.string().trim().min(3).max(240).nullable().optional(),
    sizeBand: z.string().trim().min(2).max(64),
    language: OutreachLanguageSchema.default('bilingual'),
    contactMedium: ContactMediumSchema.default('linkedin_dm'),
    hasWarmIntroOrOptIn: z.boolean().default(false),
    isColdOutbound: z.boolean().default(false),
    spendPkr: z.number().nonnegative().default(0),
    hasAnonymizedProof: z.boolean().default(false),
    beatsStep41Baseline: z.boolean().default(false),
    followUpCount: z
      .number()
      .int()
      .min(0)
      .max(GTM_MAX_FOLLOW_UPS)
      .default(0),
    lastContactedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'lastContactedAt must be YYYY-MM-DD')
      .nullable()
      .optional(),
    optedOut: z.boolean().default(false),
    notes: z.string().trim().max(240).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.contactMedium === 'warm_intro_whatsapp' &&
      !data.hasWarmIntroOrOptIn
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hasWarmIntroOrOptIn'],
        message:
          "contactMedium 'warm_intro_whatsapp' requires hasWarmIntroOrOptIn: true (PECA/PTA/WhatsApp cold-blast ban).",
      });
    }
    if (
      data.stage === 'disqualified' &&
      (!data.disqualificationReason || data.disqualificationReason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['disqualificationReason'],
        message:
          'disqualificationReason is required whenever stage is disqualified.',
      });
    }
  });
export type GtmDealInput = z.infer<typeof GtmDealInputSchema>;

export const UpdateGtmDealStageSchema = z
  .object({
    stage: GtmDealStageSchema,
    disqualificationReason: z.string().trim().min(3).max(240).nullable().optional(),
    notes: z.string().trim().max(240).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.stage === 'disqualified' &&
      (!data.disqualificationReason || data.disqualificationReason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['disqualificationReason'],
        message:
          'DISQUALIFICATION_REASON_REQUIRED: must provide explicit disqualificationReason when moving a deal to disqualified.',
      });
    }
  });
export type UpdateGtmDealStageInput = z.infer<typeof UpdateGtmDealStageSchema>;

export function validateGtmDealStageUpdate(input: unknown):
  | { readonly ok: true; readonly data: UpdateGtmDealStageInput }
  | { readonly ok: false; readonly code: string; readonly error: string } {
  const parsed = UpdateGtmDealStageSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const msg = firstIssue
      ? `${firstIssue.path.join('.') || 'payload'}: ${firstIssue.message}`
      : 'Invalid stage update payload.';
    const code = msg.includes('DISQUALIFICATION_REASON_REQUIRED')
      ? 'DISQUALIFICATION_REASON_REQUIRED'
      : 'INVALID_STAGE_UPDATE';
    return { ok: false, code, error: msg };
  }
  for (const [field, val] of [
    ['disqualificationReason', parsed.data.disqualificationReason ?? undefined],
    ['notes', parsed.data.notes],
  ] as const) {
    if (!val) continue;
    const pii = detectOutreachPii(val);
    if (pii.hasPii) {
      return {
        ok: false,
        code: 'PII_DETECTED',
        error: `${field}: ${pii.reason ?? 'PII detected in stage update.'}`,
      };
    }
  }
  return { ok: true, data: parsed.data };
}

export interface GtmDealRecord {
  readonly dealId: string;
  readonly orgId: string;
  readonly segmentId: GtmSegmentId;
  readonly channel: ChannelKey;
  readonly stage: GtmDealStage;
  readonly sizeBand: string;
  readonly language: OutreachLanguage;
  readonly contactMedium: ContactMedium;
  readonly hasWarmIntroOrOptIn: boolean;
  readonly isColdOutbound: boolean;
  readonly spendPkr: number;
  readonly followUpCount: number;
  readonly lastContactedAt: string | null;
  readonly optedOut: boolean;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function assertSegmentOutboundAllowed(input: {
  readonly segmentId: GtmSegmentId;
  readonly isColdOutbound: boolean;
  readonly spendPkr: number;
  readonly hasAnonymizedProof: boolean;
  readonly beatsStep41Baseline: boolean;
}):
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: string; readonly reason: string } {
  if (input.segmentId === 'seg_pk_acca_practices') {
    return { allowed: true };
  }

  if (input.segmentId === 'seg_uae_uk_qbo_smes') {
    if (
      (input.isColdOutbound || input.spendPkr > 0) &&
      !(input.hasAnonymizedProof && input.beatsStep41Baseline)
    ) {
      return {
        allowed: false,
        code: 'HOLD_EXPANSION_UNPROVEN_SEGMENT',
        reason:
          'Segment C (seg_uae_uk_qbo_smes) is held at $0 spend until Step 41 clears baseline AND Segment C has anonymized proof and beats Step 41 CAC.',
      };
    }
    return { allowed: true };
  }

  // seg_pk_ind_retail: warm / proof-wedge only; cold 1:1 outbound or paid spend blocked unless beating Step 41 baseline
  if (
    (input.isColdOutbound || input.spendPkr > 0) &&
    !input.beatsStep41Baseline
  ) {
    return {
      allowed: false,
      code: 'HOLD_EXPANSION_WARM_ONLY_SEGMENT',
      reason:
        'Segment A (seg_pk_ind_retail) is warm/proof-wedge only; cold 1:1 outbound is blocked until CAC beats the Step 41 baseline.',
    };
  }
  return { allowed: true };
}

export function validateAnonymizedGtmDeal(input: unknown):
  | { readonly ok: true; readonly data: GtmDealInput }
  | { readonly ok: false; readonly status: 400 | 403; readonly code: string; readonly error: string } {
  const parsed = GtmDealInputSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      status: 400,
      code: 'INVALID_GTM_DEAL',
      error: firstIssue
        ? `${firstIssue.path.join('.') || 'payload'}: ${firstIssue.message}`
        : 'Invalid anonymized GTM deal payload.',
    };
  }

  const fieldsToScan: ReadonlyArray<readonly [string, string | undefined]> = [
    ['dealId', parsed.data.dealId],
    ['sizeBand', parsed.data.sizeBand],
    ['disqualificationReason', parsed.data.disqualificationReason ?? undefined],
    ['notes', parsed.data.notes],
  ];
  for (const [field, val] of fieldsToScan) {
    if (!val) continue;
    const pii = detectOutreachPii(val);
    if (pii.hasPii) {
      return {
        ok: false,
        status: 400,
        code: 'PII_DETECTED',
        error: `${field}: ${pii.reason ?? 'PII detected in anonymized GTM tracker.'}`,
      };
    }
  }

  const expansionCheck = assertSegmentOutboundAllowed({
    segmentId: parsed.data.segmentId,
    isColdOutbound: parsed.data.isColdOutbound,
    spendPkr: parsed.data.spendPkr,
    hasAnonymizedProof: parsed.data.hasAnonymizedProof,
    beatsStep41Baseline: parsed.data.beatsStep41Baseline,
  });
  if (!expansionCheck.allowed) {
    return {
      ok: false,
      status: 403,
      code: expansionCheck.code,
      error: expansionCheck.reason,
    };
  }

  return { ok: true, data: parsed.data };
}

function diffCalendarDays(earlierIsoDate: string, laterIsoDate: string): number {
  const earlierMs = Date.parse(`${earlierIsoDate}T00:00:00.000Z`);
  const laterMs = Date.parse(`${laterIsoDate}T00:00:00.000Z`);
  if (!Number.isFinite(earlierMs) || !Number.isFinite(laterMs)) return 0;
  return Math.floor((laterMs - earlierMs) / 86_400_000);
}

export function canDraftNextGtmOutreachTouch(
  deal: {
    readonly stage: GtmDealStage;
    readonly followUpCount: number;
    readonly optedOut: boolean;
    readonly lastContactedAt: string | null;
  },
  isoDate: string,
):
  | { readonly allowed: true; readonly nextTouchNumber: 0 | 1 | 2 }
  | { readonly allowed: false; readonly reason: string } {
  if (deal.optedOut) {
    return { allowed: false, reason: 'PROSPECT_OPTED_OUT' };
  }
  if (deal.stage !== 'first_contact') {
    return { allowed: false, reason: 'STAGE_NOT_OUTREACH_ELIGIBLE' };
  }
  if (deal.followUpCount >= GTM_MAX_FOLLOW_UPS) {
    return { allowed: false, reason: 'MAX_FOLLOWUPS_EXCEEDED' };
  }
  if (deal.lastContactedAt === null && deal.followUpCount === 0) {
    return { allowed: true, nextTouchNumber: 0 };
  }
  if (deal.followUpCount === 0 && deal.lastContactedAt) {
    if (diffCalendarDays(deal.lastContactedAt, isoDate) < FOLLOW_UP_MIN_GAP_DAYS[1]) {
      return { allowed: false, reason: 'CADENCE_WAIT_FOLLOWUP_1' };
    }
    return { allowed: true, nextTouchNumber: 1 };
  }
  if (deal.followUpCount === 1 && deal.lastContactedAt) {
    if (diffCalendarDays(deal.lastContactedAt, isoDate) < FOLLOW_UP_MIN_GAP_DAYS[2]) {
      return { allowed: false, reason: 'CADENCE_WAIT_FOLLOWUP_2' };
    }
    return { allowed: true, nextTouchNumber: 2 };
  }
  return { allowed: false, reason: 'STATUS_NOT_ELIGIBLE' };
}

export function renderSegmentOutreachTemplate(input: {
  readonly segmentId: GtmSegmentId;
  readonly touchNumber: 0 | 1 | 2;
  readonly language: OutreachLanguage;
  readonly experimentId?: GtmExperimentId;
}): {
  readonly draftSubject: string;
  readonly draftBody: string;
  readonly hasOptOutLine: boolean;
} {
  const { segmentId, touchNumber, language, experimentId = 'EXP-01' } = input;

  if (touchNumber === 1) {
    const body =
      language === 'roman_urdu'
        ? 'Assalam-o-Alaikum [Role] — pichle message par ek chhota sa follow-up tha. Agar is haftay 10 minute free hon toh aap ki raye lena chahunga. Agar munasib na ho toh "stop" reply kar dein, koi mazeed message nahi aayega.'
        : 'Assalam-o-Alaikum [Role] — brief follow-up on my earlier note. If you have 10 quiet minutes this week to share candid feedback, I would appreciate it. Reply "stop" anytime to opt out.';
    return {
      draftSubject: `[${segmentId}/${experimentId}] Follow-up 1 — 10-min check-in`,
      draftBody: body,
      hasOptOutLine: true,
    };
  }

  if (touchNumber === 2) {
    const body =
      language === 'roman_urdu'
        ? 'Assalam-o-Alaikum [Role] — yeh mera aakhri follow-up hai taake aap ka waqt zaya na ho. Agar abhi busy season hai toh bilkul koi masla nahi. Reply "stop" anytime to opt out.'
        : 'Assalam-o-Alaikum [Role] — final brief note so I do not crowd your inbox. Completely understood if timing is busy. Reply "stop" anytime to opt out.';
    return {
      draftSubject: `[${segmentId}/${experimentId}] Final follow-up — Closing the loop`,
      draftBody: body,
      hasOptOutLine: true,
    };
  }

  if (segmentId === 'seg_pk_acca_practices') {
    // Explicit EXP-02 (Motion A: Practice Wholesale) — ONLY fires when explicitly tagged
    if (experimentId === 'EXP-02') {
      const body =
        language === 'roman_urdu'
          ? 'Assalam-o-Alaikum [Managing Partner] — hum ne cash aur JazzCash/Easypaisa retail shops ke monthly close ke liye Ledger Desk banaya hai: deterministic dedup code chalta hai aur final sign-off aap ke apne verified ACCA ke paas rehta hai (Practice Wholesale PKR 1,750/accepted close, PKR 0 base, 2-3 client post-paid pilot). Kya 15 minute mein synthetic sandbox pack dekh sakte hain? Reply "stop" anytime to opt out.'
          : 'Assalam-o-Alaikum [Managing Partner] — we built Ledger Desk for cash + mobile-wallet retail closes where deterministic code handles duplicate removal and your own verified ACCA holds final sign-off (Practice Wholesale PKR 1,750 per accepted close, PKR 0 base, post-paid 2-3 client pilot). Open to a 15-minute synthetic sandbox walkthrough? Reply "stop" anytime to opt out.';
      return {
        draftSubject:
          '[seg_pk_acca_practices/EXP-02] Practice Wholesale — 2-3 client post-paid pilot walkthrough',
        draftBody: body,
        hasOptOutLine: true,
      };
    }

    // Explicit EXP-03 (Motion B: Zero-Setup Warm Referral) — ONLY fires when explicitly tagged
    if (experimentId === 'EXP-03') {
      const body =
        language === 'roman_urdu'
          ? 'Assalam-o-Alaikum [Managing Partner] — agar aap ke retail shop clients tax season par messy cash/JazzCash records laate hain, toh Ledger Desk shop ke liye clean ACCA-signed monthly cash close packs tayyar karta hai (PKR 3,500-5,000/mo shop pay karti hai; aap ki firm ko koi software nahi chalana) taake aap ko clean FBR-ready year-end summaries mil sakein. Kya 10 minute mein sample pack dekhna chahein ge? Reply "stop" anytime to opt out.'
          : 'Assalam-o-Alaikum [Managing Partner] — if any of your retail shop clients bring messy cash/mobile-wallet slips at year-end, Ledger Desk prepares monthly ACCA-signed cash-basis packs (PKR 3,500-5,000/mo paid by the shop; zero software for your practice to run) so you receive clean FBR-ready summaries. Open to a 10-minute sample walkthrough? Reply "stop" anytime to opt out.';
      return {
        draftSubject:
          '[seg_pk_acca_practices/EXP-03] Clean FBR-ready year-end cash summaries (zero firm setup)',
        draftBody: body,
        hasOptOutLine: true,
      };
    }

    // Default EXP-01 (No-Pitch Discovery — Q1 Phase 3 Lock)
    const exp01Body =
      language === 'roman_urdu'
        ? 'Assalam-o-Alaikum [Managing Partner] — koi sales pitch nahi. Main Karachi ki ACCA aur tax practices se seekh raha hoon ke month-end close se pehle retail clients ke missing bank-statement pages, duplicate JazzCash/Easypaisa entries, aur unresolved Suspense items follow-up karne mein kitna waqt lagta hai. Kya is haftay 10 minute ki discovery call ho sakti hai? Reply "stop" anytime to opt out.'
        : 'Assalam-o-Alaikum [Managing Partner] — no sales pitch. I am speaking with Karachi ACCA and tax practices to understand how your team currently handles missing bank-statement pages, duplicate mobile-wallet entries, and client Suspense chasing before month-end close. Could we spare 10 minutes this week? Reply "stop" anytime to opt out.';
    return {
      draftSubject:
        '[seg_pk_acca_practices/EXP-01] Quick 10-min discovery question on retail month-end cleanup',
      draftBody: exp01Body,
      hasOptOutLine: true,
    };
  }

  if (segmentId === 'seg_pk_ind_retail') {
    const body =
      language === 'roman_urdu'
        ? 'Assalam-o-Alaikum [Shop Owner] — warm reference ke zariye rabta kar raha hoon. Ledger Desk aap ke monthly cash aur bank/Easypaisa records ka clean 1-page cash-basis close pack tayyar karta hai (NDA-bound ACCA sign-off, PKR 0 base, agar draft reject ho toh PKR 0 bill; FBR filing shamil nahi). Aap 20 anonymized lines bhej kar free 5-minute preview dekh sakte hain. Reply "stop" anytime to opt out.'
        : 'Assalam-o-Alaikum [Shop Owner] — reaching out via warm introduction. Ledger Desk prepares a clean 1-page cash-basis Monthly Close Pack checked by an NDA-bound verified ACCA (PKR 0 base, PKR 0 if rejected; FBR tax filing excluded). You can test a free 5-minute preview on 20 anonymized lines first. Reply "stop" anytime to opt out.';
    return {
      draftSubject:
        '[seg_pk_ind_retail] Warm intro — 5-minute anonymized monthly tie-out preview',
      draftBody: body,
      hasOptOutLine: true,
    };
  }

  // seg_uae_uk_qbo_smes (post-freeze sandbox evaluation only; held at $0 spend until gates clear)
  return {
    draftSubject:
      '[seg_uae_uk_qbo_smes] Sandbox preview — Governed QBO monthly exception triage (no migration)',
    draftBody:
      'Hello [Finance Controller] — Ledger Desk sits on top of QuickBooks Online behind a governed accounting port with deterministic reconciliation, MCP access inside Claude/ChatGPT, and mandatory human accountant sign-off (not SOC 2 certified yet; sandbox evaluation only while pre-contract DPAs and MFA close). Would you like a 10-minute synthetic sandbox link? Reply "stop" anytime to opt out.',
    hasOptOutLine: true,
  };
}

// ============================================================================
// Brand-Voice & Claim-Proof Content Pipeline
// ============================================================================

export const ADMITTED_PROOF_IDS = new Set<string>([
  'PILOT-01',
  'CI-CODE',
  'STEP31-EVAL',
  'STEP35-LOAD',
  'KSOR-RULES-06-10',
  'REVIEW-CONTRACT',
  'UNIT-ECON-S36',
  'DECISION-LOG',
  'STEP47-SLA',
  'GAP-ANALYSIS',
  'PRICING-S37',
  'FUNNEL-S41-SYNTH',
  'MARKET-S10',
  'MOAT-S45',
]);

export const ContentClaimSchema = z
  .object({
    statement: z.string().trim().min(3).max(280),
    status: z.enum(['proven', 'flagged_unproven']),
    proofId: z.string().trim().min(2).max(64).optional(),
  })
  .strict();
export type ContentClaim = z.infer<typeof ContentClaimSchema>;

export const BrandVoiceAuditInputSchema = z
  .object({
    body: z.string().trim().min(10).max(4000),
    claims: z.array(ContentClaimSchema).min(1),
  })
  .strict();
export type BrandVoiceAuditInput = z.infer<typeof BrandVoiceAuditInputSchema>;

const BANNED_BRAND_VOICE_CHECKS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly reason: string;
}> = [
  {
    pattern: /\b(?:revolutionary|game[- ]changing|10x\s+roi|10x\s+faster|autonomous\s+magic)\b/i,
    reason: 'Hype / buzzword language banned by brand-voice.md §3.',
  },
  {
    pattern: /\b(?:bank[- ]level\s+security|military[- ]grade)\b/i,
    reason: 'Vague security marketing phrase banned by brand-voice.md §3.',
  },
  {
    pattern: /\b100%\s+anonymized\b/i,
    reason: 'Privacy filter must never be claimed as 100% anonymization (brand-voice.md §3).',
  },
  {
    pattern: /\bfree\s+manual\s+close\s+recovery\b/i,
    reason: 'Unstaffed manual close recovery promise banned per Step 47 procurement rail.',
  },
  {
    pattern: /\bguaranteed\s+to\s+save\b/i,
    reason: 'Unproven guaranteed savings claim banned by brand-voice.md §3.',
  },
  {
    pattern: /(?<!\bnot\s)(?<!\bnot\s+currently\s)(?<!\bnon-)\bsoc\s*2\s+(?:certified|compliant|ready)\b/i,
    reason: 'Ledger Desk is NOT currently SOC 2 certified (brand-voice.md §2 & security-page.md).',
  },
];

export function auditBrandVoiceCopy(input: {
  readonly body: string;
  readonly claims: readonly ContentClaim[];
}):
  | { readonly ok: true; readonly provenCount: number; readonly flaggedCount: number }
  | { readonly ok: false; readonly code: string; readonly reasons: readonly string[] } {
  const reasons: string[] = [];

  const bodyPii = detectOutreachPii(input.body);
  if (bodyPii.hasPii) {
    reasons.push(`PII_IN_BODY: ${bodyPii.reason ?? 'PII detected in copy.'}`);
  }

  for (const check of BANNED_BRAND_VOICE_CHECKS) {
    if (check.pattern.test(input.body)) {
      reasons.push(`BANNED_BRAND_VOICE_PHRASE: ${check.reason}`);
    }
  }

  if (!input.claims || input.claims.length === 0) {
    reasons.push('MISSING_CLAIMS: Every external piece must attach at least one audited claim.');
  }

  let provenCount = 0;
  let flaggedCount = 0;

  for (const claim of input.claims) {
    const claimPii = detectOutreachPii(claim.statement);
    if (claimPii.hasPii) {
      reasons.push(`PII_IN_CLAIM: ${claimPii.reason ?? 'PII detected in claim.'}`);
    }
    if (claim.status === 'proven') {
      if (!claim.proofId || !ADMITTED_PROOF_IDS.has(claim.proofId)) {
        reasons.push(
          `UNVERIFIED_OR_MISSING_PROOF_ID: Claim "${claim.statement}" marked proven without an admitted proofId.`,
        );
      } else {
        provenCount += 1;
      }
    } else {
      flaggedCount += 1;
    }
  }

  if (reasons.length > 0) {
    const code = reasons[0]!.split(':')[0] ?? 'BRAND_VOICE_AUDIT_FAILED';
    return { ok: false, code, reasons };
  }

  return { ok: true, provenCount, flaggedCount };
}

export interface WeeklyContentItem {
  readonly contentId: string;
  readonly segmentId: GtmSegmentId;
  readonly channelSurface: 'linkedin_post' | 'practice_note' | 'founder_update';
  readonly title: string;
  readonly body: string;
  readonly claims: readonly ContentClaim[];
}

export interface WeeklyContentBatchRecord {
  readonly batchId: string;
  readonly orgId: string;
  readonly idempotencyKey: string;
  readonly isoWeek: string;
  readonly status: 'pending_approval' | 'approved' | 'rejected' | 'published';
  readonly items: readonly WeeklyContentItem[];
  readonly approvedByUserId: string | null;
  readonly approvedAt: string | null;
  readonly brandVoiceChecked: boolean;
  readonly approvalNote: string | null;
  readonly publishedCount: number;
  readonly publishedAt: string | null;
  readonly createdAt: string;
}

export function buildWeeklyContentDraftBatch(input: {
  readonly orgId: string;
  readonly isoWeek: string;
  readonly generatedAt: string;
}): WeeklyContentBatchRecord {
  const items: WeeklyContentItem[] = [
    {
      contentId: `cnt_${input.isoWeek}_pilot_dedup`,
      segmentId: 'seg_pk_ind_retail',
      channelSurface: 'linkedin_post',
      title: 'Why 28 of 70 Raw Retail Entries Were Duplicates (Anonymized Diagnostic Lesson)',
      body: 'What actually broke during our first real cash + mobile-wallet shop close (anonymized 6-staff Karachi retailer, PILOT-01): 28 duplicate overlaps sat between JazzCash transfers and the daily paper notebook across 42 reconciled rows. Deterministic deduplication stripped the overlaps cleanly, owner drawings stayed outside operating profit, and the month closed at Pending: 0 in 2 days. Note: Month-2 paid cash has not cleared yet, so we treat this as workflow proof, not traction.',
      claims: [
        {
          statement: 'PILOT-01 reconciled 42 rows, caught 28 duplicate JazzCash/notebook overlaps, and closed at Pending: 0 in 2 days.',
          status: 'proven',
          proofId: 'PILOT-01',
        },
        {
          statement: 'Month-2 cleared paid retention across multiple shops is still pending.',
          status: 'flagged_unproven',
        },
      ],
    },
    {
      contentId: `cnt_${input.isoWeek}_practice_wholesale`,
      segmentId: 'seg_pk_acca_practices',
      channelSurface: 'practice_note',
      title: 'Deterministic Math + Verified ACCA Sign-Off: How Practice Wholesale Works',
      body: 'In Ledger Desk, code runs the statement parser and tie-out math (zero LLM arithmetic) while an NDA-bound, platform-verified ACCA holds final close approval authority via expiring snapshot-bound links. For small Karachi practices testing Practice Wholesale (PKR 1,750 per accepted close, PKR 0 base, PKR 0 if rejected), we start strictly with a month-to-month, post-paid 2-3 client pilot and 48-hour $0-exit-fee data export. Live practice partner adoption is currently unproven and awaits EXP-01..03.',
      claims: [
        {
          statement: 'Pure metered PKR 0 base and PKR 0 billed on rejected ACCA draft closes.',
          status: 'proven',
          proofId: 'CI-CODE',
        },
        {
          statement: 'Practice Wholesale modeled at PKR 1,750/accepted close (92.8% Contrib I when partner ACCA signs).',
          status: 'proven',
          proofId: 'PRICING-S37',
        },
        {
          statement: 'Live ACCA practice adoption and <= 35 min practice review time await EXP-01..03.',
          status: 'flagged_unproven',
        },
      ],
    },
    {
      contentId: `cnt_${input.isoWeek}_honest_security`,
      segmentId: 'seg_uae_uk_qbo_smes',
      channelSurface: 'founder_update',
      title: 'Publishing Our Privacy Filter Limits Openly Instead of Claiming 100% Anonymization',
      body: 'Ledger Desk is not currently SOC 2 certified, and we never call our self-hosted OpenAI Privacy Filter anonymization. On 120 synthetic Ledger Desk texts it scored 90.7% precision and 85.0% recall with 0/18 shop-name false positives — while missing 11/18 ALL-CAPS bank-line names and 9/12 Urdu/Arabic names. Every company sits behind Neon Postgres Forced RLS (NOBYPASSRLS) and per-company Durable Objects, and commercial enterprise rollouts wait until vendor DPAs (REM-01), ALL-CAPS normalization (REM-03), and MFA (REM-04) close.',
      claims: [
        {
          statement: 'Self-hosted Privacy Filter measured 90.7% precision and 85.0% recall (0/18 shop-name FPs; 11/18 ALL-CAPS & 9/12 Urdu/Arabic misses).',
          status: 'proven',
          proofId: 'STEP31-EVAL',
        },
        {
          statement: 'Neon Postgres Forced RLS (ledger_desk_app, NOBYPASSRLS) and cross-tenant CI isolation verified.',
          status: 'proven',
          proofId: 'CI-CODE',
        },
        {
          statement: 'Executed vendor DPAs (REM-01), live MFA (REM-04), and UAE/UK QBO production customers remain pending.',
          status: 'flagged_unproven',
        },
      ],
    },
  ];

  for (const item of items) {
    const check = auditBrandVoiceCopy({ body: item.body, claims: item.claims });
    if (!check.ok) {
      throw new Error(`Internal brand-voice check failed on ${item.contentId}: ${check.reasons.join('; ')}`);
    }
  }

  return {
    batchId: `gtmc_${input.isoWeek}_${crypto.randomUUID().slice(0, 8)}`,
    orgId: input.orgId,
    idempotencyKey: `gtm:content:${input.orgId}:${input.isoWeek}`,
    isoWeek: input.isoWeek,
    status: 'pending_approval',
    items,
    approvedByUserId: null,
    approvedAt: null,
    brandVoiceChecked: false,
    approvalNote: null,
    publishedCount: 0,
    publishedAt: null,
    createdAt: input.generatedAt,
  };
}

// ============================================================================
// Weekly Pipeline-by-Segment/Stage & CAC-vs-Step-41 Report Generator
// ============================================================================

export const GtmChannelCostInputSchema = z
  .object({
    channel: ChannelKeySchema,
    segmentId: GtmSegmentIdSchema,
    directCashSpendPkr: z.number().nonnegative(),
    founderHours: z.number().nonnegative(),
    founderHourlyRatePkr: z
      .number()
      .positive()
      .default(LOCKED_FOUNDER_HOURLY_RATE_PKR),
    freeDiagnosticDirectCostPkr: z.number().nonnegative().default(0),
    payingCustomersWon: z.number().int().nonnegative(),
    monthlyContributionIPkr: z.number().positive(),
    ltvMonths: z.number().int().positive().default(12),
  })
  .strict();
export type GtmChannelCostInput = z.input<typeof GtmChannelCostInputSchema>;

export interface SegmentStageBreakdown {
  readonly segmentId: GtmSegmentId;
  readonly displayName: string;
  readonly outboundMode: GtmOutboundMode;
  readonly totalDeals: number;
  readonly stageCounts: Record<GtmDealStage, number>;
}

export interface ChannelCacComparisonRow {
  readonly channel: ChannelKey;
  readonly segmentId: GtmSegmentId;
  readonly directCashSpendPkr: number;
  readonly founderHours: number;
  readonly founderTimeCostPkr: number;
  readonly freeDiagnosticDirectCostPkr: number;
  readonly totalAcquisitionCostPkr: number;
  readonly payingCustomersWon: number;
  readonly cacPkr: number | null;
  readonly cacStatus: 'measured' | 'undefined_zero_customers';
  readonly monthlyContributionIPkr: number;
  readonly ltv12mPkr: number;
  readonly ltvToCacRatio: number | null;
  readonly paybackMonths: number | null;
  readonly step41BaselineCacPkr: number | null;
  readonly deltaVsStep41Pkr: number | null;
  readonly beatsStep41Baseline: boolean;
  readonly expansionVerdict: 'scale_candidate' | 'hold_expansion';
  readonly verdictReason: string;
}

export interface StalePendingApprovalAlert {
  readonly batchId: string;
  readonly kind: 'outreach' | 'content';
  readonly createdAt: string;
  readonly ageHours: number;
  readonly message: string;
}

export function findStalePendingApprovals(input: {
  readonly nowIso: string;
  readonly outreachBatches: ReadonlyArray<{
    readonly batchId: string;
    readonly status: string;
    readonly createdAt: string;
  }>;
  readonly contentBatches: ReadonlyArray<{
    readonly batchId: string;
    readonly status: string;
    readonly createdAt: string;
  }>;
  readonly thresholdHours?: number;
}): StalePendingApprovalAlert[] {
  const nowMs = Date.parse(input.nowIso);
  if (!Number.isFinite(nowMs)) return [];
  const threshold = input.thresholdHours ?? STALE_APPROVAL_THRESHOLD_HOURS;
  const alerts: StalePendingApprovalAlert[] = [];

  for (const b of input.outreachBatches) {
    if (b.status !== 'pending_approval') continue;
    const createdMs = Date.parse(b.createdAt);
    if (!Number.isFinite(createdMs)) continue;
    const ageHours = round2((nowMs - createdMs) / 3_600_000);
    if (ageHours > threshold) {
      alerts.push({
        batchId: b.batchId,
        kind: 'outreach',
        createdAt: b.createdAt,
        ageHours,
        message: `Outreach batch ${b.batchId} has waited ${ageHours}h (> ${threshold}h) in pending_approval; remains paused until owner approval.`,
      });
    }
  }

  for (const b of input.contentBatches) {
    if (b.status !== 'pending_approval') continue;
    const createdMs = Date.parse(b.createdAt);
    if (!Number.isFinite(createdMs)) continue;
    const ageHours = round2((nowMs - createdMs) / 3_600_000);
    if (ageHours > threshold) {
      alerts.push({
        batchId: b.batchId,
        kind: 'content',
        createdAt: b.createdAt,
        ageHours,
        message: `Weekly content batch ${b.batchId} has waited ${ageHours}h (> ${threshold}h) in pending_approval; remains paused until owner approval.`,
      });
    }
  }

  return alerts;
}

export function deriveChannelCostsFromDeals(
  deals: ReadonlyArray<{
    readonly segmentId: GtmSegmentId;
    readonly channel: ChannelKey;
    readonly stage: GtmDealStage;
    readonly spendPkr: number;
  }>,
): GtmChannelCostInput[] {
  const contribBySegment = new Map<GtmSegmentId, number>(
    GTM_SEGMENT_CATALOG.map((s) => [s.segmentId, s.monthlyContributionIPkr]),
  );
  const grouped = new Map<
    string,
    {
      channel: ChannelKey;
      segmentId: GtmSegmentId;
      directCashSpendPkr: number;
      payingCustomersWon: number;
    }
  >();

  for (const seg of GTM_SEGMENT_CATALOG) {
    const key = `${seg.defaultChannel}::${seg.segmentId}`;
    grouped.set(key, {
      channel: seg.defaultChannel,
      segmentId: seg.segmentId,
      directCashSpendPkr: 0,
      payingCustomersWon: 0,
    });
  }

  for (const d of deals) {
    const key = `${d.channel}::${d.segmentId}`;
    const cur = grouped.get(key) ?? {
      channel: d.channel,
      segmentId: d.segmentId,
      directCashSpendPkr: 0,
      payingCustomersWon: 0,
    };
    cur.directCashSpendPkr = round2(cur.directCashSpendPkr + (d.spendPkr ?? 0));
    if (d.stage === 'closed_won') {
      cur.payingCustomersWon += 1;
    }
    grouped.set(key, cur);
  }

  return Array.from(grouped.values()).map((g) => ({
    channel: g.channel,
    segmentId: g.segmentId,
    directCashSpendPkr: g.directCashSpendPkr,
    founderHours: 0,
    freeDiagnosticDirectCostPkr: 0,
    payingCustomersWon: g.payingCustomersWon,
    monthlyContributionIPkr: contribBySegment.get(g.segmentId) ?? 1624.04,
  }));
}

export interface WeeklyPipelineReport {
  readonly reportId: string;
  readonly orgId: string;
  readonly isoWeek: string;
  readonly generatedAt: string;
  readonly datasetLabel: 'ACTUAL' | 'SYNTHETIC';
  readonly step41BaselineChannel: ChannelKey;
  readonly step41BaselineCacPkr: number | null;
  readonly totalDeals: number;
  readonly bySegment: readonly SegmentStageBreakdown[];
  readonly cacComparison: readonly ChannelCacComparisonRow[];
  readonly disqualificationReasons: Record<string, number>;
  readonly stalePendingApprovals: readonly StalePendingApprovalAlert[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildWeeklyPipelineReport(input: {
  readonly orgId: string;
  readonly isoWeek: string;
  readonly generatedAt: string;
  readonly datasetLabel: 'ACTUAL' | 'SYNTHETIC';
  readonly deals: ReadonlyArray<{
    readonly dealId: string;
    readonly segmentId: GtmSegmentId;
    readonly channel: ChannelKey;
    readonly stage: GtmDealStage;
    readonly disqualificationReason?: string | null;
  }>;
  readonly channelCosts: readonly GtmChannelCostInput[];
  readonly step41BaselineCacPkr: number | null;
  readonly stalePendingApprovals?: readonly StalePendingApprovalAlert[];
}): WeeklyPipelineReport {
  const disqualificationReasons: Record<string, number> = {};
  for (const d of input.deals) {
    if (d.stage === 'disqualified' && d.disqualificationReason) {
      const reason = d.disqualificationReason.trim();
      disqualificationReasons[reason] =
        (disqualificationReasons[reason] ?? 0) + 1;
    }
  }
  const bySegment: SegmentStageBreakdown[] = GTM_SEGMENT_CATALOG.map((seg) => {
    const stageCounts: Record<GtmDealStage, number> = {
      first_contact: 0,
      discovery_qualified: 0,
      sandbox_demo: 0,
      diagnostic_pilot: 0,
      closed_won: 0,
      disqualified: 0,
    };
    let totalDeals = 0;
    for (const deal of input.deals) {
      if (deal.segmentId !== seg.segmentId) continue;
      stageCounts[deal.stage] += 1;
      totalDeals += 1;
    }
    return {
      segmentId: seg.segmentId,
      displayName: seg.displayName,
      outboundMode: seg.outboundMode,
      totalDeals,
      stageCounts,
    };
  });

  const cacComparison: ChannelCacComparisonRow[] = input.channelCosts.map(
    (raw) => {
      const c = GtmChannelCostInputSchema.parse(raw);
      const founderTimeCostPkr = round2(c.founderHours * c.founderHourlyRatePkr);
      const totalAcquisitionCostPkr = round2(
        c.directCashSpendPkr + founderTimeCostPkr + c.freeDiagnosticDirectCostPkr,
      );
      const cacStatus: 'measured' | 'undefined_zero_customers' =
        c.payingCustomersWon > 0 ? 'measured' : 'undefined_zero_customers';
      const cacPkr =
        c.payingCustomersWon > 0
          ? round2(totalAcquisitionCostPkr / c.payingCustomersWon)
          : null;
      const ltv12mPkr = round2(c.monthlyContributionIPkr * c.ltvMonths);
      const ltvToCacRatio =
        cacPkr !== null && cacPkr > 0 ? round2(ltv12mPkr / cacPkr) : null;
      const paybackMonths =
        cacPkr !== null && c.monthlyContributionIPkr > 0
          ? round2(cacPkr / c.monthlyContributionIPkr)
          : null;

      const deltaVsStep41Pkr =
        cacPkr !== null && input.step41BaselineCacPkr !== null
          ? round2(cacPkr - input.step41BaselineCacPkr)
          : null;
      const beatsStep41Baseline =
        cacPkr !== null && input.step41BaselineCacPkr !== null
          ? cacPkr <= input.step41BaselineCacPkr
          : false;

      let expansionVerdict: 'scale_candidate' | 'hold_expansion' = 'hold_expansion';
      let verdictReason: string;
      if (c.payingCustomersWon === 0) {
        verdictReason = '0 cleared paying customers won — hold expansion spend.';
      } else if (ltvToCacRatio !== null && ltvToCacRatio < 3) {
        verdictReason = `12m LTV:CAC (${ltvToCacRatio}x) below 3.0x bar — hold expansion spend.`;
      } else if (c.payingCustomersWon < 3) {
        verdictReason = `Sample size too small (${c.payingCustomersWon} < 3 paying wins) — hold expansion spend.`;
      } else if (
        c.channel !== STEP_41_BASELINE_CHANNEL &&
        !beatsStep41Baseline
      ) {
        verdictReason =
          'CAC has not beaten Step 41 baseline (acca_partner_referrals) — hold expansion spend.';
      } else {
        expansionVerdict = 'scale_candidate';
        verdictReason =
          c.channel === STEP_41_BASELINE_CHANNEL
            ? 'Meets Step 41 baseline repeatability bar (>= 3 wins, >= 3.0x LTV:CAC).'
            : 'Beats Step 41 baseline CAC with >= 3 wins and >= 3.0x LTV:CAC.';
      }

      return {
        channel: c.channel,
        segmentId: c.segmentId,
        directCashSpendPkr: round2(c.directCashSpendPkr),
        founderHours: round2(c.founderHours),
        founderTimeCostPkr,
        freeDiagnosticDirectCostPkr: round2(c.freeDiagnosticDirectCostPkr),
        totalAcquisitionCostPkr,
        payingCustomersWon: c.payingCustomersWon,
        cacPkr,
        cacStatus,
        monthlyContributionIPkr: round2(c.monthlyContributionIPkr),
        ltv12mPkr,
        ltvToCacRatio,
        paybackMonths,
        step41BaselineCacPkr: input.step41BaselineCacPkr,
        deltaVsStep41Pkr,
        beatsStep41Baseline,
        expansionVerdict,
        verdictReason,
      };
    },
  );

  return {
    reportId: `gtmr_${input.isoWeek}_${crypto.randomUUID().slice(0, 8)}`,
    orgId: input.orgId,
    isoWeek: input.isoWeek,
    generatedAt: input.generatedAt,
    datasetLabel: input.datasetLabel,
    step41BaselineChannel: STEP_41_BASELINE_CHANNEL,
    step41BaselineCacPkr: input.step41BaselineCacPkr,
    totalDeals: input.deals.length,
    bySegment,
    cacComparison,
    disqualificationReasons,
    stalePendingApprovals: input.stalePendingApprovals ?? [],
  };
}

function fmtPkr(n: number | null): string {
  if (n === null) return 'Undefined (`null`)';
  return `PKR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function renderWeeklyPipelineReportMarkdown(
  report: WeeklyPipelineReport,
): string {
  const segRows = report.bySegment
    .map(
      (s) =>
        `| \`${s.segmentId}\` (${s.outboundMode}) | \`${s.stageCounts.first_contact}\` | \`${s.stageCounts.discovery_qualified}\` | \`${s.stageCounts.sandbox_demo}\` | \`${s.stageCounts.diagnostic_pilot}\` | \`${s.stageCounts.closed_won}\` | \`${s.stageCounts.disqualified}\` | **\`${s.totalDeals}\`** |`,
    )
    .join('\n');

  const cacRows = report.cacComparison
    .map((c) => {
      const deltaStr =
        c.deltaVsStep41Pkr === null
          ? '`null`'
          : `${c.deltaVsStep41Pkr >= 0 ? '+' : ''}${fmtPkr(c.deltaVsStep41Pkr)}`;
      const ratioStr =
        c.ltvToCacRatio === null ? '`null`' : `\`${c.ltvToCacRatio}x\``;
      const pbStr =
        c.paybackMonths === null ? '`null`' : `\`${c.paybackMonths} mo\``;
      return `| \`${c.channel}\` | \`${c.segmentId}\` | \`${c.payingCustomersWon}\` | ${fmtPkr(c.totalAcquisitionCostPkr)} | **${fmtPkr(c.cacPkr)}** | ${deltaStr} | ${ratioStr} / ${pbStr} | \`${c.expansionVerdict}\` |`;
    })
    .join('\n');

  const dqEntries = Object.entries(report.disqualificationReasons ?? {});
  const dqSection =
    dqEntries.length > 0
      ? [
          '',
          '#### Disqualification Reasons',
          '',
          ...dqEntries.map(([reason, count]) => `- **${reason}:** \`${count}\``),
        ]
      : [];

  const staleList = report.stalePendingApprovals ?? [];
  const staleSection = [
    '',
    `#### Stale Approval Queue (\`> ${STALE_APPROVAL_THRESHOLD_HOURS}h\` Unapproved Batches)`,
    '',
    ...(staleList.length > 0
      ? staleList.map(
          (a) =>
            `- **ALERT (\`${a.kind}\` · \`${a.batchId}\`):** ${a.message}`,
        )
      : ['- `0` stale pending batches (all approval queues within 48h).']),
  ];

  return [
    `### Weekly Pipeline & CAC Snapshot — \`${report.isoWeek}\` (\`${report.datasetLabel}\`)`,
    '',
    `- **Generated At:** \`${report.generatedAt}\``,
    `- **Step 41 Baseline Channel:** \`${report.step41BaselineChannel}\` (Baseline CAC: ${fmtPkr(report.step41BaselineCacPkr)})`,
    `- **Total Tracked Deals:** \`${report.totalDeals}\``,
    '',
    '#### Pipeline by Segment and Stage',
    '',
    '| Segment (Outbound Mode) | 1. First Contact | 2. Discovery | 3. Sandbox Demo | 4. Diagnostic / Pilot | 5. Closed-Won | Disqualified | Total |',
    '| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
    segRows,
    '',
    '#### CAC by Channel vs. Step 41 Baseline (`PKR 1,500 / hr` Founder Time)',
    '',
    '| Channel | Segment | Paying Wins | Total Acq. Cost | Measured CAC | Delta vs. Step 41 | 12m LTV:CAC / Payback | Expansion Verdict |',
    '| --- | --- | :---: | ---: | ---: | ---: | :---: | :---: |',
    cacRows,
    ...dqSection,
    ...staleSection,
  ].join('\n');
}

// ============================================================================
// HTTP Request Schemas for `/api/v1/gtm/*`
// ============================================================================

export const GtmOutreachCronDraftRequestSchema = z
  .object({
    isoDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'isoDate must be YYYY-MM-DD.'),
    segmentId: GtmSegmentIdSchema.optional(),
  })
  .strict();

export const ApproveGtmOutreachBatchSchema = z
  .object({
    approved: z.boolean(),
    complianceChecked: z.boolean(),
    note: z.string().trim().min(3).max(240),
  })
  .strict();

export const SendGtmOutreachBatchSchema = z
  .object({
    dryRun: z.boolean().default(true),
  })
  .strict();

export const GtmContentCronDraftRequestSchema = z
  .object({
    isoWeek: z
      .string()
      .regex(/^\d{4}-W\d{2}$/, 'isoWeek must match YYYY-WNN.')
      .optional(),
  })
  .strict();

export const ApproveGtmContentBatchSchema = z
  .object({
    approved: z.boolean(),
    brandVoiceChecked: z.boolean(),
    note: z.string().trim().min(3).max(240),
  })
  .strict();

export const PublishGtmContentBatchSchema = z
  .object({
    dryRun: z.boolean().default(true),
  })
  .strict();

export const RunGtmPipelineReportRequestSchema = z
  .object({
    isoWeek: z
      .string()
      .regex(/^\d{4}-W\d{2}$/, 'isoWeek must match YYYY-WNN.')
      .optional(),
    datasetLabel: z.enum(['ACTUAL', 'SYNTHETIC']).default('ACTUAL'),
    step41BaselineCacPkr: z.number().nonnegative().nullable().default(null),
    channelCosts: z.array(GtmChannelCostInputSchema).default([]),
  })
  .strict();

export const AdminGtmWeeklyCronRequestSchema = z
  .object({
    orgId: z.string().trim().min(3).max(120),
    isoWeek: z
      .string()
      .regex(/^\d{4}-W\d{2}$/, 'isoWeek must match YYYY-WNN.')
      .optional(),
    generatedAt: z.string().datetime().optional(),
  })
  .strict();
