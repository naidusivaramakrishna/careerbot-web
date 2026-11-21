/**
 * A list section (Internships, Projects, ...) whose only entries are blank has nothing to show, yet a template
 * that checks `list.length > 0` draws the section heading over an empty body. Parser and AI output can hold such
 * entries (`[{}]`, `[""]`, an object whose fields are all null or ""), so entries with no content are dropped
 * before a template sees them. The editor already counts them as empty (see sectionPayloadKeys' hasValue).
 */

/** Resume list sections whose entries are objects of text fields. Skills, custom sections and personal info are not lists of these. */
export const LIST_SECTION_KEYS = [
  "workExperience",
  "education",
  "projects",
  "internships",
  "certifications",
  "achievements",
  "volunteering",
  "awards",
  "languages",
  "hobbies",
  "interests",
  "publications",
  "patents",
  "references",
  "licenses",
  "certificatesAndClearances",
  "barAdmissionsAndLicenses",
  "serviceRecord",
  "vesselsOperated",
  "portsExperience",
  "seaServiceRecord",
  "maritimeCertifications",
  "researchGrants",
  "editorialActivities",
  "conferencePresentations",
] as const;

// An id says which entry it is, not what it says; a boolean flag (currentlyWorking: false) is not text either
const IDENTITY_KEYS = new Set(["id", "_id"]);

/** True when `entry` shows something: some text, a non-empty list, or a non-zero number. */
export function hasEntryContent(entry: unknown): boolean {
  if (typeof entry === "string") return entry.trim().length > 0;
  if (typeof entry === "number") return Number.isFinite(entry) && entry !== 0;
  if (Array.isArray(entry)) return entry.some(hasEntryContent);
  if (entry && typeof entry === "object") {
    return Object.entries(entry as Record<string, unknown>).some(
      ([key, value]) => !IDENTITY_KEYS.has(key) && hasEntryContent(value),
    );
  }
  return false; // null, undefined, booleans
}

/**
 * `data` without the blank entries of its list sections. The same object comes back when nothing was blank,
 * so a caller memoising on it does not re-render for nothing.
 */
export function withoutBlankEntries<T extends object>(data: T): T {
  const record = data as Record<string, unknown>;
  let result: Record<string, unknown> | null = null;
  for (const key of LIST_SECTION_KEYS) {
    const list = record[key];
    if (!Array.isArray(list)) continue;
    const kept = list.filter(hasEntryContent);
    if (kept.length === list.length) continue;
    if (!result) result = { ...record };
    result[key] = kept;
  }
  return (result ?? data) as T;
}
