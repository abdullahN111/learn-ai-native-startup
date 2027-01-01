/**
 * Step 31: Privacy Filter Evaluation Runner (`venture/product/evals/privacy/run-eval.mjs`).
 *
 * Evaluates three configurations on all 120 synthetic Ledger Desk texts:
 *   1. Fixed-format regex rules ONLY (`regex_only`)
 *   2. `openai/privacy-filter` model ONLY at `precise`, `balanced`, and `broad` operating points
 *   3. Hybrid (`openai/privacy-filter` + fixed-format rules) at `precise`, `balanced`, and `broad`
 *
 * Outputs:
 *   - Per-label precision, recall, F1, TP, FP, FN
 *   - Overall precision, recall, F1
 *   - Every miss (FN) grouped by kind (e.g. roman_urdu_name, urdu_script_name, initials_name, pk_cnic)
 *   - Every false mark (FP) grouped by kind (e.g. business_name_trap, clean, label_mismatch)
 *   - Latency (ms per 1,000 chars) and memory (RSS MiB)
 *
 * Usage:
 *   node venture/product/evals/privacy/run-eval.mjs --filter-url http://127.0.0.1:8080
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRIVACY_EVAL_DATASET } from './dataset.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const LABELS = [
  'private_person',
  'private_address',
  'private_email',
  'private_phone',
  'private_url',
  'private_date',
  'account_number',
  'secret',
];

const FIXED_FORMAT_RULES = [
  {
    label: 'secret',
    regex:
      /\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{30,}|whsec_[0-9a-f]{32,}|ld_live_[A-Za-z0-9_-]{24,})\b/g,
  },
  { label: 'secret', regex: /(?<!\d)\d{5}-\d{7}-\d(?!\d)/g },
  { label: 'account_number', regex: /(?<![A-Za-z0-9])PK\d{2}[A-Z]{4}\d{16}(?![A-Za-z0-9])/g },
  { label: 'account_number', regex: /(?<!\d)\d{4}-\d{4}-\d{4}(?:-\d{2,4})?(?!\d)/g },
  {
    label: 'private_email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  { label: 'private_url', regex: /https?:\/\/[^\s"'<>),]+/g },
  { label: 'private_phone', regex: /(?<!\d)(?:\+92[\s-]?|0092[\s-]?|0)3\d{2}[-\s]?\d{7}(?!\d)/g },
  {
    label: 'private_phone',
    regex: /\+\d{1,3}[-\s]\d{2,3}[-\s]\d{3,4}[-\s]\d{4}(?!\d)/g,
  },
  { label: 'private_phone', regex: /(?<!\d)555[-\s]\d{4}(?!\d)/g },
  {
    label: 'private_date',
    regex: /\b(?:DOB|born)\s*[:#]?\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\b/gi,
    group: 1,
  },
];

const LABEL_PRIORITY = {
  secret: 100,
  account_number: 90,
  private_email: 85,
  private_url: 80,
  private_phone: 75,
  private_date: 65,
  private_address: 60,
  private_person: 50,
};

function resolveOverlaps(spans) {
  const ranked = [...spans].sort((a, b) => {
    const pDiff = (LABEL_PRIORITY[b.label] ?? 0) - (LABEL_PRIORITY[a.label] ?? 0);
    if (pDiff !== 0) return pDiff;
    const srcDiff = (b.source === 'regex' ? 1 : 0) - (a.source === 'regex' ? 1 : 0);
    if (srcDiff !== 0) return srcDiff;
    return b.end - b.start - (a.end - a.start);
  });
  const accepted = [];
  for (const cand of ranked) {
    if (!accepted.some((e) => cand.start < e.end && cand.end > e.start)) {
      accepted.push(cand);
    }
  }
  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

function detectRegexSpans(text) {
  const spans = [];
  for (const rule of FIXED_FORMAT_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m;
    while ((m = re.exec(text)) !== null) {
      let matched = m[0];
      let start = m.index;
      if (rule.group && m[rule.group]) {
        const sub = m[rule.group];
        const rel = matched.indexOf(sub);
        if (rel >= 0) {
          start += rel;
          matched = sub;
        }
      }
      const end = start + matched.length;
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
  return resolveOverlaps(spans);
}

/**
 * Overlap-aware span matching (>=50% overlap on the same label counts as a True Positive;
 * boundary mismatches with wrong label count as both FN for gold label and FP for predicted label).
 */
function spansOverlapMatch(gold, pred) {
  if (gold.label !== pred.label) return false;
  const overlapStart = Math.max(gold.start, pred.start);
  const overlapEnd = Math.min(gold.end, pred.end);
  const overlap = Math.max(0, overlapEnd - overlapStart);
  if (overlap === 0) return false;
  const goldLen = gold.end - gold.start;
  const predLen = pred.end - pred.start;
  return overlap / Math.max(goldLen, predLen) >= 0.5;
}

