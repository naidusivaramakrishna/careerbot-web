/**
 * What each resume's text looked like when it was first opened in this browser (see useChangedTextHighlights).
 * Kept apart from the hook so the code that replaces a resume (a new upload or scan) can forget it without
 * importing the preview.
 */

/** Key under which the browser keeps a resume's baseline, so the changed text is still green after a reload. */
export const CHANGED_TEXT_STORAGE_PREFIX = "ats-changed-text-baseline:";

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

/**
 * Remove every stored baseline from this browser (and forget the in-memory copies). Each one is the full text of a
 * resume as it was first opened here, keyed by resume id only (not by account), so every session teardown calls this:
 * an explicit sign-out (authApi.signOut) and a session the server ended (http.ts clearAllTokens).
 */
export const clearStoredChangedTextBaselines = (): void => {
  baselinesByResume.clear();
  try {
    if (typeof window === "undefined") return;
    const storage = window.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(CHANGED_TEXT_STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // storage blocked: nothing was kept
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
