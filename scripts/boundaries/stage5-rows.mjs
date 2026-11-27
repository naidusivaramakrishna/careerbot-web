// Web Stage 5 undo rows (plan refactor-work/web-stage5-bridge-inventory.md sec. 4 H4 + sec. 5, B0).
// Every Stage 5 PR that edits a file a Stage 3 guard test reads adds src/tests/unit/refactor/stage5-rows/<pr>-<ado>.json
// (written by scripts/boundaries/stage5-rewire.mjs; hand-written for S/K PRs). The guards call stage5Undo
// (src/tests/unit/refactor/stage5Undo.ts, which uses this module) on the text they read, so they keep comparing with the
// text they were written for, while stage5-rewire.mjs `check` proves each row is a specifier-only change.
// One implementation for the tool (node) and the guards (vitest); tests: test_stage5_rewire.mjs and stage5Undo.test.ts.
//
// File format: { "batch": "T1", "base": "<sha>", "rows": [row, ...], "handEdits": ["src/...", ...] }, where handEdits names the
// files the PR changed by hand (not specifier-only: H2 importOriginal spreads, MANUAL cases, guard edits) - `check` fails on
// any other changed src/ file without rows and prints this list for the reviewer; row =
//   { "file": "src/...", "line": n, "before": "<old line>", "after": "<new line>" }      a changed line
//   { "file": "src/...", "line": n, "before": "<old lines>", "after": null,
//     "prev": "<kept line before>" | null, "next": "<kept line after>" | null }           removed line(s) (S/K PRs)
// `line` is the 1-based line in the old text. Lines are split on "\n" (a final newline gives a last "" line).
// Rows files on the base are never edited: a later PR that changes a rewired line adds its OWN rows file (a row from the
// current line to the new one; newest file is undone first) and lists the file in its handEdits when the change is not
// specifier-only.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const ROWS_DIR = "src/tests/unit/refactor/stage5-rows";
export const ROWS_NAME = /^(\d+)-(\d+)\.json$/;

/** @typedef {{ file: string, line: number, before: string, after: string | null, prev?: string | null, next?: string | null }} Stage5Row */
/** @typedef {{ name: string, pr: number, rows: Stage5Row[], handEdits?: string[] }} Stage5List */

const isStr = (x) => typeof x === "string";

/** Problems with one rows file ([] when valid). */
export function rowsProblems(name, data) {
  const out = [];
  if (!ROWS_NAME.test(name)) out.push(`${name}: the name must be <pr>-<ado>.json`);
  if (!data || typeof data !== "object" || !Array.isArray(data.rows)) return [...out, `${name}: expected {"rows": [...]}`];
  if (data.handEdits !== undefined && !(Array.isArray(data.handEdits) && data.handEdits.every((f) => isStr(f) && /^src\/\S+$/.test(f) && !f.includes("..")))) {
    out.push(`${name}: handEdits must be a list of repo paths under src/`);
  }
  const seen = new Set();
  data.rows.forEach((r, i) => {
    const at = `${name} row ${i + 1}`;
    if (!r || typeof r !== "object") { out.push(`${at}: not an object`); return; }
    if (!isStr(r.file) || !/^src\/\S+$/.test(r.file) || r.file.includes("..")) out.push(`${at}: file must be a repo path under src/`);
    if (!Number.isInteger(r.line) || r.line < 1) out.push(`${at}: line must be a positive integer`);
    if (!isStr(r.before)) out.push(`${at}: before must be a string`);
    if (r.after === null) {
      if (!isStr(r.before) || r.before === "") out.push(`${at}: a removal row needs the removed text in before`);
      for (const k of ["prev", "next"]) if (!(r[k] === null || isStr(r[k])) || isStr(r[k]) && r[k].includes("\n")) out.push(`${at}: ${k} must be one line or null`);
    } else if (!isStr(r.after) || r.after.includes("\n") || (isStr(r.before) && r.before.includes("\n"))) {
      out.push(`${at}: a changed row holds one line in before and after`);
    } else if (r.before === r.after) out.push(`${at}: before and after are the same`);
    const k = `${r.file}:${r.line}`;
    if (seen.has(k)) out.push(`${at}: a second row for ${k}`);
    seen.add(k);
  });
  return out;
}

