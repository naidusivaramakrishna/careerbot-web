/**
 * Every list section in the editor: entries with a checkbox on each data field, hover buttons, "Add ...", a pencil that
 * opens the form at that field, and, for the sections with AI Writer, bullet points with the AI Writing Assistant.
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
const ORDER = vi.hoisted(() => [
  "Personal Info", "Education", "Certifications", "Achievements", "Awards", "Volunteering", "Publications", "Patents",
  "References", "Hobbies", "Interests", "Languages", "Service Record", "Vessels Operated", "Ports Experience",
  "Sea Service Record", "Maritime Certifications", "Research Grants", "Editorial Activities", "Conference Presentations",
  "Licenses and Credentials", "Certificates and Clearances", "Bar Admissions and Licenses", "Declaration",
]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { autoSaveResume, deleteResumeSectionItem, getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { generateAIDescription } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import { toast } from "sonner";
import { peekHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { ENTRY_SECTIONS } from "@/modules/candidate-features/resume-builder/creation/_utils/entrySections";
import { ENTRY_SHAPES } from "@/modules/candidate-features/resume-builder/creation/_utils/entryFields";
import { peekRemovedSections, peekSectionOrder, saveSectionOrder, setSectionRemoved } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "ada@example.com";
const SECTIONS = ORDER.filter((name) => name in ENTRY_SECTIONS);
// What names each entry. A form's drop-down only shows one of its own choices.
const nameIn = (list: string) => (list === "editorialActivities" ? "Guest Editor" : `Name of ${list}`);
// One entry in every section, with every field filled
const entryOf = (list: string) => {
  const shape = ENTRY_SHAPES[list];
  return {
    id: `${list}-1`,
    [shape.heading[0]]: nameIn(list),
    ...Object.fromEntries(shape.fields.map((field) => [field.props[0], field.kind === "range" || field.kind === "years" ? "2020" : `Value ${field.id}`])),
    ...(shape.description ? { [shape.description]: "First point." } : {}),
  };
};
const resume = () => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "Engineer.", targetRole: "Engineer" },
  declaration: "All true.", declarationDate: "2026-01-10", declarationPlace: "Pune",
  skills: [], workExperience: [], projects: [], internships: [], customSections: [],
  ...Object.fromEntries(SECTIONS.map((name) => [ENTRY_SECTIONS[name].key, [entryOf(ENTRY_SECTIONS[name].key)]])),
});

let data: Record<string, unknown> = {};
const Probe = () => {
  data = useResume().resumeData as unknown as Record<string, unknown>;
  return null;
};
const row = (title: string) => screen.getByText(title, { selector: "span" });
const open = async (section: string) => {
  vi.mocked(getResumeById).mockImplementation(async () => resume() as never);
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
  fireEvent.click(row(section));
  await waitFor(() => expect(screen.getByRole("list", { name: `${section} items` })).toBeInTheDocument());
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const form = () => document.querySelector<HTMLElement>(".inline-section-editor")!;
const settled = () => act(async () => { await new Promise((done) => setTimeout(done, 300)); });

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
  vi.mocked(generateAIDescription).mockResolvedValue(["First idea.", "Second idea.", "Third idea.", "Fourth idea."]);
});

describe.each(SECTIONS)("%s", (section) => {
  const config = ENTRY_SECTIONS[section];
  const name = nameIn(config.key);
  const first = config.shape.fields[0];

  it("lists every field with a checkbox; unchecking one is remembered and nothing is saved", async () => {
    await open(section);
    const boxes = within(screen.getByRole("list", { name: `${section} items` })).getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"));
    expect(boxes).toEqual([
      `Show ${name} on the resume`,
      ...config.shape.fields.map((field) => `Show ${field.label} of ${name} on the resume`),
      ...(config.shape.description ? [`Show bullet 1 of ${name} on the resume`] : []),
    ]);
    fireEvent.click(screen.getByRole("checkbox", { name: `Show ${first.label} of ${name} on the resume` }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual([`field:${config.key}:${config.key}-1:${first.id}`]);
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it("a field's pencil opens that entry's form with the cursor in the form", async () => {
    await open(section);
    press(`Edit ${first.label} of ${name}`);
    await waitFor(() => expect(within(form()).getByDisplayValue(name)).toBeInTheDocument(), { timeout: 10000 });
    await waitFor(() => expect(form().querySelector("[data-edit-target]") ?? (form().contains(document.activeElement) ? form() : null)).not.toBeNull(), { timeout: 10000 });
  }, 60000);

  it(`"${config.addLabel}" opens a blank form and keeps the saved entry`, async () => {
    await open(section);
    press(config.addLabel);
    await waitFor(() => expect(form()?.querySelector("input, select, textarea")).toBeTruthy(), { timeout: 10000 });
    await settled();
    expect(within(form()).queryByDisplayValue(name)).not.toBeInTheDocument();
    expect(form().querySelector('[contenteditable="true"]')).toBeNull();
    expect(data[config.key]).toHaveLength(1);
  }, 60000);

  it("duplicates an entry into its own list, and deletes one after asking", async () => {
    await open(section);
    press(`Duplicate ${name}`);
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    const body = vi.mocked(updateResume).mock.calls[0][1] as Record<string, Array<{ id: string }>>;
    expect(Object.values(body)).toHaveLength(1);
    expect(Object.values(body)[0].map((entry) => entry.id)).toHaveLength(2);
    expect(Object.values(body)[0][1].id).not.toBe(`${config.key}-1`);
    fireEvent.click(screen.getAllByRole("button", { name: `Delete ${name}` })[0]);
    expect(deleteResumeSectionItem).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("R1", config.apiName, `${config.key}-1`));
  }, 60000);
});

describe.each(["Achievements", "Patents", "Hobbies", "Interests", "Service Record"])("the AI Writing Assistant in %s", (section) => {
  const config = ENTRY_SECTIONS[section];
  const name = `Name of ${config.key}`;
  const prop = config.shape.description!;

  it("asks about the entry, and Use This replaces the point", async () => {
    await open(section);
    press(`AI Writing Assistant for bullet 1 of ${name}`);
    const panel = () => screen.getByRole("region", { name: "AI Writing Assistant" });
    await waitFor(() => expect(within(panel()).getAllByRole("radio")).toHaveLength(4));
    const prompt = vi.mocked(generateAIDescription).mock.calls[0][1] as string;
    expect(prompt).toContain(name);
    // A paragraph (Career Progression) is asked about as a whole description, not as one bullet point
    expect(prompt).toContain(config.shape.paragraph ? "Description: First point." : "Bullet point: First point.");
    expect(prompt).not.toContain("Role:");
    fireEvent.click(within(panel()).getByRole("button", { name: "Use This" }));
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    const sent = Object.values(vi.mocked(updateResume).mock.calls[0][1] as Record<string, Array<Record<string, string>>>)[0];
    expect(sent[0][prop]).toBe("First idea.");
  }, 60000);
});

describe("the other rules", () => {
  it("a section without a description has no bullets and no AI", async () => {
    await open("Languages");
    expect(screen.queryByRole("button", { name: /Add Bullet Point/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /AI Writing Assistant/ })).not.toBeInTheDocument();
  }, 60000);

  it("every section with a description has the AI on its bullet points", () => {
    const described = Object.values(ENTRY_SECTIONS).filter((config) => config.shape.description);
    expect(described.map((config) => config.section).sort()).toEqual(
      ["Achievements", "Hobbies", "Interests", "Internships", "Patents", "Projects", "Service Record", "Work Experience"].sort(),
    );
    expect(described.filter((config) => !config.ai)).toEqual([]);
    expect(Object.values(ENTRY_SECTIONS).filter((config) => config.ai && !config.shape.description)).toEqual([]);
  });

  it("a description longer than the API accepts is not saved", async () => {
    await open("Hobbies");
    press("Add Bullet Point to Name of hobbies");
    fireEvent.change(screen.getByRole("textbox", { name: "New bullet point of Name of hobbies" }), { target: { value: "x".repeat(600) } });
    press("Save");
    expect(toast.error).toHaveBeenCalledWith("This description can be at most 500 characters.");
    expect(updateResume).not.toHaveBeenCalled();
  }, 60000);

  it("Career Progression stays one paragraph; text that reads as markup is saved escaped", async () => {
    await open("Service Record");
    const name = "Name of serviceRecord";
    expect(screen.queryByRole("button", { name: `Duplicate bullet 1 of ${name}` })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `Add Career Progression to ${name}` })).not.toBeInTheDocument();
    press(`Edit bullet 1 of ${name}`);
    fireEvent.change(screen.getByRole("textbox", { name: `Text of bullet 1 of ${name}` }), { target: { value: "Cadet to <Captain>" } });
    press("Save");
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    const sent = Object.values(vi.mocked(updateResume).mock.calls[0][1] as Record<string, Array<Record<string, string>>>)[0];
    expect(sent[0].careerProgression).toBe("<p>Cadet to &lt;Captain&gt;</p>");
  }, 60000);

  it("the saved declaration is loaded, with a checkbox for its date and place", async () => {
    await open("Declaration");
    const list = screen.getByRole("list", { name: "Declaration items" });
    for (const text of ["All true.", "2026-01-10", "Pune"]) expect(within(list).getByText(text)).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("checkbox", { name: "Show Date on the resume" }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual(["declarationDate"]);
  }, 60000);
});

describe("another resume opened while a save waits or is sent: the page unmounts the editor", () => {
  // The builder page shows only its spinner while a resume loads (page.tsx), so the side panel, the editor and its rows
  // unmount; the provider (in the layout) stays and loads the next resume
  const Page = ({ id }: { id: string }) => (useResume().isLoadingResume ? <p>Loading resume data...</p> : <ResumeSide resumeId={id} builderLayout />);
  let ctx: ReturnType<typeof useResume>;
  const Context = () => {
    ctx = useResume();
    return null;
  };
  const tree = (id: string) => (
    <ResumeProvider resumeId={id}>
      <Page id={id} />
      <Probe />
      <Context />
    </ResumeProvider>
  );
  // R2's entries have ids of their own
  const resumeOf = (id: string) => {
    const own = resume() as Record<string, unknown>;
    if (id === "R1") return own;
    const lists = SECTIONS.map((name) => ENTRY_SECTIONS[name].key);
    return { ...own, id, ...Object.fromEntries(lists.map((key) => [key, (own[key] as Array<{ id: string }>).map((entry) => ({ ...entry, id: `${id}-${entry.id}` }))])) };
  };
  const ids = (key: string) => (data[key] as Array<{ id: string }>).map((entry) => entry.id);
  const start = async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => resumeOf(id as string) as never);
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    return view;
  };
  const switchTo = async (view: ReturnType<typeof render>, id: string) => {
    view.rerender(tree(id));
    await waitFor(() => expect(screen.getByText("Loading resume data...")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    expect(data.resume_id).toBe(id);
  };
  const deleteSection = (section: string) => {
    press(`Options for ${section}`);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  };
  const sectionDeletes = () => mockHttp.delete.mock.calls.map((call) => call[0]);
  const editTitle = async (section: string, title: string) => {
    const name = nameIn(ENTRY_SECTIONS[section].key);
    fireEvent.click(row(section));
    await waitFor(() => expect(screen.getByRole("list", { name: `${section} items` })).toBeInTheDocument());
    press(`Edit ${ENTRY_SECTIONS[section].shape.fields[0].label} of ${name}`);
    await waitFor(() => expect(within(form()).getByDisplayValue(name)).toBeInTheDocument(), { timeout: 10000 });
    fireEvent.change(within(form()).getByDisplayValue(name), { target: { value: title } });
  };

  it("a section delete sent before the switch, answered after it, leaves the opened resume's section and order alone", async () => {
    const view = await start();
    let finish: () => void = () => undefined;
    mockHttp.delete.mockImplementationOnce(() => new Promise((done) => { finish = () => done({ data: {} }); }));
    deleteSection("Achievements");
    await waitFor(() => expect(sectionDeletes()).toEqual(["/resumes/R1/sections/achievements"]));
    await switchTo(view, "R2");
    const order = [...ctx.sectionOrder];
    expect(order).toContain("Achievements");
    await act(async () => { finish(); });
    await settled();
    // R1's answer goes into nothing on screen: R2's Achievements and section order are as R2 loaded them
    expect(ids("achievements")).toEqual(["R2-achievements-1"]);
    expect(ctx.sectionOrder).toEqual(order);
    expect(screen.getByText("Achievements", { selector: "span" })).toBeInTheDocument();
    // The next write is R2's own: its delete goes to R2 and empties R2's Achievements
    mockHttp.delete.mockResolvedValue({ data: {} });
    deleteSection("Achievements");
    await waitFor(() => expect(sectionDeletes()).toEqual(["/resumes/R1/sections/achievements", "/resumes/R2/sections/achievements"]));
    await waitFor(() => expect(data.achievements).toEqual([]));
    expect(ctx.sectionOrder).not.toContain("Achievements");
  }, 90000);

  it("a form Save sent before the switch: its answer gives the opened resume none of its ids, order or ticks", async () => {
    const view = await start();
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    await editTitle("Achievements", "Changed on R1");
    press("Save");
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateResume).mock.calls[0][0]).toBe("R1");
    await switchTo(view, "R2");
    const order = [...ctx.sectionOrder];
    const ticks = { ...ctx.completionStatus };
    await act(async () => { answer({ achievements: [{ id: "srv-1", title: "Changed on R1" }] }); });
    await settled();
    expect(ids("achievements")).toEqual(["R2-achievements-1"]);
    expect(ctx.sectionOrder).toEqual(order);
    expect(ctx.completionStatus).toEqual(ticks);
    // The next write is R2's own, with R2's ids
    fireEvent.click(row("Achievements"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Achievements items" })).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole("button", { name: "Delete Name of achievements" })[0]);
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("R2", "achievements", "R2-achievements-1"));
  }, 90000);

  it("a section delete still waiting at the switch is not made, and the opened resume keeps that section", async () => {
    const view = await start();
    let finish: () => void = () => undefined;
    mockHttp.delete.mockImplementationOnce(() => new Promise((done) => { finish = () => done({ data: {} }); }));
    deleteSection("Achievements");
    await waitFor(() => expect(sectionDeletes()).toHaveLength(1));
    // Waits for the delete before it
    deleteSection("Awards");
    await settled();
    expect(sectionDeletes()).toHaveLength(1);
    await switchTo(view, "R2");
    const order = [...ctx.sectionOrder];
    await act(async () => { finish(); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The section was not deleted: another resume was opened."));
    await settled();
    expect(sectionDeletes()).toEqual(["/resumes/R1/sections/achievements"]);
    expect(ids("awards")).toEqual(["R2-awards-1"]);
    expect(ids("achievements")).toEqual(["R2-achievements-1"]);
    expect(ctx.sectionOrder).toEqual(order);
    // The next write is R2's own
    mockHttp.delete.mockResolvedValue({ data: {} });
    deleteSection("Awards");
    await waitFor(() => expect(sectionDeletes()).toEqual(["/resumes/R1/sections/achievements", "/resumes/R2/sections/awards"]));
    await waitFor(() => expect(data.awards).toEqual([]));
  }, 90000);

  it("a form Save answered after the switch still puts a section its resume had removed back into that resume's stored order", async () => {
    const view = await start();
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    await editTitle("Achievements", "Changed on R1");
    press("Save");
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    // R1 had the section removed by hand (as when the Score tab opens a removed section): stored order without it
    const r1Order = [...ctx.sectionOrder].filter((name) => name !== "Achievements");
    saveSectionOrder(EMAIL, "R1", r1Order);
    setSectionRemoved(EMAIL, "R1", "Achievements", "fingerprint");
    await switchTo(view, "R2");
    const r2Order = [...ctx.sectionOrder];
    await act(async () => { answer({ achievements: [{ id: "srv-1", title: "Changed on R1" }] }); });
    await settled();
    // R1's stored record follows its Save; R2's order on screen is untouched
    expect(peekRemovedSections(EMAIL, "R1")).toEqual({});
    expect(peekSectionOrder(EMAIL, "R1")).toEqual([...r1Order, "Achievements"]);
    expect(ctx.sectionOrder).toEqual(r2Order);
  }, 90000);

  it("a form Save still waiting at the switch is not sent, and the autosave it stopped does not start again", async () => {
    const view = await start();
    let finish: () => void = () => undefined;
    mockHttp.delete.mockImplementationOnce(() => new Promise((done) => { finish = () => done({ data: {} }); }));
    deleteSection("Achievements");
    await waitFor(() => expect(sectionDeletes()).toHaveLength(1));
    // Typed (an autosave is queued) and saved at once: the Save stops that autosave and waits for the delete
    await editTitle("Awards", "Changed on R1");
    press("Save");
    await settled();
    expect(updateResume).not.toHaveBeenCalled();
    await switchTo(view, "R2");
    await act(async () => { finish(); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The section was not saved: another resume was opened."));
    // Longer than the autosave's wait
    await act(async () => { await new Promise((done) => setTimeout(done, 3600)); });
    expect(updateResume).not.toHaveBeenCalled();
    expect(autoSaveResume).not.toHaveBeenCalled();
    expect(ids("awards")).toEqual(["R2-awards-1"]);
    expect(ids("achievements")).toEqual(["R2-achievements-1"]);
  }, 90000);

  it("an editor kept on screen through the switch closes the old resume's form when its Save answers", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => resumeOf(id as string) as never);
    // No loading gate here: the editor stays mounted while R2 loads into the provider
    const kept = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
        <Context />
      </ResumeProvider>
    );
    const view = render(kept("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    await editTitle("Achievements", "Changed on R1");
    press("Save");
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    view.rerender(kept("R2"));
    await waitFor(() => expect(data.resume_id).toBe("R2"));
    await act(async () => { answer({ achievements: [{ id: "srv-1", title: "Changed on R1" }] }); });
    await waitFor(() => expect(document.querySelector(".inline-section-editor")).toBeNull());
    expect(ids("achievements")).toEqual(["R2-achievements-1"]);
    expect(updateResume).toHaveBeenCalledTimes(1);
  }, 90000);

  it("an editor kept on screen through the switch leaves a form the user opened on the next resume open when the old Save answers", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => resumeOf(id as string) as never);
    const kept = (id: string) => (
      <ResumeProvider resumeId={id}>
        <ResumeSide resumeId={id} builderLayout />
        <Probe />
        <Context />
      </ResumeProvider>
    );
    const view = render(kept("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    await editTitle("Achievements", "Changed on R1");
    press("Save");
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    view.rerender(kept("R2"));
    await waitFor(() => expect(data.resume_id).toBe("R2"));
    // The user closes the old form (its row) and opens one of R2's
    fireEvent.click(row("Achievements"));
    await waitFor(() => expect(document.querySelector(".inline-section-editor")).toBeNull());
    await editTitle("Awards", "Typed on R2");
    await act(async () => { answer({ achievements: [{ id: "srv-1", title: "Changed on R1" }] }); });
    await settled();
    expect(within(form()).getByDisplayValue("Typed on R2")).toBeInTheDocument();
  }, 90000);

  it("with the editor unmounted and the same resume still open, a form Save still waiting is sent once, to its own resume", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => resumeOf(id as string) as never);
    // The page takes the editor away (it is leaving, or reading the resume again) while the provider keeps R1
    let showEditor: (shown: boolean) => void = () => undefined;
    const Gone = () => {
      const [shown, setShown] = React.useState(true);
      showEditor = setShown;
      return shown ? <ResumeSide resumeId="R1" builderLayout /> : <p>The editor is gone</p>;
    };
    render(
      <ResumeProvider resumeId="R1">
        <Gone />
        <Probe />
        <Context />
      </ResumeProvider>,
    );
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
    let finish: () => void = () => undefined;
    mockHttp.delete.mockImplementationOnce(() => new Promise((done) => { finish = () => done({ data: {} }); }));
    deleteSection("Achievements");
    await waitFor(() => expect(sectionDeletes()).toHaveLength(1));
    await editTitle("Awards", "Changed before leaving");
    press("Save");
    await settled();
    expect(updateResume).not.toHaveBeenCalled();
    act(() => showEditor(false));
    expect(screen.getByText("The editor is gone")).toBeInTheDocument();
    await act(async () => { finish(); });
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1), { timeout: 15000 });
    const [id, body] = vi.mocked(updateResume).mock.calls[0];
    expect(id).toBe("R1");
    expect(JSON.stringify(body)).toContain("Changed before leaving");
    await settled();
    // No refusal, no second request, and no autosave of the form that is gone
    expect(toast.error).not.toHaveBeenCalledWith("The section was not saved: another resume was opened.");
    expect(updateResume).toHaveBeenCalledTimes(1);
    await act(async () => { await new Promise((done) => setTimeout(done, 3600)); });
    expect(updateResume).toHaveBeenCalledTimes(1);
    expect(autoSaveResume).not.toHaveBeenCalled();
    expect(data.resume_id).toBe("R1");
  }, 90000);

  it("without a switch the same Save and delete still apply (control)", async () => {
    await start();
    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((done) => { answer = done as never; }) as never);
    await editTitle("Achievements", "Changed on R1");
    press("Save");
    await waitFor(() => expect(updateResume).toHaveBeenCalledTimes(1));
    await act(async () => { answer({ achievements: [{ id: "srv-1", title: "Changed on R1" }] }); });
    await waitFor(() => expect(ids("achievements")).toEqual(["srv-1"]));
    await waitFor(() => expect(ctx.completionStatus.Achievements).toBe(true));
    mockHttp.delete.mockResolvedValue({ data: {} });
    deleteSection("Achievements");
    await waitFor(() => expect(sectionDeletes()).toEqual(["/resumes/R1/sections/achievements"]));
    await waitFor(() => expect(data.achievements).toEqual([]));
  }, 90000);
});
