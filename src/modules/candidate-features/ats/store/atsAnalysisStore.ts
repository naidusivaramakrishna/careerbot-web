/**
 * Reading the ATS scans the browser keeps (written by storeAtsAnalysis in api/resumeatsapi.ts): one entry per resume
 * (`atsAnalysis_<resumeId>`) and the latest scan (`atsAnalysisData`). The report page and the sidebar's "ATS Scan"
 * restore both decide with findStoredAtsReport, so the sidebar only goes back to a report the report page will show.
 *
 * No imports on purpose: authApi -> resumeNavMemory -> this module must not loop back into the API modules.
 */

/** Reads an ATS analysis written by storeAtsAnalysis (localStorage first, then the quota fallback). */
export function readAtsAnalysis(key: string): string | null {
  for (const storage of [() => localStorage, () => sessionStorage]) {
    try {
      const value = storage().getItem(key);
      if (value !== null) return value;
    } catch { /* storage unavailable -- try the next one */ }
  }
  return null;
}

/**
 * The stored scan the report shows for `resumeId`: the resume's own entry, else the latest scan when it belongs to the
 * same resume. Without a resume id, the latest scan. An entry that does not parse, or names another resume, is skipped
 * (a reload can lose one entry, for example after a quota fallback), so null means "No Report Found".
 */
export function findStoredAtsReport(resumeId: string | null): Record<string, unknown> | null {
  const keys = resumeId ? [`atsAnalysis_${resumeId}`, "atsAnalysisData"] : ["atsAnalysisData"];
  for (const key of keys) {
    const raw = readAtsAnalysis(key); // guarded: blocked storage reads as a miss, not a crash
    if (!raw) continue;
    try {
      const candidate = JSON.parse(raw) as unknown;
      if (candidate && typeof candidate === "object"
        && (!resumeId || (candidate as Record<string, unknown>).resume_id === resumeId)) {
        return candidate as Record<string, unknown>;
      }
    } catch {
      // Ignore only the corrupt cache entry and continue to the next safe fallback.
    }
  }
  return null;
}

/**
 * Which account each stored scan was made for (localStorage, next to the scans, which every tab and every account in
 * this browser share). A scan is named by its resume id and its `scanned_at` stamp, which the report page keeps when it
 * rewrites the entry, so the owner follows the scan and not the storage key. The owner is recorded once, by the page
 * that ran the scan (startAtsScanClaim in resumeNavMemory.ts), and never changed afterwards. One key per scan, so two
 * tabs recording at once never overwrite each other's owner. A scan during which the signed-in account changed is
 * marked contested instead: it is nobody's, and neither the sidebar nor the report page shows it. A scan this code made
 * is shown only when its record can be read and names the signed-in account (atsScanRequiresOwner below).
 */
export const ATS_SCAN_OWNER_PREFIX = "atsScanOwner_";
/** `<resume_id>|<scanned_at>`, or null for a scan without a stamp (an older one, or not an object). */
export function atsScanStamp(scan: unknown): string | null {
  if (!scan || typeof scan !== "object") return null;
  const { resume_id: resumeId, scanned_at: scannedAt } = scan as Record<string, unknown>;
  if (typeof scannedAt !== "string" || !scannedAt) return null;
  return `${typeof resumeId === "string" ? resumeId : ""}|${scannedAt}`;
}

/**
 * Set on every scan this code makes (resumeatsapi.ts), and kept by every rewrite of it (the report page spreads the
 * stored scan): such a scan is shown only with a readable owner record that names the signed-in account. Without one
 * (no record yet, a claim abandoned or expired, a record pruned or kept in another tab's sessionStorage) it is hidden,
 * never taken for an older scan. Only a scan stored before this field existed may show with no record, as before.
 */
