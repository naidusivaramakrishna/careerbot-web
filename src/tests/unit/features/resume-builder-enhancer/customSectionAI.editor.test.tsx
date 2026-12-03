/**
 * The list of a user's own section: one row per item of a list or long text, each with its checkbox, edit, duplicate,
 * delete and grip, "Add Item", and the AI Writing Assistant on a description's items. Other fields keep their checkbox
 * and pencil. Real ResumeProvider, side panel and editor list; the network and the AI answer are replaced.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { DropResult } from "@hello-pangea/dnd";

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
// The real drag and drop; the test also keeps the editor's drop handler, to drop an item
const drop = vi.hoisted(() => ({ end: undefined as undefined | ((result: unknown) => void) }));
vi.mock("@hello-pangea/dnd", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@hello-pangea/dnd")>();
  const { createElement } = await import("react");
  return {
    ...actual,
    DragDropContext: (props: Parameters<typeof actual.DragDropContext>[0]) => {
      drop.end = props.onDragEnd as never;
      return createElement(actual.DragDropContext, props);
    },
  };
});
const ORDER = vi.hoisted(() => ["Personal Info", "Core Strengths", "Education"]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { generateAIDescription } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import { toast } from "sonner";
import { useFieldPreview, withPreviewedField, type FieldPreview } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryPreviewStore";
import { peekHiddenContent, setContentHidden, useHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { withoutHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { pointKey, pointsOf } from "@/modules/candidate-features/resume-builder/creation/_utils/customSectionItems";
import { peekAddedSections, peekSectionOrder } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "ada@example.com";
const SECTION = "Core Strengths";
// The list field of a created resume: no id
const STRENGTHS = ["Problem Solving", "Team Leadership", "Strategic Thinking", "Cross-functional Collaboration", "Adaptability"];
const LIST = [{ fieldName: "Strengths", fieldType: "list", value: STRENGTHS }];
const MIXED = [
  { fieldName: "Description", fieldType: "textarea", value: "Strong analytical thinker.\nCalm under pressure." },
  { fieldName: "Notes", fieldType: "textarea", value: "Writes things down." },
  { fieldName: "Style", fieldType: "text", value: "Calm" },
  { fieldName: "Strengths", fieldType: "list", value: ["Focus"] },
];
const resume = (fields: Array<Record<string, unknown>>) => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "Engineer.", targetRole: "Engineer" },
  education: [{ id: "e1", school: "Pune University", degree: "BSc" }],
  workExperience: [], projects: [], skills: [], certifications: [], achievements: [], volunteering: [], references: [],
  internships: [], awards: [], hobbies: [], interests: [], languages: [], publications: [],
  customSections: [{ id: "c1", sectionName: SECTION, fields: structuredClone(fields) }],
});

type Field = { id: string; fieldName: string; value: unknown };
let fields: Field[] = [];
let printed: Field[] = [];
let previewed: FieldPreview | null = null;
let openResume: { id?: string; sections: string[] } = { sections: [] };
const Probe = () => {
  const data = useResume().resumeData;
  openResume = { id: data.resume_id, sections: (data.customSections ?? []).map((section) => section.sectionName) };
  const hidden = useHiddenContent(EMAIL, "R1");
  fields = (data.customSections?.[0]?.fields ?? []) as Field[];
  printed = (withoutHiddenContent(data, hidden).customSections?.[0]?.fields ?? []) as Field[];
  previewed = useFieldPreview("R1");
  return null;
};
const row = (title: string) => screen.getByText(title, { selector: "span" });
const list = () => screen.getByRole("list", { name: `${SECTION} items` });
const open = async (data: ReturnType<typeof resume> = resume(LIST)) => {
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(data) as never);
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
  await waitFor(() => expect(row(SECTION)).toBeInTheDocument());
  fireEvent.click(row(SECTION));
  await waitFor(() => expect(list()).toBeInTheDocument());
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const boxes = () => within(list()).getAllByRole("checkbox") as HTMLInputElement[];
const ticks = () => boxes().map((box) => box.checked);
const box = (name: string) => screen.getByRole("checkbox", { name: `Show ${name} on the resume` });
const typeIn = (label: string, text: string) => {
  const field = screen.getByRole("textbox", { name: label });
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key: "Enter" });
};
const sent = () => (vi.mocked(updateResume).mock.calls.at(-1)![1] as { customSections: Array<{ fields: Field[] }> }).customSections[0].fields;
const saved = (times = 1) => waitFor(() => expect(updateResume).toHaveBeenCalledTimes(times));

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
  vi.mocked(generateAIDescription).mockResolvedValue(["First idea.", "Second idea.", "Third idea.", "Fourth idea."]);
});

describe("a list field: one row per item", () => {
  it("lists each item with its checkbox, edit, duplicate, delete and grip; no AI", async () => {
    await open();
    expect(boxes().map((b) => b.getAttribute("aria-label"))).toEqual(
      STRENGTHS.map((_, at) => `Show item ${at + 1} of ${SECTION} on the resume`));
    for (const value of STRENGTHS) expect(within(list()).getByText(value)).toBeInTheDocument();
    for (const action of ["Edit", "Duplicate", "Delete", "Move"]) {
      expect(screen.getAllByLabelText(new RegExp(`^${action} item \\d of ${SECTION}$`))).toHaveLength(5);
    }
    expect(screen.queryByRole("button", { name: /AI Writing Assistant/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Item" })).toBeInTheDocument();
  }, 90000);

  it("an unchecked item is left out of the preview, and only it; nothing is saved", async () => {
    await open();
    fireEvent.click(box(`item 2 of ${SECTION}`));
    await waitFor(() => expect(ticks()).toEqual([true, false, true, true, true]));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual([pointKey(SECTION, "name:Strengths", pointsOf(STRENGTHS)[1].token)]);
    await waitFor(() => expect(printed[0].value).toEqual(STRENGTHS.filter((value) => value !== "Team Leadership")));
    expect(fields[0].value).toEqual(STRENGTHS);
    expect(updateResume).not.toHaveBeenCalled();
    fireEvent.click(box(`item 2 of ${SECTION}`));
    await waitFor(() => expect(peekHiddenContent(EMAIL, "R1")).toEqual([]));
  }, 90000);

  it("adds a typed item as a new checked row and saves the list", async () => {
    await open();
    press("Add Item");
    typeIn("New item of Strengths", "Fast learner");
    await saved();
    expect(sent()[0].value).toEqual([...STRENGTHS, "Fast learner"]);
    await waitFor(() => expect(box(`item 6 of ${SECTION}`)).toBeChecked());
    expect(screen.getByRole("button", { name: `Delete item 6 of ${SECTION}` })).toBeInTheDocument();
  }, 90000);

  it("edits an item in its place; the box of another unchecked item stays unchecked", async () => {
    await open();
    fireEvent.click(box(`item 2 of ${SECTION}`));
    press(`Edit item 1 of ${SECTION}`);
    typeIn(`Text of item 1 of ${SECTION}`, "Solving hard problems");
    await saved();
    expect(sent()[0].value).toEqual(["Solving hard problems", ...STRENGTHS.slice(1)]);
    await waitFor(() => expect(ticks()).toEqual([true, false, true, true, true]));
  }, 90000);

  it("duplicates an item below it, checked like the item, and keeps the other boxes", async () => {
    await open();
    fireEvent.click(box(`item 3 of ${SECTION}`));
    press(`Duplicate item 2 of ${SECTION}`);
    await saved();
    expect(sent()[0].value).toEqual(["Problem Solving", "Team Leadership", "Team Leadership", ...STRENGTHS.slice(2)]);
    await waitFor(() => expect(ticks()).toEqual([true, true, true, false, true, true]));
  }, 90000);

  it("greys Edit and Duplicate of an unchecked item; Delete stays", async () => {
    await open();
    fireEvent.click(box(`item 1 of ${SECTION}`));
    await waitFor(() => expect(screen.getByRole("button", { name: `Edit item 1 of ${SECTION}` })).toBeDisabled());
    expect(screen.getByRole("button", { name: `Duplicate item 1 of ${SECTION}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: `Delete item 1 of ${SECTION}` })).toBeEnabled();
  }, 90000);

  it("deletes an item after asking; the boxes of the others do not move", async () => {
    await open();
    fireEvent.click(box(`item 1 of ${SECTION}`));
    fireEvent.click(box(`item 3 of ${SECTION}`));
    press(`Delete item 1 of ${SECTION}`);
    expect(updateResume).not.toHaveBeenCalled();
    press("Delete");
    await saved();
    expect(sent()[0].value).toEqual(STRENGTHS.slice(1));
    await waitFor(() => expect(ticks()).toEqual([true, false, true, true]));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual([pointKey(SECTION, "name:Strengths", pointsOf(STRENGTHS)[2].token)]);
  }, 90000);

  it("keeps the box of each of two equal items when the first is deleted", async () => {
    await open(resume([{ fieldName: "Strengths", fieldType: "list", value: ["Same", "Same"] }]));
    fireEvent.click(box(`item 2 of ${SECTION}`));
    press(`Delete item 1 of ${SECTION}`);
    press("Delete");
    await saved();
    await waitFor(() => expect(ticks()).toEqual([false]));
    await waitFor(() => expect(printed).toEqual([]));
  }, 90000);

  it("drops a dragged item in its new place, with its box", async () => {
    await open();
    fireEvent.click(box(`item 1 of ${SECTION}`));
    const type = `custom-point:${JSON.stringify([SECTION, "name:Strengths"])}`;
    act(() => drop.end!({ type, source: { index: 0, droppableId: type }, destination: { index: 2, droppableId: type } } as DropResult));
    await saved();
    expect(sent()[0].value).toEqual(["Team Leadership", "Strategic Thinking", "Problem Solving", "Cross-functional Collaboration", "Adaptability"]);
    await waitFor(() => expect(ticks()).toEqual([true, true, false, true, true]));
  }, 90000);

  it("puts the items and their boxes back when the save is refused", async () => {
    await open();
    fireEvent.click(box(`item 3 of ${SECTION}`));
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("no"));
    press(`Delete item 3 of ${SECTION}`);
    press("Delete");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(fields[0].value).toEqual(STRENGTHS);
    await waitFor(() => expect(ticks()).toEqual([true, true, false, true, true]));
  }, 90000);

  it("keeps both of two items added before the first save is answered", async () => {
    await open();
    let answer: (value: unknown) => void = () => undefined;
    // The first answer is late and does not have the second item
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item");
    typeIn("New item of Strengths", "First");
    await saved();
    const early = structuredClone(sent());
    press("Add Item");
    typeIn("New item of Strengths", "Second");
    answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] });
    await saved(2);
    expect(sent()[0].value).toEqual([...STRENGTHS, "First", "Second"]);
    expect(fields[0].value).toEqual([...STRENGTHS, "First", "Second"]);
  }, 90000);

  it("Cancel adds nothing", async () => {
    await open();
    press("Add Item");
    fireEvent.change(screen.getByRole("textbox", { name: "New item of Strengths" }), { target: { value: "Not kept" } });
    press("Cancel");
    expect(screen.queryByRole("textbox", { name: "New item of Strengths" })).not.toBeInTheDocument();
    expect(updateResume).not.toHaveBeenCalled();
  }, 90000);

  it("shows the items unchecked when the whole field was unchecked before; one can be checked again", async () => {
    setContentHidden(EMAIL, "R1", `custom:${SECTION}:name:Strengths`, true);
    await open();
    await waitFor(() => expect(ticks()).toEqual([false, false, false, false, false]));
    fireEvent.click(box(`item 4 of ${SECTION}`));
    await waitFor(() => expect(ticks()).toEqual([false, false, false, true, false]));
    await waitFor(() => expect(printed[0].value).toEqual(["Cross-functional Collaboration"]));
  }, 90000);
});

describe("several fields", () => {
  it("lists each field's items under its name, with its own Add button; other fields keep checkbox and pencil", async () => {
    await open(resume(MIXED));
    expect(boxes().map((b) => b.getAttribute("aria-label"))).toEqual([
      "Show item 1 of Description on the resume", "Show item 2 of Description on the resume", "Show item 1 of Notes on the resume",
      "Show Style on the resume", "Show item 1 of Strengths on the resume",
    ]);
    expect(screen.getAllByRole("button", { name: /^Add Item/ }).map((button) => button.textContent))
      .toEqual(["Add Item to Description", "Add Item to Notes", "Add Item to Strengths"]);
    expect(screen.getByRole("button", { name: "Edit Style" })).toBeInTheDocument();
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    expect(sent().map((field) => field.value))
      .toEqual(["Strong analytical thinker.\nCalm under pressure.", "Writes things down.\nKeeps clear logs", "Calm", ["Focus"]]);
  }, 90000);

  it("a form Save made while a list save is on its way keeps what was typed: the list's answer does not replace it", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Edit Style");
    const style = await screen.findByPlaceholderText("Enter style...", {}, { timeout: 30000 });
    fireEvent.change(style, { target: { value: "Bold" } });
    await waitFor(() => expect(fields.find((field) => field.fieldName === "Style")?.value).toBe("Bold"));
    press("Save");
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(updateResume).toHaveBeenCalledTimes(1); // the form's Save waits for the list's answer
    // The server's copy, from before the form was typed in
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(2);
    expect(sent().map((field) => field.value)).toEqual(["Strong analytical thinker.\nCalm under pressure.", "Writes things down.\nKeeps clear logs", "Bold", ["Focus"]]);
    await waitFor(() => expect(fields.find((field) => field.fieldName === "Style")?.value).toBe("Bold"));
  }, 90000);

  it("deletes the section only after a list save still on its way is answered, and does not bring it back", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press(`Options for ${SECTION}`);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(updateResume).toHaveBeenCalledTimes(1); // the delete waits for the list's answer
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(2);
    expect((vi.mocked(updateResume).mock.calls.at(-1)![1] as { customSections: unknown[] }).customSections).toEqual([]);
    await waitFor(() => expect(screen.queryByText(SECTION, { selector: "span" })).not.toBeInTheDocument());
  }, 90000);

  it("a new custom section is saved only after a list save still on its way is answered, with that change in it", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(updateResume).toHaveBeenCalledTimes(1); // the create waits for the list's answer
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(2);
    const sections = (vi.mocked(updateResume).mock.calls.at(-1)![1] as { customSections: Array<{ sectionName: string; fields: Field[] }> }).customSections;
    expect(sections.map((section) => section.sectionName)).toEqual([SECTION, "Hobby Notes"]);
    expect(sections[0].fields.map((field) => field.value)[1]).toBe("Writes things down.\nKeeps clear logs");
  }, 90000);

  it("keeps a new section that an older list answer took out of the list while its create waited", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume)
      .mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never)
      // The create's answer: the sections it sent, the new one with its backend id
      .mockImplementationOnce(async (_id, body) => ({
        customSections: (body as { customSections: Array<{ id: string; sectionName: string }> }).customSections
          .map((section) => (section.sectionName === "Hobby Notes" ? { ...section, id: "srv-1" } : section)),
      }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    // The list's answer is from before the create: it has no Hobby Notes
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(2);
    // The next save of the sections still has the new section, with its backend id
    press("Add Item to Strengths");
    typeIn("New item of Strengths", "Calm");
    await saved(3);
    const sections = (vi.mocked(updateResume).mock.calls.at(-1)![1] as { customSections: Array<{ id: string; sectionName: string }> }).customSections;
    expect(sections.map((section) => [section.sectionName, section.id])).toEqual([[SECTION, "c1"], ["Hobby Notes", "srv-1"]]);
  }, 90000);

  it("a create still waiting when another resume is opened sends nothing for it, and leaves no empty row in it", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume(MIXED)), id }) as never);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    await waitFor(() => expect(row(SECTION)).toBeInTheDocument());
    fireEvent.click(row(SECTION));
    await waitFor(() => expect(list()).toBeInTheDocument());
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    view.rerender(tree("R2"));
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await act(async () => { await new Promise((done) => setTimeout(done, 500)); });
    // Nothing of R2's was sent as R1's sections
    expect(vi.mocked(updateResume).mock.calls.filter(([id, body]) => id === "R1" && (body as { customSections?: unknown }).customSections)).toHaveLength(1);
    // R1 keeps no row for the section the server never got, and the user is told
    expect(peekSectionOrder(EMAIL, "R1") ?? []).not.toContain("Hobby Notes");
    expect(toast.error).toHaveBeenCalledWith('"Hobby Notes" was not saved: another resume was opened. Please create it again.');
    expect(toast.success).not.toHaveBeenCalledWith('"Hobby Notes" created and added to sections');
  }, 90000);

  it("on the real page (the editor unmounts while the next resume loads) a create still waiting sends nothing; the opened resume's next create is its own", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume(MIXED)), id }) as never);
    // The builder page shows only its spinner while a resume loads
    const Page = ({ id }: { id: string }) => (useResume().isLoadingResume ? <p>Loading resume data...</p> : <ResumeSide resumeId={id} builderLayout />);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <Page id={id} />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    await waitFor(() => expect(row(SECTION)).toBeInTheDocument());
    fireEvent.click(row(SECTION));
    await waitFor(() => expect(list()).toBeInTheDocument());
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    view.rerender(tree("R2"));
    await waitFor(() => expect(screen.getByText("Loading resume data...")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await act(async () => { await new Promise((done) => setTimeout(done, 500)); });
    expect(vi.mocked(updateResume).mock.calls.filter(([id, body]) => id === "R1" && (body as { customSections?: unknown }).customSections)).toHaveLength(1);
    expect(peekSectionOrder(EMAIL, "R1") ?? []).not.toContain("Hobby Notes");
    expect(toast.error).toHaveBeenCalledWith('"Hobby Notes" was not saved: another resume was opened. Please create it again.');
    expect(openResume).toEqual({ id: "R2", sections: [SECTION] });
    // R2's own create goes to R2, with R2's sections
    vi.mocked(updateResume).mockImplementationOnce(async (_id, body) => ({ customSections: (body as { customSections: unknown[] }).customSections }) as never);
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Reading" } });
    press("Add");
    await saved(2);
    const [id, body] = vi.mocked(updateResume).mock.calls[1] as [string, { customSections: Array<{ sectionName: string }> }];
    expect(id).toBe("R2");
    expect(body.customSections.map((section) => section.sectionName)).toEqual([SECTION, "Reading"]);
  }, 90000);

  it("a create that fails after the user left the builder leaves no row in its resume's stored lists", async () => {
    await open(resume(MIXED));
    let refuse: (error: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((_done, fail) => { refuse = fail; }) as never);
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    await saved();
    await waitFor(() => expect(peekSectionOrder(EMAIL, "R1") ?? []).toContain("Hobby Notes"));
    // Back to the resume list: the layout, with its provider, goes
    cleanup();
    await act(async () => { refuse(new Error("no")); });
    await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
    expect(peekSectionOrder(EMAIL, "R1") ?? []).not.toContain("Hobby Notes");
    expect(peekAddedSections(EMAIL, "R1")).not.toContain("Hobby Notes");
  }, 90000);

  it("a create still waiting when the editor closes is still saved to its resume", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume(MIXED)), id }) as never);
    const view = render(
      <ResumeProvider resumeId="R1">
        <ResumeSide resumeId="R1" builderLayout />
        <Probe />
      </ResumeProvider>,
    );
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    await waitFor(() => expect(row(SECTION)).toBeInTheDocument());
    fireEvent.click(row(SECTION));
    await waitFor(() => expect(list()).toBeInTheDocument());
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    // The editor goes (as while another resume loads); the same resume stays in the provider
    view.rerender(<ResumeProvider resumeId="R1"><Probe /></ResumeProvider>);
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(2);
    const [id, body] = vi.mocked(updateResume).mock.calls[1] as [string, { customSections: Array<{ sectionName: string }> }];
    expect(id).toBe("R1");
    expect(body.customSections.map((section) => section.sectionName)).toEqual([SECTION, "Hobby Notes"]);
  }, 90000);

  it("a create already sent when another resume is opened saves to its own resume and changes nothing in the other", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => ({ ...structuredClone(resume(MIXED)), id }) as never);
    const tree = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
      </ResumeProvider>
    );
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    let answer: (value: unknown) => void = () => undefined;
    let created: Array<{ id: string; sectionName: string }> = [];
    vi.mocked(updateResume).mockImplementationOnce((_id, body) => {
      created = (body as { customSections: typeof created }).customSections;
      return new Promise((done) => { answer = done as never; }) as never;
    });
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    await saved();
    expect(vi.mocked(updateResume).mock.calls[0][0]).toBe("R1");
    view.rerender(tree("R2"));
    await waitFor(() => expect(openResume.id).toBe("R2"));
    await act(async () => {
      answer({ customSections: created.map((section) => (section.sectionName === "Hobby Notes" ? { ...section, id: "srv-1" } : section)) });
    });
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(openResume).toEqual({ id: "R2", sections: [SECTION] });
  }, 90000);

  it("saves a new custom section once, even when a list save before it already sent it and got its backend id", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume)
      .mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never)
      // The second list save sends the new section too; the server gives it its id
      .mockImplementationOnce(async (_id, body) => ({
        customSections: (body as { customSections: Array<{ id: string; sectionName: string }> }).customSections
          .map((section) => (section.sectionName === "Hobby Notes" ? { ...section, id: "srv-1" } : section)),
      }) as never);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add Item to Strengths");
    typeIn("New item of Strengths", "Calm");
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(3);
    const names = (vi.mocked(updateResume).mock.calls.at(-1)![1] as { customSections: Array<{ sectionName: string }> }).customSections
      .map((section) => section.sectionName);
    expect(names).toEqual([SECTION, "Hobby Notes"]);
  }, 90000);

  it("a new section's answer gives it its backend id and keeps a change made while it was on its way", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    await saved();
    const created = structuredClone((vi.mocked(updateResume).mock.calls[0][1] as { customSections: Array<{ id: string; sectionName: string }> }).customSections);
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    // The create's answer: the sections as it sent them, the new one with its backend id (without the new item)
    await act(async () => { answer({ customSections: created.map((section) => (section.sectionName === "Hobby Notes" ? { ...section, id: "srv-1" } : section)) }); });
    await saved(2);
    const sections = (vi.mocked(updateResume).mock.calls.at(-1)![1] as { customSections: Array<{ id: string; sectionName: string; fields: Field[] }> }).customSections;
    expect(sections.map((section) => [section.sectionName, section.id])).toEqual([[SECTION, "c1"], ["Hobby Notes", "srv-1"]]);
    expect(sections[0].fields.map((field) => field.value)[1]).toBe("Writes things down.\nKeeps clear logs");
    expect(fields.map((field) => field.value)[1]).toBe("Writes things down.\nKeeps clear logs");
  }, 90000);

  it("a create that fails after a list save already saved the section keeps it", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume)
      .mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never)
      .mockImplementationOnce(async (_id, body) => ({
        customSections: (body as { customSections: Array<{ id: string; sectionName: string }> }).customSections
          .map((section) => (section.sectionName === "Hobby Notes" ? { ...section, id: "srv-1" } : section)),
      }) as never)
      .mockRejectedValueOnce(new Error("refused"));
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add Item to Strengths");
    typeIn("New item of Strengths", "Calm");
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await saved(3);
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(toast.error).not.toHaveBeenCalledWith('Failed to save "Hobby Notes" to the server. Please try creating it again.');
    expect(screen.getAllByText("Hobby Notes", { selector: "span" }).length).toBeGreaterThan(0);
  }, 90000);

  it("a delete of a new section whose create then fails saves nothing more", async () => {
    await open(resume(MIXED));
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume)
      .mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never)
      .mockRejectedValueOnce(new Error("refused"));
    press("Add Item to Notes");
    typeIn("New item of Notes", "Keeps clear logs");
    await saved();
    const early = structuredClone(sent());
    press("Add New Sections");
    press("Create");
    fireEvent.change(screen.getByPlaceholderText("Section name (e.g., Patents, Awards)"), { target: { value: "Hobby Notes" } });
    press("Add");
    fireEvent.click(screen.getAllByRole("button", { name: "Options for Hobby Notes" })[0]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => { answer({ customSections: [{ id: "c1", sectionName: SECTION, fields: early }] }); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to save "Hobby Notes" to the server. Please try creating it again.'));
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(updateResume).toHaveBeenCalledTimes(2); // the list save and the failed create: the delete sends nothing
    expect(screen.queryByText("Hobby Notes", { selector: "span" })).not.toBeInTheDocument();
  }, 90000);

  it("offers 'Add Field' for a section of single values, which opens the form to add one", async () => {
    await open(resume([{ fieldName: "Style", fieldType: "text", value: "Calm" }]));
    expect(screen.queryByRole("button", { name: /^Add Item/ })).not.toBeInTheDocument();
    press("Add Field");
    await waitFor(() => expect(screen.getByPlaceholderText("New field name")).toHaveFocus(), { timeout: 30000 });
  }, 90000);
});

describe("the AI Writing Assistant of a description's item", () => {
  const panel = () => screen.getByRole("region", { name: "AI Writing Assistant" });
  const start = async () => {
    await open(resume(MIXED));
    press("AI Writing Assistant for item 2 of Description");
    await waitFor(() => expect(within(panel()).getAllByRole("radio")).toHaveLength(4));
  };

  it("is on the items of the long texts only", async () => {
    await open(resume(MIXED));
    expect(screen.getAllByRole("button", { name: /^AI Writing Assistant for / }).map((button) => button.getAttribute("aria-label")))
      .toEqual(["AI Writing Assistant for item 1 of Description", "AI Writing Assistant for item 2 of Description", "AI Writing Assistant for item 1 of Notes"]);
  }, 90000);

  it("asks about that item, shows the choice in the preview in its place, and shows only this section", async () => {
    await start();
    const [type, prompt] = vi.mocked(generateAIDescription).mock.calls[0];
    expect(type).toBe("experience");
    expect(prompt).toContain(`Section: ${SECTION}`);
    expect(prompt).toContain("Calm under pressure.");
    expect(prompt).not.toContain("Strong analytical thinker.");
    expect(screen.queryByText("Education", { selector: "span" })).not.toBeInTheDocument();
    fireEvent.click(within(panel()).getAllByRole("radio")[2]);
    await waitFor(() => expect(previewed).toMatchObject({ section: SECTION, fieldId: "name:Description", text: "Strong analytical thinker.\nThird idea." }));
    expect(withPreviewedField({ customSections: [{ sectionName: SECTION, fields }] }, previewed).customSections[0].fields[0].value)
      .toBe("Strong analytical thinker.\nThird idea.");
    fireEvent.click(within(panel()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(previewed).toBeNull());
    expect(updateResume).not.toHaveBeenCalled();
  }, 90000);

  it("Use This replaces that item alone and saves", async () => {
    await start();
    fireEvent.click(within(panel()).getAllByRole("radio")[1]);
    fireEvent.click(within(panel()).getByRole("button", { name: "Use This" }));
    await saved();
    expect(sent().map((field) => field.value))
      .toEqual(["Strong analytical thinker.\nSecond idea.", "Writes things down.", "Calm", ["Focus"]]);
    expect(screen.queryByRole("region", { name: "AI Writing Assistant" })).not.toBeInTheDocument();
  }, 90000);
});
