/**
 * findStoredAtsReport is the one lookup the ATS report page and the sidebar's "ATS Scan" restore share: the sidebar
 * goes back to a report only when the report page would show it (resumeNavMemory.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findStoredAtsReport, readAtsAnalysis } from "@/lib/atsAnalysisStore";
import { readAtsAnalysis as readAtsAnalysisFromApi } from "@/api/resumeatsapi";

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
