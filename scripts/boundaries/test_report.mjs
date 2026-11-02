// Tests for the module boundary report (AB#2914). Run: npm run test:boundaries
// (node --test). Builds a small fixture tree in a temp folder that breaks every
// wall once, plus imports that must stay allowed, and lints it with the real
// eslint.boundaries.config.mjs.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildReport, locate, parseArgs } from "./report.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const config = path.join(repo, "eslint.boundaries.config.mjs");

const FILES = {
  "tsconfig.json": JSON.stringify({
    compilerOptions: { baseUrl: ".", paths: { "@/*": ["./src/*"] }, jsx: "preserve", allowJs: true },
    include: ["src/**/*"],
  }),
  // legacy code
  "src/lib/legacy.ts": "export const legacy = 1;\n",
  // foundation/utilsx: W1 (imports b2c) + W5 (imports legacy); internal imports allowed
  "src/modules/foundation/utilsx/internal.ts": "export const internal = 1;\n",
  "src/modules/foundation/utilsx/index.ts": "export { internal } from './internal';\n",
  "src/modules/foundation/utilsx/a.ts":
    "import { x } from '@/modules/b2c/fooy';\nimport { legacy } from '@/lib/legacy';\nimport { internal } from './internal';\nexport const a = [x, legacy, internal];\n",
  "src/modules/foundation/utilsx/self.ts":
    "import { internal } from '@/modules/foundation/utilsx/internal';\nexport const s = internal;\n",
  // b2c/fooy: W4 (deep import of college); allowed: foundation + assessment-runner front doors
  "src/modules/b2c/fooy/index.ts": "export const x = 1;\n",
  "src/modules/b2c/fooy/deep.ts":
    "import { y } from '@/modules/college/barz/inner';\nimport { internal } from '@/modules/foundation/utilsx';\nimport { z } from '../../assessment-runner/kitx';\nexport const d = [y, internal, z];\n",
  // college/barz: W4 (imports b2c)
  "src/modules/college/barz/inner.ts": "export const y = 1;\n",
  "src/modules/college/barz/index.ts": "export { y } from './inner';\n",
  "src/modules/college/barz/q.ts": "import { x } from '@/modules/b2c/fooy';\nexport const q = x;\n",
  // assessment-runner/kitx: W2 (imports b2c)
  "src/modules/assessment-runner/kitx/index.ts": "import { x } from '@/modules/b2c/fooy';\nexport const z = x;\n",
  // candidate-features/cfx: W3 (imports college); allowed: assessment-runner
  "src/modules/candidate-features/cfx/index.ts":
    "import { y } from '@/modules/college/barz';\nimport { z } from '@/modules/assessment-runner/kitx';\nexport const c = [y, z];\n",
  // candidate-features/cfy: W3 via a MISSPELLED zone (src/modules/candiate)
  "src/modules/candidate-features/cfy/index.ts": "import { t } from '@/modules/candiate/typo';\nexport const c2 = t;\n",
  // W7: unknown zone (one file, no imports)
  "src/modules/candiate/typo/index.ts": "export const t = 1;\n",
  // W8: file directly in a zone folder, and directly in src/modules
  "src/modules/foundation/loose.ts": "export const loose = 1;\n",
  "src/modules/stray.ts": "export const stray = 1;\n",
  // W6 from legacy: one bridge, one non-bridge
  "src/lib/zzbridge.ts": "// @refactor-bridge (fixture)\nexport { internal } from '@/modules/foundation/utilsx/internal';\n",
  "src/lib/zznotbridge.ts": "export { internal } from '@/modules/foundation/utilsx/internal';\n",
  // parse error
  "src/lib/broken.ts": "export const = ;\n",
};

let dir;
let rep;

before(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "boundaries-test-"));
  for (const [rel, body] of Object.entries(FILES)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  // The plugin and the TS resolver work from process.cwd() (as with
  // `npm run lint:boundaries` from the repo root), so run from the fixture.
  const prev = process.cwd();
  process.chdir(dir);
  try {
    rep = await buildReport(dir, config);
  } finally {
    process.chdir(prev);
  }
});

after(() => rmSync(dir, { recursive: true, force: true }));

