/**
 * Job Match's list of resumes parsed on this browser (b2c/jobmatch/wizard/savedResumes.ts), as far as the session is
 * concerned. The list names this account's files and holds their parser resume ids, but the localStorage key is not
 * tied to an account, so every session teardown removes it: an explicit sign-out (authApi.signOut), a session the
 * server ended on a request (foundation/http clearAllTokens) and one the background refresh found ended
 * (useTokenRefresh handleUserSessionExpired). Every sign-in drops it too (authApi.signIn and the Google / LinkedIn
 * success pages, admin and recruiter login), for a session that ended with no page open. The key lives here so
 * foundation code can clear it without importing feature code; savedResumes.ts re-exports it.
 */
export const JOB_MATCH_SAVED_RESUMES_KEY = "jm_savedResumes";

/** Set to a new value on every clear, so another tab sees a clear even when the list was already empty. Kept on purpose
 * across sessions: it holds no account data, and removing it on sign-out would hide that very clear from other tabs. */
const CLEARED_MARK_KEY = "jm_savedResumesCleared";
let clearsInThisTab = 0;

/**
 * Changes whenever the list is cleared, in this tab or in another one (a sign-in or a session end there clears the
 * shared key). A write that started before an await compares it first, so a resume parsed for the account that was
 * signed in when the parse began is not put back into the list after that account left.
 */
export function jobMatchSavedResumesClearMark(): string {
  let mark: string | null = null;
  try {
    if (typeof window !== "undefined") mark = window.localStorage.getItem(CLEARED_MARK_KEY);
  } catch {
    // storage blocked: only this tab's clears count
  }
  return `${clearsInThisTab}:${mark ?? ""}`;
}

/**
 * The part of a clear mark every tab shares: the stored value, without this tab's own count. The list is stored
 * together with the generation it was written for and counts only while that is still the current one. A clear and a
 * write in two tabs cannot be made one step, so nothing depends on their order: whenever the write lands, a list from
 * before the clear carries the old generation and is ignored.
 */
export function jobMatchSavedResumesGenerationOf(clearMark: string): string {
  return clearMark.slice(clearMark.indexOf(":") + 1);
}

/** Removes Job Match's saved-resumes list from localStorage. */
export function clearJobMatchSavedResumes(): void {
  clearsInThisTab += 1;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(JOB_MATCH_SAVED_RESUMES_KEY);
  } catch {
    // storage blocked: nothing was kept
  }
  // Separately, after the removal freed its space: a failed removal must not stop other tabs from seeing the clear.
  try {
    window.localStorage.setItem(CLEARED_MARK_KEY, `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  } catch {
    // Storage full: removing the mark still changes the generation (unless nothing was ever cleared here).
    try { window.localStorage.removeItem(CLEARED_MARK_KEY); } catch { /* blocked: only this tab's count moves */ }
  }
}
