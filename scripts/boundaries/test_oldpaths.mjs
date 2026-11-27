// node:test for the Stage 5 old-path ratchet, scripts/boundaries/oldpaths.mjs (plan sec. 5, G1-G6).
// It runs in the REQUIRED `Lint and Build` check: test_report.mjs imports this file, and the workflow's
// "Module boundaries" step runs `node --test scripts/boundaries/test_report.mjs` (npm run test:boundaries).
// Alone: node --test scripts/boundaries/test_oldpaths.mjs
// Each case builds a small git repo in a temp folder (base commit, PR branches, merges, reverts) and runs the real gate.
// (Named test_*.mjs, not *.test.mjs, so vitest does not collect this node:test file.)
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { analyzeFile, gate, loadTs, parseArgs, resolver, run, textSurfaceUses } from "./oldpaths.mjs";
import { isBridgeText } from "./report.mjs";

const MARK = "// @refactor-bridge AB#1: moved to src/modules/foundation/util/real.ts - delete in Stage 5\n";
const BASE_FILES = {
  "package.json": JSON.stringify({ name: "fixture", scripts: { lint: "eslint src" } }, null, 2),
  "src/modules/foundation/util/real.ts": "export const real = 1;\nexport default function f() { return real; }\n",
  "src/modules/foundation/util/doors/real.ts": "export * from '../real';\n",
  "src/lib/old.ts": `${MARK}export * from "@/modules/foundation/util/real";\nexport { default } from "@/modules/foundation/util/real";\n`,
  "src/lib/other.ts": "export const other = 2;\n",
  "src/app/feature.ts": "import { real } from '@/lib/old';\nimport { other } from '@/lib/other';\nexport const feature = () => real + other;\n",
  "src/app/page.tsx": "import { feature } from '../app/feature';\nexport default function Page() { return feature(); }\n",
  "src/tests/unit/feature.test.ts":
    "import { vi, it, expect } from 'vitest';\nvi.mock('@/lib/old', () => ({ real: 5 }));\nimport { feature } from '@/app/feature';\nit('x', () => expect(feature()).toBe(7));\n",
  "src/tests/unit/refactor/oldBridge.test.ts": "import * as old from '@/lib/old';\nexport const o = old;\n",
};

const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
  "-c", "core.autocrlf=false", ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const put = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    if (body === null) { rmSync(path.join(dir, rel), { force: true }); continue; }
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
};
const commit = (dir, files, msg = "c") => { put(dir, files); git(dir, "add", "-A"); git(dir, "commit", "-q", "--allow-empty", "-m", msg); return git(dir, "rev-parse", "HEAD"); };
function repo(files = BASE_FILES) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "oldpaths-test-"));
  dirs.push(dir);
  git(dir, "init", "-q");
  git(dir, "checkout", "-q", "-b", "main");
  commit(dir, files, "base");
  return dir;
}
/** A PR: branch off main, commit `files`, return { base, head } without merging. */
const pr = (dir, name, files) => {
  git(dir, "checkout", "-q", "-b", name, "main");
  const head = commit(dir, files, name);
  git(dir, "checkout", "-q", "main");
  return { base: git(dir, "rev-parse", "main"), head };
};
/** Merge a PR branch into main with a merge commit (the repo's rule); returns the merge SHA. */
const merge = (dir, name) => { git(dir, "merge", "-q", "--no-ff", "-m", `Merge ${name}`, name); return git(dir, "rev-parse", "HEAD"); };
const check = (dir, p) => gate({ root: dir, base: p.base, head: p.head });
const rules = (res) => [...new Set(res.errors.map((e) => e.rule))].sort();

test("oldpaths: the bridge rule is report.mjs isBridgeText (first 5 lines)", () => {
  assert.equal(isBridgeText(MARK), true);
  assert.equal(isBridgeText(`"use client";\n${MARK}`), true);
  assert.equal(isBridgeText(`1\n2\n3\n4\n5\n${MARK}`), false);
  assert.equal(isBridgeText(undefined), false);
});

