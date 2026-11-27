/**
 * A saved section order can leave out a section the resume still holds content for (for example an older
 * record or an uploaded resume whose saved order has no Professional Summary or Projects). The preview and
 * the export print only the editor's list, so such a section is not printed (PreviewPanel tests pin that).
 * These tests pin the guard around it:
 * - the content is not deleted when the section is not listed;
 * - the editor offers the section under "Add New Sections" and marks it "Has content";
 * - adding it back puts it in the list the preview prints, with its content;
 * - a template order that leaves a core section out is kept (the section is not added back by itself).
 */
import React, { useState } from "react";
import { sectionOrderKey } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

type SectionDef = { name: string; ai: boolean };
const captured = vi.hoisted(() => ({
  props: null as null | { extraSections: SectionDef[]; handleAddSection: (s: SectionDef) => void },
}));

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  deleteResumeSection: vi.fn(),
  updateResume: vi.fn(),
  getAllResumes: vi.fn().mockResolvedValue([]),
  autoSaveResume: vi.fn(),
  transformCustomSectionsForBackend: (sections: unknown) => sections,
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ autoSaveEnhancedResume: vi.fn(), updateEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async () => {
  const ReactModule = await import("react");
  const Ctx = ReactModule.createContext<Record<string, unknown> | null>(null);
  return { useResume: () => ReactModule.useContext(Ctx), ResumeTestContext: Ctx };
});
vi.mock("@/app/(resume)/builder/creation/_components/editor/AddNewSection", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/Tabs", () => ({ default: () => <div /> }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab", () => ({ default: () => <div /> }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/ResumeGPTTab", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/aiReview/AIReviewTab", () => ({ default: () => null }));

import EditorTab from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";
// the mock-only ResumeTestContext is read from the mocked leaf (the old-path bridge re-exports only the real names, AB#3665)
import * as MockedResumeContext from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

// The context exists only in the vi.mock factory above (the real module does not export it).
const { ResumeTestContext } = MockedResumeContext as unknown as {
  ResumeTestContext: React.Context<Record<string, unknown> | null>;
};

const populatedResume = {
  personalInfo: { fullname: "Test User", email: "t@e.co", phone: "1", location: "" },
  professionalSummary: { summary: "Ten years building payment systems.", targetRole: "" },
  education: [], skills: [], categorizedSkills: {},
  workExperience: [{ id: "w1", jobTitle: "Engineer", company: "Acme" }],
  projects: [{ id: "p1", name: "Ledger rewrite" }],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [], customSections: [],
};

const editorProps = (extraSections: SectionDef[], handleAddSection = vi.fn()) => ({
  sections: [{ name: "Personal Info", ai: false }, { name: "Work Experience", ai: true }],
  extraSections,
  activeSection: null,
  formData: {},
  errors: {},
  sectionComponents: {},
  handleDeleteSection: vi.fn(),
  handleAddSection,
  handleChange: vi.fn(),
  handleBlur: vi.fn(),
  setActiveSection: vi.fn(),
  handleDragEnd: vi.fn(),
  completionStatus: {},
  clearErrors: vi.fn(),
  setErrors: vi.fn(),
});

describe("Add New Sections marks a section the resume still has content for", () => {
  const renderTab = (handleAddSection = vi.fn()) => {
    const value = {
      resumeData: populatedResume as Record<string, unknown>,
      setResumeData: vi.fn(),
      setSectionOrder: vi.fn(),
      removeCustomSection: vi.fn(),
      bumpResumeSavedVersion: vi.fn(),
      resumeId: "r1",
      resumeSource: "builder",
      enhancedDataVersion: 0,
      resumeSavedVersion: 0,
      isLoadingResume: false,
      enhancedSuggestions: [],
    };
    const props = editorProps(
      [{ name: "Professional Summary", ai: true }, { name: "Projects", ai: true }, { name: "Achievements", ai: true }],
      handleAddSection,
    );
    const view = render(
      <ResumeTestContext.Provider value={value}>
        <EditorTab {...props} />
      </ResumeTestContext.Provider>,
    );
    // Re-renders with new live data and the same save versions (nothing saved since).
    const setLiveData = (resumeData: Record<string, unknown>) =>
      view.rerender(
        <ResumeTestContext.Provider value={{ ...value, resumeData }}>
          <EditorTab {...props} />
        </ResumeTestContext.Provider>,
      );
    return { setLiveData };
  };
  const addButton = (name: string) => {
    const region = screen.getByRole("region", { name: "Additional resume sections" });
    // the panel starts collapsed: open it once
    const toggle = within(region).getByRole("button", { name: /Add New Sections/ });
    if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
    return within(region).getAllByRole("button").find((b) => b.textContent?.startsWith(name))!;
  };

  it("marks Professional Summary and Projects, which hold content, and not the empty Achievements", () => {
    renderTab();
    expect(addButton("Professional Summary").textContent).toContain("Has content");
    expect(addButton("Projects").textContent).toContain("Has content");
    expect(addButton("Achievements").textContent).not.toContain("Has content");
  });

  it("drops the mark once the live data is cleared (a just-deleted section), before any save lands", () => {
    const { setLiveData } = renderTab();
    expect(addButton("Projects").textContent).toContain("Has content");
    setLiveData({ ...populatedResume, projects: [] });
    expect(addButton("Projects").textContent).not.toContain("Has content");
    expect(addButton("Professional Summary").textContent).toContain("Has content");
  });

  it("adds the marked section back through the same add path", () => {
    const handleAddSection = vi.fn();
    renderTab(handleAddSection);
    fireEvent.click(addButton("Professional Summary"));
    expect(handleAddSection).toHaveBeenCalledWith({ name: "Professional Summary", ai: true });
  });
});

describe("a saved order without a populated core section", () => {
  beforeEach(() => {
    vi.resetModules();
    captured.props = null;
  });
  afterEach(() => localStorage.clear());

  const renderSide = async (savedOrder: string[]) => {
    // The order this resume saved (AB#3248: per resume; the old account-wide "sectionOrder" key is never read).
    localStorage.setItem(sectionOrderKey(localStorage.getItem("userEmail"), "resume-1"), JSON.stringify(savedOrder));
    vi.doMock("@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab", () => ({
      default: (props: typeof captured.props) => {
        captured.props = props;
        return null;
      },
    }));
    const { default: ResumeSide } = await import("@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide");
    const Ctx = (await import("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext") as unknown as {
      ResumeTestContext: React.Context<Record<string, unknown> | null>;
    }).ResumeTestContext;
    const setResumeData = vi.fn();
    let published: string[] | null = null;
    function Provider({ children }: { children: React.ReactNode }) {
      const [sectionOrder, setSectionOrder] = useState<string[]>(savedOrder);
      const [editorMainSections, setEditorMainSections] = useState<string[] | null>(null);
      published = editorMainSections;
      const value = {
        resumeData: populatedResume,
        setResumeData,
        isLoadingResume: false,
        completionStatus: {},
        setCompletionStatus: vi.fn(),
        sectionOrder,
        setSectionOrder,
        editorMainSections,
        setEditorMainSections,
      };
      return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
    }
    render(
      <Provider>
        <ResumeSide initialTab="Editor" resumeId="resume-1" />
      </Provider>,
    );
    return { setResumeData, published: () => published };
  };

  it("keeps the template's order: the core sections it leaves out are not listed or added back by themselves", async () => {
    const { published } = await renderSide(["Personal Info", "Work Experience"]);
    expect(published()).toEqual(["Personal Info", "Work Experience"]);
  });

  it("does not delete their content, and offers them under Add New Sections", async () => {
    const { setResumeData } = await renderSide(["Personal Info", "Work Experience"]);
    const offered = captured.props!.extraSections.map((s) => s.name);
    expect(offered).toEqual(expect.arrayContaining(["Professional Summary", "Projects"]));
    expect(setResumeData).not.toHaveBeenCalled();
  });

  it("adding one back puts it in the list the preview prints, and its content is kept", async () => {
    const { setResumeData, published } = await renderSide(["Personal Info", "Work Experience"]);
    const summary = captured.props!.extraSections.find((s) => s.name === "Professional Summary")!;
    act(() => captured.props!.handleAddSection(summary));
    expect(published()).toEqual(["Personal Info", "Work Experience", "Professional Summary"]);
    expect(captured.props!.extraSections.map((s) => s.name)).not.toContain("Professional Summary");
    expect(setResumeData).not.toHaveBeenCalled();
  });
});
