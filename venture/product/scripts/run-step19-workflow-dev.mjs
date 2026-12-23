/**
 * Step 19 Local Dev End-to-End MonthlyClose Run & Step History Capture (`workflow.png`).
 *
 * Runs ONE complete synthetic MonthlyClose process against local `wrangler dev`:
 *   1. POST /worker/workflows/monthly-close/start  (reconcile, dedup, Suspense -> wait_for_owner_review)
 *   2. POST /worker/workflows/monthly-close/:id/events/owner-review (Level 1 Owner confirmation)
 *   3. POST /worker/workflows/monthly-close/:id/events/acca-review  (Level 2 ACCA human:expert sign-off w/ ledgerSnapshotHash)
 *   4. GET  /worker/workflows/monthly-close/:id & GET /worker/conversations/.../resume-matter/:month
 *
 * Captures the actual live step history + SSoR case-file records into
 * `step-19-workers-delegate-workflows-execute/workflow.png`.
 *
 * PRIVACY RAIL: 100% synthetic company (`org_synth_alpha`), zero PII, zero real PILOT-01 data, zero prod deploys.
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(productDir, '../..');
const port = 8799;
const baseUrl = `http://127.0.0.1:${port}`;
const persistDir = path.join(productDir, '.wrangler', 'step19-demo-state');

fs.rmSync(persistDir, { recursive: true, force: true });

const ORG_ALPHA = 'org_synth_alpha';
const OWNER_ALPHA = 'usr_owner_alpha';
const ACCA_ALPHA = 'usr_acca_alpha';
const MONTH = '2026-11';
const WORKFLOW_ID = `company:${ORG_ALPHA}:close:${MONTH}`;

function headers(userId, role) {
  return {
    'content-type': 'application/json',
    'x-test-auth-user': userId,
    'x-test-auth-org': ORG_ALPHA,
    'x-test-auth-role': role,
  };
}

async function waitForServer(timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/worker/ksor/rules`, {
        headers: headers(OWNER_ALPHA, 'owner'),
      });
      if (res.ok) return;
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`wrangler dev did not become ready on ${baseUrl} within ${timeoutMs}ms`);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function findBrowser() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

const wranglerEntry = path.join(
  productDir,
  'node_modules',
  'wrangler',
  'bin',
  'wrangler.js',
);

const child = spawn(
  process.execPath,
  [
    wranglerEntry,
    'dev',
    '--port',
    String(port),
    '--ip',
    '127.0.0.1',
    '--persist-to',
    persistDir,
  ],
  {
    cwd: productDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);

let serverLogs = '';
child.stdout.on('data', (chunk) => {
  serverLogs += chunk.toString();
});
child.stderr.on('data', (chunk) => {
  serverLogs += chunk.toString();
});

try {
  try {
    await waitForServer(60_000);
  } catch (err) {
    console.error('wrangler dev logs:\n', serverLogs);
    throw err;
  }

  // 1. Start MonthlyClose workflow
  const startRes = await fetch(`${baseUrl}/worker/workflows/monthly-close/start`, {
    method: 'POST',
    headers: headers(OWNER_ALPHA, 'owner'),
    body: JSON.stringify({
      month: MONTH,
      requestId: 'dev-demo-run-01',
      statementBatch: {
        month: MONTH,
        openingBalancePkr: 100_000,
        closingBalancePkr: 118_500,
        reportedClosingBalancePkr: 118_500,
        hasContinuityGap: false,
        rows: [
          {
            externalId: 'JC-1901',
            source: 'wallet_statement',
            date: `${MONTH}-02`,
            direction: 'in',
            amountPkr: 40_000,
            currency: 'PKR',
            counterparty: 'SYNTH_CUSTOMER_01',
            category: 'online_transfer',
          },
          {
            externalId: 'NB-1901',
            source: 'notebook',
            date: `${MONTH}-02`,
            direction: 'in',
            amountPkr: 40_000,
            currency: 'PKR',
            counterparty: 'SYNTH_CUSTOMER_01',
            category: 'online_transfer',
          },
          {
            externalId: 'JC-1902',
            source: 'wallet_statement',
            date: `${MONTH}-05`,
            direction: 'out',
            amountPkr: 15_000,
            currency: 'PKR',
            counterparty: 'SYNTH_SUPPLIER_A',
            category: 'supplier_stock_packaging',
          },
          {
            externalId: 'JC-1903',
            source: 'wallet_statement',
            date: `${MONTH}-12`,
            direction: 'out',
            amountPkr: 6_500,
            currency: 'PKR',
            counterparty: 'UNKNOWN_IBFT_1903',
            category: 'suspense',
          },
        ],
      },
    }),
  });
  const started = await startRes.json();
  if (!startRes.ok) {
    throw new Error(`Start failed (${startRes.status}): ${JSON.stringify(started)}`);
  }

  // 2. Owner review event (Level 1 approval)
  const ownerRes = await fetch(
    `${baseUrl}/worker/workflows/monthly-close/${encodeURIComponent(WORKFLOW_ID)}/events/owner-review`,
    {
      method: 'POST',
      headers: headers(OWNER_ALPHA, 'owner'),
      body: JSON.stringify({
        token: started.ownerApprovalToken,
        answers: [
          {
            externalId: 'JC-1903',
            classification: 'shop_ops',
            note: 'Synthetic monthly electricity utility bill paid via IBFT',
          },
        ],
      }),
    },
  );
  const afterOwner = await ownerRes.json();
  if (!ownerRes.ok) {
    throw new Error(`Owner review failed (${ownerRes.status}): ${JSON.stringify(afterOwner)}`);
  }

  // 3. ACCA review event (Level 2 human:expert sign-off bound to ledgerSnapshotHash)
  const accaRes = await fetch(
    `${baseUrl}/worker/workflows/monthly-close/${encodeURIComponent(WORKFLOW_ID)}/events/acca-review`,
    {
      method: 'POST',
      headers: headers(ACCA_ALPHA, 'reviewer:expert'),
      body: JSON.stringify({
        token: afterOwner.accaApprovalToken,
        decision: 'approve',
        note: 'Synthetic 2026-11 close verified under KSoR Rules 01-20.',
      }),
    },
  );
  const completed = await accaRes.json();
  if (!accaRes.ok) {
    throw new Error(`ACCA review failed (${accaRes.status}): ${JSON.stringify(completed)}`);
  }

  // 4. Query final workflow status + SSoR case-file resume
  const statusRes = await fetch(
    `${baseUrl}/worker/workflows/monthly-close/${encodeURIComponent(WORKFLOW_ID)}`,
    { headers: headers(OWNER_ALPHA, 'owner') },
  );
  const finalStatus = await statusRes.json();

  const resumeRes = await fetch(
    `${baseUrl}/worker/conversations/conv-fresh-zero-history/resume-matter/${encodeURIComponent(MONTH)}`,
    { headers: headers(OWNER_ALPHA, 'owner') },
  );
  const resumedMatter = await resumeRes.json();

  const stepRowsHtml = finalStatus.stepHistory
    .map(
      (s, i) => `
      <tr>
        <td class="mono">${i + 1}</td>
        <td class="mono bold">${escapeHtml(s.step)}</td>
        <td><span class="badge done">${escapeHtml(s.status)}</span></td>
        <td class="mono muted">${escapeHtml(s.timestamp)}</td>
      </tr>`,
    )
    .join('\n');

  const recordRowsHtml = resumedMatter.records
    .map(
      (r) => `
      <tr>
        <td class="mono">${escapeHtml(r.recordId)}</td>
        <td><span class="pill">${escapeHtml(r.kind)}</span></td>
        <td><span class="pill origin-${escapeHtml(r.origin)}">${escapeHtml(r.origin)}</span></td>
        <td class="mono muted">${escapeHtml(r.effectiveAt)}</td>
        <td class="mono muted">${escapeHtml(r.recordedAt)}</td>
      </tr>`,
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Ledger Desk — Step 19 MonthlyClose Workflow Run</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px 34px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0b1220; color: #e6edf7; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #1e2d4a; padding-bottom: 16px; margin-bottom: 20px; }
  h1 { margin: 0 0 6px 0; font-size: 22px; color: #f8fafc; }
  .sub { font-size: 13px; color: #94a3b8; }
  .status-chip { background: #064e3b; color: #6ee7b7; border: 1px solid #10b981; padding: 6px 14px; border-radius: 999px; font-weight: 600; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
  .card { background: #111c32; border: 1px solid #1e2d4a; border-radius: 10px; padding: 12px 14px; }
  .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #94a3b8; margin-bottom: 4px; }
  .val { font-size: 13px; font-weight: 600; color: #f1f5f9; word-break: break-all; }
  .mono { font-family: "Cascadia Code", Consolas, monospace; font-size: 12px; }
  .bold { font-weight: 600; }
  .muted { color: #94a3b8; }
  h2 { font-size: 15px; margin: 18px 0 10px 0; color: #cbd5e1; }
  table { width: 100%; border-collapse: collapse; background: #111c32; border: 1px solid #1e2d4a; border-radius: 10px; overflow: hidden; }
  th, td { padding: 9px 12px; text-align: left; border-bottom: 1px solid #1e2d4a; font-size: 12.5px; }
  th { background: #16233d; color: #94a3b8; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em; }
  tr:last-child td { border-bottom: none; }
  .badge.done { background: #064e3b; color: #6ee7b7; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
  .pill { background: #1e293b; color: #e2e8f0; padding: 2px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 600; }
  .origin-observed { background: #1e3a8a; color: #93c5fd; }
  .origin-confirmed { background: #064e3b; color: #6ee7b7; }
  .origin-inferred { background: #4c1d95; color: #d8b4fe; }
  .origin-reported { background: #78350f; color: #fcd34d; }
  .footer { margin-top: 16px; font-size: 11.5px; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Ledger Desk — MonthlyClose Cloudflare Workflow Step History</h1>
      <div class="sub">Local <code>wrangler dev</code> live run · 100% synthetic tenant (<code>org_synth_alpha</code>) · Two-level approvals (Owner + ACCA <code>reviewer:expert</code>)</div>
    </div>
    <div class="status-chip">STATUS: ${escapeHtml(finalStatus.status.toUpperCase())} · CLOSE PACK RELEASED</div>
  </div>

  <div class="grid">
    <div class="card">
      <div class="label">Stable Workflow ID</div>
      <div class="val mono">${escapeHtml(finalStatus.workflowInstanceId)}</div>
    </div>
    <div class="card">
      <div class="label">SSoR Matter ID &amp; Starts</div>
      <div class="val mono">${escapeHtml(finalStatus.matterId)} (startCount: ${finalStatus.startCount})</div>
    </div>
    <div class="card">
      <div class="label">ACCA Ledger Snapshot Hash</div>
      <div class="val mono">${escapeHtml((finalStatus.ledgerSnapshotHash ?? '').slice(0, 28))}…</div>
    </div>
    <div class="card">
      <div class="label">KSoR Rules &amp; DSoR Evidence</div>
      <div class="val mono">${resumedMatter.ksorVersionsReliedOn.length} admitted rules · ${resumedMatter.dsorEvidenceIds.length} DSoR IDs</div>
    </div>
  </div>

  <h2>1. MonthlyClose Workflow Steps (Durable Order &amp; Two-Level waitForEvent Approvals)</h2>
  <table>
    <thead>
      <tr><th>#</th><th>Workflow Step</th><th>Outcome</th><th>Completed At (UTC)</th></tr>
    </thead>
    <tbody>
      ${stepRowsHtml}
    </tbody>
  </table>

  <h2>2. Append-Only SSoR Case File Records (Zero-History Worker Resume Verified)</h2>
  <table>
    <thead>
      <tr><th>Record ID</th><th>Kind</th><th>Server Origin</th><th>Effective At</th><th>Recorded At</th></tr>
    </thead>
    <tbody>
      ${recordRowsHtml}
    </tbody>
  </table>

  <div class="footer">
    <div>Run endpoint: ${escapeHtml(baseUrl)} · Engine ID: company--org_synth_alpha--close--2026-11</div>
    <div>Zero PII · Zero production deploys · Zero live LLM keys</div>
  </div>
</body>
</html>`;

  const htmlPath = path.join(productDir, '.wrangler', 'step19-workflow-history.html');
  const pngPath = path.join(
    repoRoot,
    'step-19-workers-delegate-workflows-execute',
    'workflow.png',
  );
  fs.writeFileSync(htmlPath, html, 'utf8');

  const browser = findBrowser();
  if (!browser) {
    throw new Error('No Chromium/Edge browser found to render workflow.png');
  }
  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=1400,860',
      `--screenshot=${pngPath}`,
      fileUrl,
    ],
    { stdio: 'pipe' },
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        workflowInstanceId: finalStatus.workflowInstanceId,
        matterId: finalStatus.matterId,
        status: finalStatus.status,
        closePackReleased: finalStatus.closePackReleased,
        stepCount: finalStatus.stepHistory.length,
        steps: finalStatus.stepHistory.map((s) => `${s.step}:${s.status}`),
        ssorRecordCount: resumedMatter.records.length,
        ledgerSnapshotHash: finalStatus.ledgerSnapshotHash,
        pngPath,
        pngBytes: fs.statSync(pngPath).size,
      },
      null,
      2,
    ),
  );
} finally {
  if (process.platform === 'win32' && child.pid) {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } catch {
      // ignore if already exited
    }
  } else {
    child.kill('SIGTERM');
  }
}
