/**
 * Apply SQL migrations (`001_*.sql`, `002_*.sql`, ...) to the Neon dev branch.
 * Reads DATABASE_URL from git-ignored venture/product/.dev.vars (or process.env).
 * Never prints or logs connection strings.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.join(productRoot, '.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    const content = fs.readFileSync(devVarsPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) {
        return val;
      }
    }
  }
  throw new Error(
    'DATABASE_URL not found. Add your Neon dev branch connection string to git-ignored venture/product/.dev.vars.',
  );
}

const url = loadDatabaseUrl();
if (url.includes('user:password@ep-dev-branch') || url.includes('replace-with')) {
  throw new Error(
    'DATABASE_URL in venture/product/.dev.vars is still a placeholder. Replace it with your Neon dev branch URL first.',
  );
}

const migrationsDir = path.join(__dirname, 'migrations');
const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

let normalizedUrl = url;
let useSsl = true;
try {
  const parsed = new URL(url);
  parsed.searchParams.delete('channel_binding');
  normalizedUrl = parsed.toString();
  const isLoopback =
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === 'localhost' ||
    parsed.hostname === '::1';
  if (isLoopback && parsed.searchParams.get('sslmode')?.toLowerCase() === 'disable') {
    useSsl = false;
  }
} catch {
  // Keep original URL and strict TLS if non-standard
}

const client = new Client({
  connectionString: normalizedUrl,
  ssl: useSsl,
});

await client.connect();
try {
  for (const file of migrationFiles) {
    const sqlPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await client.query(sql);
    console.log(`Migration ${file} applied cleanly to Neon dev branch.`);
  }
} finally {
  await client.end();
}
