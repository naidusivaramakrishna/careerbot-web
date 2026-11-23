/**
 * The sign-out side of resumeNavMemory.ts: its keys, and forgetting them. No imports of the API modules on purpose:
 * authApi's sign-out sweep calls this, and resumeNavMemory.ts reads the signed-in account through authApi
 * (refreshAccessToken), so authApi must not import resumeNavMemory.ts back.
 */
import { onAccountChanged } from "@/lib/accountChange";

/** The last resume page the user was on: the builder's list / start page, or the editor of a resume. */
export const LAST_RESUME_PATH_KEY = "last_resume_path";
export const LAST_ATS_PATH_KEY = "last_ats_path";

/** Both keys, for the sign-out sweep. */
export const RESUME_NAV_MEMORY_KEYS = [LAST_RESUME_PATH_KEY, LAST_ATS_PATH_KEY] as const;

let clearedGeneration = 0;
// A sign-in or sign-out in this page (no reload) ends the visits started before it, as clearResumeNavMemory does.
onAccountChanged(() => { clearedGeneration += 1; });

/** Changes whenever the memory is cleared or the account changes in this page: a visit from before is not written. */
export function resumeNavMemoryGeneration(): number {
  return clearedGeneration;
}

/** Sign-out / session end: forget both pages, and any visit still waiting for its account check. */
export function clearResumeNavMemory(): void {
  clearedGeneration += 1;
  RESUME_NAV_MEMORY_KEYS.forEach((key) => {
    try { sessionStorage.removeItem(key); } catch { /* storage unavailable: nothing stored */ }
  });
}
