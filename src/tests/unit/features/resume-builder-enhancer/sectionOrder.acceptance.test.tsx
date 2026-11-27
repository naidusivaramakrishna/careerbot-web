/**
 * AB#3248, the product owner's rule, as acceptance tests (real ResumeProvider + real ResumeSide, only the editor's
 * cards are replaced by a probe that lists the main section list and "Add New Sections"):
 *
 *   "the sections that appear in the resume template are the only ones that appear in the active editor; the remaining
 *    sections stay below (Add New Section). After the user adds a section it goes UP into the active editor section."
 *
 * The list is the resume's own saved list: every template section is in it (even one with no data yet), a section the
 * user removed waits below under "Add New Sections" and does not print, and adding it moves it back up.
 *
 * a) main list = template sections (+ what the user added), the rest below
 * b) add Achievements: it moves up        c) delete it: it moves back below
 * d) open B, edit it, reopen A: Achievements is still below
 * e) the same inside ONE mounted provider switching resume ids A -> B -> A
 * f) a resume opened for the first time takes the template order; a template picked for X applies to X
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const TEMPLATE = vi.hoisted(() => ["Personal Info", "Professional Summary", "Skills", "Work Experience", "Education"]);
const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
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
  default: (p: {
    sections: { name: string; ai: boolean }[];
    extraSections: { name: string; ai: boolean }[];
    handleAddSection: (s: { name: string; ai: boolean }) => void;
    handleDeleteSection: (index: number) => void;
  }) => (
    <div>
      <ul data-testid="main">{p.sections.map((s) => <li key={s.name}>{s.name}</li>)}</ul>
      <ul data-testid="below">{p.extraSections.map((s) => <li key={s.name}>{s.name}</li>)}</ul>
      <button onClick={() => p.handleAddSection({ name: "Achievements", ai: true })}>add Achievements</button>
      <button onClick={() => p.handleAddSection({ name: "Languages", ai: false })}>add Languages</button>
      <button onClick={() => p.handleDeleteSection(p.sections.findIndex((s) => s.name === "Achievements"))}>delete Achievements</button>
    </div>
  ),
}));

import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import {
  applyTemplateSectionOrder,
  peekRemovedSections,
  peekSectionOrder,
  seedSectionOrder,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";
/** What the editor lists for a resume opened for the first time: the template's sections. */
const MAIN = TEMPLATE;

const resume = (id: string) => ({
  id,
  personalInfo: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
});

const Harness = ({ resumeId }: { resumeId: string }) => (
  <ResumeProvider resumeId={resumeId}>
    <ResumeSide resumeId={resumeId} />
  </ResumeProvider>
);

const names = (testId: "main" | "below") =>
  Array.from(screen.getByTestId(testId).querySelectorAll("li")).map((li) => li.textContent);
const click = (label: string) => act(() => { fireEvent.click(screen.getByText(label)); });
const pause = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
/** The resume is open and loaded: the provider has loaded its data and the sidebar shows the main list. */
const opened = async (mainShouldStartWith = "Personal Info") => {
  await waitFor(() => expect(names("main")[0]).toBe(mainShouldStartWith));
  await pause(50);
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem("userEmail", EMAIL);
  vi.mocked(getResumeById).mockImplementation(async (id: string) => resume(id) as never);
});

describe("a) the main list is the template's sections; the rest stay below", () => {
  it("a resume opened for the first time lists only the template sections, and every other section is offered below", async () => {
    render(<Harness resumeId="A" />);
    await opened();

    expect(names("main")).toEqual(MAIN);
    for (const extra of ["Achievements", "Awards", "Languages", "Publications", "Projects"]) {
      expect(names("below")).toContain(extra);
      expect(names("main")).not.toContain(extra);
    }
    for (const listed of MAIN) expect(names("below")).not.toContain(listed);
  });
});

describe("b) and c) adding and deleting a section", () => {
  it("add Achievements: it moves up into the main list; delete it: it moves back below", async () => {
    render(<Harness resumeId="A" />);
    await opened();

    click("add Achievements");
    expect(names("main")).toEqual([...MAIN, "Achievements"]);
    expect(names("below")).not.toContain("Achievements");
    expect(peekSectionOrder(EMAIL, "A")).toEqual([...TEMPLATE, "Achievements"]);

    click("delete Achievements");
    expect(names("main")).toEqual(MAIN);
    expect(names("below")).toContain("Achievements");
    expect(peekSectionOrder(EMAIL, "A")).toEqual(TEMPLATE);
  });
});