test("oldpaths: every use kind is found (AST), comments are not", () => {
  const ts = loadTs();
  const files = new Set(Object.keys(BASE_FILES));
  const ctx = { ts, resolve: resolver(files), isBridge: (p) => p === "src/lib/old.ts", fsDirs: new Set(["src/lib"]), underDirs: new Set(["src/lib"]), rootDirs: new Set(["src", "src/lib"]) };
  const src = [
    "// import x from '@/lib/old';",
    "import type { T } from '@/lib/old';",
    "export { real } from '../lib/old';",
    "import y = require('@/lib/old');",
    "type M = typeof import('@/lib/old');",
    "const p = import('@/lib/old');",
    "const r = require('src/lib/old');",
    "vi.mock('@/lib/old');",
    "vi.doMock('@/lib/old', () => ({}));",
    "jest.unmock('@/lib/old');",
    "const a = vi.importActual('@/lib/old');",
    "const OLD = '@/lib/old';",
    "vi.mock(`${OLD}`);",
    "const s = 'lib/old.ts';",
    "const f = readFileSync(join(process.cwd(), 'src', 'lib', 'old.ts'));",
    "const d = readdirSync(path.join(__dirname, '..', 'lib'));",
    "const q = readdirSync('src/lib');",
    "const c = import(`@/lib/${name}`);",
    "import j from '@/lib/old.js';",
    "const u = new URL('../lib/old.ts', import.meta.url);",
    "const r2 = readFileSync('./src/lib/old.ts');",
    "const LIB = '@/lib';",
    "const c2 = import(`${LIB}/${name}`);",
    "const c3 = import(`@/${name}`);",
  ].join("\n");
  const r = analyzeFile("src/app/uses.ts", src, ctx);
  assert.deepEqual(r.uses.map((u) => `${u.line}:${u.kind}:${u.old}`), [
    "2:import:src/lib/old.ts", "3:export-from:src/lib/old.ts", "4:require:src/lib/old.ts", "5:typeof-import:src/lib/old.ts",
    "6:dynamic-import:src/lib/old.ts", "7:require:src/lib/old.ts", "8:mock:src/lib/old.ts", "9:mock:src/lib/old.ts", "10:mock:src/lib/old.ts",
    "11:actual:src/lib/old.ts", "12:string:src/lib/old.ts", "13:mock:src/lib/old.ts", "14:string:src/lib/old.ts", "15:fs:src/lib/old.ts",
    "16:fs:src/lib/", "17:fs:src/lib/", "19:import:src/lib/old.ts", "20:string:src/lib/old.ts", "21:string:src/lib/old.ts",
  ]);
  assert.deepEqual(r.computed.map((c) => `${c.line}:${c.kind}:${c.dir}`),
    ["18:dynamic-import:src/lib/", "23:dynamic-import:src/lib/", "24:dynamic-import:src/"], "leading const spans fold; \"@/\" is the src root");
  assert.equal(r.uses[0].typeOnly, true, "import type is a use too");
  assert.equal(src.slice(r.uses[0].start, r.uses[0].end), "'@/lib/old'", "span = the string literal, quotes included");
});

test("oldpaths: text surfaces - package.json scripts, workflow run: lines and dockerfile; comments skipped", () => {
  const ts = loadTs();
  const ctx = { ts, resolve: resolver(new Set(["src/lib/old.ts"])), isBridge: (p) => p === "src/lib/old.ts", fsDirs: new Set(["src/lib"]), underDirs: new Set(["src/lib"]), rootDirs: new Set(["src", "src/lib"]) };
  const wf = "jobs:\n  a:\n    steps:\n      - name: src/lib/old.ts in a name is not run\n      - run: |\n          # node src/lib/old.ts\n          node src/lib/old.ts\n      - run: cat src/lib/old.ts\n";
  assert.deepEqual(textSurfaceUses(".github/workflows/x.yml", wf, ctx).uses.map((u) => u.line), [7, 8]);
  const pkg = JSON.stringify({ description: "src/lib/old.ts", scripts: { a: "tsx src/lib/old.ts" } }, null, 2);
  assert.deepEqual(textSurfaceUses("package.json", pkg, ctx).uses.map((u) => u.spec), ["src/lib/old.ts"]);
  assert.equal(textSurfaceUses("package.json", pkg, ctx).uses.length, 1, "only script values count");
  assert.deepEqual(textSurfaceUses("dockerfile", "# COPY src/lib/old.ts\nCOPY src/lib/old.ts /x\n", ctx).uses.map((u) => u.line), [2]);
});

