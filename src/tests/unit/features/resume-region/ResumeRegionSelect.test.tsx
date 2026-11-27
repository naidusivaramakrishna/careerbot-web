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
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template2", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template3", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template4", () => ({ default: () => null }));

import ResumeRegionSelect from "@/app/(resume)/builder/creation/_components/ResumeRegionSelect";
import PreviewPanel, { type PreviewExportApi } from "@/app/(resume)/builder/creation/_components/PreviewPanel";
import { trackRegionSave, waitForPendingRegionSave } from "@/lib/resumeRegion";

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
