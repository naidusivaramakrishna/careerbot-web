/**
 * PR #682 review: the region sync helpers (resume-core/regionSync.ts) and the education score rule
 * (resume-core/resumeRegion.ts). Covers: which resumes get the pick, that a failed list never throws,
 * that a stale pick stops its own run, and that an opened resume's fix-up save is tracked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockUpdate, mockEnhanced, mockList } = vi.hoisted(() => ({
  mockUpdate: vi.fn(),
  mockEnhanced: vi.fn(),
  mockList: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  updateResume: (...a: unknown[]) => mockUpdate(...a),
  getAllResumesUnified: (...a: unknown[]) => mockList(...a),
}));
vi.mock("@/modules/candidate-features/enhancer/doors/enhancerApi", () => ({
  setEnhancedResumeRegion: (...a: unknown[]) => mockEnhanced(...a),
}));

import {
  applyRegionToAllResumes,
  beginRegionPick,
  regionForOpenedResume,
} from "@/modules/candidate-features/resume-core/regionSync";
import {
  waitForPendingRegionSave,
  withRegionEducation,
  withRegionEducationScore,
} from "@/modules/candidate-features/resume-core/resumeRegion";

const deferred = () => {
  let resolve!: (v?: unknown) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockUpdate.mockReset().mockResolvedValue({});
  mockEnhanced.mockReset().mockResolvedValue(undefined);
  mockList.mockReset().mockResolvedValue({ builder_resumes: [], enhanced_resumes: [], total: 0 });
  window.localStorage.clear();
});

describe("applyRegionToAllResumes", () => {
  it("saves builder and enhanced resumes that are not on the pick, and leaves out the excluded one", async () => {
    mockList.mockResolvedValue({
      builder_resumes: [
        { id: "b1", region: "india" },
        { id: "b2", region: "us" },
      ],
      enhanced_resumes: [{ id: "e1", region: "india" }],
      total: 3,
    });
    await applyRegionToAllResumes("us", { excludeId: "b1" });
    expect(mockUpdate).toHaveBeenCalledTimes(0); // b1 excluded, b2 already us, e1 is enhanced
    expect(mockEnhanced).toHaveBeenCalledWith("e1", "us");
  });

  it("does not throw when the list cannot be loaded", async () => {
    mockList.mockRejectedValue(new Error("network"));
    await expect(applyRegionToAllResumes("uk")).resolves.toBeUndefined();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("keeps going when one resume fails, and still saves the others", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "b1", region: "india" }, { id: "b2", region: "india" }], enhanced_resumes: [], total: 2 });
    mockUpdate.mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce({});
    await applyRegionToAllResumes("us");
    expect(mockUpdate).toHaveBeenCalledWith("b1", { region: "us" });
    expect(mockUpdate).toHaveBeenCalledWith("b2", { region: "us" });
  });

  it("stops its own run once a newer pick starts, so the last pick is the one the server ends on", async () => {
    mockList.mockResolvedValue({
      builder_resumes: [{ id: "b1", region: "india" }, { id: "b2", region: "india" }, { id: "b3", region: "india" }],
      enhanced_resumes: [],
      total: 3,
    });
    const first = deferred();
    mockUpdate.mockImplementationOnce(() => first.promise);
    const oldPick = beginRegionPick();
    const run = applyRegionToAllResumes("us", { pick: oldPick });
    await flush();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    beginRegionPick(); // the user picks again while the first PATCH is in flight
    first.resolve({});
    await run;
    expect(mockUpdate).toHaveBeenCalledTimes(1); // b2 and b3 are never sent for the old pick
  });
});

describe("regionForOpenedResume", () => {
  it("keeps the stored region when no pick has been made", () => {
    expect(regionForOpenedResume("b1", "builder", "uk")).toBe("uk");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("shows the picked region and corrects the stored one, and the correction is tracked", async () => {
    window.localStorage.setItem("resume_region", "us");
    const save = deferred();
    mockUpdate.mockImplementation(() => save.promise);
    expect(regionForOpenedResume("b1", "builder", "india")).toBe("us");
    expect(mockUpdate).toHaveBeenCalledWith("b1", { region: "us" });
    let done = false;
    const waiting = waitForPendingRegionSave().then(() => { done = true; });
    await flush();
    expect(done).toBe(false); // an export waits for the correction
    save.resolve({});
    await waiting;
    expect(done).toBe(true);
  });

  it("does not save when the stored region already matches the pick", () => {
    window.localStorage.setItem("resume_region", "uk");
    expect(regionForOpenedResume("b1", "builder", "uk")).toBe("uk");
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe("withRegionEducationScore", () => {
  const classification = { degree: "BA", scoreType: "Classification", scoreValue: "2:1" };
  const cgpa = { degree: "BTech", scoreType: "CGPA", scoreValue: "8.5" };
  const gpa = { degree: "MS", scoreType: "GPA", scoreValue: "3.8" };

  it("UK: shows the classification and hides numeric marks", () => {
    expect(withRegionEducationScore(classification, "uk")).toEqual(classification);
    expect(withRegionEducationScore(cgpa, "uk")).toEqual({ ...cgpa, scoreType: undefined, scoreValue: undefined });
  });

  it("US: shows GPA and writes CGPA as GPA, and hides the classification", () => {
    expect(withRegionEducationScore(cgpa, "us")).toEqual({ ...cgpa, scoreType: "GPA" });
    expect(withRegionEducationScore(gpa, "us")).toEqual(gpa);
    expect(withRegionEducationScore(classification, "us")).toEqual({ ...classification, scoreType: undefined, scoreValue: undefined });
  });

  it("India: shows marks as entered and hides the classification", () => {
    expect(withRegionEducationScore(cgpa, "india")).toEqual(cgpa);
    expect(withRegionEducationScore(classification, "india")).toEqual({ ...classification, scoreType: undefined, scoreValue: undefined });
  });

  it("maps a whole list", () => {
    expect(withRegionEducation([cgpa, classification], "uk")).toEqual([
      { ...cgpa, scoreType: undefined, scoreValue: undefined },
      classification,
    ]);
    expect(withRegionEducation(undefined, "us")).toEqual([]);
  });
});