function scorePredictions(dataset, predictionsById) {
  const perLabel = Object.fromEntries(
    LABELS.map((l) => [l, { tp: 0, fp: 0, fn: 0 }]),
  );
  const missesByKind = {};
  const falseMarksByKind = {};
  const sampleMisses = [];
  const sampleFalseMarks = [];

  for (const item of dataset) {
    const preds = predictionsById.get(item.id) ?? [];
    const matchedPredIdx = new Set();

    for (const gold of item.spans) {
      let foundIdx = -1;
      for (let i = 0; i < preds.length; i++) {
        if (matchedPredIdx.has(i)) continue;
        if (spansOverlapMatch(gold, preds[i])) {
          foundIdx = i;
          break;
        }
      }
      if (foundIdx >= 0) {
        matchedPredIdx.add(foundIdx);
        perLabel[gold.label].tp += 1;
      } else {
        perLabel[gold.label].fn += 1;
        const kind = gold.kind ?? item.shape;
        missesByKind[kind] = (missesByKind[kind] ?? 0) + 1;
        sampleMisses.push({
          caseId: item.id,
          kind,
          label: gold.label,
          text: gold.text,
        });
      }
    }

    for (let i = 0; i < preds.length; i++) {
      if (matchedPredIdx.has(i)) continue;
      const pred = preds[i];
      if (!perLabel[pred.label]) continue;
      perLabel[pred.label].fp += 1;
      // Check if it overlapped a gold span with a different label
      const wrongLabelGold = item.spans.find(
        (g) => pred.start < g.end && pred.end > g.start,
      );
      const fpKind = wrongLabelGold
        ? `label_mismatch(${wrongLabelGold.label}->${pred.label})`
        : item.shape === 'business_name_trap'
          ? 'business_name_trap'
          : item.shape === 'clean'
            ? 'clean_text_false_mark'
            : `spurious_${item.shape}`;
      falseMarksByKind[fpKind] = (falseMarksByKind[fpKind] ?? 0) + 1;
      sampleFalseMarks.push({
        caseId: item.id,
        kind: fpKind,
        label: pred.label,
        text: pred.text,
        score: pred.score,
      });
    }
  }

  let totalTp = 0;
  let totalFp = 0;
  let totalFn = 0;
  const labelMetrics = {};
  for (const label of LABELS) {
    const { tp, fp, fn } = perLabel[label];
    totalTp += tp;
    totalFp += fp;
    totalFn += fn;
    const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
    const f1 =
      precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    labelMetrics[label] = {
      tp,
      fp,
      fn,
      precision: Number((precision * 100).toFixed(1)),
      recall: Number((recall * 100).toFixed(1)),
      f1: Number((f1 * 100).toFixed(1)),
    };
  }

  const overallPrecision = totalTp + totalFp > 0 ? totalTp / (totalTp + totalFp) : 1;
  const overallRecall = totalTp + totalFn > 0 ? totalTp / (totalTp + totalFn) : 1;
  const overallF1 =
    overallPrecision + overallRecall > 0
      ? (2 * overallPrecision * overallRecall) /
        (overallPrecision + overallRecall)
      : 0;

  return {
    overall: {
      tp: totalTp,
      fp: totalFp,
      fn: totalFn,
      precision: Number((overallPrecision * 100).toFixed(1)),
      recall: Number((overallRecall * 100).toFixed(1)),
      f1: Number((overallF1 * 100).toFixed(1)),
    },
    perLabel: labelMetrics,
    missesByKind,
    falseMarksByKind,
    sampleMisses,
    sampleFalseMarks,
  };
}

