// Rebuilds worker.js from the sources in this folder (worker-entry.ts.txt + src/*.ts.txt), using the esbuild that is already
// in node_modules. Run from the repo root:   node public/avatar/own2d/visemes/build-worker.mjs
// The sources are kept as .txt so the app's TypeScript build does not compile them; they are copied to a temp folder as .ts first.
import { build } from 'esbuild';
import { mkdtempSync, mkdirSync, copyFileSync, readdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE_COMMIT = '6733a80';   // talking-avatar commit the three src files were copied from
const work = mkdtempSync(join(tmpdir(), 'viseme-worker-'));
try {
  mkdirSync(join(work, 'src'));
  for (const f of readdirSync(join(here, 'src'))) copyFileSync(join(here, 'src', f), join(work, 'src', f.replace(/\.txt$/, '')));
  copyFileSync(join(here, 'worker-entry.ts.txt'), join(work, 'worker-entry.ts'));
  const out = join(work, 'worker.js');
  await build({ absWorkingDir: work, entryPoints: ['worker-entry.ts'], bundle: true, format: 'iife', target: 'es2020', outfile: out, logLevel: 'warning' });   // work dir = cwd keeps esbuild's path comments stable
  const banner =
    `// GENERATED - do not edit. Built by build-worker.mjs from worker-entry.ts.txt and src/*.ts.txt (the talking-avatar project's\n` +
    `// visemeDetector, visemeModel and resampler, commit ${SOURCE_COMMIT}). MIT License, see LICENSE in this folder.\n`;
  writeFileSync(join(here, 'worker.js'), banner + readFileSync(out, 'utf8'));
  console.log('worker.js written');
} finally {
  rmSync(work, { recursive: true, force: true });
}
