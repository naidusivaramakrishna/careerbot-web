/**
 * develop2 sync 2026-11-26b (AB#3850): develop2 1d4af52b (PR #636, resume-builder section menu: Rename / Hide, hidden sections left out of
 * downloads, section names in PDF / Word downloads, list download file names) merged into develop2-refactor f9a2d6ef. #636 edited 15 files
 * the refactor had moved; each change was ported into the moved leaf (the old path stays the bridge), and its 4 new source files sit in
 * the modules (old paths are new bridges). Every such leaf is pinned here as develop2's file at its old path with exactly the listed lines
 * replaced ([leaf line, develop2 line]: an import specifier rewritten to the module path the leaf already uses, or the one pre-sync AB#3480
 * type fix) and the listed leaf-only lines (the AB#3612 @ts-expect-error comments). syncAB3850.test.ts proves that, and that each rewritten
 * specifier reaches the same file.
 * The move and rewire guards written before this sync (resumeBuilderPart*Bridges, finishResumeBuilderRewire*) pin the resume-builder
 * leaves to older blobs plus their own rewires. For the leaves this sync changed, undoSyncAB3850 first checks the leaf with
 * checkSyncAB3850 and then hands those guards the leaf as it was before the sync (develop2-refactor f9a2d6ef), so they keep proving what
 * they proved; the undo chains call it first (undoAB3846, undoAB3829). Not a test file (no .test suffix). Delete with the bridges in Stage 5.
 * Web Stage 5 BC1 (AB#3929) changed one later line of a ported leaf (a type annotation): checkSyncAB3850 puts it back first (bc1AB3929.ts).
 * Web Stage 5 S1 (AB#4011) removed 2 lines of ResumeSide.tsx (the deleted ResumeGPT tab's import and render line): checkSyncAB3850 puts
 * them back first too (s1AB4011.ts).
 */
import { execFileSync } from "node:child_process";
import { undoPR682 } from "./featurePR682";

import { undoBC1AB3929 } from "./bc1AB3929";
import { undoS1AB4011 } from "./s1AB4011";
import { pathOf } from "./stage5Deleted"; // D2a (AB#3970): a deleted bridge path is built at runtime

/** develop2 commit this sync merged. */
export const SYNC_AB3850_D2 = "1d4af52b";
/** develop2-refactor before this sync (the merge commit's first parent). */
export const SYNC_AB3850_PRE = "f9a2d6ef";
/** develop2 renamed this test file in #636; guards written before the sync name it by its old path. */
export const SYNC_AB3850_RENAMED_TESTS: Readonly<Record<string, string>> = {
  "src/tests/unit/features/resume-builder-enhancer/sectionCompletionCircle.test.tsx":
    "src/tests/unit/features/resume-builder-enhancer/sectionProgressCount.test.tsx",
};
/** A test path as a guard written before the sync names it -> the path it has now. */
export const renamedTestAB3850 = (path: string): string => SYNC_AB3850_RENAMED_TESTS[path] ?? path;

type Port = {
  /** the file's path under src/ on develop2 (the old path, a bridge here) */
  old: string;
  /** [line in the leaf, line in develop2's file] - each replaces exactly one develop2 line, in order */
  pairs: ReadonlyArray<readonly [string, string]>;
  /** [line only the leaf has, number of the develop2 line it must stand right before] (Codex r1 P3: pinned to its place, not just its text) */
  extra: ReadonlyArray<readonly [string, number]>;
};

