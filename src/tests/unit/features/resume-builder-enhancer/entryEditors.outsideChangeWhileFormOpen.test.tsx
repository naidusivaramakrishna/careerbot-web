/**
 * An outside change (an enhancer fix, an entry the server added) that reaches the resume while a section's form has text
 * in it must survive the next keystroke, in every section that keeps its own list of entries.
 *
 * Reported by the PR review: with an entry open for editing, an outside change that also added or removed an entry was
 * dropped (the editor could not find its form's entry at the same position any more), and the next keystroke wrote the
 * old list back over it. And in Education, typing a new entry identical to an id-less saved entry removed the saved one
 * (Education drops repeated entries from its list, so the resume's list had no separate copy of the form's entry).
 *
 * Mounted in the real ResumeProvider; only HTTP is mocked.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ComponentType } from "react";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  deleteResumeSectionItem: vi.fn(),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
  deleteSectionItemFromEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary"]),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import Education from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import Internships from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Internships";
import Projects from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Projects";
import WorkExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience";

/** The sections that use adoptResumeEntriesAroundOpenForm: [file name, component, key of its list in the resume]. */
const SECTIONS: Array<[string, ComponentType, string]> = [
  ["Certifications", Certifications, "certifications"],
  ["Education", Education, "education"],
  ["Internships", Internships, "internships"],
  ["Projects", Projects, "projects"],
  ["WorkExperience", WorkExperience, "workExperience"],
];

/** Every field any section looks at to decide an entry is real, filled in, so no entry is dropped as empty. */
const entry = (i: number) => ({
  id: `e${i}`,
  name: `Name ${i}`, title: `Title ${i}`, description: `Description ${i}`, date: "Jan 24",
  issuedBy: `Issuer ${i}`, year: "2024", expiryDate: "", credentialId: `ID${i}`,
  school: `School ${i}`, degree: `Degree ${i}`, startDate: "Jan 20", endDate: "Jan 22",
  company: `Company ${i}`, role: `Role ${i}`, location: `Place ${i}`, organization: `Org ${i}`,
  technologies: [`Tech ${i}`], link: "",
  relation: `Relation ${i}`, contact: `contact${i}@example.com`,
  conferenceName: `Conf ${i}`, activityType: `Activity ${i}`, organizationJournal: `Journal ${i}`,
  certificateType: `Type ${i}`, issuingAuthority: `Authority ${i}`,
  portName: `Port ${i}`, region: `Region ${i}`, grantTitle: `Grant ${i}`, fundingAgency: `Agency ${i}`,
  currentRank: `Rank ${i}`, rankProgression: `Progression ${i}`, totalSeaService: `${i}y`, licenseType: `Lic ${i}`,
  vesselType: `Vessel ${i}`, vesselSize: `${i}000`, crewSize: `${i}0`, tenure: `${i}y`,
  service: `Service ${i}`, batch: `Batch ${i}`, serviceNumber: `SN${i}`, currentDesignation: `Desig ${i}`, currentPosting: `Post ${i}`,
  publicationName: `Publication ${i}`, proficiency: "Fluent",
});

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
const Probe = () => {
  latest = useResume();
  return <p data-testid="ready">ready</p>;
};
type Listed = { id?: string; description?: string; school?: string };
const listOf = (key: string): Listed[] => ((latest.resumeData as unknown as Record<string, Listed[] | undefined>)[key] ?? []);
const idsOf = (key: string): string[] => listOf(key).map((e) => e.id ?? "(new)");

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  localStorage.setItem("current_resume_id", "enhanced-1");
  vi.mocked(getEnhancedResume).mockResolvedValue({
    id: "enhanced-1",
    enhanced_data: {
      personalInfo: { fullname: "Avery", email: "avery@example.com", phone: "+14155550101", location: "Remote" },
      professionalSummary: { summary: "Summary", targetRole: "Engineer" },
    },
  } as never);
});
afterEach(() => cleanup());

/** Load the resume, give the section its entries, then open the section the way the editor does. */
async function openSection(Section: ComponentType, key: string, entries: unknown[]) {
  const tree = (open: boolean) => (
    <ResumeProvider resumeId="enhanced-1" source="enhanced">
      <Probe />
      {open && <Section />}
    </ResumeProvider>
  );
  const view = render(tree(false));
  await screen.findByTestId("ready");
  await waitFor(() => expect(latest.resumeData.personalInfo.fullname).toBe("Avery"));
  await act(async () => {
    latest.setResumeData((prev) => ({ ...prev, [key]: entries }) as never);
  });
  view.rerender(tree(true));
  return view;
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });

