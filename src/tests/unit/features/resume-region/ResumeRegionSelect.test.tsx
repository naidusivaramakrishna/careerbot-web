/**
 * PR #519 ai-review (8808f413) P2: a failed region save was never undone, so the
 * preview and the exports used a region the server did not have; two quick
 * changes could also finish out of order. The select now restores the previous
 * region on failure and is disabled while a save runs.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import React from "react";

const { ctx, mockUpdate, mockEnhanced, mockDownload, mockList, params } = vi.hoisted(() => ({
  ctx: { value: null as unknown as Record<string, unknown> },
  mockUpdate: vi.fn(),
  mockEnhanced: vi.fn(),
  mockDownload: vi.fn(),
  mockList: vi.fn(),
  params: { value: new URLSearchParams() },
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => params.value }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  updateResume: (...a: unknown[]) => mockUpdate(...a),
  downloadResume: (...a: unknown[]) => mockDownload(...a),
  getAllResumesUnified: (...a: unknown[]) => mockList(...a),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ setEnhancedResumeRegion: (...a: unknown[]) => mockEnhanced(...a), downloadEnhancedResume: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: () => ctx.value }));
// PreviewPanel's other dependencies, kept light (same stubs as PreviewPanel.secondaryPreview.test.tsx).
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, setCanonicalScore: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: 0, breakdown: {} }),
}));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: vi.fn().mockResolvedValue({ email: "t@example.com" }) }));
vi.mock("@/modules/candidate-features/resume-builder/careerLevelDetection", () => ({ detectCareerLevel: vi.fn(() => "mid") }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_utils/enhancedScore", () => ({ getEnhancedCurrentScore: vi.fn(() => 0) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne", () => ({ default: () => null }));
// TemplateTwo reports what it was given (the style-template preview test at the end reads it).
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({
  default: ({ data }: { data: unknown }) => <span data-testid="style-template-data">{JSON.stringify(data)}</span>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template2", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template3", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template4", () => ({ default: () => null }));

import ResumeRegionSelect from "@/modules/candidate-features/resume-builder/creation/_components/ResumeRegionSelect";
import PreviewPanel, { type PreviewExportApi } from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import { trackRegionSave, waitForPendingRegionSave } from "@/modules/candidate-features/resume-core/resumeRegion";
import { applyRegionToAllResumes, beginRegionPick } from "@/modules/candidate-features/resume-core/doors/regionSync";

// A small stateful stand-in for the context, so setResumeData updaters really apply.
function Harness({ initial }: { initial: Record<string, unknown> }) {
  const [resumeData, setResumeData] = React.useState(initial);
  ctx.value = { resumeData, resumeId: "enh-1", setResumeData };
  return <ResumeRegionSelect />;
}

const select = () => screen.getByTestId("resume-region-select") as HTMLSelectElement;

beforeEach(() => {
  mockUpdate.mockReset();
  mockEnhanced.mockReset();
  mockList.mockReset().mockResolvedValue({ builder_resumes: [], enhanced_resumes: [], total: 0 });
  params.value = new URLSearchParams();
  window.localStorage.clear();
});

describe("ResumeRegionSelect", () => {
  it("saves the open resume first, then gives the pick to the other resumes (skipping the open one and any already on the pick)", async () => {
    mockUpdate.mockResolvedValue({});
    mockList.mockResolvedValue({
      builder_resumes: [
        { id: "r1", region: "india" },          // the open resume: saved by the select, not here
        { id: "r2", region: "india" },
        { id: "r3", region: "us" },             // already on the pick: skipped
      ],
      enhanced_resumes: [{ id: "e1", region: "india" }],
      total: 4,
    });
    render(<Harness initial={{ resume_id: "r1", region: "india" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("r2", { region: "us" }));
    expect(mockUpdate).toHaveBeenCalledWith("r1", { region: "us" });
    expect(mockUpdate.mock.calls.filter(([id]) => id === "r1")).toHaveLength(1);
    expect(mockUpdate.mock.calls.some(([id]) => id === "r3")).toBe(false);
    expect(mockEnhanced).toHaveBeenCalledWith("e1", "us");
    expect(window.localStorage.getItem("resume_region")).toBe("us");
  });

  it("does not give the pick to the other resumes when the open resume's save fails", async () => {
    mockUpdate.mockRejectedValue(new Error("500"));
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    expect(mockList).not.toHaveBeenCalled();
    // The remembered pick is put back as it was (no pick before this change, so none now).
    expect(window.localStorage.getItem("resume_region")).toBeNull();
  });

  it("when the open resume's save fails, the earlier pick is put back and given to the other resumes again", async () => {
    window.localStorage.setItem("resume_region", "uk"); // the earlier pick, which this pick stopped
    mockUpdate.mockImplementation(async (id: string) => {
      if (id === "r1") throw new Error("500");
    });
    mockList.mockResolvedValue({ builder_resumes: [{ id: "r1", region: "uk" }, { id: "r2", region: "india" }], enhanced_resumes: [], total: 2 });
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    await waitForPendingRegionSave();
    expect(window.localStorage.getItem("resume_region")).toBe("uk");
    expect(mockUpdate).toHaveBeenCalledWith("r2", { region: "uk" });
    expect(mockUpdate).not.toHaveBeenCalledWith("r2", { region: "us" });
    expect(mockUpdate).not.toHaveBeenCalledWith("r1", { region: "uk" }); // the open resume keeps its server region
  });

  it("a failed save leaves a newer pick (made elsewhere meanwhile) in place", async () => {
    window.localStorage.setItem("resume_region", "uk");
    let fail!: (e: unknown) => void;
    mockUpdate.mockImplementation(() => new Promise((_, rej) => { fail = rej; }));
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    // The templates page picks India while the select's save is still running.
    beginRegionPick();
    window.localStorage.setItem("resume_region", "india");
    await act(async () => {
      fail(new Error("500"));
    });
    expect(window.localStorage.getItem("resume_region")).toBe("india");
    // The newer pick came from outside this select, so the screen keeps the select's own pick ("us"): the
    // failed save is not undone over a pick made after it. In the builder the newer pick arrives via the other
    // select (see the two-picks tests below), which the screen follows.
    expect(select().value).toBe("us");
    expect(mockList).not.toHaveBeenCalled(); // the earlier pick is not given out again
  });

  // PR #682 review (599faa6d, P2): the builder shows two selects (the page header and the preview panel), each disabled
  // only by its own save, so a second pick can start while the first save runs. The first save failing must not undo
  // the second pick on screen.
  describe("two picks in a row (the other select on the page, while the first save runs)", () => {
    function Two({ initial }: { initial: Record<string, unknown> }) {
      const [resumeData, setResumeData] = React.useState(initial);
      ctx.value = { resumeData, resumeId: "enh-1", setResumeData };
      return <><ResumeRegionSelect /><ResumeRegionSelect /></>;
    }
    const selects = () => screen.getAllByTestId("resume-region-select") as HTMLSelectElement[];
    const twoPicks = async (outcomes: ("ok" | "fail")[]) => {
      const settle: (() => void)[] = [];
      outcomes.forEach((o) => mockUpdate.mockImplementationOnce(() => new Promise((res, rej) => {
        settle.push(() => (o === "ok" ? res({}) : rej(new Error("500"))));
      })));
      mockUpdate.mockResolvedValue({}); // the save-to-all
      render(<Two initial={{ resume_id: "r1", region: "india" }} />);
      await act(async () => { fireEvent.change(selects()[0], { target: { value: "us" } }); });
      expect(selects()[1].disabled).toBe(false);
      await act(async () => { fireEvent.change(selects()[1], { target: { value: "uk" } }); });
      await act(async () => { settle[0](); });
      await waitFor(() => expect(settle).toHaveLength(2)); // the UK save runs once the US save has settled
      await act(async () => { settle[1](); });
      await waitFor(() => expect(selects().every((s) => !s.disabled)).toBe(true));
    };

    it("the first save fails, the newer pick saves the open resume: the screen keeps the newer pick, with no error", async () => {
      await twoPicks(["fail", "ok"]);
      expect(mockUpdate).toHaveBeenCalledWith("r1", { region: "uk" });
      expect(selects().map((s) => s.value)).toEqual(["uk", "uk"]);
      expect(window.localStorage.getItem("resume_region")).toBe("uk");
      expect(screen.queryByText("Could not save the region. Please try again.")).toBeNull();
    });

    it("both saves fail: the screen and the remembered pick go back to before the first pick, not to the first pick", async () => {
      await twoPicks(["fail", "fail"]);
      expect(selects().map((s) => s.value)).toEqual(["india", "india"]);
      expect(window.localStorage.getItem("resume_region")).toBeNull();
    });

    it("the first save succeeds and the newer one fails: the screen shows the first pick (control)", async () => {
      await twoPicks(["ok", "fail"]);
      expect(selects().map((s) => s.value)).toEqual(["us", "us"]);
      expect(window.localStorage.getItem("resume_region")).toBe("us");
    });
  });

  it("restores the saved region when the save fails", async () => {
    mockUpdate.mockRejectedValue(new Error("500"));
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    expect(mockUpdate).toHaveBeenCalledWith("r1", { region: "us" });
    expect(select().value).toBe("uk");
    expect(screen.getByText("Could not save the region. Please try again.")).toBeTruthy();
  });

  it("keeps the new region when the save succeeds (control)", async () => {
    mockUpdate.mockResolvedValue({});
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    expect(select().value).toBe("us");
    expect(select().disabled).toBe(false);
  });

  it("is disabled while a save runs, so saves cannot finish out of order", async () => {
    let resolve!: () => void;
    mockEnhanced.mockImplementation(() => new Promise<void>((r) => { resolve = r; }));
    params.value = new URLSearchParams("source=enhanced");
    render(<Harness initial={{ region: "india" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "uk" } });
    });
    expect(mockEnhanced).toHaveBeenCalledWith("enh-1", "uk");
    expect(select().disabled).toBe(true);
    await act(async () => { resolve(); });
    expect(select().disabled).toBe(false);
    expect(select().value).toBe("uk");
  });

  it("queues the open resume's save behind an earlier pick's write still in flight, so the older write cannot land last", async () => {
    // PR #682 review: a save-to-all started on the templates page keeps running after navigation.
    const first: { resolve?: (v: unknown) => void } = {};
    mockList.mockResolvedValue({ builder_resumes: [{ id: "r1", region: "india" }], enhanced_resumes: [], total: 1 });
    mockUpdate.mockImplementationOnce(() => new Promise((r) => { first.resolve = r; })).mockResolvedValue({});
    const older = applyRegionToAllResumes("us");
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1)); // r1 -> us in flight
    render(<Harness initial={{ resume_id: "r1", region: "us" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "uk" } });
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1); // the UK save waits
    await act(async () => { first.resolve!({}); await older; });
    await waitFor(() => expect(select().disabled).toBe(false));
    expect(mockUpdate).toHaveBeenLastCalledWith("r1", { region: "uk" });
  });
});

/**
 * PR #519 ai-review de5884ab P2: exports wait for a pending region save. The backend exports
 * the region saved on the resume, so an export that ran first would print the old region.
 * Harness: the page-header select next to a toolbar-less PreviewPanel, as on the builder page.
 */
