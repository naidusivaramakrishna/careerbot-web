import { filterSkillsByDomain } from "../../templates/skillsFilterByDomain";
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";

// Top-level key used for a section in a builder PATCH /resumes/{id} body.
//
// Existing sections keep their snake_case keys (careerbot-api's
// _normalize_to_snake_case / ARRAY_MERGE_FIELDS handle those). The
// domain-specific sections are NOT in that normaliser: the API stores and
// returns them under the camelCase keys below (repository.serialize_doc /
// camel_to_snake_map; export's template_render_context reads the camelCase
// keys too). PATCHing the snake_case key makes patch_resume's merge base
// carry both spellings, and repository.update() then folds the stale
// camelCase copy over the new snake_case value — so every save after the
// first was silently discarded. Send the key the API round-trips.
const DOMAIN_SECTION_PAYLOAD_KEYS: Record<string, string> = {
  service_record: "serviceRecord",
  vessels_operated: "vesselsOperated",
  ports_experience: "portsExperience",
  sea_service_record: "seaServiceRecord",
  maritime_certifications: "maritimeCertifications",
  research_grants: "researchGrants",
  editorial_activities: "editorialActivities",
  conference_presentations: "conferencePresentations",
  certificates_and_clearances: "certificatesAndClearances",
  bar_admissions_and_licenses: "barAdmissionsAndLicenses",
};

export const toBuilderPayloadKey = (backendKey: string): string =>
  DOMAIN_SECTION_PAYLOAD_KEYS[backendKey] ?? backendKey;

export const buildBuilderSectionPayload = (
  backendKey: string,
  sectionData: unknown,
): Record<string, unknown> => ({ [toBuilderPayloadKey(backendKey)]: sectionData });

// Section display name → ResumeData key holding that multi-entry section's
// items. Autosave reads the live section data through this map; a missing
// entry makes it read `undefined` and PATCH `[]` for the section.
export const SECTION_STATE_KEYS: Record<string, string> = {
  "Education": "education",
  "Work Experience": "workExperience",
  "Service Record": "serviceRecord",
  "Vessels Operated": "vesselsOperated",
  "Ports Experience": "portsExperience",
  "Sea Service Record": "seaServiceRecord",
  "Maritime Certifications": "maritimeCertifications",
  "Projects": "projects",
  "Certifications": "certifications",
  "Licenses and Credentials": "licenses",
  "Certificates and Clearances": "certificatesAndClearances",
  "Bar Admissions and Licenses": "barAdmissionsAndLicenses",
  "Internships": "internships",
  "Achievements": "achievements",
  "Awards": "awards",
  "Volunteering": "volunteering",
  "Publications": "publications",
  "Patents": "patents",
  "References": "references",
  "Hobbies": "hobbies",
  "Interests": "interests",
  "Languages": "languages",
  "Research Grants": "researchGrants",
  "Editorial Activities": "editorialActivities",
  "Conference Presentations": "conferencePresentations",
};

// What an entry needs before its section counts as done: the fields each section editor marks
// with "*" and enforces on Save (the keys it passes to validateRequired). Keep in step with them.
export const REQUIRED_ENTRY_FIELDS: Record<string, string[]> = {
  "Education": ["school", "degree"],
  "Work Experience": ["company", "role"],
  "Service Record": ["service", "batch"],
  "Vessels Operated": ["vesselType", "vesselSize"],
  "Ports Experience": ["portName", "region"],
  "Sea Service Record": ["currentRank", "rankProgression"],
  "Maritime Certifications": ["certificateType", "issuingAuthority"],
  "Projects": ["title"],
  "Certifications": ["name"],
  "Licenses and Credentials": ["name"],
  "Certificates and Clearances": ["name"],
  "Bar Admissions and Licenses": ["name"],
  "Internships": ["company", "role"],
  "Achievements": ["title"],
  "Awards": ["title"],
  "Volunteering": ["organization"],
  "Publications": ["title", "publicationName"],
  "Patents": ["title"],
  "References": ["name"],
  "Hobbies": ["name"],
  "Interests": ["name", "description"],
  "Languages": ["name", "proficiency"],
  "Research Grants": ["grantTitle", "fundingAgency"],
  "Editorial Activities": ["activityType", "organizationJournal"],
  "Conference Presentations": ["title", "conferenceName"],
};

// Personal Info fields the applied template's domain makes required on top of name, email and phone.
const DOMAIN_REQUIRED_PERSONAL_INFO: Record<string, string[]> = {
  government_standard: ["dateOfBirth", "nationality", "category", "languages", "gender", "maritalStatus", "fathersName", "permanentAddress"],
  healthcare: ["titlePrefix", "qualifications", "specialisation", "medicalRegNo"],
  legal: ["qualifications", "barEnrollmentNo", "yearOfEnrollment", "courtsOfPractise"],
  marine_merchant_navy: ["rank", "cocNumber", "vesselTypes", "stcwCertificates"],
  research_scholar: ["qualifications", "orcidId", "hIndex", "googleScholarUrl"],
};

