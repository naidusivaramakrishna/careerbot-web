import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const emptyResume = vi.hoisted(() => ({
  personalInfo: { fullname: "", email: "", phone: "", location: "" },
  professionalSummary: { summary: "", targetRole: "" },
  education: [], workExperience: [], projects: [], skills: [], categorizedSkills: {},
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [],
}));
const setSectionOrder = vi.hoisted(() => vi.fn());
const setResumeData = vi.hoisted(() => vi.fn());
// What the editor publishes to the preview and the download: the sections they print.
const setEditorMainSections = vi.hoisted(() => vi.fn());

// Like the real context, setSectionOrder changes the order the component reads back.
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => {
    const [order, setOrder] = React.useState<string[]>(["Personal Info", "Professional Summary", "Work Experience", "Certifications"]);
    return {
      resumeData: emptyResume,
      setResumeData,
      isLoadingResume: false,
      completionStatus: {},
      setCompletionStatus: vi.fn(),
      sectionOrder: order,
      setSectionOrder: (next: string[]) => { setSectionOrder(next); setOrder(next); },
      setEditorMainSections,
    };
  },
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/BuilderTabs", () => ({
  default: ({ setActiveTab }: { setActiveTab: (tab: string) => void }) => (
    <div>
      <button onClick={() => setActiveTab("Editor")}>Editor tab</button>
      <button onClick={() => setActiveTab("Customize")}>Customize tab</button>
    </div>
  ),
}));
// The editor list: what ResumeSide hands it (the listed sections, the Add New Sections ones, and the new menu actions).
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab", () => ({
  default: (props: {
    sections: { name: string }[];
    extraSections: { name: string }[];
    handleHideSection?: (index: number) => void;
    canHideSection?: (name: string) => boolean;
    onGoToCustomize?: (panel: "templates" | "style") => void;
    hiddenSections?: { name: string; at: number }[];
    pendingOpenSection?: string | null;
    handleAddSection: (section: { name: string; ai: boolean }) => void;
    handleDragEnd: (result: never) => void;
  }) => (
    <div data-testid="editor-tab">
      <ul aria-label="listed">{props.sections.map((s) => <li key={s.name}>{s.name}</li>)}</ul>
      <ul aria-label="extra">{props.extraSections.map((s) => <li key={s.name}>{s.name}</li>)}</ul>
      <span data-testid="can-hide-certifications">{String(props.canHideSection?.("Certifications"))}</span>
      <span data-testid="can-hide-custom">{String(props.canHideSection?.("My Own Section"))}</span>
      <span data-testid="can-hide-template-only">{["Service Record", "Vessels Operated", "Ports Experience", "Sea Service Record", "Maritime Certifications", "Research Grants", "Editorial Activities", "Conference Presentations"].map((name) => `${name}=${String(props.canHideSection?.(name))}`).join(";")}</span>
      <span data-testid="can-hide-personal-info">{String(props.canHideSection?.("Personal Info"))}</span>
      <button onClick={() => props.handleHideSection?.(props.sections.findIndex((s) => s.name === "Certifications"))}>hide certifications</button>
      <button onClick={() => props.onGoToCustomize?.("templates")}>go templates</button>
      <span data-testid="pending-open">{String(props.pendingOpenSection ?? "")}</span>
      <ul aria-label="hidden">{(props.hiddenSections ?? []).map((s) => <li key={s.name}>{`${s.name}@${s.at};`}</li>)}</ul>
      <button onClick={() => props.handleAddSection({ name: "Certifications", ai: false })}>unhide certifications</button>
      <button onClick={() => props.handleHideSection?.(props.sections.findIndex((s) => s.name === "Work Experience"))}>hide work experience</button>
      {[1, 2].map((to) => (
        <button key={to} onClick={() => props.handleDragEnd({ source: { index: 3, droppableId: "sections" }, destination: { index: to, droppableId: "sections" } } as never)}>
          {`drag row 3 to ${to}`}
        </button>
      ))}
      <button onClick={() => props.onGoToCustomize?.("style")}>go style</button>
    </div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplatesTab", () => ({
  default: ({ initialPanel }: { initialPanel?: string }) => <div data-testid="templates-tab" data-panel={initialPanel ?? "none"} />,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab", () => ({
  default: ({ onFixNow }: { onFixNow?: (section: string) => void }) => (
    <div data-testid="score-tab"><button onClick={() => onFixNow?.("Certifications")}>fix certifications</button></div>
  ),
}));
const toastInfo = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { info: toastInfo, success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab", () => ({ default: () => null }));

import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { sectionOrderKey } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const listed = () => screen.getAllByRole("list", { name: "listed" })[0].textContent;
const extra = () => screen.getAllByRole("list", { name: "extra" })[0].textContent;
const hidden = () => screen.getAllByRole("list", { name: "hidden" })[0].textContent;
const savedOrder = () => JSON.parse(localStorage.getItem(sectionOrderKey(null, "r1")) ?? "[]") as string[];

beforeEach(() => { localStorage.clear(); setSectionOrder.mockClear(); setResumeData.mockClear(); setEditorMainSections.mockClear(); toastInfo.mockClear(); });

describe("ResumeSide: the section menu's actions", () => {
  it("Disable Section takes the section off the resume, keeps its row in place (not under Add New Sections) and its content", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    expect(listed()).toContain("Certifications");
    fireEvent.click(screen.getByText("hide certifications"));
    expect(listed()).not.toContain("Certifications");
    expect(hidden()).toBe("Certifications@3;");
    expect(extra()).not.toContain("Certifications");
    expect(setResumeData).not.toHaveBeenCalled(); // Delete clears the data; Hide does not
    expect(setSectionOrder).toHaveBeenCalledWith(expect.not.arrayContaining(["Certifications"]));
    expect(JSON.parse(localStorage.getItem(sectionOrderKey(null, "r1")) ?? "[]")).not.toContain("Certifications");
  });

  // The preview and the download print the list the editor publishes: a hidden section is in neither.
  it("Hide takes the section out of what the preview and the download print, and Unhide brings it back", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    const published = () => setEditorMainSections.mock.calls.filter((c) => Array.isArray(c[0])).at(-1)![0] as string[];
    expect(published()).toContain("Certifications");
    fireEvent.click(screen.getByText("hide certifications"));
    expect(published()).not.toContain("Certifications");
    expect(published()).toContain("Work Experience");                // everything else still prints
    expect(setResumeData).not.toHaveBeenCalled();                    // and nothing was deleted
    fireEvent.click(screen.getByText("unhide certifications"));
    expect(published()).toContain("Certifications");
    expect(hidden()).toBe("");
  });

  it("a section dragged past a hidden row moves, and the hidden row stays where it is now seen", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    fireEvent.click(screen.getByText("hide work experience"));
    expect(hidden()).toBe("Work Experience@2;");
    // rows: Personal Info, Summary, Work Experience (hidden), Certifications -> Certifications to the second row
    fireEvent.click(screen.getByText("drag row 3 to 1"));
    expect(savedOrder()).toEqual(["Personal Info", "Certifications", "Professional Summary"]);
    expect(hidden()).toBe("Work Experience@3;");
  });

  it("a drag that only passes a hidden row keeps the printed order and moves the hidden row", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    fireEvent.click(screen.getByText("hide work experience"));
    fireEvent.click(screen.getByText("drag row 3 to 2"));
    expect(savedOrder()).toEqual(["Personal Info", "Professional Summary", "Certifications"]);
    expect(hidden()).toBe("Work Experience@3;");
  });

  it("outside the builder layout there are no hidden rows: the section is offered under Add New Sections", () => {
    const view = render(<ResumeSide builderLayout resumeId="r1" />);
    fireEvent.click(screen.getByText("hide certifications"));
    view.unmount();
    render(<ResumeSide resumeId="r1" />);
    expect(hidden()).toBe("");
  });

  it("Fix Now in the Score tab for a hidden section says it is hidden instead of opening nothing", () => {
    render(<ResumeSide builderLayout resumeId="r1" initialTab="Score" />);
    fireEvent.click(screen.getByText("hide certifications"));
    fireEvent.click(screen.getByText("fix certifications"));
    expect(toastInfo).toHaveBeenCalledWith("Certifications is disabled. Select the eye icon on its row to enable it.");
    expect(screen.getByTestId("pending-open").textContent).toBe("");
  });

  it("Fix Now for a shown section opens it as before (control)", () => {
    render(<ResumeSide builderLayout resumeId="r1" initialTab="Score" />);
    fireEvent.click(screen.getByText("fix certifications"));
    expect(toastInfo).not.toHaveBeenCalled();
    expect(screen.getByTestId("pending-open").textContent).toBe("Certifications");
  });

  it("offers Hide for standard sections only (a custom section cannot be added back from Add New Sections)", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    expect(screen.getByTestId("can-hide-certifications").textContent).toBe("true");
    expect(screen.getByTestId("can-hide-custom").textContent).toBe("false");
  });

  it("offers Hide for the standard sections only some templates list too (Service Record, Research Grants, ...), never Personal Info", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    expect(screen.getByTestId("can-hide-template-only").textContent).toBe(
      ["Service Record", "Vessels Operated", "Ports Experience", "Sea Service Record", "Maritime Certifications", "Research Grants",
        "Editorial Activities", "Conference Presentations"].map((name) => `${name}=true`).join(";"),
    );
    expect(screen.getByTestId("can-hide-personal-info").textContent).toBe("false");
  });

  it.each([
    ["go templates", "templates"],
    ["go style", "style"],
  ])("%s opens the Customize tab on that part", (button, panel) => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    expect(screen.queryByTestId("templates-tab")).toBeNull();
    fireEvent.click(screen.getByText(button));
    expect(screen.getByTestId("templates-tab").getAttribute("data-panel")).toBe(panel);
  });

  it("the Customize tab opened from its own tab starts on Templates again (the request is not remembered)", () => {
    render(<ResumeSide builderLayout resumeId="r1" />);
    fireEvent.click(screen.getByText("go style"));
    expect(screen.getByTestId("templates-tab").getAttribute("data-panel")).toBe("style");
    fireEvent.click(screen.getByText("Editor tab"));
    expect(screen.queryByTestId("templates-tab")).toBeNull();
    fireEvent.click(screen.getByText("Customize tab"));
    expect(screen.getByTestId("templates-tab").getAttribute("data-panel")).toBe("none");
  });
});
