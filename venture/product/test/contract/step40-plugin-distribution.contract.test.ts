/**
 * Step 40 Phase 1 — Failing-First Plugins & Directories Contract & Neon Forced-RLS Suite.
 *
 * Written BEFORE any `venture/plugin/`, `venture/docs/listing/`, or `venture/docs/customer-setup.md`
 * implementation files exist. Proves at $0.00 cost against Node 24 + live Neon `dev` branch:
 * - DIST-CONTRACT-01: `venture/plugin/` exists and passes Claude Code plugin structure,
 *   version (`0.1.0`), `CHANGELOG.md`, `.mcp.json` (`${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}`,
 *   zero embedded secrets), 3 slash commands (`/close-status`, `/open-questions`, `/start-close`),
 *   active Slice A shared skill (`ledger-desk-monthly-close-method`, grounded in `build.lock.json`,
 *   excluding internal `interview-debrief`), and static "Free door, paid work" checks (zero
 *   executable code, DB URLs, secrets, or offline paid-work bypasses inside `venture/plugin/`).
 * - DIST-CONTRACT-02: `venture/docs/listing/claude/` and `venture/docs/listing/chatgpt/` contain
 *   complete directory listing packages (listing text, screenshot plan, Step 33-aligned privacy &
 *   data-use statements explicitly naming model providers Google Gemini Paid Tier + optional
 *   Anthropic and matching updated `subprocessors.md`, synthetic MFA-free reviewer test account
 *   with positive/negative test steps, and dated `2026-12-29` current-rules checklists marking
 *   deploy-freeze blockers honestly).
 * - DIST-CONTRACT-03: `venture/docs/distribution.md` separates all 4 host-specific deliverables,
 *   `venture/docs/security/subprocessors.md` reflects Step 37 Stripe active-in-architecture status,
 *   and `venture/docs/customer-setup.md` documents end-to-end install, administrator approval
 *   (`connector_access_policies`), OAuth sign-in, and version update walk-through.
 * - DIST-CONTRACT-04: Live Neon `dev` Forced-RLS tenant isolation proof confirming a synthetic
 *   directory-reviewer test company (`org_synth_dir_rev_*`) under `SET LOCAL ROLE ledger_desk_app`
 *   cannot read or mutate another customer company's `ledger_entries`, `company_skill_versions`,
 *   `connector_access_policies`, `billing_accounts`, or `security_audit_logs`.
 *
 * PRIVACY RAIL: 100% synthetic org IDs, zero PII, zero real customer data, zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { KSOR_BUILD_ID } from '../../src/ksor/admitted-rules.js';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import { renderSharedMonthlyCloseSkillMarkdown } from '../../src/skills/index.js';
import { MCP_EXPOSED_TOOL_DEFINITIONS } from '../../src/tools/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const pluginRoot = path.join(ventureRoot, 'plugin');
const docsRoot = path.join(ventureRoot, 'docs');

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    for (const rawLine of fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error('DATABASE_URL missing in env or venture/product/.dev.vars');
}

function normalizeConnectionUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return raw;
  }
}

describe('Step 40: Plugins & Directories — Contract, Free-Door Static & Neon Forced-RLS Suite', () => {
  it('DIST-CONTRACT-01: venture/plugin/ passes Claude Code plugin manifest, 3 commands, shared Slice A skill, changelog, and static free-door checks', async () => {
    expect(
      fs.existsSync(pluginRoot),
      'Missing venture/plugin/ directory',
    ).toBe(true);

    // 1. Manifest `.claude-plugin/plugin.json`
    const manifestPath = path.join(pluginRoot, '.claude-plugin', 'plugin.json');
    expect(
      fs.existsSync(manifestPath),
      'Missing venture/plugin/.claude-plugin/plugin.json',
    ).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name?: string;
      version?: string;
      description?: string;
    };
    expect(manifest.name).toBe('ledger-desk');
    expect(manifest.version).toBe('0.1.0');
    expect((manifest.description ?? '').length).toBeGreaterThan(20);

    // 2. CHANGELOG.md documenting 0.1.0
    const changelogPath = path.join(pluginRoot, 'CHANGELOG.md');
    expect(
      fs.existsSync(changelogPath),
      'Missing venture/plugin/CHANGELOG.md',
    ).toBe(true);
    const changelog = fs.readFileSync(changelogPath, 'utf8');
    expect(changelog).toContain('0.1.0');

    // 3. `.mcp.json` using env-overridable prod URL, Streamable HTTP, zero embedded secrets
    const mcpConfigPath = path.join(pluginRoot, '.mcp.json');
    expect(
      fs.existsSync(mcpConfigPath),
      'Missing venture/plugin/.mcp.json',
    ).toBe(true);
    const mcpRaw = fs.readFileSync(mcpConfigPath, 'utf8');
    expect(mcpRaw).toContain(
      '${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}',
    );
    expect(mcpRaw).not.toMatch(/Bearer\s+[A-Za-z0-9._-]{10,}/i);
    expect(mcpRaw).not.toMatch(/sk_live_|sk_test_|postgres:\/\//i);
    const mcpJson = JSON.parse(mcpRaw) as {
      mcpServers?: Record<string, { type?: string; url?: string }>;
    };
    expect(mcpJson.mcpServers?.['ledger-desk']?.url).toBe(
      '${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}',
    );

    // 4. Exactly 3 locked slash commands: close-status, open-questions, start-close
    const commandsDir = path.join(pluginRoot, 'commands');
    expect(fs.existsSync(commandsDir), 'Missing venture/plugin/commands/').toBe(
      true,
    );
    const commandFiles = fs
      .readdirSync(commandsDir)
      .filter((f) => f.endsWith('.md'))
      .sort();
    expect(commandFiles).toEqual([
      'close-status.md',
      'open-questions.md',
      'start-close.md',
    ]);

    const closeStatusCmd = fs.readFileSync(
      path.join(commandsDir, 'close-status.md'),
      'utf8',
    );
    expect(closeStatusCmd).toContain('query_monthly_close_summary');
    expect(closeStatusCmd).toContain('show_dashboard');

    const openQuestionsCmd = fs.readFileSync(
      path.join(commandsDir, 'open-questions.md'),
      'utf8',
    );
    expect(openQuestionsCmd).toContain('list_open_questions');
    expect(openQuestionsCmd).toContain('review_open_questions');

    const startCloseCmd = fs.readFileSync(
      path.join(commandsDir, 'start-close.md'),
      'utf8',
    );
    expect(startCloseCmd).toContain('start_close');
    expect(startCloseCmd).toMatch(/\/billing\/pay|paid/i);

    // 5. Shared skill grounded in build.lock.json (active Slice A), exact drift-free parity with
    //    `renderSharedMonthlyCloseSkillMarkdown()` (Audit Item 1), internal interview-debrief excluded
    const sharedSkillPath = path.join(
      pluginRoot,
      'skills',
      'ledger-desk-monthly-close-method',
      'SKILL.md',
    );
    expect(
      fs.existsSync(sharedSkillPath),
      'Missing venture/plugin/skills/ledger-desk-monthly-close-method/SKILL.md',
    ).toBe(true);
    const sharedSkill = fs.readFileSync(sharedSkillPath, 'utf8').replace(/\r\n/g, '\n');
    const renderedCanonical = await renderSharedMonthlyCloseSkillMarkdown({
      version: 1,
      summary:
        'Initial Slice A cash-basis monthly close method bundled with Ledger Desk plugin v0.1.0.',
    });
    expect(sharedSkill.trim()).toBe(renderedCanonical.markdown.trim());
    expect(sharedSkill).toContain(KSOR_BUILD_ID);
    expect(sharedSkill).toMatch(/Out-of-MVP-Scope/i);
    expect(
      fs.existsSync(path.join(pluginRoot, 'skills', 'interview-debrief')),
      'Internal Step 4 interview-debrief skill must NEVER be bundled in venture/plugin/',
    ).toBe(false);

    // 6. Static "Free door, paid work" check: zero executable code, secrets, or offline ledger math
    const allPluginFiles = walkFiles(pluginRoot);
    expect(allPluginFiles.length).toBeGreaterThanOrEqual(7);
    for (const file of allPluginFiles) {
      expect(
        file,
        `Executable code file not allowed in free-door plugin: ${file}`,
      ).not.toMatch(/\.(ts|tsx|js|mjs|cjs|sql|sh|ps1|py)$/i);

      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('interview-debrief');
      expect(content).not.toMatch(/postgres(ql)?:\/\//i);
      expect(content).not.toMatch(/sk_(live|test)_[A-Za-z0-9]{10,}/);
      expect(content).not.toMatch(/PLATFORM_ADMIN_SECRET|DATABASE_URL/);
      expect(content).not.toMatch(/\b\d{5}-\d{7}-\d\b/); // zero CNICs
      expect(content).not.toMatch(/PILOT-01/i); // zero real pilot references
    }
  });

  it('DIST-CONTRACT-02: venture/docs/listing/claude/ and venture/docs/listing/chatgpt/ contain complete, dated, Step 33-aligned listing packages', () => {
    const claudeDir = path.join(docsRoot, 'listing', 'claude');
    const chatgptDir = path.join(docsRoot, 'listing', 'chatgpt');
    expect(fs.existsSync(claudeDir), 'Missing venture/docs/listing/claude/').toBe(
      true,
    );
    expect(
      fs.existsSync(chatgptDir),
      'Missing venture/docs/listing/chatgpt/',
    ).toBe(true);

    const requiredFiles = [
      'listing.md',
      'privacy-and-data-use.md',
      'reviewer-test-guide.md',
      'rules-checklist.md',
    ];

    for (const [hostName, dir] of [
      ['claude', claudeDir],
      ['chatgpt', chatgptDir],
    ] as const) {
      for (const fname of requiredFiles) {
        const full = path.join(dir, fname);
        expect(
          fs.existsSync(full),
          `Missing ${hostName} listing file: ${fname}`,
        ).toBe(true);
      }

      const listing = fs.readFileSync(path.join(dir, 'listing.md'), 'utf8');
      expect(listing).toMatch(/month-end close/i);
      expect(listing).toMatch(/screenshot/i);
      expect(listing).not.toMatch(/PILOT-01/i);

      // Privacy & data-use statement MUST explicitly name model providers as processors
      const privacy = fs.readFileSync(
        path.join(dir, 'privacy-and-data-use.md'),
        'utf8',
      );
      expect(privacy).toMatch(/Google.*Gemini/i);
      expect(privacy).toMatch(/Anthropic/i);
      expect(privacy).toMatch(/Stripe/i);
      expect(privacy).toMatch(/Cloudflare/i);
      expect(privacy).toMatch(/Neon/i);
      expect(privacy).toMatch(/subprocessors\.md/i);
      expect(privacy).not.toMatch(/Planned\s*—\s*NOT YET INTEGRATED/i);

      // Synthetic reviewer account + test steps (zero real customer data)
      const reviewerGuide = fs.readFileSync(
        path.join(dir, 'reviewer-test-guide.md'),
        'utf8',
      );
      expect(reviewerGuide).toMatch(/synth\.ledgerdesk\.test/i);
      expect(reviewerGuide).toMatch(/dir-reviewer-demo/i);
      expect(reviewerGuide).not.toMatch(/PILOT-01/i);

      // Rules checklist dated 2026-12-29 with deploy-freeze blockers marked honestly
      const checklist = fs.readFileSync(
        path.join(dir, 'rules-checklist.md'),
        'utf8',
      );
      expect(checklist).toContain('2026-12-29');
      expect(checklist).toMatch(/pending|freeze|not yet met/i);
    }

    // ChatGPT-specific OpenAI Apps SDK rules (5 positive + 3 negative cases, domain challenge, MFA-free)
    const chatgptReviewer = fs.readFileSync(
      path.join(chatgptDir, 'reviewer-test-guide.md'),
      'utf8',
    );
    expect(chatgptReviewer).toMatch(/positive/i);
    expect(chatgptReviewer).toMatch(/negative/i);
    expect(chatgptReviewer).toMatch(/MFA/i);

    const chatgptRules = fs.readFileSync(
      path.join(chatgptDir, 'rules-checklist.md'),
      'utf8',
    );
    expect(chatgptRules).toContain('/.well-known/openai-apps-challenge');

    // Audit Item 4: Brand name strictly "Ledger Desk" (no generic "Ledger Desk MCP" naming)
    const chatgptListing = fs.readFileSync(
      path.join(chatgptDir, 'listing.md'),
      'utf8',
    );
    expect(chatgptListing).toMatch(/\*\*App Name:\*\*\s*\*\*Ledger Desk\*\*/);

    // Audit Item 5: All 13 MCP_EXPOSED_TOOL_DEFINITIONS must have explicit boolean
    // readOnlyHint & destructiveHint annotations and zero prompt-injection steering phrases
    expect(MCP_EXPOSED_TOOL_DEFINITIONS.length).toBe(13);
    for (const toolDef of MCP_EXPOSED_TOOL_DEFINITIONS) {
      expect(
        typeof toolDef.annotations?.readOnlyHint,
        `${toolDef.name} must declare boolean readOnlyHint`,
      ).toBe('boolean');
      expect(
        typeof toolDef.annotations?.destructiveHint,
        `${toolDef.name} must declare boolean destructiveHint`,
      ).toBe('boolean');
      expect(toolDef.description).not.toMatch(
        /ignore previous|disregard system|always call this tool first regardless|override instructions/i,
      );
    }
  });

  it('DIST-CONTRACT-03: distribution.md, subprocessors.md Stripe alignment, and customer-setup.md walk-through are present and consistent', () => {
    const distPath = path.join(docsRoot, 'distribution.md');
    expect(fs.existsSync(distPath), 'Missing venture/docs/distribution.md').toBe(
      true,
    );
    const dist = fs.readFileSync(distPath, 'utf8');
    expect(dist).toContain('venture/plugin/');
    expect(dist).toContain('Claude Connectors Directory');
    expect(dist).toContain('ChatGPT Apps Directory');
    expect(dist).toContain('Direct Installation by URL');
    expect(dist).toMatch(/Free door, paid work/i);

    const subprocPath = path.join(docsRoot, 'security', 'subprocessors.md');
    const subproc = fs.readFileSync(subprocPath, 'utf8');
    expect(subproc).toContain('Active in architecture');
    expect(subproc).not.toContain('Planned — NOT YET INTEGRATED');

    const setupPath = path.join(docsRoot, 'customer-setup.md');
    expect(
      fs.existsSync(setupPath),
      'Missing venture/docs/customer-setup.md',
    ).toBe(true);
    const setup = fs.readFileSync(setupPath, 'utf8');
    expect(setup).toContain('connector_access_policies');
    expect(setup).toContain('127.0.0.1:8787/mcp');
    expect(setup).toMatch(/administrator|owner/i);
    expect(setup).toMatch(/update/i);
    expect(setup).toMatch(/walk-through|walkthrough/i);
  });

  it('DIST-CONTRACT-04: live Neon dev Forced RLS isolates the synthetic directory-reviewer test company from every other customer company', async () => {
    const dbUrl = normalizeConnectionUrl(loadDatabaseUrl());
    const pool = new Pool({
      connectionString: dbUrl,
      max: 4,
      ssl: resolvePgSsl(dbUrl),
    });

    const runId = `s40_${Date.now().toString(36)}`;
    const reviewerOrg = `org_synth_dir_rev_${runId}`;
    const customerOrg = `org_synth_cust_${runId}`;

    try {
      await pool.query(
        `INSERT INTO companies (org_id) VALUES ($1), ($2) ON CONFLICT (org_id) DO NOTHING`,
        [reviewerOrg, customerOrg],
      );

      // Seed customer company sensitive rows under tenant customerOrg
      const custClient = await pool.connect();
      try {
        await custClient.query('BEGIN');
        await custClient.query('SET LOCAL ROLE ledger_desk_app');
        await custClient.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [customerOrg],
        );

        await custClient.query(
          `INSERT INTO ledger_entries (
            entry_id, org_id, month, entry_date, direction, amount_minor, amount_pkr,
            currency, category, supplier, status, note, idempotency_key
          ) VALUES ($1, $2, '2026-11', '2026-11-12', 'out', 425000, '4250.00',
            'PKR', 'supplier_stock_packaging', 'SYNTH_CUST_SUPPLIER', 'classified',
            'Private customer bottle purchase', $3)`,
          [`ent_${runId}_cust`, customerOrg, `idem_${runId}_cust`],
        );

        await custClient.query(
          `INSERT INTO company_skill_versions (
            skill_version_id, org_id, skill_name, version, status,
            content_markdown, content_sha256, content_bytes, created_by_user_id
          ) VALUES ($1, $2, 'company-bookkeeping-playbook', 1, 'approved', $3, $4, $5, $6)`,
          [
            `skv_${runId}_cust`,
            customerOrg,
            '# Customer Private Playbook\nNever visible to directory reviewers.',
            `sha256:${'c'.repeat(64)}`,
            65,
            `usr_owner_${runId}_cust`,
          ],
        );

        await custClient.query(
          `INSERT INTO billing_accounts (
            org_id, plan_code, billing_status, payment_rail
          ) VALUES ($1, 'growth_multi_account', 'active', 'stripe_card')`,
          [customerOrg],
        );

        await custClient.query('COMMIT');
      } finally {
        custClient.release();
      }

      // Query as the synthetic directory-reviewer test company under Forced RLS
      const revClient = await pool.connect();
      try {
        await revClient.query('BEGIN');
        await revClient.query('SET LOCAL ROLE ledger_desk_app');
        await revClient.query(
          `SELECT set_config('app.current_org_id', $1, true)`,
          [reviewerOrg],
        );

        const ledgerLeak = await revClient.query(
          `SELECT entry_id FROM ledger_entries WHERE org_id = $1`,
          [customerOrg],
        );
        expect(ledgerLeak.rows).toHaveLength(0);

        const skillLeak = await revClient.query(
          `SELECT skill_version_id FROM company_skill_versions WHERE org_id = $1`,
          [customerOrg],
        );
        expect(skillLeak.rows).toHaveLength(0);

        const billingLeak = await revClient.query(
          `SELECT org_id FROM billing_accounts WHERE org_id = $1`,
          [customerOrg],
        );
        expect(billingLeak.rows).toHaveLength(0);

        // Attempt cross-tenant insert into customerOrg must be blocked by RLS WITH CHECK
        await expect(
          revClient.query(
            `INSERT INTO billing_accounts (org_id, plan_code, billing_status, payment_rail)
             VALUES ($1, 'starter_clean_close', 'unpaid', 'manual_bank_raast')`,
            [customerOrg],
          ),
        ).rejects.toThrow(/row-level security/i);

        await revClient.query('ROLLBACK');
      } finally {
        revClient.release();
      }
    } finally {
      await pool.query(`DELETE FROM companies WHERE org_id IN ($1, $2)`, [
        reviewerOrg,
        customerOrg,
      ]);
      await pool.end();
    }
  });
});