export const domainRequiredPersonalInfoKeys = (domain?: string | null): string[] =>
  (domain && DOMAIN_REQUIRED_PERSONAL_INFO[domain]) || [];

const hasValue = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(hasValue);
  if (value && typeof value === "object") return Object.values(value).some(hasValue);
  if (typeof value === "string") return value.trim().length > 0;
  return value !== null && value !== undefined && value !== false;
};

// A required field is filled when it shows text: a rich-text field cleared in its editor can
// still hold "<br>" or "<p></p>", which Save rejects too.
const hasText = (value: unknown): boolean =>
  typeof value === "string" ? value.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().length > 0 : hasValue(value);

// Skills hold content only when the Skills section SHOWS a skill, which is what the Skills editor and the
// templates print: the categorized skills, filtered to the categories the template's domain prints (a custom
// category always prints). Category metadata (an added but still empty custom category with its id, hidden
// built-ins, the skill-id map) renders nothing and must not count.
//
// The flat `skills` list is only a mirror of those categories, and it is the section's content only for a legacy
// resume that has no categorized skills at all (the same rule as the templates' hasPrintableSkills). It used to
// count whenever it was non-empty, so anything written into it showed a green tick on a Skills section that listed
// nothing: the Projects editor merged each project's technologies into it.
const hasSkills = (data: Record<string, unknown>, domain?: string | null): boolean => {
  const stored = data.categorizedSkills;
  if (stored && typeof stored === "object" && Object.keys(stored as Record<string, unknown>).length > 0) {
    const printed = (domain
      ? filterSkillsByDomain(stored as Parameters<typeof filterSkillsByDomain>[0], domain)
      : stored) as Record<string, unknown> | undefined;
    return Object.entries(printed ?? {}).some(([key, value]) => {
      if (key === "skill_id_map" || key === "hidden_predefined_categories") return false;
      if (key === "custom_categories") {
        return Array.isArray(value) && value.some((c) => hasValue((c as { skills?: unknown } | null)?.skills));
      }
      return hasValue(value);
    });
  }
  return hasValue(data.skills);
};

// A list section holds content when one of its entries shows something. An entry the parser left blank (`{}`, `""`, an
// object whose fields are all empty, or one that only carries an id) shows nothing: the preview drops it
// (withoutBlankEntries), so the editor must not count it either, or an uploaded resume lists empty sections.
const hasListContent = (value: unknown): boolean =>
  Array.isArray(value) ? value.some(hasEntryContent) : hasValue(value);

/**
 * True only when `name` is a section known to hold no content, so rendering the
 * resume without it changes nothing visible. Anything unrecognised (Personal Info,
 * Professional Summary, ...) is treated as having content, the safe default for
 * deciding whether the preview must be re-rendered after a delete.
 */
export const isSectionKnownEmpty = (
  data: { customSections?: Array<{ sectionName: string; fields?: Array<{ value?: unknown }> }> } & Record<string, unknown>,
  name: string,
): boolean => {
  if (name === "Skills") return !hasSkills(data);
  const stateKey = SECTION_STATE_KEYS[name];
  if (stateKey) return !hasListContent(data[stateKey]);
  const target = name.trim().replace(/\s+/g, " ").toLowerCase();
  const custom = (data.customSections || []).filter(
    (cs) => cs.sectionName.trim().replace(/\s+/g, " ").toLowerCase() === target,
  );
  if (custom.length > 0) return !custom.some((cs) => hasValue((cs.fields || []).map((f) => f.value)));
  return false;
};

/**
 * The sections the Customize › Section Order list shows: those the resume has content in (they
 * render in the preview) plus the ones the user added in the editor this session (still empty,
 * but they belong in the list). Sections the resume does not have stay out. Names this module does
 * not recognise count as having content, so no resume can end up with a section missing.
 */
export const sectionsForOrderList = <T extends { name: string }>(
  sections: T[],
  data: Parameters<typeof isSectionKnownEmpty>[0],
  addedNames: string[] = [],
): T[] => sections.filter((s) => addedNames.includes(s.name) || !isSectionKnownEmpty(data, s.name));