export const ATS_SCAN_OWNER_REQUIRED = "owner_required";
export function withAtsScanOwnerRequired<T extends object>(scan: T): T & { owner_required: true } {
  return { ...scan, [ATS_SCAN_OWNER_REQUIRED]: true } as T & { owner_required: true };
}
/** Whether `scan` may be shown only to the account its owner record names (withAtsScanOwnerRequired). */
export function atsScanRequiresOwner(scan: unknown): boolean {
  return !!scan && typeof scan === "object" && (scan as Record<string, unknown>)[ATS_SCAN_OWNER_REQUIRED] === true;
}

// Like the scans (storeAtsAnalysis), an owner falls back to sessionStorage when localStorage is full or unavailable.
const OWNER_STORAGES = [() => localStorage, () => sessionStorage];

/** The record for a scan: its account, or `account: null` when contested; null when there is none. */
function readOwner(key: string): { account: string | null; at: number } | null {
  for (const storage of OWNER_STORAGES) {
    try {
      const parsed = JSON.parse(storage().getItem(key) ?? "null") as { account?: unknown; contested?: unknown; at?: unknown } | null;
      const at = typeof parsed?.at === "number" ? parsed.at : 0;
      if (parsed && typeof parsed.account === "string" && parsed.account) return { account: parsed.account, at };
      if (parsed && parsed.contested === true) return { account: null, at };
    } catch { /* unavailable or corrupt: try the next one */ }
  }
  return null;
}

/** The stamps of every scan still stored (`atsAnalysis_<resumeId>` / `atsAnalysisData`, either storage). */
function storedScanStamps(): Set<string> {
  const stamps = new Set<string>();
  for (const storage of OWNER_STORAGES) {
    try {
      const target = storage();
      for (let i = 0; i < target.length; i++) {
        const key = target.key(i);
        if (!key || !(key === "atsAnalysisData" || key.startsWith("atsAnalysis_"))) continue;
        try {
          const stamp = atsScanStamp(JSON.parse(target.getItem(key) ?? "null"));
          if (stamp) stamps.add(stamp);
        } catch { /* corrupt entry: no stamp */ }
      }
    } catch { /* storage unavailable */ }
  }
  return stamps;
}

/**
 * Drops the records of scans that are no longer stored (a rescan of a resume replaces its scan). A stored scan's record
 * is never dropped: a scan without one would show as an older scan, to any account.
 */
function pruneOwners(storage: Storage): void {
  try {
    const live = storedScanStamps();
    const stale: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(ATS_SCAN_OWNER_PREFIX) && !live.has(key.slice(ATS_SCAN_OWNER_PREFIX.length))) stale.push(key);
    }
    stale.forEach((key) => storage.removeItem(key));
  } catch { /* storage unavailable: nothing to prune */ }
}

/**
 * A scan whose owner is still being recorded, visible to every tab (the in-memory list in resumeNavMemory.ts is this tab's
 * only): another tab that opens the scan before its record is written must wait for the record, not take the scan for an
 * older one and show it to whichever account is signed in there. A marker older than ATS_SCAN_PENDING_TTL_MS is ignored:
 * the tab that wrote it closed before it could clear it. Such an abandoned scan has no record, so it is hidden
 * (atsScanRequiresOwner), not shown as an older scan.
 */
export const ATS_SCAN_PENDING_PREFIX = "atsScanPending_";
export const ATS_SCAN_PENDING_TTL_MS = 60_000;

/** Marks `scan` as being recorded. Cleared by recordAtsScanOwner / recordAtsScanContested, or by clearAtsScanPending. */
export function markAtsScanPending(scan: unknown): void {
  const stamp = atsScanStamp(scan);
  if (!stamp) return;
  const value = JSON.stringify({ at: Date.now() });
  try { localStorage.setItem(ATS_SCAN_PENDING_PREFIX + stamp, value); return; } catch { /* full or unavailable */ }
  // Only this tab could see the marker: other tabs must not see the scan either (unshareScan).
  try { sessionStorage.setItem(ATS_SCAN_PENDING_PREFIX + stamp, value); } catch { /* unavailable */ }
  unshareScan(scan);
}

