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
  cancelRegionPick,
  queueRegionWrite,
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

  it("writes a resume listed in both lists once", async () => {
    mockList.mockResolvedValue({
      builder_resumes: [{ id: "e7", region: "india", source: "enhanced" }],
      enhanced_resumes: [{ id: "e7", region: "india" }],
      total: 2,
    });
    await applyRegionToAllResumes("uk");
    expect(mockEnhanced).toHaveBeenCalledTimes(1);
    expect(mockEnhanced).toHaveBeenCalledWith("e7", "uk");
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

describe("region writes run one at a time (PR #682 review: overlapping saves)", () => {
  it("a newer pick's write does not start while an older write is still in flight", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "b1", region: "india" }], enhanced_resumes: [], total: 1 });
    const first = deferred();
    mockUpdate.mockImplementationOnce(() => first.promise).mockResolvedValue({});
    const older = applyRegionToAllResumes("us");
    await flush();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const newer = applyRegionToAllResumes("uk");
    await flush();
    await flush();
    expect(mockUpdate).toHaveBeenCalledTimes(1); // the UK write waits for the US write in flight
    first.resolve({});
    await Promise.all([older, newer]);
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith("b1", { region: "uk" }); // the server ends on the last pick
  });

  it("an opened resume's correction waits for a region write in flight", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "q1", region: "india" }, { id: "q2", region: "india" }], enhanced_resumes: [], total: 2 });
    const first = deferred();
    mockUpdate.mockImplementationOnce(() => first.promise).mockResolvedValue({});
    window.localStorage.setItem("resume_region", "uk"); // the caller remembers the pick (templates page / select)
    const run = applyRegionToAllResumes("uk");
    await flush();
    expect(mockUpdate).toHaveBeenCalledTimes(1); // q1 in flight
    expect(regionForOpenedResume("q2", "builder", "india")).toBe("uk");
    await flush();
    expect(mockUpdate).toHaveBeenCalledTimes(1); // the correction of q2 is queued behind q1
    first.resolve({});
    await run;
    await waitForPendingRegionSave();
    expect(mockUpdate.mock.calls.every(([, body]) => (body as { region: string }).region === "uk")).toBe(true);
  });
});

describe("regionForOpenedResume", () => {
  it("keeps the stored region when no pick has been made", () => {
    expect(regionForOpenedResume("b1", "builder", "uk")).toBe("uk");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("shows the picked region and corrects a resume the pick was applied to, and the correction is tracked", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "b1", region: "india" }], enhanced_resumes: [], total: 1 });
    mockUpdate.mockRejectedValueOnce(new Error("500")); // the save-to-all could not write b1
    await applyRegionToAllResumes("us");
    mockUpdate.mockReset();
    const save = deferred();
    mockUpdate.mockImplementation(() => save.promise);
    expect(regionForOpenedResume("b1", "builder", "india")).toBe("us");
    await flush();
    expect(mockUpdate).toHaveBeenCalledWith("b1", { region: "us" });
    let done = false;
    const waiting = waitForPendingRegionSave().then(() => { done = true; });
    await flush();
    expect(done).toBe(false); // an export waits for the correction
    save.resolve({});
    await waiting;
    expect(done).toBe(true);
  });

  it("does not save when the stored region already matches the pick", async () => {
    // a resume id no earlier test listed
    mockList.mockResolvedValue({ builder_resumes: [{ id: "m1", region: "uk" }], enhanced_resumes: [], total: 1 });
    await applyRegionToAllResumes("uk");
    expect(regionForOpenedResume("m1", "builder", "uk")).toBe("uk");
    await flush();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("never rewrites a resume the pick was not applied to (another account on this browser, or a pick from before this change)", async () => {
    window.localStorage.setItem("resume_region", "uk"); // left by an earlier session in this browser
    expect(regionForOpenedResume("b9", "builder", "india")).toBe("india");
    mockList.mockResolvedValue({ builder_resumes: [{ id: "m2", region: "uk" }], enhanced_resumes: [], total: 1 });
    await applyRegionToAllResumes("uk"); // this account's resumes are m2 only
    expect(regionForOpenedResume("b9", "builder", "india")).toBe("india");
    await flush();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("a new pick drops the previous pick's list, so an opened resume is not corrected back to the old region", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "b1", region: "india" }], enhanced_resumes: [], total: 1 });
    mockUpdate.mockRejectedValueOnce(new Error("500"));
    await applyRegionToAllResumes("us");
    beginRegionPick(); // the user picks again (the select saves the open resume first)
    expect(regionForOpenedResume("b1", "builder", "uk")).toBe("uk");
    await flush();
    expect(mockUpdate).toHaveBeenCalledTimes(1); // only the failed save-to-all write; no correction
  });
});

