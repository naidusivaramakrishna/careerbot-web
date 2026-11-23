/**
 * Remembers where the user last was in the ATS Scan and Resume Builder areas, for the lifetime of the browser
 * tab (sessionStorage), so the sidebar can take them back to it instead of to the start of the flow.
 * Job Match restores its results the same way (jm_* keys).
 *
 * Only a path is stored, never resume content: the resume and its scan stay on the server and in the
 * scan cache. Both keys are cleared on sign-out (see signOut in authApi.ts). The scan owners (atsAnalysisStore.ts) stay,
 * like the scans they describe: they only ever name the account a scan was made for.
 *
 * Each path is stored with the account it was recorded for, and is only restored for that same account. sessionStorage
 * belongs to the tab, not to the account: another tab can sign out and sign a different account in on the same cookies,
 * and this tab's sign-out sweep never runs. The sidebar and the editor layout read the signed-in account fresh from the
 * server (fetchSignedInUserId) to record and to restore; another account's entry is dropped, never followed.
 * The scans themselves live in localStorage, shared by every account in this browser, so an ATS report is only
 * recorded and reopened when its scan was made for the same account (the scan owners in atsAnalysisStore.ts).
 */

import { onAccountChanged } from "@/lib/accountChange";
import { atsScanOwner, atsScanStamp, findStoredAtsReport, recordAtsScanContested, recordAtsScanOwner } from "@/lib/atsAnalysisStore";

/** The last resume page the user was on: the builder's list / start page, or the editor of a resume. */
export const LAST_RESUME_PATH_KEY = "last_resume_path";
export const LAST_ATS_PATH_KEY = "last_ats_path";

const ATS_ENTRY_PATH = "/atslogin";
const ATS_REPORT_PATH = "/atslogin/report";
/** Base for parsing a stored path: anything that resolves to another origin is not one of our pages. */
const LOCAL_ORIGIN = "http://local.invalid";

/** Both keys, for the sign-out sweep. */
export const RESUME_NAV_MEMORY_KEYS = [LAST_RESUME_PATH_KEY, LAST_ATS_PATH_KEY] as const;

function forget(key: string): void {
  try { sessionStorage.removeItem(key); } catch { /* storage unavailable: nothing stored */ }
}

/**
 * Whether anything is remembered under `key`, or a visit is about to be, so a click with nothing to restore does not
 * wait on the account check.
 */
function hasEntry(key: string): boolean {
  if (key in pendingVisits) return true;
  try { return sessionStorage.getItem(key) !== null; } catch { return false; }
}

/**
 * Pending visits (recordResumeVisit / recordAtsVisit) wait for the account check. Only the newest visit to an area is
 * written, and none that started before the memory was cleared (sign-out): an older answer never overwrites a newer
 * page, and a visit from before sign-out is never written after it.
 */
const latestVisit: Record<string, number> = {};
/** Visits still waiting for their account check, per area: a click waits for them before it reads the memory. */
const pendingVisits: Record<string, Promise<void>> = {};
let clearedGeneration = 0;
// A sign-in or sign-out in this page (no reload) ends the visits started before it, as clearResumeNavMemory does.
onAccountChanged(() => { clearedGeneration += 1; });

