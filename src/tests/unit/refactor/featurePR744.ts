/**
 * develop2 PR #744 (Coding Practice 1/3: module core, shared components) edits these leaves on purpose: the coding api and runApi leaves
 * gain the practice / submit-job functions (and import the shared ./pathSegment guard), and the app-shell Sidebar prefetches /coding-test. The older move guards pin each leaf's
 * export names or blob from before; PR744_ADDED_NAMES and undoPR744 hand them what PR #744 added, so they keep proving what they proved.
 * Each edit is [text in the leaf now, text before PR #744]. Every "now" text must occur exactly once (any other change to the leaf still
 * fails the calling guard); a text that already is the pre-PR text (none of them occur) comes back unchanged. Not a test file (no .test
 * suffix). Delete with the bridges in Stage 5.
 */

type Edit = readonly [string, string];

/** Runtime names PR #744 added to a leaf ([leaf under src/modules, names]). */
export const PR744_ADDED_NAMES: Readonly<Record<string, readonly string[]>> = {
  "assessment-runner/coding/api.ts": [
    "fetchAdvancedPracticeProblem", "fetchAdvancedPracticeProblems", "fetchAdvancedPracticeTopics", "fetchDashboard",
    "fetchDifficultyCount", "fetchLanguageHome", "fetchLanguageTopics", "fetchTopicQuestions",
  ],
  "assessment-runner/coding/runApi.ts": ["jobRecordToJudgeResponse", "pollSubmitResult", "submitAsync"],
};

/** Relative imports PR #744 added to a leaf, after its pinned ones in file order (round 2: the shared request-path segment guard). */
export const PR744_ADDED_RELATIVE: Readonly<Record<string, readonly string[]>> = {
  "assessment-runner/coding/api.ts": ["./pathSegment"],
  "assessment-runner/coding/runApi.ts": ["./pathSegment"],
};

/** [leaf under src/modules, its PR #744 edits in file order] */
export const PR744_EDITS: Readonly<Record<string, readonly Edit[]>> = {
  "b2c/app-shell/components/Sidebar.tsx": [
    ["  // Sidebar items are buttons because some destinations need smart routing,\n  // so they do not receive Next.js Link's automatic route prefetching. Warm\n  // Coding Practice while the shared shell is idle; otherwise its first click\n  // has to wait for the route request and middleware before navigation starts.\n  useEffect(() => {\n    router.prefetch?.('/coding-test');\n  }, [router]);\n\n",
      ""],
  ],
};

/** `disk` (a leaf under src/modules, or its path from the repo root) as it was before PR #744; other leaves come back unchanged. */
export const undoPR744 = (leaf: string, disk: string): string => {
  const edits = PR744_EDITS[leaf.replace(/^(src\/)?modules\//, "")];
  if (!edits) return disk;
  const counts = edits.map(([now]) => disk.split(now).length - 1);
  if (counts.every((n) => n === 0)) return disk;
  let out = disk;
  edits.forEach(([now, before], i) => {
    if (counts[i] !== 1) throw new Error(`PR #744: ${leaf} must contain this edit exactly once (found ${counts[i]}): ${now.slice(0, 120)}`);
    out = out.replace(now, () => before);
  });
  return out;
};
