import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { downloadResume } from "@/modules/candidate-features/resume-core/resumeApi";

const ctx = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ctx.value,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, canonicalStatus: null, setCanonicalScore: vi.fn(), markScoreStale: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({ useResumeScorePreview: () => ({ score: 0 }) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights", () => ({ useFixedTextHighlights: () => [] }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_lib/builderFixHighlights", () => ({ useBuilderFixHighlightUnits: () => [] }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/usePreviewLayout", () => ({
  usePreviewLayout: () => ({}),
  applyPreviewLayout: (s: unknown) => s,
}));
vi.mock("@/modules/candidate-features/resume-core/hooks/useCatalogues", () => ({ useCatalogues: () => ({ getCataloguesMap: () => ({}) }) }));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain", () => ({
  getAppliedCareerTemplate: () => null,
  resolveAccountEmail: () => Promise.resolve(null),
  useAccountEmail: () => null,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/ResumeRegionSelect", () => ({ default: () => null }));
// A style template prints its name and the section order PreviewPanel hands it ("context" when it gets none).
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne", () => ({
  default: ({ sectionOrder }: { sectionOrder?: string[] }) => <div data-testid="style-sections">TemplateOne:{sectionOrder ? sectionOrder.join("|") : "context"}</div>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({
  default: ({ sectionOrder }: { sectionOrder?: string[] }) => <div data-testid="style-sections">TemplateTwo:{sectionOrder ? sectionOrder.join("|") : "context"}</div>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree", () => ({
  default: ({ sectionOrder }: { sectionOrder?: string[] }) => <div data-testid="style-sections">TemplateThree:{sectionOrder ? sectionOrder.join("|") : "context"}</div>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour", () => ({
  default: ({ sectionOrder }: { sectionOrder?: string[] }) => <div data-testid="style-sections">TemplateFour:{sectionOrder ? sectionOrder.join("|") : "context"}</div>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive", () => ({
  default: ({ sectionOrder }: { sectionOrder?: string[] }) => <div data-testid="style-sections">TemplateFive:{sectionOrder ? sectionOrder.join("|") : "context"}</div>,
}));
// The template prints the section order it receives, so the test can read it.
vi.mock("@/modules/candidate-features/resume-builder/templates/Template2", () => ({
  default: ({ sectionOrder }: { sectionOrder: string[] }) => <div data-testid="printed-sections">{sectionOrder.join("|")}</div>,
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template3", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template4", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ downloadResume: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ downloadEnhancedResume: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import PreviewPanel from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";

const baseResume = {
  region: "india",
  personalInfo: { fullname: "Test User", email: "t@e.co", phone: "1" },
  professionalSummary: { summary: "Summary" },
  workExperience: [], education: [], projects: [], skills: {}, certifications: [],
};

const renderWith = (editorMainSections: string[] | null, exportApiRef?: React.MutableRefObject<unknown>, selectedTemplate = "clean_simple", isEnhancedResume = false) => {
  ctx.value = {
    selectedTemplate,
    resumeData: baseResume,
    resumeStyle: {},
    enhancedAtsScore: null,
    enhancedSuggestions: [],
    sectionOrder: ["Personal Info", "Projects", "Work Experience"],
    editorMainSections,
    setEditorMainSections: vi.fn(),
    previewCatalogueKey: null,
    isLoadingResume: false,
  };
  return render(
    <PreviewPanel isTemplateSidebarOpen={false} onTabClick={vi.fn()} resumeId="resume-1" exportApiRef={exportApiRef as never} isEnhancedResume={isEnhancedResume} />,
  );
};

describe("PreviewPanel prints the editor's main list", () => {
  it("passes the editor's list to the template, not the saved order", async () => {
    renderWith(["Personal Info", "Work Experience"]);
    expect((await screen.findByTestId("printed-sections")).textContent).toBe("Personal Info|Work Experience");
  });

  it("falls back to the saved order when the editor is not mounted", async () => {
    renderWith(null);
    expect((await screen.findByTestId("printed-sections")).textContent).toBe("Personal Info|Projects|Work Experience");
  });

  // Intended trade-off, pinned: a populated core section that the list leaves out is not printed (the
  // editor offers it back under "Add New Sections", see hiddenSectionContent.test.tsx).
  it("does not print a populated Professional Summary that the editor's list leaves out", async () => {
    renderWith(["Personal Info", "Work Experience"]);
    expect(baseResume.professionalSummary.summary).not.toBe("");
    expect((await screen.findByTestId("printed-sections")).textContent).not.toContain("Professional Summary");
  });
});

describe("a style template prints the editor's main list too", () => {
  afterEach(() => localStorage.clear());

  // Every style template id PreviewPanel knows, and the template it renders.
  const STYLE_TEMPLATES: Array<[string, string]> = [
    ["compact_professional", "TemplateOne"], ["clean_simple", "TemplateTwo"], ["minimalist_classic", "TemplateThree"],
    ["classic_horizontal_dividers", "TemplateThree"], ["professional_classic", "TemplateFour"],
    ["classic_professional", "TemplateFive"], ["classic_professional_variant", "TemplateFive"],
    ["1", "TemplateOne"], ["2", "TemplateTwo"], ["3", "TemplateThree"], ["4", "TemplateFour"], ["5", "TemplateFive"],
  ];

  it.each(STYLE_TEMPLATES)("passes the editor's list to the applied style template %s (%s), not the saved order", async (id, name) => {
    localStorage.setItem("user_chose_style", "true");
    renderWith(["Personal Info", "Work Experience"], undefined, id);
    expect((await screen.findByTestId("style-sections")).textContent).toBe(`${name}:Personal Info|Work Experience`);
  });

  it.each(STYLE_TEMPLATES)("passes the editor's list to the ATS template %s (%s) of an enhanced resume", async (id, name) => {
    renderWith(["Personal Info", "Work Experience"], undefined, id, true);
    expect((await screen.findByTestId("style-sections")).textContent).toBe(`${name}:Personal Info|Work Experience`);
  });

  it("passes the saved order when the editor is not mounted", async () => {
    localStorage.setItem("user_chose_style", "true");
    renderWith(null, undefined, "compact_professional");
    expect((await screen.findByTestId("style-sections")).textContent).toBe("TemplateOne:Personal Info|Projects|Work Experience");
  });
});

describe("the export uses the editor's main list", () => {
  it("passes the editor's list as the section order to the download, and the download succeeds", async () => {
    const createObjectURL = vi.fn(() => "blob:resume");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(window.URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(window.URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    vi.mocked(downloadResume).mockResolvedValue(new Blob(["resume"]) as never);

    const exportApiRef = { current: null as unknown };
    renderWith(["Personal Info", "Work Experience"], exportApiRef as React.MutableRefObject<unknown>);
    await waitFor(() => expect(exportApiRef.current).not.toBeNull());
    await (exportApiRef.current as { exportAs: (type: string) => Promise<void> }).exportAs("pdf");

    const call = (downloadResume as unknown as { mock: { calls: unknown[][] } }).mock.calls.at(-1)!;
    expect(call[6]).toEqual(["Personal Info", "Work Experience"]);
    expect(createObjectURL).toHaveBeenCalled();
    expect(screen.queryByText(/Failed to download/)).toBeNull();
  });
});
