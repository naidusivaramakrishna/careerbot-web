// node:test for the web Stage 5 rewire tool (stage5-rewire.mjs) and its undo rows (stage5-rows.mjs).
// It runs in the REQUIRED `Lint and Build` check: test_report.mjs imports this file (Module boundaries step).
// Alone: node --test scripts/boundaries/test_stage5_rewire.mjs
// (Named test_*.mjs, not *.test.mjs, so vitest does not collect this node:test file.)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { ciContext } from "./size-growth.mjs";
import { aliasOf, batchOf, check, groupOf, holdOf, isPromotion, parseArgs, relativeSpec, rewire, run } from "./stage5-rewire.mjs";
import { ROWS_DIR, readRowsDir, rowsFromEdit, rowsProblems, undoRows } from "./stage5-rows.mjs";

const MARK = (to) => `// @refactor-bridge AB#1: moved to ${to} - delete in Stage 5\n`;
const FILES = {
  "src/modules/foundation/util/real.ts": "export type T = number;\nexport const real = 1;\nexport default function f() { return real; }\n",
  "src/modules/foundation/util/doors/real.ts": "export * from '../real';\nexport { default } from '../real';\n",
  "src/modules/foundation/nod/leaf.ts": "export const leaf = 1;\n",
  "src/lib/old.ts": `${MARK("src/modules/foundation/util/real.ts")}export * from "@/modules/foundation/util/real";\nexport { default } from "@/modules/foundation/util/real";\n`,
  "src/lib/chain.ts": `${MARK("src/lib/old.ts")}export * from "./old";\n`,
  "src/lib/side.ts": `${MARK("src/modules/foundation/util/real.ts")}import "@/lib/registrations";\nexport * from "@/modules/foundation/util/real";\n`,
  "src/lib/registrations.ts": "export {};\n",
  "src/lib/renamed.ts": `${MARK("src/modules/foundation/util/real.ts")}export { real as legacyReal } from "@/modules/foundation/util/real";\n`,
  "src/lib/nod.ts": `${MARK("src/modules/foundation/nod/leaf.ts")}export * from "@/modules/foundation/nod/leaf";\n`,
  "src/api/authApi.ts": `${MARK("src/modules/foundation/util/real.ts")}export * from "@/modules/foundation/util/real";\n`,
  "src/app/feature.ts": [
    "import { real } from '@/lib/old';",
    'import type { T } from "../lib/old";',
    "import { other } from '@/lib/registrations';",
    "export const lazy = () => import('@/lib/chain');",
    "import { x } from '@/lib/side';",
    "import { legacyReal } from '@/lib/renamed';",
    "import { signIn } from '@/api/authApi';",
    "export const feature = (t: T) => real + t + other + x + legacyReal + signIn;",
    "",
  ].join("\n"),
  "src/tests/unit/feature.test.ts": [
    "import { vi } from 'vitest';",
    "const OLD = '@/lib/old';",
    "vi.mock('@/lib/old', () => ({ real: 5 }));",
    "vi.mock(OLD);",
    "export const p = 'src/lib/old.ts';",
    "",
  ].join("\n"),
  "src/modules/b2c/x/other.ts": "import f, { real } from '@/lib/old';\nimport { leaf } from '@/lib/nod';\nexport const o = f() + real + leaf;\n",
  "src/modules/foundation/util/same.ts": "import f from '@/lib/old';\nexport const s = f();\n",
  "src/tests/unit/refactor/guard.test.ts": "import * as old from '@/lib/old';\nexport const g = old;\n",
};

