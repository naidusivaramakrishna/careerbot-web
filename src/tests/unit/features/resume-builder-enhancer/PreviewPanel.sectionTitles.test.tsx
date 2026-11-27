/**
 * A section the user renamed ("Rename" in a section's menu) is a heading in the preview and in the downloaded file. The
 * preview panel reads the names kept for this resume, hands them to the template it draws, follows a rename made in the
 * editor at once, and sends the same names with the download (PDF and Word, builder resume and enhanced resume).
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

// Each template reports the section names it was given.
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">TemplateOne:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">TemplateTwo:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">TemplateThree:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">TemplateFour:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">TemplateFive:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template2", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">Template2:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template3", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">Template3:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template4", () => ({
  default: ({ sectionTitles }: { sectionTitles?: Record<string, string> }) => (
    <div data-testid="titles">Template4:{JSON.stringify(sectionTitles ?? null)}</div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ downloadResume: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ downloadEnhancedResume: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import PreviewPanel from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import { saveSectionTitles } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";

const EMAIL = "ada@example.com";
const baseResume = {
  region: "india",
  personalInfo: { fullname: "Test User", email: "t@e.co", phone: "1" },
  professionalSummary: { summary: "Summary" },
  workExperience: [], education: [], projects: [], skills: {}, certifications: [],
};

const renderPanel = (opts: { template?: string; enhanced?: boolean; exportApiRef?: React.MutableRefObject<unknown> } = {}) => {
  ctx.value = {
    selectedTemplate: opts.template ?? "clean_simple",
    resumeData: baseResume,
    resumeStyle: {},
    enhancedAtsScore: null,
    enhancedSuggestions: [],
    sectionOrder: ["Personal Info", "Work Experience", "Education"],
    editorMainSections: ["Personal Info", "Work Experience", "Education"],
    setEditorMainSections: vi.fn(),
    previewCatalogueKey: null,
    isLoadingResume: false,
    resumeId: "resume-1",
  };
  return render(
    <PreviewPanel isTemplateSidebarOpen={false} onTabClick={vi.fn()} resumeId="resume-1" isEnhancedResume={opts.enhanced ?? false} exportApiRef={opts.exportApiRef as never} />,
  );
};
const titlesGiven = async () => JSON.parse(((await screen.findByTestId("titles")).textContent ?? "").replace(/^[A-Za-z0-9]+:/, ""));

beforeEach(() => {
  localStorage.clear();
  vi.mocked(downloadResume).mockReset();
  vi.mocked(downloadEnhancedResume).mockReset();
});
afterEach(() => localStorage.clear());

describe("the preview draws the names the user gave", () => {
  it("hands the names kept for this resume to the template", async () => {
    saveSectionTitles(EMAIL, "resume-1", { "Work Experience": "Career History" });
    renderPanel();
    expect(await titlesGiven()).toEqual({ "Work Experience": "Career History" });
  });

  it("hands none when no section was renamed", async () => {
    renderPanel();
    expect(await titlesGiven()).toEqual({});
  });

  it("does not use the names of another resume or another account", async () => {
    saveSectionTitles(EMAIL, "resume-2", { Education: "Studies" });
    saveSectionTitles("other@example.com", "resume-1", { Education: "Schools" });
    renderPanel();
    expect(await titlesGiven()).toEqual({});
  });

  it("follows a rename made in the editor at once, without a reload", async () => {
    renderPanel();
    expect(await titlesGiven()).toEqual({});
    act(() => saveSectionTitles(EMAIL, "resume-1", { Education: "Studies" }));
    await waitFor(async () => expect(await titlesGiven()).toEqual({ Education: "Studies" }));
    act(() => saveSectionTitles(EMAIL, "resume-1", {}));
    await waitFor(async () => expect(await titlesGiven()).toEqual({}));
  });

  it.each([
    ["compact_professional", "TemplateOne"], ["clean_simple", "TemplateTwo"], ["minimalist_classic", "TemplateThree"],
    ["professional_classic", "TemplateFour"], ["classic_professional", "TemplateFive"], ["5", "TemplateFive"],
  ])("gives them to the style template %s (%s)", async (id, name) => {
    localStorage.setItem("user_chose_style", "true");
    saveSectionTitles(EMAIL, "resume-1", { Skills: "Tools" });
    renderPanel({ template: id });
    expect((await screen.findByTestId("titles")).textContent).toBe(`${name}:{"Skills":"Tools"}`);
  });

  it("gives them to the career-level template too", async () => {
    saveSectionTitles(EMAIL, "resume-1", { Skills: "Tools" });
    renderPanel({ template: "modern_blue" });
    expect((await screen.findByTestId("titles")).textContent).toBe('Template2:{"Skills":"Tools"}');
  });
});

describe("the download carries the same names", () => {
  const exportAs = async (ref: { current: unknown }, type: "pdf" | "docx") => {
    await waitFor(() => expect(ref.current).not.toBeNull());
    await (ref.current as { exportAs: (type: string) => Promise<void> }).exportAs(type);
  };
  beforeEach(() => {
    Object.defineProperty(window.URL, "createObjectURL", { value: vi.fn(() => "blob:resume"), configurable: true, writable: true });
    Object.defineProperty(window.URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
  });

  it.each(["pdf", "docx"] as const)("a builder resume's %s download sends the section names", async (type) => {
    vi.mocked(downloadResume).mockResolvedValue(new Blob(["resume"]) as never);
    saveSectionTitles(EMAIL, "resume-1", { "Work Experience": "Career History" });
    const ref = { current: null as unknown };
    renderPanel({ exportApiRef: ref as React.MutableRefObject<unknown> });
    await exportAs(ref, type);
    const call = vi.mocked(downloadResume).mock.calls.at(-1)!;
    expect(call[12]).toEqual({ "Work Experience": "Career History" });
    expect(call[6]).toEqual(["Personal Info", "Work Experience", "Education"]);     // next to the section order
  });

  it("an enhanced resume's download sends them too", async () => {
    vi.mocked(downloadEnhancedResume).mockResolvedValue(new Blob(["resume"]) as never);
    saveSectionTitles(EMAIL, "resume-1", { Education: "Studies" });
    const ref = { current: null as unknown };
    renderPanel({ enhanced: true, exportApiRef: ref as React.MutableRefObject<unknown> });
    await exportAs(ref, "pdf");
    expect(vi.mocked(downloadEnhancedResume).mock.calls.at(-1)![12]).toEqual({ Education: "Studies" });
  });

  it("sends the names given at the moment of the download, not the ones at the first render", async () => {
    vi.mocked(downloadResume).mockResolvedValue(new Blob(["resume"]) as never);
    const ref = { current: null as unknown };
    renderPanel({ exportApiRef: ref as React.MutableRefObject<unknown> });
    await waitFor(() => expect(ref.current).not.toBeNull());
    act(() => saveSectionTitles(EMAIL, "resume-1", { Education: "Studies" }));
    await exportAs(ref, "pdf");
    expect(vi.mocked(downloadResume).mock.calls.at(-1)![12]).toEqual({ Education: "Studies" });
  });
});
