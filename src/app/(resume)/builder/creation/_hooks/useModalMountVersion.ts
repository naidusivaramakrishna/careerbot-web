import { useState } from "react";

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
 */
export function useModalMountVersion(
  openModalSection: string | null,
  enhancedDataVersion: number,
  serverReloadVersion = 0,
): number {
  const [snapshot, setSnapshot] = useState({ section: openModalSection, version: enhancedDataVersion, reload: serverReloadVersion });
  if (snapshot.section !== openModalSection || snapshot.reload !== serverReloadVersion) {
    // The reload's own enhancedDataVersion bump makes this version differ from the open editor's, so its key changes.
    // Should the two counters ever arrive in different renders, the max keeps the key moving forward.
    const version = snapshot.section === openModalSection ? Math.max(enhancedDataVersion, snapshot.version + 1) : enhancedDataVersion;
    setSnapshot({ section: openModalSection, version, reload: serverReloadVersion });
    return version;
  }
  return snapshot.version;
}
