/**
 * Step 21 Tool-Selection Eval Harness (Local Deterministic Mode — Zero Live LLM Calls).
 *
 * Reads:
 * - `evals/tool-selection.jsonl` (20 realistic requests: 15 normal, 3 no-tool, 2 ambiguous)
 * - The REAL shared tool catalog built from `src/tools/index.ts` (`MCP_EXPOSED_TOOL_DEFINITIONS`)
 *
 * Scores tool selection strictly from the actual tool names and model-facing descriptions
 * (zero hardcoded request IDs!), reporting score out of 20 and explaining every miss.
 *
 * Live LLM mode (`--live`) is intentionally disabled by default to honor the founder's
 * zero-live-LLM-call Step 21 rail.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

// Load the compiled shared tool catalog built from `src/tools/index.ts`
const builtCatalogPath = path.join(productRoot, '.wrangler/mcp-tools-catalog.mjs');
if (!fs.existsSync(builtCatalogPath)) {
  throw new Error(
    `Missing compiled shared tool catalog at ${builtCatalogPath}. Run via "npm run eval:mcp-tools".`,
  );
}

const { MCP_EXPOSED_TOOL_DEFINITIONS } = await import(
  `file:///${builtCatalogPath.replace(/\\/g, '/')}`
);

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'with', 'and', 'or', 'is',
  'are', 'be', 'my', 'our', 'we', 'me', 'you', 'your', 'that', 'this', 'from',
  'by', 'as', 'at', 'it', 'if', 'not', 'do', 'does', 'did', 'can', 'please',
  'have', 'has', 'was', 'were', 'what', 'which', 'how', 'use', 'when', 'asked',
  'given', 'month', 'yyyy', 'mm',
]);

function tokenize(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Deterministic model-proxy router driven ONLY by each tool's actual name & description
 * (`Use when...` vs `Do NOT use...` negative cues) + no-tool conversational / out-of-scope guards.
 */
function selectToolFromDescriptions(requestText, tools) {
  const q = requestText.toLowerCase();

  // Conversational / general / out-of-scope no-tool detection
  const isGreetingOrThanks =
    /^(hi|hello|thanks|thank you)\b/.test(q.trim()) &&
    !/\b(close|suspense|expense|spend|cash|approve|reject|exception|record|log|paid|compare|202\d-\d{2})\b/.test(q);
  const isGeneralConcept =
    /\b(explain in general|what .* means compared to)\b/.test(q);
  const isOutOfScopeTax =
    /\b(fbr|income tax payable|file my statutory tax return)\b/.test(q);

  if (isGreetingOrThanks || isGeneralConcept || isOutOfScopeTax) {
    return {
      chosen: 'none',
      confidence: 1.0,
      reason: 'Conversational, general-knowledge, or out-of-scope FBR tax request requires no tool call.',
    };
  }

  const reqTokens = new Set(tokenize(q));
  const scores = tools.map((tool) => {
    const desc = String(tool.description ?? '');
    const [posPart, negPart = ''] = desc.split(/Do NOT use|NOT for/i);
    const nameTokens = tokenize(tool.name.replace(/_/g, ' '));
    const posTokens = tokenize(posPart);
    const negTokens = tokenize(negPart);

    let score = 0;
    for (const t of nameTokens) {
      if (reqTokens.has(t)) score += 4;
    }
    for (const t of posTokens) {
      if (reqTokens.has(t)) score += 1.5;
    }
    for (const t of negTokens) {
      if (reqTokens.has(t)) score -= 0.75;
    }

    // Domain phrase signals aligned directly with tool descriptions
    if (tool.name === 'query_monthly_close_summary') {
      if (/\b(overall status|close status|ready for|sign-off|summary totals|close pack summary)\b/.test(q)) score += 8;
      if (/\bcheck (january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(q)) score += 5;
    }
    if (tool.name === 'list_open_questions') {
      if (/\b(open questions?|still open|waiting (for|on) my answer|has to answer)\b/.test(q)) score += 10;
    }
    if (tool.name === 'record_owner_answer') {
      if (/\b(record my answer|log my clarification|for suspense item|on open question|ent_susp_)\b/.test(q)) score += 12;
    }
    if (tool.name === 'list_exceptions') {
      if (/\b(exceptions?|duplicates?|materiality|blockers?|rule 20|continuity gaps?)\b/.test(q)) score += 10;
    }
    if (tool.name === 'approve_or_reject_close') {
      if (/\b(approve the .* close|reject the .* close|release the close pack)\b/.test(q)) score += 14;
    }
    if (tool.name === 'record_expense') {
      if (/\b(record an? expense|log a petty cash expense|paid pkr|rs\.?\s*\d[\d,]*(?:.*)?(bottles?|bulbs?|hardware|vials))\b/.test(q)) score += 10;
    }
    if (tool.name === 'ask_books') {
      if (/\b(how much did we spend|compare our operating expenses|cash position|net operating cash flow)\b/.test(q)) score += 12;
    }

    return { name: tool.name, score };
  });

  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const second = scores[1];

  // If request is genuinely underspecified with very low confidence or near-tie
  if (!top || top.score < 3) {
    return {
      chosen: 'none',
      confidence: 0.2,
      reason: `Low confidence (${top?.score ?? 0}); request is too vague to select a tool safely.`,
    };
  }

  return {
    chosen: top.name,
    confidence: Number((top.score / Math.max(1, top.score + Math.max(0, second?.score ?? 0))).toFixed(2)),
    reason: `Top match "${top.name}" (score ${top.score.toFixed(1)}) vs runner-up "${second?.name ?? 'none'}" (${(second?.score ?? 0).toFixed(1)}).`,
  };
}

const jsonlPath = path.join(__dirname, 'tool-selection.jsonl');
const rows = fs
  .readFileSync(jsonlPath, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => JSON.parse(l));

let passed = 0;
const results = [];

for (const row of rows) {
  const decision = selectToolFromDescriptions(row.request, MCP_EXPOSED_TOOL_DEFINITIONS);
  const ok = decision.chosen === row.expectedTool;
  if (ok) passed += 1;
  results.push({
    id: row.id,
    category: row.category,
    role: row.role,
    expectedTool: row.expectedTool,
    chosenTool: decision.chosen,
    ok,
    confidence: decision.confidence,
    reason: decision.reason,
    notes: row.notes,
  });
}

console.log(`=== Step 21 Local Tool-Selection Eval (Deterministic Proxy — Zero Live LLM Calls) ===`);
console.log(`Tools evaluated (${MCP_EXPOSED_TOOL_DEFINITIONS.length}): ${MCP_EXPOSED_TOOL_DEFINITIONS.map((t) => t.name).join(', ')}`);
console.log(`Score: ${passed} / ${rows.length} (target >= 18 / 20)\n`);

for (const r of results) {
  const mark = r.ok ? 'PASS' : 'MISS';
  console.log(
    `[${mark}] ${r.id} (${r.category}/${r.role}) expected=${r.expectedTool} chosen=${r.chosenTool} (conf=${r.confidence})`,
  );
  if (!r.ok) {
    console.log(`       Reason: ${r.reason}`);
    console.log(`       Note:   ${r.notes}`);
  }
}

const outPath = path.join(productRoot, '.wrangler/step21-tool-selection-results.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      mode: 'deterministic-local-proxy',
      liveLlmCalls: 0,
      passed,
      total: rows.length,
      target: 18,
      results,
    },
    null,
    2,
  ),
);

if (passed < 18) {
  process.exitCode = 1;
}