const BANK_BOILERPLATE_UPPER_WORDS = new Set([
  'IBFT', 'TRF', 'DR', 'CR', 'TO', 'FROM', 'BY', 'FOR', 'OF', 'THE', 'AND', 'IN', 'ON', 'AT', 'VIA',
  'ACCT', 'AC', 'REF', 'CNIC', 'IBAN', 'PKR', 'USD', 'AED', 'GBP', 'POS', 'ATM', 'COD', 'WIRE',
  'RAAST', 'EASYPAISA', 'JAZZCASH', 'SADAPAY', 'NAYAPAY', 'MEEZAN', 'ALFALAH', 'FAYSAL', 'ASKARI',
  'HABIB', 'HBL', 'UBL', 'MCB', 'SCB', 'BANK', 'BRANCH', 'AL',
  'ONLINE', 'ORDER', 'SALARY', 'RENT', 'STOCK', 'DEPOSIT', 'BOTTLE', 'BOTTLES', 'ADVANCE',
  'PERFUME', 'PERFUMES', 'COSMETICS', 'ATTAR', 'BOX', 'RIDER', 'PAYOUT', 'GIFT', 'PACK',
  'OWNER', 'DRAWING', 'DRAWINGS', 'UNKNOWN', 'SENDER', 'RECEIVER', 'CASH', 'PAYMENT', 'TRANSFER',
  'BILL', 'FEE', 'FEES', 'WAGES', 'SHOP', 'STORE', 'INVOICE', 'RECEIPT', 'MEMO', 'TOTAL', 'NET',
  'BALANCE', 'TAX', 'FBR', 'VAT', 'GST', 'SUPPLIER', 'DELIVERY', 'COURIER', 'DISPATCH', 'PURCHASE',
  'SALES', 'RETURN', 'REFUND', 'UTILITY', 'ELECTRICITY', 'PETROL', 'FUEL', 'MAINTENANCE', 'REPAIR',
  'PACKAGING', 'LABELS', 'GLASS', 'TRADERS', 'TRADING', 'HOUSE', 'SONS', 'ENTERPRISES', 'PVT', 'LTD',
  'LIMITED', 'MONTHLY', 'CLOSE', 'ACCOUNT', 'DEBIT', 'CREDIT', 'CHQ', 'DD', 'FT', 'TXN', 'ID',
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
  'PROFIT', 'LOSS', 'LEDGER', 'EXPENSE', 'EXPENSES', 'REVENUE', 'VENDOR', 'STAFF', 'HELPER', 'CLEANING',
]);
const PK_IBAN_TOKEN_RE = /^PK\d{2}[A-Z]{4}\d{16}$/;

function normalizeAllCapsForDetection(text) {
  if (!text) return text;
  if (
    !/\b[A-Z]{2,}(?:\s+[A-Z]{2,})+\b/.test(text) &&
    !/\b(?:[A-Z]\.\s+){1,3}[A-Z]{2,}\b/.test(text)
  ) {
    return text;
  }
  return text
    .split('\n')
    .map((line) => {
      const latinLetters = line.match(/[A-Za-z]/g);
      if (!latinLetters || latinLetters.length < 4) return line;
      const upperLetters = latinLetters.filter((ch) => ch >= 'A' && ch <= 'Z').length;
      const isMostlyAllCapsLine = upperLetters / latinLetters.length >= 0.6;
      const parts = line.split(/(\s+)/);
      const isUpperWord = (tok) =>
        /^[A-Z]{2,}$/.test(tok) && !PK_IBAN_TOKEN_RE.test(tok);
      const isInitial = (tok) => /^[A-Z]\.$/.test(tok);
      const isNameCandidate = parts.map(
        (tok) => isUpperWord(tok) && !BANK_BOILERPLATE_UPPER_WORDS.has(tok),
      );
      const out = parts.map((tok, idx) => {
        if (/^\s+$/.test(tok) || tok.length === 0) return tok;
        if (PK_IBAN_TOKEN_RE.test(tok)) return tok;
        if (isMostlyAllCapsLine && BANK_BOILERPLATE_UPPER_WORDS.has(tok)) {
          return tok.toLowerCase();
        }
        if (isNameCandidate[idx]) {
          const prevWordIdx = idx - 2;
          const nextWordIdx = idx + 2;
          const hasNeighborName =
            (prevWordIdx >= 0 &&
              (isNameCandidate[prevWordIdx] || isInitial(parts[prevWordIdx] ?? ''))) ||
            (nextWordIdx < parts.length && isNameCandidate[nextWordIdx]);
          if (hasNeighborName) {
            return tok[0].toUpperCase() + tok.slice(1).toLowerCase();
          }
        }
        return tok;
      });
      const joined = out.join('');
      return joined.length === line.length ? joined : line;
    })
    .join('\n');
}

