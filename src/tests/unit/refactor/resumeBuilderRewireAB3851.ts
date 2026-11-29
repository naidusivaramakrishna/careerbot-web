/**
 * AB#3851 (resume-builder finish: the resume list route, 2026-11-26; the follow-up the develop2 sync 1126b, AB#3850 / develop2 #636, left in
 * SYNC_FOLLOWUPS): the exact lines this PR changed in files that existed before it, as data for its guard
 * (finishResumeBuilderListRoute.test.ts) and for the older guards that read these files as they were before (they call undoAB3851 first):
 * - the Next route file src/app/(resume)/builder/start/list/page.tsx: 21 import lines, each with its one old-path specifier (an old-path bridge)
 *   replaced by the module split door that re-exports the same leaf (same quote character, nothing else on the line changed); its
 *   `export interface Resume` moved verbatim into resume-builder/start/list/listPageTypes.ts, and the route imports it back through
 *   doors/listPageTypes and still exports the name (AB#3829 did the same for the start page);
 * - the resume-builder layout shim start/list/page.ts (the last src/app import inside resume-builder): re-exports Resume from ./listPageTypes;
 * - ResumeListPage.test.tsx: its ResumeCard and DownloadModal vi.mock ids moved from the old paths to the leaves (the route now loads the
 *   leaves through the doors, so an old-path mock would no longer replace them).
 * The old mock ids are built from parts, so the text scans of other guards never read this file's table data as a real mock.
 * Not a test file (no .test suffix). Delete together with the bridges in Stage 5.
 */
import { relative, sep } from "node:path";

import { undoSyncAB4027 } from "./syncAB4027";

export const AB3851_ROUTE ="src/app/(resume)/builder/start/list/page.tsx";
/** The route file's text before this PR is develop2's file at this commit (the sync 1126b merged it byte for byte). */
export const AB3851_ROUTE_D2 = "1d4af52b";

