/**
 * reloadResumeFromServer (used after an AI score fix) replaces the editor's data with the saved resume. Two rules:
 *  - it keeps everything the first load keeps: the resume's region decides section titles, page size and the export;
 *  - one provider is kept while the URL goes from resume A to resume B, so a slow reload of A must never put A's data
 *    into the editor after the user has moved on to B.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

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
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";

let latest: ReturnType<typeof useResume>;
const Consumer = () => {
  latest = useResume();
  return <p>Loading: {String(latest.isLoadingResume)} Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>;
};
const Harness = ({ resumeId }: { resumeId: string }) => (
  <ResumeProvider resumeId={resumeId}>
    <Consumer />
  </ResumeProvider>
);

const resume = (id: string, fullname: string, extra: Record<string, unknown> = {}) => ({
  id,
  personalInfo: { fullname, email: "a@b.co", phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
  ...extra,
});

describe("reloadResumeFromServer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("keeps the resume's region", async () => {
    vi.mocked(getResumeById).mockResolvedValue(resume("A", "Ada", { region: "us" }) as never);
    render(<Harness resumeId="A" />);
    await waitFor(() => expect(latest.resumeData.resume_id).toBe("A"));
    await waitFor(() => expect(latest.isLoadingResume).toBe(false));
    expect(latest.resumeData.region).toBe("us");

    vi.mocked(getResumeById).mockResolvedValue(resume("A", "Ada Lovelace", { region: "us" }) as never);
    let reloaded = false;
    await act(async () => { reloaded = await latest.reloadResumeFromServer(); });

    expect(reloaded).toBe(true);
    expect(latest.resumeData.personalInfo.fullname).toBe("Ada Lovelace");
    expect(latest.resumeData.region).toBe("us");
  });

  // The Personal Info form (ResumeSide's formData) and an open editor modal are rebuilt from the resume only when
  // enhancedDataVersion moves. Without it the form kept the values from before the AI fix, and the next Personal Info
  // Save sent those back and undid the fix on the server.
  it("tells the form-backed editors the resume changed (enhancedDataVersion moves)", async () => {
    vi.mocked(getResumeById).mockResolvedValue(resume("A", "Ada") as never);
    render(<Harness resumeId="A" />);
    await waitFor(() => expect(latest.isLoadingResume).toBe(false));
    const before = latest.enhancedDataVersion;

    vi.mocked(getResumeById).mockResolvedValue(resume("A", "Ada Lovelace") as never);
    await act(async () => { await latest.reloadResumeFromServer(); });

    expect(latest.resumeData.personalInfo.fullname).toBe("Ada Lovelace");
    expect(latest.enhancedDataVersion).toBeGreaterThan(before);
  });

  // The open section editor (EditorTab) is keyed on this counter through useModalMountVersion: only a server reload
  // moves it, so an editor left open behind the Score tab remounts from the fixed data, and an auto-save never does.
  it("moves serverReloadVersion once per server reload", async () => {
    vi.mocked(getResumeById).mockResolvedValue(resume("A", "Ada") as never);
    render(<Harness resumeId="A" />);
    await waitFor(() => expect(latest.isLoadingResume).toBe(false));
    const before = latest.serverReloadVersion;

    vi.mocked(getResumeById).mockResolvedValue(resume("A", "Ada Lovelace") as never);
    await act(async () => { await latest.reloadResumeFromServer(); });

    expect(latest.serverReloadVersion).toBe(before + 1);
  });

  it("ignores a slow reload of resume A that finishes after the user moved to resume B", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id: string) => resume(id, id === "A" ? "Resume A" : "Resume B") as never);
    const { rerender } = render(<Harness resumeId="A" />);
    await waitFor(() => expect(screen.getByText(/Name: Resume A/)).toBeInTheDocument());

    // the reload of A starts and waits
    let releaseA: (value: unknown) => void = () => undefined;
    vi.mocked(getResumeById).mockImplementationOnce(() => new Promise((resolve) => { releaseA = resolve; }) as never);
    let reloadOfA: Promise<boolean> = Promise.resolve(false);
    act(() => { reloadOfA = latest.reloadResumeFromServer(); });

    // the user moves to B, which loads
    rerender(<Harness resumeId="B" />);
    await waitFor(() => expect(screen.getByText(/Name: Resume B/)).toBeInTheDocument());

    // now A's reply arrives
    let result = true;
    await act(async () => {
      releaseA(resume("A", "Resume A, reloaded"));
      result = await reloadOfA;
    });

    expect(result).toBe(false);
    expect(latest.resumeData.personalInfo.fullname).toBe("Resume B");
  });
});
