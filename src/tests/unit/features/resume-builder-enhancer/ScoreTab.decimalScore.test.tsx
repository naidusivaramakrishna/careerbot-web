/**
 * Many fixes recover only 0.2 or 0.4 points. A whole-number score never shows that, so a user who applied one saw
 * nothing change. The enhancer score is now shown with one decimal, and a pending card shows the points its fix
 * recovers.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";

const { resumeState } = vi.hoisted(() => ({
  resumeState: {
    enhancedAtsScore: {
      final_score: 72.34,
      profile: "Professional",
      section_breakdown: {
        Keywords: { percentage: 97, weight: 15, deductions: [] },
      },
    } as Record<string, unknown>,
    enhancedSuggestions: [] as Array<Record<string, unknown>>,
    applyAutoFix: vi.fn(),
    undoFix: vi.fn(),
    resumeData: {},
    resumeId: "enhanced-1",
    resumeSource: "enhanced",
    completionStatus: {},
  },
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => resumeState,
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({
    canonicalScore: null,
    canonicalStatus: "not_calculated",
    lastCalculatedAt: null,
    setCanonicalScore: vi.fn(),
    setCanonicalStatus: vi.fn(),
    markScoreStale: vi.fn(),
  }),
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: 0, band: "weak", suggestions: [] }),
}));

const card = (id: string, penalty_pts: number | null | undefined, over: Record<string, unknown> = {}) => ({
  id, section: "Keywords", message: `Add ${id} to your skills`, fix_type: "manual", status: "pending", penalty_pts, ...over,
});

// The ring counts up to its value over about a second.
const WAIT = { timeout: 4000 };

// The cards of a section are listed once its row is opened.
const openKeywords = () => {
  const row = screen.getAllByRole("button").find(
    (button) => button.getAttribute("aria-expanded") === "false" && /^Keywords/.test(button.textContent ?? ""),
  );
  if (!row) throw new Error("the Keywords row is not there to open");
  fireEvent.click(row);
};

beforeEach(() => {
  resumeState.enhancedAtsScore = { ...resumeState.enhancedAtsScore, final_score: 72.34 };
  resumeState.enhancedSuggestions = [];
});
afterEach(cleanup);

describe("ScoreTab: the score keeps its decimal", () => {
  it("shows the enhancer score to one decimal, not as a whole number", async () => {
    render(<ScoreTab />);

    expect(await screen.findByText("72.3", undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText("72")).toBeNull();
  });

  it("shows one decimal even when the score is a whole number, so the next 0.2 is visible", async () => {
    resumeState.enhancedAtsScore = { ...resumeState.enhancedAtsScore, final_score: 72 };
    render(<ScoreTab />);

    expect(await screen.findByText("72.0", undefined, WAIT)).toBeInTheDocument();
  });

  it("moves the score when a fix worth 0.2 points is applied, and says how much", async () => {
    resumeState.enhancedSuggestions = [card("docker", 0.2, { fix_type: "auto" })];
    const { rerender } = render(<ScoreTab />);
    await screen.findByText("72.3", undefined, WAIT);
    openKeywords();

    // the fix lands: the status flips to fixed and the server score rises by 0.2
    resumeState.enhancedAtsScore = { ...resumeState.enhancedAtsScore, final_score: 72.54 };
    resumeState.enhancedSuggestions = [card("docker", 0.2, { fix_type: "auto", status: "fixed", undoAvailable: true })];
    rerender(<ScoreTab />);

    expect(await screen.findByText("72.5", undefined, WAIT)).toBeInTheDocument();   // 72.3 -> 72.5: visible
    expect(screen.getByRole("status")).toHaveTextContent("+0.2");
    expect(screen.getByText("+0.2 pts")).toBeInTheDocument();                       // on the fixed card too
  });
});

describe("ScoreTab: points on a pending card", () => {
  it.each([
    [0.4, "+0.4 pts"],
    [0.2, "+0.2 pts"],
    [1.5, "+1.5 pts"],
    [0.04, "+0.04 pts"],      // never rounded away to "+0 pts"
    [2, "+2 pts"],
  ])("shows the %s points a fix recovers as %s", (points, label) => {
    resumeState.enhancedSuggestions = [card("cloud", points)];
    render(<ScoreTab />);
    openKeywords();

    expect(screen.getByTestId("pending-points")).toHaveTextContent(label);
  });

  it("shows nothing when the fix has no points, or when it only explains the score", () => {
    resumeState.enhancedSuggestions = [
      card("none", 0),
      card("missing", undefined),
      card("null-pts", null),
      card("explains", 1.2, { fix_type: "info" }),
    ];
    render(<ScoreTab />);
    openKeywords();

    expect(screen.queryByTestId("pending-points")).toBeNull();
  });

  it("shows points per card, so a user can see which fix is worth more", () => {
    resumeState.enhancedSuggestions = [card("small", 0.2), card("large", 1.5)];
    render(<ScoreTab />);
    openKeywords();

    const labels = screen.getAllByTestId("pending-points").map((el) => el.textContent?.trim());
    expect(labels).toEqual(expect.arrayContaining(["+0.2 pts", "+1.5 pts"]));
    expect(labels).toHaveLength(2);
    // each label sits in its own card, next to that card's text
    const cards = screen.getAllByTestId("pending-points").map((label) => label.closest("div.rounded-xl") as HTMLElement);
    const cardFor = (text: string) => cards.find((el) => el.textContent?.includes(text)) as HTMLElement;
    expect(within(cardFor("Add small to your skills")).getByTestId("pending-points")).toHaveTextContent("+0.2 pts");
    expect(within(cardFor("Add large to your skills")).getByTestId("pending-points")).toHaveTextContent("+1.5 pts");
  });
});
