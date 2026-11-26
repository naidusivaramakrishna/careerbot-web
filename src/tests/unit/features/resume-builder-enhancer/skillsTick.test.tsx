/**
 * The Skills tick shows only when the Skills section shows a skill.
 *
 * Reported: add a project with Technologies (CSS, JavaScript) and Save: the Skills card got a green tick, but opening
 * Skills listed nothing. Deleting the Programming Languages category and refreshing removed the tick; deleting the
 * project brought it back.
 *
 * Cause: the Projects editor merged every project's technologies into the resume's flat `skills` list, and the tick
 * counted that list, which the Skills editor and the templates never show. The merge only ever added, so deleting the
 * project never took the technologies back out. The sidebar also kept its own copy of the completion rules for every
 * section, and the copies had drifted from the editor's required fields.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import fs from "node:fs";
import path from "node:path";
import {
  COMPLETION_SECTIONS,
  sectionCompletionStatus,
  sectionHasSavedData,
} from "@/app/(resume)/builder/creation/_utils/sectionPayloadKeys";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  deleteResumeSectionItem: vi.fn(),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
  deleteSectionItemFromEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary", "Projects"]),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null }));

import { ResumeProvider, useResume } from "@/app/(resume)/builder/creation/_context/ResumeContext";
import { getEnhancedResume } from "@/api/enhancerApi";
import Projects from "@/app/(resume)/builder/creation/_components/editor/sections/Projects";

const emptyCategorized = (extra: Record<string, unknown> = {}) => ({
  programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [],
  custom_categories: [], hidden_predefined_categories: [], skill_id_map: {}, ...extra,
});
const skillsOf = (data: Record<string, unknown>, domain?: string) => sectionHasSavedData(data as never, "Skills", domain);

describe("Skills: the tick follows the skills the section shows", () => {
  it("a flat skills list with no categorized skill is not a tick (the reported state)", () => {
    expect(skillsOf({ skills: ["CSS", "JavaScript"], categorizedSkills: emptyCategorized() })).toBe(false);
  });

  it("a skill in a built-in category ticks", () => {
    const data = { skills: ["Python"], categorizedSkills: emptyCategorized({ programming_languages: ["Python"] }) };
    expect(skillsOf(data)).toBe(true);
  });

  it("a skill in a custom category ticks, an empty custom category does not", () => {
    const filled = emptyCategorized({ custom_categories: [{ id: "c1", name: "Testing", skills: ["Selenium"] }] });
    const empty = emptyCategorized({ custom_categories: [{ id: "c1", name: "Testing", skills: [] }] });

    expect(skillsOf({ skills: [], categorizedSkills: filled })).toBe(true);
    expect(skillsOf({ skills: ["Selenium"], categorizedSkills: empty })).toBe(false);
  });

  it("category metadata alone is not a tick", () => {
    const meta = emptyCategorized({ hidden_predefined_categories: ["frameworks"], skill_id_map: { Python: "id-1" } });
    expect(skillsOf({ skills: [], categorizedSkills: meta })).toBe(false);
  });

  it("a legacy resume with no categorized skills at all still counts its flat list", () => {
    expect(skillsOf({ skills: ["Python"] })).toBe(true);
    expect(skillsOf({ skills: [] })).toBe(false);
  });

  it("a category the template's domain does not print is not a tick", () => {
    const data = { skills: [], categorizedSkills: emptyCategorized({ programming_languages: ["Python"] }) };

    expect(skillsOf(data, "software_engineering")).toBe(true);
    expect(skillsOf(data, "core_engineering")).toBe(false); // the preview and the editor do not list it there
    expect(skillsOf(data, "")).toBe(true); // no domain known: show the resume as stored
  });

  it("a custom category is printed in every domain, so it ticks in every domain", () => {
    const data = { skills: [], categorizedSkills: emptyCategorized({ custom_categories: [{ id: "c", name: "CAD", skills: ["SolidWorks"] }] }) };
    expect(skillsOf(data, "core_engineering")).toBe(true);
  });
});

describe("the sidebar's completion status is the editor's rule for every section", () => {
  const base = { personalInfo: {}, professionalSummary: { summary: "" }, categorizedSkills: emptyCategorized() };
  const status = (extra: Record<string, unknown>, domain = "") => sectionCompletionStatus({ ...base, ...extra } as never, domain);

  it("covers the sections the progress counter counts", () => {
    expect(Object.keys(status({})).sort()).toEqual([...COMPLETION_SECTIONS].sort());
  });

  it("Interests needs its description, as the editor does", () => {
    expect(status({ interests: [{ name: "Chess", description: "" }] }).Interests).toBe(false);
    expect(status({ interests: [{ name: "Chess", description: "Club player" }] }).Interests).toBe(true);
  });

  it("Languages needs its proficiency, as the editor does", () => {
    expect(status({ languages: [{ name: "English", proficiency: "" }] }).Languages).toBe(false);
    expect(status({ languages: [{ name: "English", proficiency: "Fluent" }] }).Languages).toBe(true);
  });

  it("Publications needs its publication name, as the editor does", () => {
    expect(status({ publications: [{ title: "A paper", publicationName: "" }] }).Publications).toBe(false);
    expect(status({ publications: [{ title: "A paper", publicationName: "Nature" }] }).Publications).toBe(true);
  });

  it("a project ticks on its title (the field the editor requires), not on its technologies", () => {
    expect(status({ projects: [{ title: "", technologies: ["CSS"] }] }).Projects).toBe(false);
    expect(status({ projects: [{ title: "Core Tutor", technologies: [] }] }).Projects).toBe(true);
  });

  it("Skills does not tick on a project's technologies", () => {
    const withProject = { projects: [{ title: "Core Tutor", technologies: ["CSS", "JavaScript"] }], skills: ["CSS", "JavaScript"] };
    expect(status(withProject).Skills).toBe(false);
  });

  it("Work Experience, Education, Certifications and the rest follow the same required fields", () => {
    expect(status({ workExperience: [{ company: "Acme", role: "" }] })["Work Experience"]).toBe(false);
    expect(status({ workExperience: [{ company: "Acme", role: "Dev" }] })["Work Experience"]).toBe(true);
    expect(status({ education: [{ school: "JNTU", degree: "" }] }).Education).toBe(false);
    expect(status({ certifications: [{ name: "" }] }).Certifications).toBe(false);
    expect(status({ certifications: [{ name: "AZ-900" }] }).Certifications).toBe(true);
  });
});

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
const Probe = () => {
  latest = useResume();
  return <p data-testid="ready">{latest.resumeData.personalInfo.fullname || "empty"}</p>;
};

describe("the Projects editor does not write a project's technologies into the skills list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    localStorage.setItem("current_resume_id", "enhanced-1");
    vi.mocked(getEnhancedResume).mockResolvedValue({
      id: "enhanced-1",
      enhanced_data: {
        personalInfo: { fullname: "Avery", email: "avery@example.com", phone: "+14155550101", location: "Remote" },
        professionalSummary: { summary: "Summary", targetRole: "Engineer" },
        projects: [{ id: "p1", title: "Core Tutor", description: "Built it", technologies: ["CSS", "JavaScript"], startDate: "", endDate: "", link: "" }],
      },
    } as never);
  });
  afterEach(() => cleanup());

  async function openProjects() {
    const tree = (open: boolean) => (
      <ResumeProvider resumeId="enhanced-1" source="enhanced">
        <Probe />
        {open && <Projects />}
      </ResumeProvider>
    );
    const view = render(tree(false));
    await screen.findByText("Avery");
    await waitFor(() => expect(latest.resumeData.projects?.length).toBe(1));
    view.rerender(tree(true));
    return view;
  }

  it("opening Projects and editing the project leaves Skills empty, and the project keeps its technologies", async () => {
    const { container } = await openProjects();
    expect(latest.resumeData.skills ?? []).toEqual([]);

    // the pencil of the first project: the editor takes the entry in hand and writes it back to the resume
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[0]); });

    expect(latest.resumeData.skills ?? []).toEqual([]);
    expect(latest.resumeData.projects?.[0].technologies).toEqual(["CSS", "JavaScript"]);
    expect(sectionHasSavedData(latest.resumeData as never, "Skills")).toBe(false);
    expect(sectionHasSavedData(latest.resumeData as never, "Projects")).toBe(true);
  });

  it("the tick of Projects itself is unaffected", async () => {
    await openProjects();
    expect(sectionCompletionStatus(latest.resumeData as never, "").Projects).toBe(true);
    expect(sectionCompletionStatus(latest.resumeData as never, "").Skills).toBe(false);
  });
});

describe("no second copy of the completion rules", () => {
  const read = (relative: string) =>
    fs.readFileSync(path.resolve(__dirname, "../../../../app/(resume)/builder/creation", relative), "utf8");

  const readLeaf = (relative: string) =>
    fs.readFileSync(path.resolve(__dirname, "../../../../modules/candidate-features/resume-builder/creation/_components", relative), "utf8");

  it("the sidebar takes its status from the shared function", () => {
    const sidebar = readLeaf("resumeSidebar/ResumeSide.tsx");

    expect(sidebar).toContain("sectionCompletionStatus(");
    expect(sidebar).not.toContain("isArrayFilled");
    expect(sidebar).not.toMatch(/Skills:\s*is/);
  });

  it("the editor ticks an open multi-entry section by the same rule, not by 'has any entry'", () => {
    const editor = readLeaf("editor/EditorTab.tsx");

    expect(editor).not.toMatch(/const hasData = Array\.isArray\(sectionData\) && sectionData\.length > 0/);
    expect(editor).toContain("const complete = sectionHasSavedData(");
  });

  it("the Projects editor does not touch the skills list", () => {
    const projects = read("_components/editor/sections/Projects.tsx");

    expect(projects).not.toMatch(/prev\.skills/);
    expect(projects).not.toMatch(/skills:\s*skillsChanged/);
  });
});
