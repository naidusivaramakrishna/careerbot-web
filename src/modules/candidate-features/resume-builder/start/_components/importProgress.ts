import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import { withoutBlankEntries, LIST_SECTION_KEYS } from "@/modules/candidate-features/resume-core/doors/blankEntries";

/**
 * What the import actually found, for the "Analyzing Your Resume" checklist. Every value is read from a real
 * response (the parse result, the enhanced resume); nothing here is estimated.
 */
export interface ImportFacts {
  /** From the parse result: which contact details were found */
  personal?: string;
  /** From the parse result: how many roles and skills were found */
  experience?: string;
  /** From the enhanced resume: how many sections have content */
  sections?: string;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

type Mapped = Record<string, unknown> & {
  personalInfo?: { fullname?: string; email?: string; phone?: string };
  professionalSummary?: { summary?: string } | string;
  workExperience?: unknown[];
  skills?: unknown[];
};

const mapSafely = (raw: unknown): Mapped | null => {
  try {
    const mapped = mapParserOutputToBuilderData(raw as never) as Mapped | undefined;
    return mapped && typeof mapped === "object" ? mapped : null;
  } catch {
    return null;
  }
};

/** The contact details, roles and skills the parser read out of the uploaded file. */
export function describeParsedResume(parsedData: unknown): Pick<ImportFacts, "personal" | "experience"> {
  const mapped = mapSafely(parsedData);
  if (!mapped) return {};
  const info = mapped.personalInfo ?? {};
  const found = [
    info.fullname?.trim() ? "name" : null,
    info.email?.trim() ? "email" : null,
    info.phone?.trim() ? "phone" : null,
  ].filter((item): item is string => item !== null);
  const personal = found.length > 0
    ? `${found.join(", ").replace(/^./, (c) => c.toUpperCase())} found`
    : "No contact details found";
  const roles = Array.isArray(mapped.workExperience) ? withoutBlankEntries({ workExperience: mapped.workExperience }).workExperience.length : 0;
  const skills = Array.isArray(mapped.skills) ? mapped.skills.filter((s) => typeof s === "string" && s.trim()).length : 0;
  return { personal, experience: `${plural(roles, "role", "roles")} · ${plural(skills, "skill", "skills")}` };
}

/** How many sections of the enhanced resume hold content (summary, skills and each filled list section). */
export function describeSections(enhancedResume: unknown): string | undefined {
  const mapped = mapSafely(enhancedResume);
  if (!mapped) return undefined;
  const cleaned = withoutBlankEntries(mapped) as Mapped;
  let count = 0;
  const summary = typeof cleaned.professionalSummary === "string"
    ? cleaned.professionalSummary
    : cleaned.professionalSummary?.summary;
  if (typeof summary === "string" && summary.trim()) count += 1;
  if (Array.isArray(cleaned.skills) && cleaned.skills.some((s) => typeof s === "string" && s.trim())) count += 1;
  for (const key of LIST_SECTION_KEYS) {
    const list = cleaned[key];
    if (Array.isArray(list) && list.length > 0) count += 1;
  }
  return plural(count, "section", "sections");
}