describe("c2) a removed section stays removed even if the saved resume still has data in it", () => {
  // The server still holds A's achievements (the delete was not saved, or another device saved them): on reload the
  // loader adds back populated sections the order does not name, but not one the user removed by hand.
  it("delete Achievements, reload with its data still saved: it stays below; add it again: it is listed again", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id: string) =>
      ({ ...resume(id), achievements: [{ id: "a1", title: "Hackathon winner" }] }) as never);

    const first = render(<Harness resumeId="A" />);
    await opened();
    await waitFor(() => expect(names("main")).toContain("Achievements"));    // populated, so the loader lists it
    click("delete Achievements");
    expect(names("main")).not.toContain("Achievements");
    expect(Object.keys(peekRemovedSections(EMAIL, "A"))).toEqual(["Achievements"]);
    first.unmount();

    const second = render(<Harness resumeId="A" />);
    await opened();
    await pause(1500);                              // the 500 ms poll has run
    expect(names("main")).not.toContain("Achievements");
    expect(names("below")).toContain("Achievements");

    click("add Achievements");
    expect(names("main")).toContain("Achievements");
    expect(peekRemovedSections(EMAIL, "A")).toEqual({});
    second.unmount();
  }, 60000);
});

describe("d) open A, delete a section, open and edit B, reopen A (the reported steps)", () => {
  it("Achievements is still below in A, and B kept what was done to B", async () => {
    const first = render(<Harness resumeId="A" />);
    await opened();
    click("add Achievements");
    click("delete Achievements");
    first.unmount();

    const second = render(<Harness resumeId="B" />);
    await opened();
    click("add Achievements");                      // B gets Achievements...
    click("add Languages");                         // ...and is edited further
    second.unmount();

    render(<Harness resumeId="A" />);
    await opened();
    await pause(1500);                              // the 500 ms poll has run

    expect(names("main")).toEqual(MAIN);
    expect(names("below")).toContain("Achievements");
    expect(peekSectionOrder(EMAIL, "B")).toEqual([...TEMPLATE, "Achievements", "Languages"]);
  }, 60000);

  it("a section the user added to A and kept is still in A's main list after B was edited", async () => {
    const first = render(<Harness resumeId="A" />);
    await opened();
    click("add Achievements");
    first.unmount();

    const second = render(<Harness resumeId="B" />);
    await opened();
    second.unmount();

    render(<Harness resumeId="A" />);
    await opened();

    expect(names("main")).toEqual([...MAIN, "Achievements"]);
    expect(names("below")).not.toContain("Achievements");
  });
});

describe("e) the same inside one mounted provider: A -> B -> A", () => {
  it("a deleted section stays below in A and a section added in A stays in A, whatever B does", async () => {
    const { rerender } = render(<Harness resumeId="A" />);
    await opened();
    click("add Achievements");
    click("add Languages");
    click("delete Achievements");                   // A = template + Languages

    rerender(<Harness resumeId="B" />);
    await waitFor(() => expect(names("main")).toEqual(MAIN));      // B starts from the template, not from A
    expect(names("below")).toContain("Languages");
    click("add Achievements");                      // B = template + Achievements
    await pause(1300);
    expect(names("main")).toEqual([...MAIN, "Achievements"]);

    rerender(<Harness resumeId="A" />);
    await waitFor(() => expect(names("main")).toEqual([...MAIN, "Languages"]));
    await pause(2300);

    expect(names("main")).toEqual([...MAIN, "Languages"]);
    expect(names("below")).toContain("Achievements");
    expect(names("below")).not.toContain("Languages");
    expect(peekSectionOrder(EMAIL, "A")).toEqual([...TEMPLATE, "Languages"]);
    expect(peekSectionOrder(EMAIL, "B")).toEqual([...TEMPLATE, "Achievements"]);
  }, 60000);
});

describe("f) the order a resume takes when it is first opened", () => {
  it("a template picked for resume X applies to X, not to another resume", async () => {
    const picked = ["Personal Info", "Professional Summary", "Education", "Skills", "Languages"];
    applyTemplateSectionOrder(EMAIL, "X", picked);

    const first = render(<Harness resumeId="X" />);
    await opened();
    expect(names("main")).toEqual(picked);
    expect(names("below")).not.toContain("Languages");
    expect(peekSectionOrder(EMAIL, "X")).toEqual(picked);
    first.unmount();

    render(<Harness resumeId="Y" />);
    await opened();
    expect(names("main")).toEqual(MAIN);
  });

  it("a template picked before any resume exists is taken by the first resume opened, and by no other", async () => {
    const picked = ["Personal Info", "Professional Summary", "Education", "Awards"];
    seedSectionOrder(EMAIL, picked);

    const first = render(<Harness resumeId="N1" />);
    await opened();
    await waitFor(() => expect(names("main")).toEqual(picked));
    expect(peekSectionOrder(EMAIL, "N1")).toEqual(picked);
    first.unmount();

    render(<Harness resumeId="N2" />);
    await opened();
    expect(names("main")).toEqual(MAIN);
  });
});
