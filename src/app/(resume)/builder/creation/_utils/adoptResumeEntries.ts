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
 * The form's entries are found in the resume's list where the editor wrote them, or, when something outside added,
 * removed or moved an entry, wherever they are now: an entry with the same id (a form entry that has one), else an
 * entry with the same content. A new entry takes the last such place (a sync puts local id-less entries after the server's); an edited
 * entry needs exactly one. An opened entry then takes the index it has in the resume's list (`openIndex` of the answer;
 * the caller moves its form there), so the entries keep the resume's order.
 *
 * `keepsOriginal`: the editor keeps the entry it opened for editing in `saved` (Education); the others take it out.
 * `listed`: the editor's own filter over a list, keeping the first of repeated entries (Education). It runs after the
 * cut, so a form entry identical to a saved one cuts the form's copy, never the saved one.
 * An outside change to the form's own entry is not taken over: the form wins. Nothing at all is taken over (the answer
 * is `saved` and `openIndex` as they were) when the form's entries cannot be found (an outside change to an id-less form
 * entry), or when a form entry found by its content has fewer copies in the resume than the editor wrote (one was
 * removed from outside, and nothing tells whether it was the form's or a saved one).
 * `reloaded`: the resume is the server's copy (reloadResumeFromServer, after an AI fix), which never holds an unsaved new
 * entry (auto-save leaves out entries without an id). A new entry's form that is not found is then simply not in it: the
 * resume's entries are all taken over and the form stays as it is (also for an opened entry the server's copy no longer
 * has: `openedRemoved`, the caller keeps the form as a new entry; an opened entry without an id was never in it and stays
 * opened, in its place among the saved entries the server never had). For an entry opened for editing, the answer also has
 * the server's copy of it (`opened`): the caller merges it into the form (mergeEdits), and Education's kept original is
 * that copy, so Back after the reload keeps the fix.
 */