/**
 * True when `name` is a section whose saved data shows it is filled in. Used so the
 * "Resume Sections n/m" counter and the sidebar ticks reflect what the preview
 * renders, not only whether the section's modal was Saved in this session.
 * A section counts once its required fields are filled, the ones its editor marks with "*":
 * Personal Info needs full name, email, phone and location (plus the template domain's own required
 * fields, when `domain` is given); a list section needs one entry with every required field.
 * An entry holding only an optional field (a description, a date) does not count yet.
 * Location is optional on an enhanced resume (`options.enhanced`): the ATS scan asks for it as a suggestion,
 * and it has to stay removable so the user can undo that fix.
 */
export const sectionHasSavedData = (
  data: { customSections?: Array<{ sectionName: string; fields?: Array<{ value?: unknown }> }> } & Record<string, unknown>,
  name: string,
  domain?: string | null,
  options: { enhanced?: boolean } = {},
): boolean => {
  if (name === "Skills") return hasSkills(data, domain);
  if (name === "Personal Info") {
    const pi = (data.personalInfo ?? {}) as Record<string, unknown>;
    const required = ["fullname", "email", "phone", ...(options.enhanced ? [] : ["location"]), ...domainRequiredPersonalInfoKeys(domain)];
    return required.every((key) => hasText(pi[key]));
  }
  if (name === "Professional Summary") {
    const ps = data.professionalSummary as { summary?: unknown } | string | undefined;
    return hasValue(typeof ps === "object" && ps !== null ? ps.summary : ps);
  }
  const stateKey = SECTION_STATE_KEYS[name];
  if (stateKey) {
    const required = REQUIRED_ENTRY_FIELDS[name];
    const entries = data[stateKey];
    if (!required || !Array.isArray(entries)) return hasValue(entries);
    return entries.some((entry) => required.every((key) => hasText((entry as Record<string, unknown> | null)?.[key])));
  }
  const target = name.trim().replace(/\s+/g, " ").toLowerCase();
  const custom = (data.customSections || []).find(
    (cs) => cs.sectionName.trim().replace(/\s+/g, " ").toLowerCase() === target,
  );
  if (custom) {
    const fields = custom.fields || [];
    return fields.length > 0 && fields.every((f) => hasValue(f.value));
  }
  return false;
};

/** The sections the editor's progress counter and ticks cover (the others are optional extras). */
export const COMPLETION_SECTIONS = [
  "Personal Info",
  "Professional Summary",
  "Education",
  "Skills",
  "Work Experience",
  "Projects",
  "Certifications",
  "Achievements",
  "Awards",
  "Volunteering",
  "References",
  "Internships",
  "Hobbies",
  "Interests",
  "Languages",
  "Publications",
  "Patents",
] as const;

/**
 * Whether each of those sections is complete, by the one rule the editor uses everywhere: sectionHasSavedData
 * (the section shows content and every field its editor marks "*" is filled). The sidebar kept its own copy of
 * these rules, and the copies drifted: Interests, Languages and Publications ticked on a name alone while their
 * editors also require a description, a proficiency and a publication name, and Skills ticked on the flat skills
 * list that the Skills section never shows.
 */
export const sectionCompletionStatus = (
  data: Parameters<typeof sectionHasSavedData>[0],
  domain?: string | null,
  options: { enhanced?: boolean } = {},
): Record<string, boolean> =>
  Object.fromEntries(COMPLETION_SECTIONS.map((name) => [name, sectionHasSavedData(data, name, domain, options)]));

/**
 * True when `name` has ANY saved content, however incomplete: what "Add New Sections" marks as "Has content". This is
 * not the completion rule of sectionHasSavedData (every field the editor marks "*" is filled): a section with a half
 * filled entry is not complete, but its content is still there and is not printed, so the user must be told.
 */
export const sectionHasAnyContent = (
  data: { customSections?: Array<{ sectionName: string; fields?: Array<{ value?: unknown }> }> } & Record<string, unknown>,
  name: string,
  domain?: string | null,
): boolean => {
  if (name === "Skills") return hasSkills(data, domain);
  if (name === "Personal Info") {
    const pi = (data.personalInfo ?? {}) as Record<string, unknown>;
    return hasValue(pi.fullname) && hasValue(pi.email) && hasValue(pi.phone);
  }
  if (name === "Professional Summary") {
    const ps = data.professionalSummary as { summary?: unknown } | string | undefined;
    return hasValue(typeof ps === "object" && ps !== null ? ps.summary : ps);
  }
  const stateKey = SECTION_STATE_KEYS[name];
  if (stateKey) return hasValue(data[stateKey]);
  const target = name.trim().replace(/\s+/g, " ").toLowerCase();
  const custom = (data.customSections || []).find(
    (cs) => cs.sectionName.trim().replace(/\s+/g, " ").toLowerCase() === target,
  );
  if (custom) {
    const fields = custom.fields || [];
    return fields.length > 0 && fields.every((f) => hasValue(f.value));
  }
  return false;
};
