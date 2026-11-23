/**
 * Remembers where the user last was in the ATS Scan and Resume Builder areas, for the lifetime of the browser
 * tab (sessionStorage), so the sidebar can take them back to it instead of to the start of the flow.
 * Job Match restores its results the same way (jm_* keys).
 *
 * Only a path is stored, never resume content: the resume and its scan stay on the server and in the
 * scan cache. Both keys are cleared on sign-out (see signOut in authApi.ts).
 */

import { findStoredAtsReport } from "@/lib/atsAnalysisStore";

/** The last resume page the user was on: the builder's list / start page, or the editor of a resume. */
export const LAST_RESUME_PATH_KEY = "last_resume_path";
export const LAST_ATS_PATH_KEY = "last_ats_path";

const ATS_ENTRY_PATH = "/atslogin";
const ATS_REPORT_PATH = "/atslogin/report";

/** Both keys, for the sign-out sweep. */
export const RESUME_NAV_MEMORY_KEYS = [LAST_RESUME_PATH_KEY, LAST_ATS_PATH_KEY] as const;

function remember(key: string, value: string): void {
  try { sessionStorage.setItem(key, value); } catch { /* storage unavailable: the sidebar just starts at the entry page */ }
}

function recall(key: string): string | null {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

/**
 * Query parameters that describe the resume itself and so come back with it. The editor is also opened with one-time
 * parameters (the ATS Fix button's from_ats / open_section, the cover letter's return_to): replaying those later would
 * force the Editor tab and reopen the section ATS picked, so they are not kept.
 */
const RESUME_PATH_KEPT_PARAMS = ["source"] as const;

/** The builder page the user is on (the resume list, or the editor with the resume's own query, e.g. ?source=enhanced). */
export function rememberResumePath(pathname: string, search = ""): void {
  const given = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const name of RESUME_PATH_KEPT_PARAMS) {
    const value = given.get(name);
    if (value !== null) kept.set(name, value);
  }
  const query = kept.toString();
  remember(LAST_RESUME_PATH_KEY, query ? `${pathname}?${query}` : pathname);
}

export function recallResumePath(): string | null {
  return recall(LAST_RESUME_PATH_KEY);
}

/** The ATS page the user is on: the upload page, or a scan's breakdown report. */
export function rememberAtsPath(pathname: string, search = ""): void {
  remember(LAST_ATS_PATH_KEY, pathname + search);
}

/**
 * Whether a scan the report can show is still stored. The report page decides with the same lookup, so a cache entry
 * it would refuse (corrupt, or another resume's scan) sends the user to the upload page, not to "No Report Found".
 */
function hasStoredScan(resumeId: string | null): boolean {
  return findStoredAtsReport(resumeId) !== null;
}

/**
 * Where "ATS Scan" should take the user. Back to the breakdown they were looking at, if its scan is still
 * stored; otherwise (never scanned, chose "Scan another", signed out) the upload page.
 */
export function resolveAtsEntryPath(fallback: string = ATS_ENTRY_PATH): string {
  const last = recall(LAST_ATS_PATH_KEY);
  if (!last) return fallback;

  // Only ever restore our own report route; the stored value is never trusted as a destination.
  let url: URL;
  try { url = new URL(last, "http://local.invalid"); } catch { return fallback; }
  if (url.origin !== "http://local.invalid" || url.pathname !== ATS_REPORT_PATH) return fallback;

  const resumeId = url.searchParams.get("resume_id");
  if (!hasStoredScan(resumeId)) return fallback;
  return resumeId ? `${ATS_REPORT_PATH}?resume_id=${encodeURIComponent(resumeId)}` : ATS_REPORT_PATH;
}
