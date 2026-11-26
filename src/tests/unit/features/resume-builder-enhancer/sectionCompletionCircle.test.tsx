/**
 * The green circle on a section card (product rule for AB#3248): "When all required fields of a section are filled,
 * the green circle of that section appears."
 *
 * The real EditorTab renders the cards from a resume; each card's circle is read from the DOM. For every core section
 * (Personal Info, Summary, Education, Work Experience, Projects, Skills, Certifications) and one added extra section
 * (Achievements): the circle shows with every required field filled, and is absent when any ONE of them is empty.
 * The required fields are the ones each editor marks with "*" (everyRequiredFieldIsMarked.test.tsx keeps the editors
 * and REQUIRED_ENTRY_FIELDS in step); they are written out here on purpose, from the editors, not read from the code.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  deleteResumeSection: vi.fn(),
  updateResume: vi.fn(),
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

import EditorTab from "@/app/(resume)/builder/creation/_components/editor/EditorTab";
import { useResume } from "@/app/(resume)/builder/creation/_context/ResumeContext";

type Data = Record<string, unknown>;

const filled = (): Data => ({
  personalInfo: { fullname: "Ada Lovelace", email: "ada@example.com", phone: "9876543210", location: "London" },
  professionalSummary: { summary: "Engineer who ships.", targetRole: "" },
  education: [{ id: "e1", school: "State University", degree: "BS" }],
  workExperience: [{ id: "w1", company: "Acme", role: "Engineer" }],
  projects: [{ id: "p1", title: "Compiler" }],
  skills: [],
  categorizedSkills: { programming_languages: ["Python"], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] },
  certifications: [{ id: "c1", name: "AWS Solutions Architect" }],
  achievements: [{ id: "a1", title: "Won the hackathon" }],
  customSections: [],
});

const SECTIONS = [
  "Personal Info", "Professional Summary", "Education", "Work Experience", "Projects", "Skills", "Certifications", "Achievements",
];

/** The required fields of each section, as its editor marks them with "*". */
const REQUIRED: Array<{ section: string; field: string; blank: (d: Data) => void }> = [
  { section: "Personal Info", field: "full name", blank: (d) => { (d.personalInfo as Data).fullname = ""; } },
  { section: "Personal Info", field: "email", blank: (d) => { (d.personalInfo as Data).email = ""; } },
  { section: "Personal Info", field: "phone", blank: (d) => { (d.personalInfo as Data).phone = ""; } },
  { section: "Personal Info", field: "location", blank: (d) => { (d.personalInfo as Data).location = ""; } },
  { section: "Professional Summary", field: "summary", blank: (d) => { (d.professionalSummary as Data).summary = ""; } },
  { section: "Education", field: "school", blank: (d) => { (d.education as Data[])[0].school = ""; } },
  { section: "Education", field: "degree", blank: (d) => { (d.education as Data[])[0].degree = ""; } },
  { section: "Work Experience", field: "company", blank: (d) => { (d.workExperience as Data[])[0].company = ""; } },
  { section: "Work Experience", field: "role", blank: (d) => { (d.workExperience as Data[])[0].role = ""; } },
  { section: "Projects", field: "title", blank: (d) => { (d.projects as Data[])[0].title = ""; } },
  { section: "Skills", field: "a skill", blank: (d) => { d.categorizedSkills = { programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] }; } },
  { section: "Certifications", field: "name", blank: (d) => { (d.certifications as Data[])[0].name = ""; } },
  { section: "Achievements", field: "title", blank: (d) => { (d.achievements as Data[])[0].title = ""; } },
];

const renderCards = (data: Data) => {
  vi.mocked(useResume).mockReturnValue({
    setSectionOrder: vi.fn(),
    removeCustomSection: vi.fn(),
    bumpResumeSavedVersion: vi.fn(),
    setResumeData: vi.fn(),
    setCompletionStatus: vi.fn(),
    resumeData: data,
    resumeId: "r1",
    resumeSource: "builder",
    enhancedDataVersion: 0,
    resumeSavedVersion: 0,
    isLoadingResume: false,
    enhancedSuggestions: [],
  } as never);
  return render(
    <EditorTab
      sections={SECTIONS.map((name) => ({ name, ai: false }))}
      extraSections={[]}
      activeSection={null}
      formData={{}}
      errors={{}}
      sectionComponents={{}}
      handleDeleteSection={vi.fn()}
      handleAddSection={vi.fn()}
      handleChange={vi.fn()}
      handleBlur={vi.fn()}
      setActiveSection={vi.fn()}
      handleDragEnd={vi.fn()}
      completionStatus={{}}
      clearErrors={vi.fn()}
      setErrors={vi.fn()}
    />,
  );
};

const hasCircle = (title: string): boolean => {
  const card = screen.getByText(title, { selector: "span" }).closest("div.group") as HTMLElement;
  return card.querySelector("svg.text-green-600") !== null;
};
const circles = () => Object.fromEntries(SECTIONS.map((name) => [name, hasCircle(name)]));

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => cleanup());

describe("green circle: every required field filled", () => {
  it("shows on all seven core sections and on an added Achievements section", () => {
    renderCards(filled());

    expect(circles()).toEqual(Object.fromEntries(SECTIONS.map((name) => [name, true])));
  });
});

describe("green circle: absent when any one required field is empty", () => {
  it.each(REQUIRED.map((r) => [r.section, r.field] as const))("%s without %s: no circle on it, the others keep theirs", (section, field) => {
    const data = filled();
    REQUIRED.find((r) => r.section === section && r.field === field)!.blank(data);

    renderCards(data);

    expect(hasCircle(section)).toBe(false);
    for (const other of SECTIONS.filter((name) => name !== section)) expect(hasCircle(other)).toBe(true);
  });
});

describe("green circle: content that is not a filled required field", () => {
  it("a section with no entry at all has no circle (a just-added, empty Achievements)", () => {
    const data = filled();
    data.achievements = [];

    renderCards(data);

    expect(hasCircle("Achievements")).toBe(false);
  });

  it("an entry holding only optional fields does not count (Education with dates and a description, no school or degree)", () => {
    const data = filled();
    data.education = [{ id: "e1", school: "", degree: "", startDate: "2020", endDate: "2024", description: "Honours" }];

    renderCards(data);

    expect(hasCircle("Education")).toBe(false);
  });

  it("whitespace, or a rich-text field cleared to <br>, is empty", () => {
    const data = filled();
    (data.professionalSummary as Data).summary = "   ";
    (data.workExperience as Data[])[0].role = "<p><br></p>";

    renderCards(data);

    expect(hasCircle("Professional Summary")).toBe(false);
    expect(hasCircle("Work Experience")).toBe(false);
  });

  it("an optional field left empty does not hide the circle (LinkedIn on Personal Info, technologies on Projects)", () => {
    const data = filled();
    (data.personalInfo as Data).linkedinUrl = "";
    (data.projects as Data[])[0].technologies = [];

    renderCards(data);

    expect(hasCircle("Personal Info")).toBe(true);
    expect(hasCircle("Projects")).toBe(true);
  });

  it("with a second entry that is empty, the section keeps its circle while one entry is complete", () => {
    const data = filled();
    (data.certifications as Data[]).push({ id: "c2", name: "" });

    renderCards(data);

    expect(hasCircle("Certifications")).toBe(true);
  });
});
