/**
 * The personal details of a resume, as the Personal Info form has them (same keys and labels, in the form's order).
 * The editor lists the filled ones with a checkbox; an unchecked one is left out of the preview and the downloads.
 */

export interface PersonalField {
  key: string;
  label: string;
}

const COMMON_FIELDS: PersonalField[] = [
  { key: "fullname", label: "Full Name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone Number" },
  { key: "location", label: "Location" },
  { key: "linkedinUrl", label: "LinkedIn URL" },
  { key: "githubUrl", label: "GitHub URL" },
  { key: "portfolioUrl", label: "Portfolio URL" },
  { key: "notice_period_days", label: "Notice Period (Days)" },
  { key: "work_mode", label: "Work Type" },
];

/** The fields the form adds for a template's domain (PersonalInfo.tsx). */
const DOMAIN_FIELDS: Record<string, PersonalField[]> = {
  government_standard: [
    { key: "dateOfBirth", label: "Date of Birth" },
    { key: "gender", label: "Gender" },
    { key: "fathersName", label: "Father's / Guardian's Name" },
    { key: "maritalStatus", label: "Marital Status" },
    { key: "nationality", label: "Nationality" },
    { key: "category", label: "Category" },
    { key: "languages", label: "Languages Known" },
    { key: "permanentAddress", label: "Permanent Address" },
  ],
  healthcare: [
    { key: "titlePrefix", label: "Title/Prefix" },
    { key: "qualifications", label: "Qualifications" },
    { key: "specialisation", label: "Specialisation" },
    { key: "medicalRegNo", label: "Medical Council Reg. No." },
  ],
  legal: [
    { key: "qualifications", label: "Qualifications" },
    { key: "barEnrollmentNo", label: "Bar Council Enrollment No." },
    { key: "yearOfEnrollment", label: "Year of Enrollment" },
    { key: "courtsOfPractise", label: "Courts Practised In" },
  ],
  marine_merchant_navy: [
    { key: "rank", label: "Rank" },
    { key: "cocNumber", label: "CoC Number" },
    { key: "vesselTypes", label: "Vessel Types" },
    { key: "stcwCertificates", label: "STCW Certificates" },
  ],
  research_scholar: [
    { key: "qualifications", label: "Qualifications" },
    { key: "hIndex", label: "h-index" },
    { key: "orcidId", label: "ORCID ID" },
    { key: "googleScholarUrl", label: "Google Scholar URL" },
  ],
};

const WORK_MODES: Record<string, string> = { onsite: "Onsite", remote: "Remote", hybrid: "Hybrid" };

type PersonalInfo = object | null | undefined;

function text(info: PersonalInfo, key: string): string {
  const value = (info as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

export interface PersonalDetail extends PersonalField {
  /** What the editor shows for the field. */
  value: string;
}

/** The filled personal details of a resume, for a template of `domain` (its extra fields included). */
export function personalDetails(info: PersonalInfo, domain?: string | null): PersonalDetail[] {
  const fields = [...COMMON_FIELDS, ...(DOMAIN_FIELDS[domain ?? ""] ?? [])];
  return fields.flatMap((field) => {
    let value = text(info, field.key);
    if (!value) return [];
    if (field.key === "phone" && !value.startsWith("+")) value = `${text(info, "countryCode")} ${value}`.trim();
    if (field.key === "notice_period_days") value = `Notice: ${value} days`;
    if (field.key === "work_mode") value = WORK_MODES[value.toLowerCase()] ?? value;
    return [{ ...field, value }];
  });
}

/**
 * `data` as the preview prints it: every unchecked personal detail is blank. The resume itself is not changed.
 * The templates print "Full Name" for a missing name, so an unchecked name is a space, which prints as nothing.
 */
export function withoutHiddenPersonal<T extends { personalInfo?: object }>(data: T, hidden: readonly string[]): T {
  if (!hidden.length || !data.personalInfo) return data;
  const info: Record<string, unknown> = { ...(data.personalInfo as Record<string, unknown>) };
  for (const key of hidden) {
    info[key] = key === "fullname" ? " " : "";
    if (key === "phone") info.countryCode = "";
    // The government template fills "Languages Known" from the Languages section when this is blank: say it is unchecked
    if (key === "languages") info.languagesKnownHidden = true;
  }
  return { ...data, personalInfo: info };
}
