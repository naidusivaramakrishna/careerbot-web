import { afterEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";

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

  // ai-review cross-check at 31b30c80 (F3 DISPUTE): the Undo spinner was keyed by id, so both fixed cards said
  // "Undoing...". Only the clicked card does.
  it("shows \"Undoing...\" only on the clicked card when two fixed cards share an id", () => {
    const second = { ...pendingCard, status: "fixed", undoAvailable: true };
    resumeState.enhancedSuggestions = [fixedCard, second];
    resumeState.undoFix.mockReturnValue(new Promise(() => undefined));   // still running
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: `Undo fix: ${second.message}` }));

    expect(screen.getAllByText("Undoing...")).toHaveLength(1);
    expect(screen.getByRole("button", { name: `Undo fix: ${second.message}` }).textContent).toContain("Undoing...");
    expect(screen.getByRole("button", { name: `Undo fix: ${fixedCard.message}` }).textContent).not.toContain("Undoing...");
  });

  // Codex cross-check of this fix: the React key counts same-id cards within ONE section, so two fixed cards of one id
  // in two sections had the same key and both said "Undoing...".
  it("shows \"Undoing...\" only on the clicked card when the two fixed cards of an id sit in different sections", () => {
    const breakdown = resumeState.enhancedAtsScore.section_breakdown as Record<string, unknown>;
    breakdown.Skills = { percentage: 90, weight: 10, deductions: [] };
    try {
      const inSkills = { ...pendingCard, section: "Skills", status: "fixed", undoAvailable: true };
      resumeState.enhancedSuggestions = [fixedCard, inSkills];
      resumeState.undoFix.mockReturnValue(new Promise(() => undefined));
      render(<ScoreTab />);
      fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
      fireEvent.click(screen.getByRole("button", { name: "Expand Skills ATS recommendations" }));
      fireEvent.click(screen.getByRole("button", { name: `Undo fix: ${inSkills.message}` }));

      expect(screen.getAllByText("Undoing...")).toHaveLength(1);
      expect(screen.getByRole("button", { name: `Undo fix: ${inSkills.message}` }).textContent).toContain("Undoing...");
    } finally {
      delete breakdown.Skills;
    }
  });

  it("two fixed cards with the same id and text but other examples keep their own spinner", () => {
    const one = { ...fixedCard, before_example: "AWS Certified Solutions Architect" };
    const two = { ...fixedCard, before_example: "Google Cloud Professional" };
    resumeState.enhancedSuggestions = [one, two];
    resumeState.undoFix.mockReturnValue(new Promise(() => undefined));
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));
    fireEvent.click(screen.getAllByRole("button", { name: `Undo fix: ${fixedCard.message}` })[1]);

    const buttons = screen.getAllByRole("button", { name: `Undo fix: ${fixedCard.message}` });
    expect(screen.getAllByText("Undoing...")).toHaveLength(1);
    expect(buttons[1].textContent).toContain("Undoing...");
  });
});

/**
 * ai-review cross-check at 31b30c80 (F4 DISPUTE): the provider's builder state `scoreUpdating` and
 * `confirmingSuggestionIds` had no reader in the UI. ScoreTab shows them.
 */
describe("ScoreTab shows the fixes the server is still confirming", () => {
  const state = resumeState as typeof resumeState & { scoreUpdating?: boolean; confirmingSuggestionIds?: string[] };
  afterEach(() => {
    state.scoreUpdating = undefined;
    state.confirmingSuggestionIds = undefined;
  });

  it("shows \"Updating score\" only while a score update is in flight", () => {
    resumeState.enhancedSuggestions = [pendingCard];
    state.scoreUpdating = true;
    const { unmount } = render(<ScoreTab />);
    expect(screen.getByTestId("score-updating").textContent).toContain("Updating score");
    unmount();

    state.scoreUpdating = false;
    render(<ScoreTab />);
    expect(screen.queryByTestId("score-updating")).toBeNull();
  });

  it("an open card being confirmed shows a disabled \"Applying...\" instead of its Fix button; a fixed card of the id is unchanged", () => {
    resumeState.enhancedSuggestions = [fixedCard, pendingCard];
    state.confirmingSuggestionIds = ["cert_0_year"];
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Keywords ATS recommendations" }));

    const applying = screen.getByRole("button", { name: `Applying: ${pendingCard.message}` });
    expect(applying).toBeDisabled();
    expect(screen.getAllByText("Applying...")).toHaveLength(1);
    expect(screen.getByRole("button", { name: `Undo fix: ${fixedCard.message}` })).toBeInTheDocument();
  });
});
