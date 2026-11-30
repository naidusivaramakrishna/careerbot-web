// Tests for the module boundary report (AB#2914) and its finished-module gate
// (--fail-on-finished, AB#2981). Run: npm run test:boundaries
// (node --test). Builds a small fixture tree in a temp folder that breaks every
// wall once, plus imports that must stay allowed, and lints it with the real
// eslint.boundaries.config.mjs.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { DEFAULT_FINISHED_FILE, buildReport, gate, locate, parseArgs, readFinished, run } from "./report.mjs";
// The size-growth guard (AB#3702) runs with these tests, so the required Lint and Build check runs it
// (its "Module boundaries" step runs this file).
import "./test_size_growth.mjs";
// The Stage 5 old-path ratchet (oldpaths.mjs, G1-G6) and the rewire tool + undo rows (stage5-rewire.mjs,
// stage5-rows.mjs) run with them for the same reason.
import "./test_oldpaths.mjs";
import "./test_stage5_rewire.mjs";
// The build type scope guard (web Stage 5 BC1): the files next build type-checks use no type that only `npm ci` installs
// (peer-only packages, the global JSX namespace, peer-only globals), so the dockerfile build sees the same types as CI.
import "./test_build_type_scope.mjs";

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
  // split doors (AB#3494): server.ts and doors/<topic>.ts(x) are front doors (no W6); doors/sub/x.ts and other deep files
  // are still W6; a wall breach through a door is still the wall finding
  "src/modules/foundation/doorx/index.ts": "export const main = 1;\n",
  "src/modules/foundation/doorx/server.ts": "export const srv = 1;\n",
  "src/modules/foundation/doorx/doors/a.ts": "export const da = 1;\n",
  "src/modules/foundation/doorx/doors/c.tsx": "export const dc = 1;\n",
  "src/modules/foundation/doorx/doors/sub/b.ts": "export const db = 1;\n",
  "src/modules/foundation/doorx/deep.ts": "export const deep = 1;\n",
  "src/lib/zzdoors.ts":
    "import { srv } from '@/modules/foundation/doorx/server';\nimport { da } from '@/modules/foundation/doorx/doors/a';\nimport { dc } from '@/modules/foundation/doorx/doors/c';\nimport { db } from '@/modules/foundation/doorx/doors/sub/b';\nimport { deep } from '@/modules/foundation/doorx/deep';\nexport const zd = [srv, da, dc, db, deep];\n",
  "src/modules/b2c/doorb/index.ts": "export const bmain = 1;\n",
  "src/modules/b2c/doorb/server.ts": "export const bsrv = 1;\n",
  "src/modules/b2c/doorb/doors/x.ts": "export const bx = 1;\n",
  "src/modules/foundation/zzwall/index.ts":
    "import { bx } from '@/modules/b2c/doorb/doors/x';\nimport { bsrv } from '@/modules/b2c/doorb/server';\nimport { da } from '@/modules/foundation/doorx/doors/a';\nexport const w = [bx, bsrv, da];\n",
  // parse error
  "src/lib/broken.ts": "export const = ;\n",
  // a bridge marker INSIDE a module (W5): counted as a bridge in the report, but it still
  // blocks when the module is finished - real bridges live at old legacy paths
  "src/modules/foundation/utilsx/zzbridge2.ts": "// @refactor-bridge (fixture)\nexport { legacy } from '@/lib/legacy';\n",
  // a clean module (no findings) for the gate's PASS case
  "src/modules/foundation/cleanx/index.ts": "export const ok = 1;\n",
  // foundation -> another foundation module through its front door: allowed (W1 allows foundation;
  // regression for the single-zone `!{foundation}` brace pattern that flagged it, AB#3154)
  "src/modules/foundation/crossx/index.ts": "import { ok } from '@/modules/foundation/cleanx';\nexport const cx = ok;\n",
  // finished-module lists for the CLI gate tests
  "lists/utilsx.json": JSON.stringify({ finished: ["src/modules/foundation/utilsx"] }),
  "lists/cleanx.json": JSON.stringify({ finished: ["src/modules/foundation/cleanx"] }),
  "lists/missing-module.json": JSON.stringify({ finished: ["src/modules/foundation/nosuchmod"] }),
  "lists/empty.json": JSON.stringify({ finished: [] }),
  "lists/bad-shape.json": JSON.stringify({ modules: ["src/modules/foundation/cleanx"] }),
  "lists/not-json.json": "{ finished: [",
  [DEFAULT_FINISHED_FILE]: JSON.stringify({ finished: ["src/modules/foundation/cleanx"] }),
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
  assert.equal(rep.filesLinted, Object.keys(FILES).filter((f) => f.startsWith("src/") && !f.endsWith(".json")).length);
  assert.equal(rep.lintedFiles.length, rep.filesLinted);
});

