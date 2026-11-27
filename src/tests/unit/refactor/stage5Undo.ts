/**
 * Web Stage 5 (B0, plan refactor-work/web-stage5-bridge-inventory.md sec. 4 H4 + sec. 5): the Stage 3 guards read files that
 * the Stage 5 rewire PRs (T/A/K) edit, and compare them with the text they were written for (base blobs, exact import lines,
 * undo chains such as undoAB3851). Each Stage 5 PR records its line changes in src/tests/unit/refactor/stage5-rows/<pr>-<ado>.json
 * (scripts/boundaries/stage5-rewire.mjs writes them; `check` proves each row is a specifier-only change), and those guards
 * call stage5Undo on what they read FIRST (Stage 5 is the newest change), so they keep checking the Stage 3 state.
 * With no rows file, stage5Undo returns the text unchanged. The logic is scripts/boundaries/stage5-rows.mjs (one
 * implementation for the tool and the guards). Not a test file (no .test suffix). Delete with the last guard in Stage 5.
 */
import { isAbsolute, relative, sep } from "node:path";

import { readRowsDir, undoRows } from "../../../../scripts/boundaries/stage5-rows.mjs";

type Lists = ReturnType<typeof readRowsDir>;
let cached: Lists | null = null;
/** Every rows file (newest PR first), read once per test file. */
export const stage5Lists = (): Lists => (cached ??= readRowsDir(process.cwd()));

/** The repo path ("src/...") of an absolute or repo-relative path; anything else is a wiring mistake and throws. */
export const stage5Key = (path: string): string => {
  const key = isAbsolute(path) ? relative(process.cwd(), path).split(sep).join("/") : path.split(sep).join("/");
  if (!key.startsWith("src/")) throw new Error(`stage5Undo: pass a repo path ("src/...") or an absolute path, not ${path}`);
  return key;
};

/** `text` (file `path` as read from disk) with every Stage 5 row of that file put back; throws when a row does not apply. */
export const stage5Undo = (path: string, text: string): string => undoRows(stage5Key(path), text, stage5Lists());
