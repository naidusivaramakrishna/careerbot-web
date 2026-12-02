/**
 * Professional Summary in the editor: the summary text with a checkbox and its own buttons (AI Writer, Edit,
 * Duplicate, Delete); the AI Writer panel with the AI service's suggestions to choose from; one section open at a time.
 * Real ResumeProvider, side panel, editor list and summary form; the network and the AI answer are replaced.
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
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/modules/candidate-features/resume-core/suggestionGenerationApi", () => ({ generateAIDescription: vi.fn() }));
const ORDER = vi.hoisted(() => ["Personal Info", "Professional Summary", "Skills", "Work Experience", "Education"]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { generateAIDescription } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import { toast } from "sonner";
import { peekHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { useSummaryPreview } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryPreviewStore";

const EMAIL = "ada@example.com";
const SUMMARY = "Builds analytical engines and writes the first programs for them.";
const resume = (targetRole = "Engineer") => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: SUMMARY, targetRole },
  education: [{ id: "e1", school: "Pune University", degree: "BSc" }],
  workExperience: [], projects: [], skills: [], certifications: [], achievements: [], volunteering: [], references: [],
  internships: [], awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
});

let summaryNow = "";
let openId: string | undefined;
let previewed: string | null = null; // what the preview shows in the summary's place
let savedVersion = 0; // moves when a save lands: the editor's ticks then count the data as saved
const Probe = () => {
  savedVersion = useResume().resumeSavedVersion;
  summaryNow = useResume().resumeData.professionalSummary.summary;
  openId = useResume().resumeData.resume_id;
  previewed = useSummaryPreview("R1");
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
  fireEvent.click(row("Professional Summary"));
  await waitFor(() => expect(screen.getByRole("list", { name: "Professional Summary items" })).toBeInTheDocument());
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
/** The Summary row opened on a resume that has no summary text: there may be no item list at all. */
const openEmpty = async (targetRole = "Engineer", summary = "") => {
  const data = resume(targetRole);
  data.professionalSummary.summary = summary;
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(data) as never);
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
  fireEvent.click(row("Professional Summary"));
};
/** Every save from now on waits until the test answers it. */
const holdSaves = () => {
  const held: Array<{ summary: string; accept: () => Promise<void>; refuse: () => Promise<void> }> = [];
  vi.mocked(updateResume).mockImplementation((_id, body) => new Promise((done, fail) => {
    held.push({
      summary: (body as unknown as { professional_summary: { summary: string } }).professional_summary.summary,
      accept: () => act(async () => { done({} as never); }),
      refuse: () => act(async () => { fail(new Error("no")); }),
    });
  }));
  return held;
};
const panel = () => screen.getByRole("region", { name: "AI Writer" });
const tailor = async () => {
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByText("Fresher"));
  fireEvent.click(within(dialog).getByRole("button", { name: /generate/i }));
};

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
  vi.mocked(generateAIDescription).mockResolvedValue(["First suggestion.", "Second suggestion.", "Third suggestion.", "Fourth suggestion.", "Fifth suggestion."]);
  vi.mocked(updateResume).mockImplementation(async () => ({}) as never);
});

