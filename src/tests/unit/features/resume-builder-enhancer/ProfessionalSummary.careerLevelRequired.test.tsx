/**
 * Regression test for a requested workflow change: Career Level (Fresher / Experienced) must have NO default selection,
 * and, since AI Writer's prompt materially differs by level (years of experience, metrics, tone), generating suggestions
 * must require an explicit choice, the same way it already requires Target Role.
 * Previously careerLevel defaulted to "experienced", so a user who never touched the choice silently got that prompt
 * without ever choosing it.
 *
 * The level is now asked in the "Tailor your summary" popup (AB#2928) instead of an inline toggle; the rule is the same
 * and these are the original four checks against it.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, configure, render, screen, fireEvent, within } from "@testing-library/react";
// Load-tolerant waits (AB#3513): under a full combined vitest run on a busy machine the first render can take
// more than the 1 s findBy/waitFor default and the 5 s test default; the awaited conditions are unchanged.
configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 60_000 });
import "@testing-library/jest-dom";

const mockGenerateSuggestions = vi.fn();

vi.mock("@/modules/foundation/http/http", () => ({ default: {}, httpClient: {} }));
vi.mock("@/modules/foundation/tracing", () => ({
  logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn(),
}));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary"]),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useAISuggestions", () => ({
  useAISuggestions: () => ({
    loadingIndex: null,
    suggestions: {},
    activePopup: null,
    setActivePopup: vi.fn(),
    generateSuggestions: mockGenerateSuggestions,
  }),
}));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import ProfessionalSummary from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ProfessionalSummary";

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
const Consumer = () => {
  latest = useResume();
  return (
    <>
      <p>Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>
      <ProfessionalSummary />
    </>
  );
};

const ROLE_PLACEHOLDER = "e.g., Frontend Developer, Data Analyst";
const writer = () => screen.getByRole("button", { name: /AI Writer/ });
const dialog = () => screen.queryByRole("dialog");
const generate = () => screen.getByRole("button", { name: "Generate summaries" });
const level = (name: string) => within(screen.getByRole("radiogroup", { name: "Your experience" })).getByRole("radio", { name: new RegExp(name) });
const year = (text: string) => within(screen.getByRole("radiogroup", { name: "Years of experience" })).getByRole("radio", { name: text });

async function open(role = "QA Automation Engineer") {
  render(
    <ResumeProvider resumeId="enhanced-1" source="enhanced">
      <Consumer />
    </ResumeProvider>,
  );
  await screen.findByText("Name: Bhavana");
  if (role) {
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText(ROLE_PLACEHOLDER), { target: { value: role } });
    });
  }
}

describe("ProfessionalSummary - Career Level has no default and is required for AI Writer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.mocked(getEnhancedResume).mockResolvedValue({
      id: "enhanced-1",
      enhanced_data: {
        personalInfo: { fullname: "Bhavana", email: "bhavana@example.com" },
        professionalSummary: { summary: "", targetRole: "" },
      },
    } as never);
    // jsdom doesn't implement Element.scrollTo -- AI Writer scrolls the Summary box into view on a successful click
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  });

  it("renders no level as selected by default", async () => {
    await open("AI Engineer");
    fireEvent.click(writer());
    for (const name of ["Fresher", "Intern", "Experienced"]) {
      expect(level(name)).toHaveAttribute("aria-checked", "false");
    }
  });

  it("blocks AI Writer when no Career Level is selected, even with a Target Role filled in", async () => {
    await open("AI Engineer");
    fireEvent.click(writer());

    expect(generate()).toBeDisabled();
    fireEvent.click(generate());
    expect(mockGenerateSuggestions).not.toHaveBeenCalled();
  });

  it("allows AI Writer once both Target Role and Career Level are set (Experienced)", async () => {
    await open("AI Engineer");
    fireEvent.click(writer());
    fireEvent.click(level("Experienced"));
    fireEvent.click(year("5"));
    fireEvent.click(generate());

    expect(mockGenerateSuggestions).toHaveBeenCalledTimes(1);
    const [, prompt] = mockGenerateSuggestions.mock.calls[0];
    expect(prompt).toContain("EXPERIENCED professional");
  });

  it("reflects Fresher in the generated prompt when that level is selected", async () => {
    await open("AI Engineer");
    fireEvent.click(writer());
    fireEvent.click(level("Fresher"));
    fireEvent.click(generate());

    expect(mockGenerateSuggestions).toHaveBeenCalledTimes(1);
    const [, prompt] = mockGenerateSuggestions.mock.calls[0];
    expect(prompt).toContain("FRESHER or RECENT GRADUATE");
  });
});
