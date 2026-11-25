import type { SectionTitles } from "../_lib/sectionTitleStorage";
import { SECTION_STATE_KEYS } from "./sectionPayloadKeys";

/**
 * The heading each preview template draws for a section, and the editor section it belongs to. A user who renamed the
 * section ("Rename" in the section's menu) sees the new name as the heading in the preview templates. Only the preview
 * uses the names here: sending them with the download (the section_titles option of the export) is part 2's change
 * (feature/resume-builder-section-menu), and the downloaded file prints them once careerbot-api's export reads that
 * option (careerbot-api #898). The templates draw their headings in capitals, so a new name is drawn in capitals too.
 */
export const HEADING_TO_SECTION: Record<string, string> = {
  SUMMARY: "Professional Summary",
  "PROFESSIONAL SUMMARY": "Professional Summary",
  EXPERIENCE: "Work Experience",
  "WORK EXPERIENCE": "Work Experience",
  "PROFESSIONAL EXPERIENCE": "Work Experience",
  EDUCATION: "Education",
  PROJECTS: "Projects",
  SKILLS: "Skills",
  "TECHNICAL SKILLS": "Skills",
  INTERNSHIPS: "Internships",
  CERTIFICATIONS: "Certifications",
  ACHIEVEMENTS: "Achievements",
  AWARDS: "Awards",
  VOLUNTEERING: "Volunteering",
  HOBBIES: "Hobbies",
  INTERESTS: "Interests",
  LANGUAGES: "Languages",
  PUBLICATIONS: "Publications",
  PATENTS: "Patents",
  REFERENCES: "References",
  DECLARATION: "Declaration",
  "PERSONAL DETAILS": "Personal Info",
  "VESSELS OPERATED": "Vessels Operated",
  "SEA SERVICE RECORD": "Sea Service Record",
  "PORTS EXPERIENCE": "Ports Experience",
  "MARITIME CERTIFICATIONS": "Maritime Certifications",
  "RESEARCH GRANTS": "Research Grants",
  "EDITORIAL ACTIVITIES": "Editorial Activities",
  "CONFERENCE PRESENTATIONS": "Conference Presentations",
};

/**
 * The name the user gave section `name`, if any. Only the map's own entries count, so a section the user called
 * "constructor" or "toString" does not pick up a member every object inherits; a blank name is no name.
 */
export const sectionTitleOf = (titles: SectionTitles | undefined, name: string): string | undefined => {
  if (!titles || !Object.prototype.hasOwnProperty.call(titles, name)) return undefined;
  const title: unknown = titles[name];
  return typeof title === "string" && title.trim() ? title : undefined;
};

/**
 * The editor's standard sections (the names EditorTab's SECTION_KEY_MAP knows). Names are the key of the map, and an
 * older resume can hold a section the user created under one of these names; the editor treats the name as the standard
 * section's (EditorTab, isCustomSectionName), so a rename saved under it belongs to the standard section only.
 */
const STANDARD_SECTION_NAMES = new Set([
  "Personal Info", "Professional Summary", "Skills", "Declaration", ...Object.keys(SECTION_STATE_KEYS),
]);

/** `heading` (a template's own default, in capitals), or the user's name for that section. */
export const headingFor = (heading: string, titles?: SectionTitles): string => {
  const section = HEADING_TO_SECTION[heading.trim().toUpperCase()];
  const custom = section ? sectionTitleOf(titles, section) : undefined;
  return custom ? custom.toUpperCase() : heading;
};

/**
 * The heading of a section the user created: its own name, or the name the user gave it since. One created under a
 * standard section's name keeps its own name: the standard section owns a rename saved under that name.
 */
export const customHeading = (sectionName: string, titles?: SectionTitles): string =>
  ((STANDARD_SECTION_NAMES.has(sectionName) ? undefined : sectionTitleOf(titles, sectionName)) ?? sectionName).toUpperCase();
