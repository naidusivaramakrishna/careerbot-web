/**
 * Every section in the editor: its row lists the items with checkboxes, a pencil opens the present form at that item
 * (the entry, the skill's category, the custom field), and an unchecked item is left out of what the preview prints.
 * Real ResumeProvider, side panel, editor list and section forms; only the network is replaced.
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
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
const ORDER = vi.hoisted(() => [
  "Personal Info", "Professional Summary", "Skills", "Work Experience", "Education", "Projects", "Languages", "Strengths",
]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import { peekHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";

const EMAIL = "ada@example.com";
const resume = {
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "Builds analytical engines.", targetRole: "Engineer" },
  skills: { programmingLanguages: [{ id: "s1", name: "Python" }] },
  workExperience: [
    { id: "w1", company: "Acme", role: "Lead", startDate: "2020-01", endDate: "2021-01", description: "Ran it." },
    { id: "w2", company: "Beta", role: "Developer", startDate: "2018-01", endDate: "2019-01", description: "Built it." },
  ],
  education: [{ id: "e1", school: "Pune University", degree: "BSc", startDate: "2014", endDate: "2018" }],
  projects: [], certifications: [], achievements: [], volunteering: [], references: [], internships: [], awards: [],
  hobbies: [], interests: [], publications: [],
  languages: [{ id: "l1", name: "French", language: "French", proficiency: "Native" }],
  customSections: [{ id: "c1", sectionName: "Strengths", fields: [
    { id: "f1", fieldName: "Focus", fieldType: "text", value: "Calm under pressure" },
    { id: "f2", fieldName: "Notes", fieldType: "textarea", value: "Writes things down" },
  ] }],
};

const row = (title: string) => screen.getByText(title, { selector: "span" });
const items = (title: string) => screen.getByRole("list", { name: `${title} items` });
const editor = () => document.querySelector<HTMLElement>(".inline-section-editor");
const open = async () => {
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 15000 });
};
const showItems = async (title: string) => {
  await waitFor(() => expect(row(title)).toBeInTheDocument(), { timeout: 15000 });
  fireEvent.click(row(title));
  await waitFor(() => expect(items(title)).toBeInTheDocument());
  return items(title);
};
const pencil = async (title: string, label: string) => {
  const list = await showItems(title);
  fireEvent.click(within(list).getByRole("button", { name: `Edit ${label}` }));
};
const focused = () => document.activeElement as HTMLElement & { value?: string };
const waitForFocus = async (check: () => void) => waitFor(check, { timeout: 10000 });

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(resume) as never);
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("a section row lists its items", () => {
  it("only Personal Info is open at first; opening a section closes the one open before, without opening the form", async () => {
    await open();
    expect(screen.queryByRole("list", { name: "Work Experience items" })).not.toBeInTheDocument();
    const list = await showItems("Work Experience");
    expect(within(list).getAllByRole("checkbox").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Show Lead at Acme on the resume", "Show Role of Lead at Acme on the resume", "Show Dates of Lead at Acme on the resume",
      "Show bullet 1 of Lead at Acme on the resume",
      "Show Developer at Beta on the resume", "Show Role of Developer at Beta on the resume", "Show Dates of Developer at Beta on the resume",
      "Show bullet 1 of Developer at Beta on the resume",
    ]);
    expect(editor()).toBeNull();
    expect(screen.queryByRole("list", { name: "Personal details" })).not.toBeInTheDocument(); // one section at a time
    await showItems("Education");
    expect(screen.queryByRole("list", { name: "Work Experience items" })).not.toBeInTheDocument();
    fireEvent.click(row("Education"));
    expect(screen.queryByRole("list", { name: "Education items" })).not.toBeInTheDocument();
    expect(screen.queryAllByRole("list", { name: / items$|^Personal details$/ })).toHaveLength(0);
  }, 60000);

  it.each([
    ["Professional Summary", ["Engineer", "Builds analytical engines."]],
    ["Education", ["Pune University", "BSc", "2014 – 2018"]],
    ["Languages", ["French", "Native"]],
    ["Strengths", ["Focus: Calm under pressure", "Writes things down"]],
  ])("%s shows what it holds, every box ticked", async (title, values) => {
    await open();
    const list = await showItems(title);
    for (const value of values) expect(within(list).getByText(value)).toBeInTheDocument();
    for (const box of within(list).getAllByRole("checkbox")) expect(box).toBeChecked();
  }, 60000);

  it("a section with nothing in it opens to its Add button, which opens the form", async () => {
    await open();
    await waitFor(() => expect(row("Projects")).toBeInTheDocument());
    fireEvent.click(row("Projects"));
    const add = await screen.findByRole("button", { name: "Add Project" });
    expect(editor()).toBeNull();
    fireEvent.click(add);
    await waitFor(() => expect(editor()).not.toBeNull());
  }, 60000);
});

describe("a pencil opens the present form at that item", () => {
  it("the second work entry opens, with the cursor in its first field", async () => {
    await open();
    await pencil("Work Experience", "Developer at Beta");
    await waitForFocus(() => expect(editor()!.contains(focused())).toBe(true));
    await waitForFocus(() => expect(within(editor()!).getByDisplayValue("Beta")).toBeInTheDocument());
    expect(within(editor()!).queryByDisplayValue("Acme")).not.toBeInTheDocument();
    expect(document.querySelectorAll("[data-edit-target]")).toHaveLength(1);
  }, 60000);

  it("an education entry opens in its form", async () => {
    await open();
    await pencil("Education", "Pune University");
    await waitForFocus(() => expect(within(editor()!).getByDisplayValue("Pune University")).toBeInTheDocument());
    await waitForFocus(() => expect(editor()!.contains(focused())).toBe(true));
  }, 60000);

  it("a custom field gets the cursor itself", async () => {
    await open();
    await pencil("Strengths", "Focus");
    await waitForFocus(() => expect(focused().value).toBe("Calm under pressure"));
    expect(focused()).toHaveAttribute("data-edit-target", "true");
  }, 60000);

  it("the summary text gets the cursor", async () => {
    await open();
    await pencil("Professional Summary", "Summary");
    await waitForFocus(() => expect(focused().getAttribute("contenteditable")).toBe("true"));
    expect(focused().textContent).toContain("Builds analytical engines.");
  }, 60000);

  it("a skill opens its small form, with the cursor in it", async () => {
    await open();
    await pencil("Skills", "Python");
    await waitForFocus(() => expect(focused().value).toBe("Python"));
    expect(screen.getByRole("form", { name: "Edit skill" })).toContainElement(focused());
    expect(editor()).toBeNull();
  }, 60000);
});

describe("unchecking an item", () => {
  it("is kept for this resume and shown again after a reload", async () => {
    await open();
    let list = await showItems("Work Experience");
    fireEvent.click(within(list).getByRole("checkbox", { name: "Show Lead at Acme on the resume" }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual(["entry:workExperience:w1"]);
    list = await showItems("Strengths");
    fireEvent.click(within(list).getByRole("checkbox", { name: "Show Focus on the resume" }));
    expect(peekHiddenContent(EMAIL, "R1")).toEqual(["entry:workExperience:w1", "custom:Strengths:f1"]);
    cleanup();
    await open();
    list = await showItems("Work Experience");
    expect(within(list).getByRole("checkbox", { name: "Show Lead at Acme on the resume" })).not.toBeChecked();
    expect(within(list).getByRole("checkbox", { name: "Show Developer at Beta on the resume" })).toBeChecked();
  }, 60000);
});
