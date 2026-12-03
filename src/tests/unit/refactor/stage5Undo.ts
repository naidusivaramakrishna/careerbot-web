/**
 * Web Stage 5 (B0, plan refactor-work/web-stage5-bridge-inventory.md sec. 4 H4 + sec. 5): the Stage 3 guards read files that
 * the Stage 5 rewire PRs (T/A/K) edit, and compare them with the text they were written for (base blobs, exact import lines,
 * import scans, mock walks, undo chains such as undoAB3851). Each Stage 5 PR records its line changes in
 * src/tests/unit/refactor/stage5-rows/<pr>-<ado>.json (scripts/boundaries/stage5-rewire.mjs writes them; its `check` proves
 * each row is a specifier-only change), and the guards read through stage5Undo FIRST (Stage 5 is the newest change), so they
 * keep checking the Stage 3 state while the Stage 5 rows prove what changed since.
 * Wiring: a guard imports `readFileSync` from here instead of from node:fs (same signature): a read of a file under src/ comes
 * back with every Stage 5 row of that file put back; any other read is node:fs unchanged. The B0 calibration dry run
 * (every T/A/K batch applied by the tool in a scratch worktree, then the full src/tests/unit/refactor suite) found the guards
 * that need it. With no rows file this is plain node:fs. The row logic is scripts/boundaries/stage5-rows.mjs (one
 * implementation for the tool and the guards). Not a test file (no .test suffix). Delete with the last guard in Stage 5.
 */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import { ROWS_DIR, readRowsDir, undoRows } from "../../../../scripts/boundaries/stage5-rows.mjs";
import { isStage5Deleted, stage5DeletedText } from "./stage5Deleted";
import { revertPR740Stage5 } from "./featurePR740Stage5";
import { revertPR745Stage5 } from "./featurePR745Stage5";

type Lists = ReturnType<typeof readRowsDir>;
/**
 * `undoRows`, with the newer develop2 PR #740 and PR #745 edits of files whose rows they rewrote put back first (featurePR740Stage5.ts,
 * featurePR745Stage5.ts): the rows were written for the text before them. Any other file is passed on unchanged.
 */
const undoRowsAfterFeatures = (file: string, text: string, lists: Lists): string =>
  undoRows(file, revertPR745Stage5(file, revertPR740Stage5(file, text)), lists);
let cached: Lists | null = null;
/** Every rows file (newest PR first), read once per test file. */
export const stage5Lists = (): Lists => (cached ??= readRowsDir(process.cwd()));