test("W1 + W5 in foundation; same-module imports are free; a bridge inside a module is marked", () => {
  assert.deepEqual(at("src/modules/foundation/utilsx/zzbridge2.ts"), ["2:W5"]);
  assert.equal(rep.findings.find((f) => f.file === "src/modules/foundation/utilsx/zzbridge2.ts").bridge, true);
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
  assert.equal(rep.fromBridges, 2);
});

test("split doors (AB#3494): server.ts and doors/*.ts(x) are front doors, deeper paths are W6, walls still fire through a door", () => {
  assert.deepEqual(at("src/lib/zzdoors.ts"), ["4:W6", "5:W6"]);
  assert.deepEqual(at("src/modules/foundation/zzwall/index.ts"), ["1:W1", "2:W1"]);
  for (const f of ["src/modules/foundation/doorx/server.ts", "src/modules/foundation/doorx/doors/a.ts",
    "src/modules/foundation/doorx/doors/sub/b.ts", "src/modules/b2c/doorb/doors/x.ts"]) {
    assert.deepEqual(at(f), [], f);
  }
});

test("W7 unknown zone and W8 misplaced files are reported per file", () => {
  assert.deepEqual(at("src/modules/candiate/typo/index.ts"), ["1:W7"]);
  assert.deepEqual(at("src/modules/foundation/loose.ts"), ["1:W8"]);
  assert.deepEqual(at("src/modules/stray.ts"), ["1:W8"]);
});

test("allowed files have no findings", () => {
  for (const f of ["src/lib/legacy.ts", "src/modules/b2c/fooy/index.ts", "src/modules/college/barz/index.ts",
    "src/modules/foundation/utilsx/index.ts", "src/modules/foundation/utilsx/internal.ts",
    "src/modules/foundation/cleanx/index.ts", "src/modules/foundation/crossx/index.ts"]) {
    assert.deepEqual(at(f), [], f);
  }
});

test("parse errors are listed with file and line", () => {
  assert.equal(rep.parseErrors, 1);
  assert.equal(rep.parseErrorList[0].file, "src/lib/broken.ts");
  assert.equal(rep.parseErrorList[0].line, 1);
  assert.ok(rep.parseErrorList[0].message.length > 0);
});

test("totals: 17 findings, 15 real", () => {
  assert.equal(rep.total, 17);
  assert.equal(rep.real, 15);
  assert.deepEqual(rep.byWall, { W1: 3, W2: 1, W3: 2, W4: 2, W5: 2, W6: 4, W7: 1, W8: 2 });
});

test("parseArgs", () => {
  const none = { jsonOut: null, failOnFinished: false, finishedFiles: [], baseFiles: [] };
  assert.deepEqual(parseArgs([]), none);
  assert.deepEqual(parseArgs(["--json", "out.json"]), { ...none, jsonOut: "out.json" });
  assert.deepEqual(parseArgs(["--fail-on-finished"]), { ...none, failOnFinished: true });
  assert.deepEqual(parseArgs(["--fail-on-finished", "--finished", "a.json", "--finished", "b.json"]),
    { ...none, failOnFinished: true, finishedFiles: ["a.json", "b.json"] });
  assert.ok(parseArgs(["--json"]).error);
  assert.ok(parseArgs(["--json", "--other"]).error);
  assert.ok(parseArgs(["--bogus"]).error);
  assert.ok(parseArgs(["--fail-on-finished", "--finished"]).error);
  assert.ok(parseArgs(["--finished", "a.json"]).error, "--finished alone is a usage error");
  assert.deepEqual(parseArgs(["--fail-on-finished", "--finished-base", "b.json"]),
    { ...none, failOnFinished: true, baseFiles: ["b.json"] });
  assert.ok(parseArgs(["--finished-base", "b.json"]).error, "--finished-base alone is a usage error");
});

const ZONES = ["foundation", "candidate-features", "assessment-runner", "b2c", "college"];

