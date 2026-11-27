/**
 * The real Education editor stays in step with an enhancer fix, so a template change cannot write the old data back.
 *
 * Reported: a location, an education end year and a certificate were fixed in the enhancer, then the template was changed
 * from "Mid-Level" to "Senior-Level" and the education end year was missing.
 *
 * The Education editor keeps its own list of entries and writes that list back to the resume whenever it changes. A fix
 * the enhancer applies to the resume (the end year) did not reach that list, so the next write-back (the backend's ids
 * arriving after a template change or a reload) put the entries as they were before the fix back into the resume.
 * Here the real provider and the real Education editor are mounted together and fed the backend's own responses.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import scan from "@/tests/fixtures/enhancer/real_fix_flow/get_after_scan.json";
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
  deleteResumeSectionItem: vi.fn(),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
  applyFix: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: (key: string) => (key === "source" ? "enhanced" : null) }) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useValidation", () => ({
  useValidation: () => ({
    errors: {}, validateRequired: vi.fn(() => true), clearError: vi.fn(), clearErrors: vi.fn(),
    clearSectionIndexErrors: vi.fn(), reindexErrors: vi.fn(), setFieldError: vi.fn(),
  }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null, toYearMonth: () => null }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import Education from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import { applyFix, getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";

let latest: ReturnType<typeof useResume>;
const Consumer = () => {
  latest = useResume();
  return <p>Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>;
};

// the page mounts the editor cards once the resume has loaded
const AfterLoad = ({ children }: { children: React.ReactNode }) => {
  const { isLoadingResume } = useResume();
  return isLoadingResume ? null : <>{children}</>;
};

const endDates = () => latest.resumeData.education.map((entry) => entry.endDate || "");

describe("the Education editor and an applied end-year fix", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(getEnhancedResume).mockResolvedValue(scan as never);
  });

  it("keeps the end year the fix wrote, through the template change and a reload from the server", async () => {
    const view = render(
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Consumer />
        <AfterLoad><Education /></AfterLoad>
      </ResumeProvider>,
    );
    await screen.findByText(/Name: /);
    await waitFor(() => expect(latest.resumeData.education.length).toBeGreaterThan(0));
    expect(endDates()).toEqual(["2023", "", ""]);

    vi.mocked(applyFix).mockResolvedValueOnce(fix2 as never);
    await act(async () => { await latest.applyManualFix("education_issue_1_year", "2022"); });
    expect(endDates(), "right after the fix").toEqual(["2023", "2022", ""]);
    // the editor card of that entry shows the year the fix wrote
    await waitFor(() => expect(view.container.textContent).toContain("2022"));

    // the template is changed: the Templates tab sets the template, the style and the section order
    act(() => {
      latest.setSelectedTemplate("compact_professional");
      latest.setResumeStyle((previous) => ({ ...previous, headingColor: "#000000" }));
      latest.setSectionOrder(["Personal Info", "Professional Summary", "Skills", "Education", "Certifications"]);
    });
    await waitFor(() => expect(latest.selectedTemplate).toBe("compact_professional"));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 600)); });
    expect(endDates(), "after the template change").toEqual(["2023", "2022", ""]);

    // the page is refreshed from what the server saved (the entries come back with their ids)
    vi.mocked(getEnhancedResume).mockResolvedValue(final as never);
    await act(async () => { await latest.reloadResumeFromServer(); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 600)); });
    expect(endDates(), "after a reload from the server").toEqual(["2023", "2022", ""]);
  }, 60000);

  it("keeps the fix while the form for a NEW entry is open next to the saved ones (the state after every add)", async () => {
    render(
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Consumer />
        <AfterLoad><Education /></AfterLoad>
      </ResumeProvider>,
    );
    await screen.findByText(/Name: /);
    await waitFor(() => expect(latest.resumeData.education.length).toBeGreaterThan(0));

    // the user opens the form for a new entry and has typed nothing in it
    fireEvent.click(screen.getByText("Add education"));
    await screen.findByPlaceholderText("School Name");

    vi.mocked(applyFix).mockResolvedValueOnce(fix2 as never);
    await act(async () => { await latest.applyManualFix("education_issue_1_year", "2022"); });
    expect(endDates()).toEqual(["2023", "2022", ""]);

    // then types: the editor's write-back must carry the fixed year, not the list as it was before the fix
    fireEvent.change(screen.getByPlaceholderText("School Name"), { target: { value: "New College" } });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(endDates().slice(0, 3)).toEqual(["2023", "2022", ""]);
    expect(latest.resumeData.education.map((entry) => entry.school)).toContain("New College");
  }, 60000);

  it("keeps the fix when it arrives while the user has ALREADY typed into the new-entry form", async () => {
    render(
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Consumer />
        <AfterLoad><Education /></AfterLoad>
      </ResumeProvider>,
    );
    await screen.findByText(/Name: /);
    await waitFor(() => expect(latest.resumeData.education.length).toBeGreaterThan(0));

    fireEvent.click(screen.getByText("Add education"));
    fireEvent.change(await screen.findByPlaceholderText("School Name"), { target: { value: "New College" } });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });

    vi.mocked(applyFix).mockResolvedValueOnce(fix2 as never);
    await act(async () => { await latest.applyManualFix("education_issue_1_year", "2022"); });
    expect(endDates().slice(0, 3)).toEqual(["2023", "2022", ""]);

    // the next keystroke must not write the saved entries as they were before the fix back over it
    fireEvent.change(screen.getByPlaceholderText("School Name"), { target: { value: "New College of Arts" } });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(endDates().slice(0, 3)).toEqual(["2023", "2022", ""]);
    expect(latest.resumeData.education.map((entry) => entry.school)).toContain("New College of Arts");
  }, 60000);

  it("shows a certificate the fix added, and its year, in the Certifications editor and keeps them after a reload", async () => {
    const view = render(
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Consumer />
        <AfterLoad><Certifications /></AfterLoad>
      </ResumeProvider>,
    );
    await screen.findByText(/Name: /);
    await waitFor(() => expect(latest.resumeData.education.length).toBeGreaterThan(0));
    const certificates = () => latest.resumeData.certifications.map((cert) => [cert.name, (cert as { year?: string }).year || ""]);

    vi.mocked(applyFix).mockResolvedValueOnce(fix3 as never);
    await act(async () => { await latest.applyManualFix("missing_certifications", "AWS Certified Solutions Architect"); });
    expect(certificates()).toEqual([["AWS Certified Solutions Architect", ""]]);
    await waitFor(() => expect(view.container.textContent).toContain("AWS Certified Solutions Architect"));

    vi.mocked(applyFix).mockResolvedValueOnce(fix4 as never);
    await act(async () => { await latest.applyManualFix("cert_0_year", "2024"); });
    expect(certificates()).toEqual([["AWS Certified Solutions Architect", "2024"]]);
    await waitFor(() => expect(view.container.textContent).toContain("2024"));

    act(() => { latest.setSelectedTemplate("compact_professional"); });
    vi.mocked(getEnhancedResume).mockResolvedValue(final as never);
    await act(async () => { await latest.reloadResumeFromServer(); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 600)); });
    expect(certificates()).toEqual([["AWS Certified Solutions Architect", "2024"]]);
    expect(view.container.textContent).toContain("2024");
  }, 60000);
});
