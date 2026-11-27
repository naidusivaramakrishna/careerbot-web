/**
 * An uploaded (parsed) resume often carries sections whose entries are blank: `[{}]`, an entry with an id and every field
 * empty, an object of empty strings. Such a section has nothing to show, so the editor must not list it (the preview
 * already drops those entries, see utils/blankEntries). It is offered under "Add New Sections" like any section the
 * resume does not have. Real ResumeProvider + real ResumeSide, only the editor's cards are replaced by a probe.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";

const TEMPLATE = vi.hoisted(() => ["Personal Info", "Professional Summary", "Skills", "Work Experience", "Education"]);
const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  deleteResumeSection: vi.fn(),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => TEMPLATE) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/Tabs", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/resumeGPT/ResumeGPTTab", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/aiReview/AIReviewTab", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab", () => ({
  blurValidationError: () => null,
  default: (p: { sections: { name: string }[]; extraSections: { name: string }[] }) => (
    <div>
      <ul data-testid="main">{p.sections.map((s) => <li key={s.name}>{s.name}</li>)}</ul>
      <ul data-testid="below">{p.extraSections.map((s) => <li key={s.name}>{s.name}</li>)}</ul>
    </div>
  ),
}));

import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import { peekSectionOrder } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";

const resume = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  personalInfo: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
  ...extra,
});

const names = (testId: "main" | "below") =>
  Array.from(screen.getByTestId(testId).querySelectorAll("li")).map((li) => li.textContent);
const pause = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });

const open = async (id: string, extra: Record<string, unknown>) => {
  vi.mocked(getResumeById).mockImplementation(async (rid: string) => resume(rid, extra) as never);
  render(
    <ResumeProvider resumeId={id}>
      <ResumeSide resumeId={id} />
    </ResumeProvider>,
  );
  await waitFor(() => expect(names("main")[0]).toBe("Personal Info"));
  await pause(1200); // the provider's 500 ms poll has run
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem("userEmail", EMAIL);
});

const BLANK_EXTRAS = {
  certifications: [{ id: "c1", name: "", issuer: "", date: "" }],
  internships: [{}],
  achievements: [{ title: "", description: "" }],
  languages: [{ language: "", proficiency: "" }],
  awards: [{ id: "a1", title: null, issuer: null }],
  volunteering: [""],
};
const OPTIONAL = ["Certifications", "Internships", "Achievements", "Languages", "Awards", "Volunteering"];

describe("an uploaded resume whose optional sections hold only blank entries", () => {
  it("does not list those sections; they are offered under Add New Sections", async () => {
    await open("B1", BLANK_EXTRAS);
    for (const name of OPTIONAL) expect(names("main")).not.toContain(name);
    expect(names("main")).toEqual(TEMPLATE);
    // Internships belong to freshers only (LEVEL_ONLY_SECTIONS): for another level they are offered nowhere.
    for (const name of OPTIONAL.filter((n) => n !== "Internships")) expect(names("below")).toContain(name);
  }, 60000);

  it("does not save a layout of its own for them (a later template choice still applies)", async () => {
    await open("B2", BLANK_EXTRAS);
    expect(peekSectionOrder(EMAIL, "B2")).toBeNull();
  }, 60000);

  it("lists a section that holds a real entry next to blank ones, and not the blank ones", async () => {
    await open("B3", {
      ...BLANK_EXTRAS,
      certifications: [{ id: "c0", name: "", issuer: "" }, { id: "c1", name: "AWS Certified", issuer: "Amazon", date: "" }],
    });
    expect(names("main")).toContain("Certifications");
    for (const name of OPTIONAL.filter((n) => n !== "Certifications")) expect(names("main")).not.toContain(name);
  }, 60000);
});
