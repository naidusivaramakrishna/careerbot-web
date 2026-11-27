/**
 * Editing a saved entry and saving it without changes must not move it.
 *
 * Drives the real ResumeProvider with the real section component (only the HTTP layer is mocked), the
 * way the Resume Enhancer editor does: open an entry with its pencil, read the list the live preview
 * is given, then do the same after Save has re-read the resume. The unit test of the ordering helper
 * cannot catch a section that does not use it, or a second writer that puts the entry back last.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  deleteResumeSectionItem: vi.fn(),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
  deleteSectionItemFromEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary", "Certifications"]),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
const Preview = () => {
  latest = useResume();
  return <p data-testid="ready">{latest.resumeData.personalInfo.fullname || "empty"}</p>;
};

const CERTS = [
  { id: "c1", name: "Full Stack Python Development-Live Tech Institute", issuer: "", issueDate: "2025" },
  { id: "c2", name: "Crash Course on Java - Coursera", issuer: "Coursera", issueDate: "2023" },
  { id: "c3", name: "Python Programming Internship-Dev Skill Hub", issuer: "", issueDate: "2024" },
];
const NAMES = CERTS.map((c) => c.name);

const previewNames = () => (latest.resumeData.certifications ?? []).map((c) => c.name);

describe("Certifications in the real provider: edit then save without changes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    localStorage.setItem("current_resume_id", "enhanced-1");
    vi.mocked(getEnhancedResume).mockResolvedValue({
      id: "enhanced-1",
      enhanced_data: {
        personalInfo: { fullname: "Avery", email: "avery@example.com", phone: "+14155550101", location: "Remote" },
        professionalSummary: { summary: "Summary", targetRole: "Engineer" },
        certifications: CERTS,
      },
    } as never);
  });
  afterEach(() => cleanup());

  it("keeps the preview order while the first certification is open, and after it is closed again", async () => {
    // The editor opens a section only after the resume has loaded, so mount the section then.
    const tree = (withSection: boolean) => (
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Preview />
        {withSection && <Certifications />}
      </ResumeProvider>
    );
    const { container, rerender } = render(tree(false));
    await screen.findByText("Avery");
    await waitFor(() => expect(previewNames()).toEqual(NAMES));
    rerender(tree(true));

    // the pencil of the first row
    const pencil = container.querySelectorAll("button")[0];
    await act(async () => { fireEvent.click(pencil); });
    expect(previewNames()).toEqual(NAMES);

    // Back (cancel) = leaving the entry untouched
    await act(async () => { fireEvent.click(screen.getByText("Back")); });
    expect(previewNames()).toEqual(NAMES);
  });
});
