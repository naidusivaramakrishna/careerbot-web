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

/** True when the applied career-level template is a Fresher one (same name rule as ResumeContext). */
export const isFresherSelected = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const userEmail = localStorage.getItem('userEmail');
    const levelsRaw = localStorage.getItem(userEmail ? `careerLevelTemplates_${userEmail}` : 'careerLevelTemplates');
    const appliedId = localStorage.getItem(userEmail ? `selectedTemplateId_${userEmail}` : 'selectedTemplateId');
    if (!levelsRaw || !appliedId) return false;
    const levels = JSON.parse(levelsRaw) as Array<{ id: string; name: string }>;
    const applied = levels.find((t) => String(t.id) === String(appliedId));
    return !!applied?.name && applied.name.toLowerCase().includes('fresher');
  } catch {
    return false;
  }
};

/** Drops level-only section names unless the applied template is a Fresher one. */
export const filterLevelOnlySectionNames = (names: string[]): string[] =>
  isFresherSelected() ? names : names.filter((name) => !LEVEL_ONLY_SECTIONS.has(name));
