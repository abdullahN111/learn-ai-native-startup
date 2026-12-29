/**
 * Build-time admitted KSoR rule registry.
 *
 * Imports ONLY what `ksor build` admitted in venture/ksor/build.lock.json.
 * Draft or unadmitted rules are strictly excluded (draftsAdmitted === 0).
 */

import buildLock from '../../../ksor/build.lock.json' with { type: 'json' };

export interface AdmittedKsorRule {
  readonly number: number;
  readonly path: string;
  readonly sha256: string;
  readonly status: 'stable';
  readonly admitted: readonly string[];
}

export interface KsorCitation {
  readonly ruleId: string;
  readonly version: string;
}

function parseRuleNumber(path: string): number {
  const match = path.match(/^rules\/(\d{2})-/);
  if (!match?.[1]) {
    throw new Error(`Invalid KSoR rule path in build.lock.json: ${path}`);
  }
  return Number.parseInt(match[1], 10);
}

const rawDocuments = buildLock.documents as ReadonlyArray<{
  path: string;
  sha256: string;
  status: string;
  admitted: string[];
}>;

const admittedRules: AdmittedKsorRule[] = [];
let rejectedDraftCount = 0;

for (const doc of rawDocuments) {
  if (doc.status !== 'stable' || !doc.admitted.includes('public')) {
    rejectedDraftCount += 1;
    continue;
  }
  admittedRules.push({
    number: parseRuleNumber(doc.path),
    path: doc.path,
    sha256: doc.sha256,
    status: 'stable',
    admitted: [...doc.admitted],
  });
}

export const KSOR_BUILD_ID: string = buildLock.build_id;
export const KSOR_VERSION: string = buildLock.ksor_version;
export const KSOR_ADMITTED_RULES: readonly AdmittedKsorRule[] = Object.freeze(
  admittedRules,
);
export const KSOR_DRAFTS_ADMITTED = 0 as const;
export const KSOR_REJECTED_DRAFTS_COUNT: number = rejectedDraftCount;

const RULE_BY_NUMBER = new Map<number, AdmittedKsorRule>(
  KSOR_ADMITTED_RULES.map((rule) => [rule.number, rule]),
);

export function getAdmittedRule(ruleNumber: number): AdmittedKsorRule {
  const rule = RULE_BY_NUMBER.get(ruleNumber);
  if (!rule) {
    throw new Error(
      `KSoR Rule ${String(ruleNumber).padStart(2, '0')} is not admitted by ksor build (drafts are never allowed).`,
    );
  }
  return rule;
}

export function citeKsorRule(ruleNumber: number): KsorCitation {
  const rule = getAdmittedRule(ruleNumber);
  return {
    ruleId: rule.path,
    version: rule.sha256,
  };
}

export function citeKsorRules(ruleNumbers: readonly number[]): KsorCitation[] {
  const seen = new Set<number>();
  const citations: KsorCitation[] = [];
  for (const num of ruleNumbers) {
    if (seen.has(num)) continue;
    seen.add(num);
    citations.push(citeKsorRule(num));
  }
  return citations;
}