export function adoptResumeEntriesAroundOpenForm<T extends { id?: string }>(
  saved: T[],
  fromResume: T[],
  written: T[] | null,
  open: T[],
  openIndex: number | null,
  keepsOriginal = false,
  listed: (entries: T[]) => T[] = (entries) => entries,
  reloaded = false,
  openedId?: string,
  openedOriginal?: T,
): { saved: T[]; openIndex: number | null; opened?: T; openedRemoved?: boolean } {
  const unchanged = { saved, openIndex };
  if (!written) return unchanged;
  const count = open.length;
  const writtenAt = openIndex === null ? written.length - count : Math.min(openIndex, written.length - count);
  if (writtenAt < 0) return unchanged;
  const formWritten = written.slice(writtenAt, writtenAt + count);
  const idOf = (entry: T | undefined) => (entry?.id ? String(entry.id) : "");
  const sameId = (entry: T, other: T | undefined) => idOf(entry) !== "" && idOf(entry) === idOf(other);
  const formIsAt = (at: number) =>
    at >= 0 && at + count <= fromResume.length
    && formWritten.every((entry, offset) => (idOf(entry) !== "" ? sameId(entry, fromResume[at + offset]) : same(fromResume[at + offset], entry)));
  const expected = openIndex === null ? fromResume.length - count : writtenAt;
  let at = formIsAt(expected) ? expected : -1;
  // An opened entry whose fields were all cleared has nothing to look for: it stays where it is.
  if (at < 0 && count > 0) {
    const places = fromResume.map((_, index) => index).filter(formIsAt);
    if (openIndex === null) at = places.length ? places[places.length - 1] : -1;
    else if (places.length === 1) at = places[0];
  }
  // After a reload a form that is not found is not in the server's copy: a new entry never is, an opened one was removed
  // (or, without an id, was never in it).
  // An opened entry whose fields were all cleared is looked for by its id (`openedId`); not found, it is handled as removed.
  const clearedAt = reloaded && openIndex !== null && count === 0 && openedId ? fromResume.findIndex((entry) => idOf(entry) === openedId) : -1;
  if (clearedAt >= 0) at = clearedAt;
  const formNotInReload = reloaded && (at < 0 || (openIndex !== null && count === 0 && clearedAt < 0));
  // An opened entry the server never had (no id) was not removed by it: it stays open, in its place among the entries the
  // server never had, so Back still puts it back. Handled as removed, Back dropped it from the resume. One the server's copy
  // holds under an id (the entry as opened, `openedOriginal`, is there without its id: saved before the id reached the
  // editor) is handled as before, so Back does not list it twice. Only an id this editor does not hold yet can be that
  // entry's: an id it already lists (or wrote) belongs to another entry, which may have the very same fields.
  const knownIds = new Set([...saved, ...written].map(idOf).filter((id) => id !== ""));
  const onServerUnderId = (entry: T | undefined) => entry !== undefined && fromResume.some((other) => idOf(other) !== "" && !knownIds.has(idOf(other)) && same({ ...other, id: undefined }, { ...entry, id: undefined }));
  const openedHasId = Boolean(openedId) || formWritten.some((entry) => idOf(entry) !== "") || onServerUnderId(openedOriginal);
  const openedRemoved = formNotInReload && openIndex !== null && openedHasId;
  const openedNotOnServer = formNotInReload && openIndex !== null && !openedHasId;
  if (formNotInReload) at = fromResume.length;
  if (at < 0) return unchanged;
  // Copies are counted without ids: a sync that gives a saved twin its id has removed nothing.
  const copies = (list: T[], entry: T) => withoutIds(list).filter((other) => same(other, { ...entry, id: undefined })).length;
  if (!formNotInReload && formWritten.some((entry) => idOf(entry) === "" && copies(fromResume, entry) < copies(written, entry))) {
    return unchanged;
  }
  const opened = clearedAt >= 0 || (reloaded && !formNotInReload && openIndex !== null && count === 1 && idOf(formWritten[0]) !== "") ? fromResume[at] : undefined;
  const without = (list: T[], from: number, n = count): T[] => [...list.slice(0, from), ...list.slice(from + n)];
  const restRaw = without(fromResume, at, clearedAt >= 0 ? 1 : count);
  const restWrittenRaw = without(written, writtenAt);
  let rest = listed(restRaw);
  let restWritten = listed(restWrittenRaw);
  // Where the form is in the filtered lists: the entries in front of it that `listed` keeps.
  const formPlace = listed(restRaw.slice(0, at)).length;
  const writtenPlace = listed(restWrittenRaw.slice(0, writtenAt)).length;
  if (openIndex !== null && keepsOriginal && saved[openIndex] !== undefined && !openedRemoved && !openedNotOnServer) {
    // The opened entry goes back where the form is.
    rest = [...rest.slice(0, formPlace), opened ?? saved[openIndex], ...rest.slice(formPlace)];
    restWritten = [...restWritten.slice(0, writtenPlace), saved[openIndex], ...restWritten.slice(writtenPlace)];
  }
  if (reloaded) {
    // The server's copy is the truth for every entry but the form's (it may also have removed some), plus the saved
    // entries it never had (no id: auto-save leaves them out). An opened entry it removed stays in the form as a new one.
    const others = keepsOriginal && openIndex !== null && !openedNotOnServer ? saved.filter((_, index) => index !== openIndex) : saved;
    // An opened entry the server never had keeps its place among the entries it never had (they follow the server's).
    const nextOpenIndex = openIndex === null || openedRemoved ? null
      : openedNotOnServer ? entriesAfterReload(others.slice(0, openIndex), rest).length
      : count > 0 || clearedAt >= 0 ? formPlace : openIndex;
    return { saved: entriesAfterReload(others, rest), openIndex: nextOpenIndex, opened, openedRemoved };
  }
  const adopted = adoptResumeEntries(saved, rest, restWritten);
  // The form moves to its place in the resume's list only when the list it goes into is in the resume's order.
  const inResumeOrder = same(withoutIds(adopted), withoutIds(rest));
  return { saved: adopted, openIndex: openIndex !== null && count > 0 && inResumeOrder ? formPlace : openIndex, opened };
}

/**
 * Whether the editor holds input the server does not have: a saved entry without an id (auto-save leaves those out), a
 * new entry's form with anything typed in it, or an opened entry (`opened`, null for a new one) without an id or
 * changed since it was opened. While it does, a server reload does not remount the editor (useModalMountVersion): the editor takes the reload
 * over itself and keeps that input.
 */
export function formHasDraft<T extends { id?: string }>(editing: T[], opened: T | null, empty: T, saved: T[]): boolean {
  if (saved.some((entry) => !entry.id)) return true;
  if (editing.length === 0) return false;
  // An opened entry without an id is not on the server either, changed or not.
  return opened ? !opened.id || !same(editing, [opened]) : editing.some((entry) => !same(entry, empty));
}

/** After a server reload: the server's entries, then the saved entries it never had (no id: auto-save leaves them out). */
export function entriesAfterReload<T extends { id?: string }>(saved: T[], fromServer: T[]): T[] {
  return [...fromServer, ...saved.filter((entry) => !entry.id && !fromServer.some((other) => same(other, entry)))];
}

/** The opened entry after a reload: each field the user changed since `base` keeps the form's value, the rest the server's. */
export function mergeEdits<T extends object>(base: T, form: T, server: T): T {
  const merged = { ...server };
  for (const key of Object.keys(form) as (keyof T)[]) {
    if (!same(form[key], base[key])) merged[key] = form[key];
  }
  return merged;
}
