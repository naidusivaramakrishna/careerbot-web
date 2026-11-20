import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

const spies = vi.hoisted(() => ({ setEditorMainSections: vi.fn(), setSectionOrder: vi.fn() }));
const emptyResume = vi.hoisted(() => ({
  personalInfo: { fullname: "", email: "", phone: "", location: "" },
  professionalSummary: { summary: "", targetRole: "" },
  education: [], workExperience: [], projects: [], skills: [], categorizedSkills: {},
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [],
}));

vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({
    resumeData: emptyResume,
    setResumeData: vi.fn(),
    isLoadingResume: false,
    completionStatus: {},
    setCompletionStatus: vi.fn(),
    sectionOrder: ["Personal Info", "Professional Summary", "Work Experience"],
    setSectionOrder: spies.setSectionOrder,
    setEditorMainSections: spies.setEditorMainSections,
  }),
}));
vi.mock("@/app/(resume)/builder/creation/_components/resumeSidebar/Tabs", () => ({ default: () => <div /> }));
vi.mock("@/app/(resume)/builder/creation/_components/editor/EditorTab", () => ({ default: () => <div /> }));
vi.mock("@/app/(resume)/builder/creation/_components/score/ScoreTab", () => ({ default: () => <div /> }));
vi.mock("@/app/(resume)/builder/creation/_components/resumeGPT/ResumeGPTTab", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/aiReview/AIReviewTab", () => ({ default: () => null }));

import ResumeSide from "@/app/(resume)/builder/creation/_components/resumeSidebar/ResumeSide";

describe("ResumeSide publishes its main section list to the preview", () => {
  beforeEach(() => {
    spies.setEditorMainSections.mockClear();
    spies.setSectionOrder.mockClear();
  });

  it("publishes the names of the sections it lists, in the list's order", () => {
    render(<ResumeSide initialTab="Editor" />);
    const published = spies.setEditorMainSections.mock.calls.map((call) => call[0]).pop() as string[];
    // The saved order's sections come first, in their order, and no section is listed twice.
    expect(published.slice(0, 3)).toEqual(["Personal Info", "Professional Summary", "Work Experience"]);
    expect(new Set(published).size).toBe(published.length);
  });

  it("clears the published list when the sidebar unmounts", () => {
    const { unmount } = render(<ResumeSide initialTab="Editor" />);
    spies.setEditorMainSections.mockClear();
    unmount();
    expect(spies.setEditorMainSections).toHaveBeenLastCalledWith(null);
  });

  it("does not write the saved section order (publishing is one way)", () => {
    render(<ResumeSide initialTab="Editor" />);
    expect(spies.setSectionOrder).not.toHaveBeenCalled();
  });
});
