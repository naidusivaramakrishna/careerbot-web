import type { SectionTitles } from "../_lib/sectionTitleStorage";

/**
 * The heading each preview template draws for a section, and the editor section it belongs to. A user who renamed the
 * section ("Rename" in the section's menu) sees the new name as the heading in the preview; the download prints the same
 * (the section_titles option of the export). The templates draw their headings in capitals, so a new name is drawn in
 * capitals too, as the export does.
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

/** `heading` (a template's own default, in capitals), or the user's name for that section. */
export const headingFor = (heading: string, titles?: SectionTitles): string => {
  const section = HEADING_TO_SECTION[heading.trim().toUpperCase()];
  const custom = section ? titles?.[section] : undefined;
  return custom ? custom.toUpperCase() : heading;
};

/** The heading of a section the user created: its own name, or the name the user gave it since. */
export const customHeading = (sectionName: string, titles?: SectionTitles): string =>
  (titles?.[sectionName] || sectionName).toUpperCase();