const gitShow = (rev: string, path: string): string => {
  try {
    return execFileSync("git", ["show", `${rev}:${path}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
    throw new Error(`syncAB3850: ${rev}:${path} is not in this clone; fetch full history (git fetch --unshallow)`);
  }
};

/** develop2's text of a ported leaf's old path at SYNC_AB3850_D2. */
export const develop2TextAB3850 = (leaf: string): string => gitShow(SYNC_AB3850_D2, `src/${SYNC_AB3850_PORTS[leaf].old}`);

/**
 * Throws unless `text` (leaf under src/modules, as read from disk) is develop2's file at the old path with exactly the listed lines
 * replaced and the listed lines added: every other line, its line end included, byte for byte; every listed change used exactly once.
 */
export const checkSyncAB3850 = (leaf: string, text: string): void => {
  const port = SYNC_AB3850_PORTS[leaf];
  if (!port) throw new Error(`syncAB3850: ${leaf} is not a ported leaf`);
  const d2 = develop2TextAB3850(leaf).split("\n");
  const now = undoS1AB4011(leaf, undoBC1AB3929(leaf, text)).split("\n");
  const pairUsed = port.pairs.map(() => false);
  const extraUsed = port.extra.map(() => false);
  let i = 0;
  for (let j = 0; j < now.length; j += 1) {
    if (i < d2.length && now[j] === d2[i]) {
      i += 1;
      continue;
    }
    const line = now[j].replace(/\r$/, "");
    if (i < d2.length && now[j].endsWith("\r") === d2[i].endsWith("\r")) {
      const want = d2[i].replace(/\r$/, "");
      const k = port.pairs.findIndex(([a, b], n) => !pairUsed[n] && a === line && b === want);
      if (k >= 0) {
        pairUsed[k] = true;
        i += 1;
        continue;
      }
    }
    const e = port.extra.findIndex(([x, before], n) => !extraUsed[n] && x === line && before === i + 1);
    if (e >= 0) {
      extraUsed[e] = true;
      continue;
    }
    throw new Error(`syncAB3850: ${leaf} line ${j + 1} is neither develop2's line ${i + 1} nor a listed change: ${line}`);
  }
  if (i !== d2.length) throw new Error(`syncAB3850: ${leaf} lacks develop2's lines from line ${i + 1}: ${d2[i]}`);
  const unused = [...port.pairs.filter((_p, n) => !pairUsed[n]).map(([a]) => a), ...port.extra.filter((_x, n) => !extraUsed[n]).map(([x]) => x)];
  if (unused.length) throw new Error(`syncAB3850: ${leaf} lacks listed lines: ${unused.join(" | ")}`);
};

const RBE = "src/tests/unit/features/resume-builder-enhancer/";
const rbe = (...names: string[]) => names.map((n) => `${RBE}${n}`);
const RB_LEAF = "@/modules/candidate-features/resume-builder/";
/**
 * The develop2 #636 tests that mock each leaf after this sync moved their old-path vi.mock ids to the leaf the old bridge re-exports (a
 * leaf mock also covers the old path and every door; the moved code imports the leaves, so an old-path mock would no longer reach it). The
 * guards that pin the exact mockers of a leaf add these (withSyncMockersAB3850); syncAB3850.test.ts pins the list against the tree.
 */
export const SYNC_AB3850_LEAF_MOCKERS: Readonly<Record<string, readonly string[]>> = {
  "@/modules/candidate-features/enhancer/enhancerApi": rbe("EditorTab.sectionMenu.test.tsx", "PreviewPanel.sectionTitles.test.tsx",
    "listDownloadParity.test.tsx", "sectionOrder.blankUploadEntries.test.tsx"),
  "@/modules/candidate-features/profile/userApi": rbe("ResumeListPage.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/aiReview/AIReviewTab`]: rbe("sectionOrder.blankUploadEntries.test.tsx"),
  [`${RB_LEAF}creation/_components/editor/CustomSectionEditor`]: rbe("EditorTab.sectionMenu.test.tsx"),
  [`${RB_LEAF}creation/_components/editor/EditorTab`]: rbe("ResumeSide.sectionMenu.test.tsx", "sectionOrder.blankUploadEntries.test.tsx"),
  [`${RB_LEAF}creation/_components/job/JobMatchTab`]: rbe("ResumeSide.sectionMenu.test.tsx"),
  // Stage 5 S1 (AB#4011) deleted the ResumeGPTTab leaf, and with it this sync's sectionOrder.blankUploadEntries mock of it
  [`${RB_LEAF}creation/_components/ResumeRegionSelect`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/resumeSidebar/BuilderTabs`]: rbe("ResumeSide.sectionMenu.test.tsx"),
  [`${RB_LEAF}creation/_components/resumeSidebar/Tabs`]: rbe("sectionOrder.blankUploadEntries.test.tsx"),
  [`${RB_LEAF}creation/_components/score/ScoreTab`]: rbe("ResumeSide.sectionMenu.test.tsx", "sectionOrder.blankUploadEntries.test.tsx"),
  [`${RB_LEAF}creation/_components/templates/TemplateFive`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/templates/TemplateFour`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/templates/TemplateOne`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/templates/TemplateThree`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/templates/TemplateTwo`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_components/templates/TemplatesTab`]: rbe("ResumeSide.sectionMenu.test.tsx"),
  [`${RB_LEAF}creation/_context/ResumeContext`]: rbe("EditorTab.sectionMenu.test.tsx", "PreviewPanel.sectionTitles.test.tsx",
    "ResumeSide.sectionMenu.test.tsx", "ScoreTab.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_context/ScoreContext`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_hooks/useFixedTextHighlights`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_hooks/usePreviewLayout`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_hooks/useResumeScorePreview`]: rbe("PreviewPanel.sectionTitles.test.tsx", "ScoreTab.sectionTitles.test.tsx",
    "listDownloadParity.test.tsx"),
  [`${RB_LEAF}creation/_lib/builderFixHighlights`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}templates/_utils/activeTemplateDomain`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}templates/_utils/sectionOrder`]: rbe("sectionOrder.blankUploadEntries.test.tsx", "sectionOrder.hideRestoresPlace.test.tsx",
    "sectionRename.hideUnhide.test.tsx"),
  [`${RB_LEAF}templates/Template2`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}templates/Template3`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  [`${RB_LEAF}templates/Template4`]: rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx"),
  "@/modules/candidate-features/resume-core/hooks/useCatalogues": rbe("PreviewPanel.sectionTitles.test.tsx"),
  "@/modules/candidate-features/resume-core/resumeApi": rbe("EditorTab.sectionMenu.test.tsx", "PreviewPanel.sectionTitles.test.tsx",
    "ScoreTab.sectionTitles.test.tsx", "SectionMenu.test.tsx", "listDownloadParity.test.tsx", "sectionOrder.blankUploadEntries.test.tsx",
    "sectionOrder.hideRestoresPlace.test.tsx", "sectionRename.hideUnhide.test.tsx"),
  "@/modules/foundation/http/http": rbe("sectionOrder.blankUploadEntries.test.tsx", "sectionOrder.hideRestoresPlace.test.tsx",
    "sectionRename.hideUnhide.test.tsx"),
  "@/modules/foundation/logger/logger": rbe("PreviewPanel.sectionTitles.test.tsx", "listDownloadParity.test.tsx",
    "sectionOrder.blankUploadEntries.test.tsx", "sectionOrder.hideRestoresPlace.test.tsx", "sectionRename.hideUnhide.test.tsx"),
  "@/modules/foundation/tracing/tracing": rbe("sectionOrder.blankUploadEntries.test.tsx", "sectionOrder.hideRestoresPlace.test.tsx",
    "sectionRename.hideUnhide.test.tsx"),
};
/** A guard's exact mocker list of `leafSpec` (written before this sync) with the renamed test's current path and this sync's mockers, sorted. */
export const withSyncMockersAB3850 = (leafSpec: string, files: readonly string[]): string[] =>
  [...files.map(renamedTestAB3850), ...(SYNC_AB3850_LEAF_MOCKERS[leafSpec] ?? [])].sort();

/** The resume-builder leaves this sync changed that the older move / rewire guards pin (paths under src/modules). */
export const SYNC_AB3850_UNDO: ReadonlySet<string> = new Set([
  "creation/_components/PreviewPanel.tsx", "creation/_components/editor/EditorTab.tsx", "creation/_components/editor/SectionItem.tsx",
  "creation/_components/resumeSidebar/ResumeSide.tsx", "creation/_components/score/ScoreTab.tsx",
  "creation/_components/templates/SectionOrderPanel.tsx", "creation/_components/templates/TemplatesTab.tsx",
  "creation/_context/ResumeContext.tsx", "creation/_lib/sectionOrderStorage.ts", "creation/_utils/sectionPayloadKeys.ts",
  "start/_components/ResumeThumbnail.tsx",
].map((f) => `candidate-features/resume-builder/${f}`));

/** The pre-sync text of a SYNC_AB3850_UNDO leaf (develop2-refactor f9a2d6ef). */
export const preSyncTextAB3850 = (leaf: string): string => gitShow(SYNC_AB3850_PRE, `src/modules/${leaf}`);

/**
 * `text` (a leaf under src/modules) as it was before this sync, for the guards written before it: a SYNC_AB3850_UNDO leaf is checked
 * (checkSyncAB3850, so a change outside the listed lines still fails) and its pre-sync text comes back; a text that already is the
 * pre-sync text (a second undo entry point in the same chain) and every other leaf come back unchanged.
 */
export const undoSyncAB3850 = (leaf: string, now: string): string => {
  const text = undoPR682(leaf, now); // develop2 PR #682's region edits are put back first (featurePR682.ts)
  if (!SYNC_AB3850_UNDO.has(leaf)) return text;
  const pre = preSyncTextAB3850(leaf);
  if (text === pre) return text;
  checkSyncAB3850(leaf, text);
  return pre;
};

export const SYNC_AB3850_PORTS: Readonly<Record<string, Port>> = {
  "candidate-features/enhancer/enhancerApi.ts": {
    old: pathOf("api", "enhancerApi.ts"), // D6b (AB#3995): a deleted bridge path is built at runtime
    pairs: [
      ["import httpClient from \"@/modules/foundation/http/doors/http\";",
        "import httpClient from \"@/lib/http\";"],
      ["import { logApiRequest, logApiResponse, logApiError } from \"@/modules/foundation/tracing\";",
        "import { logApiRequest, logApiResponse, logApiError } from \"@/lib/tracing\";"],
      ["import logger from \"@/modules/foundation/logger\";",
        "import logger from \"@/lib/logger\";"],
      ["import type { ParseResumeResponse, EnhancedResumeHistoryItem, EnhanceResumeResponse, UpdateEnhancedResumeRequest } from '@/modules/candidate-features/resume-core';",
        "import type { ParseResumeResponse, EnhancedResumeHistoryItem, EnhanceResumeResponse, UpdateEnhancedResumeRequest } from '@/types/api.types';"],
      ["import { normalizeScanResponse } from './aiScanResponse';",
        "import { normalizeScanResponse } from '@/utils/aiScanResponse';"],
      ["import type { ResumeRegion } from '@/modules/candidate-features/resume-core';",
        "import type { ResumeRegion } from '@/lib/resumeRegion';"],
      ["    parseResult.parsed_data = resumeData as import('@/modules/candidate-features/resume-core').ResumeData;",
        "    parseResult.parsed_data = resumeData as import('@/types/api.types').ResumeData;"],
    ],
    extra: [],
  },
  "candidate-features/resume-core/layoutOptions.ts": {
    old: pathOf("api", "layoutOptions.ts"),
    pairs: [],
    extra: [],
  },
  "candidate-features/resume-core/parserApi.ts": {
    old: pathOf("api", "parserApi.ts"),
    pairs: [
      ["import httpClient from \"@/modules/foundation/http/doors/http\";",
        "import httpClient from \"@/lib/http\";"],
      ["import { logApiRequest, logApiResponse, logApiError } from \"@/modules/foundation/tracing/doors/tracing\";",
        "import { logApiRequest, logApiResponse, logApiError } from \"@/lib/tracing\";"],
      ["import type { ParseResumeResponse, ParseFromProfileResponse, ParseJDResponse, ResumeData } from './types/api.types';",
        "import type { ParseResumeResponse, ParseFromProfileResponse, ParseJDResponse, ResumeData } from '@/types/api.types';"],
      ["import { resumeFileName } from \"./resumeFileName\";",
        "import { resumeFileName } from \"@/utils/resumeFileName\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-core/resumeApi.ts": {
    old: pathOf("api", "resumeApi.ts"),
    // the httpClient.post type line is the AB#3480 lint/type fix (de39340c), on develop2-refactor before this sync
    pairs: [
      ["import { httpClient } from '@/modules/foundation/http/doors/http';",
        "import { httpClient } from '@/lib/http';"],
      ["import logger from '@/modules/foundation/logger';",
        "import logger from '@/lib/logger';"],
      ["import { getSavedResumeRegion, hasSavedResumeRegion, regionFromPhone, type ResumeRegion } from './resumeRegion';",
        "import { getSavedResumeRegion, hasSavedResumeRegion, regionFromPhone, type ResumeRegion } from '@/lib/resumeRegion';"],
      ["import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';",
        "import { getProfile } from './userApi';"],
      ["import type { CustomSection, CustomField } from '@/modules/candidate-features/resume-builder/doors/resumeContextTypes';",
        "import type { CustomSection, CustomField } from '@/app/(resume)/builder/creation/_context/ResumeContext';"],
      ["): Promise<import('./types/api.types').AllResumesResponse> => {",
        "): Promise<import('@/types/api.types').AllResumesResponse> => {"],
      ["  const response = await httpClient.get<import('./types/api.types').AllResumesResponse>('/resumes/all', {",
        "  const response = await httpClient.get<import('@/types/api.types').AllResumesResponse>('/resumes/all', {"],
      ["    const response = await httpClient.post<{ id?: string; _id?: string; skill?: { id?: string } }>(",
        "    const response = await httpClient.post<{ id?: string; _id?: string }>("],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_components/PreviewPanel.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "PreviewPanel.tsx"),
    pairs: [
      ["import { withoutBlankEntries } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";",
        "import { withoutBlankEntries } from \"@/utils/blankEntries\";"],
      ["import Template2 from \"../../templates/Template2\";",
        "import Template2 from \"../../../templates/Template2\";"],
      ["import Template3 from \"../../templates/Template3\";",
        "import Template3 from \"../../../templates/Template3\";"],
      ["import Template4 from \"../../templates/Template4\";",
        "import Template4 from \"../../../templates/Template4\";"],
      ["import { downloadResume } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";",
        "import { downloadResume } from \"../../../../../api/resumeApi\";"],
      ["import { DEFAULT_RESUME_REGION, waitForPendingRegionSave, type ResumeRegion } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";",
        "import { DEFAULT_RESUME_REGION, waitForPendingRegionSave, type ResumeRegion } from \"@/lib/resumeRegion\";"],
      ["import { downloadEnhancedResume } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";",
        "import { downloadEnhancedResume } from \"../../../../../api/enhancerApi\";"],
      ["import type { LayoutOptions } from \"@/modules/candidate-features/resume-core/doors/layoutOptions\";",
        "import type { LayoutOptions } from \"../../../../../api/layoutOptions\";"],
      ["import { detectCareerLevel as detectCareerLevelUtil } from \"../../careerLevelDetection\";",
        "import { detectCareerLevel as detectCareerLevelUtil } from \"@/utils/careerLevelDetection\";"],
      ["import logger from \"@/modules/foundation/logger/doors/logger\";",
        "import logger from \"@/lib/logger\";"],
      ["import { useCatalogues } from \"@/modules/candidate-features/resume-core/doors/useCatalogues\";",
        "import { useCatalogues } from \"@/hooks/useCatalogues\";"],
      ["import { getAppliedCareerTemplate, resolveAccountEmail, useAccountEmail } from \"../../templates/_utils/activeTemplateDomain\";",
        "import { getAppliedCareerTemplate, resolveAccountEmail, useAccountEmail } from \"../../../templates/_utils/activeTemplateDomain\";"],
      ["import { resumeFileName } from \"@/modules/candidate-features/resume-core/doors/resumeFileName\";",
        "import { resumeFileName } from \"@/utils/resumeFileName\";"],
    ],
    extra: [
      ["  // @ts-expect-error TS2345 AB#3612: pre-existing type error, moved as-is", 161],
      ["            // @ts-expect-error TS2322 AB#3612: pre-existing type error, moved as-is", 324],
    ],
  },
  "candidate-features/resume-builder/creation/_components/editor/EditorTab.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "editor", "EditorTab.tsx"),
    pairs: [
      ["import { getAppliedCareerTemplate, useAccountEmail } from \"../../../templates/_utils/activeTemplateDomain\";",
        "import { getAppliedCareerTemplate, useAccountEmail } from \"@/app/(resume)/templates/_utils/activeTemplateDomain\";"],
      ["import { prepareEducationForPersistence } from \"@/modules/candidate-features/profile/doors/educationPersistence\";",
        "import { prepareEducationForPersistence } from \"@/utils/educationPersistence\";"],
      ["import { updateResume, getAllResumes, autoSaveResume, transformCustomSectionsForBackend } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";",
        "import { updateResume, getAllResumes, autoSaveResume, transformCustomSectionsForBackend } from \"@/api/resumeApi\";"],
      ["import { autoSaveEnhancedResume, updateEnhancedResume } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";",
        "import { autoSaveEnhancedResume, updateEnhancedResume } from \"@/api/enhancerApi\";"],
      ["import { getAccountEmail, getActiveTemplateDomain } from \"../../../templates/_utils/activeTemplateDomain\";",
        "import { getAccountEmail, getActiveTemplateDomain } from \"@/app/(resume)/templates/_utils/activeTemplateDomain\";"],
      ["import logger from \"@/modules/foundation/logger/doors/logger\";",
        "import logger from \"@/lib/logger\";"],
      ["import { cleanSectionTitle } from \"@/modules/candidate-features/resume-core/doors/layoutOptions\";",
        "import { cleanSectionTitle } from \"@/api/layoutOptions\";"],
    ],
    extra: [
      ["            // @ts-expect-error TS2345 AB#3612: pre-existing type error, moved as-is", 1171],
    ],
  },
  "candidate-features/resume-builder/creation/_components/editor/SectionItem.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "editor", "SectionItem.tsx"),
    pairs: [
      ["import { deleteResumeSection } from \"@/modules/candidate-features/resume-core/doors/resumeApi\"; // ✅ Import the delete API",
        "import { deleteResumeSection } from \"@/api/resumeApi\"; // ✅ Import the delete API"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "resumeSidebar", "ResumeSide.tsx"),
    pairs: [
      ["import { getAccountEmail, getActiveTemplateDomain, useAccountEmail } from \"../../../templates/_utils/activeTemplateDomain\";",
        "import { getAccountEmail, getActiveTemplateDomain, useAccountEmail } from \"@/app/(resume)/templates/_utils/activeTemplateDomain\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_components/score/ScoreTab.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "score", "ScoreTab.tsx"),
    pairs: [
      ["import { triggerScoreCalculation, getBuilderScore } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";",
        "import { triggerScoreCalculation, getBuilderScore } from \"@/api/resumeApi\";"],
      ["import { getNeedsValue, type BlankSlot } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";",
        "import { getNeedsValue, type BlankSlot } from \"@/api/enhancerApi\";"],
      ["import { useAccountEmail } from \"../../../templates/_utils/activeTemplateDomain\";",
        "import { useAccountEmail } from \"@/app/(resume)/templates/_utils/activeTemplateDomain\";"],
      ["  const previewScore  = useResumeScorePreview(resumeData as unknown as import(\"@/modules/candidate-features/resume-core/doors/resumeApi\").ResumeResponse);",
        "  const previewScore  = useResumeScorePreview(resumeData as unknown as import(\"@/api/resumeApi\").ResumeResponse);"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_components/templates/SectionOrderPanel.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "templates", "SectionOrderPanel.tsx"),
    pairs: [],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_components/templates/TemplatesTab.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "templates", "TemplatesTab.tsx"),
    pairs: [
      ["import { getTemplatesByCategory, applyTemplateToResume, getTemplateCategories, getTemplateById, TemplateResponse } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";",
        "import { getTemplatesByCategory, applyTemplateToResume, getTemplateCategories, getTemplateById, TemplateResponse } from \"@/api/resumeApi\";"],
      ["import logger from \"@/modules/foundation/logger/doors/logger\";",
        "import logger from \"@/lib/logger\";"],
      ["import { getProfile } from \"@/modules/candidate-features/profile/doors/userApi\";",
        "import { getProfile } from \"@/api/userApi\";"],
      ["import { getSectionOrderByDomainAndCareer, getSectionOrderFromTemplate, addCareerLevelSections, SECTION_KEY_TO_DISPLAY_NAME, getDomainSectionOrder } from \"../../../templates/_utils/domainSectionOrder\";",
        "import { getSectionOrderByDomainAndCareer, getSectionOrderFromTemplate, addCareerLevelSections, SECTION_KEY_TO_DISPLAY_NAME, getDomainSectionOrder } from \"@/app/(resume)/templates/_utils/domainSectionOrder\";"],
      ["import { detectCareerLevel as detectCareerLevelUtil } from \"../../../careerLevelDetection\";",
        "import { detectCareerLevel as detectCareerLevelUtil } from \"@/utils/careerLevelDetection\";"],
      ["import { DOMAIN_FAMILY_IMAGES, FALLBACK_TEMPLATE_IMAGE } from \"../../../templates/_constants/templateImages\";",
        "import { DOMAIN_FAMILY_IMAGES, FALLBACK_TEMPLATE_IMAGE } from \"@/app/(resume)/templates/_constants/templateImages\";"],
      ["import { resolveTemplateImageUrl } from \"@/modules/foundation/utils/doors/imageUtils\";",
        "import { resolveTemplateImageUrl } from \"@/lib/imageUtils\";"],
      ["import { TemplatePreviewRenderer } from \"@/modules/candidate-features/resume-core/doors/TemplatePreviewRenderer\";",
        "import { TemplatePreviewRenderer } from \"@/components/templates\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_context/ResumeContext.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_context", "ResumeContext.tsx"),
    pairs: [
      ["import { getResumeById } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";",
        "import { getResumeById } from \"@/api/resumeApi\";"],
      ["import { httpClient } from \"@/modules/foundation/http/doors/http\";",
        "import { httpClient } from \"@/lib/http\";"],
      ["import { isResumeRegion, type ResumeRegion } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";",
        "import { isResumeRegion, type ResumeRegion } from \"@/lib/resumeRegion\";"],
      ["import { getEnhancedResume, applyFix, deleteFix, addSkillToEnhancedResume } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";",
        "import { getEnhancedResume, applyFix, deleteFix, addSkillToEnhancedResume } from \"@/api/enhancerApi\";"],
      ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";",
        "import { hasEntryContent } from \"@/utils/blankEntries\";"],
      ["import type { ATSScore, ATSSectionScore, ATSSectionDeduction, AtsDisplay, EnhancedSuggestion, EnhanceResumeResponse } from \"@/modules/candidate-features/resume-core/doors/apiTypes\";",
        "import type { ATSScore, ATSSectionScore, ATSSectionDeduction, AtsDisplay, EnhancedSuggestion, EnhanceResumeResponse } from \"@/types/api.types\";"],
      ["import { mapParserOutputToBuilderData } from \"@/modules/candidate-features/resume-core/doors/resumeMappers\";",
        "import { mapParserOutputToBuilderData } from \"@/utils/resumeMappers\";"],
      ["import { normalizeEducationForBuilder } from \"@/modules/candidate-features/profile/doors/educationPersistence\";",
        "import { normalizeEducationForBuilder } from \"@/utils/educationPersistence\";"],
      ["import { getSectionOrder } from \"../../templates/_utils/sectionOrder\";",
        "import { getSectionOrder } from \"../../../templates/_utils/sectionOrder\";"],
      ["import { getSkillsEditorDomain, resolveAccountEmail } from \"../../templates/_utils/activeTemplateDomain\";",
        "import { getSkillsEditorDomain, resolveAccountEmail } from \"../../../templates/_utils/activeTemplateDomain\";"],
      ["import { domainSkillKeyForSlug, slugifySkillCategory } from \"@/modules/candidate-features/resume-core/doors/domainSkills\";",
        "import { domainSkillKeyForSlug, slugifySkillCategory } from \"@/config/domainSkills\";"],
      ["import logger from \"@/modules/foundation/logger/doors/logger\";",
        "import logger from \"@/lib/logger\";"],
      ["              const { getDefaultTemplate } = await import(\"@/modules/candidate-features/resume-core/doors/resumeApi\");",
        "              const { getDefaultTemplate } = await import(\"@/api/resumeApi\");"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_lib/sectionOrderStorage.ts": {
    old: pathOf("app", "(resume)", "builder", "creation", "_lib", "sectionOrderStorage.ts"),
    pairs: [],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_utils/sectionPayloadKeys.ts": {
    old: pathOf("app", "(resume)", "builder", "creation", "_utils", "sectionPayloadKeys.ts"),
    pairs: [
      ["import { filterSkillsByDomain } from \"../../templates/skillsFilterByDomain\";",
        "import { filterSkillsByDomain } from \"../../../templates/skillsFilterByDomain\";"],
      ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";",
        "import { hasEntryContent } from \"@/utils/blankEntries\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/start/_components/ResumeThumbnail.tsx": {
    old: pathOf("app", "(resume)", "builder", "start", "_components", "ResumeThumbnail.tsx"),
    pairs: [
      ["import { getResumePreviewImage } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";",
        "import { getResumePreviewImage } from \"@/api/resumeApi\";"],
      ["import { previewEnhancedResumePDFOnly } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";",
        "import { previewEnhancedResumePDFOnly } from \"@/api/enhancerApi\";"],
      ["import { resolveAccountEmail } from \"../../templates/_utils/activeTemplateDomain\";",
        "import { resolveAccountEmail } from \"@/app/(resume)/templates/_utils/activeTemplateDomain\";"],
      ["import logger from \"@/modules/foundation/logger/doors/logger\";",
        "import logger from \"@/lib/logger\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/_lib/exportOptions.ts": {
    old: pathOf("app", "(resume)", "builder", "_lib", "exportOptions.ts"),
    pairs: [
      ["import type { SectionTitleOptions } from \"@/modules/candidate-features/resume-core/doors/layoutOptions\";",
        "import type { SectionTitleOptions } from \"@/api/layoutOptions\";"],
      ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";",
        "import { hasEntryContent } from \"@/utils/blankEntries\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/_lib/savedStyle.ts": {
    old: pathOf("app", "(resume)", "builder", "_lib", "savedStyle.ts"),
    pairs: [
      ["import { detectCareerLevel } from \"../careerLevelDetection\";",
        "import { detectCareerLevel } from \"@/utils/careerLevelDetection\";"],
      ["import type { LayoutOptions } from \"@/modules/candidate-features/resume-core/doors/layoutOptions\";",
        "import type { LayoutOptions } from \"@/api/layoutOptions\";"],
    ],
    extra: [],
  },
  "candidate-features/resume-builder/creation/_components/editor/SectionMenu.tsx": {
    old: pathOf("app", "(resume)", "builder", "creation", "_components", "editor", "SectionMenu.tsx"),
    pairs: [],
    extra: [],
  },
  "candidate-features/resume-core/resumeFileName.ts": {
    old: pathOf("utils", "resumeFileName.ts"),
    pairs: [],
    extra: [],
  },
};