test("oldpaths: CLI arguments", () => {
  assert.deepEqual(parseArgs(["gate", "--base", "abc"]), { cmd: "gate", head: "HEAD", base: "abc" });
  assert.match(parseArgs(["gate"]).error, /--base/);
  assert.match(parseArgs(["nope"]).error, /unknown command/);
  assert.match(parseArgs(["gate", "--base"]).error, /needs a value/);
  assert.match(parseArgs(["scan", "--base", "x"]).error, /work tree only/);
  const lines = [];
  assert.equal(run(["bogus"], process.cwd(), (l) => lines.push(l)), 2);
});

test("report.mjs as the CLI entry loads the old-path counter and exits (no import cycle under its top-level await)", () => {
  // report.mjs imports oldpaths.mjs while its own top-level await is pending: a static import back from a Stage 5 module would
  // deadlock (node exit 13), which only the real CLI entry shows (test_report.mjs imports report.mjs, so it cannot see it).
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const f of ["oldpaths.mjs", "stage5-rewire.mjs", "stage5-rows.mjs", "bridge-rule.mjs"]) {
    assert.doesNotMatch(readFileSync(path.join(here, f), "utf8"), /from\s+["']\.\/report\.mjs["']/, `${f} must not import report.mjs`);
  }
  const dir = mkdtempSync(path.join(os.tmpdir(), "oldpaths-report-entry-"));
  dirs.push(dir);
  writeFileSync(path.join(dir, "eslint.boundaries.config.mjs"), "export const ZONES = [\"foundation\"];\nexport default [];\n");
  mkdirSync(path.join(dir, "src/lib"), { recursive: true });
  mkdirSync(path.join(dir, "src/modules/foundation/x"), { recursive: true });
  writeFileSync(path.join(dir, "src/modules/foundation/x/real.js"), "export const real = 1;\n");
  writeFileSync(path.join(dir, "src/lib/a.js"), `${MARK}export * from "../modules/foundation/x/real.js";\n`);
  const r = spawnSync(process.execPath, [path.join(here, "report.mjs")], { cwd: dir, encoding: "utf8", timeout: 120_000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /^old-path bridges 1, uses 0 /m);
});

test("G5: a rev that does not resolve fails closed", () => {
  const dir = repo();
  const res = gate({ root: dir, base: "nosuchrev", head: "HEAD" });
  assert.equal(res.pass, false);
  assert.deepEqual(rules(res), ["G5"]);
  const lines = [];
  assert.equal(run(["gate", "--base", "nosuchrev"], dir, (l) => lines.push(l)), 1);
  assert.ok(lines.some((l) => l.startsWith("::error title=Old-path ratchet G5::")));
});

test("G1: the unchanged tree passes; a planted old-path import fails; removals, renames and guard tests pass", () => {
  const dir = repo();
  assert.equal(check(dir, { base: "main", head: "main" }).pass, true);
  const planted = check(dir, pr(dir, "plant", { "src/app/new.ts": "import { real } from '@/lib/old';\nexport const n = real;\n" }));
  assert.equal(planted.pass, false);
  assert.deepEqual(rules(planted), ["G1"]);
  assert.match(planted.errors[0].message, /src\/app\/new\.ts adds a use of src\/lib\/old\.ts \(import\): base 0, head 1/);
  const second = check(dir, pr(dir, "second", { "src/app/feature.ts": `${BASE_FILES["src/app/feature.ts"]}export { real as r2 } from '@/lib/old';\n` }));
  assert.deepEqual(rules(second), ["G1"], "a second use in the same file (another kind) fails");
  const rewire = check(dir, pr(dir, "rewire-page", {
    "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'"),
    "src/tests/unit/feature.test.ts": BASE_FILES["src/tests/unit/feature.test.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'"),
  }));
  assert.equal(rewire.pass, true, JSON.stringify(rewire.errors));
  git(dir, "checkout", "-q", "-b", "rename", "main");
  git(dir, "mv", "src/app/feature.ts", "src/app/featureMoved.ts");
  const renamed = commit(dir, { "src/app/page.tsx": BASE_FILES["src/app/page.tsx"].replace("feature'", "featureMoved'"),
    "src/tests/unit/feature.test.ts": BASE_FILES["src/tests/unit/feature.test.ts"].replace("@/app/feature'", "@/app/featureMoved'") });
  git(dir, "checkout", "-q", "main");
  assert.equal(check(dir, { base: "main", head: renamed }).pass, true, "keys follow renames");
  const guard = check(dir, pr(dir, "guard", { "src/tests/unit/refactor/more.test.ts": "import * as o from '@/lib/old';\nexport const m = o;\n" }));
  assert.equal(guard.pass, true, "guard tests are exempt from G1");
});

test("G1: a PR that turns a real file into a bridge (Stage 3 part, sync) does not make its importers new uses", () => {
  const dir = repo();
  const p = pr(dir, "new-bridge", {
    "src/modules/foundation/util/other.ts": "export const other = 2;\n",
    "src/lib/other.ts": "// @refactor-bridge AB#2: moved to src/modules/foundation/util/other.ts - delete in Stage 5\nexport * from '@/modules/foundation/util/other';\n",
  });
  const res = check(dir, p);
  assert.equal(res.pass, true, JSON.stringify(res.errors));
  assert.equal(res.summary.bridges, 2);
});

test("G1: text surfaces count (a new workflow run line naming a bridge fails)", () => {
  const dir = repo();
  const res = check(dir, pr(dir, "wf", { ".github/workflows/ci.yml": "jobs:\n  a:\n    steps:\n      - run: node src/lib/old.ts\n" }));
  assert.deepEqual(rules(res), ["G1"]);
});

test("G4: a new computed specifier into a folder that holds a bridge fails outside guard tests", () => {
  const dir = repo();
  const app = check(dir, pr(dir, "computed", { "src/app/dyn.ts": "export const load = (n: string) => import(`@/lib/${n}`);\n" }));
  assert.deepEqual(rules(app), ["G4"]);
  const elsewhere = check(dir, pr(dir, "computed-ok", { "src/app/dyn2.ts": "export const load = (n: string) => import(`@/modules/foundation/${n}`);\n" }));
  assert.equal(elsewhere.pass, true, "a folder without bridges is fine");
  const guard = check(dir, pr(dir, "computed-guard", { "src/tests/unit/refactor/dyn.test.ts": "export const load = (n: string) => import(`@/lib/${n}`);\n" }));
  assert.equal(guard.pass, true);
});

/** main: base -> T (mock repointed) -> A (subject rewired) [-> D (bridge deleted, listed)]. Returns the merge SHAs. */
function wave(dir, { withD = true } = {}) {
  git(dir, "checkout", "-q", "-b", "t", "main");
  commit(dir, { "src/tests/unit/feature.test.ts": BASE_FILES["src/tests/unit/feature.test.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'") }, "T");
  git(dir, "checkout", "-q", "main");
  const T = merge(dir, "t");
  git(dir, "checkout", "-q", "-b", "a", "main");
  commit(dir, { "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'") }, "A");
  git(dir, "checkout", "-q", "main");
  const A = merge(dir, "a");
  if (!withD) return { T, A, D: null };
  git(dir, "checkout", "-q", "-b", "d", "main");
  commit(dir, { "src/lib/old.ts": null, "src/tests/unit/refactor/oldBridge.test.ts": null,
    "scripts/boundaries/stage5-deleted/3-1003.txt": "# D PR 3\nsrc/lib/old.ts\n" }, "D");
  git(dir, "checkout", "-q", "main");
  const D = merge(dir, "d");
  return { T, A, D };
}

