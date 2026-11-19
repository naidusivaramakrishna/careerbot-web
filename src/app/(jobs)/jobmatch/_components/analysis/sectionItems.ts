/**
 * Turns the section editor's data into the `items` the backend's
 * PUT /matcher/{id}/sections accepts: strings, or { title, description }.
 *
 * Structured sections (education, experience, projects, certifications ...)
 * hold fields such as degree / school / startDate. The backend stores only
 * title + description for a custom section, so those fields are folded into
 * readable text here — otherwise they were sent as empty strings and the saved
 * section came out blank.
 */

export type SectionItem = string | { title: string; description: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

const text = (v: Raw): string => {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join("\n");
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  return "";
};

const first = (item: Raw, keys: string[]): string => {
  for (const k of keys) {
    const t = text(item?.[k]);
    if (t) return t;
  }
  return "";
};

const join = (parts: string[], sep: string): string => parts.filter(Boolean).join(sep);

// Union of every spelling the preview, the structural preview and
// mapParserOutputToBuilderData read. The parser itself writes `full_name` and
// `issuing_organization`, which the section editor never read — so the editor
// opened blank and only the year reached the download.
const CERT_NAME_KEYS = [
  "name", "full_name", "title", "certification", "certification_name", "certificate_name",
  "cert_name", "course_name", "course", "program", "text",
];
const CERT_ISSUER_KEYS = [
  "issuedBy", "issued_by", "issuing_organization", "issuer", "institution", "organization",
  "provider", "institute",
];
const CERT_YEAR_KEYS = ["year", "date", "issueDate", "issue_date", "completion_date", "issued_date"];

// Key spellings mirror what JobMatchTemplate reads, so anything the preview can
// show survives the trip to the saved resume.
const dateRange = (item: Raw): string =>
  join(
    [
      first(item, ["startDate", "start_date", "from", "start"]),
      item?.currentlyWorking
        ? "Present"
        : first(item, ["endDate", "end_date", "graduation_year", "passed_out", "year", "to", "end", "date", "period"]),
    ],
    " – ",
  );

function structuredItem(sectionKey: string, item: Raw): { title: string; description: string } | null {
  switch (sectionKey) {
    case "education": {
      const degree = first(item, ["degree", "qualification", "program"]);
      const branch = first(item, ["branch", "field", "specialization"]);
      const school = first(item, ["school", "institution", "university", "college"]);
      const grade = first(item, ["grade", "cgpa", "gpa", "percentage", "score"]);
      return {
        title: join([degree, branch], " – "),
        description: join([school, dateRange(item), grade], " · "),
      };
    }
    case "experience":
    case "internships": {
      const role = first(item, ["role", "position", "title", "job_title"]);
      const company = first(item, ["company", "organization", "employer"]);
      const meta = join([dateRange(item), first(item, ["location"])], " · ");
      const body = first(item, ["description", "responsibilities", "text"]);
      return {
        title: join([role, company], " – "),
        description: join([meta, body], "\n"),
      };
    }
    case "projects": {
      const rawTech = item?.technologies ?? item?.tech_stack ?? item?.tools;
      const tech = Array.isArray(rawTech) ? rawTech.map(text).filter(Boolean).join(", ") : text(rawTech);
      const link = first(item, ["link", "url"]);
      return {
        title: first(item, ["title", "name", "projectName"]),
        description: join(
          [
            dateRange(item),
            first(item, ["description", "summary", "text"]),
            tech ? `Technologies: ${tech}` : "",
            link,
          ],
          "\n",
        ),
      };
    }
    case "certifications": {
      const issuer = first(item, CERT_ISSUER_KEYS);
      return {
        title: first(item, CERT_NAME_KEYS),
        description: join([issuer ? `Issued by ${issuer}` : "", first(item, CERT_YEAR_KEYS)], " · "),
      };
    }
    case "languages":
      return {
        title: first(item, ["language", "name"]),
        description: first(item, ["proficiency", "level"]),
      };
    case "references":
      return {
        // `title` on a reference is the person's job title, not the entry title.
        title: first(item, ["name"]),
        description: join(
          [first(item, ["title"]), first(item, ["company"]), first(item, ["email"]), first(item, ["phone"])],
          " · ",
        ),
      };
    default:
      return null;
  }
}

// The field names each simple-list editor shows, and every key its value may
// arrive under. Sections not listed here have editors that already read their
// aliases themselves (education, experience, projects) or take strings.
const EDITOR_FIELDS: Record<string, Record<string, string[]>> = {
  certifications: { name: CERT_NAME_KEYS, issuedBy: CERT_ISSUER_KEYS, year: CERT_YEAR_KEYS },
  languages: { language: ["language", "name"], proficiency: ["proficiency", "level"] },
  achievements: { title: ["title", "name", "achievement"], description: ["description", "details", "text"] },
};

/**
 * Puts each item's text under the field names the section editor shows, so
 * the editor opens with the resume's text instead of empty boxes. The alias
 * keys are removed: left in place, a stale `full_name` would win over an
 * edited `name` in the preview. Keys the editor does not know are kept.
 */
export function normalizeForEditor(sectionKey: string, data: Raw): Raw {
  const spec = EDITOR_FIELDS[sectionKey];
  if (!spec || !Array.isArray(data)) return data;
  const [primary] = Object.keys(spec);
  return data.map((item) => {
    if (typeof item === "string") {
      // A plain string is the item's main text (the certification name ...).
      const blank = Object.fromEntries(Object.keys(spec).map((f) => [f, ""]));
      return { ...blank, [primary]: item };
    }
    if (!item || typeof item !== "object") return item;
    const out: Record<string, unknown> = { ...item };
    for (const [field, keys] of Object.entries(spec)) {
      const value = first(item, keys);
      for (const k of keys) delete out[k];
      out[field] = value;
    }
    return out;
  });
}

export function toSectionItems(sectionKey: string, data: Raw): SectionItem[] {
  // A single text field (e.g. the summary) is one string item.
  if (typeof data === "string") {
    const t = data.trim();
    return t ? [t] : [];
  }
  if (!Array.isArray(data)) return [];

  const out: SectionItem[] = [];
  for (const item of data) {
    if (typeof item === "string") {
      if (item.trim()) out.push(item);
      continue;
    }
    if (!item || typeof item !== "object") {
      const s = String(item ?? "").trim();
      if (s) out.push(s);
      continue;
    }
    const built = structuredItem(sectionKey, item) ?? {
      title: first(item, ["title", "name", "value"]),
      description: first(item, ["description", "text"]),
    };
    // Drop entries the user left completely empty instead of storing blanks.
    if (built.title || built.description) out.push(built);
  }
  return out;
}
