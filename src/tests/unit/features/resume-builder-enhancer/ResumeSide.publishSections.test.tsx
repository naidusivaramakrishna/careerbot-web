import React, { useState } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

// A small provider with real state stands in for ResumeContext, so the sidebar runs against the same
// state flow the app uses: the saved order goes in, the published list comes out.
const spies = vi.hoisted(() => ({ setSectionOrder: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async () => {
  const ReactModule = await import("react");
  const Ctx = ReactModule.createContext<Record<string, unknown> | null>(null);
  return { useResume: () => ReactModule.useContext(Ctx), ResumeTestContext: Ctx };
});
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/Tabs", () => ({ default: () => <div /> }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab", () => ({ default: () => <div /> }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab", () => ({ default: () => <div /> }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/ResumeGPTTab", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/aiReview/AIReviewTab", () => ({ default: () => null }));

import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
// the mock-only ResumeTestContext is read from the mocked leaf (the old-path bridge re-exports only the real names, AB#3665)
import * as MockedResumeContext from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

// The context exists only in the vi.mock factory above. The real module does not export it, so read it
// through a typed cast; a named import would be a type error (TS2305) under tsc.
const { ResumeTestContext } = MockedResumeContext as unknown as {
  ResumeTestContext: React.Context<Record<string, unknown> | null>;
};

const emptyResume = {
  personalInfo: { fullname: "", email: "", phone: "", location: "" },
  professionalSummary: { summary: "", targetRole: "" },
  education: [], workExperience: [], projects: [], skills: [], categorizedSkills: {},
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [],
};

const SAVED_ORDER = ["Personal Info", "Professional Summary", "Work Experience"];

// Stateful provider: setSectionOrder updates the saved order, and the sidebar's published list is kept here.
function Provider({ children }: { children: React.ReactNode }) {
  const [sectionOrder, setSectionOrderState] = useState<string[]>(SAVED_ORDER);
  const [editorMainSections, setEditorMainSections] = useState<string[] | null>(null);
  const setSectionOrder = (value: string[]) => {
    spies.setSectionOrder(value);
    setSectionOrderState(value);
  };
  const value = {
    resumeData: emptyResume,
    setResumeData: vi.fn(),
    isLoadingResume: false,
    completionStatus: {},
    setCompletionStatus: vi.fn(),
    sectionOrder,
    setSectionOrder,
    editorMainSections,
    setEditorMainSections,
  };
  return <ResumeTestContext.Provider value={value}>{children}</ResumeTestContext.Provider>;
}

// Reads the published list from the provider, outside the sidebar.
function PublishedProbe() {
  const ctx = React.useContext(ResumeTestContext) as { editorMainSections: string[] | null };
  return <div data-testid="published">{JSON.stringify(ctx.editorMainSections)}</div>;
}

// Changes the saved order through the context, the way a template change does.
function TemplateSwitch() {
  const ctx = React.useContext(ResumeTestContext) as { setSectionOrder: (v: string[]) => void };
  return <button onClick={() => ctx.setSectionOrder(["Personal Info", "Work Experience"])}>Switch template</button>;
}

const published = () => JSON.parse(screen.getByTestId("published").textContent || "null") as string[] | null;

describe("ResumeSide publishes its main section list to the preview", () => {
  beforeEach(() => {
    spies.setSectionOrder.mockClear();
  });

  it("publishes the saved order's sections, in order, with no duplicates", () => {
    render(
      <Provider>
        <ResumeSide initialTab="Editor" />
        <PublishedProbe />
      </Provider>,
    );
    const names = published()!;
    expect(names.slice(0, 3)).toEqual(SAVED_ORDER);
    expect(new Set(names).size).toBe(names.length);
  });

  it("follows a template change made through the context, and does not write the saved order back", () => {
    render(
      <Provider>
        <ResumeSide initialTab="Editor" />
        <TemplateSwitch />
        <PublishedProbe />
      </Provider>,
    );
    spies.setSectionOrder.mockClear();

    fireEvent.click(screen.getByText("Switch template"));

    // The whole list: a section the new template dropped (Professional Summary) must not stay listed.
    expect(published()).toEqual(["Personal Info", "Work Experience"]);
    // Only the switch itself called setSectionOrder; the sidebar's publish never writes the order.
    expect(spies.setSectionOrder).toHaveBeenCalledTimes(1);
  });

  it("clears the published list when the sidebar unmounts", () => {
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <Provider>
          <button onClick={() => setOpen(false)}>Close sidebar</button>
          {open && <ResumeSide initialTab="Editor" />}
          <PublishedProbe />
        </Provider>
      );
    }
    render(<Harness />);
    expect(published()).not.toBeNull();
    fireEvent.click(screen.getByText("Close sidebar"));
    expect(published()).toBeNull();
  });

  it("stays stable across re-renders: no update loop, and the saved order is not rewritten", () => {
    const { rerender } = render(
      <Provider>
        <ResumeSide initialTab="Editor" />
        <PublishedProbe />
      </Provider>,
    );
    const before = published();
    rerender(
      <Provider>
        <ResumeSide initialTab="Editor" />
        <PublishedProbe />
      </Provider>,
    );
    rerender(
      <Provider>
        <ResumeSide initialTab="Editor" />
        <PublishedProbe />
      </Provider>,
    );
    expect(published()).toEqual(before);
    expect(spies.setSectionOrder).not.toHaveBeenCalled();
  });
});
