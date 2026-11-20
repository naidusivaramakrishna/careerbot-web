import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { downloadResume } from "@/api/resumeApi";

const ctx = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
}));

vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", () => ({
  useResume: () => ctx.value,
}));
vi.mock("@/app/(resume)/builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, canonicalStatus: null, setCanonicalScore: vi.fn(), markScoreStale: vi.fn() }),
}));
vi.mock("@/app/(resume)/builder/creation/_hooks/useResumeScorePreview", () => ({ useResumeScorePreview: () => ({ score: 0 }) }));
vi.mock("@/app/(resume)/builder/creation/_hooks/useFixedTextHighlights", () => ({ useFixedTextHighlights: () => [] }));
vi.mock("@/app/(resume)/builder/creation/_lib/builderFixHighlights", () => ({ useBuilderFixHighlightUnits: () => [] }));
vi.mock("@/app/(resume)/builder/creation/_hooks/usePreviewLayout", () => ({
  usePreviewLayout: () => ({}),
  applyPreviewLayout: (s: unknown) => s,
}));
vi.mock("@/hooks/useCatalogues", () => ({ useCatalogues: () => ({ getCataloguesMap: () => ({}) }) }));
vi.mock("@/app/(resume)/templates/_utils/activeTemplateDomain", () => ({
  getAppliedCareerTemplate: () => null,
  resolveAccountEmail: () => Promise.resolve(null),
}));
vi.mock("@/app/(resume)/builder/creation/_components/ResumeRegionSelect", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/templates/TemplateOne", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/templates/TemplateTwo", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/templates/TemplateThree", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/templates/TemplateFour", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/templates/TemplateFive", () => ({ default: () => null }));
// The template prints the section order it receives, so the test can read it.
vi.mock("@/app/(resume)/templates/Template2", () => ({
  default: ({ sectionOrder }: { sectionOrder: string[] }) => <div data-testid="printed-sections">{sectionOrder.join("|")}</div>,
}));
vi.mock("@/app/(resume)/templates/Template3", () => ({ default: () => null }));
vi.mock("@/app/(resume)/templates/Template4", () => ({ default: () => null }));
vi.mock("@/api/resumeApi", () => ({ downloadResume: vi.fn() }));
vi.mock("@/api/enhancerApi", () => ({ downloadEnhancedResume: vi.fn() }));
vi.mock("@/lib/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import PreviewPanel from "@/app/(resume)/builder/creation/_components/PreviewPanel";

const baseResume = {
  region: "india",
  personalInfo: { fullname: "Test User", email: "t@e.co", phone: "1" },
  professionalSummary: { summary: "Summary" },
  workExperience: [], education: [], projects: [], skills: {}, certifications: [],
};

const renderWith = (editorMainSections: string[] | null, exportApiRef?: React.MutableRefObject<unknown>) => {
  ctx.value = {
    selectedTemplate: "clean_simple",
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
    <PreviewPanel isTemplateSidebarOpen={false} onTabClick={vi.fn()} resumeId="resume-1" exportApiRef={exportApiRef as never} />,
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
