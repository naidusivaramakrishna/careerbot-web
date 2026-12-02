/**
 * The preview panel and an unchecked personal detail: the template is given the resume without it, a check or uncheck
 * in the editor shows at once, and the download (builder and enhanced resume) names it.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { downloadResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { downloadEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";

const ctx = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: () => ctx.value }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, canonicalStatus: null, setCanonicalScore: vi.fn(), markScoreStale: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({ useResumeScorePreview: () => ({ score: 0 }) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights", () => ({ useFixedTextHighlights: () => [] }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_lib/builderFixHighlights", () => ({ useBuilderFixHighlightUnits: () => [] }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/usePreviewLayout", () => ({ usePreviewLayout: () => ({}), applyPreviewLayout: (s: unknown) => s }));
vi.mock("@/modules/candidate-features/resume-core/hooks/useCatalogues", () => ({ useCatalogues: () => ({ getCataloguesMap: () => ({}) }) }));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain", () => ({
  getAppliedCareerTemplate: () => null,
  resolveAccountEmail: () => Promise.resolve(null),
  useAccountEmail: () => "ada@example.com",
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/ResumeRegionSelect", () => ({ default: () => null }));
// The template reports the personal details it was given.
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({
  default: ({ data }: { data: { personalInfo: object; professionalSummary: { summary: string } } }) => (
    <>
      <div data-testid="info">{JSON.stringify(data.personalInfo)}</div>
      <div data-testid="summary">{data.professionalSummary.summary}</div>
    </>
  ),
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ downloadResume: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ downloadEnhancedResume: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import PreviewPanel from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import { setPersonalHidden } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenPersonalStorage";
import { setContentHidden } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { setSummaryPreview } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryPreviewStore";

const EMAIL = "ada@example.com";
const resumeData = {
  region: "india",
  personalInfo: { fullname: "Ada Lovelace", email: "t@e.co", countryCode: "+91", phone: "9876543210", location: "Pune" },
  professionalSummary: { summary: "Summary" },
  workExperience: [], education: [], projects: [], skills: {}, certifications: [],
};

const renderPanel = (opts: { enhanced?: boolean; exportApiRef?: React.MutableRefObject<unknown> } = {}) => {
  ctx.value = {
    selectedTemplate: "clean_simple", resumeData, resumeStyle: {}, enhancedAtsScore: null, enhancedSuggestions: [],
    sectionOrder: ["Personal Info"], editorMainSections: ["Personal Info"], setEditorMainSections: vi.fn(),
    previewCatalogueKey: null, isLoadingResume: false, resumeId: "resume-1",
  };
  return render(
    <PreviewPanel isTemplateSidebarOpen={false} onTabClick={vi.fn()} resumeId="resume-1" isEnhancedResume={opts.enhanced ?? false} exportApiRef={opts.exportApiRef as never} />,
  );
};
const given = async () => JSON.parse((await screen.findByTestId("info")).textContent ?? "{}");

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("user_chose_style", "true");
  vi.mocked(downloadResume).mockReset();
  vi.mocked(downloadEnhancedResume).mockReset();
});
afterEach(() => localStorage.clear());

describe("the preview leaves out an unchecked detail", () => {
  it("gives the template every detail when all are checked", async () => {
    renderPanel();
    expect(await given()).toEqual(resumeData.personalInfo);
  });

  it("gives the template the resume without what is unchecked for this resume", async () => {
    setPersonalHidden(EMAIL, "resume-1", "phone", true);
    setPersonalHidden(EMAIL, "resume-2", "location", true);
    renderPanel();
    expect(await given()).toEqual({ ...resumeData.personalInfo, phone: "", countryCode: "" });
    expect(resumeData.personalInfo.phone).toBe("9876543210");
  });

  it("follows a check or uncheck made in the editor at once", async () => {
    renderPanel();
    await given();
    act(() => setPersonalHidden(EMAIL, "resume-1", "location", true));
    await waitFor(async () => expect((await given()).location).toBe(""));
    act(() => setPersonalHidden(EMAIL, "resume-1", "location", false));
    await waitFor(async () => expect((await given()).location).toBe("Pune"));
  });
});

describe("the preview shows the AI suggestion chosen in the editor", () => {
  const summary = async () => (await screen.findByTestId("summary")).textContent;
  afterEach(() => setSummaryPreview("resume-1", null));

  it("in the summary's place while chosen, then the resume's summary again", async () => {
    renderPanel();
    expect(await summary()).toBe("Summary");
    act(() => setSummaryPreview("resume-1", "Chosen & new <b>text</b>"));
    expect(await summary()).toBe("Chosen &amp; new &lt;b&gt;text&lt;/b&gt;"); // text, never markup
    expect(resumeData.professionalSummary.summary).toBe("Summary");
    act(() => setSummaryPreview("resume-1", null));
    expect(await summary()).toBe("Summary");
  });

  it("only for this resume, and also when the summary is unchecked", async () => {
    setContentHidden(EMAIL, "resume-1", "summary", true);
    renderPanel();
    expect(await summary()).toBe("");
    act(() => setSummaryPreview("resume-2", "Other"));
    expect(await summary()).toBe("");
    act(() => setSummaryPreview("resume-1", "Chosen"));
    expect(await summary()).toBe("Chosen");
  });
});

describe("the download names the unchecked details", () => {
  const exportAs = async (ref: { current: unknown }) => {
    await waitFor(() => expect(ref.current).not.toBeNull());
    await (ref.current as { exportAs: (type: string) => Promise<void> }).exportAs("pdf");
  };
  beforeEach(() => {
    Object.defineProperty(window.URL, "createObjectURL", { value: vi.fn(() => "blob:resume"), configurable: true, writable: true });
    Object.defineProperty(window.URL, "revokeObjectURL", { value: vi.fn(), configurable: true, writable: true });
  });

  it.each([
    ["builder", false, downloadResume, 13],
    ["enhanced", true, downloadEnhancedResume, 14],
  ] as const)("a %s resume", async (_kind, enhanced, download, position) => {
    vi.mocked(download).mockResolvedValue(new Blob(["resume"]) as never);
    const ref = { current: null as unknown };
    renderPanel({ enhanced, exportApiRef: ref as React.MutableRefObject<unknown> });
    await waitFor(() => expect(ref.current).not.toBeNull());
    act(() => setPersonalHidden(EMAIL, "resume-1", "email", true)); // unchecked after the first render
    await exportAs(ref);
    expect((vi.mocked(download).mock.calls.at(-1) as unknown[])[position]).toEqual(["email"]);
  });
});