test("gate: every finding inside a finished module blocks, a bridge marker there included; others do not", () => {
  const g = gate(rep, ["src/modules/foundation/utilsx"], ZONES);
  assert.deepEqual(g.blocking.map((f) => `${f.file}:${f.line}:${f.wall}`).sort(),
    ["src/modules/foundation/utilsx/a.ts:1:W1", "src/modules/foundation/utilsx/a.ts:2:W5",
      "src/modules/foundation/utilsx/zzbridge2.ts:2:W5"]);
  assert.ok(!g.blocking.some((f) => f.file.startsWith("src/lib/")), "old-path (legacy) bridges never block");
  assert.deepEqual(g.errors, []);
  assert.equal(g.pass, false);
});

test("gate: a clean finished module passes although the tree has 15 real findings elsewhere", () => {
  const g = gate(rep, ["src/modules/foundation/cleanx"], ZONES);
  assert.equal(rep.real, 15);
  assert.deepEqual(g.blocking, []);
  assert.deepEqual(g.errors, []);
  assert.equal(g.pass, true);
  assert.equal(gate(rep, [], ZONES).pass, true, "empty list: nothing blocks");
});

test("gate: a module-name prefix does not match (utils vs utilsx)", () => {
  const g = gate(rep, ["src/modules/foundation/utils"], ZONES);
  assert.deepEqual(g.blocking, []);
  assert.match(g.errors.join("\n"), /has no linted file/);
  assert.equal(g.pass, false);
});

test("gate: a module removed from the list always fails (findings or not, folder or not)", () => {
  const kept = gate(rep, ["src/modules/foundation/utilsx"], ZONES, ["src/modules/foundation/utilsx"]);
  assert.equal(kept.pass, false, "removing an entry from the PR list does not stop it blocking");
  assert.equal(kept.blocking.length, 3);
  for (const m of ["src/modules/foundation/cleanx", "src/modules/foundation/nosuchmod"]) {
    const g = gate(rep, [m], ZONES, [m]);
    assert.equal(g.pass, false, m);
    assert.match(g.errors.join(), /a PR cannot un-finish a module/, m);
  }
});

test("gate fails closed: bad entries, parse errors in a finished module, nothing linted", () => {
  for (const bad of ["src/modules/foundation", "src/modules/foundation/utilsx/", "src/lib/x", "src/modules/candiate/typo",
    "modules/foundation/utilsx", 42, "src/modules/foundation/..", "src/modules/foundation/utilsx/a.ts"]) {
    const g = gate(rep, [bad], ZONES);
    assert.equal(g.pass, false, String(bad));
    assert.match(g.errors[0], /bad finished-modules entry/, String(bad));
  }
  const parseRep = { ...rep, parseErrorList: [{ file: "src/modules/foundation/cleanx/index.ts", line: 3, message: "x" }] };
  assert.match(gate(parseRep, ["src/modules/foundation/cleanx"], ZONES).errors.join(), /parse error in finished module/);
  assert.equal(gate(rep, ["src/modules/foundation/cleanx"], ZONES).pass, true, "broken.ts is outside: no effect");
  const empty = { ...rep, filesLinted: 0, lintedFiles: [], findings: [], parseErrorList: [] };
  assert.equal(gate(empty, [], ZONES).pass, false);
});

test("readFinished merges lists and reports unreadable or wrong-shape files", () => {
  const l = (n) => path.join(dir, "lists", n);
  assert.deepEqual(readFinished([l("utilsx.json"), l("cleanx.json"), l("utilsx.json")]),
    { finished: ["src/modules/foundation/cleanx", "src/modules/foundation/utilsx"], errors: [] });
  for (const n of ["bad-shape.json", "not-json.json", "nope.json"]) {
    const r = readFinished([l(n)]);
    assert.equal(r.errors.length, 1, n);
  }
});

test("the repo's finished-modules list is valid and every entry exists", () => {
  const r = readFinished([path.join(repo, DEFAULT_FINISHED_FILE)]);
  assert.deepEqual(r.errors, []);
  assert.ok(r.finished.length >= 1);
  for (const m of r.finished) {
    assert.match(m, /^src\/modules\/[^/]+\/[^/]+$/, m);
    assert.ok(ZONES.includes(m.split("/")[2]), m);
    assert.ok(["index.ts", "index.tsx"].some((f) => existsSync(path.join(repo, m, f))), `${m} has an index.ts(x) front door`);
  }
});

