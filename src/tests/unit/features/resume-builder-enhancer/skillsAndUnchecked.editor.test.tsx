/**
 * The skills list: Delete beside Edit, and "Add Skill" (each skill into its own category). Unchecked content: the
 * buttons that would change it are greyed out, Delete stays. The section's "=" button says "More Options".
 * Real ResumeProvider, side panel and editor list; the network is replaced.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/resumeApi")>()),
  getResumeById: vi.fn(),
  autoSaveResume: vi.fn(async () => ({})),
  updateResume: vi.fn(async () => ({})),
  addSkillToCategory: vi.fn(async () => ({ id: "new-id" })),
  updateSkillById: vi.fn(async () => undefined),
  deleteSkillById: vi.fn(async () => undefined),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
const ORDER = vi.hoisted(() => ["Personal Info", "Professional Summary", "Skills", "Education", "Work Experience"]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { addSkillToCategory, deleteSkillById, getResumeById, updateResume, updateSkillById } from "@/modules/candidate-features/resume-core/resumeApi";
import { skillCategoryApiName } from "@/modules/candidate-features/resume-core/domainSkills";
import { toast } from "sonner";
import { peekHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { emptySectionText } from "@/modules/candidate-features/resume-builder/creation/_utils/emptySections";
import { SKILL_ADDED_EVENT } from "@/modules/candidate-features/resume-builder/creation/_utils/skillAddedEvent";

const EMAIL = "ada@example.com";
// Where each of these belongs among the software template's categories
const CATEGORY: Record<string, [label: string, key: string]> = {
  "Spring Boot": ["Frameworks & Libraries", "frameworks_libraries"],
  "FastAPI": ["Frameworks & Libraries", "frameworks_libraries"],
  "MongoDB": ["Databases & Data Storage", "databases_data_storage"],
  "Docker": ["Cloud & DevOps", "cloud_devops"],
  "Git Actions": ["Cloud & DevOps", "cloud_devops"],
  "Kotlin": ["Programming Languages", "programming_languages"],
};
const resume = (names = ["Java", "Python"]) => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "Engineer.", targetRole: "Engineer" },
  education: [{ id: "e1", school: "Pune University", degree: "BSc", gpa: "8.0" }],
  workExperience: [{ id: "w1", company: "Acme", role: "Lead", description: "Led the team." }],
  skills: { programmingLanguages: names.map((name, at) => ({ id: `s${at + 1}`, name })) },
  projects: [], certifications: [], achievements: [], volunteering: [], references: [], internships: [], awards: [],
  hobbies: [], interests: [], languages: [], publications: [], customSections: [],
});

let skills: string[] = [];
let openId: string | undefined;
let idMap: Record<string, string> = {};
let setData: ReturnType<typeof useResume>["setResumeData"] | null = null;
let savedVersion = 0;
const Probe = () => {
  const context = useResume();
  savedVersion = context.resumeSavedVersion;
  skills = context.resumeData.skills as string[];
  openId = context.resumeData.resume_id;
  idMap = context.resumeData.categorizedSkills?.skill_id_map ?? {};
  setData = context.setResumeData;
  return null;
};
const row = (title: string) => screen.getByText(title, { selector: "span" });
const open = async (section: string, data: ReturnType<typeof resume> = resume()) => {
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(data) as never);
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
  if (section !== "Personal Info") fireEvent.click(row(section));
  await waitFor(() => expect(screen.getByRole("list", { name: section === "Personal Info" ? "Personal details" : `${section} items` })).toBeInTheDocument());
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const check = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name: `Show ${name} on the resume` }));
const listed = () => within(screen.getByRole("list", { name: "Skills items" })).getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"));
const shows = (...names: string[]) => expect(listed()).toEqual(names.map((name) => `Show ${name} on the resume`));
const field = () => screen.getByRole("textbox", { name: "Skill" });
const type = (value: string) => fireEvent.change(field(), { target: { value } });

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "t1", name: "Software Mid-Level", domain_family: "software_engineering" }]));
  localStorage.setItem(`selectedTemplateId_${EMAIL}`, "t1");
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("the skills list", () => {
  it("offers Edit and Delete on each skill, no Duplicate, and Add Skill", async () => {
    await open("Skills");
    shows("Java", "Python");
    for (const name of ["Java", "Python"]) {
      expect(button(`Edit ${name}`)).toBeEnabled();
      expect(button(`Delete ${name}`)).toBeEnabled();
    }
    expect(screen.queryByRole("button", { name: /^Duplicate / })).not.toBeInTheDocument();
    expect(button("Add Skill")).toBeInTheDocument();
  }, 90000);

  it("deletes a skill after asking, by its id, and forgets its unchecked box", async () => {
    await open("Skills");
    check("Python");
    press("Delete Python");
    expect(deleteSkillById).not.toHaveBeenCalled();
    press("Delete");
    await waitFor(() => expect(deleteSkillById).toHaveBeenCalledWith("R1", expect.any(String), "s2"));
    await waitFor(() => shows("Java"));
    expect(skills).toEqual(["Java"]);
    await waitFor(() => expect(peekHiddenContent(EMAIL, "R1")).toEqual([]));
  }, 90000);

  it("keeps the last skill, and a skill the server refuses to remove", async () => {
    await open("Skills", resume(["Java"]));
    press("Delete Java");
    press("Delete");
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    expect(deleteSkillById).not.toHaveBeenCalled();
    shows("Java");
    cleanup();
    vi.mocked(deleteSkillById).mockRejectedValue(new Error("no"));
    await open("Skills");
    press("Delete Java");
    press("Delete");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    shows("Java", "Python");
  }, 90000);

  it("Add Skill opens the small form in place of the list; the new skill can then be deleted by its id", async () => {
    await open("Skills");
    press("Add Skill");
    expect(screen.queryByRole("list", { name: "Skills items" })).not.toBeInTheDocument();
    expect(screen.queryByText("Education", { selector: "span" })).not.toBeInTheDocument(); // only Skills
    expect(field()).toHaveFocus();
    expect(button("Save")).toBeDisabled();
    type("  Spring   Boot ");
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", skillCategoryApiName("frameworks_libraries"), "Spring Boot"));
    await waitFor(() => shows("Java", "Python", "Spring Boot"));
    expect(screen.queryByRole("form", { name: "Add skill" })).not.toBeInTheDocument();
    press("Delete Spring Boot");
    press("Delete");
    await waitFor(() => expect(deleteSkillById).toHaveBeenCalledWith("R1", skillCategoryApiName("frameworks_libraries"), "new-id"));
  }, 90000);

  it.each(Object.keys(CATEGORY))("puts %s in the category its name belongs to, not in the first one", async (skill) => {
    await open("Skills");
    press("Add Skill");
    type(skill);
    const category = screen.getByRole("combobox", { name: /Category/ }) as HTMLSelectElement;
    expect(category.selectedOptions[0].textContent).toBe(CATEGORY[skill][0]);
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", skillCategoryApiName(CATEGORY[skill][1]), skill));
  }, 90000);

  it("asks for the category of a skill it does not know; the user's choice stays while typing", async () => {
    await open("Skills");
    press("Add Skill");
    type("Underwater basket weaving");
    const category = screen.getByRole("combobox", { name: /Category/ }) as HTMLSelectElement;
    expect(category.selectedOptions[0].textContent).toBe("Choose a category");
    expect(button("Save")).toBeDisabled();
    fireEvent.change(category, { target: { value: "soft_skills" } });
    type("Docker");
    expect(category.value).toBe("soft_skills");
    expect(button("Save")).toBeEnabled();
  }, 90000);

  it("+ Custom category asks for its name; the skill goes there, and that category is then in the list of names", async () => {
    await open("Skills");
    press("Add Skill");
    type("Figma");
    const category = () => screen.getByRole("combobox", { name: /Category/ }) as HTMLSelectElement;
    fireEvent.change(category(), { target: { value: "__new__" } });
    expect(category().selectedOptions[0].textContent).toBe("+ Custom category");
    expect(button("Save")).toBeDisabled();
    const naming = screen.getByRole("textbox", { name: /Custom category name/ });
    fireEvent.change(naming, { target: { value: "   " } });
    expect(button("Save")).toBeDisabled();
    fireEvent.change(naming, { target: { value: "  Design   Tools " } });
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", "Design Tools", "Figma"));
    await waitFor(() => shows("Java", "Python", "Figma"));
    press("Add Skill");
    // one plain list of names, the new one among them, then the choice to make another
    expect(screen.queryByRole("group", { name: /categories/i })).not.toBeInTheDocument();
    const names = Array.from(category().options, (option) => option.textContent);
    expect(names).toContain("Design Tools");
    expect(names).toContain("Cloud & DevOps");
    expect(names[names.length - 1]).toBe("+ Custom category");
  }, 90000);

  it.each([
    ["cloud and devops, typed again", "cloud & devops", skillCategoryApiName("cloud_devops")],
    ["a built-in category under its singular name", "Soft Skill", skillCategoryApiName("soft_skills")],
  ])("a new category that means one already there goes to that one (%s)", async (_case, typed, apiName) => {
    await open("Skills");
    press("Add Skill");
    type("Negotiating");
    fireEvent.change(screen.getByRole("combobox", { name: /Category/ }), { target: { value: "__new__" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Custom category name/ }), { target: { value: typed } });
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", apiName, "Negotiating"));
  }, 90000);

  it("keeps both typed names when the server refuses a new category", async () => {
    await open("Skills");
    press("Add Skill");
    type("Figma");
    fireEvent.change(screen.getByRole("combobox", { name: /Category/ }), { target: { value: "__new__" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Custom category name/ }), { target: { value: "xyzzy" } });
    vi.mocked(addSkillToCategory).mockRejectedValueOnce(new Error("'xyzzy' is not a recognized professional skill category."));
    press("Save");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("'xyzzy' is not a recognized professional skill category."));
    expect(field()).toHaveValue("Figma");
    expect(screen.getByRole("textbox", { name: /Custom category name/ })).toHaveValue("xyzzy");
    expect(skills).toEqual(["Java", "Python"]);
  }, 90000);

  it("does not add a skill twice, and keeps the typed name when the server refuses it; Cancel adds nothing", async () => {
    await open("Skills");
    press("Add Skill");
    type("java");
    press("Save");
    expect(toast.info).toHaveBeenCalledWith("This skill is already on your resume.");
    expect(addSkillToCategory).not.toHaveBeenCalled();
    vi.mocked(addSkillToCategory).mockRejectedValueOnce(new Error("Not allowed"));
    type("Go");
    press("Save");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not allowed"));
    expect(field()).toHaveValue("Go");
    press("Cancel");
    expect(screen.queryByRole("form", { name: "Add skill" })).not.toBeInTheDocument();
    shows("Java", "Python");
  }, 90000);

  it("Edit opens that one skill in the small form, with no category to choose; Save renames it by its id", async () => {
    await open("Skills");
    press("Edit Python");
    expect(screen.getByRole("form", { name: "Edit skill" })).toBeInTheDocument();
    expect(field()).toHaveValue("Python");
    expect(field()).toHaveFocus();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(document.querySelector(".inline-section-editor")).toBeNull(); // not the whole Skills form
    type("Python 3");
    press("Save");
    await waitFor(() => expect(updateSkillById).toHaveBeenCalledWith("R1", expect.any(String), "s2", "Python 3"));
    await waitFor(() => shows("Java", "Python 3"));
    expect(skills).toEqual(["Java", "Python 3"]);
    press("Delete Python 3");
    press("Delete");
    await waitFor(() => expect(deleteSkillById).toHaveBeenCalledWith("R1", expect.any(String), "s2"));
  }, 90000);

  it("an edit that is cancelled, unchanged, another skill's name or refused changes nothing", async () => {
    await open("Skills");
    press("Edit Python");
    type("Changed");
    press("Cancel");
    press("Edit Python");
    press("Save");
    expect(updateSkillById).not.toHaveBeenCalled();
    shows("Java", "Python");
    press("Edit Python");
    type("Java");
    press("Save");
    expect(toast.info).toHaveBeenCalledWith("This skill is already on your resume.");
    vi.mocked(updateSkillById).mockRejectedValueOnce(new Error("Refused"));
    type("Ruby");
    press("Save");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Refused"));
    expect(field()).toHaveValue("Ruby");
    expect(skills).toEqual(["Java", "Python"]);
  }, 90000);

  it("a skill whose save answers after another resume was opened goes only into its own resume", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume()), id }) as never);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    fireEvent.click(row("Skills"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Skills items" })).toBeInTheDocument());
    let answer: () => void = () => undefined;
    vi.mocked(addSkillToCategory).mockImplementationOnce(() => new Promise((done) => { answer = () => done({ id: "new-id" } as never); }) as never);
    press("Add Skill");
    type("Docker");
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", skillCategoryApiName("cloud_devops"), "Docker"));
    view.rerender(tree("R2"));
    await waitFor(() => expect(openId).toBe("R2"));
    await waitFor(() => expect(skills).toEqual(["Java", "Python"]));
    await act(async () => { answer(); });
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(skills).toEqual(["Java", "Python"]);
    expect(idMap["cloud_devops:Docker"]).toBeUndefined(); // nor R1's skill id
  }, 90000);

  it("on the real page (the editor unmounts while the next resume loads) skills answered after the switch tell the opened resume nothing", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume()), id }) as never);
    // The builder page shows only its spinner while a resume loads
    const Page = ({ id }: { id: string }) => (useResume().isLoadingResume ? <p>Loading resume data...</p> : <ResumeSide resumeId={id} builderLayout />);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <Page id={id} />
        <Probe />
      </ResumeProvider>
    );
    // The open resume's editor confirms its own cards with this event (an enhanced resume's soft skills)
    const announced: string[] = [];
    const listen = (event: Event) => announced.push((event as CustomEvent<{ skill: string }>).detail.skill);
    window.addEventListener(SKILL_ADDED_EVENT, listen);
    try {
      const view = render(tree("R1"));
      await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
      // A summary Duplicate on its way: the skill added next waits for it in the editor's save line
      let duplicated: () => void = () => undefined;
      vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { duplicated = () => done({} as never); }) as never);
      fireEvent.click(row("Professional Summary"));
      await waitFor(() => expect(screen.getByRole("list", { name: "Professional Summary items" })).toBeInTheDocument());
      press("Duplicate Summary");
      await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
      fireEvent.click(row("Skills"));
      await waitFor(() => expect(screen.getByRole("list", { name: "Skills items" })).toBeInTheDocument());
      let answer: () => void = () => undefined;
      vi.mocked(addSkillToCategory).mockImplementationOnce(() => new Promise((done) => { answer = () => done({ id: "new-id" } as never); }) as never);
      press("Add Skill");
      type("Docker");
      press("Save");
      await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
      expect(addSkillToCategory).not.toHaveBeenCalled();
      view.rerender(tree("R2"));
      await waitFor(() => expect(screen.getByText("Loading resume data...")).toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
      expect(openId).toBe("R2");
      const version = savedVersion;
      await act(async () => { duplicated(); });
      // Its turn comes after the switch: the skill the user added to R1 still goes to R1
      await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", skillCategoryApiName("cloud_devops"), "Docker"));
      await act(async () => { answer(); });
      await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
      expect(announced).toEqual([]);
      expect(savedVersion).toBe(version); // R2's data is not taken as saved by R1's answers
      expect(skills).toEqual(["Java", "Python"]);
      expect(idMap["cloud_devops:Docker"]).toBeUndefined();
      // R2's own skill is added to R2 and announced
      fireEvent.click(row("Skills"));
      await waitFor(() => expect(screen.getByRole("list", { name: "Skills items" })).toBeInTheDocument());
      press("Add Skill");
      type("Kotlin");
      press("Save");
      await waitFor(() => expect(addSkillToCategory).toHaveBeenLastCalledWith("R2", skillCategoryApiName("programming_languages"), "Kotlin"));
      await waitFor(() => expect(announced).toEqual(["Kotlin"]));
    } finally {
      window.removeEventListener(SKILL_ADDED_EVENT, listen);
    }
  }, 90000);

  it("an empty Skills section's Add button opens the small form, not the full Skills form", async () => {
    vi.mocked(getResumeById).mockImplementation(async () => structuredClone(resume([])) as never);
    render(
      <ResumeProvider resumeId="R1">
        <ResumeSide resumeId="R1" builderLayout />
        <Probe />
      </ResumeProvider>,
    );
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    fireEvent.click(row("Skills"));
    const { addLabel } = emptySectionText("Skills", "Skills");
    press(addLabel);
    expect(field()).toHaveFocus();
    expect(screen.getByRole("combobox", { name: /Category/ })).toBeInTheDocument();
    expect(document.querySelector(".inline-section-editor")).toBeNull();
    type("Docker");
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", skillCategoryApiName("cloud_devops"), "Docker"));
    await waitFor(() => shows("Docker"));
  }, 90000);

  it("keeps the skills that came without a category when a skill is added to one", async () => {
    await open("Skills");
    // A resume whose skills came as a flat list only (as an enhanced resume can load)
    act(() => setData!((data) => ({
      ...data,
      categorizedSkills: { programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] },
      skills: ["Java", "Python"],
    })));
    await waitFor(() => shows("Java", "Python"));
    press("Add Skill");
    type("Docker");
    press("Save");
    await waitFor(() => expect(addSkillToCategory).toHaveBeenCalledWith("R1", skillCategoryApiName("cloud_devops"), "Docker"));
    await waitFor(() => shows("Docker", "Java", "Python"));
    expect(skills).toEqual(["Docker", "Java", "Python"]);
    // Still only the form can change a skill no category holds
    expect(button("Edit Java")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Delete Java" })).not.toBeInTheDocument();
  }, 90000);
});

describe("the buttons of unchecked content", () => {
  const greyed = (...names: string[]) => names.forEach((name) => {
    expect(button(name), name).toBeDisabled();
    expect(button(name)).toHaveAttribute("title", "Check the box to use this");
  });
  const live = (...names: string[]) => names.forEach((name) => expect(button(name), name).toBeEnabled());

  it("greys a skill's Edit, not its Delete", async () => {
    await open("Skills");
    check("Java");
    await waitFor(() => greyed("Edit Java"));
    live("Delete Java", "Edit Python");
    check("Java");
    await waitFor(() => live("Edit Java"));
  }, 90000);

  it("greys the pencil of an unchecked field only", async () => {
    await open("Education");
    check("Score of Pune University");
    await waitFor(() => greyed("Edit Score of Pune University"));
    live("Edit Degree of Pune University", "Edit Pune University", "Duplicate Pune University");
  }, 90000);

  it("greys everything but Delete under an unchecked entry", async () => {
    await open("Work Experience");
    check("Lead at Acme");
    await waitFor(() => greyed("Edit Lead at Acme", "Duplicate Lead at Acme", "Edit Role of Lead at Acme",
      "AI Writing Assistant for bullet 1 of Lead at Acme", "Edit bullet 1 of Lead at Acme", "Duplicate bullet 1 of Lead at Acme"));
    live("Delete Lead at Acme", "Delete bullet 1 of Lead at Acme");
  }, 90000);

  it("greys a personal detail's pencil", async () => {
    await open("Personal Info");
    check("Location");
    await waitFor(() => greyed("Edit Location"));
    live("Edit Email");
  }, 90000);

  it("keeps Delete of an unchecked summary", async () => {
    await open("Professional Summary");
    check("Summary");
    await waitFor(() => greyed("AI Writer", "Edit Summary", "Duplicate Summary"));
    live("Delete Summary", "Edit Target Role");
  }, 90000);
});

describe("a section's two-line button", () => {
  it("says More Options at once when the pointer or the keyboard is on it, and not while its menu is open", async () => {
    await open("Skills");
    const menu = () => screen.getByRole("button", { name: "Options for Skills" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.mouseEnter(menu());
    expect(screen.getByRole("tooltip")).toHaveTextContent("More Options"); // no waiting
    expect(menu()).not.toHaveAttribute("title"); // the browser's slower text does not show beside it
    // a thin border, no background colour
    expect(screen.getByRole("tooltip").className.split(" ")).toContain("border");
    expect(screen.getByRole("tooltip").className).not.toMatch(/\bbg-/);
    // centred below the button (jsdom's window has room under it)
    expect(screen.getByRole("tooltip").style.transform).toBe("translate(-50%, 0)");
    fireEvent.mouseLeave(menu());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.focus(menu());
    expect(screen.getByRole("tooltip")).toHaveTextContent("More Options");
    fireEvent.click(menu());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(screen.getByRole("menu", { name: "Skills options" })).toBeInTheDocument();
  }, 90000);

  it("shows it above the button when there is no room below", async () => {
    await open("Skills");
    const menu = screen.getByRole("button", { name: "Options for Skills" });
    const atTheBottom = { top: window.innerHeight - 30, bottom: window.innerHeight - 6, left: 100, width: 24, height: 24 };
    vi.spyOn(menu, "getBoundingClientRect").mockReturnValue(atTheBottom as DOMRect);
    fireEvent.mouseEnter(menu);
    expect(screen.getByRole("tooltip").style.transform).toBe("translate(-50%, -100%)");
    expect(screen.getByRole("tooltip").style.top).toBe(`${atTheBottom.top - 4}px`);
  }, 90000);
});
