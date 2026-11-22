import { useEffect, useState } from "react";

/**
 * The data version to key EditorTab's open section editor on
 * (`key={`${openModalSection}-${version}`}`), so the editor remounts with
 * fresh data every time a section is opened -- but never while it stays open.
 *
 * It must NOT track the live `enhancedDataVersion`: that counter also bumps
 * whenever this same section's own debounced auto-save round-trips, seconds
 * after any edit, and a remount resets the section's local edit state (e.g.
 * which entry is being edited).
 *
 * The snapshot is taken DURING the render in which `openModalSection`
 * changes (React's "store information from previous renders" pattern). It
 * used to be written into a ref by an effect, i.e. after the first render of
 * the newly opened modal, so that render still used the previous open's
 * version and the next re-render (a keystroke, the auto-save indicator, a
 * sync) changed the key and remounted the editor mid-edit (#83 review P1-3).
 */
/*
 * `serverReloadVersion` is the one exception: it moves only when the provider replaced the resume with the server's
 * copy after a change the server made on its own (an AI score fix, reloadResumeFromServer), never on an auto-save.
 * An editor left open behind the Score tab still holds the entries from before that fix; keeping it mounted would let
 * its next edit or Save write them back and undo the fix. So a server reload remounts the open editor from the fresh
 * data, once per reload.
 * Except while `openFormHasDraft`: the open editor reported unsaved input in its form (useReportFormDraft), which a remount
 * would throw away. Such an editor takes the reload over itself (adoptResumeEntriesAroundOpenForm with `reloaded`) and
 * keeps its form, so the key stays.
 */
export function useModalMountVersion(
  openModalSection: string | null,
  enhancedDataVersion: number,
  serverReloadVersion = 0,
  openFormHasDraft = false,
): number {
  const [snapshot, setSnapshot] = useState({ section: openModalSection, version: enhancedDataVersion, reload: serverReloadVersion });
  if (snapshot.section === openModalSection && snapshot.reload !== serverReloadVersion && openFormHasDraft) {
    setSnapshot({ ...snapshot, reload: serverReloadVersion });
    return snapshot.version;
  }
  if (snapshot.section !== openModalSection || snapshot.reload !== serverReloadVersion) {
    // The reload's own enhancedDataVersion bump makes this version differ from the open editor's, so its key changes.
    // Should the two counters ever arrive in different renders, the max keeps the key moving forward.
    const version = snapshot.section === openModalSection ? Math.max(enhancedDataVersion, snapshot.version + 1) : enhancedDataVersion;
    setSnapshot({ section: openModalSection, version, reload: serverReloadVersion });
    return version;
  }
  return snapshot.version;
}

/** A section editor tells EditorTab whether its form holds unsaved input (see useModalMountVersion); false once it unmounts. */
export function useReportFormDraft(onDraftChange: ((hasDraft: boolean) => void) | undefined, hasDraft: boolean): void {
  useEffect(() => {
    onDraftChange?.(hasDraft);
    return () => onDraftChange?.(false);
  }, [onDraftChange, hasDraft]);
}

/**
 * A server reload and the open entry section of an editor that does not take reloads over itself (see EditorTab).
 * `unsaved`: the section holds entries the server has never had (auto-save leaves out entries without an id), which a
 * remount would drop. `keep`: the reload did not change the section's other entries, so the editor can stay mounted and
 * its entries be put back (nothing of the fix is in this section).
 */
export function reloadAndOpenSection(live: unknown, fresh: unknown): { unsaved: boolean; keep: boolean } {
  if (!Array.isArray(live) || !Array.isArray(fresh)) return { unsaved: false, keep: false };
  const sent = live.filter((entry) => Boolean((entry as { id?: unknown } | null)?.id));
  const unsaved = sent.length < live.length;
  return { unsaved, keep: unsaved && JSON.stringify(sent) === JSON.stringify(fresh) };
}
