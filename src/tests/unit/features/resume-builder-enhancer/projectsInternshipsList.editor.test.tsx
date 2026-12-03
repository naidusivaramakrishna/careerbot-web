/**
 * Projects and Internships in the editor work like Work Experience: entries and bullet points with checkboxes and
 * hover buttons, bullets typed in their place, and the AI Writing Assistant of a bullet.
 * Real ResumeProvider, side panel, editor list and section forms; the network and the AI answer are replaced.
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
  deleteResumeSectionItem: vi.fn(async () => undefined),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/modules/candidate-features/resume-core/suggestionGenerationApi", () => ({ generateAIDescription: vi.fn() }));
const ORDER = vi.hoisted(() => ["Personal Info", "Projects", "Internships", "Education"]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { deleteResumeSectionItem, getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { generateAIDescription } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import { toast } from "sonner";
import { peekHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { useBulletPreview, type BulletPreview } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryPreviewStore";
import { splitBullets } from "@/modules/candidate-features/resume-builder/creation/_utils/bullets";

const EMAIL = "ada@example.com";
const resume = () => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "Engineer.", targetRole: "Engineer" },
  education: [{ id: "e1", school: "Pune University", degree: "BSc" }],
  projects: [
    { id: "p1", title: "Cargo Planner", company: "Blue Line", technologies: ["Python", "FastAPI"], startDate: "2022-01", endDate: "2022-06", link: "https://example.com/cargo", description: "Built the planner.\nWrote the tests." },
    { id: "p2", title: "Log Book", company: "", technologies: [], startDate: "", endDate: "", link: "", description: "<ul><li>Kept the log.</li></ul>" },
  ],
  internships: [
    { id: "i1", company: "Red Star", role: "Trainee", location: "Mumbai", startDate: "2018-01", endDate: "2019-01", currentlyWorking: false, technologies: [], description: "Stood watch.\nChecked ropes." },
  ],
  workExperience: [], skills: [], certifications: [], achievements: [], volunteering: [], references: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
});

const CARGO = "Cargo Planner";
const LOG = "Log Book";
const TRAINEE = "Trainee at Red Star";
let data: Record<string, Array<{ id?: string; description: string }>> = {};
let previewed: BulletPreview | null = null;
const Probe = () => {
  data = useResume().resumeData as unknown as typeof data;
  previewed = useBulletPreview("R1");
  return null;
};
const row = (title: string) => screen.getByText(title, { selector: "span" });
const open = async (section: "Projects" | "Internships", initial = resume(), openSection?: string) => {
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(initial) as never);
  const tree = (fixing?: string) => (
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout openSection={fixing} />
      <Probe />
    </ResumeProvider>
  );
  const view = render(tree(openSection));
  // "Fix" in the score report asks for a section to be opened
  const fix = (name: string) => view.rerender(tree(name));
  if (openSection) return { fix };
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
  fireEvent.click(row(section));
  await waitFor(() => expect(screen.getByRole("list", { name: `${section} items` })).toBeInTheDocument());
  return { fix };
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const confirm = () => fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
const bullets = (name: string) => within(screen.getByRole("list", { name: `Bullet points of ${name}` })).getAllByRole("listitem").map((item) => item.querySelector("p")!.textContent);
const saved = (key: "projects" | "internships") => (vi.mocked(updateResume).mock.calls.at(-1)![1] as Record<string, Array<{ id: string; description: string }>>)[key];
const panel = () => screen.getByRole("region", { name: "AI Writing Assistant" });
const radios = () => within(panel()).getAllByRole("radio");
const request = () => vi.mocked(generateAIDescription).mock.calls.at(-1)!;
const form = () => document.querySelector<HTMLElement>(".inline-section-editor")!;
const type = (name: string, value: string) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  // Internships are a fresher's section
  localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "7", name: "Software Fresher" }]));
  localStorage.setItem(`selectedTemplateId_${EMAIL}`, "7");
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
  vi.mocked(generateAIDescription).mockResolvedValue(["First idea.", "Second idea.", "Third idea.", "Fourth idea.", "Fifth idea."]);
});

describe("the Projects list", () => {
  it("shows each project with its details, bullet points, checkboxes and buttons", async () => {
    await open("Projects");
    expect(screen.getByText("Cargo Planner")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: `Details of ${CARGO}` })).getAllByRole("listitem").map((item) => item.textContent))
      .toEqual(["Company: Blue Line", "Technologies: Python, FastAPI", "Dates: Jan 2022 – Jun 2022", "Link: https://example.com/cargo"]);
    expect(bullets(CARGO)).toEqual(["Built the planner.", "Wrote the tests."]);
    expect(bullets(LOG)).toEqual(["Kept the log."]);
    for (const name of [`Edit ${CARGO}`, `Duplicate ${CARGO}`, `Delete ${CARGO}`, `AI Writing Assistant for bullet 1 of ${CARGO}`, `Edit bullet 1 of ${CARGO}`, `Duplicate bullet 1 of ${CARGO}`, `Delete bullet 1 of ${CARGO}`, `Add Bullet Point to ${CARGO}`, "Add Project"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByLabelText(`Move bullet 2 of ${CARGO}`)).toBeInTheDocument();
    expect(screen.getByLabelText(`Move ${LOG}`)).toBeInTheDocument();
  }, 60000);

  it("remembers an unchecked bullet and an unchecked project, without saving the resume", async () => {
    await open("Projects");
    fireEvent.click(screen.getByRole("checkbox", { name: `Show bullet 2 of ${CARGO} on the resume` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Show ${LOG} on the resume` }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual([`bullet:projects:p1:${splitBullets("Wrote the tests.").items[0].token}`, "entry:projects:p2"]);
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it("edits and adds a bullet in its place, and saves the projects", async () => {
    await open("Projects");
    press(`Edit bullet 2 of ${CARGO}`);
    type(`Text of bullet 2 of ${CARGO}`, "Tested the planner.");
    press("Save");
    await waitFor(() => expect(saved("projects")[0].description).toBe("Built the planner.\nTested the planner."));
    press(`Add Bullet Point to ${LOG}`);
    type(`New bullet point of ${LOG}`, "Added search.");
    press("Save");
    await waitFor(() => expect(saved("projects")[1].description).toBe("<ul><li>Kept the log.</li><li>Added search.</li></ul>"));
    expect(Object.keys(vi.mocked(updateResume).mock.calls.at(-1)![1] as object)).toEqual(["projects"]);
  }, 60000);

  it("duplicates and deletes a project, asking first", async () => {
    await open("Projects");
    press(`Duplicate ${CARGO}`);
    await waitFor(() => expect(saved("projects")).toHaveLength(3));
    expect(saved("projects")[1].id).not.toBe("p1");
    press(`Delete ${LOG}`);
    expect(screen.getByRole("alertdialog", { name: "Delete project?" })).toBeInTheDocument();
    expect(deleteResumeSectionItem).not.toHaveBeenCalled();
    confirm();
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("R1", "projects", "p2"));
    await waitFor(() => expect(data.projects.map((entry) => entry.id)).not.toContain("p2"));
  }, 60000);

  it("asks the AI about the project, and Use This replaces only that bullet", async () => {
    await open("Projects");
    press(`AI Writing Assistant for bullet 1 of ${CARGO}`);
    await waitFor(() => expect(radios()).toHaveLength(5));
    expect(request()[0]).toBe("project");
    expect(request()[1]).toContain("Project: Cargo Planner");
    expect(request()[1]).toContain("Technologies: Python, FastAPI");
    expect(request()[1]).toContain("Bullet point: Built the planner.");
    expect(request()[1]).not.toContain("Role:");
    expect(screen.queryByText("Internships", { selector: "span" })).not.toBeInTheDocument(); // only Projects
    await waitFor(() => expect(previewed).toMatchObject({ list: "projects", entryId: "p1", text: "First idea." }));
    fireEvent.click(radios()[1]);
    fireEvent.click(within(panel()).getByRole("button", { name: "Use This" }));
    await waitFor(() => expect(saved("projects")[0].description).toBe("Second idea.\nWrote the tests."));
    expect(previewed).toBeNull();
  }, 60000);

  it("needs the project title before the AI", async () => {
    const initial = resume();
    initial.projects[0].title = "";
    await open("Projects", initial);
    press("AI Writing Assistant for bullet 1 of project 1");
    expect(toast.error).toHaveBeenCalledWith("Add the title of this project first.");
    expect(generateAIDescription).not.toHaveBeenCalled();
  }, 60000);

  it("Edit opens that project's form, without a description box or AI Writer", async () => {
    await open("Projects");
    press(`Edit ${LOG}`);
    await waitFor(() => expect(within(form()).getByDisplayValue("Log Book")).toBeInTheDocument(), { timeout: 10000 });
    expect(within(form()).queryByDisplayValue("Cargo Planner")).not.toBeInTheDocument();
    expect(within(form()).queryByText("Project description")).not.toBeInTheDocument();
    expect(within(form()).queryByRole("button", { name: "AI Writer" })).not.toBeInTheDocument();
  }, 60000);

  it("Edit opens the right project when an earlier one holds only a link", async () => {
    const initial = resume();
    initial.projects.unshift({ id: "p0", title: "", company: "", technologies: [], startDate: "", endDate: "", link: "https://example.com/old", description: "" });
    await open("Projects", initial);
    press(`Edit ${CARGO}`);
    await waitFor(() => expect(within(form()).getByDisplayValue("Cargo Planner")).toBeInTheDocument(), { timeout: 10000 });
    expect(within(form()).queryByDisplayValue("Log Book")).not.toBeInTheDocument();
  }, 60000);

  it("Add Project opens a blank form and keeps the saved projects", async () => {
    await open("Projects");
    press("Add Project");
    await waitFor(() => expect(form()?.querySelector("input")).toBeTruthy(), { timeout: 10000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 200)); });
    expect(within(form()).queryByDisplayValue("Cargo Planner")).not.toBeInTheDocument();
    expect(data.projects).toHaveLength(2);
  }, 60000);

  it("a form opened by Fix keeps the description box", async () => {
    await open("Projects", resume(), "Projects");
    await waitFor(() => expect(form()).toBeTruthy(), { timeout: 15000 });
    press("Cancel"); // the section's own list first, then its entry
    await waitFor(() => expect(screen.getByRole("list", { name: "Projects items" })).toBeInTheDocument());
    press(`Edit ${LOG}`);
    await waitFor(() => expect(within(form()).getByDisplayValue("Log Book")).toBeInTheDocument(), { timeout: 10000 });
    expect(within(form()).queryByText("Project description")).not.toBeInTheDocument(); // opened from the list now
  }, 60000);

  it("fills the description box when Fix is used on a form that is already open", async () => {
    const view = await open("Projects");
    press(`Edit ${LOG}`);
    await waitFor(() => expect(within(form()).getByDisplayValue("Log Book")).toBeInTheDocument(), { timeout: 10000 });
    expect(form().querySelector('[contenteditable="true"]')).toBeNull();
    view!.fix("Projects");
    await waitFor(() => expect(form().querySelector('[contenteditable="true"]')).toHaveTextContent("Kept the log."), { timeout: 10000 });
  }, 60000);

  it("shows the description box while the form Fix opened is open", async () => {
    await open("Projects", resume(), "Projects");
    await waitFor(() => expect(form()).toBeTruthy(), { timeout: 15000 });
    fireEvent.click(await within(form()).findByRole("button", { name: /Add project/i }, { timeout: 10000 }));
    expect(await within(form()).findByText("Project description")).toBeInTheDocument();
  }, 60000);
});

describe("the Internships list", () => {
  it("shows each internship with its bullet points and saves them as internships", async () => {
    await open("Internships");
    expect(within(screen.getByRole("list", { name: `Details of ${TRAINEE}` })).getAllByRole("listitem").map((item) => item.textContent))
      .toEqual(["Role: Trainee", "Location: Mumbai", "Dates: Jan 2018 – Jan 2019"]);
    expect(bullets(TRAINEE)).toEqual(["Stood watch.", "Checked ropes."]);
    expect(screen.getByRole("button", { name: "Add Internship" })).toBeInTheDocument();
    press(`Duplicate bullet 1 of ${TRAINEE}`);
    await waitFor(() => expect(saved("internships")[0].description).toBe("Stood watch.\nStood watch.\nChecked ropes."));
  }, 60000);

  it("remembers an unchecked bullet and deletes an internship after asking", async () => {
    await open("Internships");
    fireEvent.click(screen.getByRole("checkbox", { name: `Show bullet 1 of ${TRAINEE} on the resume` }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual([`bullet:internships:i1:${splitBullets("Stood watch.").items[0].token}`]);
    press(`Delete ${TRAINEE}`);
    expect(screen.getByRole("alertdialog", { name: "Delete internship?" })).toBeInTheDocument();
    confirm();
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("R1", "internships", "i1"));
  }, 60000);

  it("asks the AI about the role and the company", async () => {
    await open("Internships");
    press(`AI Writing Assistant for bullet 2 of ${TRAINEE}`);
    await waitFor(() => expect(radios()).toHaveLength(5));
    expect(request()[0]).toBe("experience");
    expect(request()[1]).toContain("Role: Trainee");
    expect(request()[1]).toContain("Company: Red Star");
    expect(request()[1]).toContain("Bullet point: Checked ropes.");
  }, 60000);

  it("Add Internship opens a blank form without a description box", async () => {
    await open("Internships");
    press("Add Internship");
    await waitFor(() => expect(form()?.querySelector("input")).toBeTruthy(), { timeout: 10000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 200)); });
    expect(within(form()).queryByDisplayValue("Red Star")).not.toBeInTheDocument();
    expect(form().querySelector('[contenteditable="true"]')).toBeNull();
    expect(data.internships).toHaveLength(1);
  }, 60000);
});
