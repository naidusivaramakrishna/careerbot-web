/**
 * The resume builder's changed-text baselines, as far as the session is concerned.
 *
 * The builder (useChangedTextHighlights) keeps, per resume, the full text of the resume as it was first opened in this
 * browser, under `CHANGED_TEXT_STORAGE_PREFIX + <resume id>`. The key carries the resume id only, not the account, so
 * every session teardown removes them: an explicit sign-out (authApi.signOut) and a session the server ended
 * (foundation/http clearAllTokens). The prefix lives here so foundation code can sweep the keys without importing
 * feature code; the builder re-exports it from its own changedTextBaselines util.
 */
export const CHANGED_TEXT_STORAGE_PREFIX = "ats-changed-text-baseline:";

/**
 * Removes every stored changed-text baseline from localStorage. The builder's in-memory copies are left alone on
 * purpose: while they exist the builder never writes a baseline again, so a builder page still open during the
 * teardown cannot put the text back before it navigates away.
 */
export function clearStoredResumeTextBaselines(): void {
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
}
