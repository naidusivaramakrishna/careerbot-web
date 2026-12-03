/**
 * Work Experience in the editor: jobs and their bullet points with checkboxes and hover buttons, Add Bullet Point and
 * Add Work Experience (typing a bullet in its place), and the AI Writing Assistant of a bullet.
 * Real ResumeProvider, side panel, editor list and Work Experience form; the network and the AI answer are replaced.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
const ORDER = vi.hoisted(() => ["Personal Info", "Work Experience", "Education"]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { autoSaveResume, deleteResumeSectionItem, getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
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
  workExperience: [
    { id: "w1", company: "Blue Line", role: "Officer", location: "Pune", startDate: "2022-01", endDate: "", currentlyWorking: true, description: "Ran the deck.\nPlanned cargo." },
    { id: "w2", company: "Red Star", role: "Cadet", location: "Mumbai", startDate: "2018-01", endDate: "2019-01", currentlyWorking: false, description: "<ul><li>Kept the log.</li></ul>" },
  ],
  projects: [], skills: [], certifications: [], achievements: [], volunteering: [], references: [],
  internships: [], awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
});

const BLUE = "Officer at Blue Line";
const RED = "Cadet at Red Star";
let work: Array<{ id?: string; company: string; description: string }> = [];
let previewed: BulletPreview | null = null;
const Probe = () => {
  work = useResume().resumeData.workExperience as typeof work;
  previewed = useBulletPreview("R1");
  return null;
};
const row = (title: string) => screen.getByText(title, { selector: "span" });
const open = async (data = resume()) => {
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(data) as never);
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
  fireEvent.click(row("Work Experience"));
  await waitFor(() => expect(screen.getByRole("list", { name: "Work Experience items" })).toBeInTheDocument());
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const confirm = () => fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
const bullets = (job: string) => within(screen.getByRole("list", { name: `Bullet points of ${job}` })).getAllByRole("listitem").map((item) => item.querySelector("p")!.textContent);
const savedWork = () => (vi.mocked(updateResume).mock.calls.at(-1)![1] as { work_experience: Array<{ id: string; description: string }> }).work_experience;
const panel = () => screen.getByRole("region", { name: "AI Writing Assistant" });
const radios = () => within(panel()).getAllByRole("radio");
const prompt = () => vi.mocked(generateAIDescription).mock.calls.at(-1)![1] as string;

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
  vi.mocked(generateAIDescription).mockResolvedValue(["First idea.", "Second idea.", "Third idea.", "Fourth idea.", "Fifth idea."]);
});

describe("the Work Experience list", () => {
  it("shows each job with its details and bullet points, a checkbox and the buttons for each", async () => {
    await open();
    expect(within(screen.getByRole("list", { name: `Details of ${BLUE}` })).getAllByRole("listitem").map((item) => item.textContent))
      .toEqual(["Role: Officer", "Location: Pune", "Dates: Jan 2022 – Present"]);
    expect(bullets(BLUE)).toEqual(["Ran the deck.", "Planned cargo."]);
    expect(bullets(RED)).toEqual(["Kept the log."]);
    for (const name of [`Edit ${BLUE}`, `Duplicate ${BLUE}`, `Delete ${BLUE}`, `AI Writing Assistant for bullet 1 of ${BLUE}`, `Edit bullet 1 of ${BLUE}`, `Duplicate bullet 1 of ${BLUE}`, `Delete bullet 1 of ${BLUE}`, `Add Bullet Point to ${BLUE}`, "Add Work Experience"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: `AI Writing Assistant for ${BLUE}` })).not.toBeInTheDocument(); // no AI on a job
    expect(screen.getByLabelText(`Move bullet 2 of ${BLUE}`)).toBeInTheDocument();
    expect(screen.getByLabelText(`Move ${RED}`)).toBeInTheDocument();
  }, 60000);

  it("remembers an unchecked bullet and an unchecked job, without saving the resume", async () => {
    await open();
    fireEvent.click(screen.getByRole("checkbox", { name: `Show bullet 2 of ${BLUE} on the resume` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Show ${RED} on the resume` }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual([`bullet:workExperience:w1:${splitBullets("Planned cargo.").items[0].token}`, "entry:workExperience:w2"]);
    expect(screen.getByRole("checkbox", { name: `Show bullet 2 of ${BLUE} on the resume` })).not.toBeChecked();
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it("duplicates a bullet and saves the list", async () => {
    await open();
    press(`Duplicate bullet 1 of ${BLUE}`);
    expect(bullets(BLUE)).toEqual(["Ran the deck.", "Ran the deck.", "Planned cargo."]);
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    expect(savedWork().map((entry) => entry.description)).toEqual(["Ran the deck.\nRan the deck.\nPlanned cargo.", "<ul><li>Kept the log.</li></ul>"]);
  }, 60000);

  it("asks before deleting a bullet; Cancel keeps it", async () => {
    await open();
    press(`Delete bullet 1 of ${BLUE}`);
    expect(screen.getByRole("alertdialog", { name: "Delete bullet point?" })).toBeInTheDocument();
    press("Cancel");
    expect(bullets(BLUE)).toHaveLength(2);
    press(`Delete bullet 1 of ${BLUE}`);
    confirm();
    expect(bullets(BLUE)).toEqual(["Planned cargo."]);
    await waitFor(() => expect(savedWork()[0].description).toBe("Planned cargo."));
  }, 60000);

  it("duplicates a job with its own id, right after it", async () => {
    await open();
    press(`Duplicate ${BLUE}`);
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    const saved = savedWork();
    expect(saved).toHaveLength(3);
    expect(saved[1].description).toBe(saved[0].description);
    expect(saved[1].id).toBeTruthy();
    expect(saved[1].id).not.toBe("w1");
    expect(saved[2].id).toBe("w2");
  }, 60000);

  it("deletes a job on the server after asking", async () => {
    await open();
    press(`Delete ${RED}`);
    expect(screen.getByRole("alertdialog", { name: "Delete work experience?" })).toBeInTheDocument();
    expect(deleteResumeSectionItem).not.toHaveBeenCalled();
    confirm();
    await waitFor(() => expect(work.map((entry) => entry.id)).toEqual(["w1"]));
    expect(deleteResumeSectionItem).toHaveBeenCalledWith("R1", "work_experience", "w2");
  }, 60000);

  it("keeps a job the server would not delete", async () => {
    await open();
    vi.mocked(deleteResumeSectionItem).mockRejectedValueOnce(new Error("no"));
    press(`Delete ${RED}`);
    confirm();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to delete work experience. Please try again."));
    expect(work.map((entry) => entry.id)).toEqual(["w1", "w2"]);
  }, 60000);

  it("gives a job without an id one before saving, so it is not saved twice", async () => {
    const data = resume();
    delete (data.workExperience[1] as { id?: string }).id;
    await open(data);
    press(`Duplicate bullet 1 of ${BLUE}`);
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    const first = savedWork()[1].id;
    expect(first).toBeTruthy();
    press(`Duplicate bullet 1 of ${BLUE}`);
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(2));
    expect(savedWork()[1].id).toBe(first);
  }, 60000);

  it("does not drop the autosave still waiting for a form that was just closed", async () => {
    await open();
    fireEvent.click(row("Education"));
    press("Edit Pune University");
    const school = await screen.findByDisplayValue("Pune University", {}, { timeout: 10000 });
    fireEvent.change(school, { target: { value: "Mumbai University" } });
    press("Cancel");
    fireEvent.click(row("Work Experience"));
    press(`Duplicate bullet 1 of ${BLUE}`);
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    await waitFor(() => expect(JSON.stringify(vi.mocked(autoSaveResume).mock.calls)).toContain("Mumbai University"), { timeout: 10000 });
  }, 60000);

  it("puts the list back when a save is refused", async () => {
    await open();
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("no"));
    press(`Duplicate bullet 1 of ${BLUE}`);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The change could not be saved. Please try again."));
    expect(bullets(BLUE)).toEqual(["Ran the deck.", "Planned cargo."]);
  }, 60000);
});

describe("a bullet is typed in its place in the list", () => {
  const box = (name: string) => screen.getByRole("textbox", { name });
  const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
  const SECOND = `Text of bullet 2 of ${BLUE}`;

  it("a bullet's pencil turns it into a text box with its text; Save keeps what was typed", async () => {
    await open();
    press(`Edit bullet 2 of ${BLUE}`);
    expect(box(SECOND)).toHaveValue("Planned cargo.");
    expect(document.activeElement).toBe(box(SECOND));
    expect(document.querySelector(".inline-section-editor")).toBeNull();                   // no form opens
    expect(screen.queryByRole("button", { name: `Edit bullet 1 of ${BLUE}` })).not.toBeInTheDocument();
    type(SECOND, "Planned the\ncargo.");
    press("Save");
    expect(bullets(BLUE)).toEqual(["Ran the deck.", "Planned the cargo."]);
    await waitFor(() => expect(savedWork()[0].description).toBe("Ran the deck.\nPlanned the cargo."));
    expect(savedWork()[1].description).toBe("<ul><li>Kept the log.</li></ul>");
  }, 60000);

  it("Enter saves; Cancel and Escape leave the bullet as it was", async () => {
    await open();
    press(`Edit bullet 2 of ${BLUE}`);
    type(SECOND, "Dropped.");
    press("Cancel");
    press(`Edit bullet 2 of ${BLUE}`);
    type(SECOND, "Dropped too.");
    fireEvent.keyDown(box(SECOND), { key: "Escape" });
    expect(bullets(BLUE)).toEqual(["Ran the deck.", "Planned cargo."]);
    expect(updateResume).not.toHaveBeenCalled();
    press(`Edit bullet 2 of ${BLUE}`);
    type(SECOND, "Loaded cargo.");
    fireEvent.keyDown(box(SECOND), { key: "Enter" });
    await waitFor(() => expect(savedWork()[0].description).toBe("Ran the deck.\nLoaded cargo."));
  }, 60000);

  it("saves nothing for unchanged text, and cannot save an empty bullet", async () => {
    await open();
    press(`Edit bullet 1 of ${RED}`);
    press("Save");
    expect(updateResume).not.toHaveBeenCalled();
    press(`Edit bullet 1 of ${RED}`);
    type(`Text of bullet 1 of ${RED}`, "   ");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  }, 60000);

  it("Add Bullet Point opens an empty box under that job; the bullet is added when saved", async () => {
    await open();
    press(`Add Bullet Point to ${RED}`);
    expect(box(`New bullet point of ${RED}`)).toHaveValue("");
    expect(work[1].description).toBe("<ul><li>Kept the log.</li></ul>");
    type(`New bullet point of ${RED}`, "Stood watch.");
    press("Save");
    expect(bullets(RED)).toEqual(["Kept the log.", "Stood watch."]);
    await waitFor(() => expect(savedWork()[1].description).toBe("<ul><li>Kept the log.</li><li>Stood watch.</li></ul>"));
    expect(screen.getByRole("button", { name: `Add Bullet Point to ${RED}` })).toBeInTheDocument();
  }, 60000);

  it("the builder's form has no description box and no AI Writer", async () => {
    await open();
    press(`Edit ${RED}`);
    const form = () => document.querySelector<HTMLElement>(".inline-section-editor")!;
    await waitFor(() => expect(within(form()).getByDisplayValue("Red Star")).toBeInTheDocument(), { timeout: 10000 });
    expect(within(form()).queryByText(/Work description at/)).not.toBeInTheDocument();
    expect(within(form()).queryByRole("button", { name: "AI Writer" })).not.toBeInTheDocument();
    expect(form().querySelector('[contenteditable="true"]')).toBeNull();
  }, 60000);

  it("Add Work Experience opens a blank form and keeps the saved jobs", async () => {
    await open();
    press("Add Work Experience");
    await waitFor(() => expect(document.querySelector(".inline-section-editor input")).not.toBeNull(), { timeout: 10000 });
    const form = document.querySelector<HTMLElement>(".inline-section-editor")!;
    expect(within(form).queryByDisplayValue("Blue Line")).not.toBeInTheDocument();
    expect(work).toHaveLength(2);
  }, 60000);

  it("an unchecked bullet offers only Delete; rewriting another keeps it unchecked", async () => {
    await open();
    fireEvent.click(screen.getByRole("checkbox", { name: `Show bullet 2 of ${BLUE} on the resume` }));
    await waitFor(() => expect(screen.getByRole("button", { name: `Edit bullet 2 of ${BLUE}` })).toBeDisabled());
    expect(screen.getByRole("button", { name: `Delete bullet 2 of ${BLUE}` })).toBeEnabled();
    const unchecked = peekHiddenContent(EMAIL, "R1");
    press(`Edit bullet 1 of ${BLUE}`);
    type(`Text of bullet 1 of ${BLUE}`, "Planned the cargo.");
    press("Save");
    await waitFor(() => expect(screen.getByText("Planned the cargo.")).toBeInTheDocument());
    expect(peekHiddenContent(EMAIL, "R1")).toEqual(unchecked);
  }, 60000);
});

describe("the AI Writing Assistant of a bullet", () => {
  const start = async () => {
    await open();
    press(`AI Writing Assistant for bullet 1 of ${BLUE}`);
    await waitFor(() => expect(radios()).toHaveLength(5));
  };

  it("opens under the bullet with every suggestion of the AI, the first chosen, and only Work Experience", async () => {
    await start();
    expect(screen.queryByText("Education", { selector: "span" })).not.toBeInTheDocument();
    expect(within(panel()).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Quick Suggestions", "Improve Content", "Highlight Achievements", "Custom Instructions"]);
    expect(radios()[0]).toBeChecked();
    expect(within(panel()).getByText("Fifth idea.")).toBeInTheDocument();
    expect(generateAIDescription).toHaveBeenCalledTimes(1);
    expect(vi.mocked(generateAIDescription).mock.calls[0][0]).toBe("experience");
    expect(prompt()).toContain("Role: Officer");
    expect(prompt()).toContain("Company: Blue Line");
    expect(prompt()).toContain("Bullet point: Ran the deck.");
  }, 60000);

  it("asks once per tab, Custom only when told, and Regenerate asks again", async () => {
    await start();
    fireEvent.click(within(panel()).getByRole("tab", { name: "Improve Content" }));
    await waitFor(() => expect(generateAIDescription).toHaveBeenCalledTimes(2));
    expect(prompt()).toContain("clearer");
    fireEvent.click(within(panel()).getByRole("tab", { name: "Quick Suggestions" }));
    await waitFor(() => expect(radios()).toHaveLength(5));
    expect(generateAIDescription).toHaveBeenCalledTimes(2);

    fireEvent.click(within(panel()).getByRole("tab", { name: "Custom Instructions" }));
    const generate = within(panel()).getByRole("button", { name: "Generate Suggestions" });
    expect(generate).toBeDisabled();
    expect(generateAIDescription).toHaveBeenCalledTimes(2);
    const box = within(panel()).getByPlaceholderText("Describe how you want to improve this bullet point...");
    fireEvent.change(box, { target: { value: "mention teamwork" } });
    fireEvent.click(generate);
    await waitFor(() => expect(radios()).toHaveLength(5));
    expect(prompt()).toContain("mention teamwork");
    expect(box).toHaveValue("mention teamwork");
    fireEvent.click(within(panel()).getByRole("button", { name: "Regenerate" }));
    await waitFor(() => expect(generateAIDescription).toHaveBeenCalledTimes(4));
  }, 60000);

  it("shows the chosen suggestion in the preview without saving; Cancel ends it", async () => {
    await start();
    await waitFor(() => expect(previewed?.text).toBe("First idea."));
    fireEvent.click(radios()[2]);
    await waitFor(() => expect(previewed?.text).toBe("Third idea."));
    expect(previewed).toMatchObject({ entryId: "w1", list: "workExperience" });
    fireEvent.click(within(panel()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(previewed).toBeNull());
    expect(work[0].description).toBe("Ran the deck.\nPlanned cargo.");
    expect(updateResume).not.toHaveBeenCalled();
    expect(row("Education")).toBeInTheDocument();
  }, 60000);

  it("Use This replaces only that bullet and saves", async () => {
    await start();
    fireEvent.click(radios()[1]);
    fireEvent.click(within(panel()).getByRole("button", { name: "Use This" }));
    await waitFor(() => expect(savedWork()[0].description).toBe("Second idea.\nPlanned cargo."));
    expect(savedWork()[1].description).toBe("<ul><li>Kept the log.</li></ul>");
    expect(screen.queryByRole("region", { name: "AI Writing Assistant" })).not.toBeInTheDocument();
    expect(previewed).toBeNull();
  }, 60000);

  it("the X closes it", async () => {
    await start();
    press("Close AI Writing Assistant");
    expect(screen.queryByRole("region", { name: "AI Writing Assistant" })).not.toBeInTheDocument();
  }, 60000);

  it("needs the company and the role first", async () => {
    const data = resume();
    data.workExperience[0].company = "";
    await open(data);
    press("AI Writing Assistant for bullet 1 of Officer");
    expect(toast.error).toHaveBeenCalledWith("Add the company and the role of this job first.");
    expect(generateAIDescription).not.toHaveBeenCalled();
  }, 60000);
});
