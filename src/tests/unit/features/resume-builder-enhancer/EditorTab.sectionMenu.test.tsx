/**
 * Inline editor list: every row has a "=" menu (Edit, Hide, Rename, Templates, Style & Layouts, Delete). The delete icon
 * beside the row is gone; Delete is the last option and still asks first.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  deleteResumeSection: vi.fn(async () => ({})),
  updateResume: vi.fn(),
  getAllResumes: vi.fn().mockResolvedValue([]),
  autoSaveResume: vi.fn(),
  transformCustomSectionsForBackend: (sections: unknown) => sections,
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ autoSaveEnhancedResume: vi.fn(), updateEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("@/app/(resume)/builder/creation/_components/editor/AddNewSection", () => ({ default: () => <div>Add new sections area</div> }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor", () => ({ default: () => null }));

import EditorTab from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";
import { useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { deleteResumeSection } from "@/modules/candidate-features/resume-core/resumeApi";
import { peekSectionTitles } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";
import { applyTemplateSectionOrder, saveHiddenLayout, saveSectionOrder, setSectionRemoved } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const SECTIONS = [
  { name: "Personal Info", ai: false },
  { name: "Education", ai: false },
  { name: "Certifications", ai: false },
];

const setup = (props: Partial<React.ComponentProps<typeof EditorTab>> = {}, inline = true, resumeId = "r1", resumeData: Record<string, unknown> = { customSections: [] }) => {
  vi.mocked(useResume).mockReturnValue({
    setSectionOrder: vi.fn(),
    selectedTemplate: 1,
    setSelectedTemplate: vi.fn(),
    setCompletionStatus: vi.fn(),
    removeCustomSection: vi.fn(),
    addCustomSection: vi.fn(),
    bumpResumeSavedVersion: vi.fn(),
    resumeData,
    resumeId,
    resumeSource: "builder",
    enhancedDataVersion: 0,
    resumeSavedVersion: 0,
    isLoadingResume: false,
    enhancedSuggestions: [],
  } as never);
  const handlers = { handleDeleteSection: vi.fn(), handleHideSection: vi.fn(), handleAddSection: vi.fn(), onGoToCustomize: vi.fn() };
  const view = render(
    <EditorTab
      inline={inline}
      sections={SECTIONS}
      extraSections={[]}
      activeSection={null}
      formData={{}}
      errors={{}}
      sectionComponents={{ Education: () => <div>Education form fields</div> }}
      handleDeleteSection={handlers.handleDeleteSection}
      handleAddSection={handlers.handleAddSection}
      handleChange={vi.fn()}
      handleBlur={vi.fn()}
      setActiveSection={vi.fn()}
      handleDragEnd={vi.fn()}
      completionStatus={{}}
      clearErrors={vi.fn()}
      setErrors={vi.fn()}
      handleHideSection={handlers.handleHideSection}
      canHideSection={(name) => name !== "Personal Info"}
      onGoToCustomize={handlers.onGoToCustomize}
      {...props}
    />,
  );
  return { ...view, ...handlers };
};

const options = (title: string) => fireEvent.click(screen.getByRole("button", { name: `Options for ${title}` }));
const items = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

beforeEach(() => { cleanup(); localStorage.clear(); vi.mocked(deleteResumeSection).mockClear(); });

describe("the menu in the editor list", () => {
  it("every row has a = button, and no row shows a delete icon on hover", () => {
    setup();
    for (const { name } of SECTIONS) expect(screen.getByRole("button", { name: `Options for ${name}` })).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByText("Certifications").closest(".group") as HTMLElement);
    expect(screen.queryByRole("button", { name: "Delete section" })).not.toBeInTheDocument();
  });

  it("the modal (non-inline) editor has no menu: nothing changes there", () => {
    setup({}, false);
    expect(screen.queryByRole("button", { name: /Options for/ })).not.toBeInTheDocument();
  });

  it("a deletable section lists Delete last; a core section (Education) has no Delete", () => {
    setup();
    options("Certifications");
    expect(items()).toEqual(["Edit Section", "Disable Section", "Rename", "Go to Templates", "Go to Style & Layouts", "Delete Section"]);
    fireEvent.keyDown(document.body, { key: "Escape" });
    options("Education");
    expect(items()).toEqual(["Edit Section", "Disable Section", "Rename", "Go to Templates", "Go to Style & Layouts"]);
  });

  it("Hide is offered only where the section can be hidden, and hides that row", () => {
    const { handleHideSection } = setup();
    options("Personal Info");
    expect(items()).not.toContain("Disable Section");
    fireEvent.keyDown(document.body, { key: "Escape" });
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable Section" }));
    expect(handleHideSection).toHaveBeenCalledWith(2);
  });

  it("the section open for editing offers neither Hide nor Delete (its editor would be left behind); the others still do", () => {
    setup({ sectionComponents: { Education: () => <div>Education form fields</div>, Certifications: () => <div>Certification fields</div> } });
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit Section" }));
    expect(screen.getByText("Certification fields")).toBeInTheDocument();
    options("Certifications");
    expect(items()).toEqual(["Edit Section", "Rename", "Go to Templates", "Go to Style & Layouts"]);
  });

  it("a closed section keeps Hide and Delete (control)", () => {
    setup();
    options("Certifications");
    expect(items()).toEqual(["Edit Section", "Disable Section", "Rename", "Go to Templates", "Go to Style & Layouts", "Delete Section"]);
  });

  it("Edit Section opens the section, like clicking its row", () => {
    setup();
    options("Education");
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit Section" }));
    expect(screen.getByText("Education form fields")).toBeInTheDocument();
  });

  it("Go to Templates and Go to Style & Layouts ask for those parts of Customize", () => {
    const { onGoToCustomize } = setup();
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Go to Templates" }));
    expect(onGoToCustomize).toHaveBeenLastCalledWith("templates");
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Go to Style & Layouts" }));
    expect(onGoToCustomize).toHaveBeenLastCalledWith("style");
  });

  it("Delete Section asks first and then deletes the section as before", async () => {
    const { handleDeleteSection } = setup();
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    expect(screen.getByText("Delete Section?")).toBeInTheDocument();
    expect(deleteResumeSection).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "certifications"));
    await waitFor(() => expect(handleDeleteSection).toHaveBeenCalledWith(2));
  });

  it("a delete that waited removes its row with the latest handler, at the row's place then", async () => {
    let finish: () => void = () => undefined;
    vi.mocked(deleteResumeSection).mockImplementationOnce(() => new Promise<void>((done) => { finish = done; }) as never);
    const { rerender, handleDeleteSection } = setup();
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "certifications"));
    // While the delete is on its way the parent's list changes: Certifications moves up, and the handler is a new one
    const latest = vi.fn();
    rerender(
      <EditorTab
        inline
        sections={[SECTIONS[0], SECTIONS[2], SECTIONS[1]]}
        extraSections={[]}
        activeSection={null}
        formData={{}}
        errors={{}}
        sectionComponents={{ Education: () => <div>Education form fields</div> }}
        handleDeleteSection={latest}
        handleAddSection={vi.fn()}
        handleChange={vi.fn()}
        handleBlur={vi.fn()}
        setActiveSection={vi.fn()}
        handleDragEnd={vi.fn()}
        completionStatus={{}}
        clearErrors={vi.fn()}
        setErrors={vi.fn()}
        handleHideSection={vi.fn()}
        canHideSection={(name) => name !== "Personal Info"}
        onGoToCustomize={vi.fn()}
      />,
    );
    await act(async () => { finish(); });
    await waitFor(() => expect(latest).toHaveBeenCalledWith(1));
    expect(handleDeleteSection).not.toHaveBeenCalled();
  });

  it("without Hide / Go to actions from the parent, those options are not shown", () => {
    setup({ handleHideSection: undefined, onGoToCustomize: undefined });
    options("Certifications");
    expect(items()).toEqual(["Edit Section", "Rename", "Delete Section"]);
  });
});

describe("a hidden row in the editor list", () => {
  const hiddenSections = [{ name: "Hobbies", ai: true, at: 1 }]; // between Personal Info and Education

  const enabled = () => screen.getAllByRole("menuitem").filter((item) => !(item as HTMLButtonElement).disabled).map((item) => item.textContent);
  const eye = (name: string) => screen.getByRole("button", { name: `Enable ${name}` });

  it("is shown in its place as hidden, does not open, and has an eye button instead of the menu", () => {
    setup({ hiddenSections });
    expect(screen.getAllByRole("button", { name: /^(Options for|Enable) / }).map((b) => b.getAttribute("aria-label")))
      .toEqual(["Options for Personal Info", "Enable Hobbies", "Options for Education", "Options for Certifications"]);
    fireEvent.click(screen.getByText("Hobbies (hidden)"));
    expect(screen.getByText("Education")).toBeInTheDocument(); // nothing opened over the list
    expect(eye("Hobbies")).not.toHaveAttribute("aria-haspopup");
  });

  it("a hidden core section has the eye button too", () => {
    setup({ hiddenSections: [{ name: "Skills", ai: false, at: 1 }] });
    expect(eye("Skills")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Options for Skills" })).not.toBeInTheDocument();
  });

  it("the eye button enables the section at once, with no menu and nothing else done", () => {
    const { handleAddSection, onGoToCustomize, handleDeleteSection } = setup({ hiddenSections });
    fireEvent.click(eye("Hobbies"));
    expect(handleAddSection).toHaveBeenCalledTimes(1);
    expect(handleAddSection).toHaveBeenCalledWith({ name: "Hobbies", ai: true });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onGoToCustomize).not.toHaveBeenCalled();
    expect(handleDeleteSection).not.toHaveBeenCalled();
    expect(deleteResumeSection).not.toHaveBeenCalled();
  });

  it("the other sections keep every option enabled", () => {
    setup({ hiddenSections });
    options("Certifications");
    expect(enabled()).toEqual(items());
  });

  it("does not shift the sections after it: their actions still act on them", async () => {
    const { handleHideSection, handleDeleteSection } = setup({ hiddenSections });
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Disable Section" }));
    expect(handleHideSection).toHaveBeenCalledWith(2);
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(handleDeleteSection).toHaveBeenCalledWith(2));
  });

  it("its name cannot be given to another section", () => {
    setup({ hiddenSections });
    options("Certifications");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Section name"), { target: { value: "hobbies" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Another section already uses this name.");
  });
});

describe("a hidden row shown under another name (region, level or domain)", () => {
  // A UK resume shows Professional Summary as "Personal Statement", hidden or not (rowTitle)
  const hiddenSections = [{ name: "Professional Summary", ai: true, at: 1 }];
  const renameTo = (from: string, to: string) => {
    options(from);
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Section name"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  };

  it("its shown name cannot be given to another section", () => {
    setup({ hiddenSections }, true, "r1", { customSections: [], region: "uk" });
    expect(screen.getByText(/Personal Statement/)).toBeInTheDocument();
    renameTo("Education", "personal statement");
    expect(screen.getByRole("alert")).toHaveTextContent("Another section already uses this name.");
    expect(peekSectionTitles(null, "r1")).toEqual({});
  });

  it("a name no section shows is still taken (control)", () => {
    setup({ hiddenSections }, true, "r1", { customSections: [], region: "uk" });
    renameTo("Education", "Studies");
    expect(peekSectionTitles(null, "r1")).toEqual({ Education: "Studies" });
  });
});

describe("a hidden section the current template does not list (no row here)", () => {
  // Vessels Operated hidden under template A, then template B (without it) applied: it keeps its name for A
  const hideVesselsOffTemplate = () => {
    saveSectionOrder(null, "r1", ["Personal Info", "Education", "Certifications"]);
    saveHiddenLayout(null, "r1", ["Personal Info", "Education", "Certifications", "Vessels Operated"]);
    setSectionRemoved(null, "r1", "Vessels Operated", "");
    applyTemplateSectionOrder(null, "r1", ["Personal Info", "Education", "Certifications"]);
  };
  const renameEducation = (to: string) => {
    options("Education");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Section name"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  };

  it("its name cannot be given to another section (it is a row again under a template that lists it)", () => {
    hideVesselsOffTemplate();
    setup();
    renameEducation("vessels operated");
    expect(screen.getByRole("alert")).toHaveTextContent("Another section already uses this name.");
    expect(peekSectionTitles(null, "r1")).toEqual({});
  });

  it("without that record the name is free (control)", () => {
    setup();
    renameEducation("Vessels Operated");
    expect(peekSectionTitles(null, "r1")).toEqual({ Education: "Vessels Operated" });
  });
});

describe("Rename in the editor list", () => {
  const rename = (from: string, to: string) => {
    options(from);
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Section name"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  };

  it("shows the new name in the list and keeps it for this resume", () => {
    setup();
    rename("Certifications", "Licenses & Training");
    expect(screen.getByText("Licenses & Training")).toBeInTheDocument();
    expect(screen.queryByText("Certifications")).not.toBeInTheDocument();
    expect(peekSectionTitles(null, "r1")).toEqual({ Certifications: "Licenses & Training" });
  });

  it("is still there when the list is opened again", () => {
    const first = setup();
    rename("Certifications", "Licenses & Training");
    first.unmount();
    setup();
    expect(screen.getByText("Licenses & Training")).toBeInTheDocument();
  });

  it("is not applied to another resume", () => {
    const first = setup();
    rename("Certifications", "Licenses & Training");
    first.unmount();
    setup({}, true, "r2"); // another resume of the same account
    expect(screen.getByText("Certifications")).toBeInTheDocument();
    expect(screen.queryByText("Licenses & Training")).not.toBeInTheDocument();
  });

  it("refuses a name another section already has, whatever its capitals", () => {
    setup();
    rename("Certifications", "education");
    expect(screen.getByRole("alert")).toHaveTextContent("Another section already uses this name.");
    expect(peekSectionTitles(null, "r1")).toEqual({});
  });

  it("an empty name, or the default name, goes back to the default", () => {
    setup();
    rename("Certifications", "Licenses");
    rename("Licenses", "");
    expect(screen.getByText("Certifications")).toBeInTheDocument();
    expect(peekSectionTitles(null, "r1")).toEqual({});
    rename("Certifications", "Licenses");
    rename("Licenses", "Certifications");
    expect(peekSectionTitles(null, "r1")).toEqual({});
  });

  // The name is kept as the downloaded file prints it (layoutOptions.cleanSectionTitle, the server's section_titles
  // cleaning): the preview then shows that heading, and the clash check compares the printed names
  it("keeps the name as the download prints it: control characters dropped, white space collapsed", () => {
    setup();
    rename("Certifications", "  Licenses\u0007 and\u0085Training\t ");
    expect(peekSectionTitles(null, "r1")).toEqual({ Certifications: "Licenses and Training" });
    expect(screen.getByText("Licenses and Training")).toBeInTheDocument();
  });

  it("refuses a name that prints the same as another section's", () => {
    setup();
    rename("Certifications", "Education\u0085");
    expect(screen.getByRole("alert")).toHaveTextContent("Another section already uses this name.");
    expect(peekSectionTitles(null, "r1")).toEqual({});
    // The dialog stays open: "Edu cation" is printed, another name (control)
    fireEvent.change(screen.getByLabelText("Section name"), { target: { value: "Edu\u0000cation" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(peekSectionTitles(null, "r1")).toEqual({ Certifications: "Edu cation" });
  });

  it("a name the download prints as nothing goes back to the default", () => {
    setup();
    rename("Certifications", "Licenses");
    rename("Licenses", "\u0007\u0085");
    expect(screen.getByText("Certifications")).toBeInTheDocument();
    expect(peekSectionTitles(null, "r1")).toEqual({});
  });

  it("still refuses < and > instead of dropping them", () => {
    setup();
    rename("Certifications", "Licenses <b>");
    expect(screen.getByRole("alert")).toHaveTextContent("A section name cannot contain < or >.");
    expect(peekSectionTitles(null, "r1")).toEqual({});
  });

  it("does not change what the other actions use: the section keeps its own name", async () => {
    const { handleDeleteSection } = setup();
    rename("Certifications", "Licenses");
    options("Licenses");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "certifications"));
    await waitFor(() => expect(handleDeleteSection).toHaveBeenCalledWith(2));
  });
});
