/**
 * develop2 sync 2026-11-29b (AB#4027): develop2 9a0355ee (PR #710, resume editor foundations 1/3: section content, order and hidden-item
 * helpers, hidden personal details / content left out of downloads, skill rename) merged into develop2-refactor c8d3ecc3. develop2 has the
 * module layout, so #710 edited the module leaves themselves: every file it changed is develop2's file byte for byte on this branch, as
 * the guards read it (Stage 5 rows put back, stage5Undo.ts). The one exception is the one conflict, enhancerApi.ts: the Stage 5 row line
 * (690-3952, line 6) stays byte for byte and #710's two new layout helpers sit on their own import line from the same split door
 * (SYNC_AB4027_RESOLUTIONS lists it).
 * The older move / rewire / sync guards pin some of those files to the text they had before; undoSyncAB4027 hands them the file as it was
 * before this sync (develop2-refactor c8d3ecc3, Stage 5 rows put back), so they keep proving what they proved. undoPR682 (featurePR682.ts,
 * the end of the resume-builder undo chains) and undoAB3851 (the list route) call it first. It changes a text only when it is develop2's
 * file (after the listed resolution), so it can sit at more than one point of an undo chain; any other text comes back unchanged and the
 * calling guard compares it as before. syncAB4027.test.ts pins this helper. Not a test file (no .test suffix). Delete with the guards in
 * Stage 5.
 */
import { execFileSync } from "node:child_process";
import { isAbsolute, relative, sep } from "node:path";

import { stage5Undo } from "./stage5Undo";

/** develop2 commit this sync merged. */
export const SYNC_AB4027_D2 = "9a0355ee";
/** develop2-refactor before this sync (the merge commit's first parent). */
export const SYNC_AB4027_PRE = "c8d3ecc3";

const shown = new Map<string, string>();
const gitShow = (rev: string, path: string): string => {
  const key = `${rev}:${path}`;
  const hit = shown.get(key);
  if (hit !== undefined) return hit;
  let text: string;
  try {
    text = execFileSync("git", ["show", key], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
    throw new Error(`syncAB4027: ${key} is not in this clone; fetch full history (git fetch --unshallow)`);
  }
  shown.set(key, text);
  return text;
};

/**
 * The repo path ("src/...") of a file as the guards name it: absolute, "src/...", a path under src/ ("modules/...", "app/...") or a leaf
 * under src/modules ("candidate-features/...").
 */
export const repoPathAB4027 = (file: string): string => {
  const p = (isAbsolute(file) ? relative(process.cwd(), file) : file).split(sep).join("/").replace(/^\.\//, "");
  if (p.startsWith("src/")) return p;
  if (/^(modules|app|tests)\//.test(p)) return `src/${p}`;
  return `src/modules/${p}`;
};

/** The files (repo paths) this sync changed that older guards pin to their earlier text. */
export const SYNC_AB4027_UNDO: ReadonlySet<string> = new Set([
  "src/app/(resume)/builder/start/list/page.tsx",
  "src/modules/candidate-features/enhancer/enhancerApi.ts",
  "src/modules/candidate-features/resume-builder/_lib/exportOptions.ts",
  "src/modules/candidate-features/resume-builder/creation/_components/AchievementRow.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/InlineEditorContext.tsx",
  "src/modules/candidate-features/resume-builder/creation/_context/ResumeContext.tsx",
  "src/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet.ts",
  "src/modules/candidate-features/resume-builder/templates/Template2.tsx",
  "src/modules/candidate-features/resume-builder/templates/Template3.tsx",
  "src/modules/candidate-features/resume-core/layoutOptions.ts",
  "src/modules/candidate-features/resume-core/resumeApi.ts",
  "src/tests/unit/features/resume-builder-enhancer/ResumeListPage.test.tsx",
]);

const ENHANCER_LAYOUT_LINE =
  "import { appendLayoutParams, appendSectionTitles, cleanSectionTitle, type LayoutOptions, type SectionTitleOptions } from \"./layoutOptions\";\n";
/**
 * The sync's conflict resolutions, as the guards read the file ([repo path, [text on this branch, develop2's text]]): enhancerApi.ts keeps
 * the Stage 5 row line (shown here with the row put back) and imports #710's two new helpers on the next line from the same split door.
 */
export const SYNC_AB4027_RESOLUTIONS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  "src/modules/candidate-features/enhancer/enhancerApi.ts": [
    [`${ENHANCER_LAYOUT_LINE}import { appendHiddenContent, appendHiddenPersonalFields } from "@/modules/candidate-features/resume-core/doors/layoutOptions";\n`,
      ENHANCER_LAYOUT_LINE.replace("import { ", "import { appendHiddenContent, appendHiddenPersonalFields, ")],
  ],
};

/** develop2's text of a file at SYNC_AB4027_D2 (same path: develop2 has the module layout). */
export const develop2TextAB4027 = (file: string): string => gitShow(SYNC_AB4027_D2, repoPathAB4027(file));
/** The text of a file on develop2-refactor before this sync, as the guards read it (Stage 5 rows put back). */
export const preSyncTextAB4027 = (file: string): string => {
  const key = repoPathAB4027(file);
  return stage5Undo(key, gitShow(SYNC_AB4027_PRE, key));
};

/** `text` with the listed resolutions put back (develop2's lines); null when a resolution is not in the text exactly once. */
export const asDevelop2AB4027 = (file: string, text: string): string | null => {
  let out = text;
  for (const [now, d2] of SYNC_AB4027_RESOLUTIONS[repoPathAB4027(file)] ?? []) {
    if (out.split(now).length !== 2) return null;
    out = out.replace(now, () => d2);
  }
  return out;
};

/**
 * `text` (a file as the guards read it) as it was before this sync: a SYNC_AB4027_UNDO file that is develop2's file (after the listed
 * resolutions) comes back as its pre-sync text; every other text comes back unchanged.
 */
export const undoSyncAB4027 = (file: string, text: string): string => {
  const key = repoPathAB4027(file);
  if (!SYNC_AB4027_UNDO.has(key)) return text;
  if (asDevelop2AB4027(key, text) !== develop2TextAB4027(key)) return text;
  return preSyncTextAB4027(key);
};

/**
 * Runtime export names develop2 added to a moved leaf in this sync ([repo path, names]). The doors and the deleted old-path bridges hand
 * out the leaf with `export *`, so the name-set guards add them.
 */
export const SYNC_AB4027_ADDED_NAMES: Readonly<Record<string, readonly string[]>> = {
  "src/modules/candidate-features/enhancer/enhancerApi.ts": ["updateSkillInEnhancedResume"],
  "src/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet.ts": ["toListItems"],
  "src/modules/candidate-features/resume-core/layoutOptions.ts": ["appendHiddenContent", "appendHiddenPersonalFields"],
  "src/modules/candidate-features/resume-core/resumeApi.ts": ["updateSkillById"],
};

/** Files #710 added that import the resume context by a relative path (resumeBuilderPart6Bridges counts those importers). */
export const SYNC_AB4027_CONTEXT_IMPORTERS: readonly string[] = [
  "src/modules/candidate-features/resume-builder/creation/_utils/customSectionItems.ts",
  "src/modules/candidate-features/resume-builder/creation/_utils/sectionContent.ts",
  "src/modules/candidate-features/resume-builder/creation/_utils/skillCategoryOrder.ts",
];
