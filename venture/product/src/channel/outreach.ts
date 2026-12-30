/**
 * Step 41: Approval-Gated Scheduled Outreach Drafter & Zero-PII Anonymized Tracker.
 *
 * Enforces every Step 41 safety & privacy invariant in code:
 * - Zero PII in Git / tracker: `.strict()` Zod schema + fail-closed regex guard
 *   rejects unexpected contact fields, emails, Pakistani/international phone numbers,
 *   CNICs, `@handles`/profile URLs, and personal contact disclosures.
 * - Hard max-2-follow-up cap (`MAX_OUTREACH_FOLLOW_UPS = 2`): 3rd follow-up is
 *   mechanically rejected (`MAX_FOLLOWUPS_EXCEEDED`).
 * - Mandatory human approval before any send: Cron Trigger only drafts batches in
 *   `pending_approval` with `sentCount === 0`; dispatch requires explicit owner
 *   approval + PECA/PTA/WhatsApp compliance attestation and is strictly replay-safe.
 */

import { z } from 'zod';

export const MAX_OUTREACH_FOLLOW_UPS = 2 as const;

export const MAX_DAILY_BATCH_SIZE = 10 as const;

export const FOLLOW_UP_MIN_GAP_DAYS = {
  1: 3,
  2: 7,
} as const;

export const ProspectCohortSchema = z.enum([
  'warm_from_exp01',
  'cold_fresh',
  'warm_referral',
]);
export type ProspectCohort = z.infer<typeof ProspectCohortSchema>;

export const ContactMediumSchema = z.enum([
  'public_b2b_email',
  'linkedin_dm',
  'warm_intro_whatsapp',
]);
export type ContactMedium = z.infer<typeof ContactMediumSchema>;

export const ChannelKeySchema = z.enum([
  'acca_partner_referrals',
  'direct_shop_outreach',
  'ai_directories',
  'trade_community',
  'incumbent_marketplace',
]);
export type ChannelKey = z.infer<typeof ChannelKeySchema>;

export const ProspectStatusSchema = z.enum([
  'queued',
  'draft_pending_approval',
  'contacted',
  'followup_1_sent',
  'followup_2_sent',
  'replied',
  'call_booked',
  'pilot_started',
  'paying',
  'no_response',
  'opted_out',
]);
export type ProspectStatus = z.infer<typeof ProspectStatusSchema>;

export const OutreachLanguageSchema = z.enum(['en', 'roman_urdu', 'bilingual']);
export type OutreachLanguage = z.infer<typeof OutreachLanguageSchema>;

export const ExperimentIdSchema = z
  .string()
  .trim()
  .regex(/^EXP-\d{2}$/, 'experimentId must match EXP-NN (e.g. EXP-01).');

export const ProspectIdSchema = z
  .string()
  .trim()
  .regex(
    /^CH-[A-Z0-9_-]{2,32}$/,
    'prospectId must match CH-[A-Z0-9_-]{2,32} (anonymized ID only).',
  );

export const ChannelProspectInputSchema = z
  .object({
    prospectId: ProspectIdSchema,
    experimentId: ExperimentIdSchema,
    channel: ChannelKeySchema,
    cohort: ProspectCohortSchema.default('cold_fresh'),
    contactMedium: ContactMediumSchema.default('linkedin_dm'),
    hasWarmIntroOrOptIn: z.boolean().default(false),
    segment: z.string().trim().min(3).max(120),
    sizeBand: z.string().trim().min(2).max(64),
    language: OutreachLanguageSchema.default('bilingual'),
    status: ProspectStatusSchema.optional(),
    followUpCount: z
      .number()
      .int()
      .min(0)
      .max(MAX_OUTREACH_FOLLOW_UPS)
      .optional(),
    lastContactedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'lastContactedAt must be YYYY-MM-DD')
      .nullable()
      .optional(),
    optedOut: z.boolean().optional(),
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
  });
export type ChannelProspectInput = z.infer<typeof ChannelProspectInputSchema>;

