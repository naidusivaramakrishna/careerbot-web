/**
 * AB#3829 (finish pass 5 for candidate-features/resume-builder, 2026-11-26; owner lifted the login/session/API-client hold the same day): the
 * exact import lines this pass rewrote inside resume-builder, as [file under src/modules/candidate-features/resume-builder, line before, line
 * after]. One specifier per line changed, nothing else on the line: the old-path bridges @/api/resumeApi, @/api/userApi and @/lib/http -> the
 * existing one-leaf split doors of the modules that hold the leaves (resume-core/doors/resumeApi, profile/doors/userApi, foundation/http/doors/http);
 * one inline type reference (ScoreTab: import("@/api/resumeApi").ResumeResponse) and one dynamic import (ResumeContext:
 * await import("@/api/resumeApi") of getDefaultTemplate) the same way; and ResumeTableRow's type import of the Next route file
 * src/app/(resume)/builder/start/page.tsx -> start/startPageTypes.ts, where this pass moved the route's two interfaces (Resume, StartResume).
 * One list for the rewire guard (finishResumeBuilderRewire5.test.ts) and for the move / rewire guards that pin each leaf to an older blob:
 * undoAB3804 puts these lines back first, so undoAB3797, undoAB3717 and undoAB3663 (resumeBuilderPart*Bridges, finishResumeBuilderRewire2-4)
 * see the text from before this pass.
 * Not a test file (no .test suffix). Delete together with the bridges in Stage 5.
 * AB#3850 (develop2 sync 1126b, after this pass): a leaf that sync changed is checked and put back to its pre-sync text first (syncAB3850.ts).
 */
import { undoSyncAB3850 } from "./syncAB3850";

const RB = "candidate-features/resume-builder/";

