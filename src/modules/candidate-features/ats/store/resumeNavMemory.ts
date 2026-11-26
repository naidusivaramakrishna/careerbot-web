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
 * and this tab's sign-out sweep never runs. Every reader and writer (the sidebar, the editor layout, scan claims, the
 * report page) reads the signed-in account fresh from the server the same way (currentAccount) to record and to
 * restore; another account's entry is dropped, never followed.
 * The scans themselves live in localStorage, shared by every account in this browser, so an ATS report is only
 * recorded and reopened when its scan was made for the same account (the scan owners in atsAnalysisStore.ts).
 */

import { refreshAccessToken } from "@/modules/foundation/auth/doors/authApi";
import { onAccountChanged } from "@/modules/foundation/session/doors/accountChange";
import {
  atsScanOwner, atsScanStamp, clearAtsScanPending, findStoredAtsReport, isAtsScanPendingInStorage, markAtsScanPending,
  recordAtsScanContested, recordAtsScanOwner,
} from "./atsAnalysisStore";
import { LAST_ATS_PATH_KEY, LAST_RESUME_PATH_KEY, resumeNavMemoryGeneration } from "@/modules/foundation/session/doors/resumeNavMemoryReset";

// The keys and the sign-out sweep live in resumeNavMemoryReset.ts (authApi imports them without importing this module).
export { LAST_ATS_PATH_KEY, LAST_RESUME_PATH_KEY, RESUME_NAV_MEMORY_KEYS, clearResumeNavMemory } from "@/modules/foundation/session/doors/resumeNavMemoryReset";

const ATS_ENTRY_PATH = "/atslogin";
const ATS_REPORT_PATH = "/atslogin/report";
/** Base for parsing a stored path: anything that resolves to another origin is not one of our pages. */
const LOCAL_ORIGIN = "http://local.invalid";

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
  return (await readSignedInAccount()).account;
}