test("G3: an A rewire before its T PR fails; T then A passes; repointing a test's mock with its subject passes", () => {
  const dir = repo();
  const aFirst = check(dir, pr(dir, "a-first", { "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'") }));
  assert.deepEqual(rules(aFirst), ["G3"]);
  assert.match(aFirst.errors[0].message, /feature\.test\.ts mocks the old path src\/lib\/old\.ts/);
  const viaDoor = check(dir, pr(dir, "a-door", { "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/doors/real'") }));
  assert.deepEqual(rules(viaDoor), ["G3"], "a door that re-exports the target bypasses the mock too");
  const both = check(dir, pr(dir, "both", {
    "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'"),
    "src/tests/unit/feature.test.ts": BASE_FILES["src/tests/unit/feature.test.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'"),
  }));
  assert.equal(both.pass, true, "the test's mock repointed together with its subject's import");
  const { T, A } = wave(dir);
  assert.equal(check(dir, { base: `${T}^1`, head: T }).pass, true, "T alone");
  assert.equal(check(dir, { base: T, head: A }).pass, true, "A after T");
});

test("G2: deleted stays deleted (list kept, path absent, never named again - even unresolved, even in guard tests)", () => {
  const dir = repo();
  const { D } = wave(dir);
  const dRes = check(dir, { base: `${D}^1`, head: D });
  assert.equal(dRes.pass, true, JSON.stringify(dRes.errors));
  const named = check(dir, pr(dir, "name-it", { "src/app/again.ts": "import { real } from '@/lib/old';\nexport const a = real;\n" }));
  assert.deepEqual(rules(named), ["G2"], "an import of a deleted path fails even though it no longer resolves");
  const guardNamed = check(dir, pr(dir, "guard-name", { "src/tests/unit/refactor/x.test.ts": "export const p = 'src/lib/old.ts';\n" }));
  assert.deepEqual(rules(guardNamed), ["G2"], "G2 applies to guard tests");
  const fsNamed = check(dir, pr(dir, "fs-name", { "src/tests/unit/fs.test.ts": "import { join } from 'node:path';\nexport const p = join(process.cwd(), 'src/lib/old.ts');\n" }));
  assert.deepEqual(rules(fsNamed), ["G2"]);
  const wfNamed = check(dir, pr(dir, "wf-name", { ".github/workflows/ci.yml": "jobs:\n  a:\n    steps:\n      - run: node src/lib/old.ts\n" }));
  assert.deepEqual(rules(wfNamed), ["G2"]);
  const recreated = check(dir, pr(dir, "recreate", { "src/lib/old.ts": "export const real = 3;\n" }));
  assert.deepEqual(rules(recreated), ["G2"], "a listed path must not exist");
  const dropList = check(dir, pr(dir, "drop-list", { "scripts/boundaries/stage5-deleted/3-1003.txt": null }));
  assert.deepEqual(rules(dropList), ["G2"], "a list file cannot be removed");
  const dropLine = check(dir, pr(dir, "drop-line", { "scripts/boundaries/stage5-deleted/3-1003.txt": "# emptied\n" }));
  assert.deepEqual(rules(dropLine), ["G2"], "a line cannot be removed");
  const badLine = check(dir, pr(dir, "bad-line", { "scripts/boundaries/stage5-deleted/4-1004.txt": "lib/x.ts\n" }));
  assert.deepEqual(rules(badLine), ["G2"]);
  const comment = check(dir, pr(dir, "comment", { "src/app/c.ts": "// was '@/lib/old' before Stage 5\nexport const c = 1;\n" }));
  assert.equal(comment.pass, true, "comments are not uses");
});

