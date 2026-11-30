/**
 * Stage 3 resume-builder part 2 (AB#3493): 27 used files moved by git mv (byte-identical) into src/modules/candidate-features/resume-builder/
 * (old relative layout kept): builder creation _utils (10), _lib (4), _hooks (7), _context/ScoreContext, _components/score/FullAtsScoreCard +
 * MultiColorCircularScore, templates/_utils/educationScoreCell, start/_components ResumeCard, YourResumes. Two TYPE-ONLY
 * layout shims serve the moved files' relative type imports of route pages that stay (start/page, start/list/page); the part-2
 * creation/_context/ResumeContext shim became a runtime re-export in part 3 (AB#3495, pinned by resumeBuilderPart3Bridges).
 * This test proves: exact runtime names at base and old === leaf identity; exact bridge and shim texts (shims export no runtime value);
 * exported types identical; relative imports verbatim; one ScoreContext and one fix-highlight store behind the bridges; leaves equal to
 * their base blobs; mock-bypass guard; no product import of the leaves; front door unchanged.
 * The rows of the 3 bridges deleted in Stage 5 D1a and the 3 deleted in D2c (AB#3972) are gone.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { SYNC_AB4027_ADDED_NAMES } from "./syncAB4027";
import { dirname, join, normalize } from "node:path";
import React from "react";
import { act, renderHook } from "@testing-library/react";

import { describe, expect, it, vi } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import { oldSpec, pathOf } from "./stage5Deleted";

import * as newAiScoreReadiness from "@/modules/candidate-features/resume-builder/creation/_utils/aiScoreReadiness";
import * as newCustomSectionIdentity from "@/modules/candidate-features/resume-builder/creation/_utils/customSectionIdentity";
import * as newEnhancedScore from "@/modules/candidate-features/resume-builder/creation/_utils/enhancedScore";
import * as newEnhancedSuggestionGroups from "@/modules/candidate-features/resume-builder/creation/_utils/enhancedSuggestionGroups";
import * as newFixedSuggestionsStorage from "@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage";
import * as newFixedTextHighlight from "@/modules/candidate-features/resume-builder/creation/_utils/fixedTextHighlight";
import * as newSkillAddedEvent from "@/modules/candidate-features/resume-builder/creation/_utils/skillAddedEvent";
import * as newSkillCategoryName from "@/modules/candidate-features/resume-builder/creation/_utils/skillCategoryName";
import * as newSuggestionSection from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";
import * as newAppendSuggestionBullet from "@/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet";
import * as newBuilderFixHighlights from "@/modules/candidate-features/resume-builder/creation/_lib/builderFixHighlights";
import * as newComputePreviewScore from "@/modules/candidate-features/resume-builder/creation/_lib/computePreviewScore";
import * as newPreviewScoreRules from "@/modules/candidate-features/resume-builder/creation/_lib/previewScoreRules";
import * as newUseAISuggestions from "@/modules/candidate-features/resume-builder/creation/_hooks/useAISuggestions";
import * as newUseFixedTextHighlights from "@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights";
import * as newUseModalMountVersion from "@/modules/candidate-features/resume-builder/creation/_hooks/useModalMountVersion";
import * as newUsePreviewLayout from "@/modules/candidate-features/resume-builder/creation/_hooks/usePreviewLayout";
import * as newUseSavedResumeSnapshot from "@/modules/candidate-features/resume-builder/creation/_hooks/useSavedResumeSnapshot";
import * as newUseValidation from "@/modules/candidate-features/resume-builder/creation/_hooks/useValidation";
import * as newScoreContext from "@/modules/candidate-features/resume-builder/creation/_context/ScoreContext";
import * as newEducationScoreCell from "@/modules/candidate-features/resume-builder/templates/_utils/educationScoreCell";
import * as newResumeCard from "@/modules/candidate-features/resume-builder/start/_components/ResumeCard";
import * as newYourResumes from "@/modules/candidate-features/resume-builder/start/_components/YourResumes";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3493";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive), bridge kind (c = client named re-exports,
//  d = export * + export { default }, n = export *), old module, new module, runtime names at base 12fb20c6, exported type names
//  (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, "c" | "d" | "n", Mod | null, Mod, string[], string[]];
// a bridge deleted in Stage 5 D1a, D2a, D2b or D2c (AB#3956, AB#3970, AB#3971, AB#3972) has old module null: its leaf keeps the byte-identical, export-name and
// relative-import checks, the bridge checks are gone
type LiveItem = [string, string, string | null, "c" | "d" | "n", Mod, Mod, string[], string[]];
const LIVE_ROWS = (rows: Item[]) => rows.filter((r): r is LiveItem => r[4] !== null);
const ITEMS: Item[] = [
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "aiScoreReadiness.ts"), "candidate-features/resume-builder/creation/_utils/aiScoreReadiness.ts", null, "n", null, newAiScoreReadiness as Mod,
    ["MIN_SUMMARY_CHARS", "getAiScoreReadiness", "joinLabels"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "customSectionIdentity.ts"), "candidate-features/resume-builder/creation/_utils/customSectionIdentity.ts", null, "n", null, newCustomSectionIdentity as Mod,
    ["extractNamedCustomSection", "findCustomSectionByName", "hasRenderableCustomSectionContent", "isAbbreviationPeriod", "isRedundantCustomSectionFieldLabel", "normalizeCustomSectionName", "splitCompetencyLabel"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "enhancedScore.ts"), "candidate-features/resume-builder/creation/_utils/enhancedScore.ts", null, "n", null, newEnhancedScore as Mod,
    ["formatEnhancedScore", "formatPoints", "getEnhancedCurrentScore", "roundScoreForDisplay"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "enhancedSuggestionGroups.ts"), "candidate-features/resume-builder/creation/_utils/enhancedSuggestionGroups.ts", null, "n", null, newEnhancedSuggestionGroups as Mod,
    ["bulkChildren", "isBulkAutoFixSuggestion", "suggestionProgressWeight", "withoutPendingChildrenOfFixedBulkSuggestions"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "fixedSuggestionsStorage.ts"), "candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage.ts", null, "n", null, newFixedSuggestionsStorage as Mod,
    ["FIXED_SUGGESTIONS_STORAGE_PREFIX", "FIXED_TEXT_STORAGE_PREFIX", "clearStoredFixedSuggestions", "clearStoredFixedText"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "fixedTextHighlight.ts"), "candidate-features/resume-builder/creation/_utils/fixedTextHighlight.ts", null, "n", null, newFixedTextHighlight as Mod,
    ["collectTextUnits", "diffTextUnits", "displayVariants", "findHighlightRanges", "toPlainLines", "unitBelongsToSuggestionSection", "unitIsInSuggestionSection", "unitKey"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "skillAddedEvent.ts"), "candidate-features/resume-builder/creation/_utils/skillAddedEvent.ts", null, "n", null, newSkillAddedEvent as Mod,
    ["SKILL_ADDED_EVENT", "announceSkillAdded"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "skillCategoryName.ts"), "candidate-features/resume-builder/creation/_utils/skillCategoryName.ts", null, "n", null, newSkillCategoryName as Mod,
    ["builtInCategoryKey", "customCategoryApiName", "deleteCategoryErrorMessage", "isBuiltInCategoryName", "isSkillNotFoundError", "removeFromEveryBucket", "removeFromFirstBucket", "removeSkillFromBuckets", "renameCategoryErrorMessage", "skillCategoryApiNames"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_utils", "suggestionSection.ts"), "candidate-features/resume-builder/creation/_utils/suggestionSection.ts", null, "n", null, newSuggestionSection as Mod,
    ["SUGGESTION_SECTION_MAP", "entryDateValue", "entryFieldValue", "findSoftSkillSuggestion", "getChangedSatisfiedManualSuggestions", "getSectionValue", "isCardSettledByResume", "isCertificateCardSettledByResume", "isPositionalCertificateCard", "isPositionalEntryCard", "isRejudgedBulletCard", "isSameCardStillPending", "isSoftSkillSuggestion", "isStructuralSuggestionSatisfied", "parseEntryDateCard", "parseEntryFieldCard", "sectionsResolvedBySave", "suggestionsToConfirm", "toSuggestionSectionKey"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_lib", "appendSuggestionBullet.ts"), "candidate-features/resume-builder/creation/_lib/appendSuggestionBullet.ts", null, "n", null, newAppendSuggestionBullet as Mod,
    ["appendSuggestionBullet", "setSuggestionParagraph",
      // develop2 (2026-11-29b sync, AB#4027: develop2 9a0355ee, PR #710) exported this helper of the moved file
      ...SYNC_AB4027_ADDED_NAMES["src/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet.ts"]], []],
  [pathOf("app", "(resume)", "builder", "creation", "_lib", "builderFixHighlights.ts"), "candidate-features/resume-builder/creation/_lib/builderFixHighlights.ts", null, "n", null, newBuilderFixHighlights as Mod,
    ["clearBuilderFixUnits", "setBuilderFixUnits", "useBuilderFixHighlightUnits"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_lib", "computePreviewScore.ts"), "candidate-features/resume-builder/creation/_lib/computePreviewScore.ts", null, "n", null, newComputePreviewScore as Mod,
    ["computePreviewScore"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_lib", "previewScoreRules.ts"), "candidate-features/resume-builder/creation/_lib/previewScoreRules.ts", null, "n", null, newPreviewScoreRules as Mod,
    ["SCORE_TONE_COLORS", "SCORE_TONE_LABELS", "SCORE_WEIGHTS", "calculateFinalScore", "calculateScoreBreakdown", "generateSuggestions", "getScoreBand", "getScoreTone", "getScoreToneBand", "scoreToneColors", "scoreToneLabel"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_hooks", "useAISuggestions.ts"), "candidate-features/resume-builder/creation/_hooks/useAISuggestions.ts", null, "n", null, newUseAISuggestions as Mod,
    ["useAISuggestions"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_hooks", "useFixedTextHighlights.ts"), "candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights.ts", null, "n", null, newUseFixedTextHighlights as Mod,
    ["forgetFixedTextFor", "resetFixedTextBaselines", "unitsWritingText", "useFixedTextHighlights"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_hooks", "useModalMountVersion.ts"), "candidate-features/resume-builder/creation/_hooks/useModalMountVersion.ts", null, "n", null, newUseModalMountVersion as Mod,
    ["reloadAndOpenSection", "useModalMountVersion", "useReportFormDraft"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_hooks", "usePreviewLayout.ts"), "candidate-features/resume-builder/creation/_hooks/usePreviewLayout.ts", null, "n", null, newUsePreviewLayout as Mod,
    ["BASE_BODY_SIZE_PX", "applyPreviewLayout", "usePreviewLayout"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_hooks", "useSavedResumeSnapshot.ts"), "candidate-features/resume-builder/creation/_hooks/useSavedResumeSnapshot.ts", null, "n", null, newUseSavedResumeSnapshot as Mod,
    ["useSavedResumeSnapshot"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_hooks", "useValidation.ts"), "candidate-features/resume-builder/creation/_hooks/useValidation.ts", null, "n", null, newUseValidation as Mod,
    ["useValidation"], []],
  [pathOf("app", "(resume)", "builder", "creation", "_context", "ScoreContext.tsx"), "candidate-features/resume-builder/creation/_context/ScoreContext.tsx", "\"use client\";", "c", null, newScoreContext as Mod,
    ["ScoreProvider", "useScore"], []],
  [pathOf("app", "(resume)", "templates", "_utils", "educationScoreCell.ts"), "candidate-features/resume-builder/templates/_utils/educationScoreCell.ts", null, "n", null, newEducationScoreCell as Mod,
    ["formatEducationScoreCell"], []],
  [pathOf("app", "(resume)", "builder", "start", "_components", "ResumeCard.tsx"), "candidate-features/resume-builder/start/_components/ResumeCard.tsx", "\"use client\";", "c", null, newResumeCard as Mod,
    ["default"], []],
  [pathOf("app", "(resume)", "builder", "start", "_components", "YourResumes.tsx"), "candidate-features/resume-builder/start/_components/YourResumes.tsx", "\"use client\";", "c", null, newYourResumes as Mod,
    ["default"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged); missing = none
const RELATIVE: Record<string, string[]> = {
  [`${RB}creation/_utils/aiScoreReadiness.ts`]: ["./sectionPayloadKeys"],
  [`${RB}creation/_utils/customSectionIdentity.ts`]: ["../_context/ResumeContext"],
  [`${RB}creation/_utils/fixedTextHighlight.ts`]: ["./suggestionSection"],
  [`${RB}creation/_utils/suggestionSection.ts`]: ["../_context/ResumeContext"],
  [`${RB}creation/_lib/builderFixHighlights.ts`]: ["../_utils/fixedTextHighlight"],
  [`${RB}creation/_lib/computePreviewScore.ts`]: ["./previewScoreTypes", "./normalizeResumeData", "./previewScoreRules", "./previewScoreTypes", "./normalizeResumeData"],
  [`${RB}creation/_lib/previewScoreRules.ts`]: ["./normalizeResumeData", "./previewScoreTypes"],
  [`${RB}creation/_hooks/useFixedTextHighlights.ts`]: ["../_utils/fixedTextHighlight", "../_utils/fixedSuggestionsStorage"],
  [`${RB}creation/_hooks/useResumeScorePreview.ts`]: ["../_lib/computePreviewScore"],
  [`${RB}creation/_context/ScoreContext.tsx`]: ["../_components/score/FullAtsScoreCard"],
  [`${RB}start/_components/ResumeCard.tsx`]: ["../list/page", "./ResumeThumbnail", "./resumeCompletion"],
  [`${RB}start/_components/YourResumes.tsx`]: ["../page", "./ResumeThumbnail"],
  [`${RB}creation/_components/score/FullAtsScoreCard.tsx`]: ["./MultiColorCircularScore"],
  [`${RB}creation/_components/score/MultiColorCircularScore.tsx`]: ["../../_lib/previewScoreRules"],
};

// old paths a moved file now bypasses (its relative import reaches the moved sibling or an already-moved leaf). A vi.mock of one of these
// would silently stop replacing what the moved file loads. Tests that mock them today are pinned: none of them loads the bypassing file
// through a relative import (checked per test import closure at base): UploadResumeModal.test also mocks useFixedTextHighlights;
// atsReportPage.test does not load it. ResumeCard.test now mocks the moved ResumeThumbnail leaf (repointed in this PR).
// AB#3804 (finish pass 4) repointed the 3 fixedSuggestionsStorage mockers to the leaf (finishResumeBuilderRewire4.test.ts pins them there).
const B = "@/app/(resume)/builder/";
const RBE = "src/tests/unit/features/resume-builder-enhancer/";
const BYPASSED_MOCKERS: Record<string, string[]> = {
  [oldSpec("app", "(resume)", "builder", "creation", "_utils", "fixedSuggestionsStorage")]: [],
  // the ResumeThumbnail and resumeCompletion bridges were deleted in Stage 5 D2c (AB#3972): a mock of a deleted path is banned by the stage5-deleted gate
  ...Object.fromEntries([
    "creation/_utils/sectionPayloadKeys", "creation/_utils/suggestionSection", "creation/_utils/fixedTextHighlight",
    "creation/_lib/previewScoreRules", "creation/_lib/computePreviewScore",
    "creation/_components/score/MultiColorCircularScore",
  ].map((p) => [`${B}${p}`, [] as string[]])),
};

// type-only layout shims: [path under src/modules/, exact text]. The part-2 ResumeContext shim became a runtime re-export in part 3
// (AB#3495); resumeBuilderPart3Bridges.test.tsx pins its text now.
const SHIMS: Array<[string, string]> = [
  // AB#3829 (finish pass 5) moved StartResume out of the route file into resume-builder/start/startPageTypes.ts; the shim re-exports it from there
  [`${RB}start/page.ts`,
    `// @refactor-bridge ${AB}: layout shim for the moved YourResumes ('../page', type-only); the type lives in ./startPageTypes since AB#3829 (moved out of the route file src/app/(resume)/builder/start/page.tsx, which stays) - delete in Stage 5\n` +
    `export type { StartResume } from './startPageTypes';\n`],
  // AB#3851 (resume list route finish) moved Resume out of the route file into resume-builder/start/list/listPageTypes.ts; the shim re-exports it from there
  [`${RB}start/list/page.ts`,
    `// @refactor-bridge ${AB}: layout shim for the moved ResumeCard ('../list/page', type-only); the type lives in ./listPageTypes since AB#3851 (moved out of the route file src/app/(resume)/builder/start/list/page.tsx, which stays) - delete in Stage 5\n` +
    `export type { Resume } from './listPageTypes';\n`],
];

const gitFiles = (...args: string[]) =>
  stage5GitGrep(["-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
// git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
const gitFilesOrNone = (...args: string[]) => {
  try {
    return gitFiles(...args);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// whole-file scan: allows whitespace / newlines between `vi`, `.`, the call, a type argument and the quoted specifier (self-check only;
// the guard itself resolves every mocked specifier below)
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock|importActual|importMock)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);
const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
// '@/x' -> 'src/x'; './x' or '../x' -> resolved against the test file's folder; extension and a trailing /index dropped
const resolveSpec = (file: string, s: string) => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(file), s)) : null;
  return raw === null ? null : raw.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "").replace(/\/index$/, "");
};
// files (tracked or untracked, under src/) whose vi.mock / doMock / importActual / importMock specifier - alias OR relative - resolves to p
const mockers = (p: string) => {
  const target = `src/${p.slice(2)}`;
  return gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src").filter((f) =>
    [...readFileSync(join(process.cwd(), f), "utf8").matchAll(ANY_MOCK)].some((m) => resolveSpec(f, m[1]) === target));
};

// resume-builder front door names at base 12fb20c6 (this PR changes only its header comment)
const DOOR_NAMES = [
  "COMPLETION_SECTIONS", "DOMAIN_FAMILY_IMAGES", "FALLBACK_TEMPLATE_IMAGE", "REQUIRED_ENTRY_FIELDS", "RESUME_BODY_FONT_SIZE", "RESUME_NAME_FONT_SIZE",
  "RESUME_SECTION_HEADING_FONT_SIZE", "SECTION_KEY_TO_DISPLAY_NAME", "SECTION_STATE_KEYS", "SUMMARY_MAX_LENGTH", "SUMMARY_MAX_STORED_LENGTH", "SUMMARY_WARN_AT",
  "addCareerLevelSections", "buildBuilderSectionPayload", "canonicalSectionIcons", "clipTextToRoom", "companies", "countryCodes",
  "detectCareerLevel", "domainRequiredPersonalInfoKeys", "getDomainSectionOrder", "getScoreSectionAction", "getSectionOrder", "getSectionOrderByDomainAndCareer",
  "getSectionOrderFromTemplate", "initialSections", "isSectionKnownEmpty", "joinDateRange", "locations", "markPreviewSection",
  "previewSectionKey", "roles", "sectionCompletionStatus", "sectionHasAnyContent", "sectionHasSavedData", "sectionIconAliases",
  "sectionIcons", "sectionRequiredFields", "sectionsForOrderList", "summaryVisibleLength", "technologies", "toBuilderPayloadKey",
  "withResumeTypeScale",
];

// develop2 sync 2026-11-23 (AB#3593, develop2 269cc04a = PRs #558-#562): develop2 changed the files in SYNCED after they moved here; the sync
// ported each change into the moved leaf, so each leaf now equals the develop2 file at 269cc04a (+ FIXES, + toOldAlias) and the
// runtime-name and relative-import lists below include what develop2 added (old path still the bridge exactly as before)
const SYNC_D2 = "269cc04a";
const SYNCED = new Set<string>([
  pathOf("app", "(resume)", "builder", "creation", "_utils", "enhancedScore.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_utils", "fixedSuggestionsStorage.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_utils", "fixedTextHighlight.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_utils", "skillCategoryName.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_utils", "suggestionSection.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_lib", "appendSuggestionBullet.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_lib", "previewScoreRules.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_hooks", "useAISuggestions.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_hooks", "useFixedTextHighlights.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_hooks", "useModalMountVersion.ts"),
  pathOf("app", "(resume)", "builder", "creation", "_context", "ScoreContext.tsx"),
]);
// the 10 files develop2 ADDED at old paths stay where develop2 put them (a sync moves nothing). Where develop2's file imported one of
// them relatively, the ported leaf imports it by its old '@/app/...' alias instead (no layout shim, so no extra module in the page JS;
// AB#3593 fix round); toOldAlias makes exactly that edit to develop2's text. sync1123OldPathImports.test pins every such import.
const D2_LEFT_AT_OLD_PATH = [
  "creation/_components/editor/AddEntryButton", "creation/_components/editor/sections/SummaryDetailsModal", "creation/_lib/suggestionOptions",
  "creation/_lib/summaryDetails", "creation/_utils/adoptResumeEntries", "creation/_utils/changedTextBaselines", "creation/_utils/entryOrder",
  "creation/_utils/safeStorage", "creation/_utils/sectionDeleteRules", "start/_components/importProgress",
].map((p) => `app/(resume)/builder/${p}`);
const toOldAlias = (oldPath: string, text: string) =>
  text.replace(/(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (m, pre: string, q: string, rel: string) => {
    const target = normalize(join(dirname(oldPath), rel)).replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "");
    return D2_LEFT_AT_OLD_PATH.includes(target) ? `${pre}${q}@/${target}${q}` : m;
  });

describe("resume-builder part 2 bridges: builder utils/hooks/score, resume list cards (AB#3493)", () => {
  it("covers the 23 leaves (3 bridges were deleted in Stage 5 D1a, AB#3956; MultiColorCircularScore in D2a, AB#3970; 20 more in D2b, AB#3971)", () => {
    expect(ITEMS).toHaveLength(23);
  });

  // the runtime name lists above were taken from the TypeScript checker at base 12fb20c6; this pins them to the base tree itself
  // (the moved leaves must stay byte-identical to their base blobs in this PR, so a removal from both leaf and bridge cannot pass)
  it.each(ITEMS)("%s: the moved leaf is byte-identical to the file at base 12fb20c6 (develop2 269cc04a + toOldAlias for SYNCED)", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["rev-parse", `${SYNCED.has(oldPath) ? SYNC_D2 : "12fb20c6"}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      // base commit not in this clone (shallow CI checkout): the name lists above still pin the exports; say so instead of a silent pass
      console.warn(`resumeBuilderPart2Bridges: base 12fb20c6 not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    if (SYNCED.has(oldPath)) {
      const d2 = execFileSync("git", ["show", `${SYNC_D2}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" });
      expect(undoAB3663(leaf, read(`modules/${leaf}`))).toBe(toOldAlias(oldPath, d2));
      return;
    }
    const now = execFileSync("git", ["hash-object", "--stdin", "--path", join("src/modules", leaf)], { cwd: process.cwd(), encoding: "utf8", input: undoAB3663(leaf, read(`modules/${leaf}`)) }).trim(); // AB#3663 import rewires put back (resumeBuilderRewireAB3663.ts)
    expect(now).toBe(base);
  });

  it.each(LIVE_ROWS(ITEMS))("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, _k, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: the moved leaf exports exactly its runtime names at base", (_o, _l, _c, _k, _old, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it.each(LIVE_ROWS(ITEMS))("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, _k, oldMod, newMod, expected) => {
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(LIVE_ROWS(ITEMS))("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, kind, _o, _n, expected, types) => {
    const firstLine = read(`modules/${leaf}`).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (kind === "c") {
      expect(line1).not.toBeNull();
      expect(firstLine).toBe(line1);
      lines.push(line1 as string, marker(leaf));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${[...types].sort().join(", ")} } from '${s}';`);
    } else {
      expect(line1).toBeNull();
      expect(firstLine).not.toMatch(/^\s*["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
      if (kind === "d") {
        expect(expected).toContain("default");
        lines.push(`export { default } from '${s}';`);
      } else {
        expect(expected).not.toContain("default");
      }
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    if (kind === "c") expect(bridge).not.toMatch(/export \*/);
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...undoAB3663(leaf, read(`modules/${leaf}`)).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("the type-only layout shims are exact and export no runtime value", async () => {
    for (const [p, text] of SHIMS) {
      expect(read(`modules/${p}`)).toBe(text);
      // the 2 shims were deleted in Stage 5 D6a (AB#3994): their text comes from git history (read), the type-only leaf they re-exported is loaded
      const leaf = text.match(/from '\.\/(\w+)';/)?.[1] as string;
      const mod = (await import(/* @vite-ignore */ `@/modules/${p.replace(/[^/]+$/, leaf)}`)) as Mod;
      expect(names(mod), p).toEqual([]);
    }
  });

  it("one ScoreContext: the provider from the old path feeds useScore from the new leaf, and vice versa", () => {
    // the old creation/_context/ScoreContext bridge was deleted in Stage 5 D2b (AB#3971): the provider and the hook come from the leaf
    const NewP = newScoreContext.ScoreProvider as React.FC<{ children: React.ReactNode }>;
    const b = renderHook(() => (newScoreContext.useScore as () => unknown)(), { wrapper: ({ children }) => <NewP>{children}</NewP> });
    expect(b.result.current).toBeTruthy();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => (newScoreContext.useScore as () => unknown)())).toThrow(/useScore must be used within ScoreProvider/);
    quiet.mockRestore();
  });

  it("one fix-highlight store: units set through the old path are read through the new leaf hook", () => {
    const { result } = renderHook(() => newBuilderFixHighlights.useBuilderFixHighlightUnits());
    act(() => newBuilderFixHighlights.setBuilderFixUnits("fix-bridge", [{ key: "summary", text: "Led a team" }]));
    expect(result.current).toEqual([{ key: "summary", text: "Led a team" }]);
    act(() => newBuilderFixHighlights.clearBuilderFixUnits());
    expect(result.current).toEqual([]);
  });

  it("one fixed-text baseline map: forgetting a resume through the old path clears the baseline the new-path hook recorded", () => {
    type Sug = Parameters<typeof newUseFixedTextHighlights.useFixedTextHighlights>[2][number];
    const run = (forgetViaOld: boolean) => {
      const key = `r-bridge-${forgetViaOld}`;
      const pending = [{ id: "s1", status: "pending", section: "summary" }] as unknown as Sug[];
      const fixed = [{ id: "s1", status: "fixed", section: "summary" }] as unknown as Sug[];
      const { result, rerender } = renderHook(
        ({ data, sugs }: { data: unknown; sugs: Sug[] }) =>
          newUseFixedTextHighlights.useFixedTextHighlights(key, data, sugs, () => false),
        { initialProps: { data: { summary: "Built web apps" } as unknown, sugs: pending } },
      );
      if (forgetViaOld) newUseFixedTextHighlights.forgetFixedTextFor(key);
      rerender({ data: { summary: "Built web apps. Led a team of five engineers" }, sugs: fixed });
      rerender({ data: { summary: "Built web apps. Led a team of five engineers" }, sugs: fixed });
      return result.current;
    };
    newUseFixedTextHighlights.resetFixedTextBaselines();
    expect(run(false).length).toBeGreaterThan(0); // baseline kept -> the fix's text is highlighted
    expect(run(true)).toEqual([]); // the old-path forget cleared the same map -> nothing to compare -> no highlight
    newUseFixedTextHighlights.resetFixedTextBaselines();
  });

  it("the resume-builder front door publishes the same names and none of the moved files", () => {
    expect(names(resumeBuilder as Mod)).toEqual(DOOR_NAMES);
    const movedValues = new Set(ITEMS.flatMap(([, , , , , newMod, expected]) => expected.map((k) => newMod[k])));
    for (const v of Object.values(resumeBuilder as Mod)) {
      if (typeof v === "function" || (typeof v === "object" && v !== null)) expect(movedValues.has(v)).toBe(false);
    }
    expect(read(`modules/${RB}index.ts`)).not.toMatch(/['"]\.\/(start|creation\/_(hooks|context|components)|templates\/_utils\/educationScoreCell)/);
  });

  it("old paths the moved files bypass are mocked only by the pinned tests (none of which loads the bypassing file)", () => {
    for (const [p, allowed] of Object.entries(BYPASSED_MOCKERS)) {
      expect(mockers(p).sort(), p).toEqual([...allowed].sort());
    }
  });

  it("ResumeCard.test mocks the moved ResumeThumbnail leaf that the moved ResumeCard imports", () => {
    const f = readFileSync(join(process.cwd(), `${RBE}ResumeCard.test.tsx`), "utf8");
    expect(mockCall(`@/modules/${RB}start/_components/ResumeThumbnail`).test(f)).toBe(true);
    expect(mockCall(oldSpec("app", "(resume)", "builder", "start", "_components", "ResumeThumbnail")).test(f)).toBe(false);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = oldSpec("app", "(resume)", "builder", "creation", "_utils", "fixedTextHighlight");
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.ts')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/${RB}creation/_utils/fixedTextHighlight")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/app/(resume)/builder/creation/_lib/x.test.ts", "./computePreviewScore")).toBe(
      pathOf("src", "app", "(resume)", "builder", "creation", "_lib", "computePreviewScore"));
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    expect(mockers(`@/modules/${RB}creation/_utils/fixedSuggestionsStorage`)).toContain(`${RBE}UploadResumeModal.test.tsx`);
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    // quoted specifier with or without an explicit .ts / .tsx / .js extension
    const quoted = (s: string) => ["", ".ts", ".tsx", ".js"].flatMap((ext) => ["-e", `'${s}${ext}'`, "-e", `"${s}${ext}"`]);
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap(quoted), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