/** Run the CLI in the fixture, silencing its output; returns { code, out }. */
async function cli(args) {
  const prev = process.cwd();
  const logs = [];
  const orig = [console.log, console.error];
  console.log = (...a) => logs.push(a.join(" "));
  console.error = console.log;
  process.chdir(dir);
  try {
    const code = await run(args, dir, config);
    return { code, out: logs.join("\n") };
  } finally {
    process.chdir(prev);
    [console.log, console.error] = orig;
  }
}

test("CLI exit codes: report-only 0; gate pass 0 / fail 1; usage 2", async () => {
  const l = (n) => path.join(dir, "lists", n);
  const plain = await cli([]);
  assert.equal(plain.code, 0);
  assert.match(plain.out, /^old-path bridges 2, uses 0 \(app 0 \/ route 0 \/ test 0 \/ guard 0 \/ tooling 0\)$/m, "Stage 5 counter (oldpaths.mjs)");
  assert.equal((await cli(["--bogus"])).code, 2);
  const def = await cli(["--fail-on-finished"]);
  assert.equal(def.code, 0, "default list file (cleanx) passes");
  assert.match(def.out, /finished modules \(blocking\): src\/modules\/foundation\/cleanx/);
  const fail = await cli(["--fail-on-finished", "--finished", l("utilsx.json")]);
  assert.equal(fail.code, 1);
  assert.match(fail.out, /::error file=src\/modules\/foundation\/utilsx\/a\.ts,line=1,/);
  assert.match(fail.out, /boundary gate: FAIL \(3 finding/);
  assert.equal((await cli(["--fail-on-finished", "--finished", l("cleanx.json"), "--finished", l("utilsx.json")])).code, 1,
    "lists are merged (base list cannot be dropped by the PR list)");
  for (const n of ["missing-module.json", "bad-shape.json", "not-json.json", "nope.json"]) {
    assert.equal((await cli(["--fail-on-finished", "--finished", l(n)])).code, 1, n);
    assert.equal((await cli(["--fail-on-finished", "--finished", l("cleanx.json"), "--finished-base", l(n)])).code,
      1, `base ${n}`); // missing-module: a base-only entry is a removal
  }
  const droppedClean = await cli(["--fail-on-finished", "--finished", l("empty.json"), "--finished-base", l("cleanx.json")]);
  assert.equal(droppedClean.code, 1, "a clean module dropped from the list fails on its own");
  assert.match(droppedClean.out, /cleanx was removed from scripts\/boundaries\/finished-modules.json/);
  const base = await cli(["--fail-on-finished", "--finished", l("cleanx.json"), "--finished-base", l("utilsx.json")]);
  assert.equal(base.code, 1, "the base list cannot be dropped by the PR list");
  assert.match(base.out, /finished modules \(blocking\): src\/modules\/foundation\/cleanx, src\/modules\/foundation\/utilsx/);
  const same = await cli(["--fail-on-finished", "--finished", l("cleanx.json"), "--finished-base", l("cleanx.json")]);
  assert.equal(same.code, 0, "same list on base and PR: passes");
  const stillListed = await cli(["--fail-on-finished", "--finished", l("missing-module.json"),
    "--finished-base", l("missing-module.json")]);
  assert.equal(stillListed.code, 1, "an entry kept in the PR list must exist");
  const json = path.join(dir, "out.json");
  assert.equal((await cli(["--fail-on-finished", "--finished", l("utilsx.json"), "--json", json])).code, 1);
  const written = JSON.parse(readFileSync(json, "utf8"));
  assert.equal(written.gate.blocking.length, 3);
  assert.equal(written.gate.pass, false);
  assert.equal(written.oldpaths.bridges, 2, "the JSON carries the old-path counter");
});

test("CLI: a crash is a warning + 0 without the gate, an error + 1 with it", async () => {
  const prev = process.cwd();
  const logs = [];
  const orig = console.log;
  console.log = (...a) => logs.push(a.join(" "));
  process.chdir(dir);
  try {
    const missing = path.join(dir, "no-such-config.mjs");
    assert.equal(await run([], dir, missing), 0);
    assert.match(logs.join("\n"), /::warning::boundary report did not complete/);
    assert.equal(await run(["--fail-on-finished"], dir, missing), 1);
    assert.match(logs.join("\n"), /::error::boundary report did not complete/);
  } finally {
    process.chdir(prev);
    console.log = orig;
  }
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