/**
 * Every rows file under `root` (newest PR first). Throws on an unreadable or invalid file.
 * @param {string} [root]
 * @returns {Stage5List[]}
 */
export function readRowsDir(root = process.cwd()) {
  const dir = path.join(root, ROWS_DIR);
  if (!existsSync(dir)) return [];
  /** @type {Stage5List[]} */
  const lists = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith(".")) continue;
    const data = JSON.parse(readFileSync(path.join(dir, name), "utf8"));
    const problems = rowsProblems(name, data);
    if (problems.length) throw new Error(`stage5 rows: ${problems.join("; ")}`);
    lists.push({ name, pr: Number(ROWS_NAME.exec(name)[1]), rows: data.rows, handEdits: data.handEdits || [] });
  }
  return lists.sort((a, b) => b.pr - a.pr || b.name.localeCompare(a.name));
}

const byFile = new WeakMap(); // list -> Map(file -> rows), so a guard that reads every src file stays fast
const rowsOf = (list, file) => {
  if (!byFile.has(list)) {
    const m = new Map();
    for (const r of list.rows) { if (!m.has(r.file)) m.set(r.file, []); m.get(r.file).push(r); }
    byFile.set(list, m);
  }
  return byFile.get(list).get(file) || [];
};

/** `text` of `file` with one list's rows put back. Throws when a row does not apply exactly. */
function undoList(file, text, list) {
  const rows = rowsOf(list, file);
  if (!rows.length) return text;
  const lines = text.split("\n");
  // changed lines: every line equal to a row's `after` is claimed, all positions found before any line is put back
  const groups = new Map();
  for (const r of rows.filter((x) => x.after !== null).sort((a, b) => a.line - b.line)) {
    if (!groups.has(r.after)) groups.set(r.after, []);
    groups.get(r.after).push(r);
  }
  const put = [];
  for (const [after, group] of groups) {
    const at = lines.flatMap((l, i) => (l === after ? [i] : []));
    if (at.length !== group.length) {
      throw new Error(`stage5 rows ${list.name}: ${file} must contain this line exactly ${group.length} time(s), found ${at.length}: ${after}`);
    }
    group.forEach((r, k) => put.push([at[k], r.before]));
  }
  for (const [i, before] of put) lines[i] = before;
  // removed lines, last first; their prev/next are old-text lines, so they are matched after the changed lines are back
  for (const r of rows.filter((x) => x.after === null).sort((a, b) => b.line - a.line)) {
    const fits = [];
    for (let i = 0; i <= lines.length; i += 1) {
      const prevOk = r.prev === null ? i === 0 : i > 0 && lines[i - 1] === r.prev;
      const nextOk = r.next === null ? i === lines.length : i < lines.length && lines[i] === r.next;
      if (prevOk && nextOk) fits.push(i);
    }
    if (fits.length !== 1) throw new Error(`stage5 rows ${list.name}: ${file} line ${r.line}: the removed text's neighbours must occur exactly once, found ${fits.length}`);
    lines.splice(fits[0], 0, ...r.before.split("\n"));
  }
  return lines.join("\n");
}

/**
 * `text` of repo file `file` ("src/...") with every list's rows put back, newest list first.
 * @param {string} file
 * @param {string} text
 * @param {Stage5List[]} lists
 * @returns {string}
 */
export function undoRows(file, text, lists) {
  return lists.reduce((t, list) => undoList(file, t, list), text);
}

/** The rows of a specifier-only edit: one row per line whose text changed (the line count must not change). */
export function rowsFromEdit(file, before, after) {
  const a = before.split("\n"), b = after.split("\n");
  if (a.length !== b.length) throw new Error(`${file}: a specifier edit must not add or remove lines`);
  const rows = [];
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) rows.push({ file, line: i + 1, before: a[i], after: b[i] });
  return rows;
}
