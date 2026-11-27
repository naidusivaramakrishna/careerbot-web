/**
 * A resume downloaded from the resume list is the same file as the one the builder's Export gives: for the same saved
 * settings, the list sends the builder's template, catalogue, colours, fonts, spacing, career level, layout and section
 * names. The builder's real PreviewPanel runs (handleExport); only the network call is replaced.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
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
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/ResumeRegionSelect", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: vi.fn().mockResolvedValue({ email: "ada@example.com" }) }));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain", () => ({
  getAppliedCareerTemplate: () => null,
  resolveAccountEmail: () => Promise.resolve("ada@example.com"),
  useAccountEmail: () => "ada@example.com",
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template2", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template3", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template4", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ downloadResume: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ downloadEnhancedResume: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import PreviewPanel from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import { listExportOptions } from "@/modules/candidate-features/resume-builder/_lib/exportOptions";
import { saveSectionTitles } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";

const EMAIL = "ada@example.com";
const STYLE = {
  fontFamily: "Georgia", lineSpacing: "1.3", accentColor: "#123456", headingColor: "#222222", sectionHeaderBg: "#abcdef",
  fontSize: "11", pageMargin: "wide", sectionSpacing: "compact", alignment: "left",
};

const savedSettings = (catalogue: string) => {
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("selected_catalogue", catalogue);
  localStorage.setItem(`selectedTemplateId_${EMAIL}`, "tpl-senior");
  localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "tpl-senior", name: "Senior Manager Template" }]));
  localStorage.setItem(`resumeStyle_${EMAIL}`, JSON.stringify(STYLE));
  saveSectionTitles(EMAIL, "r1", { Education: "Studies", "Work Experience": "Career History" });
};

/** The builder's Export for resume r1 with the style the editor holds (the same record the list reads). */
const builderExport = async (enhanced: boolean) => {
  ctx.value = {
    selectedTemplate: "clean_simple",
    resumeData: { region: "india", personalInfo: { fullname: "Ada" }, professionalSummary: { summary: "S" }, workExperience: [], education: [], projects: [], skills: {}, certifications: [] },
    resumeStyle: STYLE,
    enhancedAtsScore: null,
    enhancedSuggestions: [],
    sectionOrder: ["Personal Info"],
    editorMainSections: ["Personal Info"],
    setEditorMainSections: vi.fn(),
    previewCatalogueKey: null,
    isLoadingResume: false,
    resumeId: "r1",
  };
  const ref = { current: null as unknown };
  render(<PreviewPanel isTemplateSidebarOpen={false} onTabClick={vi.fn()} resumeId="r1" isEnhancedResume={enhanced} exportApiRef={ref as never} />);
  await waitFor(() => expect(ref.current).not.toBeNull());
  await new Promise((resolve) => setTimeout(resolve, 20));      // the account email resolves
  await (ref.current as { exportAs: (type: string) => Promise<void> }).exportAs("pdf");
  const mock = enhanced ? vi.mocked(downloadEnhancedResume) : vi.mocked(downloadResume);
  return mock.mock.calls.at(-1) as unknown[];
};

const strip = (value: unknown) => JSON.parse(JSON.stringify(value ?? null));

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window.URL, "createObjectURL", { value: vi.fn(() => "blob:resume"), configurable: true, writable: true });
  Object.defineProperty(window.URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
  vi.mocked(downloadResume).mockReset().mockResolvedValue(new Blob(["x"]) as never);
  vi.mocked(downloadEnhancedResume).mockReset().mockResolvedValue(new Blob(["x"]) as never);
});
afterEach(() => localStorage.clear());

describe.each(["galaxy", "classic_formal_not_a_key", ""])("saved catalogue %j", (catalogue) => {
  it("a builder resume: the list sends what the builder's Export sends", async () => {
    savedSettings(catalogue);
    if (!catalogue) localStorage.removeItem("selected_catalogue");
    const built = await builderExport(false);
    const list = listExportOptions({ resumeId: "r1", source: "builder", accountEmail: EMAIL, resume: {} });
    expect(built[2]).toEqual(list.catalogueTemplateId);
    expect(built[3]).toEqual(list.domainTemplateId);
    expect(built[4]).toEqual(list.sectionBgColor);
    expect(built[5]).toEqual(list.accentColor);
    expect(built[7]).toEqual(list.fontFamily);
    expect(built[8]).toEqual(list.lineSpacing);
    expect(built[9]).toEqual(list.careerLevel);
    expect(strip(built[10])).toEqual(strip(list.layout));
    expect(built[12]).toEqual(list.sectionTitles);
  });
});

describe("an enhanced resume", () => {
  it("the list sends what the builder's Export sends, including the template chosen for this resume", async () => {
    savedSettings("galaxy");
    localStorage.setItem("enhancedTemplateBackendId_r1", "tpl-enh");
    const built = await builderExport(true);
    const list = listExportOptions({ resumeId: "r1", source: "enhanced", accountEmail: EMAIL });
    expect(built[2]).toBe("tpl-enh");
    expect(built[2]).toEqual(list.catalogueTemplateId);
    expect(built[3]).toEqual(list.domainTemplateId);
    expect(built[5]).toEqual(list.accentColor);
    expect(built[7]).toEqual(list.fontFamily);
    expect(built[9]).toEqual(list.careerLevel);
    expect(strip(built[10])).toEqual(strip(list.layout));
    expect(built[12]).toEqual(list.sectionTitles);
  });
});
