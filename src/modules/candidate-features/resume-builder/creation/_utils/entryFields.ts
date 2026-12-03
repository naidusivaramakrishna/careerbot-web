/**
 * The data fields of every list section's entries. The editor shows each filled field with its own checkbox, and the
 * preview leaves an unchecked one out. The downloads do the same on the server (field_visibility.py), so the field ids
 * and their property names must be the same on both sides.
 */

export type FieldKind = "text" | "month" | "range" | "years" | "score";

export interface EntryField {
  /** Names the field in a hidden key: field:<list>:<entry id>:<field id>. */
  id: string;
  label: string;
  /** The field's label in the section's form, where the pencil puts the cursor (default: `label`). */
  formLabel?: string;
  /** Every property of an entry that holds this field: the editor's own name first, then other spellings. */
  props: string[];
  kind?: FieldKind;
}

export interface EntryShape {
  /** The properties that name an entry: the first filled one is its bold line (it has the entry's own checkbox). */
  heading: string[];
  fields: EntryField[];
  /** The property whose lines are the entry's bullet points; none for a section without a description. */
  description?: "description" | "careerProgression";
  /** The description is one paragraph of plain text (the templates print it on one line), not a list of points. */
  paragraph?: boolean;
}

const field = (id: string, label: string, props: string[] = [id], rest: Partial<EntryField> = {}): EntryField => ({ id, label, props, ...rest });

const DATES = field("dates", "Dates", ["startDate", "endDate", "currentlyWorking", "start_date", "end_date", "currently_working", "isCurrent", "is_current", "duration"], { kind: "range", formLabel: "Start date" });
const YEARS = field("years", "Years", ["startYear", "endYear", "start_year", "end_year"], { kind: "years", formLabel: "Start Year" });
const EXPIRY = field("expiryDate", "Expiry Date", ["expiryDate", "expiry_date", "expirationDate", "expiration_date"], { kind: "month" });
const TECHNOLOGIES = field("technologies", "Technologies", ["technologies", "tech_stack", "skills"], { formLabel: "Technologies Used" });
const CREDENTIAL = ["credentialId", "credential_id", "code", "licenseNumber", "license_number", "licenseId", "license_id"];
const ISSUED_BY = ["issuedBy", "issued_by", "issuer", "issuingOrganization", "issuing_organization", "organization"];
const issued = (label: string) => field("year", label, ["year", "issueYear", "issue_year", "issueDate", "issue_date", "issuedDate", "issued_date", "date"], { kind: "month", formLabel: "Issue Year" });

const license = (heading: string[], number: string): EntryShape => ({
  heading,
  fields: [field("issuedBy", "Issued By", ISSUED_BY), issued("Issue Year"), EXPIRY, field("credentialId", number, CREDENTIAL)],
});

const position: EntryShape = {
  heading: ["company", "role"],
  fields: [
    field("role", "Role", ["role", "position", "jobTitle", "job_title", "designation", "title"], { formLabel: "Role" }),
    field("projectTitle", "Project", ["projectTitle", "project_title", "project_name", "client"], { formLabel: "Project name" }),
    field("location", "Location", ["location", "city"]),
    field("dates", "Dates", [...DATES.props, "from", "to"], { kind: "range", formLabel: "Start date" }),
    TECHNOLOGIES,
  ],
  description: "description",
};