/** Whether `key` is in localStorage, which every tab (and every account) in this browser reads. */
function isShared(key: string): boolean {
  try { return localStorage.getItem(key) !== null; } catch { return false; }
}

/**
 * Moves `scan`'s copies out of localStorage into this tab's sessionStorage. Used when its record or pending marker could
 * only be kept in sessionStorage (localStorage full): left shared, the scan would read in every other tab as an older
 * scan with no record, shown to any account. A copy that does not fit in sessionStorage is dropped: the scan is then not
 * shown, never shown without its owner. Only the two keys a scan of its resume is stored under (storeAtsAnalysis).
 */
function unshareScan(scan: unknown): void {
  for (const [key, value] of copiesOf(scan)) {
    try { sessionStorage.setItem(key, value); } catch { /* no room in this tab either: dropped below */ }
    // Read again: another tab may have stored a newer scan under the key meanwhile, which stays.
    try { if (localStorage.getItem(key) === value) localStorage.removeItem(key); } catch { /* unavailable */ }
  }
}

/** The copies of `scan` in `storage` ([key, value]): the two keys a scan of its resume is stored under, holding this scan. */
function copiesOf(scan: unknown, storage: () => Storage = () => localStorage): Array<[string, string]> {
  const stamp = atsScanStamp(scan);
  if (!stamp) return [];
  const resumeId = (scan as Record<string, unknown>).resume_id;
  const copies: Array<[string, string]> = [];
  for (const key of [...(typeof resumeId === "string" && resumeId ? [`atsAnalysis_${resumeId}`] : []), "atsAnalysisData"]) {
    try {
      const value = storage().getItem(key);
      if (value !== null && atsScanStamp(JSON.parse(value)) === stamp) copies.push([key, value]);
    } catch { /* unavailable or corrupt: not this scan */ }
  }
  return copies;
}

/**
 * Call after writing `scan` (storeAtsAnalysis, the report page's writeReportCache): its record must be where the scan is.
 *   - A copy in localStorage whose record or pending marker this tab could keep only in sessionStorage is taken back out
 *     of localStorage (unshareScan).
 *   - A copy in this tab's sessionStorage (a write fell back there, also while another copy is still in localStorage)
 *     keeps a copy of its shared record in this tab (keepRecordInTab).
 * A scan with no record anywhere (an older one) is left as it is.
 */
export function keepAtsScanRecordWithScan(scan: unknown): void {
  const stamp = atsScanStamp(scan);
  if (!stamp) return;
  const keys = [ATS_SCAN_OWNER_PREFIX + stamp, ATS_SCAN_PENDING_PREFIX + stamp];
  if (copiesOf(scan).length > 0 && keys.some(inThisTab) && !keys.some(isShared)) unshareScan(scan);
  keepRecordInTab(scan);
}

function inThisTab(key: string): boolean {
  try { return sessionStorage.getItem(key) !== null; } catch { return false; }
}

/**
 * The record goes into every storage that holds a copy of the scan: another tab's pruneOwners cannot see this tab's
 * sessionStorage, so a shared record alone can be dropped while this tab's copy stays. A copy here whose record does not
 * fit here is dropped (an owner-required scan without its record would only be hidden; an older one would be shown).
 */
function keepRecordInTab(scan: unknown): void {
  const key = ATS_SCAN_OWNER_PREFIX + atsScanStamp(scan);
  let shared: string | null = null;
  try { shared = localStorage.getItem(key); } catch { /* unavailable: no shared record */ }
  if (shared === null || inThisTab(key) || copiesOf(scan, () => sessionStorage).length === 0) return;
  try { sessionStorage.setItem(key, shared); } catch { dropTabCopies(scan); /* no room for the record: nor for the scan */ }
}

/** Removes `scan`'s copies from this tab's sessionStorage: kept without its record, it would show as an older scan. */
function dropTabCopies(scan: unknown): void {
  for (const [key] of copiesOf(scan, () => sessionStorage)) {
    try { sessionStorage.removeItem(key); } catch { /* unavailable */ }
  }
}

