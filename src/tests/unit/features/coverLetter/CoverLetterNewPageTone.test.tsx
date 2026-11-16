/**
 * /cover-letter/new offers all five tones the AI layer accepts, and sends the one the user picks.
 * Confident and Analytical were missing: the builder showed three tone cards and could not send them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

configure({ asyncUtilTimeout: 10_000 });

const VALID_JD = "We are hiring a Senior Backend Engineer to design reliable payment services with product and platform teams.";

const { mockGetParsedJDDetails, mockGenerateMutate, mockParseJDText } = vi.hoisted(() => ({
  mockGetParsedJDDetails: vi.fn(),
  mockGenerateMutate: vi.fn(),
  mockParseJDText: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/api/parserApi", () => ({
  parseJDText: mockParseJDText,
  parseJDFile: vi.fn(),
  parseJDByJob: vi.fn(),
  getParsedJDDetails: mockGetParsedJDDetails,
  getResume: vi.fn().mockResolvedValue({ personalInfo: { full_name: "Ananya Rao" } }),
}));
vi.mock("@/api/resumeApi", () => ({ getResumeById: vi.fn().mockResolvedValue({ personalInfo: { full_name: "Ananya Rao" } }) }));
vi.mock("@/api/extensionApi", () => ({ getExtensionSession: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { debug: vi.fn() } }));
vi.mock("@/api/coverLetterApi", () => ({
  getCoverLetterGenerationProgress: vi.fn(),
  listCoverLetterResumeOptions: vi.fn().mockResolvedValue({ resumes: [] }),
  setDefaultCoverLetterResume: vi.fn(),
}));
vi.mock("@/hooks/useHasParsedResume", () => ({
  useHasParsedResume: () => ({ hasResume: true, isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/hooks/useLatestParsedResume", () => ({
  useLatestParsedResume: () => ({ resume: null, resumeSchemaVersion: "2.0", isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/hooks/useDefaultCoverLetterResume", () => ({
  useDefaultCoverLetterResume: () => ({
    defaultResume: {
      resume_id: "parser-resume",
      source: "parser",
      display_name: "parser default",
      is_user_default: true,
      is_usable_for_cover_letter: true,
    },
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/useDefaultCoverLetterTemplate", () => ({
  useDefaultCoverLetterTemplate: () => ({ defaultTemplate: null, isLoading: false, error: null, refetch: vi.fn(), setDefault: vi.fn() }),
}));
vi.mock("@/hooks/useCoverLetterTemplates", () => ({
  useCoverLetterTemplates: () => ({ templates: [], isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/hooks/useCurrentUserId", () => ({
  useCurrentUserId: () => ({ userId: "user-1", isLoading: false, error: null }),
}));
vi.mock("@/hooks/useGenerateCoverLetter", () => ({
  useGenerateCoverLetter: () => ({ mutate: mockGenerateMutate, retry: vi.fn(), abort: vi.fn(), isLoading: false, data: null, error: null }),
}));
vi.mock("@/components/SignUpModal", () => ({ default: () => null }));
vi.mock("@/app/cover-letter/_components/CoverLetterTemplatePreview", () => ({
  CoverLetterTemplatePreview: () => <div data-testid="template-preview" />,
  CoverLetterTemplatePreviewModal: () => null,
}));

import CoverLetterNewPage from "@/app/cover-letter/new/page";

const toneSection = () => screen.getByRole("heading", { name: "Writing tone" }).parentElement as HTMLElement;
const toneCard = (name: string) => within(toneSection()).getByRole("button", { name: new RegExp(`^${name}`) });

async function fillAndReadyToGenerate() {
  render(<CoverLetterNewPage />);
  const jd = screen.getByPlaceholderText("Paste the full job description here...");
  fireEvent.change(jd, { target: { value: VALID_JD } });
  fireEvent.blur(jd);
  await waitFor(() => expect(mockGetParsedJDDetails).toHaveBeenCalledWith("jd-1"));
  fireEvent.change(screen.getByPlaceholderText("e.g. Globex Corporation"), { target: { value: "Globex" } });
  fireEvent.change(screen.getByPlaceholderText("e.g. Senior Backend Engineer"), { target: { value: "Senior Backend Engineer" } });
  fireEvent.change(screen.getByPlaceholderText("e.g. Bengaluru, India"), { target: { value: "Bengaluru, India" } });
  fireEvent.change(screen.getByPlaceholderText("e.g. Ananya Rao"), { target: { value: "Ananya Rao" } });
}

async function generate() {
  const button = screen.getByRole("button", { name: /generate cover letter/i });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(mockGenerateMutate).toHaveBeenCalled());
  return mockGenerateMutate.mock.calls[0][0] as { body: { options: { tone: string } } };
}

describe("/cover-letter/new writing tone", { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    sessionStorage.clear();
    mockParseJDText.mockResolvedValue({ jd_id: "jd-1" });
    mockGetParsedJDDetails.mockResolvedValue({});
    mockGenerateMutate.mockReturnValue(new Promise(() => undefined));
  });

  it("shows a card for each of the five tones", () => {
    render(<CoverLetterNewPage />);

    for (const label of ["Professional", "Concise", "Warm", "Confident", "Analytical"]) {
      expect(toneCard(label)).toBeInTheDocument();
    }
    expect(within(toneSection()).getAllByRole("button")).toHaveLength(5);
  });

  it("starts on Professional", () => {
    render(<CoverLetterNewPage />);

    expect(toneCard("Professional")).toHaveAttribute("aria-pressed", "true");
    for (const label of ["Concise", "Warm", "Confident", "Analytical"]) {
      expect(toneCard(label)).toHaveAttribute("aria-pressed", "false");
    }
  });

  it("marks only the chosen tone as selected", () => {
    render(<CoverLetterNewPage />);

    fireEvent.click(toneCard("Analytical"));

    expect(toneCard("Analytical")).toHaveAttribute("aria-pressed", "true");
    expect(toneCard("Professional")).toHaveAttribute("aria-pressed", "false");
  });

  it.each([
    ["Professional", "professional"],
    ["Concise", "concise"],
    ["Warm", "warm"],
    ["Confident", "confident"],
    ["Analytical", "analytical"],
  ])("sends %s as options.tone %s", async (label, tone) => {
    await fillAndReadyToGenerate();
    fireEvent.click(toneCard(label));

    const request = await generate();

    expect(request.body.options.tone).toBe(tone);
  });
});
