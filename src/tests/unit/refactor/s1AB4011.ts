/**
 * Web Stage 5 S1 (AB#4011, plan refactor-work/web-stage5-bridge-inventory.md sec. 6 row S1, owner-approved 2026-11-28): the unreachable
 * ResumeGPT tab is deleted (no tab button offers "ResumeGPT" and the only tab request is "Score"). ResumeSide.tsx lost exactly two lines:
 * the tab's import and the one JSX line that rendered it. The JSX line is not an import or mock statement, so it cannot be a stage5-rows
 * removal row (stage5-rewire.mjs check allows only those); both lines are put back here instead, the way bc1AB3929.ts does for BC1.
 * The Stage 3 guards pin this leaf through syncAB3850 (checkSyncAB3850 puts these lines back first), so they keep proving what they
 * proved; any other change still fails them. s1AB4011.test.ts pins the leaf to its base blob with only these lines removed.
 * Not a test file (no .test suffix). Delete with the guards in Stage 5.
 */

/** The leaf (under src/modules) S1 edited. */
export const S1_AB4011_LEAF = "candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide.tsx";
/** develop2-refactor before S1 and S2 (#715 merge; the leaf's blob is the same at the S2 head d31f59a5, this PR's first base). */
export const S1_AB4011_BASE = "96d1acb8";
/** [the removed line, the kept line right before it, the kept line right after it], in file order. */
export const S1_AB4011_REMOVED: ReadonlyArray<readonly [string, string, string]> = [
  [
    "import ResumeGPTTab from \"../resumeGPT/ResumeGPTTab\";",
    "import { getAccountEmail, getActiveTemplateDomain, useAccountEmail } from \"../../../templates/_utils/activeTemplateDomain\";",
    "import AIReviewTab from \"../aiReview/AIReviewTab\";",
  ],
  [
    "          {activeTab === \"ResumeGPT\" && <ResumeGPTTab />}",
    "          {activeTab === \"Score\" && <ScoreTab onFixNow={handleFixNow} compact={embedded} />}",
    "          {activeTab === \"AI Review\" && <AIReviewTab />}",
  ],
];

/**
 * `text` (a leaf under src/modules, as read) with the S1 lines put back. Other leaves, and a text that has both S1 lines (already undone,
 * or S1 reverted), come back unchanged. Otherwise each removed line goes back between its two neighbours, which must stand next to each
 * other exactly once; when they do not (a further edit, or only one S1 line put back), this throws, so the calling guard fails.
 */
export const undoS1AB4011 = (leaf: string, text: string): string => {
  if (leaf !== S1_AB4011_LEAF) return text;
  const lines = text.split("\n");
  if (S1_AB4011_REMOVED.every(([line]) => lines.includes(line))) return text;
  for (const [line, prev, next] of S1_AB4011_REMOVED) {
    const at = lines.flatMap((l, i) => (l === prev && lines[i + 1] === next ? [i + 1] : []));
    if (at.length !== 1) {
      throw new Error(`s1AB4011: ${leaf}: the kept lines around a removed line must stand next to each other exactly once (found ${at.length}): ${line}`);
    }
    lines.splice(at[0], 0, line);
  }
  return lines.join("\n");
};