const RESUME_API = "@/modules/candidate-features/resume-core/doors/resumeApi";
const USER_API = "@/modules/candidate-features/profile/doors/userApi";
const HTTP = "@/modules/foundation/http/doors/http";
const START_PAGE = "../startPageTypes";
// the line after = the line before with its one quoted old specifier replaced by `spec` (same quote character)
const OLD = /(["'])(@\/api\/resumeApi|@\/api\/userApi|@\/lib\/http|@\/app\/\(resume\)\/builder\/start\/page)\1/;
const row = (file: string, before: string, spec: string): readonly [string, string, string] => {
  const m = before.match(OLD);
  if (!m || before.split(m[0]).length !== 2) throw new Error(`AB#3829: ${file}: expected one quoted old specifier in ${before}`);
  return [file, before, before.replace(m[0], `${m[1]}${spec}${m[1]}`)] as const;
};

export const AB3829_REWIRES: ReadonlyArray<readonly [string, string, string]> = [
  row("creation/_components/PreviewPanel.tsx",
    "import { downloadResume } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/ResumeRegionSelect.tsx",
    "import { updateResume } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/EditorTab.tsx",
    "import { updateResume, getAllResumes, autoSaveResume, transformCustomSectionsForBackend } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/SectionItem.tsx",
    "import { deleteResumeSection } from \"@/api/resumeApi\"; // \u2705 Import the delete API", RESUME_API),
  row("creation/_components/editor/sections/Achievements.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Awards.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/CertificatesAndClearances.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Certifications.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/ConferencePresentations.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/EditorialActivities.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Education.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Hobbies.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Interests.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Internships.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Languages.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Licenses.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/MaritimeCertifications.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Patents.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/PortsExperience.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Projects.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Publications.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/References.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/ResearchGrants.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/SeaServiceRecord.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/ServiceRecord.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Skills.tsx",
    "import { addSkillToCategory, deleteSkillCategory, deleteSkillById, renameSkillCategory } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/VesselsOperated.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/Volunteering.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/editor/sections/WorkExperience.tsx",
    "import { deleteResumeSectionItem } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/score/AiImprovements.tsx",
    "} from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/score/ScoreTab.tsx",
    "  const previewScore  = useResumeScorePreview(resumeData as unknown as import(\"@/api/resumeApi\").ResumeResponse);", RESUME_API),
  row("creation/_components/score/ScoreTab.tsx",
    "import { triggerScoreCalculation, getBuilderScore } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_components/templates/TemplatesTab.tsx",
    "import { getProfile } from \"@/api/userApi\";", USER_API),
  row("creation/_components/templates/TemplatesTab.tsx",
    "import { getTemplatesByCategory, applyTemplateToResume, getTemplateCategories, getTemplateById, TemplateResponse } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_context/ResumeContext.tsx",
    "              const { getDefaultTemplate } = await import(\"@/api/resumeApi\");", RESUME_API),
  row("creation/_context/ResumeContext.tsx",
    "import { getResumeById } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_context/ResumeContext.tsx",
    "import { httpClient } from \"@/lib/http\";", HTTP),
  row("creation/_hooks/useBuilderScoreSuggestions.ts",
    "import { getBuilderScoreSuggestions, type BuilderScoreSuggestionsResponse } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_hooks/useResumeScorePreview.ts",
    "import type { ResumeResponse } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_lib/computePreviewScore.ts",
    "import type { ResumeResponse } from \"@/api/resumeApi\";", RESUME_API),
  row("creation/_lib/normalizeResumeData.ts",
    "import type { ResumeResponse } from \"@/api/resumeApi\";", RESUME_API),
  row("start/_components/EmptyState.tsx",
    "import { createResumeWithAuth, getAllResumesUnified } from \"@/api/resumeApi\";", RESUME_API),
  row("start/_components/ResumeTableRow.tsx",
    "import type { Resume } from \"@/app/(resume)/builder/start/page\";", START_PAGE),
  row("start/_components/ResumeThumbnail.tsx",
    "import { getResumePreviewImage } from \"@/api/resumeApi\";", RESUME_API),
  row("start/_components/resumeCompletion.ts",
    "import type { ResumeResponse } from \"@/api/resumeApi\";", RESUME_API),
  row("templates/_components/DomainTemplatesModal.tsx",
    "import { getProfile } from '@/api/userApi';", USER_API),
  row("templates/_components/DomainTemplatesModal.tsx",
    "import { type TemplateResponse, getAllResumes, createResumeWithAuth, applyTemplateToResume, applyCatalogueToResume } from '@/api/resumeApi';", RESUME_API),
  row("templates/_utils/activeTemplateDomain.ts",
    "import { getProfile } from '@/api/userApi';", USER_API),
  row("templates/_utils/cataloguePersister.ts",
    "import { applyCatalogueToResume, applyCatalogueToEnhancedResume } from '@/api/resumeApi';", RESUME_API),
];

/** The leaves (paths under src/modules) AB#3829 rewired. */
export const AB3829_LEAVES: ReadonlySet<string> = new Set(AB3829_REWIRES.map(([f]) => RB + f));

/**
 * `text` (a leaf under src/modules, as read from disk) with every AB#3829 line put back to its line before the rewire. Each rewired line
 * must be a whole line of the text, exactly once (otherwise this throws, so the calling guard fails); a leaf AB#3829 did not touch comes back unchanged.
 */
export const undoAB3829 = (leaf: string, text: string): string => {
  const lines = undoSyncAB3850(leaf, text).split("\n");
  for (const [f, before, after] of AB3829_REWIRES) {
    if (RB + f !== leaf) continue;
    // whole lines only (a CRLF line keeps its \r): a rewired line must be one line of the file, exactly once
    const at = lines.flatMap((l, i) => (l.replace(/\r$/, "") === after ? [i] : []));
    if (at.length !== 1) throw new Error(`AB#3829: ${leaf} must contain the rewired line exactly once (found ${at.length}): ${after}`);
    lines[at[0]] = lines[at[0]].endsWith("\r") ? `${before}\r` : before;
  }
  return lines.join("\n");
};
