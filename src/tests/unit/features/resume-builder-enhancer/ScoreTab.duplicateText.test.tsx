/** When a suggestion's proposed text is the same as its message, the card shows it once. */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";

const MESSAGE = "Built small web apps with JavaScript.\nImproved responsive UI components.";
const { resumeState } = vi.hoisted(() => ({
  resumeState: {
    enhancedAtsScore: { final_score: 70, profile: "Professional", section_breakdown: { Skills: { percentage: 60, weight: 15, deductions: [] } } },
    enhancedSuggestions: [] as Array<Record<string, unknown>>,
    applyAutoFix: vi.fn(), undoFix: vi.fn(), resumeData: {}, resumeId: "enhanced-1", resumeSource: "enhanced", completionStatus: {},
  },
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: () => resumeState }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, canonicalStatus: "not_calculated", lastCalculatedAt: null, setCanonicalScore: vi.fn(), setCanonicalStatus: vi.fn(), markScoreStale: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({ useResumeScorePreview: () => ({ score: 0, band: "weak", suggestions: [] }) }));

const open = (after_example: string) => {
  resumeState.enhancedSuggestions = [{ id: "skills_evidence_gap", section: "Skills", message: MESSAGE, after_example, fix_type: "auto", status: "pending" }];
  render(<ScoreTab />);
  fireEvent.click(screen.getByRole("button", { name: "Expand Skills ATS recommendations" }));
};

describe("ScoreTab: an applied fix whose message is the text it added", () => {
  // A resume with no summary: the card's message IS the summary it wrote, with nothing before it.
  const applied = (over: Record<string, unknown> = {}) => {
    const text = "B.Tech in Computer and Science Engineering graduate (2024) with hands-on projects in web development.";
    resumeState.enhancedSuggestions = [{
      id: "skills_evidence_gap", section: "Skills", message: text, before_example: null, after_example: text,
      fix_type: "auto", status: "fixed", undoAvailable: true, ...over,
    }];
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Skills ATS recommendations" }));
    // The scroll target id (ats-fix-<id>) is on open cards only; data-fix-card marks every card, applied ones too.
    return { text, card: document.querySelector('[data-fix-card="skills_evidence_gap"]') as HTMLElement };
  };

  it("shows the text once, in the After box, not again as the card's title", () => {
    const { text, card } = applied();
    expect(within(card).getAllByText(text)).toHaveLength(1);
    expect(within(card).getByText("After")).toBeInTheDocument();
    expect(within(card).getByText("Fix applied — your resume content has been updated.")).toBeInTheDocument();
    expect(within(card).getByText("Suggested text added")).toBeInTheDocument();
  });

  it("titles the card with its reason when it has one", () => {
    const { text, card } = applied({ reason: "Your resume had no summary." });
    expect(within(card).getAllByText(text)).toHaveLength(1);
    expect(within(card).getByText("Your resume had no summary.")).toBeInTheDocument();
  });

  it("keeps the message as the title when there is a real before and after", () => {
    const { card } = applied({
      message: "Rewrite the summary to lead with your strongest skill.",
      before_example: "Old summary text.", after_example: "A tighter new summary text.",
    });
    expect(within(card).getByText("Rewrite the summary to lead with your strongest skill.")).toBeInTheDocument();
    expect(within(card).getByText("Old summary text.")).toBeInTheDocument();
    expect(within(card).getByText("A tighter new summary text.")).toBeInTheDocument();
  });
});

describe("ScoreTab: proposed text that repeats the message", () => {
  it("shows it once, inside the Proposed box rather than as a bold headline", () => {
    const text = "Built small web apps with JavaScript. Improved responsive UI components.";
    open(text);
    expect(screen.queryByText(/^Proposed/)).not.toBeInTheDocument();
    // the "next best fix" banner also quotes the message, so count only inside the card
    const card = document.getElementById("ats-fix-skills_evidence_gap") as HTMLElement;
    expect(within(card).getAllByText(text)).toHaveLength(1);
  });

  it("still shows the proposal in a second box, without a heading, when the text is different", () => {
    const text = "A different rewrite of the same skills section, long enough to need the box.";
    open(text);
    expect(screen.queryByText(/^Proposed/)).not.toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(within(document.getElementById("ats-fix-skills_evidence_gap") as HTMLElement).getByText(/Built small web apps/)).toBeInTheDocument();
  });
});