describe.each(SECTIONS)("%s: an outside change while an entry is open for editing", (_file, Section, key) => {
  it("survives the next keystroke when it also added an entry", async () => {
    const entries = [1, 2, 3].map(entry);
    const { container } = await openSection(Section, key, entries);
    await waitFor(() => expect(idsOf(key)).toEqual(["e1", "e2", "e3"]));

    // open the middle entry (each row is [pencil, bin]) and type into its first field
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const field = () => container.querySelector("input") as HTMLInputElement;
    expect(field(), "the entry opened in the editor").not.toBeNull();
    fireEvent.change(field(), { target: { value: `${field().value} edited` } });
    await settle();

    // from outside: a fix rewrites e3's description and the server adds e4
    await act(async () => {
      latest.setResumeData((prev) => {
        const list = (prev as unknown as Record<string, Listed[]>)[key];
        return { ...prev, [key]: [...list.map((e) => (e.id === "e3" ? { ...e, description: "Fixed from outside" } : e)), entry(4)] } as never;
      });
    });
    await settle();

    // the next keystroke must not write the list from before the outside change back
    fireEvent.change(field(), { target: { value: `${field().value} again` } });
    await settle();
    expect(idsOf(key)).toEqual(["e1", "e2", "e3", "e4"]);
    expect(listOf(key).find((e) => e.id === "e3")?.description).toBe("Fixed from outside");
  }, 60000);

  it("keeps the resume's order when the outside change added an entry in front of the open one", async () => {
    const entries = [1, 2, 3].map(entry);
    const { container } = await openSection(Section, key, entries);
    await waitFor(() => expect(idsOf(key)).toEqual(["e1", "e2", "e3"]));

    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const field = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(field(), { target: { value: `${field().value} edited` } });
    await settle();

    // from outside: e0 is added in front, and a fix rewrites e3's description
    await act(async () => {
      latest.setResumeData((prev) => {
        const list = (prev as unknown as Record<string, Listed[]>)[key];
        return { ...prev, [key]: [entry(0), ...list.map((e) => (e.id === "e3" ? { ...e, description: "Fixed from outside" } : e))] } as never;
      });
    });
    await settle();

    fireEvent.change(field(), { target: { value: `${field().value} again` } });
    await settle();
    // the open entry (e2) stays between e1 and e3, and nothing is lost
    expect(idsOf(key)).toEqual(["e0", "e1", "e2", "e3"]);
    expect(listOf(key).find((e) => e.id === "e3")?.description).toBe("Fixed from outside");
  }, 60000);

  it("loses nothing when the open entry is moved from outside and another fix follows", async () => {
    const entries = [1, 2, 3].map(entry);
    const { container } = await openSection(Section, key, entries);
    await waitFor(() => expect(idsOf(key)).toEqual(["e1", "e2", "e3"]));

    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const field = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(field(), { target: { value: `${field().value} edited` } });
    await settle();

    // from outside: the open entry (e2) is moved to the front, nothing else changes
    await act(async () => {
      latest.setResumeData((prev) => {
        const list = (prev as unknown as Record<string, Listed[]>)[key];
        return { ...prev, [key]: [list[1], list[0], list[2]] } as never;
      });
    });
    await settle();
    // then a fix rewrites e1's description
    await act(async () => {
      latest.setResumeData((prev) => {
        const list = (prev as unknown as Record<string, Listed[]>)[key];
        return { ...prev, [key]: list.map((e) => (e.id === "e1" ? { ...e, description: "Fixed from outside" } : e)) } as never;
      });
    });
    await settle();

    fireEvent.change(field(), { target: { value: `${field().value} again` } });
    await settle();
    expect(idsOf(key)).toEqual(["e2", "e1", "e3"]);
    expect(listOf(key).find((e) => e.id === "e1")?.description).toBe("Fixed from outside");
  }, 60000);
});

describe("Education: a new entry typed identical to an id-less saved entry", () => {
  const twin = { school: "Same College", degree: "B.Sc", startDate: "", endDate: "", scoreValue: "" };

  it("leaves the saved entry in the resume while typing and after Back", async () => {
    const { container } = await openSection(Education, "education", [entry(1), twin]);
    await waitFor(() => expect(listOf("education").length).toBe(2));

    fireEvent.click(screen.getByText("Add education"));
    fireEvent.change(await screen.findByPlaceholderText("School Name"), { target: { value: "Same College" } });
    await settle();
    fireEvent.change(screen.getByPlaceholderText("Bachelor's, Master's, etc."), { target: { value: "B.Sc" } });
    await settle();
    // the saved twin and the form's entry are both in the resume
    expect(listOf("education").map((e) => e.school)).toEqual(["School 1", "Same College", "Same College"]);

    // Back closes the form: only the form's entry goes
    const back = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Back"));
    expect(back, "the form has a Back button").toBeTruthy();
    await act(async () => { fireEvent.click(back!); });
    await settle();
    expect(listOf("education").map((e) => e.school)).toEqual(["School 1", "Same College"]);
  }, 60000);
});
