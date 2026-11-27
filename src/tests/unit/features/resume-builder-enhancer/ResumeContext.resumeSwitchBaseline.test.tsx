/**
 * Moving from one uploaded resume to another in the same provider must not give the second resume the first one's
 * text as its "changed text" baseline.
 *
 * creation/layout.tsx keeps ONE ResumeProvider while the URL goes from resume A to resume B. The provider's load
 * effect sets isLoadingResume back to true, but an effect runs after the render: for one render the provider already
 * has B's id while resumeData is still A's and isLoadingResume is still false. useChangedTextHighlights took its
 * baseline in exactly that render, wrote A's text into the browser under B's key, and from then on (reloads included)
 * every line of B that differs from A was painted green as "changed".
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";

import scan from "@/tests/fixtures/enhancer/real_fix_flow/get_after_scan.json";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { useChangedTextHighlights, resetChangedTextBaselines } from "@/modules/candidate-features/resume-builder/creation/_hooks/useChangedTextHighlights";
import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import { collectTextUnits, unitKey } from "@/modules/candidate-features/resume-builder/creation/_utils/fixedTextHighlight";
import { hashUnitKey } from "@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines";

const SUMMARY_A = "Summary written only in resume A about building data pipelines";
const SUMMARY_B = "Summary written only in resume B about teaching mathematics";

const withSummary = (id: string, summary: string) => {
  const copy = JSON.parse(JSON.stringify(scan));
  copy.id = id;
  copy.enhanced_resume_id = id;
  copy.enhanced_data.summary = summary;
  if (copy.enhancer_state?.resume) copy.enhancer_state.resume.summary = summary;
  return copy;
};

// What PreviewPanel does: the baseline waits for the provider to finish loading THIS resume's data.
let latestUnits: { text: string }[] = [];
let latestSummary = "";
let latestLoading: boolean | undefined;
const Preview = ({ id }: { id: string }) => {
  const { resumeData, isLoadingResume, isResumeDataCurrent } = useResume();
  latestSummary = resumeData.professionalSummary.summary;
  latestLoading = isLoadingResume;
  latestUnits = useChangedTextHighlights(id, resumeData, isLoadingResume !== true && isResumeDataCurrent !== false);
  return null;
};

const Page = ({ id }: { id: string }) => (
  <ResumeProvider resumeId={id} source="enhanced">
    <Preview id={id} />
  </ResumeProvider>
);

const storedBaseline = (id: string): string => window.localStorage.getItem(`ats-changed-text-baseline:${id}`) ?? "";
// The browser keeps each line's hash, not its text: the stored form of the summary line `text`.
const line = (text: string): string => {
  const unit = collectTextUnits({ professionalSummary: { summary: text } }).find((candidate) => candidate.text === text);
  return unit ? `"${hashUnitKey(unitKey(unit))}"` : `<no summary line for ${text}>`;
};

describe("changed-text baseline when the provider moves to another resume", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    resetChangedTextBaselines();
    vi.mocked(getEnhancedResume).mockImplementation(async (id: string) =>
      (id === "resume-b" ? withSummary("resume-b", SUMMARY_B) : withSummary("resume-a", SUMMARY_A)) as never,
    );
  });

  it("takes resume B's baseline from B's own text, never from A's", async () => {
    const page = render(<Page id="resume-a" />);
    await waitFor(() => expect(latestSummary).toBe(SUMMARY_A));
    await waitFor(() => expect(storedBaseline("resume-a")).toContain(line(SUMMARY_A)));

    await act(async () => {
      page.rerender(<Page id="resume-b" />);
    });
    await waitFor(() => expect(latestSummary).toBe(SUMMARY_B));

    // B's baseline is B as it was opened: A's text is not in it, and nothing of B is painted as changed.
    expect(storedBaseline("resume-b")).toContain(line(SUMMARY_B));
    expect(storedBaseline("resume-b")).not.toContain(line(SUMMARY_A));
    expect(latestUnits.map((unit) => unit.text)).not.toContain(SUMMARY_B);
  });

  // The load of B fails: the loading flag drops while resumeData still holds A. A's text must not become B's baseline.
  it("a failed load of resume B stores no baseline for B, and B's later successful open takes B's own text", async () => {
    const page = render(<Page id="resume-a" />);
    await waitFor(() => expect(latestSummary).toBe(SUMMARY_A));
    await waitFor(() => expect(storedBaseline("resume-a")).toContain(line(SUMMARY_A)));

    vi.mocked(getEnhancedResume).mockImplementation(async (id: string) => {
      if (id === "resume-b") throw new Error("network down");
      return withSummary("resume-a", SUMMARY_A) as never;
    });
    await act(async () => {
      page.rerender(<Page id="resume-b" />);
    });
    await waitFor(() => expect(latestLoading).toBe(false));
    expect(latestSummary).toBe(SUMMARY_A);
    expect(storedBaseline("resume-b")).toBe("");
    expect(latestUnits).toEqual([]);

    // B opens fine later (a fresh provider, as after a reload): its baseline is B's text, nothing of B painted.
    page.unmount();
    resetChangedTextBaselines();
    vi.mocked(getEnhancedResume).mockImplementation(async () => withSummary("resume-b", SUMMARY_B) as never);
    render(<Page id="resume-b" />);
    await waitFor(() => expect(latestSummary).toBe(SUMMARY_B));
    await waitFor(() => expect(storedBaseline("resume-b")).toContain(line(SUMMARY_B)));
    expect(storedBaseline("resume-b")).not.toContain(line(SUMMARY_A));
    expect(latestUnits.map((unit) => unit.text)).not.toContain(SUMMARY_B);
  });

  it("control: A's own baseline is A's text and the unchanged resume paints nothing", async () => {
    render(<Page id="resume-a" />);
    await waitFor(() => expect(latestSummary).toBe(SUMMARY_A));
    await waitFor(() => expect(storedBaseline("resume-a")).toContain(line(SUMMARY_A)));
    expect(latestUnits).toEqual([]);
  });
});