export interface ChannelProspectRecord {
  readonly prospectId: string;
  readonly orgId: string;
  readonly experimentId: string;
  readonly channel: ChannelKey;
  readonly cohort: ProspectCohort;
  readonly contactMedium: ContactMedium;
  readonly hasWarmIntroOrOptIn: boolean;
  readonly segment: string;
  readonly sizeBand: string;
  readonly language: OutreachLanguage;
  readonly status: ProspectStatus;
  readonly followUpCount: number;
  readonly lastContactedAt: string | null;
  readonly optedOut: boolean;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const UpdateProspectStatusSchema = z
  .object({
    status: ProspectStatusSchema,
    optedOut: z.boolean().optional(),
    notes: z.string().trim().max(240).optional(),
  })
  .strict();
export type UpdateProspectStatusInput = z.infer<
  typeof UpdateProspectStatusSchema
>;

export const CronDraftRequestSchema = z
  .object({
    isoDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'isoDate must be YYYY-MM-DD.'),
    channel: ChannelKeySchema.default('acca_partner_referrals'),
    experimentId: ExperimentIdSchema.optional(),
  })
  .strict();
export type CronDraftRequest = z.infer<typeof CronDraftRequestSchema>;

export const ApproveOutreachBatchSchema = z
  .object({
    approved: z.boolean(),
    complianceChecked: z.boolean(),
    note: z.string().trim().min(3).max(240),
  })
  .strict();
export type ApproveOutreachBatchInput = z.infer<
  typeof ApproveOutreachBatchSchema
>;

export const SendOutreachBatchSchema = z
  .object({
    dryRun: z.boolean().default(true),
  })
  .strict();
export type SendOutreachBatchInput = z.infer<typeof SendOutreachBatchSchema>;

export interface OutreachDraftItem {
  readonly prospectId: string;
  readonly experimentId: string;
  readonly segment: string;
  readonly touchNumber: 0 | 1 | 2;
  readonly language: OutreachLanguage;
  readonly draftSubject: string;
  readonly draftBody: string;
}

export interface OutreachBatchRecord {
  readonly batchId: string;
  readonly orgId: string;
  readonly idempotencyKey: string;
  readonly channel: ChannelKey;
  readonly experimentId: string | null;
  readonly isoDate: string;
  readonly status: 'pending_approval' | 'approved' | 'rejected' | 'dispatched';
  readonly items: readonly OutreachDraftItem[];
  readonly approvedByUserId: string | null;
  readonly approvedAt: string | null;
  readonly complianceChecked: boolean;
  readonly approvalNote: string | null;
  readonly sentCount: number;
  readonly dispatchedAt: string | null;
  readonly createdAt: string;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE =
  /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7}|\+\d{1,3}[\s.-]?\d{3}[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const HANDLE_RE = /(?:^|[\s(])@[A-Za-z0-9_.-]{2,}/;
const SOCIAL_URL_RE =
  /\b(?:instagram\.com|facebook\.com|linkedin\.com\/in|wa\.me|t\.me)\/\S+/i;
const CONTACT_DISCLOSURE_RE =
  /\b(?:my name is|call me at|whatsapp me at|email me at|reach me at|contact\s+name\s*:)\b/i;

export function detectOutreachPii(value: string): {
  readonly hasPii: boolean;
  readonly reason?: string;
} {
  if (EMAIL_RE.test(value)) {
    return {
      hasPii: true,
      reason: 'Tracker entry must not contain email addresses (zero-PII rail).',
    };
  }
  if (PHONE_RE.test(value)) {
    return {
      hasPii: true,
      reason:
        'Tracker entry must not contain phone or WhatsApp numbers (zero-PII rail).',
    };
  }
  if (CNIC_RE.test(value)) {
    return {
      hasPii: true,
      reason: 'Tracker entry must not contain CNIC numbers (zero-PII rail).',
    };
  }
  if (HANDLE_RE.test(value) || SOCIAL_URL_RE.test(value)) {
    return {
      hasPii: true,
      reason:
        'Tracker entry must not contain social handles or profile URLs (zero-PII rail).',
    };
  }
  if (CONTACT_DISCLOSURE_RE.test(value)) {
    return {
      hasPii: true,
      reason:
        'Tracker entry must not contain personal names or contact instructions (zero-PII rail).',
    };
  }
  return { hasPii: false };
}

export function validateAnonymizedProspect(input: unknown):
  | { readonly ok: true; readonly data: ChannelProspectInput }
  | { readonly ok: false; readonly error: string } {
  const parsed = ChannelProspectInputSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue
        ? `${firstIssue.path.join('.') || 'payload'}: ${firstIssue.message}`
        : 'Invalid anonymized prospect payload.',
    };
  }

  const fieldsToScan: ReadonlyArray<readonly [string, string | undefined]> = [
    ['prospectId', parsed.data.prospectId],
    ['experimentId', parsed.data.experimentId],
    ['segment', parsed.data.segment],
    ['sizeBand', parsed.data.sizeBand],
    ['notes', parsed.data.notes],
  ];

  for (const [field, val] of fieldsToScan) {
    if (!val) continue;
    const check = detectOutreachPii(val);
    if (check.hasPii) {
      return {
        ok: false,
        error: `${field}: ${check.reason ?? 'PII detected in anonymized tracker.'}`,
      };
    }
  }

  return { ok: true, data: parsed.data };
}

