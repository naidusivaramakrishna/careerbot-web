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
import { deleteResumeSectionItem, getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { generateAIDescription } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import { toast } from "sonner";
import { peekHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { ENTRY_SECTIONS } from "@/modules/candidate-features/resume-builder/creation/_utils/entrySections";
import { ENTRY_SHAPES } from "@/modules/candidate-features/resume-builder/creation/_utils/entryFields";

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
