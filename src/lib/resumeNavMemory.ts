/**
 * Remembers where the user last was in the ATS Scan and Resume Builder areas, for the lifetime of the browser
 * tab (sessionStorage), so the sidebar can take them back to it instead of to the start of the flow.
 * Job Match restores its results the same way (jm_* keys).
 *
 * Only a path is stored, never resume content: the resume and its scan stay on the server and in the
 * scan cache. Both keys are cleared on sign-out (see signOut in authApi.ts).
 *
 * Each path is stored with the account it was recorded for, and is only restored for that same account. sessionStorage
 * belongs to the tab, not to the account: another tab can sign out and sign a different account in on the same cookies,
 * and this tab's sign-out sweep never runs. The sidebar and the editor layout read the signed-in account fresh from the
 * server (fetchSignedInUserId) to record and to restore; another account's entry is dropped, never followed.
 */

import { findStoredAtsReport } from "@/lib/atsAnalysisStore";

/** The last resume page the user was on: the builder's list / start page, or the editor of a resume. */
export const LAST_RESUME_PATH_KEY = "last_resume_path";
export const LAST_ATS_PATH_KEY = "last_ats_path";

const ATS_ENTRY_PATH = "/atslogin";
const ATS_REPORT_PATH = "/atslogin/report";

/** Both keys, for the sign-out sweep. */
export const RESUME_NAV_MEMORY_KEYS = [LAST_RESUME_PATH_KEY, LAST_ATS_PATH_KEY] as const;

function forget(key: string): void {
  try { sessionStorage.removeItem(key); } catch { /* storage unavailable: nothing stored */ }
}

/**
 * Records `path` for `account`. With no known account nothing is written; an older entry stays, and is still only
 * restored for the account that recorded it.
 */
function remember(key: string, path: string, account: string | null): void {
  if (!account) return;
  try { sessionStorage.setItem(key, JSON.stringify({ account, path })); } catch { /* storage unavailable: the sidebar just starts at the entry page */ }
}

/**
 * The path recorded for `account`, or null. An entry recorded for another account, or one without an account (an older
 * plain path, a tampered value), is removed. With no known account (it could not be resolved) nothing is restored.
 */
function recall(key: string, account: string | null): string | null {
  if (!account) return null;
  let raw: string | null;
  try { raw = sessionStorage.getItem(key); } catch { return null; }
  if (raw === null) return null;
  try {
    const entry = JSON.parse(raw) as unknown;
    if (entry && typeof entry === "object") {
      const { account: owner, path } = entry as { account?: unknown; path?: unknown };
      if (owner === account && typeof path === "string") return path;
    }
  } catch { /* not an entry this module wrote */ }
  forget(key);
  return null;
}

/**
 * The signed-in account's id, read from the server each time (the httpOnly access-token cookie, verified by
 * /api/auth/stream-token), or null when it cannot be resolved. Not cached: the cookie changes when another tab signs a
 * different account in, while this tab's module state still describes the previous one.
 */
export async function fetchSignedInUserId(): Promise<string | null> {
  try {
    const res = await fetch("/api/auth/stream-token", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { user_id?: unknown };
    return typeof data.user_id === "string" && data.user_id ? data.user_id : null;
  } catch {
    return null;
  }
}

/**
 * Query parameters that describe the resume itself and so come back with it. The editor is also opened with one-time
 * parameters (the ATS Fix button's from_ats / open_section, the cover letter's return_to): replaying those later would
 * force the Editor tab and reopen the section ATS picked, so they are not kept.
 */
const RESUME_PATH_KEPT_PARAMS = ["source"] as const;

/**
 * The builder page `account` is on (the resume list, or the editor with the resume's own query, e.g. ?source=enhanced).
 */
export function rememberResumePath(account: string | null, pathname: string, search = ""): void {
  const given = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const name of RESUME_PATH_KEPT_PARAMS) {
    const value = given.get(name);
    if (value !== null) kept.set(name, value);
  }
  const query = kept.toString();
  remember(LAST_RESUME_PATH_KEY, query ? `${pathname}?${query}` : pathname, account);
}

/** The last resume page `account` was on, or null (none, another account's, or the account is unknown). */
export function recallResumePath(account: string | null): string | null {
  return recall(LAST_RESUME_PATH_KEY, account);
}

/** The ATS page `account` is on: the upload page, or a scan's breakdown report. */
export function rememberAtsPath(account: string | null, pathname: string, search = ""): void {
  remember(LAST_ATS_PATH_KEY, pathname + search, account);
}

/**
 * Whether a scan the report can show is still stored. The report page decides with the same lookup, so a cache entry
 * it would refuse (corrupt, or another resume's scan) sends the user to the upload page, not to "No Report Found".
 */
function hasStoredScan(resumeId: string | null): boolean {
  return findStoredAtsReport(resumeId) !== null;
}

/**
 * Where "ATS Scan" should take `account`. Back to the breakdown they were looking at, if its scan is still
 * stored; otherwise (never scanned, chose "Scan another", signed out, another account's report) the upload page.
 */
export function resolveAtsEntryPath(account: string | null, fallback: string = ATS_ENTRY_PATH): string {
  const last = recall(LAST_ATS_PATH_KEY, account);
  if (!last) return fallback;

  // Only ever restore our own report route; the stored value is never trusted as a destination.
  let url: URL;
  try { url = new URL(last, "http://local.invalid"); } catch { return fallback; }
  if (url.origin !== "http://local.invalid" || url.pathname !== ATS_REPORT_PATH) return fallback;

  const resumeId = url.searchParams.get("resume_id");
  if (!hasStoredScan(resumeId)) return fallback;
  return resumeId ? `${ATS_REPORT_PATH}?resume_id=${encodeURIComponent(resumeId)}` : ATS_REPORT_PATH;
}
