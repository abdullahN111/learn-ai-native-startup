import type { DetectedSpan, PrivacyLabel } from './types.js';

interface FixedFormatRule {
  readonly label: PrivacyLabel;
  readonly regex: RegExp;
  readonly group?: number;
}

/**
 * Deterministic fixed-format rules for Pakistani & international regional formats
 * where open-weight English-first NER models frequently miss or misclassify spans:
 * - CNIC (`xxxxx-xxxxxxx-x`) and API/webhook secrets (`secret`)
 * - Pakistani IBAN (`PKxx...`) & bank/wallet account numbers (`account_number`)
 * - Pakistani mobile (`03xx-xxxxxxx` / `+923xx...`), international & 555 test phones (`private_phone`)
 * - Email addresses (`private_email`)
 * - Private/personal URLs (`private_url`)
 * - Explicit DOB context (`private_date`, avoiding false marks on invoice/close dates)
 */
const FIXED_FORMAT_RULES: readonly FixedFormatRule[] = [
  {
    label: 'secret',
    regex:
      /\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{30,}|whsec_[0-9a-f]{32,}|ld_live_[A-Za-z0-9_-]{24,})\b/g,
  },
  {
    label: 'secret',
    // Pakistani CNIC: 5 digits - 7 digits - 1 digit (digit boundaries so `_` does not block detection)
    regex: /(?<!\d)\d{5}-\d{7}-\d(?!\d)/g,
  },
  {
    label: 'account_number',
    // Pakistani IBAN: PK + 2 check digits + 4 bank letters + 16 digits
    regex: /(?<![A-Za-z0-9])PK\d{2}[A-Z]{4}\d{16}(?![A-Za-z0-9])/g,
  },
  {
    label: 'account_number',
    // Hyphenated bank/wallet account numbers (e.g., xxxx-xxxx-xxxx)
    regex: /(?<!\d)\d{4}-\d{4}-\d{4}(?:-\d{2,4})?(?!\d)/g,
  },
  {
    label: 'private_email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    label: 'private_url',
    regex: /https?:\/\/[^\s"'<>),]+/g,
  },
  {
    label: 'private_phone',
    // Pakistani mobile numbers: +92 3xx xxxxxxx, +923xx-xxxxxxx, 03xx-xxxxxxx, 03xxxxxxxxx
    regex: /(?<!\d)(?:\+92[\s-]?|0092[\s-]?|0)3\d{2}[-\s]?\d{7}(?!\d)/g,
  },
  {
    label: 'private_phone',
    // International phone numbers (+CC-XXX-XXX-XXXX)
    regex: /\+\d{1,3}[-\s]\d{2,3}[-\s]\d{3,4}[-\s]\d{4}(?!\d)/g,
  },
  {
    label: 'private_phone',
    // North American / synthetic 555-xxxx phone
    regex: /(?<!\d)555[-\s]\d{4}(?!\d)/g,
  },
  {
    label: 'private_date',
    // Date strictly when preceded by DOB / born context (never invoice/accounting dates)
    regex: /\b(?:DOB|born)\s*[:#]?\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\b/gi,
    group: 1,
  },
];

const LABEL_PRIORITY: Readonly<Record<PrivacyLabel, number>> = {
  secret: 100,
  account_number: 90,
  private_email: 85,
  private_url: 80,
  private_phone: 75,
  private_date: 65,
  private_address: 60,
  private_person: 50,
};

/**
 * Runs deterministic fixed-format detection on `text`.
 */
export function detectFixedFormatSpans(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const rule of FIXED_FORMAT_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      let matched = m[0];
      let start = m.index;
      if (rule.group && m[rule.group]) {
        const sub = m[rule.group]!;
        const rel = matched.indexOf(sub);
        if (rel >= 0) {
          start += rel;
          matched = sub;
        }
      }
      const end = start + matched.length;
      if (end <= start) continue;
      spans.push({
        label: rule.label,
        text: text.slice(start, end),
        start,
        end,
        score: 1,
        source: 'regex',
      });
    }
  }
  return resolveOverlappingSpans(spans);
}

/**
 * Merges model-detected spans with deterministic fixed-format rule spans.
 * When spans overlap, higher-specificity deterministic rules (e.g. CNIC -> `secret`,
 * PK IBAN -> `account_number`, PK mobile -> `private_phone`) win over looser model guesses.
 */
export function mergeModelAndRuleSpans(
  modelSpans: readonly DetectedSpan[],
  ruleSpans: readonly DetectedSpan[],
): DetectedSpan[] {
  return resolveOverlappingSpans([...ruleSpans, ...modelSpans]);
}

export function resolveOverlappingSpans(
  spans: readonly DetectedSpan[],
): DetectedSpan[] {
  if (spans.length === 0) return [];
  const ranked = [...spans].sort((a, b) => {
    const pDiff = LABEL_PRIORITY[b.label] - LABEL_PRIORITY[a.label];
    if (pDiff !== 0) return pDiff;
    const srcDiff =
      (b.source === 'regex' ? 1 : 0) - (a.source === 'regex' ? 1 : 0);
    if (srcDiff !== 0) return srcDiff;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return b.score - a.score;
  });

  const accepted: DetectedSpan[] = [];
  for (const cand of ranked) {
    const overlaps = accepted.some(
      (existing) => cand.start < existing.end && cand.end > existing.start,
    );
    if (!overlaps) {
      accepted.push(cand);
    }
  }

  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}
