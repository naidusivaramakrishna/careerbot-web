/**
 * Stage 3 resume-builder part 4 (AB#3499): the 29 section editors moved by git mv (byte-identical rename commit) from
 * src/app/(resume)/builder/creation/_components/editor/sections/ to src/modules/candidate-features/resume-builder/creation/_components/editor/sections/.
 * A separate commit fixes pre-existing tsc/ESLint errors in 13 of them type/comment-only (the CI new-error gate sees moved files as added);
 * FIXES lists every replacement and the test proves each leaf equals its base blob with exactly those replacements. The moved sections
 * import part-2/3 leaves relatively, so 20 old-path vi.mock lines in 11 tests were repointed to the leaves (a leaf mock also covers old-path
 * importers through the bridges). This test proves: exact runtime names at base and old === leaf identity; exact bridge texts; relative
 * imports verbatim; leaves = base (+ FIXES); no old-path mock of a bypassed path remains; no product import of the leaves; front door unchanged.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

import { describe, expect, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import * as oldAchievements from "@/app/(resume)/builder/creation/_components/editor/sections/Achievements";
import * as oldAwards from "@/app/(resume)/builder/creation/_components/editor/sections/Awards";
import * as oldBarAdmissionsAndLicenses from "@/app/(resume)/builder/creation/_components/editor/sections/BarAdmissionsAndLicenses";
import * as oldCertificatesAndClearances from "@/app/(resume)/builder/creation/_components/editor/sections/CertificatesAndClearances";
import * as oldCertifications from "@/app/(resume)/builder/creation/_components/editor/sections/Certifications";
import * as oldConferencePresentations from "@/app/(resume)/builder/creation/_components/editor/sections/ConferencePresentations";
import * as oldDeclaration from "@/app/(resume)/builder/creation/_components/editor/sections/Declaration";
import * as oldEditorialActivities from "@/app/(resume)/builder/creation/_components/editor/sections/EditorialActivities";
import * as oldEducation from "@/app/(resume)/builder/creation/_components/editor/sections/Education";
import * as oldHobbies from "@/app/(resume)/builder/creation/_components/editor/sections/Hobbies";
import * as oldInterests from "@/app/(resume)/builder/creation/_components/editor/sections/Interests";
import * as oldInternships from "@/app/(resume)/builder/creation/_components/editor/sections/Internships";
import * as oldLanguages from "@/app/(resume)/builder/creation/_components/editor/sections/Languages";
import * as oldLicenses from "@/app/(resume)/builder/creation/_components/editor/sections/Licenses";
import * as oldMaritimeCertifications from "@/app/(resume)/builder/creation/_components/editor/sections/MaritimeCertifications";
import * as oldPatents from "@/app/(resume)/builder/creation/_components/editor/sections/Patents";
import * as oldPersonalInfo from "@/app/(resume)/builder/creation/_components/editor/sections/PersonalInfo";
import * as oldPortsExperience from "@/app/(resume)/builder/creation/_components/editor/sections/PortsExperience";
import * as oldProfessionalSummary from "@/app/(resume)/builder/creation/_components/editor/sections/ProfessionalSummary";
import * as oldProjects from "@/app/(resume)/builder/creation/_components/editor/sections/Projects";
import * as oldPublications from "@/app/(resume)/builder/creation/_components/editor/sections/Publications";
import * as oldReferences from "@/app/(resume)/builder/creation/_components/editor/sections/References";
import * as oldResearchGrants from "@/app/(resume)/builder/creation/_components/editor/sections/ResearchGrants";
import * as oldSeaServiceRecord from "@/app/(resume)/builder/creation/_components/editor/sections/SeaServiceRecord";
import * as oldServiceRecord from "@/app/(resume)/builder/creation/_components/editor/sections/ServiceRecord";
import * as oldSkills from "@/app/(resume)/builder/creation/_components/editor/sections/Skills";
import * as oldVesselsOperated from "@/app/(resume)/builder/creation/_components/editor/sections/VesselsOperated";
import * as oldVolunteering from "@/app/(resume)/builder/creation/_components/editor/sections/Volunteering";
import * as oldWorkExperience from "@/app/(resume)/builder/creation/_components/editor/sections/WorkExperience";

import * as newAchievements from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Achievements";
import * as newAwards from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Awards";
import * as newBarAdmissionsAndLicenses from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/BarAdmissionsAndLicenses";
import * as newCertificatesAndClearances from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/CertificatesAndClearances";
import * as newCertifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import * as newConferencePresentations from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ConferencePresentations";
import * as newDeclaration from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Declaration";
import * as newEditorialActivities from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/EditorialActivities";
import * as newEducation from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import * as newHobbies from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Hobbies";
import * as newInterests from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Interests";
import * as newInternships from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Internships";
import * as newLanguages from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Languages";
import * as newLicenses from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Licenses";
import * as newMaritimeCertifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/MaritimeCertifications";
import * as newPatents from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Patents";
import * as newPersonalInfo from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PersonalInfo";
import * as newPortsExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PortsExperience";
import * as newProfessionalSummary from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ProfessionalSummary";
import * as newProjects from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Projects";
import * as newPublications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Publications";
import * as newReferences from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/References";
import * as newResearchGrants from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ResearchGrants";
import * as newSeaServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SeaServiceRecord";
import * as newServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ServiceRecord";
import * as newSkills from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Skills";
import * as newVesselsOperated from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/VesselsOperated";
import * as newVolunteering from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Volunteering";
import * as newWorkExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";
type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3499";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive), bridge kind (c = client named re-exports,
//  d = export * + export { default }, n = export *), old module, new module, runtime names at base 734b69b1, exported type names
//  (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, "c" | "d" | "n", Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["app/(resume)/builder/creation/_components/editor/sections/Achievements.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Achievements.tsx", null, "d", oldAchievements as Mod, newAchievements as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Awards.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Awards.tsx", null, "d", oldAwards as Mod, newAwards as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx", null, "d", oldBarAdmissionsAndLicenses as Mod, newBarAdmissionsAndLicenses as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/CertificatesAndClearances.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/CertificatesAndClearances.tsx", null, "d", oldCertificatesAndClearances as Mod, newCertificatesAndClearances as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Certifications.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Certifications.tsx", null, "d", oldCertifications as Mod, newCertifications as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/ConferencePresentations.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/ConferencePresentations.tsx", null, "d", oldConferencePresentations as Mod, newConferencePresentations as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Declaration.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Declaration.tsx", "\"use client\";", "c", oldDeclaration as Mod, newDeclaration as Mod,
    ["DEFAULT_DECLARATION", "default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/EditorialActivities.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/EditorialActivities.tsx", null, "d", oldEditorialActivities as Mod, newEditorialActivities as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Education.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Education.tsx", null, "d", oldEducation as Mod, newEducation as Mod,
    ["SCORE_LIMITS", "UK_CLASSIFICATIONS", "convertScoreValue", "default", "scoreAsPercentage", "validateScoreValue"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Hobbies.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Hobbies.tsx", "\"use client\";", "c", oldHobbies as Mod, newHobbies as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Interests.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Interests.tsx", "\"use client\";", "c", oldInterests as Mod, newInterests as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Internships.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Internships.tsx", null, "d", oldInternships as Mod, newInternships as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Languages.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Languages.tsx", "\"use client\";", "c", oldLanguages as Mod, newLanguages as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Licenses.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Licenses.tsx", null, "d", oldLicenses as Mod, newLicenses as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/MaritimeCertifications.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/MaritimeCertifications.tsx", null, "d", oldMaritimeCertifications as Mod, newMaritimeCertifications as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Patents.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Patents.tsx", "\"use client\";", "c", oldPatents as Mod, newPatents as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/PersonalInfo.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/PersonalInfo.tsx", null, "d", oldPersonalInfo as Mod, newPersonalInfo as Mod,
    ["NOTICE_PERIOD_MAX_DAYS", "checkNoticePeriodInput", "default", "isValidEmailText"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/PortsExperience.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/PortsExperience.tsx", null, "d", oldPortsExperience as Mod, newPortsExperience as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/ProfessionalSummary.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/ProfessionalSummary.tsx", null, "d", oldProfessionalSummary as Mod, newProfessionalSummary as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Projects.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Projects.tsx", null, "d", oldProjects as Mod, newProjects as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Publications.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Publications.tsx", "\"use client\";", "c", oldPublications as Mod, newPublications as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/References.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/References.tsx", null, "d", oldReferences as Mod, newReferences as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/ResearchGrants.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/ResearchGrants.tsx", null, "d", oldResearchGrants as Mod, newResearchGrants as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/SeaServiceRecord.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/SeaServiceRecord.tsx", null, "d", oldSeaServiceRecord as Mod, newSeaServiceRecord as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/ServiceRecord.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/ServiceRecord.tsx", null, "d", oldServiceRecord as Mod, newServiceRecord as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Skills.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Skills.tsx", "\"use client\";", "c", oldSkills as Mod, newSkills as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/VesselsOperated.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/VesselsOperated.tsx", null, "d", oldVesselsOperated as Mod, newVesselsOperated as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/Volunteering.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/Volunteering.tsx", null, "d", oldVolunteering as Mod, newVolunteering as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/editor/sections/WorkExperience.tsx", "candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience.tsx", null, "d", oldWorkExperience as Mod, newWorkExperience as Mod,
    ["default"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged); missing = none
const RELATIVE: Record<string, string[]> = {
  [`${RB}creation/_components/editor/sections/Achievements.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../SectionTipsPanel", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../../../_lib/appendSuggestionBullet", "../GeneratingLabel"],
  [`${RB}creation/_components/editor/sections/Awards.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/CertificatesAndClearances.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/Certifications.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useModalMountVersion", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel", "../MonthYearPicker"],
  [`${RB}creation/_components/editor/sections/ConferencePresentations.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/Declaration.tsx`]: ["../../../_context/ResumeContext"],
  [`${RB}creation/_components/editor/sections/EditorialActivities.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/Education.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useModalMountVersion", "../../../_hooks/useValidation", "../MonthYearPicker", "../SectionTipsPanel", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/Hobbies.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../SectionTipsPanel", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../../../_lib/appendSuggestionBullet", "../GeneratingLabel"],
  [`${RB}creation/_components/editor/sections/Interests.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../SectionTipsPanel", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../../../_lib/appendSuggestionBullet", "../GeneratingLabel"],
  [`${RB}creation/_components/editor/sections/Internships.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useModalMountVersion", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../MonthYearPicker", "../AutocompleteInput", "../TechnologyChipsInput", "../SectionTipsPanel", "../../../../../../../types/companies", "../../../../../../../types/locations", "../../../../../../../types/roles", "../../../../../../../types/technologies", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../../../_lib/appendSuggestionBullet", "../GeneratingLabel"],
  [`${RB}creation/_components/editor/sections/Languages.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/Licenses.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/MaritimeCertifications.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/Patents.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/PersonalInfo.tsx`]: ["../../../_context/ResumeContext", "../../../_utils/sectionsConfig", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/PortsExperience.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/ProfessionalSummary.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useAISuggestions", "../SectionTipsPanel", "../../../_hooks/useValidation", "../AISuggestions", "../AutocompleteInput", "../../../../../../../types/roles", "../NibPenSparkleIcon", "../GeneratingLabel", "../../../_lib/appendSuggestionBullet", "../../../_lib/summaryLimit"],
  [`${RB}creation/_components/editor/sections/Projects.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useModalMountVersion", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../MonthYearPicker", "../TechnologyChipsInput", "../SectionTipsPanel", "../../../../../../../types/technologies", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../../../_lib/appendSuggestionBullet", "../GeneratingLabel"],
  [`${RB}creation/_components/editor/sections/Publications.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../MonthYearPicker", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/References.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/ResearchGrants.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/SeaServiceRecord.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/ServiceRecord.tsx`]: ["../InlineEditorContext", "../../../_context/ResumeContext", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../SectionTipsPanel", "../AutocompleteInput", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../GeneratingLabel"],
  [`${RB}creation/_components/editor/sections/Skills.tsx`]: ["../../../_context/ResumeContext", "../SectionTipsPanel", "../../../_hooks/useValidation", "../TechnologyChipsInput", "../../../_utils/skillCategoryName", "../../../_utils/skillAddedEvent"],
  [`${RB}creation/_components/editor/sections/VesselsOperated.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../../../_utils/sectionDeleteGuard"],
  [`${RB}creation/_components/editor/sections/Volunteering.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useValidation", "../MonthYearPicker", "../../../_utils/sectionDeleteGuard", "../SectionTipsPanel"],
  [`${RB}creation/_components/editor/sections/WorkExperience.tsx`]: ["../../../_context/ResumeContext", "../../../_hooks/useModalMountVersion", "../../../_hooks/useAISuggestions", "../../../_hooks/useValidation", "../AISuggestions", "../MonthYearPicker", "../SectionTipsPanel", "../AutocompleteInput", "../TechnologyChipsInput", "../../../../../../../types/companies", "../../../../../../../types/locations", "../../../../../../../types/roles", "../../../../../../../types/technologies", "../NibPenSparkleIcon", "../../../_utils/sectionDeleteGuard", "../../../_lib/appendSuggestionBullet", "../GeneratingLabel"],
};

// old paths the moved sections now bypass (their relative imports reach part-2/3 leaves). No test may mock them any more: the 20 mocks
// that did were repointed to the leaves in this PR. ResumeContext is NOT bypassed: the layout shim imports the old alias.
const C = "@/app/(resume)/builder/creation/";
const BYPASSED = ["_hooks/useAISuggestions", "_hooks/useValidation", "_components/editor/AISuggestions", "_components/editor/SectionTipsPanel",
  "_components/editor/NibPenSparkleIcon", "_utils/sectionDeleteGuard", "_lib/appendSuggestionBullet", "_components/editor/GeneratingLabel",
  "_components/editor/MonthYearPicker", "_components/editor/AutocompleteInput", "_components/editor/TechnologyChipsInput",
  "_utils/sectionsConfig", "_lib/summaryLimit", "_utils/skillCategoryName", "_utils/skillAddedEvent",
  // develop2 (2026-11-23 sync, AB#3593): the moved sections now also import these moved part-2/3 leaves relatively
  "_hooks/useModalMountVersion", "_components/editor/InlineEditorContext"];
const REPOINTED_TESTS = ["resume-builder-enhancer/Certifications.deleteRace", "resume-builder-enhancer/Certifications.issueDate",
  "domain-skills/DomainSkillsConsistency", "domain-skills/DomainSkillsEditor", "domain-skills/DomainSkillsPrintedEditable",
  "resume-builder-enhancer/domainSectionRequiredMarks", "resume-builder-enhancer/sectionDeleteRace", "resume-builder-enhancer/PersonalInfo.emailEditable",
  "domain-skills/PersonalInfoDomainFields", "resume-builder-enhancer/Projects.newEntryId",
  "resume-builder-enhancer/ProfessionalSummary.careerLevelRequired"].map((p) => `src/tests/unit/features/${p}.test.tsx`);
// develop2 tests added after the move that mocked bypassed old paths; the 2026-11-23 sync (AB#3593) repointed those mocks to the leaves
const SYNC_REPOINTED_TESTS = ["domain-skills/LastSkill", "resume-builder-enhancer/Certifications.editKeepsOrder",
  "resume-builder-enhancer/Education.fixedEndYearSurvivesTemplateSwitch", "resume-builder-enhancer/Education.lastEntryDelete",
  "resume-builder-enhancer/Interests.saveEnforcesMarkedFields", "resume-builder-enhancer/ProfessionalSummary.suggestionIsParagraph",
  "resume-builder-enhancer/ProfessionalSummary.tailorPopup", "resume-builder-enhancer/ServiceRecord.aiSuggestionsSingle",
  "resume-builder-enhancer/entryEditors.outsideChangeWhileFormOpen", "resume-builder-enhancer/entryEditors.serverReloadKeepsDraft",
  "resume-builder-enhancer/entryOrder.everySection", "resume-builder-enhancer/entryOrder.realProvider", "resume-builder-enhancer/skillsTick",
].map((p) => `src/tests/unit/features/${p}.test.tsx`);

// type/comment-only fixes of pre-existing errors applied after the pure rename: leaf -> [[base text, new text], ...]
// (Skills: develop2 escaped the quotes of its "Add custom category" tip, so that line needs no eslint-disable any more; the 2026-11-23
// sync took develop2's line and dropped that fix: 17 fixes)
const FIXES: Record<string, Array<[string, string]>> = {
  [`${RB}creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/CertificatesAndClearances.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/ConferencePresentations.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/EditorialActivities.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/Licenses.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/MaritimeCertifications.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/PortsExperience.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/ResearchGrants.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/SeaServiceRecord.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/ServiceRecord.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"], ["          <p className=\"text-sm text-yellow-800\">No entries. Click \"Add\" to create one.</p>\n", "          {/* eslint-disable-next-line react/no-unescaped-entities -- pre-existing, moved as-is (AB#3499) */}\n          <p className=\"text-sm text-yellow-800\">No entries. Click \"Add\" to create one.</p>\n"]],
  [`${RB}creation/_components/editor/sections/VesselsOperated.tsx`]: [["(entry as Record<string, unknown>).id", "(entry as unknown as Record<string, unknown>).id"]],
  [`${RB}creation/_components/editor/sections/Projects.tsx`]: [["                          error={errors[`project-${globalIndex}-startDate`]}\n", "                          // @ts-expect-error TS2322 MonthYearPicker has no error prop; pre-existing, moved as-is (AB#3499)\n                          error={errors[`project-${globalIndex}-startDate`]}\n"], ["                          error={errors[`project-${globalIndex}-endDate`]}\n", "                          // @ts-expect-error TS2322 MonthYearPicker has no error prop; pre-existing, moved as-is (AB#3499)\n                          error={errors[`project-${globalIndex}-endDate`]}\n"]],
  [`${RB}creation/_components/editor/sections/Skills.tsx`]: [["  const allCustomCategories: CustomCategory[] = (categorizedSkills as any).custom_categories || [];\n", "  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- pre-existing, moved as-is (AB#3499)\n  const allCustomCategories: CustomCategory[] = (categorizedSkills as any).custom_categories || [];\n"], ["  const hiddenPredefined: string[] = (categorizedSkills as any).hidden_predefined_categories || [];\n", "  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- pre-existing, moved as-is (AB#3499)\n  const hiddenPredefined: string[] = (categorizedSkills as any).hidden_predefined_categories || [];\n"]],
  [`${RB}creation/_components/editor/sections/WorkExperience.tsx`]: [["                              <div className=\"mt-1 italic\">e.g. \"Led a team of 8 engineers", "                              {/* eslint-disable-next-line react/no-unescaped-entities -- pre-existing, moved as-is (AB#3499) */}\n                              <div className=\"mt-1 italic\">e.g. \"Led a team of 8 engineers"]],
};