let revertNo = 0;
const revertPr = (dir, name, merges, listName = `${(revertNo += 1) + 900}-${revertNo + 9000}.txt`) => {
  git(dir, "checkout", "-q", "-b", name, "main");
  for (const m of merges) git(dir, "revert", "--no-edit", "-m", "1", m);
  const head = listName ? commit(dir, { [`scripts/boundaries/stage5-reverted/${listName}`]: `${merges.join("\n")}\n` }, `${name} list`) : git(dir, "rev-parse", "HEAD");
  git(dir, "checkout", "-q", "main");
  return { base: git(dir, "rev-parse", "main"), head };
};

test("G6: reverting a D PR, then its A PR, then its T PR passes (each with its stage5-reverted file)", () => {
  const dir = repo();
  const { T, A, D } = wave(dir);
  const noFile = check(dir, revertPr(dir, "rd-nofile", [D], null));
  assert.deepEqual(rules(noFile), ["G2"], "without the stage5-reverted file the revert re-creates a deleted path");
  const rd = revertPr(dir, "rd", [D]);
  const rdRes = check(dir, rd);
  assert.equal(rdRes.pass, true, JSON.stringify(rdRes.errors));
  merge(dir, "rd");
  const ra = revertPr(dir, "ra", [A]);
  const raRes = check(dir, ra);
  assert.equal(raRes.pass, true, JSON.stringify(raRes.errors));
  merge(dir, "ra");
  const rtNoFile = check(dir, revertPr(dir, "rt-nofile", [T], null));
  assert.deepEqual(rules(rtNoFile), ["G1"], "without the file the re-added mock use is new");
  const rt = check(dir, revertPr(dir, "rt", [T]));
  assert.equal(rt.pass, true, JSON.stringify(rt.errors));
});