const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args],
  { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
function repo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "stage5-rewire-test-"));
  dirs.push(dir);
  for (const [rel, body] of Object.entries(FILES)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  return dir;
}
const read = (dir, f) => readFileSync(path.join(dir, f), "utf8");
// the fixture's importers by batch (batchOf): src/app -> A3, src/tests/unit -> T6, src/modules -> A4
const BY_BATCH = { A3: ["src/app/feature.ts"], T6: ["src/tests/unit/feature.test.ts"], A4: ["src/modules/b2c/x/other.ts", "src/modules/foundation/util/same.ts"] };
const rewireAll = (dir, opts) => {
  const all = { files: [], manual: [], mocks: [] };
  for (const [batch, files] of Object.entries(BY_BATCH)) {
    const r = rewire(dir, { batch, files, ...opts });
    for (const k of Object.keys(all)) all[k].push(...r[k]);
  }
  all.files.sort((a, b) => a.file.localeCompare(b.file));
  return all;
};

test("stage5-rewire: batch rules (inventory batches.mjs / rw.mjs / classify.mjs)", () => {
  assert.equal(groupOf("src/tests/unit/features/jobs/a.test.ts"), "T features/jobs");
  assert.equal(batchOf("src/tests/unit/features/resume-builder-enhancer/AddEntryButton.test.tsx"), "T1");
  assert.equal(batchOf("src/tests/unit/features/resume-builder-enhancer/builderTemplatesColorTheme.test.tsx"), "T2");
  assert.equal(batchOf("src/tests/unit/components/x.test.tsx"), "T3");
  assert.equal(batchOf("src/__mocks__/x.ts"), "T3");
  assert.equal(batchOf("src/tests/unit/lib/x.test.ts"), "T4");
  assert.equal(batchOf("src/tests/unit/features/jobmatch/x.test.ts"), "T5");
  assert.equal(batchOf("src/tests/unit/observability/x.test.ts"), "T6");
  assert.equal(batchOf("src/app/(interview)/prep/page.tsx"), "A1");
  assert.equal(batchOf("src/middleware.ts"), "A2");
  assert.equal(batchOf("src/app/(resume)/builder/page.tsx"), "A3");
  assert.equal(batchOf("src/modules/b2c/jobs/x.ts"), "A4");
  assert.equal(batchOf("src/app/institution/x.tsx"), "K-inst");
  assert.equal(batchOf("src/components/payments/PricingCard.tsx"), "K-pay");
  assert.equal(batchOf("src/lib/sessionCleanupRegistrations.ts"), "K-auth");
  assert.equal(holdOf("src/modules/b2c/billing/quotaApi.ts"), "payment");
  assert.equal(batchOf("src/tests/unit/refactor/x.test.ts"), null, "guard tests are never rewired by the tool");
  assert.equal(batchOf("scripts/x.mjs"), null);
  assert.equal(aliasOf("src/modules/a/b/index.ts"), "@/modules/a/b");
  assert.equal(aliasOf("src/modules/a/b/c.tsx"), "@/modules/a/b/c");
  assert.equal(relativeSpec("src/modules/a/b/x/y.ts", "src/modules/a/b/z.ts"), "../z");
  assert.equal(relativeSpec("src/modules/a/b/y.ts", "src/modules/a/b/z.tsx"), "./z");
});

