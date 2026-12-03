/**
 * /cover-letter/new offers all five tones the AI layer accepts, and sends the one the user picks.
 * Confident and Analytical were missing: the builder showed three tone cards and could not send them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

configure({ asyncUtilTimeout: 10_000 });

const VALID_JD = "We are hiring a Senior Backend Engineer to design reliable payment services with product and platform teams.";

const { mockGetParsedJDDetails, mockGenerateMutate, mockParseJDText, generateHook } = vi.hoisted(() => ({
  mockGetParsedJDDetails: vi.fn(),
  mockGenerateMutate: vi.fn(),
  mockParseJDText: vi.fn(),
  // The options the page passes to useGenerateCoverLetter, so a test can deliver an error the way the hook would.
  generateHook: { options: undefined as undefined | { onError?: (error: unknown) => void } },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({
  parseJDText: mockParseJDText,
  parseJDFile: vi.fn(),
  parseJDByJob: vi.fn(),
  getParsedJDDetails: mockGetParsedJDDetails,
  getResume: vi.fn().mockResolvedValue({ personalInfo: { full_name: "Ananya Rao" } }),
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ getResumeById: vi.fn().mockResolvedValue({ personalInfo: { full_name: "Ananya Rao" } }) }));
vi.mock("@/modules/b2c/jobs/extensionApi", () => ({ getExtensionSession: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ logger: { debug: vi.fn() } }));
vi.mock("@/modules/b2c/cover-letter/coverLetterApi", () => ({
  getCoverLetterGenerationProgress: vi.fn(),
  listCoverLetterResumeOptions: vi.fn().mockResolvedValue({ resumes: [] }),
  setDefaultCoverLetterResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-core/hooks/useHasParsedResume", () => ({
  useHasParsedResume: () => ({ hasResume: true, isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-core/hooks/useLatestParsedResume", () => ({
  useLatestParsedResume: () => ({ resume: null, resumeSchemaVersion: "2.0", isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterResume", () => ({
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
vi.mock("@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterTemplate", () => ({
  useDefaultCoverLetterTemplate: () => ({ defaultTemplate: null, isLoading: false, error: null, refetch: vi.fn(), setDefault: vi.fn() }),
}));
vi.mock("@/modules/b2c/cover-letter/hooks/useCoverLetterTemplates", () => ({
  useCoverLetterTemplates: () => ({ templates: [], isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/modules/foundation/session-ui/useCurrentUserId", () => ({
  useCurrentUserId: () => ({ userId: "user-1", isLoading: false, error: null }),
}));
vi.mock("@/modules/b2c/cover-letter/hooks/useGenerateCoverLetter", () => ({
  useGenerateCoverLetter: (options: { onError?: (error: unknown) => void }) => {
    generateHook.options = options;
    return { mutate: mockGenerateMutate, retry: vi.fn(), abort: vi.fn(), isLoading: false, data: null, error: null };
  },
}));
vi.mock("@/modules/foundation/session-ui/SignUpModal", () => ({ default: () => null }));
vi.mock("@/modules/b2c/cover-letter/components/CoverLetterTemplatePreview", () => ({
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

/** What the generate hook hands the page for a 422 on `field` (see the 422 mapping in coverLetterApi.ts). */
const validationError = (field: string) => ({
  reason: "validation",
  status: 422,
  message: "Validation failed",
  validationErrors: [{ field, message: "Input should be 'professional', 'warm' or 'concise'" }],
});
const deliver = (error: unknown) => act(() => { generateHook.options?.onError?.(error); });

describe("/cover-letter/new writing tone", { timeout: 300_000 }, () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "true");
    vi.clearAllMocks();
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    sessionStorage.clear();
    mockParseJDText.mockResolvedValue({ jd_id: "jd-1" });
    mockGetParsedJDDetails.mockResolvedValue({});
    mockGenerateMutate.mockReturnValue(new Promise(() => undefined));
  });

  afterEach(() => { vi.unstubAllEnvs(); });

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

describe("/cover-letter/new when the backend does not accept the new tones yet", { timeout: 300_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    sessionStorage.clear();
    mockParseJDText.mockResolvedValue({ jd_id: "jd-1" });
    mockGetParsedJDDetails.mockResolvedValue({});
    mockGenerateMutate.mockReturnValue(new Promise(() => undefined));
  });

  afterEach(() => { vi.unstubAllEnvs(); });

  it("offers only the three tones that were already live while the release flag is off", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "");
    render(<CoverLetterNewPage />);

    expect(within(toneSection()).getAllByRole("button").map((card) => card.textContent)).toEqual([
      expect.stringMatching(/^Professional/),
      expect.stringMatching(/^Concise/),
      expect.stringMatching(/^Warm/),
    ]);
  });

  it("treats any value other than the word true as off", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "1");
    render(<CoverLetterNewPage />);

    expect(within(toneSection()).getAllByRole("button")).toHaveLength(3);
  });

  it("tells the user the chosen tone was refused, and goes back to Professional so the next try can work", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "true");
    render(<CoverLetterNewPage />);
    fireEvent.click(toneCard("Analytical"));

    deliver(validationError("options.tone"));

    expect(screen.getByText(/The Analytical tone isn't available yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/highlighted fields/i)).not.toBeInTheDocument();
    expect(toneCard("Professional")).toHaveAttribute("aria-pressed", "true");
    expect(toneCard("Analytical")).toHaveAttribute("aria-pressed", "false");
  });

  it("recognises the tone field however the backend names it", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "true");
    render(<CoverLetterNewPage />);
    fireEvent.click(toneCard("Confident"));

    deliver(validationError("tone"));

    expect(screen.getByText(/The Confident tone isn't available yet/i)).toBeInTheDocument();
    expect(toneCard("Professional")).toHaveAttribute("aria-pressed", "true");
  });

  it("leaves the choice alone when the refused field is not the tone", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "true");
    render(<CoverLetterNewPage />);
    fireEvent.click(toneCard("Analytical"));

    deliver(validationError("options.candidate_note"));

    expect(screen.getByText(/highlighted fields/i)).toBeInTheDocument();
    expect(toneCard("Analytical")).toHaveAttribute("aria-pressed", "true");
  });

  it("does not blame the tone when a tone that was always accepted is refused for another reason", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "true");
    render(<CoverLetterNewPage />);
    fireEvent.click(toneCard("Warm"));

    deliver(validationError("options.tone"));

    expect(screen.getByText(/highlighted fields/i)).toBeInTheDocument();
    expect(toneCard("Warm")).toHaveAttribute("aria-pressed", "true");
  });
});
