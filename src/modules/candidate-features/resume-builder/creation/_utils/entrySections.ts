/**
 * Every list section as the editor shows it: where it is kept and saved, what its buttons are called, and, for a
 * section with bullet points the AI can write, what the AI is told about an entry.
 */
import type { AIContentType } from "@/modules/candidate-features/resume-core/doors/suggestionGenerationApi";
import type { BulletSubject } from "../_lib/bulletPrompt";
import { ENTRY_SHAPES, headingOf, type EntryShape } from "./entryFields";
import { SECTION_STATE_KEYS } from "./sectionPayloadKeys";
import type { ListedEntry } from "./workEntries";

export interface EntryAI {
  type: AIContentType;
  /** What the AI needs before it can write for this entry, as a message; null when it has it. */
  needs: (entry: ListedEntry) => string | null;
  about: (entry: ListedEntry) => BulletSubject;
}

export interface EntrySection {
  section: string;
  /** The list in the resume. */
  key: string;
  /** The list's name in the API: the PATCH body and the delete route. */
  apiName: string;
  /** One entry, in messages. */
  noun: string;
  addLabel: string;
  shape: EntryShape;
  /** The longest description the API accepts. */
  maxDescription?: number;
  ai?: EntryAI;
  /** What an entry's buttons and boxes are called after. */
  nameOf: (entry: ListedEntry, position: number) => string;
}

const value = (entry: ListedEntry, prop: string): string => {
  const found = (entry as unknown as Record<string, unknown>)[prop];
  return typeof found === "string" ? found.trim() : "";
};

/** A job or an internship: the AI writes for a role at a company. */
const positionAI = (noun: string): EntryAI => ({
  type: "experience",
  needs: (entry) => (value(entry, "company") && value(entry, "role") ? null : `Add the company and the role of this ${noun} first.`),
  about: (entry) => ({ role: value(entry, "role"), company: value(entry, "company") }),
});

/** An entry the AI writes about from its name and a few of its fields. */
const topicAI = (noun: string, required: [string, string], others: Array<[string, string]> = []): EntryAI => ({
  type: "experience",
  needs: (entry) => (value(entry, required[0]) ? null : `Add the ${required[1].toLowerCase()} of this ${noun} first.`),
  about: (entry) => ({
    noun,
    topic: [[required[1], value(entry, required[0])], ...others.map(([prop, label]): [string, string] => [label, value(entry, prop)])],
  }),
});

type Settings = Pick<EntrySection, "apiName" | "noun" | "addLabel"> & Partial<Pick<EntrySection, "maxDescription" | "ai" | "nameOf">>;

const SETTINGS: Record<string, Settings> = {
  "Education": { apiName: "education", noun: "education", addLabel: "Add Education" },
  "Work Experience": {
    apiName: "work_experience", noun: "work experience", addLabel: "Add Work Experience", maxDescription: 2000, ai: positionAI("job"),
  },
  "Internships": { apiName: "internships", noun: "internship", addLabel: "Add Internship", maxDescription: 2000, ai: positionAI("internship") },
  "Projects": {
    apiName: "projects", noun: "project", addLabel: "Add Project", maxDescription: 2000,
    ai: {
      type: "project",
      needs: (entry) => (value(entry, "title") ? null : "Add the title of this project first."),
      about: (entry) => ({
        project: value(entry, "title"),
        technologies: Array.isArray(entry.technologies) ? entry.technologies.filter(Boolean) : [],
        company: value(entry, "company"),
      }),
    },
  },
  "Certifications": { apiName: "certifications", noun: "certification", addLabel: "Add Certification" },
  "Achievements": {
    apiName: "achievements", noun: "achievement", addLabel: "Add Achievement", maxDescription: 1000,
    ai: topicAI("achievement", ["title", "Title"]),
  },
  "Awards": { apiName: "awards", noun: "award", addLabel: "Add Award" },
  "Volunteering": { apiName: "volunteering", noun: "volunteering", addLabel: "Add Volunteering" },
  "Publications": { apiName: "publications", noun: "publication", addLabel: "Add Publication" },
  "Patents": {
    apiName: "patents", noun: "patent", addLabel: "Add Patent", maxDescription: 5000,
    ai: topicAI("patent", ["title", "Title"], [["patentNumber", "Patent Number"], ["status", "Status"]]),
  },
  "References": { apiName: "references", noun: "reference", addLabel: "Add Reference" },
  "Hobbies": { apiName: "hobbies", noun: "hobby", addLabel: "Add Hobby", maxDescription: 500, ai: topicAI("hobby", ["name", "Name"]) },
  "Interests": {
    apiName: "interests", noun: "interest", addLabel: "Add Interest", maxDescription: 500,
    ai: topicAI("interest", ["name", "Name"], [["category", "Category"]]),
  },
  "Languages": { apiName: "languages", noun: "language", addLabel: "Add Language" },
  "Service Record": {
    apiName: "service_record", noun: "service record", addLabel: "Add Service Record",
    ai: topicAI("service record", ["service", "Service"], [["currentDesignation", "Current Designation"], ["currentPosting", "Current Posting"]]),
  },
  "Vessels Operated": { apiName: "vessels_operated", noun: "vessel", addLabel: "Add Vessel" },
  "Ports Experience": { apiName: "ports_experience", noun: "port experience", addLabel: "Add Port Experience" },
  "Sea Service Record": { apiName: "sea_service_record", noun: "sea service record", addLabel: "Add Sea Service Record" },
  "Maritime Certifications": { apiName: "maritime_certifications", noun: "maritime certification", addLabel: "Add Maritime Certification" },
  "Research Grants": { apiName: "research_grants", noun: "research grant", addLabel: "Add Research Grant" },
  "Editorial Activities": { apiName: "editorial_activities", noun: "editorial activity", addLabel: "Add Editorial Activity" },
  "Conference Presentations": { apiName: "conference_presentations", noun: "conference presentation", addLabel: "Add Conference Presentation" },
  "Licenses and Credentials": { apiName: "licenses", noun: "license", addLabel: "Add License" },
  "Certificates and Clearances": { apiName: "certificates_and_clearances", noun: "certificate", addLabel: "Add Certificate" },
  "Bar Admissions and Licenses": { apiName: "bar_admissions_and_licenses", noun: "bar admission", addLabel: "Add Bar Admission" },
};

const positionName = (noun: string) => (entry: ListedEntry, at: number) =>
  [value(entry, "role"), value(entry, "company")].filter(Boolean).join(" at ") || `${noun} ${at + 1}`;

export const ENTRY_SECTIONS: Record<string, EntrySection> = Object.fromEntries(
  Object.entries(SETTINGS).map(([section, settings]) => {
    const key = SECTION_STATE_KEYS[section];
    const shape = ENTRY_SHAPES[key];
    const nameOf = key === "workExperience" ? positionName("job")
      : key === "internships" ? positionName("internship")
        : (entry: ListedEntry, at: number) => headingOf(shape, entry) || `${settings.noun} ${at + 1}`;
    return [section, { section, key, shape, nameOf, ...settings }];
  }),
);

export const entrySectionOfKey = (key: string): EntrySection | undefined =>
  Object.values(ENTRY_SECTIONS).find((config) => config.key === key);
