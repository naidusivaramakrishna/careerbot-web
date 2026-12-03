/**
 * A fix on a resume the user has edited since the scan needs a fresh scan on the server (about 15 s). While it runs the
 * score on screen is the last confirmed one, so the panel says it is updating, instead of leaving the user to wonder
 * whether the save did anything. The number itself is never replaced by a guess.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";

const { resumeState } = vi.hoisted(() => ({
  resumeState: {
    enhancedAtsScore: {
      final_score: 72.34,
      profile: "Professional",
      section_breakdown: { Keywords: { percentage: 97, weight: 15, deductions: [] } },
    } as Record<string, unknown>,
    enhancedSuggestions: [] as Array<Record<string, unknown>>,
    applyAutoFix: vi.fn(),
    undoFix: vi.fn(),
    scoreUpdating: false as boolean | undefined,
    confirmingSuggestionIds: [] as string[],
    resumeData: {},
    resumeId: "enhanced-1",
    resumeSource: "enhanced",
    completionStatus: {},
  },
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: () => resumeState }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({
    canonicalScore: null, canonicalStatus: "not_calculated", lastCalculatedAt: null,
    setCanonicalScore: vi.fn(), setCanonicalStatus: vi.fn(), markScoreStale: vi.fn(),
  }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: 0, band: "weak", suggestions: [] }),
}));

// The ring counts up to its value over about a second.
const WAIT = { timeout: 4000 };

beforeEach(() => {
  resumeState.scoreUpdating = false;
  resumeState.confirmingSuggestionIds = [];
  resumeState.enhancedSuggestions = [];
  resumeState.enhancedAtsScore = { ...resumeState.enhancedAtsScore, final_score: 72.34 };
});
afterEach(cleanup);

describe("ScoreTab: Updating score while the server confirms a fix", () => {
  it("shows no indicator at rest", async () => {
    render(<ScoreTab />);
    await screen.findByText("72.3", undefined, WAIT);

    expect(screen.queryByTestId("score-updating")).toBeNull();
  });

  it("shows the indicator while a fix is being confirmed, and says it in words", async () => {
    resumeState.scoreUpdating = true;
    render(<ScoreTab />);

    const chip = await screen.findByTestId("score-updating");
    expect(chip).toHaveTextContent("Updating score");
    expect(chip).toHaveAttribute("role", "status");            // announced to screen readers
  });

  it("leaves the last confirmed score on screen while it updates", async () => {
    resumeState.scoreUpdating = true;
    render(<ScoreTab />);

    expect(await screen.findByText("72.3", undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByTestId("score-updating")).toBeInTheDocument();
  });

  it("removes the indicator and shows the new score once the server has answered", async () => {
    resumeState.scoreUpdating = true;
    const { rerender } = render(<ScoreTab />);
    await screen.findByText("72.3", undefined, WAIT);

    resumeState.scoreUpdating = false;
    resumeState.enhancedAtsScore = { ...resumeState.enhancedAtsScore, final_score: 74.1 };
    rerender(<ScoreTab />);

    expect(await screen.findByText("74.1", undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByTestId("score-updating")).toBeNull();
  });

  it("shows no indicator when the context does not provide the flag", async () => {
    resumeState.scoreUpdating = undefined;
    render(<ScoreTab />);
    await screen.findByText("72.3", undefined, WAIT);

    expect(screen.queryByTestId("score-updating")).toBeNull();
  });
});

describe("ScoreTab: a card whose fix the server is still confirming", () => {
  const card = { id: "education_issue_1_year", section: "Education", message: "Your Intermediate entry has no finishing year.", fix_type: "manual", status: "pending" };

  const open = async () => {
    resumeState.enhancedSuggestions = [card];
    resumeState.enhancedAtsScore = {
      ...resumeState.enhancedAtsScore,
      section_breakdown: { Education: { percentage: 79, weight: 10, deductions: [{ id: card.id, message: card.message, fix_type: "manual", penalty: 2 }] } },
    };
    render(<ScoreTab onFixNow={vi.fn()} />);
    await screen.findByText("72.3", undefined, WAIT);
    // the section may start collapsed: open its header (the one that is a toggle, not "Open Education in editor")
    const toggle = screen.queryAllByRole("button", { name: /Education/ }).find((b) => b.hasAttribute("aria-expanded"));
    if (toggle && toggle.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
  };

  it("shows Applying... (disabled) instead of an idle Fix button", async () => {
    resumeState.confirmingSuggestionIds = [card.id];
    await open();

    const button = await screen.findByRole("button", { name: /Applying: Your Intermediate entry/ });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Applying...");
    expect(screen.queryByRole("button", { name: /Manually fix: Your Intermediate entry/ })).toBeNull();
  });

  it("shows the normal Fix button when nothing is being confirmed", async () => {
    await open();

    expect(await screen.findByRole("button", { name: /Manually fix: Your Intermediate entry/ })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Applying:/ })).toBeNull();
  });
});
