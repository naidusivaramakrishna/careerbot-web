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