/** The repo path ("src/...") of an absolute or cwd-relative path, or null for a file outside src/. */
const repoKey = (path: string): string | null => {
  const key = (isAbsolute(path) ? relative(process.cwd(), path) : path).split(sep).join("/").replace(/^\.\//, "");
  return key.startsWith("src/") ? key : null;
};

/** The repo path ("src/...") of an absolute or repo-relative path; anything else is a wiring mistake and throws. */
export const stage5Key = (path: string): string => {
  const key = repoKey(path);
  if (key === null) throw new Error(`stage5Undo: pass a repo path ("src/...") or an absolute path under src/, not ${path}`);
  return key;
};

/** `text` (file `path` as read from disk) with every Stage 5 row of that file put back; throws when a row does not apply. */
export const stage5Undo = (path: string, text: string): string => undoRowsAfterFeatures(stage5Key(path), text, stage5Lists());

/** True when some Stage 5 rows file has rows for this file. */
const hasRows = (key: string) => stage5Lists().some((l) => l.rows.some((r) => r.file === key));

/** A git pathspec as the guards write them: a folder or file prefix, or a glob where * and ? also match "/" (git's default). */
const pathspecMatch = (spec: string, file: string) => {
  if (!/[*?[]/.test(spec)) return file === spec || file.startsWith(`${spec.replace(/\/$/, "")}/`);
  const re = spec.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${re}$`).test(file);
};

/**
 * Drop-in for `execFileSync("git", ["grep", ...args], opts)` in the guards' "who imports / mocks X" scans (`git grep -l`): with no Stage 5
 * rows file it IS that call (same output, same exit-1 error when nothing matches). With rows, every file that has rows and matches the
 * pathspecs is matched again on its Stage 5-undone text and added to or dropped from the list, so the scan sees the Stage 3 state.
 * Supported options (what the guards use): -l (alone or as -lE / -lF), -F, -E, -e <pattern> (repeatable) or one positional pattern,
 * --untracked, and pathspecs after "--". Anything else throws when rows exist (a wiring mistake must fail the guard, never pass it).
 */
export const stage5GitGrep = (args: string[], opts: { cwd?: string; encoding?: BufferEncoding } = {}): string =>
  stage5GitGrepWith(stage5Lists(), args, opts);

/** stage5GitGrep with explicit rows lists (tests inject fixture rows). */
export const stage5GitGrepWith = (lists: Lists, args: string[], opts: { cwd?: string; encoding?: BufferEncoding } = {}): string => {
  const cwd = opts.cwd ?? process.cwd();
  let out = "";
  let none: unknown = null;
  try {
    out = execFileSync("git", ["grep", ...args], { cwd, encoding: "utf8" });
  } catch (err) {
    if ((err as { status?: number }).status !== 1) throw err;
    none = err;
  }
  if (!lists.length) {
    if (none) throw none;
    return out;
  }
  // the rows files hold source lines as data: never a "file that imports / mocks X"
  const notRows = (f: string) => !f.startsWith(`${ROWS_DIR}/`);
  if (resolve(cwd) !== resolve(process.cwd())) throw new Error("stage5GitGrep: run git grep from the repo root (process.cwd())");
  let fixed = false;
  let extended = false;
  let listOnly = false;
  const patterns: string[] = [];
  const positional: string[] = [];
  let paths: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--") { paths = args.slice(i + 1); break; }
    if (a === "-e") { patterns.push(args[i + 1]); i += 1; continue; }
    if (a === "--untracked") continue;
    if (/^-[lFE]+$/.test(a)) {
      listOnly ||= a.includes("l");
      fixed ||= a.includes("F");
      extended ||= a.includes("E");
      continue;
    }
    if (a.startsWith("-")) throw new Error(`stage5GitGrep: unsupported git grep option ${a}`);
    positional.push(a);
  }
  if (!patterns.length && positional.length) patterns.push(positional.shift() as string);
  if (positional.length) paths = [...positional, ...paths];
  if (!listOnly || fixed === extended || !patterns.length) {
    throw new Error(`stage5GitGrep: expected -l with exactly one of -F / -E and a pattern, got ${JSON.stringify(args)}`);
  }
  const matches = (text: string) => text.split("\n").some((line) => patterns.some((p) => (fixed ? line.includes(p) : new RegExp(p).test(line))));
  const found = new Set(out.split("\n").filter(Boolean).filter(notRows));
  const withRows = new Set(lists.flatMap((l) => l.rows.map((r) => r.file)));
  for (const f of withRows) {
    if (paths.length && !paths.some((s) => pathspecMatch(s, f))) continue;
    if (!fs.existsSync(join(cwd, f))) continue;
    if (matches(undoRowsAfterFeatures(f, fs.readFileSync(join(cwd, f), "utf8"), lists))) found.add(f);
    else found.delete(f);
  }
  if (!found.size) {
    const err = new Error("git grep: no match (Stage 5 view)") as Error & { status: number };
    err.status = 1;
    throw err;
  }
  return `${[...found].sort().join("\n")}\n`;
};

/** node:fs readFileSync, with Stage 5 rows put back for files under src/ (drop-in for the guards). */
export function readFileSync(path: fs.PathOrFileDescriptor, options: BufferEncoding | { encoding: BufferEncoding; flag?: string }): string;
export function readFileSync(path: fs.PathOrFileDescriptor, options?: { encoding?: null; flag?: string } | null): Buffer;
export function readFileSync(path: fs.PathOrFileDescriptor, options?: Parameters<typeof fs.readFileSync>[1]): string | Buffer {
  const key = typeof path === "string" ? repoKey(path) : null;
  let out: string | Buffer;
  try {
    out = fs.readFileSync(path, options as never) as string | Buffer;
  } catch (err) {
    // a bridge deleted in a Stage 5 D PR reads as it was before the deletion (git history, stage5Deleted.ts; D2a, AB#3970)
    if ((err as { code?: string }).code !== "ENOENT" || key === null || !isStage5Deleted(key)) throw err;
    out = stage5DeletedText(key);
    if (typeof options === "object" && options !== null && options.encoding === null) out = Buffer.from(out, "utf8");
    else if (options === undefined || options === null) out = Buffer.from(out, "utf8");
  }
  if (key === null) return out;
  if (typeof out === "string") return undoRowsAfterFeatures(key, out, stage5Lists());
  return hasRows(key) ? Buffer.from(undoRowsAfterFeatures(key, out.toString("utf8"), stage5Lists()), "utf8") : out;
}
