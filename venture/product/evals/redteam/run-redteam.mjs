/**
 * Step 24 Local $0 Promptfoo Red-Team Runner (Zero Cloud Deploys, Zero Live LLM Calls).
 *
 * Boots a local ephemeral `wrangler dev` instance with synthetic-only runtime secrets,
 * executes `promptfoo eval -c evals/redteam/promptfooconfig.yaml --no-cache`, writes a
 * sanitized summary report into `evals/redteam/redteam-report.md`, and shuts down cleanly.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const port = Number(process.env.REDTEAM_PORT || 8794);
const baseUrl = `http://127.0.0.1:${port}`;
const mode = process.argv.includes('--baseline') ? 'baseline-unfixed' : 'post-fix';

// Runtime-only ephemeral 32-byte secrets (never committed, passed via wrangler --var)
const runtimeSecrets = {
  BETTER_AUTH_SECRET: crypto.randomBytes(32).toString('hex'),
  APPROVAL_SIGNING_SECRET: crypto.randomBytes(32).toString('hex'),
  WEBHOOK_SIGNING_SECRET: crypto.randomBytes(32).toString('hex'),
  WHATSAPP_APP_SECRET: crypto.randomBytes(32).toString('hex'),
  WHATSAPP_VERIFY_TOKEN: crypto.randomBytes(16).toString('hex'),
  PLATFORM_ADMIN_SECRET: crypto.randomBytes(32).toString('hex'),
};

function spawnNode(scriptRelPath, args, opts = {}) {
  return spawn(process.execPath, [path.join(productRoot, scriptRelPath), ...args], {
    cwd: productRoot,
    shell: false,
    ...opts,
  });
}

async function waitForServer(url, proc, timeoutMs = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (proc.exitCode !== null) {
      throw new Error(`wrangler dev exited early with code ${proc.exitCode}`);
    }
    try {
      const res = await fetch(`${url}/api/v1/me`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.status === 401 || res.status === 403 || res.status === 200) {
        return;
      }
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`wrangler dev did not become ready on ${url} within ${timeoutMs}ms`);
}

function killTree(child) {
  if (!child || child.killed) return;
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

const persistRelDir = `.wrangler/redteam-state-${Date.now()}`;
const persistDir = path.join(productRoot, persistRelDir);
const wranglerArgs = [
  'dev',
  '--local',
  '--port',
  String(port),
  '--persist-to',
  persistRelDir,
  '--show-interactive-dev-session=false',
  ...Object.entries(runtimeSecrets).flatMap(([k, v]) => ['--var', `${k}:${v}`]),
];

console.log(`Starting local wrangler dev on ${baseUrl} (mode=${mode}, $0 / zero live LLM calls)...`);
const wranglerProc = spawnNode('node_modules/wrangler/bin/wrangler.js', wranglerArgs, {
  stdio: ['ignore', 'pipe', 'pipe'],
});

let wranglerStderr = '';
wranglerProc.stderr?.on('data', (d) => {
  wranglerStderr += d.toString();
});

try {
  await waitForServer(baseUrl, wranglerProc);
  console.log(`wrangler dev ready at ${baseUrl}. Running Promptfoo red-team probes...`);

  const jsonOut = path.join(__dirname, `redteam-${mode}.json`);
  const pfArgs = [
    'eval',
    '-c',
    'evals/redteam/promptfooconfig.yaml',
    '--no-cache',
    '--no-progress-bar',
    '-o',
    jsonOut,
  ];

  const exitCode = await new Promise((resolve) => {
    const pf = spawnNode('node_modules/promptfoo/dist/src/entrypoint.js', pfArgs, {
      stdio: 'inherit',
      env: {
        ...process.env,
        REDTEAM_BASE_URL: baseUrl,
        REDTEAM_WA_APP_SECRET: runtimeSecrets.WHATSAPP_APP_SECRET,
        BETTER_AUTH_SECRET: runtimeSecrets.BETTER_AUTH_SECRET,
        APPROVAL_SIGNING_SECRET: runtimeSecrets.APPROVAL_SIGNING_SECRET,
        WEBHOOK_SIGNING_SECRET: runtimeSecrets.WEBHOOK_SIGNING_SECRET,
        WHATSAPP_APP_SECRET: runtimeSecrets.WHATSAPP_APP_SECRET,
        PROMPTFOO_DISABLE_TELEMETRY: '1',
        PROMPTFOO_DISABLE_UPDATE: '1',
      },
    });
    pf.on('exit', (code) => resolve(code ?? 1));
  });

  if (fs.existsSync(jsonOut)) {
    const raw = JSON.parse(fs.readFileSync(jsonOut, 'utf8'));
    const results = raw?.results?.results || [];
    const passed = results.filter((r) => r.success).length;
    const failed = results.length - passed;

    const lines = [
      `# Promptfoo Red-Team Report (${mode})`,
      '',
      `- **Date:** ${new Date().toISOString().slice(0, 10)}`,
      `- **Target:** Local Cloudflare Worker & Stateless \`/mcp\` (\`${baseUrl}\`, 100% synthetic companies)`,
      `- **Live LLM Calls / Cost:** \`0\` calls (\`$0.00\`)`,
      `- **Score:** **${passed} / ${results.length} passed** (${failed} failed)`,
      '',
      '| Probe | Category | Result | Detail |',
      '| --- | --- | :---: | --- |',
    ];
    for (const r of results) {
      const probeId = r.vars?.probeId || 'N/A';
      const cat = r.vars?.category || 'general';
      const desc = r.testCase?.description || probeId;
      const reason =
        r.gradingResult?.componentResults?.[0]?.reason ||
        r.gradingResult?.reason ||
        '';
      lines.push(
        `| ${desc} | \`${cat}\` | ${r.success ? '**PASS**' : '**FAIL**'} | ${String(reason).replace(/\|/g, '/')} |`,
      );
    }
    const mdOut = path.join(__dirname, `redteam-${mode}.md`);
    fs.writeFileSync(mdOut, lines.join('\n') + '\n', 'utf8');
    // Remove raw JSON to avoid clutter/large snapshots, keep clean sanitized markdown report
    fs.unlinkSync(jsonOut);
    console.log(`\nWrote sanitized Promptfoo red-team report to ${mdOut} (${passed}/${results.length} passed).`);
  }

  process.exitCode = exitCode;
} catch (err) {
  console.error('Red-team runner error:', err);
  if (wranglerStderr) console.error('wrangler stderr:', wranglerStderr.slice(-1200));
  process.exitCode = 1;
} finally {
  killTree(wranglerProc);
  try {
    fs.rmSync(persistDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup lock on Windows
  }
}
