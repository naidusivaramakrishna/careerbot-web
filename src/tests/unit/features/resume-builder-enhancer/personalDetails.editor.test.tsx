/**
 * Personal Info in the editor: on load it shows each filled detail with a checkbox; a pencil opens the form with the
 * cursor in that field; unchecking a detail leaves it out of what the preview prints.
 * Real ResumeProvider, side panel, editor list and form; only the network is replaced.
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
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary", "Skills", "Work Experience", "Education"]),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import { peekHiddenPersonal } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenPersonalStorage";

const EMAIL = "ada@example.com";
const resume = {
  id: "R1",
  personalInfo: {
    fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune",
    linkedinUrl: "https://linkedin.com/in/ada", githubUrl: "", portfolioUrl: "", work_mode: "remote",
  },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [], certifications: [], achievements: [], volunteering: [],
  references: [], internships: [], awards: [], interests: [], languages: [], publications: [], customSections: [], hobbies: [],
};

const details = () => screen.getByRole("list", { name: "Personal details" });
const open = async () => {
  const view = render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
    </ResumeProvider>,
  );
  await waitFor(() => expect(within(details()).getByText("Ada Lovelace")).toBeInTheDocument(), { timeout: 15000 });
  return view;
};
const box = (label: string) => screen.getByRole("checkbox", { name: `Show ${label} on the resume` });
const field = (name: string) => document.querySelector<HTMLInputElement>(`.inline-section-editor [name="${name}"]`);
const row = () => screen.getByText("Personal Info", { selector: "span" });

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(resume) as never);
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("Personal Info when the editor opens", () => {
  it("lists each filled detail with a checked box and a pencil, and no form", async () => {
    await open();
    const boxes = within(details()).getAllByRole("checkbox");
    expect(boxes.map((b) => b.getAttribute("aria-label"))).toEqual(
      ["Full Name", "Email", "Phone Number", "Location", "LinkedIn URL", "Work Type"].map((l) => `Show ${l} on the resume`),
    );
    for (const checkbox of boxes) expect(checkbox).toBeChecked();
    expect(within(details()).getByText("+91 9876543210")).toBeInTheDocument();
    expect(within(details()).getByText("Remote")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Location" })).toBeInTheDocument();
    expect(field("fullname")).toBeNull();
    // the other sections are still listed under it
    expect(screen.getByText("Education", { selector: "span" })).toBeInTheDocument();
  }, 60000);

  it("closes and opens the details from its row, without opening the form", async () => {
    await open();
    fireEvent.click(row());
    expect(screen.queryByRole("list", { name: "Personal details" })).not.toBeInTheDocument();
    expect(field("fullname")).toBeNull();
    fireEvent.click(row());
    expect(details()).toBeInTheDocument();
  }, 60000);
});

describe("a pencil opens the form at its field", () => {
  it.each([
    ["Location", "location"],
    ["Full Name", "fullname"],
    ["Phone Number", "phone"],
    ["Work Type", "work_mode"],
  ])("%s: the cursor is in that field and its border is highlighted", async (label, name) => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${label}` }));
    await waitFor(() => expect(document.activeElement).toBe(field(name)));
    const framed = field(name)!.closest("[data-phone-field]") ?? field(name)!;
    expect(framed).toHaveAttribute("data-edit-target", "true");
    expect(document.querySelectorAll("[data-edit-target]")).toHaveLength(1);
    act(() => field(name)!.blur());
    expect(document.querySelector("[data-edit-target]")).toBeNull();
  }, 60000);

  it("puts the cursor at the end of the text, and Cancel brings the details back", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Edit Location" }));
    await waitFor(() => expect(document.activeElement).toBe(field("location")));
    expect([field("location")!.selectionStart, field("location")!.selectionEnd]).toEqual([4, 4]);
    expect(screen.queryByRole("list", { name: "Personal details" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(details()).toBeInTheDocument();
    expect(field("location")).toBeNull();
  }, 60000);

  it("shows the new value after it is edited", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Edit Location" }));
    await waitFor(() => expect(field("location")).not.toBeNull());
    fireEvent.change(field("location")!, { target: { value: "Hyderabad" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(within(details()).getByText("Hyderabad")).toBeInTheDocument();
  }, 60000);

  it("Edit Section in the menu opens the same form", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Options for Personal Info" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit Section" }));
    await waitFor(() => expect(field("fullname")).not.toBeNull());
  }, 60000);
});

describe("unchecking a detail", () => {
  it("is kept for this resume, after a reload too, and the value is not changed", async () => {
    await open();
    fireEvent.click(box("Phone Number"));
    expect(box("Phone Number")).not.toBeChecked();
    expect(peekHiddenPersonal(EMAIL, "R1")).toEqual(["phone"]);
    expect(within(details()).getByText("+91 9876543210")).toBeInTheDocument(); // still listed, to check again
    cleanup();
    await open();
    expect(box("Phone Number")).not.toBeChecked();
    expect(box("Email")).toBeChecked();
  }, 60000);

  it("checking it again prints it again", async () => {
    await open();
    fireEvent.click(box("Email"));
    fireEvent.click(box("Email"));
    expect(box("Email")).toBeChecked();
    expect(peekHiddenPersonal(EMAIL, "R1")).toEqual([]);
  }, 60000);

  it("is only for this resume and this account", async () => {
    await open();
    fireEvent.click(box("Location"));
    expect(peekHiddenPersonal(EMAIL, "R2")).toEqual([]);
    expect(peekHiddenPersonal("other@example.com", "R1")).toEqual([]);
  }, 60000);
});
