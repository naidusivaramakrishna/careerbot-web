/**
 * Remembers where the user last was in the ATS Scan and Resume Builder areas, for the lifetime of the browser
 * tab (sessionStorage), so the sidebar can take them back to it instead of to the start of the flow.
 * Job Match restores its results the same way (jm_* keys).
 *
 * Only a path is stored, never resume content: the resume and its scan stay on the server and in the
 * scan cache. Both keys are cleared on sign-out (see signOut in authApi.ts).
 */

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

/** The builder page the user is on (the resume list, or the editor with the query it was opened with). */
export function rememberResumePath(pathname: string, search = ""): void {
  remember(LAST_RESUME_PATH_KEY, pathname + search);
}

export function recallResumePath(): string | null {
  return recall(LAST_RESUME_PATH_KEY);
}

/** The ATS page the user is on: the upload page, or a scan's breakdown report. */
export function rememberAtsPath(pathname: string, search = ""): void {
  remember(LAST_ATS_PATH_KEY, pathname + search);
}

/** Whether a scan the report can show is still stored (the report reads these same keys). */
function hasStoredScan(resumeId: string | null): boolean {
  const read = (key: string): string | null => {
    for (const store of [() => localStorage, () => sessionStorage]) {
      try {
        const value = store().getItem(key);
        if (value !== null) return value;
      } catch { /* try the next storage */ }
    }
    return null;
  };

  if (!resumeId) return read("atsAnalysisData") !== null;
  if (read(`atsAnalysis_${resumeId}`) !== null) return true;
  // The report also falls back to the latest scan when it belongs to the same resume.
  const latest = read("atsAnalysisData");
  if (latest === null) return false;
  try { return (JSON.parse(latest) as { resume_id?: unknown } | null)?.resume_id === resumeId; } catch { return false; }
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