describe("the summary in the editor", () => {
  it("shows the whole text with a checkbox and four buttons, and Personal Info closes", async () => {
    await open();
    expect(screen.queryByRole("list", { name: "Personal details" })).not.toBeInTheDocument();
    expect(screen.getByText(SUMMARY)).toBeInTheDocument();
    for (const name of ["AI Writer", "Edit Summary", "Duplicate Summary", "Delete Summary"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Edit Target Role" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Show Summary on the resume" }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual(["summary"]);
  }, 60000);

  it("Edit opens the summary form with the cursor in the text", async () => {
    await open();
    press("Edit Summary");
    await waitFor(() => expect(document.activeElement?.getAttribute("contenteditable")).toBe("true"), { timeout: 10000 });
  }, 60000);

  it("the form has Target Role, the text box, Cancel and Save: no AI Writer and no formatting buttons", async () => {
    await open();
    press("Edit Summary");
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    const form = within(box.closest(".inline-section-editor") as HTMLElement);
    expect(form.getByPlaceholderText("e.g., Frontend Developer, Data Analyst")).toHaveValue("Engineer");
    expect(form.getAllByRole("button").map((button) => button.textContent)).toEqual(["Cancel", "Save"]);
    expect(form.queryByTitle(/Bold|Italic|Underline|List|Undo|Redo|Spellcheck/)).not.toBeInTheDocument();
    expect(box.textContent).toBe(SUMMARY);
  }, 60000);

  it("formatting saved earlier is still in the text box", async () => {
    const data = resume();
    data.professionalSummary.summary = "<ul><li><b>Builds</b> engines.</li></ul>";
    await open(data);
    press("Edit Summary");
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    await waitFor(() => expect(box.querySelector("ul li b")?.textContent).toBe("Builds"));
  }, 60000);

  it("Duplicate adds a copy under the text, saves it and shows both on their own lines", async () => {
    await open();
    press("Duplicate Summary");
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(vi.mocked(updateResume).mock.calls[0][1])).toContain(`<p>${SUMMARY}</p><p>${SUMMARY}</p>`);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Summary duplicated."));
    const text = within(screen.getByRole("list", { name: "Professional Summary items" })).getByText((_, node) =>
      node?.textContent === `${SUMMARY}\n${SUMMARY}` && node.tagName === "SPAN");
    expect(text).toHaveClass("whitespace-pre-line");
  }, 60000);

  it("Duplicate puts the text back when the save is refused", async () => {
    await open();
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("no"));
    press("Duplicate Summary");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The summary could not be duplicated. Please try again."));
    expect(screen.getByText(SUMMARY)).toBeInTheDocument();
  }, 60000);

  it("does not duplicate a summary that would be longer than allowed", async () => {
    const data = resume();
    data.professionalSummary.summary = "a".repeat(1200);
    await open(data);
    press("Duplicate Summary");
    expect(toast.error).toHaveBeenCalledWith("The summary is too long to duplicate: it can have at most 2000 characters.");
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it("Delete asks first; Cancel keeps the summary", async () => {
    await open();
    press("Delete Summary");
    expect(screen.getByRole("alertdialog", { name: "Delete summary?" })).toBeInTheDocument();
    press("Cancel");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(summaryNow).toBe(SUMMARY);
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it("Delete saves an empty summary and keeps the target role", async () => {
    await open();
    press("Delete Summary");
    press("Delete");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Summary deleted."));
    const [id, payload] = vi.mocked(updateResume).mock.calls.at(-1)!;
    expect(id).toBe("R1");
    expect(JSON.stringify(payload)).toContain('"summary":""');
    expect(JSON.stringify(payload)).toContain('"targetRole":"Engineer"');
    expect(summaryNow).toBe("");
    expect(screen.queryByRole("button", { name: "Delete Summary" })).not.toBeInTheDocument();
  }, 60000);

  it("a delete the server refuses puts the summary back", async () => {
    await open();
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("no"));
    press("Delete Summary");
    press("Delete");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The summary could not be deleted. Please try again."));
    expect(summaryNow).toBe(SUMMARY);
  }, 60000);
});

describe("saves of the summary made one after another", () => {
  const DOUBLED = `<p>${SUMMARY}</p><p>${SUMMARY}</p>`;
  const duplicateThenDelete = async () => {
    await open();
    const held = holdSaves();
    press("Duplicate Summary");
    press("Delete Summary");
    press("Delete");
    await waitFor(() => expect(held.length).toBeGreaterThan(0));
    return held;
  };

  it("a delete waits for the duplicate before it, and a refused delete goes back to the duplicated text", async () => {
    const held = await duplicateThenDelete();
    expect(held).toHaveLength(1);
    await held[0].accept();
    await waitFor(() => expect(held).toHaveLength(2));
    expect(held[1].summary).toBe("");
    await held[1].refuse();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The summary could not be deleted. Please try again."));
    expect(summaryNow).toBe(DOUBLED); // what the server holds
  }, 60000);

  it("when both are refused, shows the summary the server still holds", async () => {
    const held = await duplicateThenDelete();
    await held[0].refuse();
    await waitFor(() => expect(held).toHaveLength(2));
    expect(summaryNow).toBe(""); // the delete is still on its way
    await held[1].refuse();
    await waitFor(() => expect(summaryNow).toBe(SUMMARY));
  }, 60000);

  it("a refused duplicate leaves a later delete alone", async () => {
    const held = await duplicateThenDelete();
    await held[0].refuse();
    await waitFor(() => expect(held).toHaveLength(2));
    await held[1].accept();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Summary deleted."));
    expect(summaryNow).toBe("");
  }, 60000);

  it("a refused save keeps text typed in the form since", async () => {
    await open();
    const held = holdSaves();
    press("Duplicate Summary");
    await waitFor(() => expect(held).toHaveLength(1));
    press("Edit Summary");
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    await waitFor(() => expect(box.textContent).toContain(SUMMARY));
    box.innerHTML = "Typed after the duplicate.";
    fireEvent.input(box);
    await waitFor(() => expect(summaryNow).toBe("Typed after the duplicate."));
    await held[0].refuse();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The summary could not be duplicated. Please try again."));
    expect(summaryNow).toBe("Typed after the duplicate.");
  }, 60000);

  it("a delete still waiting does not send an empty summary over text typed since", async () => {
    const held = await duplicateThenDelete();
    press("Edit Target Role"); // the delete emptied the summary: its own row is gone
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    box.innerHTML = "Typed while the delete waited.";
    fireEvent.input(box);
    await waitFor(() => expect(summaryNow).toBe("Typed while the delete waited."));
    await held[0].accept();
    await waitFor(() => expect(held.length).toBeGreaterThan(1));
    expect(held[1].summary).toBe("Typed while the delete waited.");
    await held[1].refuse();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(summaryNow).toBe("Typed while the delete waited.");
  }, 60000);

  it("a Save from the form waits for a duplicate still on its way, so the older duplicate cannot land over it", async () => {
    await open();
    const held = holdSaves();
    press("Duplicate Summary");
    await waitFor(() => expect(held).toHaveLength(1));
    press("Edit Summary");
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    await waitFor(() => expect(box.textContent).toContain(SUMMARY));
    box.innerHTML = "Saved from the form.";
    fireEvent.input(box);
    await waitFor(() => expect(summaryNow).toBe("Saved from the form."));
    press("Save");
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(held).toHaveLength(1); // the form's save waits for the duplicate's answer
    await held[0].accept();
    await waitFor(() => expect(held).toHaveLength(2));
    expect(held[1].summary).toContain("Saved from the form.");
    await held[1].accept();
    await waitFor(() => expect(summaryNow).toContain("Saved from the form."));
  }, 60000);

  it("a delete still waiting when another resume is opened sends that resume's text to neither, and changes it not", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume()), id }) as never);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    fireEvent.click(row("Professional Summary"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Professional Summary items" })).toBeInTheDocument());
    const held = holdSaves();
    press("Duplicate Summary");
    press("Delete Summary");
    press("Delete");
    await waitFor(() => expect(held).toHaveLength(1));
    view.rerender(tree("R2"));
    await waitFor(() => expect(openId).toBe("R2"));
    await waitFor(() => expect(summaryNow).toBe(SUMMARY));
    await held[0].accept();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The summary was not changed: another resume was opened."));
    expect(held).toHaveLength(1); // the delete was not sent with R2's text
    expect(summaryNow).toBe(SUMMARY); // and R2's summary is as it loaded
  }, 60000);

  it("a form Save still waiting when another resume is opened sends nothing", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume()), id }) as never);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    fireEvent.click(row("Professional Summary"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Professional Summary items" })).toBeInTheDocument());
    const held = holdSaves();
    press("Duplicate Summary");
    await waitFor(() => expect(held).toHaveLength(1));
    press("Edit Summary");
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    await waitFor(() => expect(box.textContent).toContain(SUMMARY));
    box.innerHTML = "Typed for R1.";
    fireEvent.input(box);
    await waitFor(() => expect(summaryNow).toBe("Typed for R1."));
    press("Save");
    view.rerender(tree("R2"));
    await waitFor(() => expect(openId).toBe("R2"));
    await held[0].accept();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The section was not saved: another resume was opened."));
    expect(held).toHaveLength(1);
  }, 60000);

  it("on the real page (the editor unmounts while the next resume loads) a delete still waiting is not sent, and the opened resume's next save is its own", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({
      ...structuredClone(resume()), id, professionalSummary: { summary: id === "R1" ? SUMMARY : "R2's own summary.", targetRole: "Engineer" },
    }) as never);
    // The builder page shows only its spinner while a resume loads
    const Page = ({ id }: { id: string }) => (useResume().isLoadingResume ? <p>Loading resume data...</p> : <ResumeSide resumeId={id} builderLayout />);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <Page id={id} />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    fireEvent.click(row("Professional Summary"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Professional Summary items" })).toBeInTheDocument());
    const held = holdSaves();
    press("Duplicate Summary");
    press("Delete Summary");
    press("Delete");
    await waitFor(() => expect(held).toHaveLength(1));
    view.rerender(tree("R2"));
    await waitFor(() => expect(screen.getByText("Loading resume data...")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    expect(openId).toBe("R2");
    const version = savedVersion;
    await held[0].accept(); // R1's Duplicate lands
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The summary was not changed: another resume was opened."));
    expect(held).toHaveLength(1); // R1's delete was not sent
    expect(summaryNow).toBe("R2's own summary.");
    expect(savedVersion).toBe(version); // and R2's data is not taken as saved
    // The next save is R2's: its own text, to R2
    fireEvent.click(row("Professional Summary"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Professional Summary items" })).toBeInTheDocument());
    press("Duplicate Summary");
    await waitFor(() => expect(held).toHaveLength(2));
    expect(vi.mocked(updateResume).mock.calls[1][0]).toBe("R2");
    expect(held[1].summary).toContain("R2's own summary.");
    expect(held[1].summary).not.toContain(SUMMARY);
  }, 60000);

  it("a Save from the form with no list change on its way is sent at once (control)", async () => {
    await open();
    const held = holdSaves();
    press("Edit Summary");
    const box = await screen.findByRole("textbox", { name: "Professional Summary" });
    await waitFor(() => expect(box.textContent).toContain(SUMMARY));
    box.innerHTML = "Saved from the form.";
    fireEvent.input(box);
    await waitFor(() => expect(summaryNow).toBe("Saved from the form."));
    press("Save");
    await waitFor(() => expect(held).toHaveLength(1));
    expect(held[0].summary).toContain("Saved from the form.");
    await held[0].accept();
  }, 60000);
});

describe("the AI Writer of an empty summary", () => {
  const writer = () => screen.getByRole("button", { name: "AI Writer" });

  it.each([
    ["no target role", "", ""],
    ["a target role", "Engineer", ""],
    ["only empty markup", "Engineer", "<p><br></p>"],
  ])("is offered with %s", async (_case, role, summary) => {
    await openEmpty(role, summary);
    await waitFor(() => expect(writer()).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: "AI Writer" })).toHaveLength(1);
  }, 60000);

  it("without a target role asks for one and opens the form there", async () => {
    await openEmpty("");
    await waitFor(() => expect(writer()).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Add Summary" })).toBeInTheDocument();
    fireEvent.click(writer());
    expect(within(panel()).getByText(/Please enter a target role/)).toBeInTheDocument();
    fireEvent.click(within(panel()).getByRole("button", { name: "Add Target Role" }));
    await waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT"), { timeout: 10000 });
  }, 60000);

  it("with a target role writes the first summary", async () => {
    await openEmpty();
    await waitFor(() => expect(writer()).toBeInTheDocument());
    fireEvent.click(writer());
    expect(screen.queryByRole("button", { name: "AI Writer" })).not.toBeInTheDocument(); // the panel is open
    expect(screen.queryByText("Education", { selector: "span" })).not.toBeInTheDocument();
    await tailor();
    await waitFor(() => expect(within(panel()).getAllByRole("radio")).toHaveLength(5));
    fireEvent.click(within(panel()).getByRole("button", { name: "Use This" }));
    await waitFor(() => expect(summaryNow).toContain("First suggestion."), { timeout: 10000 });
  }, 60000);

  it("is offered again after Delete Summary", async () => {
    await open();
    press("Delete Summary");
    press("Delete");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Summary deleted."));
    fireEvent.click(writer());
    expect(panel()).toBeInTheDocument();
  }, 60000);

  it("Cancel closes the panel and offers it again", async () => {
    await openEmpty("");
    await waitFor(() => expect(writer()).toBeInTheDocument());
    fireEvent.click(writer());
    fireEvent.click(within(panel()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("region", { name: "AI Writer" })).not.toBeInTheDocument();
    expect(writer()).toBeInTheDocument();
    expect(row("Education")).toBeInTheDocument();
  }, 60000);
});

describe("the summary's AI Writer", () => {
  it("asks for the experience, then shows every suggestion the AI returned with the first chosen, and only the Summary", async () => {
    await open();
    press("AI Writer");
    expect(screen.queryByText("Education", { selector: "span" })).not.toBeInTheDocument();
    await tailor();
    await waitFor(() => expect(within(panel()).getAllByRole("radio")).toHaveLength(5));
    expect(within(panel()).getByText("AI Writer — choose a summary suggestion")).toBeInTheDocument();
    expect(within(panel()).getAllByRole("radio")[0]).toBeChecked();
    for (const text of ["First", "Second", "Third", "Fourth", "Fifth"]) {
      expect(within(panel()).getByText(`${text} suggestion.`)).toBeInTheDocument(); // the AI's own text, none added
    }
    expect(vi.mocked(generateAIDescription).mock.calls[0][0]).toBe("summary");
  }, 60000);

  it("Regenerate asks again; Cancel closes the panel and brings the other sections back", async () => {
    await open();
    press("AI Writer");
    await tailor();
    await waitFor(() => expect(within(panel()).getAllByRole("radio")).toHaveLength(5));
    vi.mocked(generateAIDescription).mockResolvedValueOnce(["Another one."]);
    fireEvent.click(within(panel()).getByRole("button", { name: "Regenerate" }));
    await waitFor(() => expect(within(panel()).getByText("Another one.")).toBeInTheDocument());
    expect(generateAIDescription).toHaveBeenCalledTimes(2);
    fireEvent.click(within(panel()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("region", { name: "AI Writer" })).not.toBeInTheDocument();
    expect(row("Education")).toBeInTheDocument();
    expect(summaryNow).toBe(SUMMARY);
  }, 60000);

  it("Use This puts the chosen suggestion into the summary form", async () => {
    await open();
    press("AI Writer");
    await tailor();
    await waitFor(() => expect(within(panel()).getAllByRole("radio")).toHaveLength(5));
    fireEvent.click(within(panel()).getAllByRole("radio")[1]);
    fireEvent.click(within(panel()).getByRole("button", { name: "Use This" }));
    await waitFor(() => expect(summaryNow).toContain("Second suggestion."), { timeout: 10000 });
    expect(document.querySelector('.inline-section-editor [contenteditable="true"]')!.textContent).toContain("Second suggestion.");
  }, 60000);

  it("the chosen suggestion shows in the preview at once, without changing or saving the resume", async () => {
    await open();
    press("AI Writer");
    expect(previewed).toBeNull();
    await tailor();
    await waitFor(() => expect(previewed).toBe("First suggestion.")); // the first is chosen to begin with
    fireEvent.click(within(panel()).getAllByRole("radio")[2]);
    await waitFor(() => expect(previewed).toBe("Third suggestion."));
    expect(summaryNow).toBe(SUMMARY);
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it.each(["Cancel", "Use This"])("%s ends the preview of a suggestion", async (button) => {
    await open();
    press("AI Writer");
    await tailor();
    await waitFor(() => expect(previewed).toBe("First suggestion."));
    fireEvent.click(within(panel()).getByRole("button", { name: button }));
    await waitFor(() => expect(previewed).toBeNull());
  }, 60000);

  it("closing the Summary row ends the preview too", async () => {
    await open();
    press("AI Writer");
    await tailor();
    await waitFor(() => expect(previewed).toBe("First suggestion."));
    fireEvent.click(row("Professional Summary"));
    await waitFor(() => expect(previewed).toBeNull());
    expect(summaryNow).toBe(SUMMARY);
  }, 60000);

  it("without a target role it asks for one and opens the form there", async () => {
    await open(resume(""));
    press("AI Writer");
    expect(within(panel()).getByText(/Please enter a target role/)).toBeInTheDocument();
    expect(generateAIDescription).not.toHaveBeenCalled();
    fireEvent.click(within(panel()).getByRole("button", { name: "Add Target Role" }));
    await waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT"), { timeout: 10000 });
  }, 60000);
});
