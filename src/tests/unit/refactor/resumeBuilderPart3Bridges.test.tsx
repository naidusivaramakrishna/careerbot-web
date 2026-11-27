/**
 * Stage 3 resume-builder part 3 (AB#3495): 35 used builder editor files moved by git mv (byte-identical) into
 * src/modules/candidate-features/resume-builder/creation/_components/ (old relative layout kept): editor parts (11), resumeGPT tab +
 * MessageBubble + SectionButtons + 15 forms, job (FindMatchingJobsPanel, JobMatchTab), aiReview/AIReviewTab, resumeSidebar (BuilderTabs,
 * Tabs), Header. The ResumeContext layout shim (creation/_context/ResumeContext.ts, type-only in part 2) is now a RUNTIME re-export of the
 * old alias, because CustomSectionEditor, ResumeGPTTab, JobMatchTab and AIReviewTab use useResume; importing the old alias keeps one
 * module instance (one React context) and keeps every old-path vi.mock of ResumeContext effective. This test proves: exact runtime names at
 * base and old === leaf identity (one InlineEditorContext); exact bridge and shim texts; exported types identical; relative imports
 * verbatim; leaves equal to their base blobs; mock-bypass guard; no product import of the leaves; front door unchanged.
 * Part 6 (AB#3665) moved the real ResumeContext.tsx to the shim's module path and deleted the shim; every ResumeContext vi.mock now targets
 * the leaf (resumeBuilderPart6Bridges.test.tsx). The checks below follow that state.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, expectTypeOf, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import * as oldAISuggestions from "@/app/(resume)/builder/creation/_components/editor/AISuggestions";
import * as oldAutocompleteInput from "@/app/(resume)/builder/creation/_components/editor/AutocompleteInput";
import * as oldCircularProgress from "@/app/(resume)/builder/creation/_components/editor/CircularProgress";
import * as oldCustomSectionEditor from "@/app/(resume)/builder/creation/_components/editor/CustomSectionEditor";
import * as oldGeneratingLabel from "@/app/(resume)/builder/creation/_components/editor/GeneratingLabel";
import * as oldInlineEditorContext from "@/app/(resume)/builder/creation/_components/editor/InlineEditorContext";
import * as oldMonthYearPicker from "@/app/(resume)/builder/creation/_components/editor/MonthYearPicker";
import * as oldNibPenSparkleIcon from "@/app/(resume)/builder/creation/_components/editor/NibPenSparkleIcon";
import * as oldSectionItem from "@/app/(resume)/builder/creation/_components/editor/SectionItem";
import * as oldSectionTipsPanel from "@/app/(resume)/builder/creation/_components/editor/SectionTipsPanel";
import * as oldTechnologyChipsInput from "@/app/(resume)/builder/creation/_components/editor/TechnologyChipsInput";
import * as oldResumeGPTTab from "@/app/(resume)/builder/creation/_components/resumeGPT/ResumeGPTTab";
import * as oldMessageBubble from "@/app/(resume)/builder/creation/_components/resumeGPT/MessageBubble";
import * as oldSectionButtons from "@/app/(resume)/builder/creation/_components/resumeGPT/SectionButtons";
import * as oldAchievementForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/AchievementForm";
import * as oldAwardForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/AwardForm";
import * as oldCertificationForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/CertificationForm";
import * as oldEducationForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/EducationForm";
import * as oldHobbiesForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/HobbiesForm";
import * as oldInterestsForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/InterestsForm";
import * as oldInternshipForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/InternshipForm";
import * as oldLanguagesForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/LanguagesForm";
import * as oldProfessionalSummaryForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/ProfessionalSummaryForm";
import * as oldProjectForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/ProjectForm";
import * as oldPublicationsForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/PublicationsForm";
import * as oldReferenceForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/ReferenceForm";
import * as oldSkillsForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/SkillsForm";
import * as oldVolunteeringForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/VolunteeringForm";
import * as oldWorkExperienceForm from "@/app/(resume)/builder/creation/_components/resumeGPT/forms/WorkExperienceForm";
import * as oldFindMatchingJobsPanel from "@/app/(resume)/builder/creation/_components/job/FindMatchingJobsPanel";
import * as oldJobMatchTab from "@/app/(resume)/builder/creation/_components/job/JobMatchTab";
import * as oldAIReviewTab from "@/app/(resume)/builder/creation/_components/aiReview/AIReviewTab";
import * as oldBuilderTabs from "@/app/(resume)/builder/creation/_components/resumeSidebar/BuilderTabs";
import * as oldSidebarTabs from "@/app/(resume)/builder/creation/_components/resumeSidebar/Tabs";
import * as oldHeader from "@/app/(resume)/builder/creation/_components/Header";

import * as newAISuggestions from "@/modules/candidate-features/resume-builder/creation/_components/editor/AISuggestions";
import * as newAutocompleteInput from "@/modules/candidate-features/resume-builder/creation/_components/editor/AutocompleteInput";
import * as newCircularProgress from "@/modules/candidate-features/resume-builder/creation/_components/editor/CircularProgress";
import * as newCustomSectionEditor from "@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor";
import * as newGeneratingLabel from "@/modules/candidate-features/resume-builder/creation/_components/editor/GeneratingLabel";
import * as newInlineEditorContext from "@/modules/candidate-features/resume-builder/creation/_components/editor/InlineEditorContext";
import * as newMonthYearPicker from "@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker";
import * as newNibPenSparkleIcon from "@/modules/candidate-features/resume-builder/creation/_components/editor/NibPenSparkleIcon";
import * as newSectionItem from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionItem";
import * as newSectionTipsPanel from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel";
import * as newTechnologyChipsInput from "@/modules/candidate-features/resume-builder/creation/_components/editor/TechnologyChipsInput";
import * as newResumeGPTTab from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/ResumeGPTTab";
import * as newMessageBubble from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/MessageBubble";
import * as newSectionButtons from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/SectionButtons";
import * as newAchievementForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/AchievementForm";
import * as newAwardForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/AwardForm";
import * as newCertificationForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/CertificationForm";
import * as newEducationForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/EducationForm";
import * as newHobbiesForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/HobbiesForm";
import * as newInterestsForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/InterestsForm";
import * as newInternshipForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/InternshipForm";
import * as newLanguagesForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/LanguagesForm";
import * as newProfessionalSummaryForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/ProfessionalSummaryForm";
import * as newProjectForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/ProjectForm";
import * as newPublicationsForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/PublicationsForm";
import * as newReferenceForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/ReferenceForm";
import * as newSkillsForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/SkillsForm";
import * as newVolunteeringForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/VolunteeringForm";
import * as newWorkExperienceForm from "@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/forms/WorkExperienceForm";
import * as newFindMatchingJobsPanel from "@/modules/candidate-features/resume-builder/creation/_components/job/FindMatchingJobsPanel";
import * as newJobMatchTab from "@/modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab";
import * as newAIReviewTab from "@/modules/candidate-features/resume-builder/creation/_components/aiReview/AIReviewTab";
import * as newBuilderTabs from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/BuilderTabs";
import * as newSidebarTabs from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/Tabs";
import * as newHeader from "@/modules/candidate-features/resume-builder/creation/_components/Header";
import * as oldResumeContext from "@/app/(resume)/builder/creation/_context/ResumeContext";
import * as resumeContextShim from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";
import type { SuggestionSelectionMode as OldSuggestionSelectionMode } from "@/app/(resume)/builder/creation/_components/editor/AISuggestions";
import type { TechnologyChipsInputHandle as OldTechnologyChipsInputHandle } from "@/app/(resume)/builder/creation/_components/editor/TechnologyChipsInput";
import type { SuggestionSelectionMode as NewSuggestionSelectionMode } from "@/modules/candidate-features/resume-builder/creation/_components/editor/AISuggestions";
import type { TechnologyChipsInputHandle as NewTechnologyChipsInputHandle } from "@/modules/candidate-features/resume-builder/creation/_components/editor/TechnologyChipsInput";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3495";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive), bridge kind (c = client named re-exports,
//  d = export * + export { default }, n = export *), old module, new module, runtime names at base 75b0408b, exported type names
//  (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, "c" | "d" | "n", Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["app/(resume)/builder/creation/_components/editor/AISuggestions.tsx", "candidate-features/resume-builder/creation/_components/editor/AISuggestions.tsx", "\"use client\";", "c", oldAISuggestions as Mod, newAISuggestions as Mod,
    ["default"], ["SuggestionSelectionMode"]],
  ["app/(resume)/builder/creation/_components/editor/AutocompleteInput.tsx", "candidate-features/resume-builder/creation/_components/editor/AutocompleteInput.tsx", null, "d", oldAutocompleteInput as Mod, newAutocompleteInput as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/CircularProgress.tsx", "candidate-features/resume-builder/creation/_components/editor/CircularProgress.tsx", "\"use client\";", "c", oldCircularProgress as Mod, newCircularProgress as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/CustomSectionEditor.tsx", "candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor.tsx", "\"use client\";", "c", oldCustomSectionEditor as Mod, newCustomSectionEditor as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/GeneratingLabel.tsx", "candidate-features/resume-builder/creation/_components/editor/GeneratingLabel.tsx", null, "d", oldGeneratingLabel as Mod, newGeneratingLabel as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/InlineEditorContext.tsx", "candidate-features/resume-builder/creation/_components/editor/InlineEditorContext.tsx", "\"use client\";", "c", oldInlineEditorContext as Mod, newInlineEditorContext as Mod,
    ["InlineEditorContext"], []],
  ["app/(resume)/builder/creation/_components/editor/MonthYearPicker.tsx", "candidate-features/resume-builder/creation/_components/editor/MonthYearPicker.tsx", null, "d", oldMonthYearPicker as Mod, newMonthYearPicker as Mod,
    ["default", "toYearMonth"], []],
  ["app/(resume)/builder/creation/_components/editor/NibPenSparkleIcon.tsx", "candidate-features/resume-builder/creation/_components/editor/NibPenSparkleIcon.tsx", null, "d", oldNibPenSparkleIcon as Mod, newNibPenSparkleIcon as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/SectionItem.tsx", "candidate-features/resume-builder/creation/_components/editor/SectionItem.tsx", null, "d", oldSectionItem as Mod, newSectionItem as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/SectionTipsPanel.tsx", "candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel.tsx", "\"use client\";", "c", oldSectionTipsPanel as Mod, newSectionTipsPanel as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/TechnologyChipsInput.tsx", "candidate-features/resume-builder/creation/_components/editor/TechnologyChipsInput.tsx", null, "d", oldTechnologyChipsInput as Mod, newTechnologyChipsInput as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/ResumeGPTTab.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/ResumeGPTTab.tsx", "\"use client\";", "c", oldResumeGPTTab as Mod, newResumeGPTTab as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/MessageBubble.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/MessageBubble.tsx", "\"use client\";", "c", oldMessageBubble as Mod, newMessageBubble as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/SectionButtons.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/SectionButtons.tsx", "\"use client\";", "c", oldSectionButtons as Mod, newSectionButtons as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/AchievementForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/AchievementForm.tsx", null, "d", oldAchievementForm as Mod, newAchievementForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/AwardForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/AwardForm.tsx", null, "d", oldAwardForm as Mod, newAwardForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/CertificationForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/CertificationForm.tsx", null, "d", oldCertificationForm as Mod, newCertificationForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/EducationForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/EducationForm.tsx", null, "d", oldEducationForm as Mod, newEducationForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/HobbiesForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/HobbiesForm.tsx", null, "d", oldHobbiesForm as Mod, newHobbiesForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/InterestsForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/InterestsForm.tsx", null, "d", oldInterestsForm as Mod, newInterestsForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/InternshipForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/InternshipForm.tsx", null, "d", oldInternshipForm as Mod, newInternshipForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/LanguagesForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/LanguagesForm.tsx", null, "d", oldLanguagesForm as Mod, newLanguagesForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/ProfessionalSummaryForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/ProfessionalSummaryForm.tsx", null, "d", oldProfessionalSummaryForm as Mod, newProfessionalSummaryForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/ProjectForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/ProjectForm.tsx", null, "d", oldProjectForm as Mod, newProjectForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/PublicationsForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/PublicationsForm.tsx", null, "d", oldPublicationsForm as Mod, newPublicationsForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/ReferenceForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/ReferenceForm.tsx", null, "d", oldReferenceForm as Mod, newReferenceForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/SkillsForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/SkillsForm.tsx", "\"use client\";", "c", oldSkillsForm as Mod, newSkillsForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/VolunteeringForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/VolunteeringForm.tsx", null, "d", oldVolunteeringForm as Mod, newVolunteeringForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeGPT/forms/WorkExperienceForm.tsx", "candidate-features/resume-builder/creation/_components/resumeGPT/forms/WorkExperienceForm.tsx", null, "d", oldWorkExperienceForm as Mod, newWorkExperienceForm as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/job/FindMatchingJobsPanel.tsx", "candidate-features/resume-builder/creation/_components/job/FindMatchingJobsPanel.tsx", "\"use client\";", "c", oldFindMatchingJobsPanel as Mod, newFindMatchingJobsPanel as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/job/JobMatchTab.tsx", "candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx", "\"use client\";", "c", oldJobMatchTab as Mod, newJobMatchTab as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/aiReview/AIReviewTab.tsx", "candidate-features/resume-builder/creation/_components/aiReview/AIReviewTab.tsx", "\"use client\";", "c", oldAIReviewTab as Mod, newAIReviewTab as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/resumeSidebar/BuilderTabs.tsx", "candidate-features/resume-builder/creation/_components/resumeSidebar/BuilderTabs.tsx", "\"use client\";", "c", oldBuilderTabs as Mod, newBuilderTabs as Mod,
    ["BUILDER_TABS", "default"], []],
  ["app/(resume)/builder/creation/_components/resumeSidebar/Tabs.tsx", "candidate-features/resume-builder/creation/_components/resumeSidebar/Tabs.tsx", "\"use client\";", "c", oldSidebarTabs as Mod, newSidebarTabs as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/Header.tsx", "candidate-features/resume-builder/creation/_components/Header.tsx", "\"use client\"", "c", oldHeader as Mod, newHeader as Mod,
    ["UseForCoverLetterButton", "default", "useCoverLetterHandoff"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged); missing = none
const RELATIVE: Record<string, string[]> = {
  [`${RB}creation/_components/editor/AISuggestions.tsx`]: ["./InlineEditorContext"],
  [`${RB}creation/_components/editor/CustomSectionEditor.tsx`]: ["../../_context/ResumeContext"],
  [`${RB}creation/_components/resumeGPT/ResumeGPTTab.tsx`]: ["../../_context/ResumeContext", "./MessageBubble", "./SectionButtons", "./forms/ProfessionalSummaryForm", "./forms/EducationForm", "./forms/WorkExperienceForm", "./forms/ProjectForm", "./forms/CertificationForm", "./forms/VolunteeringForm", "./forms/ReferenceForm", "./forms/InternshipForm", "./forms/AwardForm", "./forms/SkillsForm", "./forms/AchievementForm", "./forms/LanguagesForm", "./forms/HobbiesForm", "./forms/InterestsForm", "./forms/PublicationsForm"],
  [`${RB}creation/_components/job/JobMatchTab.tsx`]: ["../../_context/ResumeContext", "../../_hooks/useSavedResumeSnapshot", "../../_lib/previewScoreRules", "../../_utils/sectionPayloadKeys"],
  [`${RB}creation/_components/aiReview/AIReviewTab.tsx`]: ["../../_context/ResumeContext", "../../_context/ResumeContext"],
};

// old paths a moved file now bypasses (its relative import reaches the moved sibling or an already-moved leaf). A vi.mock of one of these
// would silently stop replacing what the moved file loads. JobMatchTab.test now mocks the moved useSavedResumeSnapshot leaf (repointed
// in this PR); every other bypassed path has no mocker. ResumeContext was NOT bypassed while the layout shim imported the old alias; part 6
// (AB#3665) moved the real file to the module path, so its mocks now target the leaf.
const C = "@/app/(resume)/builder/creation/";
const RBE = "src/tests/unit/features/resume-builder-enhancer/";
const FORMS = ["ProfessionalSummaryForm", "EducationForm", "WorkExperienceForm", "ProjectForm", "CertificationForm", "VolunteeringForm",
  "ReferenceForm", "InternshipForm", "AwardForm", "SkillsForm", "AchievementForm", "LanguagesForm", "HobbiesForm", "InterestsForm",
  "PublicationsForm"];
const BYPASSED_MOCKERS: Record<string, string[]> = Object.fromEntries([
  "_components/editor/InlineEditorContext", "_components/resumeGPT/MessageBubble", "_components/resumeGPT/SectionButtons",
  "_hooks/useSavedResumeSnapshot", "_lib/previewScoreRules", "_utils/sectionPayloadKeys",
  ...FORMS.map((f) => `_components/resumeGPT/forms/${f}`),
].map((p) => [`${C}${p}`, [] as string[]]));

const RESUME_CONTEXT_SHIM = `${RB}creation/_context/ResumeContext.ts`;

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

// resume-builder front door names at base 75b0408b (this PR changes only its header comment)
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
// ported each change into the moved leaf, so each leaf now equals the develop2 file at 269cc04a (+ FIXES) and the runtime-name and
// relative-import lists below include what develop2 added (old path still the bridge exactly as before)
const SYNC_D2 = "269cc04a";
const SYNCED = new Set<string>([
  "app/(resume)/builder/creation/_components/editor/AISuggestions.tsx",
  "app/(resume)/builder/creation/_components/editor/AutocompleteInput.tsx",
  "app/(resume)/builder/creation/_components/editor/CustomSectionEditor.tsx",
  "app/(resume)/builder/creation/_components/editor/SectionItem.tsx",
  "app/(resume)/builder/creation/_components/editor/TechnologyChipsInput.tsx",
  "app/(resume)/builder/creation/_components/job/JobMatchTab.tsx",
]);

describe("resume-builder part 3 bridges: editor parts, ResumeGPT, job match, AI review, header (AB#3495)", () => {
  it("covers all 35 moved files", () => {
    expect(ITEMS).toHaveLength(35);
  });

  // the runtime name lists above were taken from the TypeScript checker at base 75b0408b; this pins them to the base tree itself
  // (the moved leaves must stay byte-identical to their base blobs in this PR, so a removal from both leaf and bridge cannot pass)
  it.each(ITEMS)("%s: the moved leaf is byte-identical to the file at base 75b0408b (develop2 269cc04a for SYNCED)", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["rev-parse", `${SYNCED.has(oldPath) ? SYNC_D2 : "75b0408b"}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      // base commit not in this clone (shallow CI checkout): the name lists above still pin the exports; say so instead of a silent pass
      console.warn(`resumeBuilderPart3Bridges: base 75b0408b not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    const now = execFileSync("git", ["hash-object", "--stdin", "--path", join("src/modules", leaf)], { cwd: process.cwd(), encoding: "utf8", input: undoAB3663(leaf, read(`modules/${leaf}`)) }).trim(); // AB#3663 import rewires put back (resumeBuilderRewireAB3663.ts)
    expect(now).toBe(base);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, _k, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, _k, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, kind, _o, _n, expected, types) => {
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

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldSuggestionSelectionMode>().toEqualTypeOf<NewSuggestionSelectionMode>();
    expectTypeOf<OldTechnologyChipsInputHandle>().toEqualTypeOf<NewTechnologyChipsInputHandle>();
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...undoAB3663(leaf, read(`modules/${leaf}`)).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("the module ResumeContext path (the shim's, the real file since part 6 AB#3665) is the very module behind the old path (one context)", () => {
    expect(existsSync(join(process.cwd(), "src/modules", RESUME_CONTEXT_SHIM)), RESUME_CONTEXT_SHIM).toBe(false);
    expect(existsSync(join(process.cwd(), "src/modules", `${RESUME_CONTEXT_SHIM}x`))).toBe(true);
    expect(names(resumeContextShim as Mod)).toEqual(names(oldResumeContext as Mod));
    for (const k of names(oldResumeContext as Mod)) expect((resumeContextShim as Mod)[k], k).toBe((oldResumeContext as Mod)[k]);
    expect(typeof (resumeContextShim as Mod).useResume).toBe("function");
  });

  it("one InlineEditorContext: a provider from the old path feeds a consumer of the moved leaf, and vice versa", () => {
    const OldCtx = oldInlineEditorContext.InlineEditorContext as React.Context<unknown>;
    const NewCtx = newInlineEditorContext.InlineEditorContext as React.Context<unknown>;
    const value = { marker: "bridge" };
    function ReadNew() {
      const v = React.useContext(NewCtx) as { marker?: string } | null | undefined;
      return <span>{v?.marker ?? "none"}</span>;
    }
    function ReadOld() {
      const v = React.useContext(OldCtx) as { marker?: string } | null | undefined;
      return <span>{v?.marker ?? "none"}</span>;
    }
    expect(renderToStaticMarkup(<OldCtx.Provider value={value}><ReadNew /></OldCtx.Provider>)).toContain("bridge");
    expect(renderToStaticMarkup(<NewCtx.Provider value={value}><ReadOld /></NewCtx.Provider>)).toContain("bridge");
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

  it("JobMatchTab.test mocks the moved useSavedResumeSnapshot leaf that the moved JobMatchTab imports", () => {
    const f = readFileSync(join(process.cwd(), `${RBE}JobMatchTab.test.tsx`), "utf8");
    expect(mockCall(`@/modules/${RB}creation/_hooks/useSavedResumeSnapshot`).test(f)).toBe(true);
    expect(mockCall(`${C}_hooks/useSavedResumeSnapshot`).test(f)).toBe(false);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = `${C}_components/editor/InlineEditorContext`;
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/${RB}creation/_components/editor/InlineEditorContext")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    // the scan finds real mocks (ResumeContext is mocked by many tests, at its leaf since part 6 AB#3665)
    expect(mockers(`@/modules/${RB}creation/_context/ResumeContext`)).toContain(`${RBE}JobMatchTab.test.tsx`);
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
