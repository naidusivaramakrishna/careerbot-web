/**
 * The saved entries a section editor lists after the resume's own entries changed from outside the editor.
 *
 * A section editor keeps its own list of saved entries and writes that list back to the resume on every change. When the
 * resume changes from elsewhere (an enhancer fix writes an education end year or adds a certificate; the page is
 * reloaded from the server) the editor's list has to take that over. If it only copied the ids, the list kept the entries
 * as they were before the fix: the card showed no end year, and the editor's next write-back (an entry opened and saved,
 * the ids of a reload arriving) put the old entries back into the resume and undid the fix.
 *
 * `fromResume` is the resume's entries as the editor would list them (the same filter it applies when it opens).
 * `written` is the list this editor itself last put into the resume (in the same shape), or null before it wrote any.
 * Three cases, told apart by comparing the resume with `written`:
 *  - the resume is what this editor wrote: nothing came from outside, keep `saved` (this is what stops a delete that is
 *    still on its way, or an entry the user just saved, from being replaced by an older copy);
 *  - the resume differs only by ids: the backend assigned them after a save. Copy the ids onto entries that have none,
 *    and only when both lists have the same length, as before. An entry the user has removed never comes back this way;
 *  - anything else changed from outside (a fix, a reload): take the resume's entries over.
 * An empty answer never empties the list: removing the last entry belongs to the editor's own Delete.
 * While an entry with data is open in the editor, the caller uses adoptResumeEntriesAroundOpenForm (below).
 */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const withoutIds = <T extends { id?: string }>(list: T[]) => list.map((entry) => ({ ...entry, id: undefined }));

export function adoptResumeEntries<T extends { id?: string }>(saved: T[], fromResume: T[], written: T[] | null = null): T[] {
  if (fromResume.length === 0) return saved;
  if (written && same(fromResume, written)) return saved;
  if (written && same(withoutIds(fromResume), withoutIds(written))) {
    if (fromResume.length !== saved.length) return saved;
    let changed = false;
    const next = saved.map((entry, index) => {
      const id = fromResume[index]?.id;
      if (id && !entry.id) {
        changed = true;
        return { ...entry, id };
      }
      return entry;
    });
    return changed ? next : saved;
  }
  return same(fromResume, saved) ? saved : fromResume;
}

/**
 * adoptResumeEntries for an editor whose form has data in it. The resume then holds the editor's saved entries with the
 * form's entries (`open`, the ones with data) in them: appended for a new entry (`openIndex` null), or at `openIndex`
 * for an entry opened for editing. Skipping the takeover in that state dropped an outside fix for good: the next
 * keystroke wrote the old saved entries back over it. Here only the form's own entries are protected: they are cut out
 * of the resume's list (and of `written`) and the rest is taken over as usual.
 *
 * `keepsOriginal`: the editor keeps the entry it opened for editing in `saved` (Education); the others take it out.
 * When the form's entries cannot be told apart in the resume's list, `saved` is returned unchanged, as before:
 *  - new entry: the resume's last entries must be exactly what the editor wrote for the form (a sync keeps local
 *    id-less entries as they are and puts them after the server's);
 *  - edited entry: the list must have the length the editor wrote (nothing added or removed from outside), every entry
 *    with an id must be where the editor wrote it, and the form's slot must hold the form's entry (same content or id).
 */
export function adoptResumeEntriesAroundOpenForm<T extends { id?: string }>(
  saved: T[],
  fromResume: T[],
  written: T[] | null,
  open: T[],
  openIndex: number | null,
  keepsOriginal = false,
): T[] {
  if (!written) return saved;
  const count = open.length;
  let at: number;
  if (openIndex === null) {
    at = fromResume.length - count;
    const writtenAt = written.length - count;
    if (at < 0 || writtenAt < 0 || !same(fromResume.slice(at), written.slice(writtenAt))) return saved;
  } else {
    if (fromResume.length !== written.length) return saved;
    at = Math.min(openIndex, fromResume.length - count);
    if (at < 0) return saved;
    // The entries must still be where the editor wrote them: an entry with an id at another position (a reorder from
    // outside) would make the cut take a saved entry instead of the form's.
    const idOf = (entry: T | undefined) => (entry?.id ? String(entry.id) : "");
    if (fromResume.some((entry, index) => idOf(entry) && idOf(written[index]) && idOf(entry) !== idOf(written[index]))) return saved;
    for (let index = at; index < at + count; index++) {
      const isFormEntry = same(fromResume[index], written[index]) || (idOf(written[index]) !== "" && idOf(written[index]) === idOf(fromResume[index]));
      if (!isFormEntry) return saved;
    }
  }
  const cut = (list: T[], from: number): T[] => {
    const rest = [...list.slice(0, from), ...list.slice(from + count)];
    if (openIndex !== null && keepsOriginal && saved[openIndex] !== undefined) rest.splice(openIndex, 0, saved[openIndex]);
    return rest;
  };
  const writtenAt = openIndex === null ? written.length - count : at;
  return adoptResumeEntries(saved, cut(fromResume, at), cut(written, writtenAt));
}