/** The account check, and whether it was refused as signed out (401: the access token is missing or expired). */
async function readSignedInAccount(): Promise<{ account: string | null; refused: boolean }> {
  // A stalled request must not leave a click or the report page waiting forever: after ACCOUNT_CHECK_TIMEOUT_MS the
  // account is unknown (null), as on any other failure.
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), ACCOUNT_CHECK_TIMEOUT_MS) : null;
  try {
    const res = await fetch("/api/auth/stream-token", { cache: "no-store", ...(controller ? { signal: controller.signal } : {}) });
    if (!res.ok) return { account: null, refused: res.status === 401 };
    const data = (await res.json()) as { user_id?: unknown };
    return { account: typeof data.user_id === "string" && data.user_id ? data.user_id : null, refused: false };
  } catch {
    return { account: null, refused: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
const ACCOUNT_CHECK_TIMEOUT_MS = 5000;

/**
 * The signed-in account, as every reader and writer here asks for it (visits, clicks, scan claims, the report page):
 * fetchSignedInUserId, and when the check answers 401, one access-token refresh and a second read. The account check is a
 * plain fetch, outside the http.ts refresh interceptor, so an access token that just expired would otherwise read as
 * "nobody" while the page's own API calls (refreshed by the interceptor) still run as the user. Null only when the
 * account is still unknown after that: unknown is never treated as a different account.
 */
export async function currentAccount(): Promise<string | null> {
  return (await currentAccountState()).account;
}

/**
 * currentAccount, and whether the account is unreadable because the session is gone: the check was refused (401) and the
 * refresh token was refused too (401 / 403), as when another tab signed out. That is not "unknown": a page showing an
 * account's data must hide it. A timeout, a network error or a 5xx stays unknown (`signedOut` false).
 */
export async function currentAccountState(): Promise<{ account: string | null; signedOut: boolean }> {
  const { account, refused } = await readSignedInAccount();
  // Only a 401 is an access token to refresh. A check that failed otherwise (timeout, network, 5xx) is just unknown:
  // refreshing would rotate the single-use refresh token for nothing.
  if (account !== null || !refused) return { account, signedOut: false };
  // Bounded: a refresh that never answers must not keep a click, a claim or the report waiting. Only a read: a failed
  // refresh here never signs the user out or redirects (skipLoginRedirect).
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  let rejection: unknown;
  const refresh = Promise.resolve().then(() => refreshAccessToken({ skipLoginRedirect: true })).then(() => true, (error: unknown) => { rejection = error; return false; });
  const refreshed = await Promise.race([
    refresh,
    new Promise<boolean>((resolve) => { timer = setTimeout(() => { timedOut = true; resolve(false); }, REFRESH_TIMEOUT_MS); }),
  ]);
  clearTimeout(timer);
  // A refresh that succeeds after the wait gave up: the account can be read now, so tell the pages that read it as
  // unknown meanwhile (onAccountMayHaveChanged) to read it again.
  if (timedOut) void refresh.then((ok) => { if (ok && typeof window !== "undefined") window.dispatchEvent(new Event(ACCOUNT_READABLE_EVENT)); });
  if (refreshed) return { account: await fetchSignedInUserId(), signedOut: false };
  const status = (rejection as { response?: { status?: unknown } } | undefined)?.response?.status;
  return { account: null, signedOut: !timedOut && (status === 401 || status === 403) };
}
const REFRESH_TIMEOUT_MS = 10_000;
const ACCOUNT_READABLE_EVENT = "careerbot-account-readable";

/**
 * Calls `handler` whenever the signed-in account may have changed under a page that is showing an account's data:
 * a sign-in or sign-out in this page (`inThisPage` true), a token refresh (also one currentAccount stopped waiting for),
 * another tab writing storage (it signed in or out), or the user coming back to this tab (focus / visible). The cookies are shared by every tab, so this tab is
 * never told directly. Returns the unsubscribe.
 */
export function onAccountMayHaveChanged(handler: (inThisPage: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const maybe = () => handler(false);
  const onVisible = () => { if (document.visibilityState === "visible") handler(false); };
  const stopAccount = onAccountChanged(() => handler(true));
  const windowEvents = ["focus", "storage", "tokenUpdated", "tokenRefreshed", ACCOUNT_READABLE_EVENT] as const;
  windowEvents.forEach((name) => window.addEventListener(name, maybe));
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    stopAccount();
    windowEvents.forEach((name) => window.removeEventListener(name, maybe));
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Query parameters that describe the resume itself and so come back with it. The editor is also opened with one-time
 * parameters (the ATS Fix button's from_ats / open_section, the cover letter's return_to): replaying those later would
 * force the Editor tab and reopen the section ATS picked, so they are not kept.
 */
const RESUME_PATH_KEPT_PARAMS = ["source"] as const;

/**
 * The builder page `account` is on: the editor with the resume's own query (e.g. ?source=enhanced). The sidebar records
 * editors only; a list or start page is accepted here for values an earlier version stored.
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

/**
 * The resume an editor path opens (`/builder/creation/<id>`, the id decoded), or null for any other path. The editor is
 * opened with this id whatever the resume's source (`?source=enhanced` is an enhanced resume's id).
 */
export function resumeIdOfEditorPath(path: string): string | null {
  let url: URL;
  try { url = new URL(path, LOCAL_ORIGIN); } catch { return null; }
  const prefix = "/builder/creation/";
  if (url.origin !== LOCAL_ORIGIN || !url.pathname.startsWith(prefix) || url.pathname.length === prefix.length) return null;
  try { return decodeURIComponent(url.pathname.slice(prefix.length).split("/")[0]); } catch { return null; }
}

/** Forgets the remembered resume page (its resume no longer exists): Resume starts from the list / start page again. */
export function forgetResumePath(): void {
  forget(LAST_RESUME_PATH_KEY);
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
 * Who a scan belongs to, from the account read as it started and as it was stored (currentAccount, so an expired
 * access token is refreshed before it counts as unknown):
 *   - two known, different accounts (another tab signed a different account in while it ran): contested, shown to
 *     nobody, neither by the sidebar nor by the report page;
 *   - the same account at both ends: that account's;
 *   - the account could be read at only one end: contested too. It is not verified for the whole scan, so it is not
 *     assigned to the account that happened to be readable (the other end could have been another account's sign-in).
 *     currentAccount has already refreshed an expired access token, so this is a check that failed outright;
 *   - signed out at both ends (currentAccountState: the check and the refresh were both refused): no record. The scan
 *     is marked owner-required (atsAnalysisStore.ts), so with no record it is shown to nobody, not as an older scan;
 *   - no account read at either end, and not confirmed signed out at both (a timeout, a network error or a 5xx): contested.
 *     The scan ran for some account that could not be verified; with no record it would show as an older scan to any
 *     account signed in later on this browser.
 */
export function atsScanClaimOutcome(before: AccountReading, after: AccountReading): { owner: string } | "contested" | null {
  // An account is the scan's only when it was read at both ends and was the same: a scan is never assigned to an account
  // that was not verified for the whole scan (the unreadable end could have been anybody, e.g. another tab's sign-in).
  if (before.account && before.account === after.account) return { owner: before.account };
  return !before.account && !after.account && before.signedOut && after.signedOut ? null : "contested";
}
/** An account read as currentAccountState answers it. */
type AccountReading = { account: string | null; signedOut: boolean };

/**
 * Call when a scan starts; call what it returns with the stored scan once it is stored. The scan is recorded as
 * atsScanClaimOutcome decides. A scan already recorded keeps its record.
 * (The "before" read is made on every scan attempt: it is what tells an account change apart.)
 */
const pendingClaims: Record<string, Promise<void>> = {};
export function startAtsScanClaim(): (scan: unknown) => void {
  const startedFor = currentAccountState();
  return (scan) => {
    const stamp = atsScanStamp(scan);
    if (!stamp) return;
    markAtsScanPending(scan); // visible to every tab until the record is written
    const claim = Promise.all([startedFor, currentAccountState()]).then(([before, after]) => {
      const outcome = atsScanClaimOutcome(before, after);
      if (outcome === "contested") recordAtsScanContested(scan);
      else if (outcome) recordAtsScanOwner(scan, outcome.owner);
    }).finally(() => {
      clearAtsScanPending(scan); // also when nothing was recorded (signed out at both ends)
      if (pendingClaims[stamp] === claim) delete pendingClaims[stamp];
    });
    pendingClaims[stamp] = claim;
  };
}

/** Whether any tab is still recording who `scan` was made for (startAtsScanClaim: this one, or another one's marker). */
export function isAtsScanClaimPending(scan: unknown): boolean {
  const stamp = atsScanStamp(scan);
  return stamp !== null && (stamp in pendingClaims || isAtsScanPendingInStorage(scan));
}

/** Resolves once this tab has recorded who made every scan it is still recording. */
export async function atsScanClaimsSettled(): Promise<void> {
  await Promise.all(Object.values(pendingClaims));
}

/**
 * Resolves once who `scan` was made for is recorded (at once when no tab is recording it). This tab's claim is awaited
 * directly; another tab's is polled through its marker, for at most CLAIM_WAIT_MAX_MS (its own account checks are bounded).
 */
export async function atsScanClaimSettled(scan: unknown): Promise<void> {
  const stamp = atsScanStamp(scan);
  if (stamp !== null && stamp in pendingClaims) await pendingClaims[stamp];
  const giveUp = Date.now() + CLAIM_WAIT_MAX_MS;
  while (isAtsScanPendingInStorage(scan) && Date.now() < giveUp) await new Promise((resolve) => setTimeout(resolve, CLAIM_POLL_MS));
}
const CLAIM_POLL_MS = 150;
const CLAIM_WAIT_MAX_MS = 30_000;

/**
 * Records a visit to a resume or ATS page for the account signed in now. Not cancelled when the page unmounts: leaving
 * before the account check answers keeps the visit. A newer visit to the same area, or a sign-out meanwhile, wins.
 */
function recordVisit(key: string, write: (account: string) => void): void {
  const visit = (latestVisit[key] ?? 0) + 1;
  latestVisit[key] = visit;
  const generation = resumeNavMemoryGeneration();
  const pending = currentAccount().then((account) => {
    if (account && latestVisit[key] === visit && resumeNavMemoryGeneration() === generation) write(account);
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
