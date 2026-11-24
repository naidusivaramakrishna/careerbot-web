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
 * marked contested instead: it is nobody's, and neither the sidebar nor the report page shows it.
 */
export const ATS_SCAN_OWNER_PREFIX = "atsScanOwner_";
/** `<resume_id>|<scanned_at>`, or null for a scan without a stamp (an older one, or not an object). */
export function atsScanStamp(scan: unknown): string | null {
  if (!scan || typeof scan !== "object") return null;
  const { resume_id: resumeId, scanned_at: scannedAt } = scan as Record<string, unknown>;
  if (typeof scannedAt !== "string" || !scannedAt) return null;
  return `${typeof resumeId === "string" ? resumeId : ""}|${scannedAt}`;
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
 * the tab that wrote it closed before it could clear it.
 */
export const ATS_SCAN_PENDING_PREFIX = "atsScanPending_";
export const ATS_SCAN_PENDING_TTL_MS = 60_000;

/** Marks `scan` as being recorded. Cleared by recordAtsScanOwner / recordAtsScanContested, or by clearAtsScanPending. */
export function markAtsScanPending(scan: unknown): void {
  const stamp = atsScanStamp(scan);
  if (!stamp) return;
  const value = JSON.stringify({ at: Date.now() });
  for (const storage of OWNER_STORAGES) {
    try { storage().setItem(ATS_SCAN_PENDING_PREFIX + stamp, value); return; } catch { /* full or unavailable: try the next one */ }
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
  if (readOwner(key)) { clearAtsScanPending(scan); return; }
  const value = JSON.stringify({ ...record, at: Date.now() });
  for (const storage of OWNER_STORAGES) {
    try {
      const target = storage();
      target.setItem(key, value);
      pruneOwners(target);
      clearAtsScanPending(scan);
      return;
    } catch { /* full or unavailable: try the next one */ }
  }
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
