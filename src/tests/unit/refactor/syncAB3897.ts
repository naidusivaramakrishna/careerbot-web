/**
 * develop2 sync 2026-11-27b (AB#3897): develop2 196eb547 (#657 interview section resume, devices and proctoring; #669 mock-test
 * dashboard) merged into develop2-refactor 497b9eda. develop2 already has the Stage 4 module layout (promotion #643), so #657 / #669
 * edited the module leaves themselves: every file develop2 changed is develop2's file byte for byte on this branch (no port, no conflict).
 * Three of those leaves are pinned by older guards to the blob they had before their move or rewire (finalPassA/BBridges,
 * finishApiClientsBridges, syncAB3850). For those, undoSyncAB3897 first proves the leaf is exactly develop2's file and then hands the
 * guard the leaf as it was before this sync, so the guard keeps proving what it proved. syncAB3897.test.ts pins this helper.
 * Not a test file (no .test suffix). Delete with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { undoPR682 } from "./featurePR682";

/** develop2 commit this sync merged. */
export const SYNC_AB3897_D2 = "196eb547";
/** develop2-refactor before this sync (the merge commit's first parent). */
export const SYNC_AB3897_PRE = "497b9eda";

const gitShow = (rev: string, path: string): string => {
  try {
    return execFileSync("git", ["show", `${rev}:${path}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
    throw new Error(`syncAB3897: ${rev}:${path} is not in this clone; fetch full history (git fetch --unshallow)`);
  }
};

/** The leaves (paths under src/) this sync changed that older byte-identity guards pin. */
export const SYNC_AB3897_UNDO: ReadonlySet<string> = new Set([
  "modules/b2c/dashboard/dashboardApi.ts",
  "modules/b2c/dashboard/components/FirstTimeDashboard.tsx",
  "modules/candidate-features/resume-core/parserApi.ts",
]);

/** develop2's text of a leaf at SYNC_AB3897_D2 (same path: develop2 has the module layout). */
export const develop2TextAB3897 = (file: string): string => gitShow(SYNC_AB3897_D2, `src/${file}`);
/** The text of a leaf on develop2-refactor before this sync. */
export const preSyncTextAB3897 = (file: string): string => gitShow(SYNC_AB3897_PRE, `src/${file}`);

/**
 * `text` (a file under src/, as read from disk) as it was before this sync, for the guards written before it: a SYNC_AB3897_UNDO leaf
 * must be develop2's file byte for byte (any other change still fails) and its pre-sync text comes back; every other file comes back
 * unchanged.
 */
export const undoSyncAB3897 = (file: string, now: string): string => {
  const text = undoPR682(file, now); // develop2 PR #682's region edits are put back first (featurePR682.ts)
  if (!SYNC_AB3897_UNDO.has(file)) return text;
  if (text !== develop2TextAB3897(file)) throw new Error(`syncAB3897: src/${file} is not develop2 ${SYNC_AB3897_D2}'s file byte for byte`);
  return preSyncTextAB3897(file);
};

/**
 * Runtime export names develop2 added to a moved leaf in this sync ([leaf under src/, names]). The old-path bridge and the front door
 * re-export the leaf with `export *`, so they hand out these names too; the name-set guards add them.
 */
export const SYNC_AB3897_ADDED_NAMES: Readonly<Record<string, readonly string[]>> = {
  "modules/candidate-features/resume-core/parserApi.ts": ["getParsedResumes"],
  "modules/candidate-features/practice/mockTestConstants.ts": ["collapseByCompany", "companyRowAttempts"],
};

/**
 * develop2 route files that import a moved profile leaf directly ([file under src/, specifier]). #669's mock-test dashboard loads
 * getProfile from the userApi leaf and its test (MockTestDashboard.test.tsx) mocks that leaf, so no old-path mock is bypassed. The sync
 * keeps develop2's bytes; profileMoveRemainingBridges.test.ts allows exactly these.
 */
export const SYNC_AB3897_PROFILE_LEAF_IMPORTERS: ReadonlyArray<readonly [string, string]> = [
  ["app/(interview)/mock-test/page.tsx", "@/modules/candidate-features/profile/userApi"],
];
