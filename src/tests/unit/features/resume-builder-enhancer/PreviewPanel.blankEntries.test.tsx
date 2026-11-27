/**
 * The preview showed "Internships" for a resume with none: a heading over an empty body. The templates draw a
 * section whenever its list is not empty, and a list could hold a blank entry (older stored data, a parser's empty
 * object). The preview hands the templates the resume without its blank entries.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import PreviewPanel from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import { useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { withoutBlankEntries } from "@/modules/candidate-features/resume-core/blankEntries";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, setCanonicalScore: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: 0, breakdown: {} }),
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ downloadResume: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ downloadEnhancedResume: vi.fn() }));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: vi.fn().mockResolvedValue({ email: "t@example.com" }) }));
vi.mock("@/modules/candidate-features/resume-builder/careerLevelDetection", () => ({ detectCareerLevel: vi.fn(() => "mid") }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_utils/enhancedScore", () => ({ getEnhancedCurrentScore: vi.fn(() => 0) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive", () => ({ default: () => null }));
// The template the preview uses by default: it reports what it was given
vi.mock("@/modules/candidate-features/resume-builder/templates/Template2", () => ({
  default: ({ data }: { data: Record<string, unknown[]> }) => (
    <div data-testid="given">
      <span data-testid="internships">{JSON.stringify(data.internships)}</span>
      <span data-testid="projects">{JSON.stringify(data.projects)}</span>
    </div>
  ),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template3", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/templates/Template4", () => ({ default: () => null }));

const BLANK_INTERNSHIP = { company: "", role: "", startDate: "", endDate: "", currentlyWorking: false, description: "", technologies: [] };

const panel = () => (
  <PreviewPanel hideToolbar isTemplateSidebarOpen={false} onTabClick={() => {}} resumeId="r1" isEnhancedResume={false} />
);
const settle = () => act(async () => { await Promise.resolve(); });

const showResume = (resumeData: Record<string, unknown>) => vi.mocked(useResume).mockReturnValue({
  selectedTemplate: "clean_simple", resumeData, resumeStyle: {}, enhancedAtsScore: null,
  enhancedSuggestions: [], enhancedDataVersion: 0, resumeSavedVersion: 0, sectionOrder: ["Personal Info", "Internships"], previewCatalogueKey: null,
} as never);

describe("preview of a resume with a blank entry in a list section", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gives the template no internship when the only entry is blank, so no Internships heading is drawn", async () => {
    showResume({ internships: [BLANK_INTERNSHIP], projects: [] });
    render(panel());
    await settle();

    expect(JSON.parse(screen.getByTestId("internships").textContent ?? "null")).toEqual([]);
  });

  it("keeps the real entries and drops only the blank ones", async () => {
    showResume({
      internships: [BLANK_INTERNSHIP, { id: "i1", company: "Acme", role: "Intern" }],
      projects: [{ title: "Quiz app" }, {}],
    });
    render(panel());
    await settle();

    expect(JSON.parse(screen.getByTestId("internships").textContent ?? "null")).toEqual([{ id: "i1", company: "Acme", role: "Intern" }]);
    expect(JSON.parse(screen.getByTestId("projects").textContent ?? "null")).toEqual([{ title: "Quiz app" }]);
  });

  it("does not change what the editor holds: only the preview's copy is cleaned", async () => {
    const resumeData = { internships: [BLANK_INTERNSHIP], projects: [] };
    showResume(resumeData);
    render(panel());
    await settle();

    expect(resumeData.internships).toHaveLength(1);
  });
});

/** The real template, to show the symptom itself: the heading appears with the data it is given. */
describe("the template itself", () => {
  const emptyResume = () => ({
    personalInfo: { fullname: "Avery Builder", email: "avery@example.com", phone: "1234567890", location: "" },
    professionalSummary: { summary: "", targetRole: "" },
    education: [], workExperience: [], projects: [], skills: [], certifications: [], certificatesAndClearances: [],
    internships: [], languages: [], achievements: [], volunteering: [], references: [], awards: [], hobbies: [],
    interests: [], publications: [], patents: [], customSections: [], declaration: "", licenses: [],
    vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [], researchGrants: [],
    editorialActivities: [], conferencePresentations: [],
    categorizedSkills: { programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] },
  });
  const style = { fontFamily: "arial", nameFontSize: "20px", headingFontSize: "12px", bodyFontSize: "10px", bold: false, italic: false, lineSpacing: "1.3", headingColor: "#000000", bodyColor: "#374151" };
  const renderReal = async (data: ReturnType<typeof emptyResume>) => {
    // the mock above stands in for Template2 in the panel; here the real one is wanted
    const actual = await vi.importActual<{ default: unknown }>("@/modules/candidate-features/resume-builder/templates/Template2");
    const Template2 = actual.default as React.FC<Record<string, unknown>>;
    return render(<Template2 data={withoutBlankEntries(data)} style={style} sectionOrder={["Personal Info", "Internships"]} domainFamily="software_engineering" careerLevel="Fresher" />);
  };

  it("draws no Internships heading for a resume with no internship, even when the list holds a blank entry", async () => {
    const data = emptyResume();
    (data.internships as unknown[]) = [BLANK_INTERNSHIP];

    const view = await renderReal(data);

    expect(within(view.container).queryByText(/internships/i)).not.toBeInTheDocument();
  });

  it("draws the heading and the entry for a real internship", async () => {
    const data = emptyResume();
    (data.internships as unknown[]) = [BLANK_INTERNSHIP, { id: "i1", company: "Acme Corp", role: "Data Intern", startDate: "Jun 2024", endDate: "Aug 2024", description: "Built a dashboard", technologies: [] }];

    const view = await renderReal(data);

    expect(within(view.container).getByText(/internships/i)).toBeInTheDocument();
    expect(within(view.container).getByText(/Data Intern/)).toBeInTheDocument();
  });
});