function ExportHarness({ initial, apiRef }: { initial: Record<string, unknown>; apiRef: React.MutableRefObject<PreviewExportApi | null> }) {
  const [resumeData, setResumeData] = React.useState(initial);
  ctx.value = {
    resumeData, resumeId: "r1", setResumeData, selectedTemplate: "clean_simple", resumeStyle: {},
    enhancedAtsScore: null, enhancedSuggestions: [], enhancedDataVersion: 0, resumeSavedVersion: 0,
    sectionOrder: ["Personal Info"], previewCatalogueKey: null,
  };
  return (
    <>
      <ResumeRegionSelect />
      <PreviewPanel hideToolbar isTemplateSidebarOpen={false} onTabClick={() => {}} resumeId="r1" isEnhancedResume={false} exportApiRef={apiRef} />
    </>
  );
}

describe("PreviewPanel export and the region save", () => {
  const initial = { resume_id: "r1", region: "india", personalInfo: { fullname: "Test User" } };
  beforeEach(() => {
    mockDownload.mockReset().mockResolvedValue(new Blob(["pdf"]));
    // jsdom has no blob URLs and no navigation: stub the download link plumbing.
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  it("does not start the download until the region save has finished", async () => {
    let finishSave!: () => void;
    mockUpdate.mockImplementation(() => new Promise<void>((r) => { finishSave = r; }));
    const apiRef: React.MutableRefObject<PreviewExportApi | null> = { current: null };
    render(<ExportHarness initial={initial} apiRef={apiRef} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    let exported: Promise<void> | undefined;
    await act(async () => {
      exported = apiRef.current!.exportAs("PDF");
      await Promise.resolve();
    });
    expect(mockDownload).not.toHaveBeenCalled();
    await act(async () => { finishSave(); await exported; });
    expect(mockDownload).toHaveBeenCalledTimes(1);
  });

  // PR #682 review (599faa6d, P2): the other resumes are written one after another, and a write can hang up to the
  // http timeout. The open resume's export depends only on its own save, so it does not wait for them. The resume
  // list's download (waitForPendingRegionSave) can export any resume, so it still waits for them.
  it("waits for the open resume's save, not for the other resumes' writes (the list's download still does)", async () => {
    let finishOther!: () => void;
    mockList.mockResolvedValue({ builder_resumes: [{ id: "r1", region: "india" }, { id: "r2", region: "india" }], enhanced_resumes: [], total: 2 });
    mockUpdate.mockImplementation((id: string) => (id === "r2" ? new Promise<void>((r) => { finishOther = r; }) : Promise.resolve({})));
    const apiRef: React.MutableRefObject<PreviewExportApi | null> = { current: null };
    render(<ExportHarness initial={initial} apiRef={apiRef} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("r2", { region: "us" })); // still running
    let exported: Promise<void> | undefined;
    await act(async () => { exported = apiRef.current!.exportAs("PDF"); });
    let listMayExport = false;
    const listWait = waitForPendingRegionSave().then(() => { listMayExport = true; });
    try {
      await waitFor(() => expect(mockDownload).toHaveBeenCalledTimes(1));
      expect(listMayExport).toBe(false);
    } finally {
      await act(async () => { finishOther(); await exported; await listWait; }); // nothing is left running for the next test
    }
    expect(listMayExport).toBe(true);
    await waitFor(() => expect(select().disabled).toBe(false));
  });

  it("exports at once when no region save is running (control)", async () => {
    const apiRef: React.MutableRefObject<PreviewExportApi | null> = { current: null };
    render(<ExportHarness initial={initial} apiRef={apiRef} />);
    await act(async () => { await apiRef.current!.exportAs("PDF"); });
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("still exports after a failed save, once the select has rolled back", async () => {
    let failSave!: () => void;
    mockUpdate.mockImplementation(() => new Promise<void>((_, reject) => { failSave = () => reject(new Error("500")); }));
    const apiRef: React.MutableRefObject<PreviewExportApi | null> = { current: null };
    render(<ExportHarness initial={initial} apiRef={apiRef} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "uk" } });
    });
    let exported: Promise<void> | undefined;
    await act(async () => {
      exported = apiRef.current!.exportAs("DOCX");
      await Promise.resolve();
    });
    expect(mockDownload).not.toHaveBeenCalled();
    await act(async () => { failSave(); await exported; });
    await waitFor(() => expect(mockDownload).toHaveBeenCalledTimes(1));
    expect(select().value).toBe("india");
  });
});

/** PR #519 ai-review de5884ab P1 + P2: the tracking helpers in src/lib/resumeRegion.ts. */
describe("trackRegionSave / waitForPendingRegionSave", () => {
  const deferred = () => {
    let resolve!: () => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it("resolves at once when no save is pending", async () => {
    let done = false;
    await waitForPendingRegionSave().then(() => { done = true; });
    expect(done).toBe(true);
  });

  it("resolves only after the tracked save settles", async () => {
    const save = deferred();
    trackRegionSave(save.promise);
    let done = false;
    const waiting = waitForPendingRegionSave().then(() => { done = true; });
    await flush();
    expect(done).toBe(false);
    save.resolve();
    await waiting;
    expect(done).toBe(true);
  });

  it("resolves (does not throw) when the save fails, and leaves no unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      const save = deferred();
      trackRegionSave(save.promise);
      // The caller awaits the save itself and still sees the error.
      const callerSaw = save.promise.catch((e: unknown) => e);
      const waiting = waitForPendingRegionSave();
      save.reject(new Error("500"));
      await expect(waiting).resolves.toBeUndefined();
      await expect(callerSaw).resolves.toEqual(new Error("500"));

      // No export waiting: a failed save must not be an unhandled rejection either.
      const lone = deferred();
      trackRegionSave(lone.promise);
      lone.promise.catch(() => undefined); // the select's own try/catch
      lone.reject(new Error("500"));
      await flush();
      await flush();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("keeps waiting for an earlier save when a later one finishes first", async () => {
    const first = deferred();
    const second = deferred();
    trackRegionSave(first.promise);
    trackRegionSave(second.promise);
    let done = false;
    const waiting = waitForPendingRegionSave().then(() => { done = true; });
    second.resolve();
    await flush();
    expect(done).toBe(false);
    first.resolve();
    await waiting;
    expect(done).toBe(true);
  });

  it("also waits for a save tracked while it was already waiting", async () => {
    const first = deferred();
    trackRegionSave(first.promise);
    let done = false;
    const waiting = waitForPendingRegionSave().then(() => { done = true; });
    const late = deferred();
    trackRegionSave(late.promise);
    first.resolve();
    await flush();
    expect(done).toBe(false);
    late.resolve();
    await waiting;
    expect(done).toBe(true);
  });
});

/**
 * PR #682 review (P2, editor preview of the older style templates): TemplateOne to TemplateFive print each score as stored,
 * so the editor preview hands them the region's education score and personal fields, the same rules the exports use.
 */
describe("editor preview: the older style templates follow the region", () => {
  const EDUCATION = [{ degree: "BTech", scoreType: "CGPA", scoreValue: "8.5" }, { degree: "BA", scoreType: "Classification", scoreValue: "2:1" }];
  const PERSONAL = { fullname: "Test User", dateOfBirth: "2000-01-01", nationality: "Indian" };
  // An enhanced resume with an applied style template ('clean_simple' = TemplateTwo) is previewed with that template.
  const given = async (region: string) => {
    ctx.value = {
      selectedTemplate: "clean_simple", resumeData: { region, education: EDUCATION, personalInfo: PERSONAL }, resumeStyle: {},
      enhancedAtsScore: null, enhancedSuggestions: [], enhancedDataVersion: 0, resumeSavedVersion: 0, sectionOrder: ["Personal Info"],
      previewCatalogueKey: null,
    };
    render(<PreviewPanel hideToolbar isTemplateSidebarOpen={false} onTabClick={() => {}} resumeId="r1" isEnhancedResume />);
    return JSON.parse((await screen.findByTestId("style-template-data")).textContent ?? "null") as {
      education: { scoreType?: string }[];
      personalInfo: Record<string, unknown>;
    };
  };

  it("US: CGPA is written as GPA, the classification and the India-only personal fields are left out", async () => {
    const data = await given("us");
    expect(data.education.map((e) => e.scoreType)).toEqual(["GPA", undefined]);
    expect(data.personalInfo.dateOfBirth).toBeUndefined();
    expect(data.personalInfo.nationality).toBeUndefined();
    expect(data.personalInfo.fullname).toBe("Test User");
  });

  it("India keeps the scores as entered (no classification) and the personal fields (control)", async () => {
    const data = await given("india");
    expect(data.education.map((e) => e.scoreType)).toEqual(["CGPA", undefined]);
    expect(data.personalInfo.dateOfBirth).toBe("2000-01-01");
  });
});