export const ENTRY_SHAPES: Record<string, EntryShape> = {
  education: {
    heading: ["school", "institution"],
    fields: [
      field("degree", "Degree", ["degree", "qualification", "course", "program", "degree_name", "degreeName", "branch", "field"]),
      field("dates", "Dates", [...DATES.props, "year", "passed_out", "graduation_year", "graduationYear", "from", "to"], { kind: "range", formLabel: "Start date" }),
      field("score", "Score", ["scoreValue", "scoreType", "score_value", "score_type", "gpa", "gpa_value", "cgpa", "grade", "grade_type", "gradePercentage", "grade_percentage"], { kind: "score" }),
    ],
  },
  workExperience: position,
  internships: position,
  projects: {
    heading: ["title", "name", "project_name"],
    fields: [
      field("company", "Company", ["company", "client"], { formLabel: "Company Name" }),
      TECHNOLOGIES,
      DATES,
      field("link", "Link", ["link", "url", "github", "repo_url"], { formLabel: "Project Link" }),
    ],
    description: "description",
  },
  certifications: {
    heading: ["name", "full_name", "title", "certification"],
    fields: [
      field("issuer", "Issued By", ISSUED_BY),
      field("issueDate", "Issue Date", ["issueDate", "year", "issue_date", "issuedDate", "issued_date", "date", "endDate", "end_date", "issueYear", "issue_year"], { kind: "month", formLabel: "Issue Year" }),
      EXPIRY,
      field("credentialId", "Credential ID", CREDENTIAL),
    ],
  },
  licenses: license(["name", "title", "licenseName", "license_name"], "License Number"),
  certificatesAndClearances: license(["name", "title", "certificateName", "certificate_name"], "Credential ID"),
  barAdmissionsAndLicenses: license(["name", "title"], "License/Registration Number"),
  serviceRecord: {
    heading: ["service", "serviceType", "service_type"],
    fields: [
      field("batch", "Batch/Commission Year", ["batch", "batchYear", "batch_year", "year"]),
      field("serviceNumber", "Service Number", ["serviceNumber", "service_number", "employeeNumber", "employee_number"]),
      field("currentDesignation", "Current Designation", ["currentDesignation", "current_designation", "designation", "rank"]),
      field("currentPosting", "Current Posting", ["currentPosting", "current_posting", "posting", "station"]),
      field("totalServiceDuration", "Total Service Duration", ["totalServiceDuration", "total_service_duration", "yearsOfService", "years_of_service"]),
      field("status", "Status"),
    ],
    description: "careerProgression",
    paragraph: true,
  },
  vesselsOperated: {
    heading: ["vesselType", "vessel_type", "type"],
    fields: [
      field("vesselSize", "Vessel Size", ["vesselSize", "vessel_size", "size"]),
      field("crewSize", "Crew Size", ["crewSize", "crew_size"]),
      field("tenure", "Tenure", ["tenure", "duration"]),
      field("positionHeld", "Position Held", ["positionHeld", "position_held", "position"]),
    ],
  },
  portsExperience: {
    heading: ["portName", "port_name", "name"],
    fields: [
      field("region", "Region", ["region", "area"]),
      field("countryCode", "Country Code", ["countryCode", "country_code"]),
      field("portCalls", "Port Calls", ["portCalls", "port_calls"]),
    ],
  },
  seaServiceRecord: {
    heading: ["currentRank", "current_rank", "rank"],
    fields: [
      field("rankProgression", "Rank Progression", ["rankProgression", "rank_progression"]),
      field("totalSeaService", "Total Sea Service", ["totalSeaService", "total_sea_service"]),
      field("licenseType", "License Type", ["licenseType", "license_type"]),
      field("currentStatus", "Current Status", ["currentStatus", "current_status", "status"]),
      field("verificationDate", "Verification Date", ["verificationDate", "verification_date"], { kind: "month" }),
    ],
  },
  maritimeCertifications: {
    heading: ["certificateType", "certificate_type", "name"],
    fields: [
      field("issuingAuthority", "Issuing Authority", ["issuingAuthority", "issuing_authority", "issuedBy", "issued_by"]),
      field("issueDate", "Issue Date", ["issueDate", "issue_date", "year"], { kind: "month" }),
      EXPIRY,
      field("rankLevel", "Rank Level", ["rankLevel", "rank_level", "level"]),
      field("verificationNumber", "Verification Number", ["verificationNumber", "verification_number", "certificateNumber", "certificate_number"]),
    ],
  },
  researchGrants: {
    heading: ["grantTitle", "grant_title"],
    fields: [
      field("fundingAgency", "Funding Agency", ["fundingAgency", "funding_agency"]),
      field("amount", "Amount"),
      YEARS,
      field("role", "Role"),
      field("status", "Status"),
    ],
  },
  editorialActivities: {
    heading: ["activityType", "activity_type"],
    fields: [
      field("organizationJournal", "Journal/Organization", ["organizationJournal", "organization_journal"], { formLabel: "Journal/Organization Name" }),
      YEARS,
      field("reviewCount", "Review Count", ["reviewCount", "review_count"], { formLabel: "Review Count / Frequency" }),
    ],
  },
  conferencePresentations: {
    heading: ["title"],
    fields: [
      field("presentationType", "Presentation Type", ["presentationType", "presentation_type"]),
      field("conferenceName", "Conference Name", ["conferenceName", "conference_name"], { formLabel: "Conference/Symposium Name" }),
      field("location", "Location"),
      field("year", "Year"),
    ],
  },
  achievements: { heading: ["title", "name"], fields: [field("date", "Date", ["date", "year"], { kind: "month" })], description: "description" },
  volunteering: {
    heading: ["organization"],
    fields: [field("role", "Role", ["role", "position"]), DATES],
  },
  references: {
    heading: ["name"],
    fields: [field("relation", "Relation", ["relation", "relationship"]), field("contact", "Contact", ["contact", "email", "phone"])],
  },
  awards: {
    heading: ["title", "name"],
    fields: [field("issuedBy", "Issued By", ISSUED_BY), field("year", "Year", ["year", "date"], { kind: "month" })],
  },
  hobbies: {
    heading: ["name"],
    fields: [
      field("proficiencyLevel", "Proficiency Level", ["proficiencyLevel", "proficiency_level", "proficiency"]),
      field("achievement", "Achievement"),
    ],
    description: "description",
  },
  interests: { heading: ["name"], fields: [field("category", "Category")], description: "description" },
  languages: {
    heading: ["name", "language"],
    fields: [field("proficiency", "Proficiency", ["proficiency", "level"], { formLabel: "Proficiency Level" })],
  },
  publications: {
    heading: ["title"],
    fields: [
      field("authors", "Authors"),
      field("publicationName", "Publication Name", ["publicationName", "publication_name", "publisher", "journal"]),
      field("date", "Date", ["date", "year"], { kind: "month" }),
      field("url", "URL", ["url", "link"]),
      field("doi", "DOI"),
    ],
  },
  patents: {
    heading: ["title"],
    fields: [
      field("patentNumber", "Patent Number", ["patentNumber", "patent_number"]),
      field("status", "Status"),
      field("date", "Date", ["date", "year"], { kind: "month" }),
    ],
    description: "description",
  },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2022-01" as "Jan 2022"; anything else as it is. */
export function monthLabel(value: string | undefined): string {
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value ?? "");
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${month} ${match[1]}` : value ?? "";
}

type Entry = Record<string, unknown>;

const textOf = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(", ");
  if (typeof value === "number") return value ? String(value) : "";
  return typeof value === "string" ? value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim() : "";
};

const first = (entry: Entry, props: readonly string[]) => props.map((prop) => textOf(entry[prop])).find(Boolean) ?? "";

/** The property that names this entry (the first heading property that is filled). */
export const headingProp = (shape: EntryShape, entry: object): string | undefined =>
  shape.heading.find((prop) => textOf((entry as Entry)[prop]));

export function headingOf(shape: EntryShape, entry: object): string {
  const prop = headingProp(shape, entry);
  return prop ? textOf((entry as Entry)[prop]) : "";
}

/** What a field shows for this entry; "" when it is not filled. */
export function fieldText(shape: EntryShape, definition: EntryField, entry: object): string {
  const data = entry as Entry;
  // The property that names the entry is already its bold line
  const heading = headingProp(shape, entry);
  const props = definition.props.filter((prop) => prop !== heading);
  switch (definition.kind) {
    case "range": {
      const start = monthLabel(first(data, ["startDate", "start_date", "from"]));
      const end = data.currentlyWorking || data.currently_working || data.isCurrent || data.is_current
        ? "Present" : monthLabel(first(data, ["endDate", "end_date", "to"]));
      return [start, end].filter(Boolean).join(" – ") || first(data, props.filter((prop) => ["year", "duration"].includes(prop)));
    }
    case "years":
      return [first(data, ["startYear", "start_year"]), first(data, ["endYear", "end_year"])].filter(Boolean).join(" – ");
    case "score": {
      const value = first(data, ["scoreValue", "score_value", "gpa", "gpa_value", "cgpa", "gradePercentage", "grade_percentage", "grade"]);
      const type = first(data, ["scoreType", "score_type", "grade_type"]);
      return value && type ? `${type}: ${value}` : value;
    }
    case "month":
      return monthLabel(first(data, props));
    default:
      return first(data, props);
  }
}

export const fieldKey = (list: string, entry: string, id: string) => `field:${list}:${entry}:${id}`;

/**
 * `entry` without its unchecked fields: their properties are emptied (the preview prints nothing for an empty one). The
 * property that names the entry stays. The same object comes back when nothing is unchecked.
 */
export function withoutHiddenFields<T>(entry: T, list: string, id: string, hidden: ReadonlySet<string>): T {
  const shape = ENTRY_SHAPES[list];
  if (!shape || !id || !entry || typeof entry !== "object") return entry;
  const heading = headingProp(shape, entry as object);
  let result: Entry | null = null;
  for (const definition of shape.fields) {
    if (!hidden.has(fieldKey(list, id, definition.id))) continue;
    for (const prop of definition.props) {
      const value = (entry as Entry)[prop];
      if (prop === heading || value === undefined || value === null) continue;
      result = result ?? { ...(entry as Entry) };
      result[prop] = Array.isArray(value) ? [] : typeof value === "boolean" ? false : "";
    }
  }
  return (result ?? entry) as T;
}
