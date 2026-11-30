/**
 * Builder (from scratch) score tab: once the AI score is calculated, Improvements are the AI's own suggestions,
 * each with the points it recovers and an Apply button for automatic fixes. Until then (and when the AI's list
 * cannot be had) the rules-based list stays. The breakdown shows the AI's sections under careerbot-ai's names.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

import { ScoreProvider, useScore } from "@/modules/candidate-features/resume-builder/creation/_context/ScoreContext";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";
import { applyBuilderScoreFix, getBuilderScore, getBuilderScoreSuggestions, triggerScoreCalculation } from "@/modules/candidate-features/resume-core/resumeApi";

const { resumeState, reloadResume, previewState } = vi.hoisted(() => ({
  resumeState: { data: {} as Record<string, unknown> },
  reloadResume: vi.fn(),
  // The rules-based suggestions the live preview offers; a test can empty them.
  previewState: { suggestions: [] as Array<Record<string, string>> },
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({
    resumeData: resumeState.data,
    resumeId: "builder-1",
    resumeSource: "builder",
    completionStatus: {},
    enhancedAtsScore: null,
    enhancedSuggestions: [],
    applyAutoFix: vi.fn(),
    undoFix: vi.fn(),
    reloadResumeFromServer: reloadResume,
  }),
}));

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  triggerScoreCalculation: vi.fn(),
  getBuilderScore: vi.fn(),
  getBuilderScoreSuggestions: vi.fn(),
  applyBuilderScoreFix: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({
    score: 30,
    band: "weak",
    breakdown: { contact: 10, summary: 7, education: 15, skills: 6, evidence: 12, metrics: 5, certifications: 3, formatting: 5, achievements: 0, languages: 0, extras: 0 },
    suggestions: previewState.suggestions,
  }),
}));

const mockTrigger = vi.mocked(triggerScoreCalculation);
const mockGetScore = vi.mocked(getBuilderScore);
const mockSuggestions = vi.mocked(getBuilderScoreSuggestions);
const mockApply = vi.mocked(applyBuilderScoreFix);

const COMPLETE_RESUME = {
  personalInfo: { fullname: "Asha Rao", email: "asha@example.com" },
  professionalSummary: { summary: "Backend developer with five years of experience building APIs." },
  education: [{ school: "IIT", degree: "B.Tech" }],
  categorizedSkills: { programming_languages: ["Python"] },
  workExperience: [{ company: "Acme", role: "Engineer" }],
  projects: [{ title: "Resume Parser" }],
  certifications: [{ name: "AWS Certified Solutions Architect" }],
};

// careerbot-ai's section names ("Contact", "Experience", ...), as the backend now stores them
const AI_BREAKDOWN = {
  Contact: { score: 100, max_pts: 5 },
  Experience: { score: 80, max_pts: 25 },
  Skills: { score: 67, max_pts: 16 },
};

const AI_LIST = {
  resume_id: "builder-1",
  score: 74.6,
  suggestions: [
    { suggestion_id: "skills_evidence_gap", section: "Skills", fix_type: "auto", rank: 1, penalty_pts: 5.6, after_example: "Built REST APIs serving 2M requests a day" },
    { suggestion_id: "contact_issue_0", section: "Contact", fix_type: "manual", rank: 2, penalty_pts: 1.75, reason: "Missing LinkedIn profile - strongly recommended" },
  ],
  bulk_suggestions: [],
};

let scoreApi: ReturnType<typeof useScore>;
const Grab = () => { scoreApi = useScore(); return null; };

const renderPanel = (onFixNow?: () => void) =>
  render(<ScoreProvider><Grab /><ScoreTab onFixNow={onFixNow} /></ScoreProvider>);

const calculated = async () => { await act(async () => { scoreApi.setCanonicalScore(75, "2 Nov 2026, 10:00"); }); };

beforeEach(() => {
  vi.clearAllMocks();
  previewState.suggestions = [
    { id: "metrics-add", severity: "info", message: "Add quantified results (numbers, percentages) to achievements", section: "Experience" },
  ];
  resumeState.data = COMPLETE_RESUME;
  mockTrigger.mockResolvedValue({ status: "processing" });
  mockGetScore.mockResolvedValue({ score: 75, status: "completed", section_breakdown: AI_BREAKDOWN } as never);
  mockSuggestions.mockResolvedValue(AI_LIST as never);
  reloadResume.mockResolvedValue(true);
});

describe("ScoreTab — the AI's improvements", () => {
  it("shows the rules-based list until the AI score exists, and asks the AI for nothing", async () => {
    renderPanel();
    // the rules-based list closes its sections until they are clicked
    fireEvent.click(await screen.findByRole("button", { name: /Experience/ }));
    expect(await screen.findByText(/Add quantified results/)).toBeInTheDocument();
    expect(mockSuggestions).not.toHaveBeenCalled();
  });

  it("shows the AI's suggestions with the points each one recovers once the score is calculated", async () => {
    renderPanel();
    await calculated();

    expect(await screen.findByTestId("pending-points")).toHaveTextContent("+5.6 pts");
    expect(mockSuggestions).toHaveBeenCalledWith("builder-1");
    expect(screen.getByText("Built REST APIs serving 2M requests a day")).toBeInTheDocument();
    // the rules-based card is gone: these are the AI's
    expect(screen.queryByText(/Add quantified results/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeInTheDocument();
  });

  it("applies a fix, reloads the resume and shows the points it earned", async () => {
    mockApply.mockResolvedValue({
      success: true, was_applied: true, needs_recalculation: true,
      score_diff: { before: 75, after: 79.2, delta: 4.2 }, resume_changed_fields: ["skills.tools"],
    });
    renderPanel();
    await calculated();
    fireEvent.click(await screen.findByRole("button", { name: /Apply fix:/ }));

    await waitFor(() => expect(reloadResume).toHaveBeenCalledTimes(1));
    expect(mockApply).toHaveBeenCalledWith("builder-1", { suggestion_id: "skills_evidence_gap", fix_type: "auto" });
    expect(await screen.findByTestId("applied-points")).toHaveTextContent("+4.2 pts");
  });

  it("does not reload the resume when the fix was refused, and says why", async () => {
    mockApply.mockResolvedValue({ success: true, was_applied: false, reason: "cannot_save", correction_applied: "This fix cannot be saved yet: the skill 'Go' is removed." });
    renderPanel();
    await calculated();
    fireEvent.click(await screen.findByRole("button", { name: /Apply fix:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("the skill 'Go' is removed");
    expect(reloadResume).not.toHaveBeenCalled();
  });

  it("opens the editor for a manual fix", async () => {
    const onFixNow = vi.fn();
    renderPanel(onFixNow);
    await calculated();
    fireEvent.click(await screen.findByRole("button", { name: /Contact Information/ }));
    fireEvent.click(screen.getByRole("button", { name: /Manually fix: Missing LinkedIn/ }));
    expect(onFixNow).toHaveBeenCalledWith("Personal Info", undefined);
  });

  it("keeps the rules-based list when the AI's list cannot be had", async () => {
    mockSuggestions.mockRejectedValue({ response: { status: 409 } });
    renderPanel();
    await calculated();

    await waitFor(() => expect(mockSuggestions).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: /Experience/ }));
    expect(await screen.findByText(/Add quantified results/)).toBeInTheDocument();
    expect(screen.queryByTestId("pending-points")).not.toBeInTheDocument();
  });

  it("says so when the AI has nothing left to improve and the score is full", async () => {
    mockSuggestions.mockResolvedValue({ ...AI_LIST, suggestions: [], bulk_suggestions: [] } as never);
    renderPanel();
    await act(async () => { scoreApi.setCanonicalScore(100, "2 Nov 2026, 10:00"); });
    expect(await screen.findByText(/No improvements pending/)).toBeInTheDocument();
    expect(screen.queryByText(/Add quantified results/)).not.toBeInTheDocument();
  });

  it("keeps showing the rules-based list when the AI's list is empty but the score is not full", async () => {
    mockSuggestions.mockResolvedValue({ ...AI_LIST, suggestions: [], bulk_suggestions: [] } as never);
    renderPanel();
    await calculated();                                         // 75
    await waitFor(() => expect(mockSuggestions).toHaveBeenCalled());

    expect(screen.queryByText(/No improvements pending/)).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /Experience/ }));
    expect(await screen.findByText(/Add quantified results/)).toBeInTheDocument();
  });

  it("says nothing is left when the AI's list is empty and there is no rules-based suggestion either", async () => {
    mockSuggestions.mockResolvedValue({ ...AI_LIST, suggestions: [], bulk_suggestions: [] } as never);
    previewState.suggestions = [];
    renderPanel();
    await calculated();
    expect(await screen.findByText(/No improvements pending/)).toBeInTheDocument();
  });

  it("asks for the AI's list again when a new score arrives", async () => {
    renderPanel();
    await calculated();
    await waitFor(() => expect(mockSuggestions).toHaveBeenCalledTimes(1));

    await act(async () => { scoreApi.setCanonicalScore(79, "2 Nov 2026, 10:07"); });
    await waitFor(() => expect(mockSuggestions).toHaveBeenCalledTimes(2));
  });
});

describe("ScoreTab — the breakdown shows the AI's sections", () => {
  it("reads the AI's section names (Contact, Experience, ...) and labels them for the user", async () => {
    renderPanel();
    await calculated();

    expect(await screen.findByRole("progressbar", { name: "Contact Information" })).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByRole("progressbar", { name: "Work Experience" })).toHaveAttribute("aria-valuenow", "80");
    expect(screen.getByRole("progressbar", { name: "Skills" })).toHaveAttribute("aria-valuenow", "67");
    // not the rules-based rows
    expect(screen.queryByRole("progressbar", { name: "Impact & Metrics" })).not.toBeInTheDocument();
  });

  it("still reads a score stored with the older camelCase section keys", async () => {
    mockGetScore.mockResolvedValue({ score: 75, status: "completed", section_breakdown: { personalInfo: { score: 90 }, workExperience: { score: 70 } } } as never);
    renderPanel();
    await calculated();

    expect(await screen.findByRole("progressbar", { name: "Contact Information" })).toHaveAttribute("aria-valuenow", "90");
    expect(screen.getByRole("progressbar", { name: "Work Experience" })).toHaveAttribute("aria-valuenow", "70");
  });
});
