/**
 * The enhancer's applied fixes stay in the resume when the template is changed.
 *
 * Reported: a location, an education end date and a certificate were fixed in the enhancer, then the template was
 * changed from "Mid-Level" to "Senior-Level" and the education end year was missing. This replays the real thing:
 * the fixtures are the backend's own responses (scan, then each fix) for a real parsed resume, fed to the real
 * provider; after every step, after the template/style change and after a reload from the server the fixed data
 * must be there. A template only changes how the resume is drawn, never what it holds.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

import scan from "@/tests/fixtures/enhancer/real_fix_flow/get_after_scan.json";
import fix1 from "@/tests/fixtures/enhancer/real_fix_flow/fix1_location.json";
import fix2 from "@/tests/fixtures/enhancer/real_fix_flow/fix2_education_year.json";
import fix3 from "@/tests/fixtures/enhancer/real_fix_flow/fix3_certificate.json";
import fix4 from "@/tests/fixtures/enhancer/real_fix_flow/fix4_certificate_year.json";
import final from "@/tests/fixtures/enhancer/real_fix_flow/get_final.json";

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
  applyFix: vi.fn(),
}));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { applyFix, getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";

let latest: ReturnType<typeof useResume>;
const Consumer = () => {
  latest = useResume();
  return <p>Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>;
};

const snapshot = () => ({
  location: latest.resumeData.personalInfo.location,
  educationEndYears: latest.resumeData.education.map((entry) => entry.endDate || ""),
  certificates: latest.resumeData.certifications.map((cert) => [cert.name, (cert as { year?: string }).year || "", cert.issueDate || ""]),
});

const AFTER_ALL_FIXES = {
  location: "Hyderabad, Telangana, India",
  educationEndYears: ["2023", "2022", ""],
  certificates: [["AWS Certified Solutions Architect", "2024", "2024"]],
};

describe("enhancer fixes and a template change", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(getEnhancedResume).mockResolvedValue(scan as never);
  });

  it("every fix is applied to the resume, and none is lost by a template change or a reload", async () => {
    render(<ResumeProvider resumeId="enhanced-1" source="enhanced"><Consumer /></ResumeProvider>);
    await screen.findByText(/Name: /);
    await waitFor(() => expect(latest.resumeData.education.length).toBeGreaterThan(0));
    expect(snapshot()).toEqual({ location: "", educationEndYears: ["2023", "", ""], certificates: [] });

    const steps = [
      [fix1, "contact_issue_0", "Hyderabad, Telangana, India", { location: "Hyderabad, Telangana, India", educationEndYears: ["2023", "", ""], certificates: [] }],
      [fix2, "education_issue_1_year", "2022", { location: "Hyderabad, Telangana, India", educationEndYears: ["2023", "2022", ""], certificates: [] }],
      [fix3, "missing_certifications", "AWS Certified Solutions Architect", {
        location: "Hyderabad, Telangana, India", educationEndYears: ["2023", "2022", ""], certificates: [["AWS Certified Solutions Architect", "", ""]],
      }],
      [fix4, "cert_0_year", "2024", AFTER_ALL_FIXES],
    ] as const;
    for (const [response, card, value, expected] of steps) {
      vi.mocked(applyFix).mockResolvedValueOnce(response as never);
      await act(async () => { await latest.applyManualFix(card, value); });
      expect(snapshot(), `after ${card}`).toEqual(expected);
    }

    // the template is changed (the Templates tab sets the template, the style and the section order)
    act(() => {
      latest.setSelectedTemplate("compact_professional");
      latest.setResumeStyle((previous) => ({ ...previous, headingColor: "#000000" }));
      latest.setSectionOrder(["Personal Info", "Professional Summary", "Skills", "Education", "Certifications"]);
    });
    await waitFor(() => expect(latest.selectedTemplate).toBe("compact_professional"));
    expect(snapshot(), "after the template change").toEqual(AFTER_ALL_FIXES);

    // and the page is refreshed from what the server saved
    vi.mocked(getEnhancedResume).mockResolvedValue(final as never);
    await act(async () => { await latest.reloadResumeFromServer(); });
    expect(snapshot(), "after a reload from the server").toEqual(AFTER_ALL_FIXES);
  });
});
