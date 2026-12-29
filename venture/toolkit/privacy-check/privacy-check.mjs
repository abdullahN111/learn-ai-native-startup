#!/usr/bin/env node
/**
 * Step 31: `venture/toolkit/privacy-check` — Pre-Commit Personal Data Scanner.
 *
 * Scans staged Git files (default) or explicit `--files <path1> <path2> ...` for
 * personal-looking values and secrets BEFORE you commit in GitHub Desktop.
 *
 * This is a SECOND check beside reading your full diff — never a replacement for it.
 *
 * Usage:
 *   node venture/toolkit/privacy-check/privacy-check.mjs
 *   node venture/toolkit/privacy-check/privacy-check.mjs --files path/to/file.md
 *   node venture/toolkit/privacy-check/privacy-check.mjs --all-tracked-venture
 *   node venture/toolkit/privacy-check/privacy-check.mjs --filter-url http://127.0.0.1:8080
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_SYNTHETIC_DOMAINS = [
  'synth.ledgerdesk.test',
  'example.com',
  'example.test',
  'ledgerdesk.test',
  'local.test',
  'hogwarts.edu',
];

const PATTERNS = [
  {
    label: 'secret',
    name: 'API key / token / private key',
    regex:
      /\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{16,}|whsec_[0-9a-f]{32,}|ld_live_[A-Za-z0-9_-]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)\b/g,
  },
  {
    label: 'secret',
    name: 'Pakistani CNIC (xxxxx-xxxxxxx-x)',
    regex: /\b\d{5}-\d{7}-\d\b/g,
  },
  {
    label: 'account_number',
    name: 'Pakistani IBAN (PKxx...)',
    regex: /\bPK\d{2}[A-Z]{4}\d{16}\b/g,
  },
  {
    label: 'account_number',
    name: 'Bank / wallet account pattern (xxxx-xxxx-xxxx)',
    regex: /\b\d{4}-\d{4}-\d{4}(?:-\d{2,4})?\b/g,
  },
  {
    label: 'private_phone',
    name: 'Pakistani mobile (+923xx / 03xx)',
    regex: /(?:\+92|0092|0)3\d{2}[-\s]?\d{7}\b/g,
  },
  {
    label: 'private_phone',
    name: 'International phone number',
    regex: /\+\d{1,3}[-\s]\d{3}[-\s]\d{3}[-\s]?\d{4}\b/g,
  },
  {
    label: 'private_email',
    name: 'Email address',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
];

// Files that legitimately contain synthetic test fixtures / labeled synthetic eval datasets
const SYNTHETIC_FIXTURE_ALLOWLIST = [
  /venture\/product\/evals\/privacy\//,
  /venture\/product\/test\/privacy\//,
  /venture\/product\/test\/fixtures\//,
  /venture\/product\/test\/.*\.test\.ts$/,
  /venture\/product\/privacy-filter\/scripts\/(?:download-model|smoke-container)\.mjs$/,
  /venture\/toolkit\/privacy-check\//,
  /step-31-keep-personal-data-in-its-place\/README\.md$/,
];

function isSyntheticTestEmail(match) {
  const lower = match.toLowerCase();
  return ALLOWED_SYNTHETIC_DOMAINS.some((d) => lower.endsWith(`@${d}`));
}

function isSyntheticFixtureFile(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  return SYNTHETIC_FIXTURE_ALLOWLIST.some((re) => re.test(norm));
}

function getStagedFiles() {
  const out = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACM'],
    { encoding: 'utf8' },
  );
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getModifiedAndUntrackedFiles() {
  const out = execFileSync('git', ['status', '--porcelain', '-uall'], {
    encoding: 'utf8',
  });
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.slice(3).trim())
    .filter((f) => !f.endsWith('/'));
}

function scanText(filePath, content) {
  const findings = [];
  const lines = content.split(/\r?\n/);
  const syntheticFile = isSyntheticFixtureFile(filePath);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pat of PATTERNS) {
      pat.regex.lastIndex = 0;
      let m;
      while ((m = pat.regex.exec(line)) !== null) {
        const value = m[0];
        if (pat.label === 'private_email' && isSyntheticTestEmail(value)) {
          continue;
        }
        // Skip clearly placeholder tokens like `03xx-xxxxxxx` or `xxxxx-xxxxxxx-x`
        if (/x{2,}/i.test(value)) continue;
        // Skip RFC 4122 all-zero nil-UUID segment (`0000-0000-0000`) inside bundled Zod/MCP validators
        if (pat.label === 'account_number' && /^0000-0000-0000(?:-0+)?$/.test(value)) {
          continue;
        }
        findings.push({
          file: filePath,
          line: i + 1,
          label: pat.label,
          rule: pat.name,
          sample: value.length > 6 ? `${value.slice(0, 3)}***${value.slice(-2)}` : '***',
          syntheticFixtureFile: syntheticFile,
        });
      }
    }
  }
  return findings;
}

async function scanWithLocalFilter(filterUrl, filePath, content) {
  const findings = [];
  const syntheticFile = isSyntheticFixtureFile(filePath);
  // Check up to first 6,000 chars per file in chunks to stay fast
  const snippet = content.slice(0, 6_000);
  const res = await fetch(`${filterUrl.replace(/\/$/, '')}/detect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: snippet, operatingPoint: 'precise' }),
  });
  if (!res.ok) {
    throw new Error(`Privacy filter returned HTTP ${res.status}`);
  }
  const data = await res.json();
  for (const span of data.spans ?? []) {
    if (span.label === 'private_email' && isSyntheticTestEmail(span.text)) {
      continue;
    }
    findings.push({
      file: filePath,
      line: content.slice(0, span.start).split(/\r?\n/).length,
      label: span.label,
      rule: 'openai/privacy-filter',
      sample:
        span.text.length > 4
          ? `${span.text.slice(0, 2)}***${span.text.slice(-1)}`
          : '***',
      syntheticFixtureFile: syntheticFile,
    });
  }
  return findings;
}

async function main() {
  const args = process.argv.slice(2);
  const filesIdx = args.indexOf('--files');
  const useWorkingTree = args.includes('--working-tree');
  const strictSynthetic = args.includes('--include-synthetic');
  const filterUrlIdx = args.indexOf('--filter-url');
  const filterUrl = filterUrlIdx >= 0 ? args[filterUrlIdx + 1] : undefined;

  let targetFiles = [];
  let mode = 'staged';

  if (filesIdx >= 0) {
    mode = 'explicit';
    for (let i = filesIdx + 1; i < args.length; i++) {
      if (args[i].startsWith('--')) break;
      targetFiles.push(args[i]);
    }
  } else if (useWorkingTree) {
    mode = 'working-tree';
    targetFiles = getModifiedAndUntrackedFiles();
  } else {
    targetFiles = getStagedFiles();
  }

  const findings = [];
  let scannedFiles = 0;

  for (const rel of targetFiles) {
    const abs = path.resolve(rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) continue;
    // Skip binary files
    if (/\.(png|jpg|jpeg|webp|pdf|onnx|bin|ico|woff2?)$/i.test(rel)) continue;

    const content = fs.readFileSync(abs, 'utf8');
    scannedFiles += 1;
    findings.push(...scanText(rel, content));

    if (filterUrl && !isSyntheticFixtureFile(rel)) {
      findings.push(...(await scanWithLocalFilter(filterUrl, rel, content)));
    }
  }

  const actionable = strictSynthetic
    ? findings
    : findings.filter((f) => !f.syntheticFixtureFile);
  const syntheticSkipped = findings.filter((f) => f.syntheticFixtureFile);

  const report = {
    mode,
    scannedFiles,
    actionableFindingsCount: actionable.length,
    syntheticFixtureMatchesNoted: syntheticSkipped.length,
    actionableFindings: actionable,
    status: actionable.length === 0 ? 'clean' : 'review_required',
  };

  console.log(JSON.stringify(report, null, 2));

  if (actionable.length > 0) {
    process.exitCode = 1;
  }
}

void main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