/** Removes the marker (every storage a marker may have fallen back to). */
export function clearAtsScanPending(scan: unknown): void {
  const stamp = atsScanStamp(scan);
  if (!stamp) return;
  for (const storage of OWNER_STORAGES) {
    try { storage().removeItem(ATS_SCAN_PENDING_PREFIX + stamp); } catch { /* unavailable: nothing to remove */ }
  }
}

/** Whether some tab is still recording who `scan` was made for (a marker younger than the TTL, and no record yet). */
export function isAtsScanPendingInStorage(scan: unknown): boolean {
  const stamp = atsScanStamp(scan);
  if (!stamp || readOwner(ATS_SCAN_OWNER_PREFIX + stamp)) return false;
  for (const storage of OWNER_STORAGES) {
    try {
      const parsed = JSON.parse(storage().getItem(ATS_SCAN_PENDING_PREFIX + stamp) ?? "null") as { at?: unknown } | null;
      if (parsed && typeof parsed.at === "number" && Date.now() - parsed.at < ATS_SCAN_PENDING_TTL_MS) return true;
    } catch { /* unavailable or corrupt: not a marker */ }
  }
  return false;
}

/** Records that `scan` was made for `account`. A scan that already has a record (an owner, or contested) keeps it. */
export function recordAtsScanOwner(scan: unknown, account: string): void {
  if (account) writeRecord(scan, { account });
}

/** Records that the signed-in account changed while `scan` ran: it is shown to no account. */
export function recordAtsScanContested(scan: unknown): void {
  writeRecord(scan, { contested: true });
}

function writeRecord(scan: unknown, record: { account: string } | { contested: true }): void {
  const stamp = atsScanStamp(scan);
  if (!stamp) return;
  const key = ATS_SCAN_OWNER_PREFIX + stamp;
  // The scan leaves localStorage before its shared marker goes whenever its record is not there too (unshareScan).
  if (readOwner(key)) { if (!isShared(key)) unshareScan(scan); clearAtsScanPending(scan); return; }
  const value = JSON.stringify({ ...record, at: Date.now() });
  // The record of a scan only this tab holds (its sessionStorage, no localStorage copy) is kept in this tab only: a
  // shared record would be pruned by any other tab (pruneOwners sees its own sessionStorage only), leaving the scan here
  // with no record. No room for it here: recorded nowhere (below).
  const onlyHere = copiesOf(scan).length === 0 && copiesOf(scan, () => sessionStorage).length > 0;
  const storages = onlyHere ? [OWNER_STORAGES[1]] : OWNER_STORAGES;
  for (const storage of storages) {
    try {
      const target = storage();
      target.setItem(key, value);
      if (storage !== OWNER_STORAGES[0]) unshareScan(scan); // the record is in this tab's sessionStorage only
      else keepRecordInTab(scan); // a copy also in this tab's sessionStorage keeps the record next to it
      pruneOwners(target);
      clearAtsScanPending(scan);
      return;
    } catch { /* full or unavailable: try the next one */ }
  }
  // Recorded nowhere: not left shared once its marker is cleared, nor kept in this tab without its record.
  unshareScan(scan);
  dropTabCopies(scan);
}

/** The account `scan` was made for, or null when it is not known (an older scan, one stored without an account, or a
 * contested one). */
export function atsScanOwner(scan: unknown): string | null {
  const stamp = atsScanStamp(scan);
  return stamp ? readOwner(ATS_SCAN_OWNER_PREFIX + stamp)?.account ?? null : null;
}

/** Whether the signed-in account changed while `scan` ran (recordAtsScanContested). */
export function isAtsScanContested(scan: unknown): boolean {
  const stamp = atsScanStamp(scan);
  if (!stamp) return false;
  const record = readOwner(ATS_SCAN_OWNER_PREFIX + stamp);
  return record !== null && record.account === null;
}
