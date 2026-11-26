/**
 * AB#3846 (web final rewire pass B, 2026-11-26): the exact import lines that pass rewrote inside resume-builder, as [file under
 * src/modules/candidate-features/resume-builder, line before, line after]. JobMatchTab's two @/api/jobsApi imports (one value, one type-only)
 * -> the resume-core jobsApi split door (AB#3838 re-homed jobsApi to candidate-features/resume-core, so the W3 wall no longer applies).
 * One list for the pass-B guard (finalPassBBridges.test.ts) and for the move / rewire guards that pin each resume-builder leaf to an older
 * blob: undoAB3804 puts these lines back first (before undoAB3829), so undoAB3797, undoAB3717 and undoAB3663 see the text from before.
 * Not a test file (no .test suffix). Delete together with the bridges in Stage 5.
 * AB#3850 (develop2 sync 1126b, after this pass): a leaf that sync changed is checked and put back to its pre-sync text first (syncAB3850.ts).
 */
import { undoSyncAB3850 } from "./syncAB3850";

const RB = "candidate-features/resume-builder/";
const JOBS_DOOR = "@/modules/candidate-features/resume-core/doors/jobsApi";

export const AB3846_REWIRES: ReadonlyArray<readonly [string, string, string]> = [
  ["creation/_components/job/JobMatchTab.tsx",
    "import { getSmartMatchedJobs } from \"@/api/jobsApi\";",
    `import { getSmartMatchedJobs } from "${JOBS_DOOR}";`],
  ["creation/_components/job/JobMatchTab.tsx",
    "import type { MatchedJobItem, SmartMatchResponse } from \"@/api/jobsApi\";",
    `import type { MatchedJobItem, SmartMatchResponse } from "${JOBS_DOOR}";`],
];

/** The leaves (paths under src/modules) AB#3846 rewired inside resume-builder. */
export const AB3846_LEAVES: ReadonlySet<string> = new Set(AB3846_REWIRES.map(([f]) => RB + f));

/**
 * `text` (a leaf under src/modules, as read from disk) with every AB#3846 line put back to its line before the rewire. Each rewired line
 * must be a whole line of the text, exactly once (otherwise this throws, so the calling guard fails); a leaf AB#3846 did not touch comes back unchanged.
 */
export const undoAB3846 = (leaf: string, text: string): string => {
  const lines = undoSyncAB3850(leaf, text).split("\n");
  for (const [f, before, after] of AB3846_REWIRES) {
    if (RB + f !== leaf) continue;
    // whole lines only (a CRLF line keeps its \r): a rewired line must be one line of the file, exactly once
    const at = lines.flatMap((l, i) => (l.replace(/\r$/, "") === after ? [i] : []));
    if (at.length !== 1) throw new Error(`AB#3846: ${leaf} must contain the rewired line exactly once (found ${at.length}): ${after}`);
    lines[at[0]] = lines[at[0]].endsWith("\r") ? `${before}\r` : before;
  }
  return lines.join("\n");
};