test("G6: a T PR reverted after its A PR fails (G3 is never lifted), with or without its stage5-reverted file", () => {
  const dir = repo();
  const { T, A } = wave(dir, { withD: false });
  const tAfterA = check(dir, revertPr(dir, "rt-after-a", [T]));
  assert.equal(tAfterA.pass, false);
  assert.deepEqual(rules(tAfterA), ["G3"]);
  assert.deepEqual(rules(check(dir, revertPr(dir, "rt-after-a-nofile", [T], null))), ["G1", "G3"]);
  // the plan's order (A first, then T) passes
  assert.equal(check(dir, revertPr(dir, "ra-first", [A])).pass, true);
  merge(dir, "ra-first");
  assert.equal(check(dir, revertPr(dir, "rt-second", [T])).pass, true);
});

test("G6: the revert file must name a merge on the base's first-parent history", () => {
  const dir = repo();
  const { A } = wave(dir, { withD: false });
  const notMerge = check(dir, revertPr(dir, "not-merge", [git(dir, "rev-parse", `${A}^2`)]));
  assert.ok(rules(notMerge).includes("G6"), "the A branch commit is not a merge on main");
  const bogus = check(dir, pr(dir, "bogus", { "scripts/boundaries/stage5-reverted/9-9.txt": "zzzz\n" }));
  assert.deepEqual(rules(bogus), ["G6"]);
});

test("G6: a stage5-reverted file that is already on the base gives no allowance", () => {
  const dir = repo();
  const { A } = wave(dir, { withD: false });
  revertPr(dir, "ra", [A]);
  merge(dir, "ra");
  const later = check(dir, pr(dir, "later", { "src/app/x.ts": "import { real } from '@/lib/old';\nexport const x = real;\n" }));
  assert.deepEqual(rules(later), ["G1"]);
});

