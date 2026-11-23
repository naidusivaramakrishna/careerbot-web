import type { ResumeData } from "../_context/ResumeContext";

// Maps each section component's key to the suggestion `section` values from the API.
// Section values come from enhancer_state.suggestions[].section in the backend response.
//
// Shared between SectionTipsPanel (renders the Manual Fix / Auto Fix cards) and
// EditorTab (auto-completes a Manual Fix suggestion when its target field is
// edited and the section is Saved) — both need to know which suggestion
// `section` values belong to a given editor section, and how to read a
// suggestion's current value out of resumeData. Keeping one definition avoids
// the two call sites silently drifting apart on which sections/fields count.
export const SUGGESTION_SECTION_MAP: Record<string, string[]> = {
  PersonalInfo: ["Contact"],
  // `format` / `Formatting` has no resume-data editor. Routing it to Summary
  // caused an empty, unrelated modal and a no-op Mark-as-done action.
  ProfessionalSummary: ["Summary", "content"],
  Skills: ["Skills", "Keywords"],
  Education: ["Education"],
  // ContentQuality covers bullet-level suggestions; entryContent filtering scopes them per-entry
  // Leadership suggestions reference specific bullet text — same entry-level filtering applies
  // A listed-but-not-demonstrated skill is owned by Skills, but its evidence
  // must be added to a project, internship, or work-experience entry.
  WorkExperience: ["WorkExperience", "Experience", "ContentQuality", "content", "Leadership", "Skills"],
  Projects: ["Projects", "ContentQuality", "content", "Leadership", "Skills"],
  Certifications: ["Certifications"],
  Internships: ["Internships", "ContentQuality", "content", "Leadership", "Skills"],
  Achievements: ["Achievements"],
  Volunteering: ["Volunteering"],
  Awards: ["Awards"],
  Hobbies: ["Hobbies"],
  Interests: ["Interests"],
  // IntelligencePenalty suggestions are about missing language proficiency
  Languages: ["Languages", "IntelligencePenalty"],
  Publications: ["Publications"],
  References: ["References"],
};

/** Converts a modal display name ("Work Experience") to its SUGGESTION_SECTION_MAP
 * key ("WorkExperience") — every key above is the display name with spaces stripped. */
export function toSuggestionSectionKey(displaySectionName: string): string {
  return displaySectionName.replace(/\s+/g, "");
}

/** Counts bullet lines in a Project/Internship `description`, which is stored
 * as contentEditable-produced HTML (block tags per bullet), not plain text
 * with "\n" separators. */