describe("regionForOpenedResume while a save-to-all runs, and after a pick that did not go through", () => {
  it("a resume opened while the list loads shows the pick and is corrected; it keeps the pick if the list then fails", async () => {
    const list = deferred();
    mockList.mockImplementation(() => list.promise);
    const run = applyRegionToAllResumes("uk");
    expect(regionForOpenedResume("w1", "builder", "india")).toBe("uk");
    await flush();
    expect(mockUpdate).toHaveBeenCalledWith("w1", { region: "uk" });
    list.reject(new Error("network"));
    await run;
    mockUpdate.mockClear();
    expect(regionForOpenedResume("w1", "builder", "india")).toBe("uk"); // still this pick's resume
    expect(regionForOpenedResume("w2", "builder", "india")).toBe("india"); // never seen: keeps its region
  });

  it("a queued correction is dropped when the latest list no longer has the resume", async () => {
    mockList.mockResolvedValueOnce({ builder_resumes: [{ id: "w1", region: "india" }], enhanced_resumes: [], total: 1 });
    mockUpdate.mockRejectedValueOnce(new Error("500"));
    await applyRegionToAllResumes("uk"); // w1 listed, its save failed
    mockUpdate.mockReset().mockResolvedValue({});
    const blocker = deferred();
    void queueRegionWrite(() => blocker.promise); // a write in flight
    expect(regionForOpenedResume("w1", "builder", "india")).toBe("uk"); // correction queued behind it
    mockList.mockResolvedValueOnce({ builder_resumes: [{ id: "w2", region: "uk" }], enhanced_resumes: [], total: 1 });
    const later = applyRegionToAllResumes("uk"); // a later list (another account) without w1
    await flush();
    blocker.resolve();
    await later;
    await waitForPendingRegionSave();
    expect(mockUpdate).not.toHaveBeenCalledWith("w1", expect.anything());
  });

  it("a pick whose open-resume save failed gives the previous pick's list back", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "w1", region: "india" }], enhanced_resumes: [], total: 1 });
    mockUpdate.mockRejectedValueOnce(new Error("500"));
    await applyRegionToAllResumes("us");
    const pick = beginRegionPick();
    expect(regionForOpenedResume("w1", "builder", "india")).toBe("india"); // dropped while the new pick runs
    cancelRegionPick(pick);
    expect(regionForOpenedResume("w1", "builder", "india")).toBe("us");
    await waitForPendingRegionSave();
    expect(mockUpdate).toHaveBeenLastCalledWith("w1", { region: "us" });
  });
});

describe("save-to-all: stale lists, a cancelled pick", () => {
  it("a list read while an older write is in flight can be stale: a resume it shows on the pick is still written, so the server ends on the last pick", async () => {
    // The list mirrors the server: a write changes it only once it has landed.
    const server: Record<string, string> = { s1: "uk" };
    mockList.mockImplementation(async () => ({ builder_resumes: [{ id: "s1", region: server.s1 }], enhanced_resumes: [], total: 1 }));
    const first = deferred();
    mockUpdate
      .mockImplementationOnce(async (id: string, body: { region: string }) => { await first.promise; server[id] = body.region; })
      .mockImplementation(async (id: string, body: { region: string }) => { server[id] = body.region; });
    const older = applyRegionToAllResumes("us"); // s1 uk -> us, in flight
    await flush();
    const newer = applyRegionToAllResumes("uk"); // its list, read now, still says s1 is uk
    await flush();
    first.resolve({});
    await Promise.all([older, newer]);
    expect(server.s1).toBe("uk"); // the server ends on the last pick
    expect(mockUpdate).toHaveBeenLastCalledWith("s1", { region: "uk" });
  });

  it("a save-to-all for a pick that is already older does nothing, and a resume opened while the newer list loads still takes the newer pick", async () => {
    const older = beginRegionPick(); // the builder select's pick; its open-resume save is still running
    const list = deferred();
    mockList.mockImplementationOnce(() => list.promise);
    const newer = applyRegionToAllResumes("india"); // a newer pick on the templates page, its list loading
    await applyRegionToAllResumes("us", { pick: older }); // the select's save then finishes
    expect(mockList).toHaveBeenCalledTimes(1); // only the newer pick loads a list
    expect(regionForOpenedResume("s3", "builder", "uk")).toBe("india");
    list.resolve({ builder_resumes: [], enhanced_resumes: [], total: 0 });
    await newer;
    await waitForPendingRegionSave();
    expect(mockUpdate).toHaveBeenCalledWith("s3", { region: "india" });
    expect(mockUpdate).not.toHaveBeenCalledWith(expect.anything(), { region: "us" });
  });

  it("cancelling a pick changes nothing once a newer pick has started (the newer pick's list stays)", async () => {
    mockList.mockResolvedValue({ builder_resumes: [{ id: "s2", region: "india" }], enhanced_resumes: [], total: 1 });
    mockUpdate.mockRejectedValueOnce(new Error("500"));
    await applyRegionToAllResumes("us"); // s2 listed for US, its save failed
    const older = beginRegionPick(); // the builder select's pick; its open-resume save is still running
    await applyRegionToAllResumes("uk"); // a newer pick (templates page) lists s2 for UK
    expect(cancelRegionPick(older)).toBe(false); // the select's save then fails
    expect(regionForOpenedResume("s2", "builder", "india")).toBe("uk"); // not the US list put back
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
