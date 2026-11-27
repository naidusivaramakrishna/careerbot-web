/**
 * The years of every section survive a template, style and section-order change in the real provider.
 * (Reported with the enhancer: an education end year went missing after the template was switched.) The data is the
 * AI-shaped enhanced data after the fixes: the years sit under the AI's own keys (end_date, year ...).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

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

let latest: ReturnType<typeof useResume>;
const Consumer = () => {
  latest = useResume();
  return <p>Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>;
};

const enhanced = {
  id: "enhanced-1",
  enhanced_data: {
    personalInfo: { fullname: "Veni", email: "veni@example.com", phone: "+917671052890", location: "Hyderabad" },
    professionalSummary: { summary: "Full-stack developer", targetRole: "Developer" },
    education: [{ id: "e1", degree: "B.Tech", institution: "JNTU", end_date: "2022", start_date: "2018" }],
    workExperience: [{ id: "w1", jobTitle: "Engineer", company: "Acme", start_date: "2023", end_date: "2025" }],
    projects: [{ id: "p1", name: "Ledger", description: "x", start_date: "2020", end_date: "2021" }],
    internships: [{ id: "i1", role: "Intern", company: "Co", start_date: "2019", end_date: "2020" }],
    certifications: [{ id: "c1", name: "AWS SAA", issuer: "AWS", year: "2024", issuedBy: "AWS" }],
    achievements: [{ id: "a1", title: "Prize", description: "x", date: "2021" }],
    volunteering: [{ id: "v1", organization: "Org", role: "V", start_date: "2017", end_date: "2018" }],
    awards: [{ id: "aw1", title: "Best", issuedBy: "Acme", year: "2023" }],
  },
};

const years = () => ({
  education: [latest.resumeData.education[0]?.startDate, latest.resumeData.education[0]?.endDate],
  experience: [latest.resumeData.workExperience[0]?.startDate, latest.resumeData.workExperience[0]?.endDate],
  project: [latest.resumeData.projects[0]?.startDate, latest.resumeData.projects[0]?.endDate],
  internship: [latest.resumeData.internships[0]?.startDate, latest.resumeData.internships[0]?.endDate],
  certification: [latest.resumeData.certifications[0]?.issueDate, (latest.resumeData.certifications[0] as { year?: string })?.year],
  achievement: latest.resumeData.achievements[0]?.date,
  volunteering: [latest.resumeData.volunteering[0]?.startDate, latest.resumeData.volunteering[0]?.endDate],
  award: latest.resumeData.awards[0]?.year,
});

describe("years of every section after the enhancer data is loaded", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(getEnhancedResume).mockResolvedValue(enhanced as never);
  });

  it("are all present, and are unchanged by a template, style and section-order switch", async () => {
    render(<ResumeProvider resumeId="enhanced-1" source="enhanced"><Consumer /></ResumeProvider>);
    await screen.findByText("Name: Veni");
    const loaded = years();
    expect(loaded).toEqual({
      education: ["2018", "2022"], experience: ["2023", "2025"], project: ["2020", "2021"], internship: ["2019", "2020"],
      certification: ["2024", "2024"], achievement: "2021", volunteering: ["2017", "2018"], award: "2023",
    });

    act(() => {
      latest.setSelectedTemplate("compact_professional");
      latest.setResumeStyle((prev) => ({ ...prev, headingColor: "#000000" }));
      latest.setSectionOrder(["Personal Info", "Professional Summary", "Work Experience", "Education"]);
    });
    await waitFor(() => expect(latest.selectedTemplate).toBe("compact_professional"));

    expect(years()).toEqual(loaded);
  });
});