function plainLines(description: string | undefined): string[] {
  if (!description) return [];
  return description
    .replace(/<\/(div|p|li)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function countBulletLines(description: string | undefined): number {
  return plainLines(description).length;
}

/**
 * A card about ONE date of ONE entry: "Internship 1 'X': no start date.", "Experience 2 'Y': no end date.",
 * "Project 1 'Z': no duration.". Whether it is resolved is a plain presence check on that entry, so it
 * must never be settled by "some text of the section changed" (that marked the card Applied while the
 * date was still empty).
 */
export interface EntryDateCard {
  list: "internships" | "workExperience" | "projects";
  /** 0-based position in the resume's list (the card's number minus one). */
  index: number;
  field: "start" | "end" | "duration";
}

const ENTRY_DATE_CARD = /^(internship|experience|project)\s+(\d+)\b[\s\S]*?:\s*no\s+(start date|end date|duration)\b/i;
const ENTRY_LIST = { internship: "internships", experience: "workExperience", project: "projects" } as const;

export function parseEntryDateCard(message: string): EntryDateCard | null {
  const match = ENTRY_DATE_CARD.exec(message.trim());
  if (!match) return null;
  const index = Number(match[2]) - 1;
  if (!Number.isInteger(index) || index < 0) return null;
  const what = match[3].toLowerCase();
  return {
    list: ENTRY_LIST[match[1].toLowerCase() as keyof typeof ENTRY_LIST],
    index,
    field: what === "start date" ? "start" : what === "end date" ? "end" : "duration",
  };
}

/** The editor's "Jun 24" as the "Jun 2024" the apply endpoint accepts as a date; anything else is passed on as typed. */
function dateForApply(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  const short = /^([A-Za-z]{3})\s(\d{2})$/.exec(value);
  if (!short) return value;
  // Same cut-off as the preview's highlighter (fixedTextHighlight): under 50 is 20xx. A window around today's year
  // sent an expected graduation ("Jun 29") as "Jun 1929" as soon as it was more than a year away.
  const century = Number(short[2]) < 50 ? 20 : 19;
  return `${short[1]} ${century}${short[2]}`;
}

/**
 * A year still being typed ("2", "20", "202") is not a year yet. The editor autosaves while the user types, and
 * confirming the card on "202" applied the fix four times (202, 2024, 2024, 2024), each one a full re-scan.
 */
function finishedYear(value: string): string {
  return /^\d{1,3}$/.test(value) ? "" : value;
}

/** What the entry holds for the card's date, or "" while it is still empty. */
export function entryDateValue(resumeData: ResumeData, card: EntryDateCard): string {
  const entry = (resumeData[card.list] ?? [])[card.index] as
    | { startDate?: string; endDate?: string; currentlyWorking?: boolean }
    | undefined;
  if (!entry) return "";
  const start = dateForApply(entry.startDate);
  // A role still running has no end date to give; "Present" is what the apply endpoint accepts for it.
  const end = dateForApply(entry.endDate) || (entry.currentlyWorking ? "Present" : "");
  if (card.field === "start") return start;
  if (card.field === "end") return end;
  return [start, end].filter(Boolean).join(" - ");
}

/**
 * A card about ONE field of ONE entry that the editor can fill, read from the card's own id because the message does
 * not carry the entry number in every wording ("Your B.Tech entry has no finishing year"):
 *  - `education_issue_{N}_{year|degree|institution|grade}`: N is 0-based (careerbot-ai numbers education from 0).
 *    `branch` is deliberately not here: the editor has no branch input (a branch is part of the degree text), so
 *    "the degree is filled" cannot show that the BRANCH is, and a branch card keeps being settled the way it was.
 *  - `{internship|experience|project}_{N}_{company|tech_stack|bullets}_missing`: N is 1-based, as in "Internship 2 'X'".
 *  - `cert_{N}_{year|issuer}`: the certificate is the one whose NAME the message quotes, never the one at position N,
 *    because careerbot-ai renumbers certificates between scans.
 * Whether such a card is resolved is a plain presence check on that field, so only the field itself can settle it:
 * adding a year must not wait for the list of certificate NAMES to change, and the value sent to /enhance/apply is
 * the field's own value, not the section's text.
 */
export type EntryFieldCard =
  | { kind: "education"; index: number; field: "year" | "degree" | "institution" | "grade" }
  | { kind: "entry"; list: "internships" | "workExperience" | "projects"; index: number; field: "company" | "tech_stack" | "bullets" }
  | { kind: "certificate"; field: "year" | "issuer"; name: string };

const EDUCATION_FIELD_ID = /^education_issue_(\d+)_(year|degree|institution|grade)$/;
const ENTRY_FIELD_ID = /^(internship|experience|project)_(\d+)_(company|tech_stack|bullets)_missing$/;
const CERTIFICATE_FIELD_ID = /^cert_\d+_(year|issuer)$/;

export function parseEntryFieldCard(suggestion: { id?: string; message: string }): EntryFieldCard | null {
  const id = suggestion.id ?? "";
  const education = EDUCATION_FIELD_ID.exec(id);
  if (education) {
    return { kind: "education", index: Number(education[1]), field: education[2] as "year" | "degree" | "institution" | "grade" };
  }

  const entry = ENTRY_FIELD_ID.exec(id);
  if (entry) {
    const index = Number(entry[2]) - 1;
    if (!Number.isInteger(index) || index < 0) return null;
    return {
      kind: "entry",
      list: ENTRY_LIST[entry[1] as keyof typeof ENTRY_LIST],
      index,
      field: entry[3] as "company" | "tech_stack" | "bullets",
    };
  }

  const certificate = CERTIFICATE_FIELD_ID.exec(id);
  if (certificate) {
    const quoted = /"([^"]+)"/.exec(suggestion.message)?.[1];
    const name = quoted ? certName(quoted) : "";
    return name ? { kind: "certificate", field: certificate[1] as "year" | "issuer", name } : null;
  }
  return null;
}

/** The grade as /enhance/apply takes it ("8.2 CGPA"): the number, with its scale added when the number lacks it. */
function educationGradeText(entry: { scoreValue?: string; scoreType?: string }): string {
  const value = entry.scoreValue?.trim() ?? "";
  if (!value) return "";
  return entry.scoreType && !new RegExp(entry.scoreType, "i").test(value) ? `${value} ${entry.scoreType}` : value;
}

/**
 * What the entry holds for the card's field, in the form /enhance/apply accepts, or "" while it is still empty.
 * A project's company is the "Company Name" field of the Projects editor, like an internship's or a job's.
 */
export function entryFieldValue(resumeData: ResumeData, card: EntryFieldCard): string {
  if (card.kind === "education") {
    const entry = (resumeData.education ?? [])[card.index];
    if (card.field === "year") return finishedYear(dateForApply(entry?.endDate));
    if (!entry) return "";
    if (card.field === "degree") return (entry.degree ?? "").trim();
    if (card.field === "institution") return (entry.school ?? "").trim();
    return educationGradeText(entry);
  }
  if (card.kind === "certificate") {
    // Every certificate the name fits must hold the field, so a twin ("AWS (SAA)" / "AWS (DVA)") cannot settle the card.
    const held = matchCertificates(resumeData.certifications ?? [], card.name);
    if (held.length === 0) return "";
    const values = held.map((cert) => card.field === "year" ? finishedYear(dateForApply(cert.issueDate)) : (cert.issuer ?? "").trim());
    return values.every(Boolean) ? values[0] : "";
  }
  const entry = (resumeData[card.list] ?? [])[card.index] as
    | { company?: string; technologies?: string[]; description?: string }
    | undefined;
  if (!entry) return "";
  if (card.field === "company") return (entry.company ?? "").trim();
  if (card.field === "tech_stack") return (entry.technologies ?? []).map((tech) => tech.trim()).filter(Boolean).join(", ");
  // The apply endpoint takes plain sentences, one per line, and refuses markup.
  return plainLines(entry.description).join("\n");
}