function diffCalendarDays(earlierIsoDate: string, laterIsoDate: string): number {
  const earlierMs = Date.parse(`${earlierIsoDate}T00:00:00.000Z`);
  const laterMs = Date.parse(`${laterIsoDate}T00:00:00.000Z`);
  if (!Number.isFinite(earlierMs) || !Number.isFinite(laterMs)) return 0;
  return Math.floor((laterMs - earlierMs) / 86_400_000);
}

export function canDraftNextTouch(
  prospect: {
    readonly status: string;
    readonly followUpCount: number;
    readonly optedOut: boolean;
    readonly lastContactedAt?: string | null;
  },
  isoDate?: string,
):
  | { readonly allowed: true; readonly nextTouchNumber: 0 | 1 | 2 }
  | { readonly allowed: false; readonly reason: string } {
  if (prospect.optedOut || prospect.status === 'opted_out') {
    return { allowed: false, reason: 'PROSPECT_OPTED_OUT' };
  }

  if (
    prospect.followUpCount >= MAX_OUTREACH_FOLLOW_UPS ||
    prospect.status === 'followup_2_sent'
  ) {
    return { allowed: false, reason: 'MAX_FOLLOWUPS_EXCEEDED' };
  }

  if (prospect.status === 'queued') {
    return { allowed: true, nextTouchNumber: 0 };
  }

  if (prospect.status === 'contacted' && prospect.followUpCount === 0) {
    if (isoDate && prospect.lastContactedAt) {
      const gap = diffCalendarDays(prospect.lastContactedAt, isoDate);
      if (gap < FOLLOW_UP_MIN_GAP_DAYS[1]) {
        return { allowed: false, reason: 'CADENCE_WAIT_FOLLOWUP_1' };
      }
    }
    return { allowed: true, nextTouchNumber: 1 };
  }

  if (prospect.status === 'followup_1_sent' && prospect.followUpCount === 1) {
    if (isoDate && prospect.lastContactedAt) {
      const gap = diffCalendarDays(prospect.lastContactedAt, isoDate);
      if (gap < FOLLOW_UP_MIN_GAP_DAYS[2]) {
        return { allowed: false, reason: 'CADENCE_WAIT_FOLLOWUP_2' };
      }
    }
    return { allowed: true, nextTouchNumber: 2 };
  }

  return { allowed: false, reason: 'STATUS_NOT_ELIGIBLE' };
}

