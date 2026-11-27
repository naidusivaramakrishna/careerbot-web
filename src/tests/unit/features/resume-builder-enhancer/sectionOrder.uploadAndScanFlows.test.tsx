/**
 * AB#3248 rule on the two ways a resume reaches the editor: an uploaded (parsed) resume in the Resume Builder, and a
 * resume that comes from an ATS scan (enhanced). Real ResumeProvider + real ResumeSide, only the editor's cards are
 * replaced by a probe that lists the main section list and "Add New Sections".
 *
 *   the editor lists the resume's saved list (the template's sections, plus the optional sections the resume has
 *   content in); every other section is offered below in "Add New Sections", and nothing is in both lists.
 *   A section taken out of the list does not print, even when the resume still has data in it.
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
      <button onClick={() => p.handleAddSection({ name: "Work Experience", ai: true })}>add Work Experience</button>
      <button onClick={() => p.handleDeleteSection(p.sections.findIndex((s) => s.name === "Achievements"))}>delete Achievements</button>
    </div>
  ),
}));

import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import {
  applyTemplateSectionOrder,
  peekSectionOrder,
  saveSectionOrder,
  seedSectionOrder,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";

const resume = (id: string) => ({
  id,
  personalInfo: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
});

const Harness = ({ resumeId, source }: { resumeId: string; source?: "enhanced" }) => (
  <ResumeProvider resumeId={resumeId} source={source}>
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


const WITH_DATA = {
  achievements: [{ title: "Smart India Hackathon finalist", description: "Top 10 of 5000 teams" }],
  languages: [{ language: "Telugu", proficiency: "Native" }],
};
const MAIN = TEMPLATE;
const ALL_EXTRAS = ["Achievements", "Awards", "Hobbies", "Interests", "Languages", "Publications", "Patents", "Volunteering", "References"];

describe("uploaded resume (Resume Builder)", () => {
  it("lists the template sections plus the extras the upload has content in; every other extra is below", async () => {
    vi.mocked(getResumeById).mockImplementation(async (id: string) => ({ ...resume(id), ...WITH_DATA }) as never);
    render(<Harness resumeId="U1" />);
    await waitFor(() => expect(names("main")).toContain("Achievements"));
    await pause(1200);                                         // the 500 ms poll has run

    expect(names("main")).toEqual([...MAIN, "Achievements", "Languages"]);
    const below = names("below");
    for (const extra of ALL_EXTRAS.filter((n) => !["Achievements", "Languages"].includes(n))) expect(below).toContain(extra);
    for (const listed of names("main")) expect(below).not.toContain(listed);
  }, 60000);

  it("an upload with no extra content lists only the template sections, all extras below", async () => {
    render(<Harness resumeId="U2" />);
    await opened();
    await pause(1200);
    expect(names("main")).toEqual(MAIN);
    expect(names("below")).not.toContain("Work Experience");
    for (const extra of ALL_EXTRAS) expect(names("below")).toContain(extra);
  }, 60000);
});

describe("resume from an ATS scan (enhanced)", () => {
  const enhanced = (id: string, extra: Record<string, unknown>) => ({
    id,
    display_name: "Ada",
    enhanced_data: {
      personal_info: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
      professional_summary: { summary: "Engineer", target_role: "Dev" },
      education: [], work_experience: [], projects: [], ...extra,
    },
  });

  it("lists the template sections plus the extras the scanned resume has; every other extra is below", async () => {
    vi.mocked(getEnhancedResume).mockImplementation(async (id: string) => enhanced(id, {
      achievements: [{ title: "Smart India Hackathon finalist", description: "Top 10 of 5000 teams" }],
      languages: [{ language: "Telugu", proficiency: "Native" }],
    }) as never);
    render(<Harness resumeId="E1" source="enhanced" />);
    await waitFor(() => expect(names("main")).toContain("Achievements"));
    await pause(1200);

    expect(names("main")).toEqual([...MAIN, "Achievements", "Languages"]);
    for (const extra of ALL_EXTRAS.filter((n) => !["Achievements", "Languages"].includes(n))) expect(names("below")).toContain(extra);
    for (const listed of names("main")) expect(names("below")).not.toContain(listed);
  }, 60000);

  it("a scanned resume with no extra content lists only the template sections", async () => {
    vi.mocked(getEnhancedResume).mockImplementation(async (id: string) => enhanced(id, {}) as never);
    render(<Harness resumeId="E2" source="enhanced" />);
    await opened();
    await pause(1200);
    expect(names("main")).toEqual(MAIN);
    expect(names("below")).not.toContain("Work Experience");
    for (const extra of ALL_EXTRAS) expect(names("below")).toContain(extra);
  }, 60000);
});

describe("a section the user took out of the list does not come back on its own", () => {
  // The user's rule: a section removed from the list sits under "Add New Sections" and does not print, even when the
  // resume still has data in it. Only the user adding it back (or the template listing it) puts it in the list.
  const SPARSE = ["Personal Info", "Professional Summary", "Skills"];
  const content = {
    education: [{ degree: "B.Tech", institution: "RVR & JC", startYear: "2022", endYear: "2026" }],
    workExperience: [{ jobTitle: "Intern", company: "Acme", startDate: "2024-05", endDate: "2024-07" }],
    projects: [{ title: "Netflix clone", description: "React app" }],
  };
  const enhancedWith = (id: string, data: Record<string, unknown>) => ({
    id,
    display_name: "Ada",
    enhanced_data: {
      personal_info: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
      professional_summary: { summary: "Engineer", target_role: "Dev" },
      ...data,
    },
  });
  const CORE = ["Education", "Work Experience", "Projects"];

  it("uploaded resume: Education, Work Experience and Projects that are not in the saved list stay below", async () => {
    seedSectionOrder(EMAIL, SPARSE);
    vi.mocked(getResumeById).mockImplementation(async (id: string) => ({ ...resume(id), ...content }) as never);
    render(<Harness resumeId="S1" />);
    await opened();
    await pause(1200);

    expect(names("main")).toEqual(SPARSE);
    for (const removed of CORE) expect(names("below")).toContain(removed);
  }, 60000);

  it("ATS-scan resume: the same", async () => {
    seedSectionOrder(EMAIL, SPARSE);
    vi.mocked(getEnhancedResume).mockImplementation(async (id: string) => enhancedWith(id, {
      education: content.education, work_experience: content.workExperience, projects: content.projects,
    }) as never);
    render(<Harness resumeId="S2" source="enhanced" />);
    await opened();
    await pause(1200);

    expect(names("main")).toEqual(SPARSE);
    for (const removed of CORE) expect(names("below")).toContain(removed);
  }, 60000);

  it("a section added back by the user returns to the list, and stays there when the resume is reopened", async () => {
    seedSectionOrder(EMAIL, SPARSE);
    vi.mocked(getResumeById).mockImplementation(async (id: string) => ({ ...resume(id), ...content }) as never);
    const first = render(<Harness resumeId="S3" />);
    await opened();
    click("add Work Experience");
    expect(names("main")).toContain("Work Experience");
    expect(names("below")).not.toContain("Work Experience");
    first.unmount();

    render(<Harness resumeId="S3" />);
    await opened();
    await pause(1200);
    expect(names("main")).toContain("Work Experience");
    expect(names("below")).not.toContain("Work Experience");
    expect(names("below")).toContain("Projects");
  }, 60000);
});

describe("a resume opened again with its own saved list", () => {
  const OLD_LAYOUT = ["Personal Info", "Professional Summary", "Skills"];
  const content = {
    education: [{ degree: "B.Tech", institution: "RVR & JC", startYear: "2022", endYear: "2026" }],
    workExperience: [{ jobTitle: "Intern", company: "Acme", startDate: "2024-05", endDate: "2024-07" }],
    projects: [{ title: "Netflix clone", description: "React app" }],
  };

  it("builder resume: the saved list is kept as it is", async () => {
    saveSectionOrder(EMAIL, "OLD1", OLD_LAYOUT);
    vi.mocked(getResumeById).mockImplementation(async (id: string) => ({ ...resume(id), ...content }) as never);
    render(<Harness resumeId="OLD1" />);
    await opened();
    await pause(1200);
    expect(names("main")).toEqual(OLD_LAYOUT);
    for (const removed of ["Education", "Work Experience", "Projects"]) expect(names("below")).toContain(removed);
    expect(peekSectionOrder(EMAIL, "OLD1")).toEqual(OLD_LAYOUT);
  }, 60000);

  it("ATS-scan resume: the same", async () => {
    saveSectionOrder(EMAIL, "OLD2", OLD_LAYOUT);
    vi.mocked(getEnhancedResume).mockImplementation(async (id: string) => ({
      id, display_name: "Ada",
      enhanced_data: {
        personal_info: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
        professional_summary: { summary: "Engineer", target_role: "Dev" },
        education: content.education, work_experience: content.workExperience, projects: content.projects,
      },
    }) as never);
    render(<Harness resumeId="OLD2" source="enhanced" />);
    await opened();
    await pause(1200);
    expect(names("main")).toEqual(OLD_LAYOUT);
    for (const removed of ["Education", "Work Experience", "Projects"]) expect(names("below")).toContain(removed);
  }, 60000);
});

describe("a fresher resume with no work experience (the reported upload)", () => {
  const fresher = (id: string) => ({
    ...resume(id),
    projects: [{ title: "Blind Deblurring Of Text Images", description: "CNN" }],
    certifications: [{ name: "AWS Cloud Practitioner", issuer: "AWS" }],
    internships: [{ role: "Cloud Virtual Intern", company: "AICTE", startDate: "2025-04", endDate: "2025-06" }],
    education: [{ degree: "B.Tech", institution: "RVR & JC", startYear: "2022", endYear: "2026" }],
  });
  const WITHOUT_WORK = ["Personal Info", "Professional Summary", "Skills", "Projects", "Education", "Certifications", "Internships"];

  beforeEach(() => {
    // the Fresher career-level template is the applied one (Internships is a fresher-only section)
    window.localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "t-fresher", name: "Computer Science Engineer Fresher Template" }]));
    window.localStorage.setItem(`selectedTemplateId_${EMAIL}`, "t-fresher");
  });

  it("Work Experience was taken out of the list: it is under Add New Sections, the sections the resume has are listed", async () => {
    seedSectionOrder(EMAIL, WITHOUT_WORK);
    vi.mocked(getResumeById).mockImplementation(async (id: string) => fresher(id) as never);
    render(<Harness resumeId="F1" />);
    await waitFor(() => expect(names("main")).toContain("Internships"));
    await pause(1200);

    expect(names("main")).toEqual(WITHOUT_WORK);
    expect(names("below")).toContain("Work Experience");
  }, 60000);

  it("adding Work Experience from the Add tab lists it, and it is still listed after the resume is reopened", async () => {
    seedSectionOrder(EMAIL, WITHOUT_WORK);
    vi.mocked(getResumeById).mockImplementation(async (id: string) => fresher(id) as never);
    const first = render(<Harness resumeId="F2" />);
    await waitFor(() => expect(names("main")).toContain("Internships"));
    await act(async () => { fireEvent.click(screen.getByText("add Work Experience")); });
    expect(names("main")).toContain("Work Experience");
    expect(names("below")).not.toContain("Work Experience");
    first.unmount();

    render(<Harness resumeId="F2" />);
    await waitFor(() => expect(names("main")).toContain("Internships"));
    await pause(1200);
    expect(names("main")).toContain("Work Experience");
    expect(names("below")).not.toContain("Work Experience");
  }, 60000);

  it("Work Experience added to one resume is not added to another resume", async () => {
    saveSectionOrder(EMAIL, "F3", WITHOUT_WORK);
    saveSectionOrder(EMAIL, "F4", WITHOUT_WORK);
    vi.mocked(getResumeById).mockImplementation(async (id: string) => fresher(id) as never);
    const first = render(<Harness resumeId="F3" />);
    await waitFor(() => expect(names("main")).toContain("Internships"));
    await act(async () => { fireEvent.click(screen.getByText("add Work Experience")); });
    first.unmount();

    render(<Harness resumeId="F4" />);
    await waitFor(() => expect(names("main")).toContain("Internships"));
    await pause(1200);
    expect(names("main")).not.toContain("Work Experience");
    expect(names("below")).toContain("Work Experience");
  }, 60000);
});
