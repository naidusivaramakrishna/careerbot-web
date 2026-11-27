/**
 * The entries a multi-entry section holds while one of them is open in its editor.
 *
 * Opening a saved entry takes it out of `saved` and into `editing`. The section writes
 * `saved + editing` to the resume on every change (live preview and autosave), so the open
 * entry must go back where it was taken from. Appending it moved it to the end of the list, and
 * the ATS suggestions name an entry by its position (`cert_0_year`), so after an edit they
 * pointed at a different entry.
 *
 * `originalIndex` is where the open entry came from; null means a new entry, which goes last.
 */
export const entriesWithEditingInPlace = <T>(
  saved: readonly T[],
  editing: readonly T[],
  originalIndex: number | null,
): T[] => {
  if (editing.length === 0) return [...saved];
  if (originalIndex === null || originalIndex < 0) return [...saved, ...editing];
  const at = Math.min(originalIndex, saved.length);
  return [...saved.slice(0, at), ...editing, ...saved.slice(at)];
};
