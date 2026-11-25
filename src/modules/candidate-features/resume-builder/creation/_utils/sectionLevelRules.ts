import { detectCareerLevel } from "@/utils/careerLevelDetection";
import { DEFAULT_RESUME_REGION, type ResumeRegion } from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import { CORPORATE_DOMAINS } from "@/app/(resume)/templates/_utils/corporateDomains";
import type { AppliedCareerTemplate } from "@/app/(resume)/templates/_utils/activeTemplateDomain";

/**
 * Sections that only freshers get. Other career levels can still add them by hand.
 * Used by the sidebar, the preview, and the download payload so all three agree.
 */
export const LEVEL_ONLY_SECTIONS = new Set<string>(["Internships"]);

/**
 * Sections that appear in the editor only when the selected template includes them.
 * They are never offered under "Add New Sections" and never appended to the main list.
 */
export const TEMPLATE_ONLY_SECTIONS = new Set<string>([
  "Vessels Operated",
  "Ports Experience",
  "Service Record",
  "Sea Service Record",
  "Maritime Certifications",
  "Research Grants",
  "Editorial Activities",
  "Conference Presentations",
  "Licenses and Credentials",
  "Certificates and Clearances",
  "Bar Admissions and Licenses",
]);

/** Name of the applied career-level template, lowercased, or '' when none is applied. */
const appliedTemplateName = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    const userEmail = localStorage.getItem('userEmail');
    const levelsRaw = localStorage.getItem(userEmail ? `careerLevelTemplates_${userEmail}` : 'careerLevelTemplates');
    const appliedId = localStorage.getItem(userEmail ? `selectedTemplateId_${userEmail}` : 'selectedTemplateId');
    if (!levelsRaw || !appliedId) return '';
    const levels = JSON.parse(levelsRaw) as Array<{ id: string; name: string }>;
    const applied = levels.find((t) => String(t.id) === String(appliedId));
    return (applied?.name || '').toLowerCase();
  } catch {
    return '';
  }
};

/** True when the applied career-level template is a Fresher one (same name rule as ResumeContext). */
export const isFresherSelected = (): boolean => appliedTemplateName().includes('fresher');

/** Drops level-only section names unless the applied template is a Fresher one. */
export const filterLevelOnlySectionNames = (names: string[]): string[] =>
  isFresherSelected() ? names : names.filter((name) => !LEVEL_ONLY_SECTIONS.has(name));

/**
 * The section order the preview and the download use: the editor's main list when it is published,
 * otherwise the saved order. Level-only sections are dropped for non-fresher roles.
 */
export const previewSectionOrder = (
  editorMainSections: string[] | null | undefined,
  savedOrder: string[] | null | undefined,
): string[] => filterLevelOnlySectionNames(editorMainSections ?? savedOrder ?? []);

// ── Section titles in the editor ───────────────────────────────────────────
// The preview renders the applied career-level template. Its career level comes from the template
// name (PreviewPanel.getCareerLevel) and its domain from domain_family (PreviewPanel.getTemplateByDomain).
// The editor uses the same two inputs, so its labels match what the preview prints.

/** Career level and domain the preview renders for the applied template. */
export interface SectionTitleContext {
  careerLevel: string;
  domainFamily: string;
  region: ResumeRegion;
}

/** Same level rule as PreviewPanel.getCareerLevel: the detected level, else Mid-Level. */
export const careerLevelOfTemplate = (templateName?: string): string => {
  const name = (templateName || '').toLowerCase();
  if (!name) return 'Mid-Level';
  const detected = detectCareerLevel(name);
  if (detected) return detected;
  if (name.includes('early') && name.includes('career')) return 'Early Career';
  return 'Mid-Level';
};

/**
 * Builds the title context from the applied career-level template (as returned by getAppliedCareerTemplate),
 * the same way PreviewPanel does. With no applied template the preview uses software_engineering at Mid-Level.
 */
export const resolveSectionTitleContext = (
  applied: AppliedCareerTemplate | null,
  region?: ResumeRegion | null,
): SectionTitleContext => ({
  careerLevel: careerLevelOfTemplate(applied?.name),
  domainFamily: applied?.domain_family || 'software_engineering',
  region: region ?? DEFAULT_RESUME_REGION,
});

const SENIOR_AND_ABOVE = ['Senior-Level', 'Lead', 'Architect', 'Manager', 'Director', 'Vice President'];
const EXECUTIVE_SUMMARY_LEVELS = ['Architect', 'Manager', 'Director', 'Vice President'];

/**
 * Domain-specific titles, matching the template the builder renders for each domain
 * (PreviewPanel.getTemplateByDomain): legal uses Template4, government_standard uses Template3,
 * every other domain uses Template2. Template1 is not rendered in the builder.
 * Keyed by the internal section name, then by domain family.
 */
const DOMAIN_SECTION_TITLES: Record<string, Record<string, string>> = {
  'Projects': { core_engineering: 'Key Projects' },
  'Work Experience': { education: 'Teaching Experience' },
  'Publications': {
    education: 'Publications and Research',
    cybersecurity: 'Publications and Conferences',
    legal: 'Publications / Speaking',
  },
  'Certifications': { government_standard: 'Certifications and Training' },
  'Achievements': { sales_business_development: 'Key Achievements' },
};

/**
 * Title shown for a section in the editor list. The internal section name stays the same,
 * so only the label changes, matching the rendered preview template:
 * - UK region: "Professional Summary" shows as "Personal Statement".
 * - Fresher: "Professional Summary" shows as "Objective".
 * - Architect, Manager, Director, Vice President: "Professional Summary" shows as "Executive Summary".
 * - Senior-Level and above in corporate domains: "Skills" shows as "Core Competencies",
 *   unless the resume already has its own "Core Competencies" section (listedNames).
 * - Legal: "Skills" shows as "Skills and Tools".
 * - Domain-specific titles (e.g. "Key Projects", "Teaching Experience") follow the domain.
 * A title is never applied if another listed section already has that name.
 */
export const getSectionDisplayName = (
  name: string,
  context: SectionTitleContext,
  listedNames: string[] = [],
): string => {
  const { careerLevel, domainFamily, region } = context;
  let title = name;

  if (name === 'Professional Summary') {
    if (region === 'uk') title = 'Personal Statement';
    else if (careerLevel === 'Fresher') title = 'Objective';
    else if (EXECUTIVE_SUMMARY_LEVELS.includes(careerLevel)) title = 'Executive Summary';
  } else if (name === 'Skills') {
    const hasOwnCoreSection = listedNames.includes('Core Competencies');
    if (SENIOR_AND_ABOVE.includes(careerLevel) && CORPORATE_DOMAINS.includes(domainFamily) && !hasOwnCoreSection) {
      title = 'Core Competencies';
    } else if (domainFamily === 'legal') {
      // Template4 labels the skills block this way for every level it does not override.
      title = 'Skills and Tools';
    }
  } else {
    title = DOMAIN_SECTION_TITLES[name]?.[domainFamily] ?? name;
  }

  // Keep the original name if the renamed title would clash with a section already listed.
  if (title !== name && listedNames.includes(title)) return name;
  return title;
};
