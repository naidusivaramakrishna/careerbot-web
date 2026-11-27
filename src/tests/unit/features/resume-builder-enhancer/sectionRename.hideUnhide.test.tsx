/**
 * Rename "Hobbies" to "Hobby", hide it, unhide it: it is "Hobby" everywhere the whole time - in the editor list, on its
 * hidden row, after it is shown again, and in Customize > Section Order.
 * Real ResumeProvider, side panel and editor list; only the network is replaced.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/resumeApi")>()),
  getResumeById: vi.fn(),
  deleteResumeSection: vi.fn(async () => ({})),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  getTemplatesByCategory: vi.fn(async () => []),
  getTemplateCategories: vi.fn(async () => []),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary", "Skills", "Work Experience", "Education"]),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import { peekSectionTitles } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";

const EMAIL = "ada@example.com";
const resume = {
  id: "R1",
  personalInfo: { fullname: "Ada", email: EMAIL, phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [], certifications: [], achievements: [], volunteering: [],
  references: [], internships: [], awards: [], interests: [], languages: [], publications: [], customSections: [],
  hobbies: [{ id: "h1", name: "Chess" }],
};

const pause = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
const open = async () => {
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Options for Hobbies" })).toBeInTheDocument(), { timeout: 15000 });
  await pause(700); // the provider's 500 ms poll has run
};
const menu = (section: string, item: string) => {
  fireEvent.click(screen.getByRole("button", { name: `Options for ${section}` }));
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
};
const rename = (from: string, to: string) => {
  menu(from, "Rename");
  fireEvent.change(screen.getByLabelText("Section name"), { target: { value: to } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
};
const addArea = () => screen.getByRole("region", { name: "Additional resume sections" });
const openAddArea = () => {
  const toggle = within(addArea()).getByRole("button", { name: /Add New Sections/ });
  if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
};
const offered = () => within(addArea()).queryAllByRole("button").map((b) => b.textContent ?? "").filter((t) => !t.includes("Add New Sections"));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(resume) as never);
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("a renamed section keeps its new name through hide and add back", () => {
  it("Hobbies renamed to Hobby is 'Hobby' on its hidden row, in the list again, and in Section Order", async () => {
    await open();
    rename("Hobbies", "Hobby");
    expect(screen.getByRole("button", { name: "Options for Hobby" })).toBeInTheDocument();

    menu("Hobby", "Hide Section");
    await pause(100);
    expect(screen.getByText("Hobby (hidden)")).toBeInTheDocument();
    expect(screen.queryByText(/Hobbies/)).not.toBeInTheDocument(); // the reported bug: the old name

    menu("Hobby", "Unhide Section");
    await pause(700);
    expect(screen.queryByText("Hobby (hidden)")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Options for Hobby" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Options for Hobbies" })).not.toBeInTheDocument();

    menu("Hobby", "Go to Templates");
    fireEvent.click(screen.getByRole("button", { name: "Section Order" }));
    expect(screen.getByRole("button", { name: "Drag to move Hobby" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Drag to move Hobbies" })).not.toBeInTheDocument();
    expect(peekSectionTitles(EMAIL, "R1")).toEqual({ Hobbies: "Hobby" });
  }, 60000);

  it("a hidden section's name cannot be taken by another section", async () => {
    await open();
    rename("Hobbies", "Pastimes");
    menu("Pastimes", "Hide Section");
    await pause(100);
    rename("Education", "pastimes");
    expect(screen.getByRole("alert")).toHaveTextContent("Another section already uses this name.");
  }, 60000);

  it("a deleted section takes its new name with it: added again, it has its own name", async () => {
    await open();
    rename("Hobbies", "Pastimes");
    rename("Education", "Studies"); // another section's name stays
    menu("Pastimes", "Delete Section");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Options for Pastimes" })).not.toBeInTheDocument(), { timeout: 15000 });
    expect(peekSectionTitles(EMAIL, "R1")).toEqual({ Education: "Studies" });
    openAddArea();
    expect(offered().some((t) => t.startsWith("Hobbies"))).toBe(true);
    expect(offered().some((t) => t.startsWith("Pastimes"))).toBe(false);
  }, 60000);

  it("goes back to the default name everywhere when the name is cleared", async () => {
    await open();
    rename("Hobbies", "Hobby");
    rename("Hobby", "");
    menu("Hobbies", "Hide Section");
    await pause(100);
    expect(screen.getByText("Hobbies (hidden)")).toBeInTheDocument();
  }, 60000);
});