test("stage5-rewire: specifier-only edits per importer kind; MANUAL cases are listed, not edited", () => {
  const dir = repo();
  const res = rewireAll(dir, { write: false });
  const edits = res.files.flatMap((x) => x.edits.map((e) => `${x.file}:${e.line} ${e.from} -> ${e.to}`));
  assert.deepEqual(edits, [
    "src/app/feature.ts:1 @/lib/old -> @/modules/foundation/util/real",
    "src/app/feature.ts:2 ../lib/old -> @/modules/foundation/util/real",
    "src/app/feature.ts:4 @/lib/chain -> @/modules/foundation/util/real",
    "src/modules/b2c/x/other.ts:1 @/lib/old -> @/modules/foundation/util/doors/real",
    "src/modules/foundation/util/same.ts:1 @/lib/old -> ./real",
    "src/tests/unit/feature.test.ts:3 @/lib/old -> @/modules/foundation/util/real",
  ]);
  const manual = res.manual.map((m) => `${m.file}:${m.line} ${m.reason}`);
  assert.ok(manual.some((m) => /feature\.ts:5 bridge src\/lib\/side\.ts has a side-effect import/.test(m)));
  assert.ok(manual.some((m) => /feature\.ts:6 bridge src\/lib\/renamed\.ts renames an export/.test(m)));
  assert.ok(manual.some((m) => /feature\.ts:7 @\/api\/authApi is K-auth/.test(m)));
  assert.ok(manual.some((m) => /feature\.test\.ts:4 the specifier is not a string literal/.test(m)));
  assert.ok(manual.some((m) => /feature\.test\.ts:5 string use/.test(m)));
  assert.ok(manual.some((m) => /other\.ts:2 module code: no door of src\/modules\/foundation\/nod/.test(m)));
  assert.throws(() => rewire(dir, { batch: "A4", files: ["src/tests/unit/refactor/guard.test.ts"] }), /belongs to batch null/,
    "guard tests are never rewired");
  assert.throws(() => rewire(dir, { batch: "A4", files: ["src/app/feature.ts"] }), /belongs to batch A3, not A4/, "--files stays inside its batch");
  assert.deepEqual(rewire(dir, { batch: "A4", files: ["src/lib/chain.ts"] }).files, [], "a bridge file is never edited");
  assert.deepEqual(res.mocks.map((m) => m.to), ["@/modules/foundation/util/real"]);
  assert.equal(read(dir, "src/app/feature.ts"), FILES["src/app/feature.ts"], "a dry run writes nothing");
});

test("stage5-rewire: write edits + rows; undo gives the base text; check passes; a second run refuses", () => {
  const dir = repo();
  rewireAll(dir, { write: true, name: "12-3456" });
  const feature = read(dir, "src/app/feature.ts");
  assert.match(feature, /^import type \{ T \} from "@\/modules\/foundation\/util\/real";$/m, "import type and the quote character are kept");
  const lists = readRowsDir(dir);
  assert.deepEqual(lists.map((l) => l.name), ["12-3456.json"]);
  assert.equal(lists[0].rows.length, 6);
  for (const f of ["src/app/feature.ts", "src/tests/unit/feature.test.ts", "src/modules/b2c/x/other.ts", "src/modules/foundation/util/same.ts"]) {
    assert.equal(undoRows(f, read(dir, f), lists), FILES[f], f);
  }
  const ok = check(dir, "HEAD");
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.rows, 6);
  const lines = [];
  assert.equal(run(["check", "--base", "HEAD"], dir, (l) => lines.push(l), {}), 0);
  assert.match(lines.at(-1), /PASS/);
  git(dir, "checkout", "--", "src/app/feature.ts"); // old-path uses again, rows already there: the tool refuses
  assert.throws(() => rewire(dir, { batch: "A3", files: ["src/app/feature.ts"], write: true, name: "12-3456" }), /already has rows for src\/app\/feature\.ts/);
});

