/**
 * Stage 3 resume-builder part 6 (AB#3665): the last 23 used real files under src/app/(resume)/builder/ (ResumeContext, the editor/score
 * components, hooks, _lib/_utils helpers and two start components) moved by git mv into src/modules/candidate-features/resume-builder/
 * (same sub-paths). Each old path is a bridge that re-exports its own leaf; importers are NOT rewired (they reach the bridges). The runtime
 * layout shim creation/_context/ResumeContext.ts (part 3) is deleted: its 37 relative importers now resolve to the real ResumeContext.tsx,
 * the very module the shim re-exported. Inside the moved files only 3 specifiers changed (each to the '@/' alias of the exact file it resolved
 * to at base) plus 5 comment-only @ts-expect-error lines (CI new-error gate); every other byte is the base blob. Because some importers now
 * reach a leaf directly, every vi.mock-family call on a moved old path (and on the bypassed enhancedScore/templateStyles bridges) was
 * repointed to the leaf; a leaf mock also covers the old path (the bridge re-exports the mocked leaf).
 * This test proves: exact runtime names at the old path; every old export is the very same value as the leaf's; one ResumeContext (a
 * provider from one path feeds the hook from the other); bridge text exact; leaf = base blob + the pinned fixes; the shim is gone; no test
 * mocks a bypassed old path; no product file outside the module imports a leaf; the 13 unused files stay real at their old paths with no
 * importer (Stage 5 delete list). Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";
import React from "react";

import { render, renderHook, screen } from "@testing-library/react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { undoAB3717 } from "./resumeBuilderRewireAB3717";
import { SYNC_AB3850_LEAF_MOCKERS, withSyncMockersAB3850 } from "./syncAB3850";

import * as oldAddEntryButton from "@/app/(resume)/builder/creation/_components/editor/AddEntryButton";
import * as oldSummaryDetailsModal from "@/app/(resume)/builder/creation/_components/editor/sections/SummaryDetailsModal";
import * as oldAiImprovements from "@/app/(resume)/builder/creation/_components/score/AiImprovements";
import * as oldBlankValueDialog from "@/app/(resume)/builder/creation/_components/score/BlankValueDialog";
import * as oldResumeContext from "@/app/(resume)/builder/creation/_context/ResumeContext";
import * as oldUseBuilderDisplayScore from "@/app/(resume)/builder/creation/_hooks/useBuilderDisplayScore";
import * as oldUseBuilderScoreSuggestions from "@/app/(resume)/builder/creation/_hooks/useBuilderScoreSuggestions";
import * as oldUseChangedTextHighlights from "@/app/(resume)/builder/creation/_hooks/useChangedTextHighlights";
import * as oldSectionOrderStorage from "@/app/(resume)/builder/creation/_lib/sectionOrderStorage";
import * as oldSuggestionOptions from "@/app/(resume)/builder/creation/_lib/suggestionOptions";
import * as oldSummaryDetails from "@/app/(resume)/builder/creation/_lib/summaryDetails";
import * as oldAdoptResumeEntries from "@/app/(resume)/builder/creation/_utils/adoptResumeEntries";
import * as oldChangedTextBaselines from "@/app/(resume)/builder/creation/_utils/changedTextBaselines";
import * as oldConfirmManualFixes from "@/app/(resume)/builder/creation/_utils/confirmManualFixes";
import * as oldEntryOrder from "@/app/(resume)/builder/creation/_utils/entryOrder";
import * as oldFixResolution from "@/app/(resume)/builder/creation/_utils/fixResolution";
import * as oldMetricBlank from "@/app/(resume)/builder/creation/_utils/metricBlank";
import * as oldSafeStorage from "@/app/(resume)/builder/creation/_utils/safeStorage";
import * as oldSectionDeleteRules from "@/app/(resume)/builder/creation/_utils/sectionDeleteRules";
import * as oldSplitScoreGain from "@/app/(resume)/builder/creation/_utils/splitScoreGain";
import * as oldSuggestionIdentity from "@/app/(resume)/builder/creation/_utils/suggestionIdentity";
import * as oldImportProgress from "@/app/(resume)/builder/start/_components/importProgress";
import * as oldResumeTableRow from "@/app/(resume)/builder/start/_components/ResumeTableRow";
import type {
  CategorizedSkills as OldCategorizedSkills,
  CustomCategory as OldCustomCategory,
  CustomField as OldCustomField,
  CustomSection as OldCustomSection,
  EnhancedAtsScore as OldEnhancedAtsScore,
  ResumeData as OldResumeData,
  ResumeStyle as OldResumeStyle,
} from "@/app/(resume)/builder/creation/_context/ResumeContext";
import type { SummaryDetailsValue as OldSummaryDetailsValue } from "@/app/(resume)/builder/creation/_components/editor/sections/SummaryDetailsModal";
import type { BuilderScoreSuggestionsState as OldBuilderScoreSuggestionsState } from "@/app/(resume)/builder/creation/_hooks/useBuilderScoreSuggestions";
import type { SummaryDetails as OldSummaryDetails, SummaryLevel as OldSummaryLevel } from "@/app/(resume)/builder/creation/_lib/summaryDetails";
import type { StoredChangedTextBaseline as OldStoredChangedTextBaseline } from "@/app/(resume)/builder/creation/_utils/changedTextBaselines";
import type { MetricBlank as OldMetricBlank } from "@/app/(resume)/builder/creation/_utils/metricBlank";
import type { MandatorySection as OldMandatorySection } from "@/app/(resume)/builder/creation/_utils/sectionDeleteRules";
import type { ImportFacts as OldImportFacts } from "@/app/(resume)/builder/start/_components/importProgress";

import * as newAddEntryButton from "@/modules/candidate-features/resume-builder/creation/_components/editor/AddEntryButton";
import * as newSummaryDetailsModal from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SummaryDetailsModal";
import * as newAiImprovements from "@/modules/candidate-features/resume-builder/creation/_components/score/AiImprovements";
import * as newBlankValueDialog from "@/modules/candidate-features/resume-builder/creation/_components/score/BlankValueDialog";
import * as newResumeContext from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import * as newUseBuilderDisplayScore from "@/modules/candidate-features/resume-builder/creation/_hooks/useBuilderDisplayScore";
import * as newUseBuilderScoreSuggestions from "@/modules/candidate-features/resume-builder/creation/_hooks/useBuilderScoreSuggestions";
import * as newUseChangedTextHighlights from "@/modules/candidate-features/resume-builder/creation/_hooks/useChangedTextHighlights";
import * as newSectionOrderStorage from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";
import * as newSuggestionOptions from "@/modules/candidate-features/resume-builder/creation/_lib/suggestionOptions";
import * as newSummaryDetails from "@/modules/candidate-features/resume-builder/creation/_lib/summaryDetails";
import * as newAdoptResumeEntries from "@/modules/candidate-features/resume-builder/creation/_utils/adoptResumeEntries";
import * as newChangedTextBaselines from "@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines";
import * as newConfirmManualFixes from "@/modules/candidate-features/resume-builder/creation/_utils/confirmManualFixes";
import * as newEntryOrder from "@/modules/candidate-features/resume-builder/creation/_utils/entryOrder";
import * as newFixResolution from "@/modules/candidate-features/resume-builder/creation/_utils/fixResolution";
import * as newMetricBlank from "@/modules/candidate-features/resume-builder/creation/_utils/metricBlank";
import * as newSafeStorage from "@/modules/candidate-features/resume-builder/creation/_utils/safeStorage";
import * as newSectionDeleteRules from "@/modules/candidate-features/resume-builder/creation/_utils/sectionDeleteRules";
import * as newSplitScoreGain from "@/modules/candidate-features/resume-builder/creation/_utils/splitScoreGain";
import * as newSuggestionIdentity from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionIdentity";
import * as newImportProgress from "@/modules/candidate-features/resume-builder/start/_components/importProgress";
import * as newResumeTableRow from "@/modules/candidate-features/resume-builder/start/_components/ResumeTableRow";
import type {
  CategorizedSkills as NewCategorizedSkills,
  CustomCategory as NewCustomCategory,
  CustomField as NewCustomField,
  CustomSection as NewCustomSection,
  EnhancedAtsScore as NewEnhancedAtsScore,
  ResumeData as NewResumeData,
  ResumeStyle as NewResumeStyle,
} from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import type { SummaryDetailsValue as NewSummaryDetailsValue } from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SummaryDetailsModal";
import type { BuilderScoreSuggestionsState as NewBuilderScoreSuggestionsState } from "@/modules/candidate-features/resume-builder/creation/_hooks/useBuilderScoreSuggestions";
import type { SummaryDetails as NewSummaryDetails, SummaryLevel as NewSummaryLevel } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryDetails";
import type { StoredChangedTextBaseline as NewStoredChangedTextBaseline } from "@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines";
import type { MetricBlank as NewMetricBlank } from "@/modules/candidate-features/resume-builder/creation/_utils/metricBlank";
import type { MandatorySection as NewMandatorySection } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionDeleteRules";
import type { ImportFacts as NewImportFacts } from "@/modules/candidate-features/resume-builder/start/_components/importProgress";

// the provider's first loads never settle, so mounting it starts no real request and changes no state after the first render
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getResumeById: vi.fn(() => new Promise(() => {})),
  getDefaultTemplate: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getEnhancedResume: vi.fn(() => new Promise(() => {})),
}));

type Mod = Record<string, unknown>;
const AB = "AB#3665";
const BASE = "4ec6966d";
const OLD = "app/(resume)/builder/";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const names = (m: Mod) => Object.keys(m).sort();
const spec = (sub: string) => `@/modules/${RB}${sub.replace(/\.tsx?$/, "")}`;
const DQ = '"use client";';

// [sub-path under builder/ and resume-builder/, "use client" file, old module, new module, runtime names at base (TypeScript checker),
//  type-only names at base]
type Item = [string, boolean, Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["creation/_components/editor/AddEntryButton.tsx", false, oldAddEntryButton as Mod, newAddEntryButton as Mod, ["default"], []],
  ["creation/_components/editor/sections/SummaryDetailsModal.tsx", true, oldSummaryDetailsModal as Mod, newSummaryDetailsModal as Mod,
    ["default"], ["SummaryDetailsValue"]],
  ["creation/_components/score/AiImprovements.tsx", true, oldAiImprovements as Mod, newAiImprovements as Mod,
    ["applyFailureMessage", "changedTheResume", "default", "fixKey", "fixTitle", "humanizeFixId", "requestFailureMessage"], []],
  ["creation/_components/score/BlankValueDialog.tsx", true, oldBlankValueDialog as Mod, newBlankValueDialog as Mod, ["default"], []],
  ["creation/_context/ResumeContext.tsx", true, oldResumeContext as Mod, newResumeContext as Mod,
    ["ResumeProvider", "autoFixedCardsFromLedger", "expandNestedSkillBuckets", "mapBackendSkillsToCategorized", "mergeSectionPreservingLocalIdLess",
      "reconcileConfirmedFix", "reconcileServerSuggestions", "reopenUndoneCard", "skillUndoKey", "skillUndoKeyForCard", "undoTargetIn", "useResume"],
    ["CategorizedSkills", "CustomCategory", "CustomField", "CustomSection", "EnhancedAtsScore", "ResumeData", "ResumeStyle"]],
  ["creation/_hooks/useBuilderDisplayScore.ts", true, oldUseBuilderDisplayScore as Mod, newUseBuilderDisplayScore as Mod, ["useBuilderDisplayScore"], []],
  ["creation/_hooks/useBuilderScoreSuggestions.ts", false, oldUseBuilderScoreSuggestions as Mod, newUseBuilderScoreSuggestions as Mod,
    ["useBuilderScoreSuggestions"], ["BuilderScoreSuggestionsState"]],
  ["creation/_hooks/useChangedTextHighlights.ts", false, oldUseChangedTextHighlights as Mod, newUseChangedTextHighlights as Mod,
    ["forgetChangedTextFor", "resetChangedTextBaselines", "useChangedTextHighlights"], []],
  ["creation/_lib/sectionOrderStorage.ts", false, oldSectionOrderStorage as Mod, newSectionOrderStorage as Mod,
    ["addedSectionsKey", "applyTemplateSectionOrder", "applyTemplateSectionOrderKeepingExtras", "claimSectionOrderSeed", "legacySectionOrderKey",
      "peekAddedSections", "peekEffectiveSectionOrder", "peekRemovedSections", "peekSectionOrder", "peekSectionOrderSeed", "removedSectionsKey",
      "saveAddedSections", "saveSectionOrder", "sectionDataFingerprint", "sectionOrderKey", "sectionOrderSeedKey", "seedSectionOrder",
      "setSectionRemoved",
      // develop2 (2026-11-26 sync 1126b, AB#3850: develop2 1d4af52b, PR #636 Hide Section) added these exports to the moved file
      "hiddenLayoutKey", "hiddenOffTemplateKey", "layoutWithHidden", "peekHiddenLayout", "peekHiddenOffTemplate", "peekHiddenSections",
      "restoredPosition", "saveHiddenLayout"], []],
  ["creation/_lib/suggestionOptions.ts", false, oldSuggestionOptions as Mod, newSuggestionOptions as Mod, ["MAX_OPTIONS", "MIN_OPTIONS", "mergeOptions"], []],
  ["creation/_lib/summaryDetails.ts", false, oldSummaryDetails as Mod, newSummaryDetails as Mod,
    ["LEVEL_OPTIONS", "MAX_SKILLS", "MAX_SKILL_LENGTH", "MAX_YEAR_OPTION", "YEARS_REQUIRED_MESSAGE", "YEAR_OPTIONS", "addSkills", "buildSummaryPrompt",
      "cleanSkill", "summaryDetailsError", "yearChipText", "yearsLabel"], ["SummaryDetails", "SummaryLevel"]],
  ["creation/_utils/adoptResumeEntries.ts", false, oldAdoptResumeEntries as Mod, newAdoptResumeEntries as Mod,
    ["adoptResumeEntries", "adoptResumeEntriesAroundOpenForm", "entriesAfterReload", "formHasDraft", "mergeEdits"], []],
  ["creation/_utils/changedTextBaselines.ts", false, oldChangedTextBaselines as Mod, newChangedTextBaselines as Mod,
    ["CHANGED_TEXT_BASELINE_TTL_MS", "CHANGED_TEXT_STORAGE_PREFIX", "MAX_STORED_CHANGED_TEXT_BASELINES", "baselinesByResume", "forgetChangedTextFor",
      "hashUnitKey", "isPlainTextFormat", "parseStoredBaseline", "pruneStoredChangedTextBaselines", "resetChangedTextBaselines"],
    ["StoredChangedTextBaseline"]],
  ["creation/_utils/confirmManualFixes.ts", false, oldConfirmManualFixes as Mod, newConfirmManualFixes as Mod, ["confirmFailureNotice", "confirmManualFixes"], []],
  ["creation/_utils/entryOrder.ts", false, oldEntryOrder as Mod, newEntryOrder as Mod, ["entriesWithEditingInPlace"], []],
  ["creation/_utils/fixResolution.ts", false, oldFixResolution as Mod, newFixResolution as Mod, ["resolutionFromLedger"], []],
  ["creation/_utils/metricBlank.ts", false, oldMetricBlank as Mod, newMetricBlank as Mod, ["fillMetricBlank", "fillMetricBlanks", "findMetricBlanks"],
    ["MetricBlank"]],
  ["creation/_utils/safeStorage.ts", false, oldSafeStorage as Mod, newSafeStorage as Mod,
    ["STORAGE_FULL_MESSAGE", "isQuotaError", "resetStorageFullNotice", "safeSetItem"], []],
  ["creation/_utils/sectionDeleteRules.ts", false, oldSectionDeleteRules as Mod, newSectionDeleteRules as Mod,
    ["MIN_ENTRIES", "categoryDeleteBlockedReason", "countSkills", "deleteBlockedReason", "deleteFailureMessage", "skillRemovalBlockedReason"],
    ["MandatorySection"]],
  ["creation/_utils/splitScoreGain.ts", false, oldSplitScoreGain as Mod, newSplitScoreGain as Mod, ["splitScoreGain"], []],
  ["creation/_utils/suggestionIdentity.ts", false, oldSuggestionIdentity as Mod, newSuggestionIdentity as Mod,
    ["isRenumberedIssue", "isSameIssue", "newlyOfferedSuggestions"], []],
  ["start/_components/importProgress.ts", false, oldImportProgress as Mod, newImportProgress as Mod, ["describeParsedResume", "describeSections"],
    ["ImportFacts"]],
  ["start/_components/ResumeTableRow.tsx", true, oldResumeTableRow as Mod, newResumeTableRow as Mod, ["default"], []],
];

// the only edits inside the moved files: [before, after] on the base text, each before-text occurring exactly once
const TS = (indent: string) => `${indent}// @ts-expect-error TS2345 ${AB}: pre-existing type error, moved as-is\n`;
const FIXES: Record<string, Array<[string, string]>> = {
  // '../../../templates/_utils/...' would not resolve from resume-builder/creation/_context/; the alias names the same base file
  "creation/_context/ResumeContext.tsx": [
    ['import { getSectionOrder } from "../../../templates/_utils/sectionOrder";\n',
      'import { getSectionOrder } from "@/app/(resume)/templates/_utils/sectionOrder";\n'],
    ['import { getSkillsEditorDomain, resolveAccountEmail } from "../../../templates/_utils/activeTemplateDomain";\n',
      'import { getSkillsEditorDomain, resolveAccountEmail } from "@/app/(resume)/templates/_utils/activeTemplateDomain";\n'],
  ],
  // '../page' would hit the type-only layout shim resume-builder/start/page.ts (StartResume only); the alias names the same base file,
  // `import type` so a module never loads a route page (Resume is an interface; part 5a skillsFilterByDomain precedent)
  "start/_components/ResumeTableRow.tsx": [
    ['import { Resume } from "../page";\n', 'import type { Resume } from "@/app/(resume)/builder/start/page";\n'],
    ["  const [createdTime, setCreatedTime] = useState(formatDateResume(resume.createdAt));\n  const [modifiedTime, setModifiedTime] = useState(formatDateResume(resume.updatedAt));\n",
      `${TS("  ")}  const [createdTime, setCreatedTime] = useState(formatDateResume(resume.createdAt));\n${TS("  ")}  const [modifiedTime, setModifiedTime] = useState(formatDateResume(resume.updatedAt));\n`],
    ["      setCreatedTime(formatDateResume(resume.createdAt));\n      setModifiedTime(formatDateResume(resume.updatedAt));\n",
      `${TS("      ")}      setCreatedTime(formatDateResume(resume.createdAt));\n${TS("      ")}      setModifiedTime(formatDateResume(resume.updatedAt));\n`],
  ],
  "creation/_hooks/useBuilderDisplayScore.ts": [
    ["  const previewScore = useResumeScorePreview(resumeData);\n", `${TS("  ")}  const previewScore = useResumeScorePreview(resumeData);\n`],
  ],
};

// the 13 real files nothing in product code imports: not moved (standing rule 2026-11-04), Stage 5 delete candidates
const UNUSED = [
  "creation/_components/editor/AddNewSection.tsx", "creation/_components/editor/CustomSectionModal.tsx",
  "creation/_components/score/BackgroundScoreCalculator.tsx", "creation/_components/score/PreviewScoreCard.tsx",
  "creation/_components/score/ProgressBar.tsx", "creation/_components/templateSidebar/Tabs.tsx",
  "creation/_components/templateSidebar/TemplatesSidebar.tsx", "creation/_hooks/useATSScore.ts", "creation/_lib/actionVerbs.ts",
  "creation/_lib/metricRegex.ts", "creation/_utils/dateFormatter.ts", "creation/_utils/sections.ts", "start/_components/ResumeProgressBar.tsx",
];

// old paths whose importers (some of them) now reach the leaf directly: a vi.mock-family call on one of these would silently stop replacing
// what those importers load, so every such call was repointed to the leaf (a leaf mock also covers the old path: the bridge re-exports the
// mocked leaf). At base no module in those tests' import closures imported one of these leaves directly (static closure check, AB#3665
// evidence), so each repointed mock replaces exactly the modules it replaced before. The 23 moved files plus BRIDGED: every already-moved
// leaf a moved file now reaches relatively instead of through its old-path bridge (the first 4 had old-path mockers, all repointed: e.g.
// ResumeContext's enhancedScore and dynamic import('../_utils/templateStyles'), useBuilderDisplayScore's ScoreContext and
// useResumeScorePreview; the other 7 had none).
const BRIDGED = ["creation/_utils/enhancedScore.ts", "creation/_utils/templateStyles.ts", "creation/_context/ScoreContext.tsx",
  "creation/_hooks/useResumeScorePreview.ts", "creation/_components/editor/NibPenSparkleIcon.tsx", "creation/_utils/scoreSectionRouting.ts",
  "creation/_utils/sectionsConfig.ts", "creation/_utils/suggestionSection.ts", "creation/_utils/typography.ts",
  "creation/_utils/fixedTextHighlight.ts", "creation/_lib/previewScoreRules.ts"];
const BYPASSED_NEVER_MOCKED = [...ITEMS.map(([sub]) => sub), ...BRIDGED].map((sub) => `@/${OLD}${sub.replace(/\.tsx?$/, "")}`);
// the 12th bypassed bridge, fixedSuggestionsStorage (the moved ResumeContext and safeStorage now import its leaf relatively): part 6 kept
// its 3 old-path mockers; AB#3804 (finish pass 4, which also made UploadResumeModal import the leaf) repointed them to the leaf, so no test
// mocks the old path any more. None of the 3 loads ResumeContext or safeStorage through a value import (static closure), so the leaf mock
// replaces nothing those files load; UploadResumeModal.test mocks useFixedTextHighlights (the other leaf importer) with a full factory.
const FIXED_SUGGESTIONS_OLD = `@/${OLD}creation/_utils/fixedSuggestionsStorage`;
const FIXED_SUGGESTIONS_MOCKERS = ["src/tests/unit/features/resume-builder-enhancer/UploadResumeModal.test.tsx",
  "src/tests/unit/features/ats/atsReportPage.test.tsx", "src/tests/unit/features/ats/atsReportRefreshPrecedence.test.tsx"];
const T = "src/tests/unit/features/";
const SCORE_TAB = ["blankValue", "bulkFix", "decimalScore", "duplicateText", "guidedFix", "progressCounts", "ringColor", "sameIdCards",
  "scoreUpdating", "titleRepeatsChange"].map((n) => `${T}resume-builder-enhancer/ScoreTab.${n}.test.tsx`);
const PREVIEW_PANEL = ["blankEntries", "editorMainSections", "fixedHighlight", "secondaryPreview"]
  .map((n) => `${T}resume-builder-enhancer/PreviewPanel.${n}.test.tsx`);
// the exact test files that mock each leaf after the repoint (ResumeContext: by count, 83 files)
const LEAF_MOCKERS: Record<string, string[]> = {
  // AB#3804: the 3 former old-path mockers
  [spec("creation/_utils/fixedSuggestionsStorage.ts")]: FIXED_SUGGESTIONS_MOCKERS,
  [spec("creation/_context/ScoreContext.tsx")]: [`${T}domain-skills/DomainSkillsConsistency.test.tsx`,
    `${T}resume-builder-enhancer/CreationLayoutNavMemory.test.tsx`, ...PREVIEW_PANEL, ...SCORE_TAB, `${T}resume-region/ResumeRegionSelect.test.tsx`,
    "src/tests/unit/hooks/useBuilderDisplayScore.test.ts"],
  [spec("creation/_hooks/useResumeScorePreview.ts")]: [`${T}domain-skills/DomainSkillsConsistency.test.tsx`, ...PREVIEW_PANEL,
    `${T}resume-builder-enhancer/ScoreTab.aiSuggestions.test.tsx`, `${T}resume-builder-enhancer/ScoreTab.canonicalScore.test.tsx`, ...SCORE_TAB,
    `${T}resume-region/ResumeRegionSelect.test.tsx`, "src/tests/unit/hooks/useBuilderDisplayScore.test.ts"],
  [spec("creation/_hooks/useBuilderDisplayScore.ts")]: [`${T}resume-builder-enhancer/ResumeBuilderPage.test.tsx`],
  [spec("start/_components/ResumeTableRow.tsx")]: [`${T}resume-builder-enhancer/ResumeListPage.test.tsx`],
  [spec("creation/_utils/enhancedScore.ts")]: [`${T}resume-builder-enhancer/PreviewPanel.blankEntries.test.tsx`,
    `${T}resume-builder-enhancer/PreviewPanel.fixedHighlight.test.tsx`, `${T}resume-builder-enhancer/PreviewPanel.secondaryPreview.test.tsx`,
    `${T}resume-region/ResumeRegionSelect.test.tsx`],
  // 9 catalogue / TemplatesTab tests were repointed in parts 5a and 5b-2; this PR repointed the last 3 (ResumeContext.test, TemplatesPage*)
  [spec("creation/_utils/templateStyles.ts")]: [`${T}resume-builder-enhancer/ResumeContext.test.tsx`,
    ...["CatalogueApiOnlyKeys", "CatalogueTab", "CatalogueTabApiCatalogues", "CatalogueTabApply", "CatalogueTabEnhanced", "CatalogueTabNoStyle",
      "StyleLayoutSettings", "TemplatesPageCatalogueSelect", "TemplatesPageRegion", "TemplatesTab", "TemplatesTabPreviewFetch"]
      .map((n) => `${T}templates-catalogues/${n}.test.tsx`)],
};
// AB#3677: +2 develop2 #635 tests (sectionTitles.preview, sectionTitles.allSections.preview), repointed to the leaf; AB#3850 sync 1126b: + the
// 5 develop2 #636 tests in SYNC_AB3850_LEAF_MOCKERS (each repointed to the leaf)
const RESUME_CONTEXT_LEAF_MOCKERS = 85 + SYNC_AB3850_LEAF_MOCKERS["@/modules/candidate-features/resume-builder/creation/_context/ResumeContext"].length;
const RESUME_CONTEXT_LEAF_MOCKERS_PINNED = [
  `${T}resume-builder-enhancer/JobMatchTab.test.tsx`,
  `${T}resume-builder-enhancer/ScoreTab.aiSuggestions.test.tsx`,
  `${T}resume-builder-enhancer/sectionTitles.preview.test.tsx`,
  `${T}resume-builder-enhancer/sectionTitles.allSections.preview.test.tsx`,
  "src/tests/unit/hooks/useBuilderDisplayScore.test.ts",
  "src/tests/unit/refactor/resumeBuilderPart3MockRepoint.test.tsx",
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
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock|importActual|importMock)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);
const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
// '@/x' -> 'src/x'; './x' or '../x' -> resolved against the file's folder; extension and a trailing /index dropped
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
// static import / export-from / side-effect import / dynamic import() specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;
const productFiles = () =>
  execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src"], { cwd: process.cwd(), encoding: "utf8" })
    .split("\n").filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f) && !f.startsWith("src/tests/") && !/\.(test|spec)\.[jt]sx?$/.test(f));
// fails closed: the byte-identity check needs the base commit (PR CI checks out with fetch-depth 0; vitest runs nowhere shallow)
// files reached from `start` through value imports (static import / export-from / side-effect import / dynamic import(); `import type` and
// `export type` lines skipped), resolved like the bundler (@/ alias, relative, extension and /index probing); only files under src/
const TYPE_ONLY = /^\s*(?:import|export)\s+type\s/;
const VALUE_SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm;
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx"];
const resolveFile = (from: string, s: string): string | null => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(from), s)).replace(/\\/g, "/") : null;
  if (raw === null) return null;
  for (const e of EXTS) {
    const f = `${raw}${e}`;
    if (/\.(tsx?|jsx?|mjs)$/.test(f) && existsSync(join(process.cwd(), f))) return f;
  }
  return null;
};
const valueClosure = (start: string): Set<string> => {
  const seen = new Set<string>([start]);
  const todo = [start];
  while (todo.length) {
    const f = todo.pop() as string;
    const lines = readFileSync(join(process.cwd(), f), "utf8").split("\n").filter((l) => !TYPE_ONLY.test(l)).join("\n");
    for (const m of lines.matchAll(VALUE_SPEC)) {
      const t = resolveFile(f, m[1]);
      if (t && !seen.has(t)) {
        seen.add(t);
        todo.push(t);
      }
    }
  }
  return seen;
};
const baseText = (sub: string): string => {
  try {
    return execFileSync("git", ["show", `${BASE}:src/${OLD}${sub}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    throw new Error(`resumeBuilderPart6Bridges: base commit ${BASE} is not in this clone; fetch full history (git fetch --unshallow) to check ${sub}`);
  }
};

describe("resume-builder part 6: the remaining builder files (AB#3665)", () => {
  it("covers all 23 moved files", () => {
    expect(ITEMS).toHaveLength(23);
  });

  it.each(ITEMS)("%s: the leaf is the base file, byte for byte, except the pinned fixes", (sub) => {
    let expected = baseText(sub);
    for (const [before, after] of FIXES[sub] ?? []) {
      expect(expected.split(before).length - 1, `${sub}: ${before}`).toBe(1);
      expected = expected.replace(before, after);
    }
    // AB#3717 (finish pass 2) import rewires put back (resumeBuilderRewireAB3717.ts)
    expect(undoAB3717(`${RB}${sub}`, read(`modules/${RB}${sub}`))).toBe(expected);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_s, _c, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_s, _c, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (sub, client, _o, _n, values, types) => {
    const firstLine = read(`modules/${RB}${sub}`).split(/\r?\n/, 1)[0];
    const s = spec(sub);
    const lines: string[] = [];
    if (client) {
      expect(firstLine).toBe(DQ);
      const ordered = [...(values.includes("default") ? ["default"] : []), ...values.filter((n) => n !== "default").sort()];
      lines.push(DQ, `// @refactor-bridge ${AB}: moved to src/modules/${RB}${sub} - delete in Stage 5`, `export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${[...types].sort().join(", ")} } from '${s}';`);
    } else {
      expect(firstLine).not.toMatch(/^["']use client["']/);
      lines.push(`// @refactor-bridge ${AB}: moved to src/modules/${RB}${sub} - delete in Stage 5`, `export * from '${s}';`);
      if (values.includes("default")) lines.push(`export { default } from '${s}';`);
    }
    const bridge = read(`${OLD}${sub}`);
    expect(bridge).toBe(lines.join("\n") + "\n");
    if (client) expect(bridge).not.toMatch(/export \*/);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldCategorizedSkills>().toEqualTypeOf<NewCategorizedSkills>();
    expectTypeOf<OldCustomCategory>().toEqualTypeOf<NewCustomCategory>();
    expectTypeOf<OldCustomField>().toEqualTypeOf<NewCustomField>();
    expectTypeOf<OldCustomSection>().toEqualTypeOf<NewCustomSection>();
    expectTypeOf<OldEnhancedAtsScore>().toEqualTypeOf<NewEnhancedAtsScore>();
    expectTypeOf<OldResumeData>().toEqualTypeOf<NewResumeData>();
    expectTypeOf<OldResumeStyle>().toEqualTypeOf<NewResumeStyle>();
    expectTypeOf<OldSummaryDetailsValue>().toEqualTypeOf<NewSummaryDetailsValue>();
    expectTypeOf<OldBuilderScoreSuggestionsState>().toEqualTypeOf<NewBuilderScoreSuggestionsState>();
    expectTypeOf<OldSummaryDetails>().toEqualTypeOf<NewSummaryDetails>();
    expectTypeOf<OldSummaryLevel>().toEqualTypeOf<NewSummaryLevel>();
    expectTypeOf<OldStoredChangedTextBaseline>().toEqualTypeOf<NewStoredChangedTextBaseline>();
    expectTypeOf<OldMetricBlank>().toEqualTypeOf<NewMetricBlank>();
    expectTypeOf<OldMandatorySection>().toEqualTypeOf<NewMandatorySection>();
    expectTypeOf<OldImportFacts>().toEqualTypeOf<NewImportFacts>();
  });

  it("one resume context: a provider from the old path feeds the hook from the new leaf, and vice versa", () => {
    const Probe = ({ hook }: { hook: () => unknown }) => {
      const ctx = hook() as { resumeData?: unknown };
      return React.createElement("span", null, ctx.resumeData ? "has-data" : "no-data");
    };
    const a = render(React.createElement(oldResumeContext.ResumeProvider, null, React.createElement(Probe, { hook: newResumeContext.useResume })));
    expect(screen.getByText("has-data")).toBeTruthy();
    a.unmount();
    const b = render(React.createElement(newResumeContext.ResumeProvider, null, React.createElement(Probe, { hook: oldResumeContext.useResume })));
    expect(screen.getByText("has-data")).toBeTruthy();
    b.unmount();
    // outside any provider the hook throws (no second context with a default value)
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => oldResumeContext.useResume())).toThrow("useResume must be used inside ResumeProvider");
    expect(() => renderHook(() => newResumeContext.useResume())).toThrow("useResume must be used inside ResumeProvider");
  });

  it("the runtime layout shim is gone: every relative '_context/ResumeContext' import in the module reaches the real ResumeContext.tsx", () => {
    expect(existsSync(join(process.cwd(), "src/modules", RB, "creation/_context/ResumeContext.ts"))).toBe(false);
    expect(existsSync(join(process.cwd(), "src/modules", RB, "creation/_context/ResumeContext.tsx"))).toBe(true);
    const importers: string[] = [];
    for (const f of productFiles().filter((p) => p.startsWith(`src/modules/${RB}`))) {
      for (const m of readFileSync(join(process.cwd(), f), "utf8").matchAll(SPEC)) {
        if (!m[1].startsWith(".") || !/_context\/ResumeContext$/.test(m[1])) continue;
        expect(resolveSpec(f, m[1]), `${f}: ${m[1]}`).toBe(`src/modules/${RB}creation/_context/ResumeContext`);
        importers.push(f);
      }
    }
    // the 37 former shim importers (AIReviewTab imports it twice) plus the moved useBuilderDisplayScore, plus the 7 files whose import of the
    // old alias finish pass 2 (AB#3717) made relative, plus the 8 Template files whose import finish pass 3 (AB#3797) made relative
    // + the type-only door doors/resumeContextTypes.ts (AB#3802), which re-exports the context types by a relative path
    expect(new Set(importers).size).toBe(54);
  });

  it("no test vi.mock / doMock / importActual / importMock targets an old path the moved files now bypass", () => {
    expect(BYPASSED_NEVER_MOCKED.flatMap(mockers)).toEqual([]);
  });

  it("the old fixedSuggestionsStorage path is no longer mocked; its 3 former mockers (now leaf mockers) load neither ResumeContext nor safeStorage", () => {
    expect(mockers(FIXED_SUGGESTIONS_OLD)).toEqual([]);
    const bypassers = ["creation/_context/ResumeContext", "creation/_utils/safeStorage"]
      .flatMap((p) => [`src/${OLD}${p}`, `src/modules/${RB}${p}`]);
    for (const f of FIXED_SUGGESTIONS_MOCKERS) {
      // transitive: nothing the test loads through a value import reaches ResumeContext or safeStorage (old bridge or moved leaf)
      const reached = [...valueClosure(f)].map((x) => x.replace(/\.(tsx?|jsx?|mjs)$/, ""));
      for (const b of bypassers) expect(reached, `${f} reaches ${b}`).not.toContain(b);
    }
    // self-check: the closure follows value imports through bridges (the builder layout reaches the ResumeContext leaf) and skips type imports
    const layout = [...valueClosure(`src/${OLD}creation/layout.tsx`)];
    expect(layout).toContain(`src/modules/${RB}creation/_context/ResumeContext.tsx`);
    expect([...valueClosure(`src/modules/${RB}templates/skillsFilterByDomain.ts`)]).not.toContain(`src/${OLD}creation/_context/ResumeContext.tsx`);
  });

  it("the repointed mocks target the moved leaves", () => {
    // AB#3850 sync 1126b: + the develop2 #636 tests repointed to each leaf (syncAB3850.ts)
    for (const [leaf, files] of Object.entries(LEAF_MOCKERS)) expect(mockers(leaf).sort(), leaf).toEqual(withSyncMockersAB3850(leaf, files));
    const ctx = mockers(spec("creation/_context/ResumeContext.tsx"));
    expect(ctx).toHaveLength(RESUME_CONTEXT_LEAF_MOCKERS);
    for (const f of RESUME_CONTEXT_LEAF_MOCKERS_PINNED) expect(ctx).toContain(f);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = BYPASSED_NEVER_MOCKED.find((x) => x.endsWith("ResumeContext")) as string;
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("${spec("creation/_context/ResumeContext.tsx")}")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/tests/unit/x.test.ts", `../../${OLD}creation/_context/ResumeContext.tsx`)).toBe(`src/${OLD}creation/_context/ResumeContext`);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
  });

  it("no product file outside resume-builder imports a moved leaf directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([sub]) => spec(sub));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !/\.(test|spec)\.[jt]sx?$/.test(f) && !ITEMS.some(([sub]) => f === `src/${OLD}${sub}`));
    expect(direct).toEqual([]);
  });

  it("the 13 unused files stay real at their old paths and nothing in product code imports them (Stage 5 delete list)", () => {
    const targets = new Set(UNUSED.map((u) => `src/${OLD}${u.replace(/\.tsx?$/, "")}`));
    for (const u of UNUSED) {
      expect(existsSync(join(process.cwd(), "src", OLD, u)), u).toBe(true);
      expect(read(`${OLD}${u}`).split("\n").slice(0, 5).join("\n"), u).not.toContain("@refactor-bridge");
      expect(existsSync(join(process.cwd(), "src/modules", RB, u)), u).toBe(false);
    }
    const importers: string[] = [];
    for (const f of productFiles()) {
      if (targets.has(f.replace(/\.(tsx?|jsx?|mjs)$/, ""))) continue;
      for (const m of readFileSync(join(process.cwd(), f), "utf8").matchAll(SPEC)) {
        const t = resolveSpec(f, m[1]);
        if (t && targets.has(t)) importers.push(`${f}: ${m[1]}`);
      }
    }
    expect(importers).toEqual([]);
  });
});
