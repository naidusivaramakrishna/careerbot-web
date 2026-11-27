/**
 * Job Match's list of resumes parsed on this browser (b2c/jobmatch/wizard/savedResumes.ts), as far as the session is
 * concerned. The list names this account's files and holds their parser resume ids, but the localStorage key is not
 * tied to an account, so every session teardown removes it: an explicit sign-out (authApi.signOut), a session the
 * server ended on a request (foundation/http clearAllTokens) and one the background refresh found ended
 * (useTokenRefresh handleUserSessionExpired). Every sign-in drops it too (authApi.signIn and the Google / LinkedIn
 * success pages), for a session that ended with no page open. The key lives here so foundation code can clear it without importing
 * feature code; savedResumes.ts re-exports it.
 */
export const JOB_MATCH_SAVED_RESUMES_KEY = "jm_savedResumes";

/** Removes Job Match's saved-resumes list from localStorage. */
export function clearJobMatchSavedResumes(): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(JOB_MATCH_SAVED_RESUMES_KEY);
  } catch {
    // storage blocked: nothing was kept
  }
}
