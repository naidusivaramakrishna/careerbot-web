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

/** Set to a new value on every clear, so another tab sees a clear even when the list was already empty. */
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

/** Removes Job Match's saved-resumes list from localStorage. */
export function clearJobMatchSavedResumes(): void {
  clearsInThisTab += 1;
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(JOB_MATCH_SAVED_RESUMES_KEY);
    window.localStorage.setItem(CLEARED_MARK_KEY, `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  } catch {
    // storage blocked: nothing was kept
  }
}
