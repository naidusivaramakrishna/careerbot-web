/**
 * findStoredAtsReport is the one lookup the ATS report page and the sidebar's "ATS Scan" restore share: the sidebar
 * goes back to a report only when the report page would show it (resumeNavMemory.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  atsScanOwner, findStoredAtsReport, isAtsScanContested, isAtsScanPendingInStorage, markAtsScanPending, readAtsAnalysis,
  recordAtsScanContested, recordAtsScanOwner,
} from "@/lib/atsAnalysisStore";
import { readAtsAnalysis as readAtsAnalysisFromApi, storeAtsAnalysis } from "@/api/resumeatsapi";
import { writeReportCache } from "@/app/(resume)/atslogin/report/atsReportCache";

const scan = (resumeId: string, score = 72) => JSON.stringify({ resume_id: resumeId, finalWeightedScore: score });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => { vi.restoreAllMocks(); });

describe("findStoredAtsReport", () => {
  it("returns the resume's own entry first", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", 80));
    localStorage.setItem("atsAnalysisData", scan("r1", 60));
    expect(findStoredAtsReport("r1")).toMatchObject({ resume_id: "r1", finalWeightedScore: 80 });
  });

  it("reads the quota fallback in sessionStorage", () => {
    sessionStorage.setItem("atsAnalysis_r1", scan("r1"));
    expect(findStoredAtsReport("r1")).toMatchObject({ resume_id: "r1" });
  });

  it("skips a corrupt resume entry and uses the matching latest scan", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    localStorage.setItem("atsAnalysisData", scan("r1", 60));
    expect(findStoredAtsReport("r1")).toMatchObject({ finalWeightedScore: 60 });
  });

  it("refuses entries that name another resume", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r2"));
    localStorage.setItem("atsAnalysisData", scan("r2"));
    expect(findStoredAtsReport("r1")).toBeNull();
  });

  it("refuses a corrupt or non-object entry", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    expect(findStoredAtsReport("r1")).toBeNull();
    localStorage.setItem("atsAnalysisData", "null");
    expect(findStoredAtsReport(null)).toBeNull();
  });

  it("without a resume id, returns the latest scan", () => {
    localStorage.setItem("atsAnalysisData", scan("r9"));
    expect(findStoredAtsReport(null)).toMatchObject({ resume_id: "r9" });
  });

  it("reads blocked storage as a miss, not a crash", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("SecurityError"); });
    expect(findStoredAtsReport("r1")).toBeNull();
  });
});

describe("readAtsAnalysis", () => {
  it("is the same function the API module exports", () => {
    expect(readAtsAnalysisFromApi).toBe(readAtsAnalysis);
  });
});

// P1 (round 7): a scan in localStorage is read by every tab; one whose record (or pending marker) fell back to this tab's
// sessionStorage read in every other tab as an older scan with no record, shown to whichever account is signed in there.
describe("a shared scan never loses its ownership state at quota", () => {
  const scanned = { resume_id: "r1", scanned_at: "2026-11-24T10:00:00.000Z", finalWeightedScore: 70 };
  /** What another tab sees: the same localStorage, its own (empty) sessionStorage. */
  const otherTab = () => {
    const mine = Object.fromEntries(Object.keys(sessionStorage).map((key) => [key, sessionStorage.getItem(key) as string]));
    sessionStorage.clear();
    try {
      const seen = findStoredAtsReport("r1");
      return { seen, legacy: seen !== null && atsScanOwner(seen) === null && !isAtsScanContested(seen) && !isAtsScanPendingInStorage(seen) };
    } finally {
      Object.entries(mine).forEach(([key, value]) => sessionStorage.setItem(key, value));
    }
  };
  const localStorageFull = () => vi.mocked(localStorage.setItem).mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
  const realSetItem = vi.mocked(localStorage.setItem).getMockImplementation()!;
  afterEach(() => { vi.mocked(localStorage.setItem).mockImplementation(realSetItem); });

  beforeEach(() => {
    localStorage.setItem("atsAnalysis_r1", JSON.stringify(scanned));
    localStorage.setItem("atsAnalysisData", JSON.stringify(scanned));
  });

  it.each([
    ["an owner", () => recordAtsScanOwner(scanned, "user-A"), () => expect(atsScanOwner(scanned)).toBe("user-A")],
    ["a contested record", () => recordAtsScanContested(scanned), () => expect(isAtsScanContested(scanned)).toBe(true)],
  ])("%s that fits only in sessionStorage takes the scan out of localStorage too", (_name, record, recorded) => {
    markAtsScanPending(scanned); // the claim's marker, shared
    localStorageFull();
    record();
    recorded(); // kept in this tab
    expect(otherTab()).toEqual({ seen: null, legacy: false }); // not shown elsewhere as an older scan
    expect(findStoredAtsReport("r1")).toMatchObject({ scanned_at: scanned.scanned_at }); // still this tab's report
    expect(localStorage.getItem("atsAnalysis_r1")).toBeNull();
    expect(localStorage.getItem("atsAnalysisData")).toBeNull();
  });

  it("a pending marker that fits only in sessionStorage takes the scan out of localStorage", () => {
    localStorageFull();
    markAtsScanPending(scanned);
    expect(otherTab().seen).toBeNull();
    expect(findStoredAtsReport("r1")).not.toBeNull();
  });

  it("a later rewrite of that scan (the report page, a reused scan) does not put it back in localStorage", () => {
    localStorageFull();
    recordAtsScanOwner(scanned, "user-A");
    vi.mocked(localStorage.setItem).mockImplementation(realSetItem); // room again
    writeReportCache("atsAnalysis_r1", { ...scanned, enhanced_resume_id: "enh-1" });
    storeAtsAnalysis("atsAnalysisData", scanned);
    expect(otherTab().seen).toBeNull();
    expect(atsScanOwner(findStoredAtsReport("r1"))).toBe("user-A");
  });

  it("an owner recorded in localStorage leaves the scan shared (control)", () => {
    markAtsScanPending(scanned);
    recordAtsScanOwner(scanned, "user-A");
    expect(otherTab()).toMatchObject({ legacy: false });
    expect(atsScanOwner(otherTab().seen)).toBe("user-A");
  });

  it("an older scan with no record anywhere is left as it is (control)", () => {
    writeReportCache("atsAnalysis_r1", scanned);
    expect(otherTab().seen).toMatchObject({ resume_id: "r1" });
  });

  it("a record of a scan only this tab holds stays in this tab: another tab cannot prune it", () => {
    for (const key of ["atsAnalysis_r1", "atsAnalysisData"]) {
      sessionStorage.setItem(key, localStorage.getItem(key) as string); // the scan's own quota fallback (storeAtsAnalysis)
      localStorage.removeItem(key);
    }
    recordAtsScanOwner(scanned, "user-A");
    expect(localStorage.getItem(`atsScanOwner_r1|${scanned.scanned_at}`)).toBeNull();
    expect(atsScanOwner(scanned)).toBe("user-A");
  });

  it("an owned scan whose later rewrite falls back to sessionStorage keeps its record in this tab", () => {
    recordAtsScanOwner(scanned, "user-A"); // shared, next to the shared scan
    localStorageFull();
    storeAtsAnalysis("atsAnalysis_r1", scanned); // the rewrite falls back to sessionStorage and drops the shared copies
    writeReportCache("atsAnalysisData", scanned);
    expect(localStorage.getItem("atsAnalysis_r1")).toBeNull();
    localStorage.removeItem(`atsScanOwner_r1|${scanned.scanned_at}`); // another tab prunes it: it cannot see this tab's scan
    expect(atsScanOwner(findStoredAtsReport("r1"))).toBe("user-A");
  });

  it("an owned scan with no room for its record in this tab either is not kept here without it", () => {
    localStorage.removeItem("atsAnalysisData");
    recordAtsScanOwner(scanned, "user-A");
    localStorageFull();
    // This tab's sessionStorage takes the scan but has no room left for the record next to it.
    const realSet = Storage.prototype.setItem;
    const noRoomForRecord = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key.startsWith("atsScanOwner_")) throw new DOMException("full", "QuotaExceededError");
      return realSet.call(this, key, value);
    });
    try { storeAtsAnalysis("atsAnalysis_r1", scanned); } finally { noRoomForRecord.mockRestore(); }
    localStorage.removeItem(`atsScanOwner_r1|${scanned.scanned_at}`); // another tab prunes the shared record: it cannot see the scan
    const left = findStoredAtsReport("r1");
    expect(left === null || atsScanOwner(left) === "user-A").toBe(true); // never left here as an ownerless scan
  });

  it("a record written nowhere (both storages refuse it) leaves no copy of the scan behind", () => {
    sessionStorage.setItem("atsAnalysis_r1", localStorage.getItem("atsAnalysis_r1") as string); // a copy in this tab too
    localStorageFull();
    const sessionFull = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    try { recordAtsScanOwner(scanned, "user-A"); } finally { sessionFull.mockRestore(); }
    expect(atsScanOwner(scanned)).toBeNull();
    expect(findStoredAtsReport("r1")).toBeNull();
  });

  it("another scan stored under the latest-scan key is not moved", () => {
    const other = { resume_id: "r2", scanned_at: "2026-11-24T09:00:00.000Z" };
    localStorage.setItem("atsAnalysisData", JSON.stringify(other));
    localStorageFull();
    recordAtsScanOwner(scanned, "user-A");
    expect(JSON.parse(localStorage.getItem("atsAnalysisData") ?? "null")).toEqual(other);
  });
});
