/**
 * Step 34 KSoR Build & Admitted-Rules Gate (`venture/product/scripts/check-ksor-build.mjs`).
 *
 * Runs both:
 * 1. `node venture/ksor/.agents/skills/format-checker/check.mjs` (full governance,
 *    frontmatter, approval-authority, and append-only takedown ledger validation).
 * 2. Real `ksor build` (`pnpm dlx @panaversity/ksor@0.0.61 build`) inside an isolated
 *    scratch copy under `.wrangler/ksor-build-check/` so `venture/ksor/build.lock.json`'s
 *    timestamp is never dirtied in Git, then compares the emitted `documents` manifest
 *    (path, sha256, status, admitted) strictly against committed `venture/ksor/build.lock.json`
 *    and the on-disk rule files in `venture/ksor/knowledge/rules/`.
 *
 * Fails with exit code 1 if any rule is malformed, unapproved, modified without updating
 * `build.lock.json`, or if any non-`stable` / non-`public` draft would leak into search.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');
const ksorRoot = path.resolve(productRoot, '../ksor');
const scratchRoot = path.join(
  os.tmpdir(),
  `ledger-desk-ksor-check-${process.pid}`,
);

function runCmd(command, args, cwd, label) {
  const res =
    command === 'node'
      ? spawnSync(process.execPath, args, {
          cwd,
          encoding: 'utf8',
          stdio: 'pipe',
        })
      : process.platform === 'win32'
        ? spawnSync('cmd.exe', ['/d', '/s', '/c', `${command} ${args.join(' ')}`], {
            cwd,
            encoding: 'utf8',
            stdio: 'pipe',
          })
        : spawnSync(command, args, {
            cwd,
            encoding: 'utf8',
            stdio: 'pipe',
          });

  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.status !== 0) {
    throw new Error(`${label} failed with exit code ${res.status ?? 1}`);
  }
}

function copyKsorForBuild(src, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const skipTop = new Set(['node_modules', 'system', '.git']);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipTop.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    fs.cpSync(srcPath, destPath, { recursive: true });
  }
}

function main() {
  console.log('=== Step 34 KSoR Build & Admitted-Rules Verification ===');

  // 1. Run format-checker directly against real venture/ksor/
  const checkerPath = path.join(
    ksorRoot,
    '.agents/skills/format-checker/check.mjs',
  );
  if (!fs.existsSync(checkerPath)) {
    throw new Error(`Missing KSoR format-checker at ${checkerPath}`);
  }
  runCmd('node', [checkerPath], ksorRoot, 'ksor format-checker');

  // 2. Read pinned @panaversity/ksor version from venture/ksor/package.json
  const ksorPkg = JSON.parse(
    fs.readFileSync(path.join(ksorRoot, 'package.json'), 'utf8'),
  );
  const ksorVersion = String(
    ksorPkg.dependencies?.['@panaversity/ksor'] ?? '0.0.61',
  );
  const committedLock = JSON.parse(
    fs.readFileSync(path.join(ksorRoot, 'build.lock.json'), 'utf8'),
  );

  // 3. Copy venture/ksor to scratch dir and run real `ksor build` via pnpm
  copyKsorForBuild(ksorRoot, scratchRoot);
  try {
    runCmd(
      'pnpm',
      ['dlx', `@panaversity/ksor@${ksorVersion}`, 'build'],
      scratchRoot,
      `pnpm dlx @panaversity/ksor@${ksorVersion} build`,
    );

    const freshLock = JSON.parse(
      fs.readFileSync(path.join(scratchRoot, 'build.lock.json'), 'utf8'),
    );

    const committedDocs = committedLock.documents ?? [];
    const freshDocs = freshLock.documents ?? [];

    if (committedDocs.length !== freshDocs.length) {
      throw new Error(
        `build.lock.json document count mismatch: committed=${committedDocs.length}, fresh ksor build=${freshDocs.length}`,
      );
    }

    let admittedCount = 0;
    let draftCount = 0;

    for (let i = 0; i < freshDocs.length; i++) {
      const cDoc = committedDocs[i];
      const fDoc = freshDocs[i];
      if (
        !cDoc ||
        cDoc.path !== fDoc.path ||
        cDoc.sha256 !== fDoc.sha256 ||
        cDoc.status !== fDoc.status ||
        JSON.stringify(cDoc.admitted) !== JSON.stringify(fDoc.admitted)
      ) {
        throw new Error(
          `build.lock.json drift detected at ${fDoc.path}: re-run ksor build and commit updated build.lock.json.`,
        );
      }

      if (fDoc.status === 'stable' && fDoc.admitted.includes('public')) {
        admittedCount += 1;
      } else {
        draftCount += 1;
      }

      // Verify on-disk rule bytes match lock SHA-256
      const diskPath = path.join(ksorRoot, 'knowledge', fDoc.path);
      const raw = fs.readFileSync(diskPath);
      const digestRaw = crypto.createHash('sha256').update(raw).digest('hex');
      const digestLf = crypto
        .createHash('sha256')
        .update(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
        .digest('hex');
      if (digestRaw !== fDoc.sha256 && digestLf !== fDoc.sha256) {
        throw new Error(
          `On-disk SHA-256 mismatch for ${fDoc.path}: lock=${fDoc.sha256}`,
        );
      }
    }

    if (admittedCount === 0 || draftCount > 0) {
      throw new Error(
        `Unexpected KSoR admission state: admitted=${admittedCount}, non-admitted=${draftCount}`,
      );
    }

    console.log(
      `KSOR BUILD GATE PASS: ${admittedCount} / ${freshDocs.length} rules admitted (stable + public), 0 drafts admitted, build.lock.json matches fresh ksor@${ksorVersion} build.`,
    );
  } finally {
    fs.rmSync(scratchRoot, { recursive: true, force: true });
  }
}

main();
