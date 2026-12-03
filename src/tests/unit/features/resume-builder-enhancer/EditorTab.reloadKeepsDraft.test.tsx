/**
 * EditorTab passes onDraftChange to the open section editor and keys it on useModalMountVersion with what the editor
 * reports: a server reload (an AI fix) leaves an editor whose form has unsaved input mounted, and still remounts one
 * without. See entryEditors.serverReloadKeepsDraft.test.tsx for the real entry editors.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useEffect, useState } from "react";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  deleteResumeSection: vi.fn(),
  updateResume: vi.fn().mockResolvedValue({}),
  getAllResumes: vi.fn().mockResolvedValue([]),
  autoSaveResume: vi.fn(),
  transformCustomSectionsForBackend: (sections: unknown) => sections,
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ autoSaveEnhancedResume: vi.fn(), updateEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("@/app/(resume)/builder/creation/_components/editor/AddNewSection", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor", () => ({ default: () => null }));

import EditorTab from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";
import { useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { toast } from "sonner";

let mounts = 0;
/** An entry editor's form: reports unsaved input while something is typed in it. */
function EducationForm({ onDraftChange }: { onDraftChange?: (hasDraft: boolean) => void }) {
  const [value, setValue] = useState(() => {
    mounts += 1;
    return "";
  });
  useEffect(() => { onDraftChange?.(value !== ""); }, [onDraftChange, value]);
  return <input aria-label="school" value={value} onChange={(e) => setValue(e.target.value)} />;
}

/** An editor that does not report drafts (Achievements and the other ~20 entry editors). */
function AchievementsForm() {
  useState(() => {
    mounts += 1;
    return 0;
  });
  return <p>achievements form</p>;
}

const context = (reload: number, achievements: unknown[] = [], setResumeData = vi.fn()) => ({
  setSectionOrder: vi.fn(),
  selectedTemplate: 1,
  setSelectedTemplate: vi.fn(),
  setCompletionStatus: vi.fn(),
  removeCustomSection: vi.fn(),
  addCustomSection: vi.fn(),
  bumpResumeSavedVersion: vi.fn(),
  setResumeData,
  resumeData: { customSections: [], education: [], achievements, personalInfo: {} },
  resumeId: "r1",
  resumeSource: "builder",
  // a server reload moves both counters
  enhancedDataVersion: reload,
  serverReloadVersion: reload,
  resumeSavedVersion: 0,
  isLoadingResume: false,
  enhancedSuggestions: [],
});

const tab = () => (
  <EditorTab
    inline
    sections={[{ name: "Education", ai: false }, { name: "Achievements", ai: false }]}
    extraSections={[]}
    activeSection={null}
    formData={{}}
    errors={{}}
    sectionComponents={{ Education: EducationForm, Achievements: AchievementsForm }}
    handleDeleteSection={vi.fn()}
    handleAddSection={vi.fn()}
    handleChange={vi.fn()}
    handleBlur={vi.fn()}
    setActiveSection={vi.fn()}
    handleDragEnd={vi.fn()}
    completionStatus={{}}
    clearErrors={vi.fn()}
    setErrors={vi.fn()}
  />
);

/** Education has nothing saved: its row opens to the Add button, which opens the form. */
const openEducation = () => {
  fireEvent.click(screen.getByText("Education"));
  fireEvent.click(screen.getByRole("button", { name: "Add Education" }));
};

describe("EditorTab: a server reload and the open editor's unsaved input", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mounts = 0;
  });

  it("keeps the open editor and its typed text when its form reports unsaved input", () => {
    vi.mocked(useResume).mockReturnValue(context(0) as never);
    const { rerender } = render(tab());
    openEducation();
    fireEvent.change(screen.getByLabelText("school"), { target: { value: "New College" } });

    vi.mocked(useResume).mockReturnValue(context(1) as never);
    rerender(tab());

    expect(screen.getByLabelText("school")).toHaveValue("New College");
    expect(mounts).toBe(1);
  });

  it("control: remounts the open editor from the fixed data when its form has nothing unsaved", () => {
    vi.mocked(useResume).mockReturnValue(context(0) as never);
    const { rerender } = render(tab());
    openEducation();

    vi.mocked(useResume).mockReturnValue(context(1) as never);
    rerender(tab());

    expect(mounts).toBe(2);
  });
});

describe("EditorTab: a server reload and an editor that does not report drafts", () => {
  const saved = { id: "a1", title: "Saved award" };
  const typed = { title: "Typed, never saved" };
  beforeEach(() => {
    vi.clearAllMocks();
    mounts = 0;
  });
  const open = (achievements: unknown[], setResumeData = vi.fn()) => {
    vi.mocked(useResume).mockReturnValue(context(0, achievements, setResumeData) as never);
    const view = render(tab());
    // a section with entries lists them when its row is clicked: the form opens from the menu
    fireEvent.click(screen.getByRole("button", { name: "Options for Achievements" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit Section" }));
    return { ...view, setResumeData };
  };

  it("keeps it mounted and puts back the entry the server never had, when the fix did not touch the section", () => {
    const { rerender, setResumeData } = open([saved, typed]);
    // the server's copy: this section as it was saved (the fix was elsewhere)
    vi.mocked(useResume).mockReturnValue(context(1, [saved], setResumeData) as never);
    rerender(tab());

    expect(mounts).toBe(1);
    const restore = setResumeData.mock.calls.map(([update]) => update).find((update) => typeof update === "function");
    expect(restore, "the unsaved entry is written back").toBeTruthy();
    expect((restore as (prev: Record<string, unknown>) => Record<string, unknown>)({ achievements: [saved] }).achievements).toEqual([saved, typed]);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("remounts and tells the user when the fix changed the section that had an unsaved entry", () => {
    const { rerender, setResumeData } = open([saved, typed]);
    vi.mocked(useResume).mockReturnValue(context(1, [{ ...saved, title: "Fixed by AI" }], setResumeData) as never);
    rerender(tab());

    expect(mounts).toBe(2);
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("Achievements"));
  });

  it("control: remounts without a word when nothing was unsaved", () => {
    const { rerender, setResumeData } = open([saved]);
    vi.mocked(useResume).mockReturnValue(context(1, [{ ...saved, title: "Fixed by AI" }], setResumeData) as never);
    rerender(tab());

    expect(mounts).toBe(2);
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
