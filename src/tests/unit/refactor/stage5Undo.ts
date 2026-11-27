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
import * as fs from "node:fs";
import { isAbsolute, relative, sep } from "node:path";

import { readRowsDir, undoRows } from "../../../../scripts/boundaries/stage5-rows.mjs";

type Lists = ReturnType<typeof readRowsDir>;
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
export const stage5Undo = (path: string, text: string): string => undoRows(stage5Key(path), text, stage5Lists());

/** True when some Stage 5 rows file has rows for this file. */
const hasRows = (key: string) => stage5Lists().some((l) => l.rows.some((r) => r.file === key));

/** node:fs readFileSync, with Stage 5 rows put back for files under src/ (drop-in for the guards). */
export function readFileSync(path: fs.PathOrFileDescriptor, options: BufferEncoding | { encoding: BufferEncoding; flag?: string }): string;
export function readFileSync(path: fs.PathOrFileDescriptor, options?: { encoding?: null; flag?: string } | null): Buffer;
export function readFileSync(path: fs.PathOrFileDescriptor, options?: Parameters<typeof fs.readFileSync>[1]): string | Buffer {
  const out = fs.readFileSync(path, options as never) as string | Buffer;
  const key = typeof path === "string" ? repoKey(path) : null;
  if (key === null) return out;
  if (typeof out === "string") return undoRows(key, out, stage5Lists());
  return hasRows(key) ? Buffer.from(undoRows(key, out.toString("utf8"), stage5Lists()), "utf8") : out;
}