const at = (file) => rep.findings.filter((f) => f.file === file).map((f) => `${f.line}:${f.wall}`).sort();

test("every fixture file is linted", () => {
  assert.equal(rep.filesLinted, Object.keys(FILES).filter((f) => f.startsWith("src/")).length);
});

test("W1 + W5 in foundation; same-module imports are free", () => {
  assert.deepEqual(at("src/modules/foundation/utilsx/a.ts"), ["1:W1", "2:W5"]);
  assert.deepEqual(at("src/modules/foundation/utilsx/self.ts"), []);
});

test("W2 assessment-runner -> b2c", () => {
  assert.deepEqual(at("src/modules/assessment-runner/kitx/index.ts"), ["1:W2"]);
});

test("W3 candidate-features -> college, and -> a misspelled zone; -> assessment-runner allowed", () => {
  assert.deepEqual(at("src/modules/candidate-features/cfx/index.ts"), ["1:W3"]);
  assert.deepEqual(at("src/modules/candidate-features/cfy/index.ts"), ["1:W3"]);
});

test("W4 both ways; a deep wall breach is reported as the wall, not W6", () => {
  assert.deepEqual(at("src/modules/b2c/fooy/deep.ts"), ["1:W4"]);
  assert.deepEqual(at("src/modules/college/barz/q.ts"), ["1:W4"]);
});

test("W6 from legacy, bridges counted separately", () => {
  assert.deepEqual(at("src/lib/zzbridge.ts"), ["2:W6"]);
  assert.deepEqual(at("src/lib/zznotbridge.ts"), ["1:W6"]);
  assert.equal(rep.findings.find((f) => f.file === "src/lib/zzbridge.ts").bridge, true);
  assert.equal(rep.fromBridges, 1);
});

test("W7 unknown zone and W8 misplaced files are reported per file", () => {
  assert.deepEqual(at("src/modules/candiate/typo/index.ts"), ["1:W7"]);
  assert.deepEqual(at("src/modules/foundation/loose.ts"), ["1:W8"]);
  assert.deepEqual(at("src/modules/stray.ts"), ["1:W8"]);
});

test("allowed files have no findings", () => {
  for (const f of ["src/lib/legacy.ts", "src/modules/b2c/fooy/index.ts", "src/modules/college/barz/index.ts",
    "src/modules/foundation/utilsx/index.ts", "src/modules/foundation/utilsx/internal.ts"]) {
    assert.deepEqual(at(f), [], f);
  }
});

test("parse errors are listed with file and line", () => {
  assert.equal(rep.parseErrors, 1);
  assert.equal(rep.parseErrorList[0].file, "src/lib/broken.ts");
  assert.equal(rep.parseErrorList[0].line, 1);
  assert.ok(rep.parseErrorList[0].message.length > 0);
});

test("totals: 12 findings, 11 real", () => {
  assert.equal(rep.total, 12);
  assert.equal(rep.real, 11);
  assert.deepEqual(rep.byWall, { W1: 1, W2: 1, W3: 2, W4: 2, W5: 1, W6: 2, W7: 1, W8: 2 });
});

test("parseArgs", () => {
  assert.deepEqual(parseArgs([]), { jsonOut: null });
  assert.deepEqual(parseArgs(["--json", "out.json"]), { jsonOut: "out.json" });
  assert.ok(parseArgs(["--json"]).error);
  assert.ok(parseArgs(["--json", "--other"]).error);
  assert.ok(parseArgs(["--bogus"]).error);
});

test("locate", () => {
  const z = ["foundation", "b2c"];
  assert.equal(locate("/r", "/r/src/lib/a.ts", z).zone, "legacy");
  assert.equal(locate("/r", "/r/src/modules/b2c/m/a.ts", z).placement, undefined);
  assert.equal(locate("/r", "/r/src/modules/b2c/a.ts", z).placement, "W8");
  assert.equal(locate("/r", "/r/src/modules/a.ts", z).placement, "W8");
  assert.equal(locate("/r", "/r/src/modules/typo/m/a.ts", z).placement, "W7");
  assert.equal(locate("/r", "/r/src/modules/typo/a.ts", z).placement, "W7");
});