async function callFilter(filterUrl, text, operatingPoint, minScore) {
  const normalizedText = normalizeAllCapsForDetection(text);
  const res = await fetch(`${filterUrl.replace(/\/$/, '')}/detect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      text: normalizedText,
      operatingPoint,
      ...(minScore !== undefined ? { minScore } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`Filter HTTP ${res.status}`);
  }
  const json = await res.json();
  if (Array.isArray(json.spans)) {
    json.spans = json.spans.map((s) => ({
      ...s,
      text: text.slice(s.start, s.end),
    }));
  }
  return json;
}

async function main() {
  const idx = process.argv.indexOf('--filter-url');
  const filterUrl = idx >= 0 ? process.argv[idx + 1] : 'http://127.0.0.1:8080';
  const outIdx = process.argv.indexOf('--out');
  const outPath =
    outIdx >= 0
      ? process.argv[outIdx + 1]
      : path.resolve(__dirname, '../../.wrangler/privacy-eval-results.json');

  const healthRes = await fetch(`${filterUrl.replace(/\/$/, '')}/health`);
  const health = await healthRes.json();

  const totalChars = PRIVACY_EVAL_DATASET.reduce(
    (sum, item) => sum + item.text.length,
    0,
  );
  const totalGoldSpans = PRIVACY_EVAL_DATASET.reduce(
    (sum, item) => sum + item.spans.length,
    0,
  );

  // 1. Regex-only baseline
  const regexById = new Map();
  const tRegex0 = performance.now();
  for (const item of PRIVACY_EVAL_DATASET) {
    regexById.set(item.id, detectRegexSpans(item.text));
  }
  const regexElapsedMs = performance.now() - tRegex0;
  const regexOnly = scorePredictions(PRIVACY_EVAL_DATASET, regexById);

  // 2. Single live neural inference pass per text at minScore=0.10, then score all 3 operating points
  // (`precise`: 0.72, `balanced`: 0.45, `broad`: 0.20) identically without 3x redundant CPU passes.
  const thresholds = {
    precise: 0.72,
    balanced: 0.45,
    broad: 0.2,
  };
  const rawSpansById = new Map();
  let totalModelMs = 0;

  for (let i = 0; i < PRIVACY_EVAL_DATASET.length; i++) {
    const item = PRIVACY_EVAL_DATASET[i];
    const resp = await callFilter(filterUrl, item.text, 'broad', 0.1);
    totalModelMs += resp.durationMs;
    rawSpansById.set(item.id, resp.spans ?? []);
    if ((i + 1) % 30 === 0 || i + 1 === PRIVACY_EVAL_DATASET.length) {
      console.error(
        `[privacy-eval] processed ${i + 1}/${PRIVACY_EVAL_DATASET.length} texts (cumModelMs=${Math.round(totalModelMs)})`,
      );
    }
  }

  const operatingPoints = ['precise', 'balanced', 'broad'];
  const modelResults = {};
  const hybridResults = {};
  const timingByOp = {};
  const timingMetrics = {
    totalModelMs: Number(totalModelMs.toFixed(1)),
    msPer1000Chars: Number(((totalModelMs / totalChars) * 1000).toFixed(1)),
    avgMsPerMessage: Number(
      (totalModelMs / PRIVACY_EVAL_DATASET.length).toFixed(1),
    ),
  };

  for (const op of operatingPoints) {
    const minScore = thresholds[op];
    const modelById = new Map();
    const hybridById = new Map();
    for (const item of PRIVACY_EVAL_DATASET) {
      const filteredModel = (rawSpansById.get(item.id) ?? []).filter(
        (s) => s.score >= minScore,
      );
      modelById.set(item.id, filteredModel);
      hybridById.set(
        item.id,
        resolveOverlaps([...(regexById.get(item.id) ?? []), ...filteredModel]),
      );
    }
    modelResults[op] = scorePredictions(PRIVACY_EVAL_DATASET, modelById);
    hybridResults[op] = scorePredictions(PRIVACY_EVAL_DATASET, hybridById);
    timingByOp[op] = timingMetrics;
  }

  const healthAfterRes = await fetch(`${filterUrl.replace(/\/$/, '')}/health`);
  const healthAfter = await healthAfterRes.json();

  const summary = {
    evaluatedAt: new Date().toISOString(),
    datasetSize: PRIVACY_EVAL_DATASET.length,
    totalChars,
    totalGoldSpans,
    healthBefore: health,
    healthAfter,
    regexTimingMs: Number(regexElapsedMs.toFixed(2)),
    timingByOperatingPoint: timingByOp,
    regexOnly,
    modelOnly: modelResults,
    hybrid: hybridResults,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');

  console.log(
    JSON.stringify(
      {
        outPath,
        datasetSize: summary.datasetSize,
        totalGoldSpans: summary.totalGoldSpans,
        totalChars: summary.totalChars,
        healthAfter,
        timingByOperatingPoint: timingByOp,
        overall: {
          regexOnly: regexOnly.overall,
          modelPrecise: modelResults.precise.overall,
          modelBalanced: modelResults.balanced.overall,
          modelBroad: modelResults.broad.overall,
          hybridPrecise: hybridResults.precise.overall,
          hybridBalanced: hybridResults.balanced.overall,
          hybridBroad: hybridResults.broad.overall,
        },
      },
      null,
      2,
    ),
  );
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