test("G2: a mock or load of a deleted path built through oldSpec/pathOf fails; reading old content through them stays allowed", () => {
  const dir = repo();
  const { D } = wave(dir);
  assert.equal(check(dir, { base: `${D}^1`, head: D }).pass, true);
  const helpers = "const oldSpec = (...p) => ['@', ...p].join('/');\nconst pathOf = (...p) => p.join('/');\n";
  const plant = (name, body) => check(dir, pr(dir, name, { [`src/tests/unit/refactor/${name}.test.ts`]: `import { vi } from 'vitest';\n${helpers}${body}\n` }));
  assert.deepEqual(rules(plant("mock-oldspec", "vi.doMock(oldSpec('lib', 'old'), () => ({ real: 1 }));")), ["G2"], "vi.doMock via oldSpec");
  assert.deepEqual(rules(plant("mock-const", "const OLD = oldSpec('lib', 'old');\nvi.doMock(OLD, () => ({}));")), ["G2"], "vi.doMock via a const built by oldSpec");
  assert.deepEqual(rules(plant("mock-pathof", "vi.doMock(pathOf('src', 'lib', 'old.ts'), () => ({}));")), ["G2"], "vi.doMock via pathOf");
  assert.deepEqual(rules(plant("mock-concat", "vi.doMock('@/' + 'lib' + '/old', () => ({}));")), ["G2"], "string concat");
  assert.deepEqual(rules(plant("load-oldspec", "export const m = import(oldSpec('lib', 'old'));")), ["G2"], "dynamic import via oldSpec");
  assert.equal(plant("read-only", "export const label = pathOf('src', 'lib', 'old.ts');\nexport const spec = oldSpec('lib', 'old');").pass, true,
    "a label or a spec kept as data (reading old content from git history) is not a mock or a load");
  assert.equal(plant("live-mock", "vi.doMock(oldSpec('lib', 'other'), () => ({}));").pass, true, "a live path is not a deleted path");
});

test("G2: a bridge deleted without a stage5-deleted line fails; list files must be named <pr>-<ado>.txt", () => {
  const dir = repo();
  const unlisted = check(dir, pr(dir, "unlisted", { "src/lib/old.ts": null,
    "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'"),
    "src/tests/unit/feature.test.ts": BASE_FILES["src/tests/unit/feature.test.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'") }));
  assert.ok(unlisted.errors.some((e) => e.rule === "G2" && /src\/lib\/old\.ts \(a bridge\) is deleted but not listed/.test(e.message)));
  const badName = check(dir, pr(dir, "bad-name", { "scripts/boundaries/stage5-deleted/3-1003.list": "src/lib/old.ts\n" }));
  assert.ok(badName.errors.some((e) => e.rule === "G2" && /must be named <pr>-<ado>\.txt/.test(e.message)));
  const badRevert = check(dir, pr(dir, "bad-revert-name", { "scripts/boundaries/stage5-reverted/revert.txt": "abc1234\n" }));
  assert.ok(badRevert.errors.some((e) => e.rule === "G6" && /must be named <pr>-<ado>\.txt/.test(e.message)));
  assert.equal(check(dir, pr(dir, "gitkeep", { "scripts/boundaries/stage5-deleted/.gitkeep": "" })).pass, true);
});

test("G2: a D PR that leaves a workflow line naming the bridge it deletes fails in that PR", () => {
  const dir = repo({ ...BASE_FILES, ".github/workflows/ci.yml": "jobs:\n  a:\n    steps:\n      - run: node src/lib/old.ts\n" });
  git(dir, "checkout", "-q", "-b", "t", "main");
  commit(dir, { "src/tests/unit/feature.test.ts": BASE_FILES["src/tests/unit/feature.test.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'"),
    "src/app/feature.ts": BASE_FILES["src/app/feature.ts"].replace("'@/lib/old'", "'@/modules/foundation/util/real'") }, "T+A");
  git(dir, "checkout", "-q", "main");
  merge(dir, "t");
  const d = check(dir, pr(dir, "d", { "src/lib/old.ts": null, "src/tests/unit/refactor/oldBridge.test.ts": null,
    "scripts/boundaries/stage5-deleted/3-1003.txt": "src/lib/old.ts\n" }));
  assert.ok(d.errors.some((e) => e.rule === "G2" && e.file === ".github/workflows/ci.yml"), JSON.stringify(d.errors));
});

