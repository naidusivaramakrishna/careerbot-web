/**
 * Pins what a reload does to a saved section order (ResumeContext, the restore step after load):
 * populated optional sections (Certifications, Languages, ...) are added back to the order, so they
 * return to the editor list and print again even if a template switch had left them out. Populated core
 * sections (Professional Summary, Projects, ...) are NOT added back: they stay out of the list, the
 * preview and the export, and "Add New Sections" offers them back (hiddenSectionContent.test.tsx).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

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
import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import { saveSectionOrder } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

let latest: ReturnType<typeof useResume>;
const Consumer = () => {
  latest = useResume();
  return <p>Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>;
};

describe("ResumeContext reload and a saved order that leaves populated sections out", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // each resume keeps its own saved order (AB#3248): this is the order of the resume that is loaded below
    saveSectionOrder(null, "enhanced-1", ["Personal Info", "Work Experience"]);
    vi.mocked(getEnhancedResume).mockResolvedValue({
      id: "enhanced-1",
      enhanced_data: {
        personalInfo: { fullname: "Veni", email: "veni@example.com", phone: "+917671052890", location: "X" },
        professionalSummary: { summary: "Full-stack developer", targetRole: "Developer" },
        workExperience: [{ jobTitle: "Engineer", company: "Acme" }],
        projects: [{ name: "Ledger rewrite", description: "Rebuilt the ledger." }],
        certifications: [{ name: "AWS SAA", issuer: "AWS" }],
        languages: ["English"],
      },
    } as never);
  });
  afterEach(() => localStorage.clear());

  it("adds populated optional sections back, but not populated core sections", async () => {
    render(
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Consumer />
      </ResumeProvider>,
    );
    await screen.findByText("Name: Veni");
    await waitFor(() => expect(latest.sectionOrder).toEqual(expect.arrayContaining(["Certifications", "Languages"])));
    expect(latest.sectionOrder).not.toContain("Professional Summary");
    expect(latest.sectionOrder).not.toContain("Projects");
    // The content of the sections left out is still loaded, not dropped.
    expect(latest.resumeData.professionalSummary.summary).toBe("Full-stack developer");
    expect(latest.resumeData.projects).toHaveLength(1);
  });
});