// path strings (literal, relative or segmented) in tests that read files from disk (readdirSync/readFileSync guards). A folder that now holds only
// re-export bridges must not be the only thing such a test scans: it must also scan the moved folder, or the guard passes vacuously
// (ai-review P1 on #550: suggestionBullet.test.ts scanned the bridge-only old sections folder).
const MOVED_PREFIXES: Array<[string, string]> = [
  ["src/app/(resume)/builder/", "src/modules/candidate-features/resume-builder/"],
  ["src/app/(resume)/templates/", "src/modules/candidate-features/resume-builder/templates/"],
  ["src/app/browse-templates/", "src/modules/candidate-features/resume-builder/browse-templates/"],
];
// quoted path literals: 'src/app/...', 'app/...' (resolved under src/) and './' / '../' paths into app/ (resolved against the test file)
const PATH_LITERAL = /['"`]((?:\.{1,2}\/)*(?:src\/)?app\/[^'"`$\n]+)['"`]/g;
// a segmented path (path.join(..., "app", "(resume)", ...)) to a moved area cannot be resolved statically: flag it unless the file also
// names the moved module folder
const TEMPLATE_PREFIX = /`((?:\.{1,2}\/)*(?:src\/)?app\/[^`$\n]*)\$\{/g;
const SEGMENTED_MOVED = /['"`]\(resume\)['"`]|['"`]browse-templates['"`]/;
const FS_READ = /\b(readFileSync|readdirSync|readFile|readdir|existsSync|statSync|globSync|glob)\s*\(/;
const isBridge = (p: string) => readFileSync(join(process.cwd(), p), "utf8").includes("@refactor-bridge");
// a file develop2 added to the bridge-only sections folder after the move, left at its develop2 path by the 2026-11-23 sync (AB#3593):
// the other 29 files there are still bridges, so a scan of that folder alone still misses the moved editors - count it like a bridge here
const LEFT_BY_SYNC = new Set(["src/app/(resume)/builder/creation/_components/editor/sections/SummaryDetailsModal.tsx"]);
const toRepoPath = (testFile: string, lit: string) => {
  if (lit.startsWith("src/")) return lit;
  if (lit.startsWith("app/")) return `src/${lit}`;
  return normalize(join(dirname(testFile), lit)).replace(/\\/g, "/");
};
// problems for one test file: bridge-only folders scanned without their moved counterpart, bridge files read by path, and segmented
// fs paths into a moved area without any reference to the moved folder. Known limit: a fully segmented path.join scan only needs some
// quoted resume-builder module path, not the exact counterpart (no such test exists; bridge-verification tests under refactor/ are excluded)
// comments are stripped first, and the moved counterpart must appear as a quoted path literal (an import specifier is '@/modules/...',
// so it does not count). Deliberately defeating the guard (an unused constant) is out of scope; accidental vacuity is what it catches.
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:'"`\\])\/\/.*$/gm, "$1");
const pathScanProblems = (rawText: string, testFile = "src/tests/unit/x.test.ts"): string[] => {
  const text = stripComments(rawText);
  const quoted = (p: string) => ["'", '"', "`"].some((q) => text.includes(`${q}${p}${q}`) || text.includes(`${q}${p}/`));
  const problems: string[] = [];
  // contiguous literals, plus the static folder prefix of interpolated template paths (`src/app/x/${leaf}` -> src/app/x)
  const literals = [...text.matchAll(PATH_LITERAL)].map((m) => m[1]);
  for (const m of text.matchAll(TEMPLATE_PREFIX)) literals.push(m[1].replace(/[^/]*$/, ""));
  for (const lit of literals) {
    const p = toRepoPath(testFile, lit).replace(/\/+$/, "");
    if (!p.startsWith("src/app/")) continue;
    const abs = join(process.cwd(), p);
    if (!existsSync(abs)) continue;
    if (statSync(abs).isDirectory()) {
      const code = readdirSync(abs).filter((f) => /\.(tsx?|jsx?)$/.test(f)).map((f) => `${p}/${f}`);
      if (code.length === 0 || !code.every((c) => isBridge(c) || LEFT_BY_SYNC.has(c))) continue;
      const mapped = MOVED_PREFIXES.find(([o]) => `${p}/`.startsWith(o));
      const counterpart = mapped ? `${mapped[1]}${`${p}/`.slice(mapped[0].length)}`.replace(/\/+$/, "") : null;
      if (counterpart ? !quoted(counterpart) : !/['"`]src\/modules\//.test(text)) problems.push(`bridge-only folder ${p}`);
    } else if (/\.(tsx?|jsx?)$/.test(p) && isBridge(p)) {
      problems.push(`bridge file ${p}`);
    }
  }
  if (FS_READ.test(text) && SEGMENTED_MOVED.test(text) && !/['"`](src\/modules\/)?candidate-features\/resume-builder/.test(text)) {
    problems.push("segmented fs path into a moved resume-builder area");
  }
  return problems;
};

const gitFiles = (...args: string[]) =>
  execFileSync("git", ["grep", "-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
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

// resume-builder front door names at base 734b69b1 (this PR changes only its header comment)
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
  "app/(resume)/builder/creation/_components/editor/sections/Achievements.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Awards.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/CertificatesAndClearances.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Certifications.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/ConferencePresentations.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/EditorialActivities.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Education.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Hobbies.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Interests.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Internships.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Languages.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Licenses.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/MaritimeCertifications.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Patents.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/PersonalInfo.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/PortsExperience.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/ProfessionalSummary.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Projects.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Publications.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/References.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/ResearchGrants.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/SeaServiceRecord.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/ServiceRecord.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Skills.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/VesselsOperated.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/Volunteering.tsx",
  "app/(resume)/builder/creation/_components/editor/sections/WorkExperience.tsx",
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

describe("resume-builder part 4 bridges: the 29 section editors (AB#3499)", () => {
  it("covers all 29 moved files", () => {
    expect(ITEMS).toHaveLength(29);
  });

  // the runtime name lists above were taken from the TypeScript checker at base 734b69b1; this pins them to the base tree itself
  // (the moved leaves must stay byte-identical to their base blobs in this PR, so a removal from both leaf and bridge cannot pass)
  it.each(ITEMS)("%s: the moved leaf is byte-identical to the file at base 734b69b1 (develop2 269cc04a + toOldAlias for SYNCED)", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["rev-parse", `${SYNCED.has(oldPath) ? SYNC_D2 : "734b69b1"}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      // base commit not in this clone (shallow CI checkout): the name lists above still pin the exports; say so instead of a silent pass
      console.warn(`resumeBuilderPart4Bridges: base 734b69b1 not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    if (FIXES[leaf] || SYNCED.has(oldPath)) {
      let expected = execFileSync("git", ["show", `${SYNCED.has(oldPath) ? SYNC_D2 : "734b69b1"}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" });
      if (SYNCED.has(oldPath)) expected = toOldAlias(oldPath, expected);
      for (const [before, after] of FIXES[leaf] ?? []) {
        expect(expected.split(before).length - 1, `${leaf}: ${before}`).toBe(1);
        expected = expected.replace(before, after);
      }
      expect(undoAB3663(leaf, read(`modules/${leaf}`))).toBe(expected);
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

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...undoAB3663(leaf, read(`modules/${leaf}`)).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("every type/comment-only fix only adds comments or an `as unknown` cast (no emitted JS change)", () => {
    for (const pairs of Object.values(FIXES)) {
      for (const [before, after] of pairs) {
        const added = after.replace(before, "");
        const isCast = before.includes("(entry as Record<string, unknown>)") && after === before.replace("as Record", "as unknown as Record");
        const isComment = added.endsWith("\n") && /^\s*(\/\/ (@ts-expect-error|eslint-disable-next-line) |\{\/\* eslint-disable-next-line )/.test(added)
          && after.endsWith(before) && added.includes("pre-existing, moved as-is (AB#3499)");
        expect(isCast || isComment, after).toBe(true);
      }
    }
    expect(Object.values(FIXES).flat()).toHaveLength(17);
  });

  it("the resume-builder front door publishes the same names and none of the moved files", () => {
    expect(names(resumeBuilder as Mod)).toEqual(DOOR_NAMES);
    const movedValues = new Set(ITEMS.flatMap(([, , , , , newMod, expected]) => expected.map((k) => newMod[k])));
    for (const v of Object.values(resumeBuilder as Mod)) {
      if (typeof v === "function" || (typeof v === "object" && v !== null)) expect(movedValues.has(v)).toBe(false);
    }
    expect(read(`modules/${RB}index.ts`)).not.toMatch(/['"]\.\/(start|creation\/_(hooks|context|components)|templates\/_utils\/educationScoreCell)/);
  });

  it("no test mocks an old path the moved sections bypass; the 11 repointed tests (+ 13 synced develop2 tests) mock the leaves", () => {
    for (const p of BYPASSED) expect(mockers(`${C}${p}`), p).toEqual([]);
    for (const f of [...REPOINTED_TESTS, ...SYNC_REPOINTED_TESTS]) {
      const txt = readFileSync(join(process.cwd(), f), "utf8");
      expect(txt, f).toMatch(new RegExp(`vi\\.mock\\(\\s*['"]@/modules/${esc(RB)}creation/`));
    }
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = `${C}_hooks/useValidation`;
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.ts')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/${RB}creation/_hooks/useValidation")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    // the scan finds real mocks (ResumeContext is mocked by many tests, at its leaf since part 6 AB#3665)
    expect(mockers(`@/modules/${RB}creation/_context/ResumeContext`)).toContain("src/tests/unit/features/resume-builder-enhancer/JobMatchTab.test.tsx");
  });

  it("no test scans a bridge-only folder (or reads a bridge file) by path without the moved counterpart", () => {
    const tests = gitFilesOrNone("-E", "app/|\\(resume\\)|browse-templates", "--", "src", "tests", "e2e")
      .filter((f) => /\.(test|spec)\.(ts|tsx|js|mjs)$/.test(f) && !f.includes("/tests/unit/refactor/"));
    expect(tests.length).toBeGreaterThan(50);
    const bad = tests.flatMap((f) => pathScanProblems(readFileSync(join(process.cwd(), f), "utf8"), f).map((x) => `${f}: ${x}`));
    expect(bad).toEqual([]);
    // self-check: the pre-fix suggestionBullet guard (old folder only) is caught; scanning both folders passes
    const OLD = "src/app/(resume)/builder/creation/_components/editor/sections";
    expect(pathScanProblems(`const dir = '${OLD}';`)).toEqual([`bridge-only folder ${OLD}`]);
    expect(pathScanProblems(`['src/modules/candidate-features/resume-builder/creation/_components/editor/sections', '${OLD}']`)).toEqual([]);
    // relative and src-less literals resolve too; segmented fs paths into a moved area are flagged
    expect(pathScanProblems(`readdirSync('../../../../app/(resume)/builder/creation/_components/editor/sections')`,
      "src/tests/unit/features/resume/x.test.ts")).toEqual([`bridge-only folder ${OLD}`]);
    expect(pathScanProblems(`readdirSync('app/(resume)/builder/creation/_components/editor/sections')`)).toEqual([`bridge-only folder ${OLD}`]);
    // the folder prefix of an interpolated template path is checked too
    expect(pathScanProblems("readFileSync(`" + OLD + "/${leaf}.tsx`)")).toEqual([`bridge-only folder ${OLD}`]);
    // a counterpart named only in a comment does not count
    const NEW = "src/modules/candidate-features/resume-builder/creation/_components/editor/sections";
    expect(pathScanProblems(`// also see ${NEW}\nconst dir = '${OLD}';`)).toEqual([`bridge-only folder ${OLD}`]);
    expect(pathScanProblems(`/* ${NEW} */ const dir = '${OLD}';`)).toEqual([`bridge-only folder ${OLD}`]);
    expect(pathScanProblems(`readdirSync(path.join(process.cwd(), "src", "app", "(resume)", "builder"))`))
      .toEqual(["segmented fs path into a moved resume-builder area"]);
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