test("fs folders: a mixed folder (src/lib with real files) is not a use; a folder mostly of bridges is; G4 ignores src/modules roots", () => {
  const extra = {
    "src/lib/real1.ts": "export const a = 1;\n", "src/lib/real2.ts": "export const b = 1;\n",
    "src/modules/foundation/util/shim.ts": "// @refactor-bridge AB#9: layout shim - delete in Stage 5\nexport * from './real';\n",
    "src/app/sections/A.tsx": "// @refactor-bridge AB#9: moved - delete in Stage 5\nexport * from '@/modules/foundation/util/real';\n",
  };
  const dir = repo({ ...BASE_FILES, ...extra });
  const mixed = check(dir, pr(dir, "mixed", { "src/tests/unit/fs1.test.ts": "import { join } from 'node:path';\nexport const p = join(process.cwd(), 'src/lib');\nexport const q = 'src/lib';\n" }));
  assert.equal(mixed.pass, true, JSON.stringify(mixed.errors));
  const sections = check(dir, pr(dir, "sections", { "src/tests/unit/fs2.test.ts": "import { join } from 'node:path';\nexport const p = join(process.cwd(), 'src/app/sections');\n" }));
  assert.deepEqual(rules(sections), ["G1"]);
  const inModules = check(dir, pr(dir, "in-modules", { "src/app/dyn3.ts": "export const load = (n: string) => import(`@/modules/foundation/util/${n}`);\n" }));
  assert.equal(inModules.pass, true, "an in-module shim does not make src/modules an old root (G4)");
});

test("G6: with the Stage 5 start commit known, a revert of an earlier merge gets no allowance", () => {
  const dir = repo();
  const { T, A } = wave(dir, { withD: false });
  const p = revertPr(dir, "ra-before-start", [A]);
  assert.equal(gate({ root: dir, base: p.base, head: p.head, stage5Start: T }).pass, true, "A was merged after the start (T)");
  const q = revertPr(dir, "rt-start", [T]);
  const res = gate({ root: dir, base: q.base, head: q.head, stage5Start: A });
  assert.ok(res.errors.some((e) => e.rule === "G6" && /merged before Stage 5 started/.test(e.message)));
});

test("G2 + G6: a revert PR may not also delete an unrelated bridge without a list line", () => {
  const dir = repo({ ...BASE_FILES, "src/lib/other2.ts": "// @refactor-bridge AB#3: moved - delete in Stage 5\nexport * from '@/modules/foundation/util/real';\n" });
  const { A } = wave(dir, { withD: false });
  git(dir, "checkout", "-q", "-b", "revert-plus", "main");
  git(dir, "revert", "--no-edit", "-m", "1", A);
  const head = commit(dir, { "scripts/boundaries/stage5-reverted/950-9950.txt": `${A}\n`, "src/lib/other2.ts": null }, "revert + unrelated delete");
  git(dir, "checkout", "-q", "main");
  const res = gate({ root: dir, base: "main", head });
  assert.ok(res.errors.some((e) => e.rule === "G2" && /other2\.ts \(a bridge\) is deleted but not listed/.test(e.message)), JSON.stringify(res.errors));
});

test("fs folders count the same in base and head: removing real files from a mixed folder adds no use", () => {
  const dir = repo({ ...BASE_FILES, "src/lib/real1.ts": "export const a = 1;\n", "src/lib/real2.ts": "export const b = 1;\n",
    "src/lib/real3.ts": "export const c = 1;\n", "src/tests/unit/fs3.test.ts": "export const q = 'src/lib';\n" });
  const res = check(dir, pr(dir, "drop-real", { "src/lib/real1.ts": null, "src/lib/real2.ts": null, "src/lib/real3.ts": null }));
  assert.equal(res.pass, true, JSON.stringify(res.errors));
});