test("stage5-rewire check: an extra change, a non-specifier row or a wrong target fails", () => {
  const dir = repo();
  rewireAll(dir, { write: true, name: "12-3456" });
  const f = path.join(dir, "src/modules/foundation/util/same.ts");
  writeFileSync(f, `${readFileSync(f, "utf8")}export const extra = 1;\n`);
  assert.match(check(dir, "HEAD").problems.join("\n"), /same\.ts: undoing the PR's rows does not give the base text/);
  writeFileSync(f, readFileSync(f, "utf8").replace("export const extra = 1;\n", ""));
  const rowsFile = path.join(dir, ROWS_DIR, "12-3456.json");
  const data = JSON.parse(readFileSync(rowsFile, "utf8"));
  const row = data.rows.find((r) => r.file === "src/modules/foundation/util/same.ts");
  writeFileSync(f, readFileSync(f, "utf8").replace(row.after, "import g from './real';"));
  row.after = "import g from './real';";
  writeFileSync(rowsFile, JSON.stringify(data));
  assert.match(check(dir, "HEAD").problems.join("\n"), /changes more than string literals/);
  writeFileSync(f, readFileSync(f, "utf8").replace("import g from './real';", "import f from '@/modules/foundation/nod/leaf';"));
  row.after = "import f from '@/modules/foundation/nod/leaf';";
  writeFileSync(rowsFile, JSON.stringify(data));
  assert.match(check(dir, "HEAD").problems.join("\n"), /is not the literal target of src\/lib\/old\.ts/);
});

test("stage5-rewire check: a promotion PR (promote/*) skips the rows check; a normal PR still fails on a bad rows file", () => {
  const dir = repo();
  rewireAll(dir, { write: true, name: "12-3456" });
  const rowsFile = path.join(dir, ROWS_DIR, "12-3456.json");
  const data = JSON.parse(readFileSync(rowsFile, "utf8"));
  data.rows[0].after = data.rows[0].before.replace(/['"][^'"]+['"]/, "'./nowhere'");
  writeFileSync(rowsFile, JSON.stringify(data));
  const pr = (ref) => ({ SIZE_GROWTH_PR: "5", SIZE_GROWTH_BASE: "abc1234", SIZE_GROWTH_HEAD_REF: ref });
  const first = [];
  assert.equal(run(["check", "--base", "HEAD"], dir, (l) => first.push(l), pr("refactor/x")), 1, "a normal PR fails");
  assert.ok(first.some((l) => /PROBLEM/.test(l)));
  const second = [];
  assert.equal(run(["check", "--base", "HEAD"], dir, (l) => second.push(l), pr("promote/web-3")), 0, "a promotion skips");
  assert.deepEqual(second, ["stage5-rewire check: promotion PR (promote/*): rows were checked on each rewire PR into develop2-refactor; skipped"]);
  assert.equal(run(["check", "--base", "HEAD"], dir, () => {}, pr("develop2-hotfix")), 1, "a non promote/* head is not a promotion");
  assert.equal(run(["check", "--base", "HEAD"], dir, () => {}, {}), 1, "no PR context is not a promotion");
  assert.equal(run(["check", "--base", "HEAD"], dir, () => {}, { GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: "/nonexistent.json", GITHUB_HEAD_REF: "promote/x" }), 1, "an unreadable event fails closed");
  // the same decision as size-growth.mjs
  for (const env of [pr("promote/web-3"), pr("refactor/x"), {}]) assert.equal(isPromotion(env), Boolean(ciContext(env)?.promotion));
});

test("stage5-rows: undo of changed and removed lines, newest list first; mismatches throw", () => {
  const base = "a\nimport x from 'old';\nb\nkeep\nc\n";
  const t1 = "a\nimport x from 'new';\nb\nkeep\nc\n";
  const l1 = { name: "5-1.json", pr: 5, rows: rowsFromEdit("src/f.ts", base, t1) };
  assert.deepEqual(l1.rows, [{ file: "src/f.ts", line: 2, before: "import x from 'old';", after: "import x from 'new';" }]);
  // a later PR (removal of two lines, by hand): its prev/next are old-text lines
  const t2 = "a\nimport x from 'new';\nc\n";
  const l2 = { name: "9-2.json", pr: 9, rows: [{ file: "src/f.ts", line: 3, before: "b\nkeep", after: null, prev: "import x from 'new';", next: "c" }] };
  assert.equal(undoRows("src/f.ts", t2, [l2, l1]), base);
  assert.equal(undoRows("src/other.ts", t2, [l2, l1]), t2, "a file without rows comes back unchanged");
  assert.throws(() => undoRows("src/f.ts", base, [l1]), /exactly 1 time\(s\), found 0/);
  assert.throws(() => undoRows("src/f.ts", `${t1}import x from 'new';\n`, [l1]), /found 2/);
  assert.throws(() => undoRows("src/f.ts", "a\nc\n", [l2]), /neighbours must occur exactly once, found 0/);
  assert.throws(() => rowsFromEdit("src/f.ts", "a\n", "a\nb\n"), /must not add or remove lines/);
});

test("stage5-rows: file format problems", () => {
  assert.deepEqual(rowsProblems("12-3456.json", { rows: [] }), []);
  assert.match(rowsProblems("rows.json", { rows: [] })[0], /<pr>-<ado>\.json/);
  assert.match(rowsProblems("1-2.json", {})[0], /expected/);
  const bad = rowsProblems("1-2.json", { rows: [
    { file: "lib/x.ts", line: 0, before: "a", after: "a" },
    { file: "src/x.ts", line: 1, before: "a\nb", after: "c" },
    { file: "src/y.ts", line: 1, before: "", after: null, prev: "p\nq", next: null },
    { file: "src/y.ts", line: 1, before: "z", after: "w" },
  ] });
  assert.deepEqual(bad, [
    "1-2.json row 1: file must be a repo path under src/", "1-2.json row 1: line must be a positive integer", "1-2.json row 1: before and after are the same",
    "1-2.json row 2: a changed row holds one line in before and after",
    "1-2.json row 3: a removal row needs the removed text in before", "1-2.json row 3: prev must be one line or null",
    "1-2.json row 4: a second row for src/y.ts:1",
  ]);
});

test("stage5-rewire: CLI arguments", () => {
  assert.match(parseArgs(["rewire"]).error, /--batch/);
  assert.match(parseArgs(["rewire", "--batch", "T1"]).error, /--name/);
  assert.equal(parseArgs(["rewire", "--batch", "T1", "--dry-run"]).write, false);
  assert.match(parseArgs(["check"]).error, /--base/);
  assert.match(parseArgs(["nope"]).error, /unknown command/);
  assert.throws(() => rewire(process.cwd(), { batch: "K-auth" }), /unknown batch K-auth/);
});

test("stage5-rewire check: every other changed src/ file must be in handEdits; removal rows only remove old-path imports and mocks", () => {
  const dir = repo();
  const lines = [];
  assert.equal(run(["check", "--base", "HEAD"], dir, (l) => lines.push(l), {}), 0);
  assert.match(lines[0], /nothing to check/, "a PR without a rows file has nothing to check");
  rewireAll(dir, { write: true, name: "12-3456" });
  writeFileSync(path.join(dir, "src/modules/foundation/nod/leaf.ts"), "export const leaf = 2; // a logic change\n");
  writeFileSync(path.join(dir, "src/lib/newHelper.ts"), "export const h = 1;\n");
  const problems = check(dir, "HEAD").problems.join("\n");
  assert.match(problems, /leaf\.ts: changed by this PR without Stage 5 rows and not listed in handEdits/);
  assert.match(problems, /newHelper\.ts: changed by this PR without Stage 5 rows/, "untracked new files count too");
  const rowsFile = path.join(dir, ROWS_DIR, "12-3456.json");
  const data = JSON.parse(readFileSync(rowsFile, "utf8"));
  data.handEdits = ["src/modules/foundation/nod/leaf.ts", "src/lib/newHelper.ts"];
  writeFileSync(rowsFile, JSON.stringify(data));
  const ok = check(dir, "HEAD");
  assert.deepEqual(ok.problems, []);
  assert.deepEqual(ok.handEdits, ["src/lib/newHelper.ts", "src/modules/foundation/nod/leaf.ts"]);
  // removal rows: an old-path import may go; a logic line may not
  const other = path.join(dir, "src/modules/b2c/x/other.ts");
  const text = readFileSync(other, "utf8");
  writeFileSync(other, text.replace("import { leaf } from '@/lib/nod';\n", ""));
  const lines2 = FILES["src/modules/b2c/x/other.ts"].split("\n"); // prev/next are old-text (base) lines
  const k = lines2.indexOf("import { leaf } from '@/lib/nod';");
  data.rows.push({ file: "src/modules/b2c/x/other.ts", line: k + 1, before: lines2[k], after: null, prev: lines2[k - 1], next: lines2[k + 1] });
  writeFileSync(rowsFile, JSON.stringify(data));
  const rm = check(dir, "HEAD");
  assert.deepEqual(rm.problems, []);
  assert.equal(rm.removals.length, 1, "every removal row is printed for the reviewer");
  const now = readFileSync(other, "utf8").split("\n");
  const j = now.indexOf("export const o = f() + real + leaf;");
  writeFileSync(other, readFileSync(other, "utf8").replace("export const o = f() + real + leaf;\n", ""));
  data.rows.push({ file: "src/modules/b2c/x/other.ts", line: j + 2, before: now[j], after: null, prev: now[j - 1], next: now[j + 1] });
  writeFileSync(rowsFile, JSON.stringify(data));
  assert.match(check(dir, "HEAD").problems.join("\n"), /a removal row may remove only import \/ export-from \/ mock statements/);
});

test("stage5-rewire check: a row may repoint an importer of a real file this PR moved (git mv) and listed in stage5-deleted", () => {
  const dir = repo();
  const put = (rel, body) => { mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); writeFileSync(path.join(dir, rel), body); };
  put("src/modules/foundation/util/moveme.ts", "export const m = 1;\nexport const m2 = 2;\nexport const m3 = 3;\n");
  put("src/modules/b2c/x/user.ts", "import { m } from '@/modules/foundation/util/moveme';\nexport const u = m;\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "files to move");
  git(dir, "mv", "src/modules/foundation/util/moveme.ts", "src/modules/foundation/nod/moveme.ts");
  put("src/modules/b2c/x/user.ts", "import { m } from '@/modules/foundation/nod/moveme';\nexport const u = m;\n");
  put("scripts/boundaries/stage5-deleted/12-3456.txt", "src/modules/foundation/util/moveme.ts\n");
  const rowsFile = path.join(dir, ROWS_DIR, "12-3456.json");
  const data = {
    batch: "move",
    base: "HEAD",
    rows: [{ file: "src/modules/b2c/x/user.ts", line: 1, before: "import { m } from '@/modules/foundation/util/moveme';", after: "import { m } from '@/modules/foundation/nod/moveme';" }],
    handEdits: ["src/modules/foundation/nod/moveme.ts"],
  };
  mkdirSync(path.dirname(rowsFile), { recursive: true });
  writeFileSync(rowsFile, JSON.stringify(data));
  git(dir, "add", "-A");
  assert.deepEqual(check(dir, "HEAD").problems, []);
  // a new specifier that is not the moved file's new path still fails
  data.rows[0].after = "import { m } from '@/modules/foundation/nod/leaf';";
  put("src/modules/b2c/x/user.ts", "import { m } from '@/modules/foundation/nod/leaf';\nexport const u = m;\n");
  writeFileSync(rowsFile, JSON.stringify(data));
  git(dir, "add", "-A");
  assert.match(check(dir, "HEAD").problems.join("\n"), /is not the literal target of src\/modules\/foundation\/util\/moveme\.ts/);
  // without the stage5-deleted listing the old file is not a bridge
  put("scripts/boundaries/stage5-deleted/12-3456.txt", "src/lib/other.ts\n");
  data.rows[0].after = "import { m } from '@/modules/foundation/nod/moveme';";
  put("src/modules/b2c/x/user.ts", "import { m } from '@/modules/foundation/nod/moveme';\nexport const u = m;\n");
  writeFileSync(rowsFile, JSON.stringify(data));
  git(dir, "add", "-A");
  assert.match(check(dir, "HEAD").problems.join("\n"), /is not an old-path bridge/);
  // a rename with one changed byte is rejected (not byte-identical)
  put("scripts/boundaries/stage5-deleted/12-3456.txt", "src/modules/foundation/util/moveme.ts\n");
  put("src/modules/foundation/nod/moveme.ts", "export const m = 1;\nexport const m2 = 2;\nexport const m3 = 4;\n");
  writeFileSync(rowsFile, JSON.stringify(data));
  git(dir, "add", "-A");
  assert.match(check(dir, "HEAD").problems.join("\n"), /not byte-identical/);
});