export function renderOutreachTemplate(params: {
  readonly experimentId: string;
  readonly touchNumber: 0 | 1 | 2;
  readonly language: OutreachLanguage;
}): { readonly draftSubject: string; readonly draftBody: string } {
  const { experimentId, touchNumber, language } = params;

  if (touchNumber === 1) {
    const body =
      language === 'roman_urdu'
        ? 'Assalam-o-Alaikum [Partner Name] — pichle message par ek chhota sa follow-up tha. Agar is haftay 15 minute free hon toh retail clients ke monthly cash/wallet cleanup par baat karna chahunga. Agar munasib na ho toh "stop" reply kar dein, koi mazeed message nahi aayega.'
        : 'Assalam-o-Alaikum [Partner Name] — brief follow-up on my note earlier this week. If you have 15 quiet minutes to discuss cutting month-end cash/wallet cleanup for your retail SME clients, I would value your perspective. Reply "stop" anytime and I will not message again.';
    return {
      draftSubject: `[${experimentId}] Follow-up 1 — Retail client close cleanup (15 min)`,
      draftBody: body,
    };
  }

  if (touchNumber === 2) {
    const body =
      language === 'roman_urdu'
        ? 'Assalam-o-Alaikum [Partner Name] — yeh mera aakhri follow-up hai taake aap ka waqt zaya na ho. Agar abhi busy season chal raha hai toh bilkul koi masla nahi. Kabhi bhi retail clients ke clean monthly cash packs par baat karni ho toh reply kar dijiyega.'
        : 'Assalam-o-Alaikum [Partner Name] — final brief note so I do not crowd your inbox. Completely understood if timing is busy. If clean, ACCA-reviewed monthly cash close packs for retail clients become useful later, feel free to reply anytime.';
    return {
      draftSubject: `[${experimentId}] Final follow-up — Closing the loop`,
      draftBody: body,
    };
  }

  // Touch 0 (Initial outreach) tailored by Motion C experiment
  if (experimentId === 'EXP-02') {
    return {
      draftSubject:
        '[EXP-02] Co-branded Practice Wholesale close engine (PKR 1,750/accepted close)',
      draftBody:
        'Assalam-o-Alaikum [Partner Name] — we built Ledger Desk, an AI-assisted cash-basis close engine for cash + JazzCash/Easypaisa retail shops where your own verified ACCA reviewer holds final sign-off authority (PKR 0 base, PKR 1,750 per approved close). Would you take 15 minutes to inspect a synthetic sample pack and tell us if this fits 2–5 of your retail SME clients? Reply "stop" anytime to opt out.',
    };
  }

  if (experimentId === 'EXP-03') {
    return {
      draftSubject:
        '[EXP-03] Clean FBR-ready cash summaries for your messy retail clients (zero firm setup)',
      draftBody:
        'Assalam-o-Alaikum [Partner Name] — if any of your retail shop clients arrive at tax season with unlabelled JazzCash/bank slips and paper notebooks, Ledger Desk produces monthly ACCA-signed cash-basis close packs (PKR 3,500–5,000/mo paid by the shop; zero software for your practice to run) so you receive clean year-end summaries ready for filing. Open to a 15-minute walkthrough of a sample pack? Reply "stop" anytime to opt out.',
    };
  }

  // Default EXP-01 (Partner pain / hook discovery)
  const exp01Body =
    language === 'roman_urdu'
      ? 'Assalam-o-Alaikum [Partner Name] — main Karachi ke 2–10 staff retail shops ke monthly cash aur Easypaisa/JazzCash hisab-kitab par kaam kar raha hoon. Tax advisers ke saath samajhna chahta hoon ke year-end par retail clients ke messy cash/wallet records clean karne mein kitna waqt lagta hai. Koi sales pitch nahi — kya is haftay 15 minute ki call ho sakti hai? Reply "stop" kar ke opt-out kar sakte hain.'
      : 'Assalam-o-Alaikum [Partner Name] — I am speaking with Karachi ACCA and tax practices that serve 2–10 staff cash + mobile-wallet retail shops to learn how much time goes into cleaning up messy client records before year-end filing. No pitch — would you spare 15 minutes this week? Reply "stop" anytime to opt out.';
  return {
    draftSubject: '[EXP-01] Quick 15-min question on retail client record cleanup',
    draftBody: exp01Body,
  };
}
