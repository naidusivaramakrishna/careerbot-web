import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/app/(resume)/builder/creation/_components/score/ScoreTab";

const { resumeState } = vi.hoisted(() => ({
  resumeState: {
    enhancedAtsScore: {
      final_score: 70,
      profile: "Professional",
      section_breakdown: {
        Keywords: { percentage: 97, weight: 15, deductions: [] },
      },
    },
    enhancedSuggestions: [] as Array<Record<string, unknown>>,
    applyAutoFix: vi.fn(),
    undoFix: vi.fn(),
    resumeData: {},
    resumeId: "enhanced-1",
    resumeSource: "enhanced",
    completionStatus: {},
  },
}));

vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", () => ({
  useResume: () => resumeState,
}));

vi.mock("@/app/(resume)/builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({
    canonicalScore: null,
    canonicalStatus: "not_calculated",
    lastCalculatedAt: null,
    setCanonicalScore: vi.fn(),
    setCanonicalStatus: vi.fn(),
    markScoreStale: vi.fn(),
  }),
}));

vi.mock("@/app/(resume)/builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: 0, band: "weak", suggestions: [] }),
}));

/**
 * The reconciliation in this PR can keep a FIXED card next to a PENDING card with the same id (the scan reused the id for
 * a different problem: reconcile.sameIdDifferentIssue). ScoreTab keyed its cards by id alone, so both got the same React
 * key: React warns and may drop or repeat one of them. Each card is keyed by id and status.
 */
const fixedCard = {
  id: "cert_0_year", section: "Keywords", message: "Add the year to AWS Certified Solutions Architect",
  fix_type: "manual", status: "fixed", undoAvailable: true,
};
const pendingCard = {
  id: "cert_0_year", section: "Keywords", message: "Add the issuing year to Google Cloud Professional",
  fix_type: "manual", status: "pending",
};

describe("ScoreTab cards that share an id", () => {
  it("renders the fixed and the pending card as two cards, with no duplicate-key warning", () => {
    resumeState.enhancedSuggestions = [fixedCard, pendingCard];
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
    const duplicateKey = errors.mock.calls.some((args) => String(args[0]).includes("same key"));
    errors.mockRestore();

    expect(duplicateKey).toBe(false);
    expect(screen.getAllByText(/Fix applied/)).toHaveLength(1);
    expect(screen.getAllByText(/Google Cloud Professional/).length).toBeGreaterThan(0);
  });

  // "Next best fix" scrolls to `ats-fix-<id>` and rings that card: it must be the open (pending) card, and only one
  // element may carry the id.
  it("gives the scroll target id only to the pending card", () => {
    resumeState.enhancedSuggestions = [fixedCard, pendingCard];
    const { container } = render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
    const targets = container.querySelectorAll('[id="ats-fix-cert_0_year"]');
    expect(targets).toHaveLength(1);
    expect(targets[0].textContent).toContain("Google Cloud Professional");
    expect(targets[0].textContent).not.toContain("Fix applied");
  });

  // The id can be reused twice: the earlier fix and the later fix of the new problem are both finished cards.
  it("renders two fixed cards of one id with no duplicate-key warning", () => {
    resumeState.enhancedSuggestions = [fixedCard, { ...pendingCard, status: "fixed", undoAvailable: true }];
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
    const duplicateKey = errors.mock.calls.some((args) => String(args[0]).includes("same key"));
    errors.mockRestore();

    expect(duplicateKey).toBe(false);
    expect(screen.getAllByText(/Fix applied/)).toHaveLength(2);
  });

  it("Undo passes the clicked card, so only that finished fix is reverted", () => {
    const second = { ...pendingCard, status: "fixed", undoAvailable: true };
    resumeState.enhancedSuggestions = [fixedCard, second];
    resumeState.undoFix.mockResolvedValue(undefined);
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: `Undo fix: ${second.message}` }));
    expect(resumeState.undoFix).toHaveBeenCalledWith("cert_0_year", second);
  });
});
