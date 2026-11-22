/**
 * What each resume's text looked like when it was first opened in this browser (see useChangedTextHighlights).
 * Kept apart from the hook so the code that replaces a resume (a new upload or scan) can forget it without
 * importing the preview.
 */

import { CHANGED_TEXT_STORAGE_PREFIX } from "@/modules/foundation/session";

/**
 * Key under which the browser keeps a resume's baseline, so the changed text is still green after a reload. Defined in
 * foundation/session (resumeTextBaselines), whose clearStoredResumeTextBaselines removes them on every session teardown.
 */
export { CHANGED_TEXT_STORAGE_PREFIX };

/** How often each line of text was in the resume when it was first opened, per resume (kept in memory). */
export const baselinesByResume = new Map<string, Map<string, number>>();

/** Forget what a resume looked like when it was opened (a new upload or scan replaces its data). */
export const forgetChangedTextFor = (resumeKey: string): void => {
  baselinesByResume.delete(resumeKey);
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey);
  } catch {
    // ignore
  }
};

/** Test hook: forget every recorded baseline (and, unless `keepStored`, what was kept in the browser). */
export const resetChangedTextBaselines = (options: { keepStored?: boolean } = {}): void => {
  baselinesByResume.clear();
  if (options.keepStored) return;
  try {
    if (typeof window === "undefined") return;
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(CHANGED_TEXT_STORAGE_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
};
