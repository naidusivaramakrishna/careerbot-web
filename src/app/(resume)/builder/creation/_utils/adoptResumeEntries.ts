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
 * The caller does not call this while an entry with data is open in the editor.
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