const RB = "@/modules/candidate-features/resume-builder/doors/";
const RC = "@/modules/candidate-features/resume-core/doors/";
// the line after = the line before with its one quoted specifier replaced by `spec` (same quote character)
const row = (before: string, spec: string): readonly [string, string] => {
  const q = [...before.matchAll(/(["'])([^"']+)\1/g)];
  if (q.length !== 1) throw new Error(`AB#3851: expected one quoted specifier in ${before}`);
  const [whole, quote] = q[0];
  return [before, before.replace(whole, () => `${quote}${spec}${quote}`)] as const;
};

/** [line before, line after] for the 21 rewired import lines of the route file, in file order. */
export const AB3851_ROUTE_REWIRES: ReadonlyArray<readonly [string, string]> = [
  row("import { getAllResumesUnified, downloadResume, getBuilderScore, getResumeById, ResumeResponse } from '@/api/resumeApi';", `${RC}resumeApi`),
  row("import { getProfile } from '@/api/userApi';", "@/modules/candidate-features/profile/doors/userApi"),
  row("import { downloadEnhancedResume, getEnhancedResume } from '@/api/enhancerApi';", "@/modules/candidate-features/enhancer/doors/enhancerApi"),
  row("import { waitForPendingRegionSave } from '@/lib/resumeRegion';", `${RC}resumeRegion`),
  row("import { resolveAccountEmail } from '@/app/(resume)/templates/_utils/activeTemplateDomain';", `${RB}activeTemplateDomain`),
  row("import { listExportOptions } from '../../_lib/exportOptions';", `${RB}exportOptions`),
  row("import { resumeFileName } from '@/utils/resumeFileName';", `${RC}resumeFileName`),
  row("import { mapParserOutputToBuilderData } from '@/utils/resumeMappers';", `${RC}resumeMappers`),
  row("import type { ATSScore, EnhancedResumeSummary } from '@/types/api.types';", `${RC}apiTypes`),
  row("import { getEnhancedCurrentScore } from '@/app/(resume)/builder/creation/_utils/enhancedScore';", `${RB}enhancedScore`),
  row("import { formatDateResume } from '@/utils/formatDateResume';", `${RC}formatDateResume`),
  row("import DownloadModal from '../_components/DownloadModal';", `${RB}DownloadModal`),
  row("import ResumeCard from '../_components/ResumeCard';", `${RB}ResumeCard`),
  row("import { computeEnhancedCompletion, computeResumeCompletion, readEnhancedTargetRole } from '../_components/resumeCompletion';",
    `${RB}resumeCompletion`),
  row("import ResumeTableRow from '../_components/ResumeTableRow';", `${RB}ResumeTableRow`),
  row("import { getPrimaryResumeId, setPrimaryResumeId } from '@/lib/primaryResume';", `${RC}primaryResume`),
  row("import SortSelect, { type SortOption } from '../_components/SortSelect';", `${RB}SortSelect`),
  row("import ViewModeSelect, { type ViewMode } from '../_components/ViewModeSelect';", `${RB}ViewModeSelect`),
  row("import logger from \"@/lib/logger\";", "@/modules/foundation/logger/doors/logger"),
  row("import { computePreviewScore } from '../../creation/_lib/computePreviewScore';", `${RB}computePreviewScore`),
  row("import { enhancedReadBudget } from '../_components/enhancedReadQueue';", `${RB}enhancedReadQueue`),
];

/** The type door the route file imports the moved type from. */
export const AB3851_TYPES_DOOR = `${RB}listPageTypes`;
/** The type leaf (moved verbatim from the route file). */
export const AB3851_TYPES_LEAF = "src/modules/candidate-features/resume-builder/start/list/listPageTypes.ts";
/** The route file's `export interface Resume` block, verbatim (it followed the last import line and one blank line). */
export const AB3851_RESUME_TYPE = `export interface Resume {
  id: string;
  initials: string;
  name: string;
  job: string;
  score: number;
  modified: string;
  created: string;
  createdAt: string;
  updatedAt: string;
  primary: boolean;
  source?: 'enhanced' | 'builder';
  /** % of the core sections that have content (filled in by the card view's progress bar). */
  completion?: number | null;
}
`;
/** What replaced the blank line + the interface in the route file. */
export const AB3851_ROUTE_TYPE_LINES =
  `import type { Resume } from '${AB3851_TYPES_DOOR}';\n\nexport type { Resume } from '${AB3851_TYPES_DOOR}';\n`;

// built at runtime: the shim was deleted in Stage 5 D6a (AB#3994), its text is read from git history
export const AB3851_SHIM = ["src", "modules", "candidate-features", "resume-builder", "start", "list", "page.ts"].join("/");
const SHIM_HEAD = "// @refactor-bridge AB#3493: layout shim for the moved ResumeCard ('../list/page', type-only); ";
export const AB3851_SHIM_BEFORE =
  `${SHIM_HEAD}real file src/app/(resume)/builder/start/list/page.tsx (route, stays) - delete in Stage 5\n` +
  `export type { Resume } from '@/app/(resume)/builder/start/list/page';\n`;
export const AB3851_SHIM_AFTER =
  `${SHIM_HEAD}the type lives in ./listPageTypes since AB#3851 (moved out of the route file src/app/(resume)/builder/start/list/page.tsx, ` +
  "which stays) - delete in Stage 5\n" +
  "export type { Resume } from './listPageTypes';\n";

export const AB3851_TEST = "src/tests/unit/features/resume-builder-enhancer/ResumeListPage.test.tsx";
const mockLine = (spec: string) => ["vi", `mock('${spec}', () => ({`].join(".");
const OLD_START = ["..", "..", "..", "..", "app", "(resume)", "builder", "start", "_components"].join("/");
const LEAF_START = "@/modules/candidate-features/resume-builder/start/_components";
/** [vi.mock line before, after] in ResumeListPage.test.tsx. */
export const AB3851_TEST_REPOINTS: ReadonlyArray<readonly [string, string]> = ["ResumeCard", "DownloadModal"].map((n) =>
  [mockLine(`${OLD_START}/${n}`), mockLine(`${LEAF_START}/${n}`)] as const);

const swapLine = (path: string, text: string, now: string, then: string): string => {
  const lines = text.split("\n");
  const at = lines.flatMap((l, i) => (l === now ? [i] : []));
  if (at.length !== 1) throw new Error(`AB#3851: ${path} must contain this line exactly once (found ${at.length}): ${now}`);
  lines[at[0]] = then;
  return lines.join("\n");
};

/**
 * `text` (a file as read from disk; `path` repo-relative "src/..." or absolute) with every AB#3851 change put back: the route file's
 * type lines and its 21 import lines, the shim's text and the list page test's two mock lines. Each changed line must be in the text exactly
 * once (otherwise this throws, so the calling guard fails); a file AB#3851 did not change comes back unchanged. The newer develop2 sync
 * AB#4027 (PR #710: the route's download call, the list page test's download expectations) is put back first (syncAB4027.ts).
 */
export const undoAB3851 = (path: string, disk: string): string => {
  const key = path.startsWith(sep) ? relative(process.cwd(), path).split(sep).join("/") : path;
  const text = undoSyncAB4027(key, disk);
  if (key === AB3851_ROUTE) {
    if (text.split(AB3851_ROUTE_TYPE_LINES).length !== 2) throw new Error(`AB#3851: ${key} must contain the moved type's import lines once`);
    let t = text.replace(AB3851_ROUTE_TYPE_LINES, () => `\n${AB3851_RESUME_TYPE}`);
    for (const [before, after] of AB3851_ROUTE_REWIRES) t = swapLine(key, t, after, before);
    return t;
  }
  if (key === AB3851_SHIM) {
    if (text !== AB3851_SHIM_AFTER) throw new Error(`AB#3851: ${key} is not the AB#3851 shim text`);
    return AB3851_SHIM_BEFORE;
  }
  if (key === AB3851_TEST) return AB3851_TEST_REPOINTS.reduce((t, [before, after]) => swapLine(key, t, after, before), text);
  return text;
};
