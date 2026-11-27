/**
 * Opening a saved entry (pencil) must not move it, in any multi-entry section.
 *
 * Reported on Certifications ("edit the first entry, save without changes, it moved") with the note
 * that it may happen in Education, Work Experience, Projects and Internships too. It happened in the
 * section components, which take the open entry out of their list and put it back at the end.
 *
 * Every section below is mounted in the real ResumeProvider (only HTTP is mocked), with three saved
 * entries. The test opens the first entry, then (separately) the middle one, and reads the list the
 * live preview is given. A section added to the editor without being listed here is caught by the
 * last test, which checks this list against the section files.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import fs from "node:fs";
import path from "node:path";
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
import Achievements from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Achievements";
import Awards from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Awards";
import BarAdmissionsAndLicenses from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/BarAdmissionsAndLicenses";
import CertificatesAndClearances from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/CertificatesAndClearances";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import ConferencePresentations from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ConferencePresentations";
import EditorialActivities from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/EditorialActivities";
import Education from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import Hobbies from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Hobbies";
import Interests from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Interests";
import Internships from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Internships";
import Languages from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Languages";
import Licenses from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Licenses";
import MaritimeCertifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/MaritimeCertifications";
import Patents from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Patents";
import PortsExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PortsExperience";
import Projects from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Projects";
import Publications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Publications";
import References from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/References";
import ResearchGrants from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ResearchGrants";
import SeaServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SeaServiceRecord";
import ServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ServiceRecord";
import VesselsOperated from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/VesselsOperated";
import Volunteering from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Volunteering";
import WorkExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience";

/** [file name, component, key of its list in the resume] */
const SECTIONS: Array<[string, ComponentType, string]> = [
  ["Achievements", Achievements, "achievements"],
  ["Awards", Awards, "awards"],
  ["BarAdmissionsAndLicenses", BarAdmissionsAndLicenses, "barAdmissionsAndLicenses"],
  ["CertificatesAndClearances", CertificatesAndClearances, "certificatesAndClearances"],
  ["Certifications", Certifications, "certifications"],
  ["ConferencePresentations", ConferencePresentations, "conferencePresentations"],
  ["EditorialActivities", EditorialActivities, "editorialActivities"],
  ["Education", Education, "education"],
  ["Hobbies", Hobbies, "hobbies"],
  ["Interests", Interests, "interests"],
  ["Internships", Internships, "internships"],
  ["Languages", Languages, "languages"],
  ["Licenses", Licenses, "licenses"],
  ["MaritimeCertifications", MaritimeCertifications, "maritimeCertifications"],
  ["Patents", Patents, "patents"],
  ["PortsExperience", PortsExperience, "portsExperience"],
  ["Projects", Projects, "projects"],
  ["Publications", Publications, "publications"],
  ["References", References, "references"],
  ["ResearchGrants", ResearchGrants, "researchGrants"],
  ["SeaServiceRecord", SeaServiceRecord, "seaServiceRecord"],
  ["ServiceRecord", ServiceRecord, "serviceRecord"],
  ["VesselsOperated", VesselsOperated, "vesselsOperated"],
  ["Volunteering", Volunteering, "volunteering"],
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
const ENTRIES = [1, 2, 3].map(entry);
const IDS = ENTRIES.map((e) => e.id);

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
const Probe = () => {
  latest = useResume();
  return <p data-testid="ready">ready</p>;
};
const idsOf = (key: string): string[] =>
  ((latest.resumeData as unknown as Record<string, Array<{ id?: string }> | undefined>)[key] ?? []).map((e) => e.id ?? "(new)");

describe.each(SECTIONS)("%s: opening a saved entry keeps the order", (_file, Section, key) => {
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

  /** Load the resume, give the section its three entries, then open the section the way the editor does. */
  async function openSection() {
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
      latest.setResumeData((prev) => ({ ...prev, [key]: ENTRIES }) as never);
    });
    await waitFor(() => expect(idsOf(key)).toEqual(IDS));
    view.rerender(tree(true));
    return view;
  }

  it.each([
    ["first", 0],
    ["middle", 2],
  ])("the %s entry", async (_which, buttonIndex) => {
    const { container } = await openSection();

    // each row is [pencil, bin], so button 0 is the first entry's pencil and button 2 the middle one's
    const buttons = container.querySelectorAll("button");
    expect(buttons.length, "the list of saved entries is shown").toBeGreaterThanOrEqual(buttonIndex + 1);
    await act(async () => { fireEvent.click(buttons[buttonIndex]); });

    // the entry is open in the editor...
    expect(container.querySelector("input, textarea"), "the entry opened in the editor").not.toBeNull();
    // ...and the live preview still lists the entries in their saved order
    expect(idsOf(key)).toEqual(IDS);
  });
});

// Stage 5 T2: the section editors live in the resume-builder module (the old folder only held re-export bridges).
const SECTION_DIRS = [
  path.join(process.cwd(), "src/modules/candidate-features/resume-builder/creation/_components/editor/sections"),
];
const sectionSources = () =>
  SECTION_DIRS.flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".tsx")).map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")] as const))
    .filter(([, src]) => !src.includes("@refactor-bridge"));

describe("the list above covers every multi-entry section", () => {
  it("lists each section file that edits several entries", () => {
    const multiEntry = sectionSources()
      .filter(([, src]) => src.includes("editingEntries"))
      .map(([f]) => f.replace(/\.tsx$/, ""))
      .sort();
    expect(SECTIONS.map(([file]) => file).sort()).toEqual(multiEntry);
  });

  it("every section that takes an entry out of its list puts it back in place", () => {
    const offenders = sectionSources()
      // a section writing `[...savedEntries, ...editingEntries...]` appends the open entry to the end
      .filter(([, src]) => /\[\s*\.\.\.savedEntries,\s*\.\.\.editingEntries/.test(src))
      .map(([f]) => f);
    expect(offenders).toEqual([]);
  });
});
