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

/**
 * Career level of the applied template, as the preview templates read it.
 * Whole-word matches, so "Leadership" in "Product Engineering Leadership - Fresher" is not "lead".
 */
const appliedCareerLevel = (): string => {
  const name = appliedTemplateName();
  if (/\bfresher\b/.test(name)) return 'fresher';
  if (/\barchitect\b/.test(name)) return 'architect';
  if (/\bmanager\b/.test(name)) return 'manager';
  if (/\bdirector\b/.test(name)) return 'director';
  if (/\bvice president\b/.test(name)) return 'vp';
  if (/\blead\b/.test(name)) return 'lead';
  if (/\bsenior\b/.test(name)) return 'senior';
  return '';
};

/** Domain family of the resume, from the same storage key the templates tab writes. */
const appliedDomainFamily = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    const userEmail = localStorage.getItem('userEmail');
    return (localStorage.getItem(userEmail ? `domainFamily_${userEmail}` : 'domainFamily') || '').toLowerCase();
  } catch {
    return '';
  }
};

// Same corporate-domain list the preview templates use for the Core Competencies heading.
const CORPORATE_DOMAINS = ['software_engineering', 'cybersecurity', 'finance', 'sales_business_development', 'core_engineering', 'electronics_and_vlsi', 'customer_support_service', 'product_engineering_leadership', 'marketing_creative', 'operations_management', 'human_resources', 'logistics_warehouse_operations'];

const SENIOR_AND_ABOVE = ['senior', 'lead', 'architect', 'manager', 'director', 'vp'];
const EXECUTIVE_SUMMARY_LEVELS = ['architect', 'manager', 'director', 'vp'];

/**
 * Domain-specific titles, matching the template the builder actually renders for each domain
 * (PreviewPanel getTemplateByDomain): legal uses Template4, government_standard uses Template3,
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
 * so only the label changes, matching the preview templates:
 * - Fresher: "Professional Summary" shows as "Objective".
 * - Architect, Manager, Director, VP: "Professional Summary" shows as "Executive Summary".
 * - Senior-Level and above in corporate domains: "Skills" shows as "Core Competencies",
 *   unless the resume already has its own "Core Competencies" section (listedNames).
 * - Domain-specific titles (e.g. "Key Projects", "Teaching Experience") follow the domain.
 * A title is never applied if another listed section already has that name.
 */
export const getSectionDisplayName = (name: string, listedNames: string[] = []): string => {
  const level = appliedCareerLevel();
  const domain = appliedDomainFamily();
  let title = name;

  if (name === 'Professional Summary') {
    if (level === 'fresher') title = 'Objective';
    else if (EXECUTIVE_SUMMARY_LEVELS.includes(level)) title = 'Executive Summary';
  } else if (name === 'Skills') {
    const hasOwnCoreSection = listedNames.includes('Core Competencies');
    if (SENIOR_AND_ABOVE.includes(level) && CORPORATE_DOMAINS.includes(domain) && !hasOwnCoreSection) {
      title = 'Core Competencies';
    } else if (domain === 'legal') {
      // Template4 labels the skills block this way for every level it does not override.
      title = 'Skills and Tools';
    }
  } else {
    title = DOMAIN_SECTION_TITLES[name]?.[domain] ?? name;
  }

  // Keep the original name if the renamed title would clash with a section already listed.
  if (title !== name && listedNames.includes(title)) return name;
  return title;
};

/** Drops level-only section names unless the applied template is a Fresher one. */
export const filterLevelOnlySectionNames = (names: string[]): string[] =>
  isFresherSelected() ? names : names.filter((name) => !LEVEL_ONLY_SECTIONS.has(name));
