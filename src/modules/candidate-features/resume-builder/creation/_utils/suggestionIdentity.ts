import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/doors/apiTypes";

/**
 * When is a card from a new scan the SAME suggestion as a card the page already shows?
 *
 * An id alone is not enough. careerbot-ai gives every scan its own numbering and reuses ids for
 * different problems: after the three off-domain certifications were dropped, `certifications_off_domain`
 * named a different one ("1 certification belongs to a different field ..."), and once Contact's LinkedIn
 * is fixed `contact_issue_0` names the GitHub problem. Matching by id made such a new, still-open problem
 * inherit the old card's "fixed" status and its Undo.
 *
 * Same id, and the same text. A card that carries `before_example` (the resume text it is about) is
 * compared by that: the page rewrites a fixed card's own `message` (the number the user typed replaces
 * "n+"), while `before_example` stays as the scan sent it. A card without one is compared by `message`.
 *
 * Two kinds of card are worded differently by every scan, so for them the text proves nothing, and the backend
 * (`_same_issue`) compares them the same way as below:
 *  - a certificate card (`cert_<n>_unbacked|year|issuer`) is about the certificate named in its quotes;
 *  - an entry-field card (`education_issue_<n>_<field>`, `internship|experience|project_<n>_<field>`) is identified
 *    by its id: the entry number and the field are in it, and the user's own edit rewrites the wording ("Your B.Tech
 *    entry" becomes "Your B.Tech computer science entry"). The entry number is a position, though, so after a delete the
 *    same id can name another entry. The backend compares the two numbered resumes for that; the page has only the
 *    text, so it keeps the id match unless the two cards name entries that contradict each other.
 */
const normalize = (value: string | null | undefined): string =>
  (value ?? "").replace(/\s+/g, " ").trim().toLowerCase();

type Identifiable = Pick<EnhancedSuggestion, "id" | "message" | "before_example">;

/**
 * The cards of a new scan that are not any card the page already shows (same id and same text). A fix
 * response that offers such cards means the scan changed under the user, so the list was refreshed.
 */
export const newlyOfferedSuggestions = <T extends Identifiable>(
  shown: readonly Identifiable[],
  fresh: readonly T[],
): T[] => fresh.filter(card => !shown.some(existing => isSameIssue(existing, card)));

/**
 * The same problem under a DIFFERENT id: the scan renumbered it. Ids that name a position (`education_issue_2_year`,
 * `cert_1_year`) shift when an entry earlier in the list is deleted, so the card the page shows as `..._2_year` comes
 * back as `..._1_year`. The old card is then missing from the new list, which says nothing about it being applied:
 * the very same text is still on offer, under its new id. Treating the omission as "applied" showed a card as
 * fixed beside its own pending copy.
 */
export const isRenumberedIssue = (a: Identifiable, b: Identifiable): boolean => {
  if (a.id === b.id) return false;
  const before = normalize(a.before_example);
  if (before !== normalize(b.before_example)) return false;
  // Quoting the same sentence is not enough: a weak-verb card and a missing-metric card about one bullet both
  // quote it, and they are two cards. A renumbered card keeps its kind, i.e. the id with its numbers removed.
  const sameMessage = normalize(a.message) === normalize(b.message);
  const sameEntryMessage = namesEntry(a.message) && namesEntry(b.message)
    && withoutEntryNumber(a.message) === withoutEntryNumber(b.message);
  return sameEntryMessage || (idFamily(a.id) === idFamily(b.id) && (before !== "" || sameMessage));
};

/** `project_2_company_missing` and `project_1_company_missing` are one family; `project_1_sentence_weak_0` is another. */
const idFamily = (id: string): string => id.replace(/\d+/g, "");

/**
 * Does the message say WHICH entry it is about ("Project 2 'Chat App': ...", `"AWS" has no year`, "Your B.Tech
 * entry ...")? Only then is it the same wording under a different entry number. A bare "Project 2: No company."
 * and "Project 1: No company." differ only by number and may be two different projects.
 */
const namesEntry = (message: string | null | undefined): boolean =>
  /\b(?:project|internship|experience|work experience|education|certification)\s+\d+\s*['"“‘]/i.test(message ?? "")
  || /"[^"]{2,}"/.test(message ?? "")
  || /\byour\s+.+?\s+entry\b/i.test(message ?? "");

const withoutEntryNumber = (message: string | null | undefined): string =>
  normalize(message).replace(/\b(project|internship|experience|work experience|education|certification)\s+\d+\b/g, "$1");

const CERTIFICATE_CARD = /^cert_\d+_[a-z_]+$/;
const ENTRY_FIELD_CARD = /^(?:education_issue|internship|experience|project)_\d+_(?!sentence_weak_)[a-z_]+$/;

/** The certificate a card names in quotes, without its [..] or (..) asides: the model words the rest differently per scan. */
const certificateNamed = (message: string | null | undefined): string => {
  const quoted = /"([^"]+)"/.exec(message ?? "");
  return quoted ? normalize(quoted[1].replace(/\[[^\]]*\]|\([^)]*\)/g, " ")) : "";
};

/** The entry a field card names: "Your B.Tech entry ..." or "Project 2 'Chat App': ...". "" when it names none. */
const entryNamed = (message: string | null | undefined): string => {
  const text = message ?? "";
  const named = /\byour\s+(.+?)\s+entry\b/i.exec(text)
    ?? /\b(?:project|internship|experience|work experience|education|certification)\s+\d+\s*['"“‘]([^'"”’]+)/i.exec(text);
  return named ? normalize(named[1]) : "";
};

/** Two cards that share a field-card id name the same entry unless the names contradict ("b.tech" vs "intermediate"). */
const entriesAgree = (a: string | null | undefined, b: string | null | undefined): boolean => {
  const first = entryNamed(a);
  const second = entryNamed(b);
  return !first || !second || first.includes(second) || second.includes(first);
};

export const isSameIssue = (a: Identifiable, b: Identifiable): boolean => {
  if (a.id !== b.id) return false;
  // The suggested summary is rewritten from the resume on every scan, so its text never matches twice;
  // what it asks for is the same whatever the wording, and its id is not renumbered (as the backend does).
  if (a.id.startsWith("suggested_summary_")) return true;
  if (CERTIFICATE_CARD.test(a.id)) {
    const named = certificateNamed(a.message);
    const namedNow = certificateNamed(b.message);
    if (named && namedNow) return named === namedNow;
  }
  if (ENTRY_FIELD_CARD.test(a.id)) return entriesAgree(a.message, b.message);
  const before = normalize(a.before_example);
  if (before !== normalize(b.before_example)) return false;
  return before !== "" || normalize(a.message) === normalize(b.message);
};