/**
 * Returns true only for objective, data-presence suggestions that can be
 * verified without AI judgement. Semantic deductions (Leadership, impact,
 * writing quality, keywords, etc.) deliberately return false.
 */
export function isStructuralSuggestionSatisfied(
  resumeData: ResumeData,
  suggestion: { id?: string; section?: string; message: string },
): boolean {
  const message = suggestion.message.toLowerCase();

  // One field of one entry (a certificate's year or issuer, an entry's finishing year, company, tech stack or
  // sentences): satisfied only when that field now holds a value.
  const fieldCard = parseEntryFieldCard(suggestion);
  if (fieldCard) return Boolean(entryFieldValue(resumeData, fieldCard));

  // Example: "'Python' is listed but not demonstrated anywhere." The
  // suggestion's own wording ("use it in your work experience") is the AI
  // scorer's actual evidence contract: confirmed via a live apply response
  // where a skill textually present in a Project's description still came
  // back with technical_skills[].evidence_count: 0 / strength: "not_used".
  // Only Work Experience mentions count as evidence server-side — checking
  // Projects/Internships text here made the client believe the deduction was
  // satisfied when it wasn't, auto-submitting /enhance/apply with a value the
  // backend then rejected ("provide a valid value").
  const demonstratedSkill = suggestion.message.match(/['\"]([^'\"]+)['\"]\s+is listed but not demonstrated/i)?.[1]?.trim();
  if (demonstratedSkill) {
    const escapedSkill = demonstratedSkill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const skillPattern = new RegExp(`(^|[^a-z0-9])${escapedSkill}(?=$|[^a-z0-9])`, "i");
    const evidence = (resumeData.workExperience ?? []).map(e => `${e.company ?? ""} ${e.role ?? ""} ${e.description ?? ""}`);
    return evidence.some(entry => skillPattern.test(entry));
  }

  // Contact deductions are objective field-presence checks. Without this
  // branch, saving Location persisted the text but never called /enhance/apply,
  // leaving the old card and 98% section score on screen.
  if (suggestion.section?.toLowerCase() === "contact") {
    const contact = resumeData.personalInfo ?? {};
    if (message.includes("location")) return Boolean(contact.location?.trim());
    if (message.includes("github")) return Boolean(contact.githubUrl?.trim());
    if (message.includes("linkedin")) return Boolean(contact.linkedinUrl?.trim());
    if (message.includes("portfolio")) return Boolean(contact.portfolioUrl?.trim());
    if (message.includes("phone")) return Boolean(contact.phone?.trim());
    if (message.includes("email")) return Boolean(contact.email?.trim());
  }

  // “Missing summary section” is an objective presence deduction, not a
  // subjective writing-quality recommendation.  It was missing from this
  // allowlist, so saving a valid Professional Summary only persisted text;
  // it never sent the suggestion ID to /enhance/apply to recalculate the
  // Summary bar and remove/mark the ATS card.
  if (
    suggestion.section?.toLowerCase() === "summary"
    && /missing (?:professional )?summary (?:section|content)|no (?:professional )?summary/i.test(message)
  ) {
    const plainText = (resumeData.professionalSummary?.summary ?? "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    // Must agree with the backend summary writeback validator (minimum 20
    // characters), otherwise the UI would falsely show a fixed card.
    return plainText.length >= 20;
  }

  if (suggestion.section?.toLowerCase() === "education") {
    // The id names the entry (careerbot-ai numbers education from 0). The message often does not ("Your B.Tech
    // entry ..."), and reading "entry 1" by default judged the SECOND entry's card by the FIRST entry.
    const idIndex = /^education_issue_(\d+)_/.exec(suggestion.id ?? "");
    const entryMatch = message.match(/\bentry\s+(\d+)\b/i);
    const entryIndex = idIndex ? Number(idIndex[1]) : entryMatch ? Number(entryMatch[1]) - 1 : 0;
    const entry = resumeData.education?.[entryIndex];
    if (!entry) return false;

    // Keep this field classification aligned with the AI writeback resolver.
    // A generic presence suggestion is handled by the list-level rule below.
    if (/grade|gpa|cgpa|percentage|score/.test(message)) {
      return Boolean(entry.scoreValue?.trim());
    }
    if (/duration|both\s+start\s+and\s+end|start\s+and\s+end/.test(message)) {
      return Boolean(entry.startDate?.trim() && entry.endDate?.trim());
    }
    if (/start\s+date/.test(message)) return Boolean(entry.startDate?.trim());
    if (/passed[_\s-]?out|graduation|year|end\s+date|completion/.test(message)) {
      return Boolean(entry.endDate?.trim());
    }
  }

  // "Internship 1 'X': no start date." and its Experience / Project siblings: satisfied only when that
  // entry now holds the date. Without this branch they fell through to false and were settled by the
  // loose "targeted card + the section's text changed" rule in suggestionsToConfirm.
  const dateCard = parseEntryDateCard(suggestion.message);
  if (dateCard) return Boolean(entryDateValue(resumeData, dateCard));

  // "Projects scored 0/0. Add 3+ bullet points per project with tech stack,
  // your role, and measurable outcomes..." / the same template for
  // Internships. This was previously unhandled, so Save on the ATS report
  // page (atslogin/report — the only place a manual-fix suggestion can be
  // confirmed, since SectionTipsPanel hides its own "Mark as done" control
  // there) could never auto-confirm a `*_score_gap` suggestion no matter how
  // many bullets were actually added: this function fell through to `false`
  // for every entry, so getChangedSatisfiedManualSuggestions never selected it.
  const scoreGapBulletMatch = message.match(/scored 0\/0\.\s*add\s+(\d+)\+?\s+bullet points? per (project|internship)/i);
  if (scoreGapBulletMatch) {
    const requiredBullets = Number(scoreGapBulletMatch[1]);
    const kind = scoreGapBulletMatch[2].toLowerCase();
    const entries = kind === "project" ? (resumeData.projects ?? []) : (resumeData.internships ?? []);
    return entries.some((entry) => countBulletLines((entry as { description?: string }).description) >= requiredBullets);
  }

  const isProjectPresence = /no projects listed|add(?:ing)?\s+(?:at least\s+)?(?:\d+\s+)?projects?/i.test(message);
  if (isProjectPresence) {
    const countMatch = message.match(/add(?:ing)?\s+(?:at least\s+)?(\d+)\s+projects?/i);
    const required = countMatch ? Number(countMatch[1]) : 1;
    return (resumeData.projects ?? []).length >= required;
  }

  if (/add at least one certification|no certifications? listed/i.test(message)) {
    return (resumeData.certifications ?? []).length > 0;
  }
  if (/add at least one internship|no internships? listed/i.test(message)) {
    return (resumeData.internships ?? []).length > 0;
  }
  if (/add at least one education|no education (?:entry|listed)/i.test(message)) {
    return (resumeData.education ?? []).length > 0;
  }
  if (/add at least one (?:work experience|experience)|no (?:work )?experience listed/i.test(message)) {
    return (resumeData.workExperience ?? []).length > 0;
  }
  if (/add at least one achievement|no achievements? listed/i.test(message)) {
    return (resumeData.achievements ?? []).length > 0;
  }
  if (/add at least one award|no awards? listed/i.test(message)) {
    return (resumeData.awards ?? []).length > 0;
  }
  if (/add at least one language|no languages? listed/i.test(message)) {
    return (resumeData.languages ?? []).length > 0;
  }
  if (/add at least one volunteer|no volunteer(?:ing)? (?:entry|experience|listed)/i.test(message)) {
    return (resumeData.volunteering ?? []).length > 0;
  }

  return false;
}

/**
 * Certificate cards whose id is a POSITION in the resume's certificate list (`cert_1_year`,
 * `cert_0_unbacked`) or one scan's verdict on the whole list (`certifications_off_domain`).
 * careerbot-ai renumbers them between scans, and the unbacked / off-domain ones come from a model
 * judgement that can differ from scan to scan, so such a card missing from a later list proves nothing
 * about it: the id may simply name another certificate now. (`missing_certifications` is not one.)
 */
export function isPositionalCertificateCard(id: string): boolean {
  return /^cert_\d+_[a-z_]+$/.test(id) || id === "certifications_off_domain";
}

/**
 * Every card whose id is a POSITION (or one scan's verdict), not only the certificate ones: education
 * (`education_issue_1_year`), project / internship / experience (`project_2_company_missing`,
 * `internship_1_tech_stack_missing`). The scan numbers them by the entry's place in the list, so deleting an
 * earlier entry renumbers every later card, and such a card missing from the next list proves nothing about
 * it. A section Save may show it applied only when the saved resume proves it (see isCardSettledByResume).
 */
export function isPositionalEntryCard(id: string): boolean {
  return isPositionalCertificateCard(id)
    || /^education_issue_\d+_[a-z_]+$/.test(id)
    || /^(?:internship|experience|project)_\d+_[a-z0-9_]+$/.test(id);
}

/**
 * A bullet-rewrite card (`project_1_sentence_weak_0`, `internship_2_sentence_weak_0`, ...): the scan decides which
 * sentences are weak every time it runs, so the number is "whichever weak sentence it found this time". Such a card
 * missing from a later list proves nothing about it (the scan simply judged other lines), and a section Save cannot
 * apply a rewrite: only the card's own Fix (the applied-fix ledger, with an Undo) settles it.
 */
export function isRejudgedBulletCard(id: string): boolean {
  return /^(?:education_issue|internship|experience|project)_\d+_sentence_weak_\d+$/.test(id);
}

// Suggestion sections that several editors share (see SUGGESTION_SECTION_MAP): model judgements about bullets,
// leadership and skills, not data one editor owns.
const SHARED_SUGGESTION_SECTIONS = ["ContentQuality", "content", "Leadership", "Skills"];
const SHARED_GROUP_EDITORS = ["WorkExperience", "Projects", "Internships"];

/**
 * The suggestion sections a Save of editor section `key` can resolve BY ITS OWN DATA. Saving Projects, Internships or
 * Work Experience also routes the shared ContentQuality / Leadership / Skills cards to that editor (so they can be
 * opened from it), but saving one of those editors says nothing about them: a Skills card went green, without an
 * Undo, because Projects was saved. They are settled by the confirm path (objective check) or by their own Fix.
 */
export function sectionsResolvedBySave(key: string): string[] {
  const sections = SUGGESTION_SECTION_MAP[key] ?? [key];
  return SHARED_GROUP_EDITORS.includes(key)
    ? sections.filter((section) => !SHARED_SUGGESTION_SECTIONS.includes(section))
    : sections;
}

/** Lower-cased and whitespace-collapsed. Bracketed text stays: it tells certificates apart ("AWS (SAA)" / "AWS (DVA)"). */
const certName = (value: string): string => value.replace(/\s+/g, " ").trim().toLowerCase();

const BRACKETED_TEXT = /\[[^\]]*\]|\([^)]*\)/g;

/**
 * The certificates a card's quoted name stands for. The full name decides; the name without its bracketed text
 * ("AWS" for "AWS (SAA)") is used only when the card's own name has none, and it then stands for every
 * certificate it fits, so two certificates that differ only in their brackets are never taken for one.
 */
function matchCertificates<T extends { name?: string }>(certificates: readonly T[], name: string): T[] {
  const exact = certificates.filter((cert) => certName(cert.name ?? "") === name);
  if (exact.length > 0 || /[[(]/.test(name)) return exact;
  return certificates.filter((cert) => certName((cert.name ?? "").replace(BRACKETED_TEXT, " ")) === name);
}

const entryLabelKey = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The words that say WHICH entry a card is about, read from its message: the quoted title ("Project 2 'Chat App'",
 * `"AWS (SAA)"`) or "Your B.Tech entry". The number in the id and in "Project 2" is a position the scan renumbers,
 * so it is not a label. A message with none of these (a bare "Project 2: No company.") names no entry.
 */
function entryLabels(message: string): string[] {
  const labels: string[] = [];
  const afterNumber = /\b(?:project|internship|experience|work experience|education|certification)\s+\d+\s*['"“‘]([^'"”’]+)['"”’]/i.exec(message);
  if (afterNumber) labels.push(afterNumber[1]);
  for (const quoted of message.matchAll(/"([^"]{2,})"/g)) labels.push(quoted[1]);
  const your = /\byour\s+(.+?)\s+entry\b/i.exec(message);
  if (your) labels.push(your[1]);
  return labels.map(entryLabelKey).filter((label) => label.length >= 2);
}

// The fields of each list that name an entry (what a card's label is compared with).
const ENTRY_NAME_FIELDS = {
  education: ["school", "degree"],
  projects: ["title"],
  internships: ["company", "role"],
  workExperience: ["company", "role"],
} as const;

/** Positions of the entries a card's label names: an entry's name equals the label, or one contains the other. */
function entriesNamedBy(entries: readonly unknown[], fields: readonly string[], labels: string[]): number[] {
  const hits: number[] = [];
  entries.forEach((entry, index) => {
    const row = entry as Record<string, unknown>;
    const names = fields.map((field) => entryLabelKey(typeof row?.[field] === "string" ? (row[field] as string) : "")).filter((name) => name.length >= 2);
    const named = names.some((name) => labels.some((label) =>
      name === label || (label.length >= 3 && name.includes(label)) || (name.length >= 3 && label.includes(name))));
    if (named) hits.push(index);
  });
  return hits;
}

/**
 * Does the saved resume itself show that this positional card is done? Read from the entry the card NAMES,
 * never from the number in its id (the scan renumbers them when an earlier entry is deleted):
 *  - a certificate year / issuer card is done when the certificate it quotes now has the field; the off-domain card
 *    is done when none of the certificates it lists remain (or, naming none, when no certificate is left);
 *  - an education / project / internship / experience field or date card is done when every entry its label names
 *    now holds the field. A card whose message names no entry cannot be tied to one, so it is never settled here.
 * Anything else (a skill that backs a certificate, a branch, a sentence rewrite) cannot be checked from the
 * resume, so a section Save alone never settles it.
 */
export function isCardSettledByResume(
  resumeData: ResumeData,
  suggestion: { id: string; message: string },
): boolean {
  const certificates = resumeData.certifications ?? [];
  if (suggestion.id === "certifications_off_domain") {
    const named = Array.from(suggestion.message.matchAll(/"([^"]+)"/g)).map((match) => certName(match[1])).filter(Boolean);
    if (named.length === 0) return certificates.every((cert) => !certName(cert.name ?? ""));
    return named.every((title) => matchCertificates(certificates, title).length === 0);
  }

  const card = parseEntryFieldCard(suggestion);
  // A certificate card names its certificate by the quoted title: the one rule shared with the confirm path.
  if (card?.kind === "certificate") return Boolean(entryFieldValue(resumeData, card));

  const dateCard = card ? null : parseEntryDateCard(suggestion.message);
  const target = card ?? dateCard;
  if (!target) return false;
  const list = "kind" in target ? (target.kind === "education" ? "education" : target.list) : target.list;
  const labels = entryLabels(suggestion.message);
  if (labels.length === 0) return false;
  const named = entriesNamedBy(resumeData[list] ?? [], ENTRY_NAME_FIELDS[list], labels);
  if (named.length === 0) return false;
  return named.every((index) => Boolean(
    card ? entryFieldValue(resumeData, { ...card, index } as EntryFieldCard) : entryDateValue(resumeData, { ...dateCard!, index }),
  ));
}
/** The name the certificate-only version had; the rule now covers every positional card. */
export const isCertificateCardSettledByResume = isCardSettledByResume;

/**
 * Selects the exact manual deductions that a section Save may confirm.
 * This is deliberately pure so Save behavior is regression-tested without
 * mounting the entire editor. A suggestion must belong to the editor section,
 * be objectively satisfied, and have a changed target value since modal open.
 */
export function getChangedSatisfiedManualSuggestions(
  resumeData: ResumeData,
  suggestions: Array<{ id: string; section: string; message: string; fix_type: string; status?: string }>,
  ownerSection: string,
  originalValues: Record<string, string>,
): Array<{ id: string; section: string; message: string; fix_type: string; status?: string }> {
  const sectionValues = SUGGESTION_SECTION_MAP[toSuggestionSectionKey(ownerSection)] ?? [];
  return suggestions.filter((suggestion) => {
    if (suggestion.status === "fixed" || suggestion.fix_type !== "manual" || !sectionValues.includes(suggestion.section)) {
      return false;
    }
    const currentValue = getSectionValue(resumeData, suggestion.section, suggestion, ownerSection);
    return isStructuralSuggestionSatisfied(resumeData, suggestion)
      && Boolean(currentValue.trim())
      && currentValue !== originalValues[suggestion.id];
  });
}
export interface ConfirmableSuggestion {
  id: string;
  section: string;
  message: string;
  fix_type: string;
  status?: string;
}

/**
 * A "add at least 3 soft skills" count card. The AI service's /enhance/apply
 * takes ONE soft skill name for it. The endpoint owns the canonical
 * `soft_skills` list, de-duplicates that one name, and recomputes the count;
 * these cards are therefore confirmed once per added chip, never from a
 * whole-section value. Same id/message test the AI service applies
 * (soft_skills_low, soft_skills_missing, skills_issue_* about soft skills).
 */
export function isSoftSkillSuggestion(suggestion: { id: string; message: string }): boolean {
  const id = suggestion.id.toLowerCase();
  return id.includes("soft_skill")
    || (id.startsWith("skills_issue_") && /soft skill/i.test(suggestion.message));
}

/**
 * The pending soft-skill card that a skill just added to `category` answers, if
 * any. Skills are added through their own endpoint (no section Save), so this
 * is how that add reaches /enhance/apply.
 */
export function findSoftSkillSuggestion<T extends ConfirmableSuggestion>(
  suggestions: T[],
  category: string,
): T | undefined {
  // "Soft Skills" / "soft_skills" only: an unanchored /soft/ also matched "Software Tools".
  if (!/^\s*soft[\s_-]*skills?\s*$/i.test(category)) return undefined;
  return suggestions.find((suggestion) =>
    suggestion.status !== "fixed"
    && suggestion.fix_type === "manual"
    && suggestion.section.toLowerCase() === "skills"
    && isSoftSkillSuggestion(suggestion),
  );
}

/**
 * Pending Manual Fix cards a just-saved section has objectively satisfied, with the
 * value to confirm each with (/enhance/apply).
 *
 * A card whose data-presence check passes is confirmed. A card that cannot be checked
 * objectively is confirmed only when it was explicitly targeted (its Manual Fix button was
 * clicked) and its field changed from the value it started with. Opening an editor or an
 * unrelated save never confirms a subjective card on its own. Used by both the debounced autosave and the explicit Save button:
 * the server's own rescore after a Save can be unavailable, and then this is the only
 * thing that clears the card.
 */
/**
 * Is `original` still the same pending card in `latest` (the cards as they are NOW)?
 *
 * A save can confirm several cards one after another. Each confirmation returns a fresh scan, and
 * careerbot-ai renumbers some ids between scans (Contact: once LinkedIn is fixed, `contact_issue_0`
 * names the GitHub problem). An id captured before the loop can therefore stop meaning what it meant,
 * and confirming it would put the value on the wrong field. Skip a card that is gone, already fixed,
 * or whose message changed.
 */
export function isSameCardStillPending(
  latest: ConfirmableSuggestion[],
  original: ConfirmableSuggestion,
): boolean {
  const current = latest.find((item) => item.id === original.id);
  return Boolean(current) && current!.status !== "fixed" && current!.message === original.message;
}

export function suggestionsToConfirm<T extends ConfirmableSuggestion>(
  savedResume: ResumeData,
  suggestions: T[],
  sectionName: string,
  pendingTarget?: { id: string; initialValue: string } | null,
): Array<{ suggestion: T; value: string; explicitlyTargeted: boolean }> {
  const mappedSections = SUGGESTION_SECTION_MAP[toSuggestionSectionKey(sectionName)] ?? [];
  const confirmable: Array<{ suggestion: T; value: string; explicitlyTargeted: boolean }> = [];
  for (const suggestion of suggestions) {
    if (suggestion.status === "fixed" || suggestion.fix_type !== "manual" || !mappedSections.includes(suggestion.section)) {
      continue;
    }
    // Confirmed per added chip (see findSoftSkillSuggestion); a whole-section
    // value would be stored as a single bogus soft skill.
    if (isSoftSkillSuggestion(suggestion)) continue;
    const value = getSectionValue(savedResume, suggestion.section, suggestion, sectionName).trim();
    const explicitlyTargeted = pendingTarget?.id === suggestion.id;
    // An objective card (a field that is now present, a section that now has content) is
    // confirmed whenever the saved data satisfies it, whether or not the value changed:
    // the card can be stale -- e.g. Location was saved earlier, the card was never
    // cleared, and re-entering the same text is not a "change". Only a card that cannot be
    // checked objectively needs the explicit-target rule: the user must have changed it.
    // A date card is objective too, but only the date itself can settle it: opening its entry and
    // changing (or merely re-saving) other text must not mark it Applied.
    const satisfied =
      isStructuralSuggestionSatisfied(savedResume, suggestion)
      || (explicitlyTargeted && value !== pendingTarget?.initialValue
        && !parseEntryDateCard(suggestion.message) && !parseEntryFieldCard(suggestion));
    if (value && satisfied) confirmable.push({ suggestion, value, explicitlyTargeted });
  }
  return confirmable;
}

/** Reads the current value of whatever field a suggestion targets, out of resumeData.
 * `suggestion` narrows generic sections (e.g. "Contact") to a specific field via its message. */
export function getSectionValue(
  resumeData: ResumeData,
  section: string,
  suggestion?: { id?: string; message: string },
  ownerSection?: string,
): string {
  const s = section.toLowerCase();
  // A card about one field of one entry is answered with that field's own value (see EntryFieldCard).
  const fieldCard = suggestion ? parseEntryFieldCard(suggestion) : null;
  if (fieldCard) return entryFieldValue(resumeData, fieldCard);
  const owner = ownerSection?.toLowerCase().replace(/\s+/g, "");
  if (["summary", "content"].includes(s)) {
    return resumeData.professionalSummary?.summary ?? "";
  }
  if (s === "contact") {
    const p = resumeData.personalInfo ?? {};
    if (suggestion) {
      const msg = suggestion.message.toLowerCase();
      if (msg.includes("github")) return p.githubUrl ?? "";
      if (msg.includes("linkedin")) return p.linkedinUrl ?? "";
      if (msg.includes("portfolio")) return p.portfolioUrl ?? "";
      if (msg.includes("email")) return p.email ?? "";
      if (msg.includes("phone")) return p.phone ?? "";
      if (msg.includes("location")) return p.location ?? "";
    }
    return [p.fullname, p.email, p.phone, p.location, p.linkedinUrl, p.githubUrl, p.portfolioUrl]
      .filter(Boolean).join(", ");
  }
  // A date card's value is the date itself (what /enhance/apply validates), not the section's text.
  const dateCard = suggestion ? parseEntryDateCard(suggestion.message) : null;
  if (dateCard) return entryDateValue(resumeData, dateCard);
  const isSkillDemonstration = s === "skills" && /['\"][^'\"]+['\"]\s+is listed but not demonstrated/i.test(suggestion?.message ?? "");
  if (isSkillDemonstration && owner === "projects") {
    return (resumeData.projects ?? [])
      .map(e => `${e.title ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (isSkillDemonstration && owner === "internships") {
    return (resumeData.internships ?? [])
      .map(e => `${e.company ?? ""} ${e.role ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (isSkillDemonstration && owner === "workexperience") {
    return (resumeData.workExperience ?? [])
      .map(e => `${e.company ?? ""} ${e.role ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (["skills", "keywords"].includes(s)) {
    if (resumeData.categorizedSkills) {
      return Object.values(resumeData.categorizedSkills).flat().join(", ");
    }
    return (resumeData.skills ?? []).join(", ");
  }
  // Leadership and ContentQuality are cross-cutting ATS categories. Resolve
  // them against the editor that owns the suggestion card; treating them as
  // Work Experience unconditionally made project/internship edits invisible.
  if (["contentquality", "content", "leadership"].includes(s) && owner === "projects") {
    return (resumeData.projects ?? [])
      .map(e => `${e.title ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (["contentquality", "content", "leadership"].includes(s) && owner === "internships") {
    return (resumeData.internships ?? [])
      .map(e => `${e.company ?? ""} ${e.role ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (["workexperience", "experience", "contentquality", "content", "leadership"].includes(s)) {
    return (resumeData.workExperience ?? [])
      .map(e => `${e.company ?? ""} ${e.role ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (s === "projects") {
    return (resumeData.projects ?? [])
      .map(e => `${e.title ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (s === "education") {
    const message = suggestion?.message.toLowerCase() ?? "";
    const idIndex = /^education_issue_(\d+)_/.exec(suggestion?.id ?? "");   // see isStructuralSuggestionSatisfied
    const entryMatch = message.match(/\bentry\s+(\d+)\b/i);
    const entry = resumeData.education?.[idIndex ? Number(idIndex[1]) : (entryMatch ? Number(entryMatch[1]) : 1) - 1];
    if (!entry) return "";

    // /enhance/apply writes one targeted value. Sending a whole education
    // entry (degree, school, and both dates) corrupts the target field and
    // makes the AI service reject or fail to resolve the deduction.
    if (/grade|gpa|cgpa|percentage|score/.test(message)) {
      return educationGradeText(entry);
    }
    if (/duration|both\s+start\s+and\s+end|start\s+and\s+end/.test(message)) {
      return [entry.startDate, entry.endDate].filter(Boolean).join(" - ");
    }
    if (/start\s+date/.test(message)) return entry.startDate ?? "";
    if (/passed[_\s-]?out|graduation|year|end\s+date|completion/.test(message)) {
      return entry.endDate ?? "";
    }
    // One value per card, never the degree and the school glued together: that text was sent as the branch, or as
    // the college name, and is not what either card asks for. The editor has no separate branch input, so the
    // branch is what the user wrote in the degree ("B.Tech Computer Science").
    const slug = /^education_issue_\d+_([a-z_]+)$/.exec(suggestion?.id ?? "")?.[1];
    if (slug === "institution") return (entry.school ?? "").trim();
    if (slug === "degree" || slug === "branch") return (entry.degree ?? "").trim();
    return `${entry.degree ?? ""} ${entry.school ?? ""}`.trim();
  }
  if (s === "certifications") {
    return (resumeData.certifications ?? []).map(e => e.name).filter(Boolean).join(", ");
  }
  if (s === "internships") {
    return (resumeData.internships ?? [])
      .map(e => `${e.company ?? ""} ${e.role ?? ""} ${e.description ?? ""}`.trim())
      .filter(Boolean).join(" ");
  }
  if (s === "achievements") {
    return (resumeData.achievements ?? []).map(e => `${e.title} ${e.description ?? ""}`).join(" ");
  }
  if (s === "awards") {
    return (resumeData.awards ?? []).map(e => e.title).filter(Boolean).join(", ");
  }
  if (s === "hobbies") {
    return (resumeData.hobbies ?? []).map(e => `${e.name} ${e.description ?? ""}`).join(" ");
  }
  if (s === "interests") {
    return (resumeData.interests ?? []).map(e => `${e.name} ${e.description ?? ""}`).join(" ");
  }
  if (["languages", "intelligencepenalty"].includes(s)) {
    return (resumeData.languages ?? []).map(e => `${e.name} ${e.proficiency ?? ""}`).join(", ");
  }
  if (s === "publications") {
    return (resumeData.publications ?? []).map(e => e.title).filter(Boolean).join(", ");
  }
  if (s === "volunteering") {
    return (resumeData.volunteering ?? [])
      .map(e => `${e.organization ?? ""} ${e.role ?? ""}`.trim())
      .filter(Boolean).join(", ");
  }
  if (s === "references") {
    return (resumeData.references ?? [])
      .map(e => `${e.name ?? ""} ${e.contact ?? ""}`.trim())
      .filter(Boolean).join(", ");
  }
  if (s === "patents") {
    return (resumeData.patents ?? []).map(e => e.title).filter(Boolean).join(", ");
  }
  return "";
}
