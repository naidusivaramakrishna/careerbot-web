/**
 * A section with nothing in it opens to a message and an "Add ..." button; the button opens the section's form. A section
 * with data opens as before. Real ResumeProvider, side panel, editor list and section forms; the network is replaced.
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
const ORDER = vi.hoisted(() => [
  "Personal Info", "Professional Summary", "Skills", "Work Experience", "Education", "Internships", "Projects",
  "Certifications", "Achievements", "Awards", "Volunteering", "Publications", "Patents", "References", "Hobbies",
  "Interests", "Languages", "Service Record", "Vessels Operated", "Ports Experience", "Sea Service Record",
  "Maritime Certifications", "Research Grants", "Editorial Activities", "Conference Presentations",
  "Licenses and Credentials", "Certificates and Clearances", "Bar Admissions and Licenses", "Declaration",
]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import { ENTRY_SECTIONS } from "@/modules/candidate-features/resume-builder/creation/_utils/entrySections";
import { emptySectionText } from "@/modules/candidate-features/resume-builder/creation/_utils/emptySections";

const EMAIL = "ada@example.com";
// A new resume: only a name and one hobby
const resume = () => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "", targetRole: "" },
  skills: [], education: [], workExperience: [], projects: [], internships: [], certifications: [], achievements: [],
  awards: [], volunteering: [], publications: [], patents: [], references: [], interests: [], languages: [],
  hobbies: [{ id: "h1", name: "Chess" }],
  customSections: [{ id: "c1", sectionName: "Strengths", fields: [] }],
});
const EMPTY = [...ORDER.filter((name) => name !== "Personal Info" && name !== "Hobbies"), "Strengths"];

// The fresher template used here calls the summary "Objective"
const titleOf = (section: string) => (section === "Professional Summary" ? "Objective" : section);
const textOf = (section: string) => emptySectionText(section, titleOf(section));
const row = (section: string) => screen.getByText(titleOf(section), { selector: "span" });
const open = async () => {
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 60000 });
  await act(async () => { await new Promise((done) => setTimeout(done, 700)); }); // the provider's 500 ms poll has run
};
const form = () => document.querySelector<HTMLElement>(".inline-section-editor");

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  // A fresher template, which is the one that lists Internships
  localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "t1", name: "Software Fresher" }]));
  localStorage.setItem(`selectedTemplateId_${EMAIL}`, "t1");
  // The resume's own list: every section is on it, empty or not
  localStorage.setItem(`sectionOrder_${EMAIL}_R1`, JSON.stringify([...ORDER, "Strengths"]));
  vi.mocked(getResumeById).mockImplementation(async () => resume() as never);
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("a section with nothing in it", () => {
  it("opens to its message and its Add button, not to the form, and closes again", async () => {
    await open();
    for (const section of EMPTY) {
      const { message, addLabel } = textOf(section);
      fireEvent.click(row(section));
      expect(await screen.findByText(message), section).toBeInTheDocument();
      expect(screen.getByRole("button", { name: addLabel }), section).toBeInTheDocument();
      expect(form(), section).toBeNull();
    }
    fireEvent.click(row("Strengths"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Add Details" })).not.toBeInTheDocument());
    expect(form()).toBeNull();
  }, 600000);

  it("has a message and a button of its own for every section", () => {
    for (const section of ORDER) {
      const { message, addLabel } = emptySectionText(section, section);
      expect(message, section).not.toMatch(/^Nothing added to/);
      expect(addLabel, section).toMatch(/^Add /);
      expect(addLabel, section).not.toBe("Add Details");
    }
    expect(emptySectionText("Certifications", "Certifications")).toEqual({
      message: "No certifications added yet. Add your certifications to showcase your achievements.",
      addLabel: ENTRY_SECTIONS.Certifications.addLabel,
    });
    expect(emptySectionText("Professional Summary", "Objective").addLabel).toBe("Add Objective");
    expect(emptySectionText("Strengths", "Strengths").addLabel).toBe("Add Details");
  });

  it.each([
    "Certifications", "Education", "Internships", "Projects", "Work Experience", "Vessels Operated",
    "Professional Summary", "Strengths",
  ])("%s: the button opens the form, and Cancel brings the button back", async (section) => {
    await open();
    const { addLabel } = textOf(section);
    fireEvent.click(row(section));
    fireEvent.click(await screen.findByRole("button", { name: addLabel }));
    await waitFor(() => expect(form()).not.toBeNull(), { timeout: 60000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 400)); });
    fireEvent.click(within(form()!).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(form()).toBeNull(), { timeout: 60000 });
    expect(await screen.findByRole("button", { name: addLabel })).toBeInTheDocument();
  }, 240000);

  it("Skills: the button opens the small skill form (not the full form), and Cancel brings the button back", async () => {
    await open();
    const { addLabel } = textOf("Skills");
    fireEvent.click(row("Skills"));
    fireEvent.click(await screen.findByRole("button", { name: addLabel }));
    const small = await screen.findByRole("form", { name: "Add skill" });
    expect(form()).toBeNull();
    fireEvent.click(within(small).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "Add skill" })).toBeNull());
    expect(await screen.findByRole("button", { name: addLabel })).toBeInTheDocument();
  }, 240000);
});

describe("the declaration", () => {
  it("shows its items once its form has put the standard text on the resume", async () => {
    await open();
    fireEvent.click(row("Declaration"));
    fireEvent.click(await screen.findByRole("button", { name: "Add Declaration" }));
    await waitFor(() => expect(form()).not.toBeNull(), { timeout: 60000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 400)); });
    fireEvent.click(within(form()!).getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("list", { name: "Declaration items" })).toHaveTextContent("I hereby declare");
  }, 240000);
});

describe("a section with data", () => {
  it("opens to its items as before", async () => {
    await open();
    fireEvent.click(row("Hobbies"));
    expect(await screen.findByRole("list", { name: "Hobbies items" })).toHaveTextContent("Chess");
    expect(screen.queryByText(emptySectionText("Hobbies", "Hobbies").message)).not.toBeInTheDocument();
  }, 240000);
});