/** Sign-out / session end: forget both pages, and any visit still waiting for its account check. */
export function clearResumeNavMemory(): void {
  clearedGeneration += 1;
  RESUME_NAV_MEMORY_KEYS.forEach(forget);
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
  // A stalled request must not leave a click or the report page waiting forever: after ACCOUNT_CHECK_TIMEOUT_MS the
  // account is unknown (null), as on any other failure.
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), ACCOUNT_CHECK_TIMEOUT_MS) : null;
  try {
    const res = await fetch("/api/auth/stream-token", { cache: "no-store", ...(controller ? { signal: controller.signal } : {}) });
    if (!res.ok) return null;
    const data = (await res.json()) as { user_id?: unknown };
    return typeof data.user_id === "string" && data.user_id ? data.user_id : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
const ACCOUNT_CHECK_TIMEOUT_MS = 5000;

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

/** Same-origin builder routes only: the stored value is never trusted as a destination. */
function isResumePath(pathname: string): boolean {
  return pathname === "/builder/start" || pathname === "/builder/start/list"
    || (pathname.startsWith("/builder/creation/") && pathname.length > "/builder/creation/".length);
}

/**
 * The last resume page `account` was on, or null (none, another account's, the account is unknown, or a value that is
 * not a builder page, which is removed).
 */
export function recallResumePath(account: string | null): string | null {
  const last = recall(LAST_RESUME_PATH_KEY, account);
  if (!last) return null;
  let url: URL | null = null;
  try { url = new URL(last, LOCAL_ORIGIN); } catch { /* not a path */ }
  if (!url || url.origin !== LOCAL_ORIGIN || !isResumePath(url.pathname)) {
    forget(LAST_RESUME_PATH_KEY);
    return null;
  }
  return url.pathname + url.search;
}

/** Whether a resume page is remembered at all (for any account). */
export function hasRememberedResumePath(): boolean {
  return hasEntry(LAST_RESUME_PATH_KEY);
}

/**
 * The ATS page `account` is on: the upload page, or a scan's breakdown report. A report whose scan was made for another
 * account (this tab still shows it after another tab signed a different account in) is not recorded for `account`.
 */
export function rememberAtsPath(account: string | null, pathname: string, search = ""): void {
  if (pathname === ATS_REPORT_PATH) {
    const scan = findStoredAtsReport(new URLSearchParams(search).get("resume_id"));
    const owner = scan ? atsScanOwner(scan) : null;
    if (owner !== null && owner !== account) return;
  }
  remember(LAST_ATS_PATH_KEY, pathname + search, account);
}

/** Whether an ATS page is remembered at all (for any account). */
export function hasRememberedAtsPath(): boolean {
  return hasEntry(LAST_ATS_PATH_KEY);
}

/**
 * Whether the scan the report would show for `resumeId` is still stored AND was made for `account`. The report page
 * picks the scan with the same lookup, so a cache entry it would refuse (corrupt, or another resume's scan) sends the
 * user to the upload page, not to "No Report Found"; a scan of another account, or one whose account is not known (an
 * older scan), is never reopened from the sidebar.
 */
function hasOwnStoredScan(resumeId: string | null, account: string): boolean {
  const scan = findStoredAtsReport(resumeId);
  return scan !== null && atsScanOwner(scan) === account;
}

/**
 * Call when a scan starts; call what it returns with the stored scan once it is stored. The scan is recorded as the
 * account's only when the account signed in as the scan started is still the one signed in after it. A scan during
 * which another tab signed a different account in, or whose account could be read at only one end, is recorded as
 * contested: neither the sidebar nor the report page shows it to anyone. A scan already recorded keeps its record; one
 * made while signed out throughout gets none.
 * (The "before" read is made on every scan attempt: it is what tells an account change apart.)
 */
const pendingClaims: Record<string, Promise<void>> = {};
export function startAtsScanClaim(): (scan: unknown) => void {
  const startedFor = fetchSignedInUserId();
  return (scan) => {
    const stamp = atsScanStamp(scan);
    if (!stamp) return;
    const claim = Promise.all([startedFor, fetchSignedInUserId()]).then(([before, after]) => {
      if (before && before === after) recordAtsScanOwner(scan, before);
      // Changed, or not confirmed at one end (e.g. another tab signed out while it ran): nobody's.
      else if (before || after) recordAtsScanContested(scan);
    }).finally(() => {
      if (pendingClaims[stamp] === claim) delete pendingClaims[stamp];
    });
    pendingClaims[stamp] = claim;
  };
}

/** Whether this tab is still recording who `scan` was made for (startAtsScanClaim). */
export function isAtsScanClaimPending(scan: unknown): boolean {
  const stamp = atsScanStamp(scan);
  return stamp !== null && stamp in pendingClaims;
}

/** Resolves once this tab has recorded who made every scan it is still recording. */
export async function atsScanClaimsSettled(): Promise<void> {
  await Promise.all(Object.values(pendingClaims));
}

/** Resolves once this tab has recorded who `scan` was made for (at once when it is not recording it). */
export async function atsScanClaimSettled(scan: unknown): Promise<void> {
  const stamp = atsScanStamp(scan);
  if (stamp !== null && stamp in pendingClaims) await pendingClaims[stamp];
}

/**
 * Records a visit to a resume or ATS page for the account signed in now. Not cancelled when the page unmounts: leaving
 * before the account check answers keeps the visit. A newer visit to the same area, or a sign-out meanwhile, wins.
 */
function recordVisit(key: string, write: (account: string) => void): void {
  const visit = (latestVisit[key] ?? 0) + 1;
  latestVisit[key] = visit;
  const generation = clearedGeneration;
  const pending = fetchSignedInUserId().then((account) => {
    if (account && latestVisit[key] === visit && clearedGeneration === generation) write(account);
  }).finally(() => {
    if (pendingVisits[key] === pending) delete pendingVisits[key];
  });
  pendingVisits[key] = pending;
}

/**
 * Resolves once every visit recorded so far is written (or dropped). A click reads the memory after this, so the page
 * the user just came from is never restored over the one they moved to (e.g. "Scan another", then ATS Scan at once).
 */
export async function visitsRecorded(): Promise<void> {
  await Promise.all(Object.values(pendingVisits));
}

/** A visit to a builder page (the list / start page, or an editor with its query). */
export function recordResumeVisit(pathname: string, search = ""): void {
  recordVisit(LAST_RESUME_PATH_KEY, (account) => rememberResumePath(account, pathname, search));
}

/** A visit to an ATS page (the upload page, or a scan's report). */
export function recordAtsVisit(pathname: string, search = ""): void {
  recordVisit(LAST_ATS_PATH_KEY, (account) => rememberAtsPath(account, pathname, search));
}

/**
 * Where "ATS Scan" should take `account`. Back to the breakdown they were looking at, if its scan is still
 * stored and is this account's; otherwise (never scanned, chose "Scan another", signed out, another account's report or
 * scan) the upload page.
 */
export function resolveAtsEntryPath(account: string | null, fallback: string = ATS_ENTRY_PATH): string {
  const last = recall(LAST_ATS_PATH_KEY, account);
  if (!last || !account) return fallback;

  // Only ever restore our own report route; the stored value is never trusted as a destination.
  let url: URL;
  try { url = new URL(last, LOCAL_ORIGIN); } catch { return fallback; }
  if (url.origin !== LOCAL_ORIGIN || url.pathname !== ATS_REPORT_PATH) return fallback;

  const resumeId = url.searchParams.get("resume_id");
  if (!hasOwnStoredScan(resumeId, account)) return fallback;
  return resumeId ? `${ATS_REPORT_PATH}?resume_id=${encodeURIComponent(resumeId)}` : ATS_REPORT_PATH;
}
