/**
 * The AI's improvements for a builder resume: each card says what the fix is worth ("+5.6 pts"), an automatic fix
 * is applied from the card (the server writes it into the resume), a manual one opens the editor, and what happened
 * is always said in a sentence.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

import AiImprovementGroups, {
  applyFailureMessage,
  fixTitle,
  humanizeFixId,
  requestFailureMessage,
} from "@/modules/candidate-features/resume-builder/creation/_components/score/AiImprovements";
import { applyBuilderScoreFix, type BuilderScoreBulkSuggestion, type BuilderScoreSuggestion } from "@/modules/candidate-features/resume-core/resumeApi";
import { toast } from "sonner";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ applyBuilderScoreFix: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const mockApply = vi.mocked(applyBuilderScoreFix);

const SKILLS_FIX: BuilderScoreSuggestion = {
  suggestion_id: "skills_evidence_gap", section: "Skills", fix_type: "auto", impact: "high", rank: 1, penalty_pts: 5.6,
  before_example: "Python, Java", after_example: "Built REST APIs in Python serving 2M requests a day",
};
const CONTACT_FIX: BuilderScoreSuggestion = {
  suggestion_id: "contact_issue_0", section: "Contact", fix_type: "manual", rank: 2, penalty_pts: 1.75,
  reason: "Missing LinkedIn profile - strongly recommended",
};
const EXPERIENCE_FIX: BuilderScoreSuggestion = {
  suggestion_id: "experience_score_gap", section: "Experience", fix_type: "manual", rank: 3, penalty_pts: 2,
  reason: "Add quantified results to your experience",
};
const NOTE: BuilderScoreSuggestion = { suggestion_id: "career_note", section: "Career Progression", reason: "Your titles do not show growth" };

const APPLIED = {
  success: true, was_applied: true, reason: null, needs_recalculation: true,
  score_diff: { before: 70, after: 74, delta: 4 }, resume_changed_fields: ["skills.tools"],
};

const renderList = (props: Partial<React.ComponentProps<typeof AiImprovementGroups>> = {}) => {
  const onApplied = vi.fn();
  const onFixNow = vi.fn();
  const view = render(
    <AiImprovementGroups resumeId="r1" suggestions={[SKILLS_FIX, CONTACT_FIX, EXPERIENCE_FIX]} onApplied={onApplied} onFixNow={onFixNow} {...props} />,
  );
  return { ...view, onApplied, onFixNow };
};

beforeEach(() => { vi.clearAllMocks(); });

describe("AI improvements — what each card shows", () => {
  it("groups the fixes by section with a pending count, the most urgent section first and open", () => {
    renderList();
    const headers = screen.getAllByRole("button", { expanded: true }).concat(screen.getAllByRole("button", { expanded: false }));
    expect(headers.map((h) => h.textContent).join("|")).toContain("Skills");
    // Skills is the most urgent and is open; the others are closed until clicked
    expect(screen.getByRole("button", { name: /Skills/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Contact Information/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: /Work Experience/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByRole("img", { name: "1 suggestion pending" })).toHaveLength(3);
  });

  it("says how many points the fix recovers", () => {
    renderList();
    expect(screen.getByTestId("pending-points")).toHaveTextContent("+5.6 pts");
    fireEvent.click(screen.getByRole("button", { name: /Contact Information/ }));
    // one decimal, like the enhancer ("1.75" shows as "1.8")
    expect(screen.getAllByTestId("pending-points").map((n) => n.textContent)).toEqual(["+5.6 pts", "+1.8 pts"]);
  });

  it("shows the before and after text of a fix that has them", () => {
    renderList();
    expect(screen.getByText("Python, Java")).toBeInTheDocument();
    expect(screen.getByText("Built REST APIs in Python serving 2M requests a day")).toBeInTheDocument();
  });

  it("uses the reason as the title of a fix that has no text to replace", () => {
    renderList();
    fireEvent.click(screen.getByRole("button", { name: /Contact Information/ }));
    expect(screen.getByText("Missing LinkedIn profile - strongly recommended")).toBeInTheDocument();
  });

  it("offers Apply for an automatic fix, Fix for a manual one, and nothing to apply for a note", () => {
    renderList({ suggestions: [SKILLS_FIX, CONTACT_FIX, NOTE] });
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Contact Information/ }));
    expect(screen.getByRole("button", { name: /Manually fix: Missing LinkedIn/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Career Progression/ }));
    expect(screen.getByText("Review only")).toBeInTheDocument();
  });

  it("opens the editor on the right section for a manual fix", () => {
    const { onFixNow } = renderList();
    fireEvent.click(screen.getByRole("button", { name: /Work Experience/ }));
    fireEvent.click(screen.getByRole("button", { name: /Manually fix: Add quantified results/ }));
    expect(onFixNow).toHaveBeenCalledWith("Work Experience", undefined);
  });
});

describe("AI improvements — applying a fix", () => {
  it("applies an automatic fix, shows the points it earned and lets the caller reload the resume", async () => {
    mockApply.mockResolvedValue(APPLIED);
    const { onApplied } = renderList();
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));

    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    expect(mockApply).toHaveBeenCalledWith("r1", { suggestion_id: "skills_evidence_gap", fix_type: "auto" });
    expect(screen.getByText(/Fix applied — your resume content has been updated/)).toBeInTheDocument();
    expect(screen.getByTestId("applied-points")).toHaveTextContent("+4 pts");
    expect(screen.queryByRole("button", { name: /Apply fix:/ })).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Fix applied/));
  });

  it("falls back to the card's own estimate when the server gives no point change", async () => {
    mockApply.mockResolvedValue({ ...APPLIED, score_diff: { delta: 0 } });
    renderList();
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    await waitFor(() => expect(screen.getByTestId("applied-points")).toHaveTextContent("+5.6 pts"));
  });

  it("keeps the applied card in its section after the list is refreshed without it", async () => {
    mockApply.mockResolvedValue(APPLIED);
    const { rerender, onApplied } = renderList();
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());

    // the score was recalculated: the AI no longer lists the fix
    rerender(<AiImprovementGroups resumeId="r1" suggestions={[CONTACT_FIX, EXPERIENCE_FIX]} onApplied={onApplied} />);
    expect(screen.getByText(/Fix applied — your resume content has been updated/)).toBeInTheDocument();
    expect(screen.getByText("Built REST APIs in Python serving 2M requests a day")).toBeInTheDocument();
  });

  it("says why when the server refused the fix, and does not reload anything", async () => {
    mockApply.mockResolvedValue({
      success: true, was_applied: false, reason: "not_applied",
      correction_applied: "This fix could not be written into your resume: the date is not a real date",
    });
    const { onApplied } = renderList();
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("the date is not a real date");
    expect(onApplied).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeEnabled();   // it can be tried again
  });

  it("does not call a fix applied when it changed nothing on the resume", async () => {
    mockApply.mockResolvedValue({ success: true, was_applied: true, reason: "preview_only", resume_changed_fields: [] });
    const { onApplied } = renderList();
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("did not change your resume");
    expect(onApplied).not.toHaveBeenCalled();
    expect(screen.queryByText(/Fix applied/)).not.toBeInTheDocument();
  });

  it("shows the server's message when the request fails (the score is out of date, say)", async () => {
    mockApply.mockRejectedValue({ response: { status: 409, data: { detail: { message: "Your resume changed since the score was calculated. Recalculate it, then apply suggestions." } } } });
    renderList();
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Recalculate it, then apply suggestions");
  });

  it("allows one fix at a time", async () => {
    let finish: (value: typeof APPLIED) => void = () => undefined;
    mockApply.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderList({ suggestions: [SKILLS_FIX, { ...SKILLS_FIX, suggestion_id: "skills_two", rank: 4 }] });
    const [first, second] = screen.getAllByRole("button", { name: /Apply fix:/ });
    fireEvent.click(first);

    expect(await screen.findByText("Applying...")).toBeInTheDocument();
    expect(second).toBeDisabled();
    finish(APPLIED);
    await waitFor(() => expect(screen.queryByText("Applying...")).not.toBeInTheDocument());
  });
});

describe("AI improvements — an id the scorer reuses for a different problem", () => {
  // The scorer numbers per-item ids by position: once the first unproven skill is fixed, the next one is `_0` again.
  const FIRST: BuilderScoreSuggestion = {
    suggestion_id: "skills_evidence_gap_0", section: "Skills", fix_type: "auto", penalty_pts: 2,
    before_example: "Python", after_example: "Built REST APIs in Python",
  };
  const NEXT_SAME_ID: BuilderScoreSuggestion = {
    suggestion_id: "skills_evidence_gap_0", section: "Skills", fix_type: "auto", penalty_pts: 2,
    before_example: "Docker", after_example: "Shipped Docker images for 12 services",
  };

  it("keeps the new problem on offer instead of hiding it behind the green card of the one that was applied", async () => {
    mockApply.mockResolvedValue(APPLIED);
    const { rerender, onApplied } = renderList({ suggestions: [FIRST] });
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());

    // the refreshed list carries a DIFFERENT problem under the same id
    rerender(<AiImprovementGroups resumeId="r1" suggestions={[NEXT_SAME_ID]} onApplied={onApplied} />);
    expect(screen.getByText("Built REST APIs in Python")).toBeInTheDocument();           // the applied one stays, green
    expect(screen.getByText("Shipped Docker images for 12 services")).toBeInTheDocument(); // the new one is still offered
    expect(screen.getAllByRole("button", { name: /Apply fix:/ })).toHaveLength(1);
  });

  it("still hides a card that is the very fix that was applied", async () => {
    mockApply.mockResolvedValue(APPLIED);
    const { rerender, onApplied } = renderList({ suggestions: [FIRST] });
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());

    rerender(<AiImprovementGroups resumeId="r1" suggestions={[{ ...FIRST }]} onApplied={onApplied} />);
    expect(screen.queryByRole("button", { name: /Apply fix:/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("Built REST APIs in Python")).toHaveLength(1);
  });

  it("keeps two applied fixes that shared an id as two green cards", async () => {
    mockApply.mockResolvedValue(APPLIED);
    const { rerender, onApplied } = renderList({ suggestions: [FIRST] });
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    rerender(<AiImprovementGroups resumeId="r1" suggestions={[NEXT_SAME_ID]} onApplied={onApplied} />);
    fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(2));

    expect(screen.getByText("Built REST APIs in Python")).toBeInTheDocument();
    expect(screen.getByText("Shipped Docker images for 12 services")).toBeInTheDocument();
    expect(screen.getAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(2);
  });

  it("gives each of those green cards its own React key (no duplicate-key warning, so none is dropped or repeated)", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      mockApply.mockResolvedValue(APPLIED);
      const { rerender, onApplied } = renderList({ suggestions: [FIRST] });
      fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
      await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
      rerender(<AiImprovementGroups resumeId="r1" suggestions={[NEXT_SAME_ID]} onApplied={onApplied} />);
      fireEvent.click(screen.getByRole("button", { name: /Apply fix:/ }));
      await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(2));

      const duplicateKey = errors.mock.calls.some((call) => String(call[0]).includes("same key"));
      expect(duplicateKey).toBe(false);
    } finally {
      errors.mockRestore();
    }
  });
});

describe("AI improvements — apply all", () => {
  const ALL: BuilderScoreBulkSuggestion = {
    suggestion_id: "apply_all_fixes", section: "All", fix_type: "auto", fix_ids: ["skills_evidence_gap", "skills_two"], penalty_pts: 9,
  };
  const two = [SKILLS_FIX, { ...SKILLS_FIX, suggestion_id: "skills_two", rank: 4, penalty_pts: 3.4 }];

  it("offers one button for every automatic fix, with the points", () => {
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    const offer = screen.getByRole("button", { name: "Apply all: Apply all 2 automatic fixes" });
    expect(offer).toBeInTheDocument();
    expect(within(offer.parentElement as HTMLElement).getByTestId("pending-points")).toHaveTextContent("+9 pts");
  });

  it("applies them all and marks each as fixed", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, apply_all: { section: "All", outcome: "applied", applied_ids: ["skills_evidence_gap", "skills_two"] },
    });
    const { onApplied } = renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    expect(mockApply).toHaveBeenCalledWith("r1", { suggestion_id: "apply_all_fixes", fix_type: "auto" });
    expect(screen.getAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Apply all:/ })).not.toBeInTheDocument();
  });

  it("offers Apply all again when the AI returns a new set of fixes under the same offer id", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, apply_all: { section: "All", outcome: "applied", applied_ids: ["skills_evidence_gap", "skills_two"] },
    });
    const view = renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));
    await waitFor(() => expect(view.onApplied).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button", { name: /Apply all:/ })).not.toBeInTheDocument();

    // the score was recalculated: the AI offers two NEW automatic fixes, under the same "apply_all_fixes" id
    const fresh = [
      { ...SKILLS_FIX, suggestion_id: "summary_weak", section: "Summary", rank: 1, penalty_pts: 2 },
      { ...SKILLS_FIX, suggestion_id: "summary_short", section: "Summary", rank: 2, penalty_pts: 1 },
    ];
    view.rerender(
      <AiImprovementGroups
        resumeId="r1"
        suggestions={fresh}
        bulkSuggestions={[{ ...ALL, fix_ids: ["summary_weak", "summary_short"], penalty_pts: 3 }]}
        onApplied={view.onApplied}
        onFixNow={view.onFixNow}
      />,
    );

    expect(screen.getByRole("button", { name: /Apply all:/ })).toBeInTheDocument();
  });

  it("says when only some of them could be applied", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, reason: "partial",
      apply_all: { section: "All", outcome: "partial", applied_ids: ["skills_evidence_gap"], failed: [{ id: "skills_two", reason: "no skill found" }] },
    });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("1 fix could not be applied and still need your input");
    expect(screen.getAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(1);   // only the one that was
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeInTheDocument();                     // the other can still be tried
  });

  it("does not call a failed fix applied when the server leaves out applied_ids", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, reason: "partial",
      apply_all: { section: "All", outcome: "partial", failed: [{ id: "skills_two", reason: "no skill found" }] },
    });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("1 fix could not be applied and still need your input");
    expect(screen.getAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeInTheDocument();   // the failed one can be retried
  });

  it("does not call a fix applied that the server still lists as remaining", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, reason: "partial",
      apply_all: { section: "All", outcome: "partial", remaining_ids: ["skills_two"] },
    });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    await waitFor(() => expect(screen.getAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(1));
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeInTheDocument();
  });

  it("counts a fix the server still lists as remaining among the ones not applied, in the toast and the alert", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, reason: "partial",
      apply_all: { section: "All", outcome: "partial", applied_ids: ["skills_evidence_gap"], remaining_ids: ["skills_two"] },
    });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("1 fix could not be applied and still need your input");
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith("1 of 2 fixes applied. The rest need your input.");
  });

  it("counts a fix only once when the server lists it both as failed and as remaining", async () => {
    mockApply.mockResolvedValue({
      ...APPLIED, reason: "partial",
      apply_all: {
        section: "All", outcome: "partial", applied_ids: ["skills_evidence_gap"],
        failed: [{ id: "skills_two", reason: "no skill found" }], remaining_ids: ["skills_two"],
      },
    });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("1 fix could not be applied and still need your input");
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith("1 of 2 fixes applied. The rest need your input.");
  });

  // A partial result that lists no ids at all does not say which fixes landed: none is marked applied, the offer and
  // the single cards stay available for retry, and the text never says "0 fixes could not be applied".
  it("keeps every fix open after a partial result that lists no ids, and never says 0 fixes failed", async () => {
    mockApply.mockResolvedValue({ ...APPLIED, reason: "partial", apply_all: { section: "All", outcome: "partial" } });
    const { onApplied } = renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Some fixes still need your input.");
    expect(screen.getByRole("alert")).not.toHaveTextContent(/\b0 fix/);
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith("Some fixes were applied. The rest need your input.");
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(0);
    expect(screen.getAllByRole("button", { name: /Apply fix:/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Apply all:/ })).toBeInTheDocument();
  });

  // A partial result that lists only the applied ids: every other offered fix was not applied and is counted.
  it("counts an offered fix the partial result leaves out of applied_ids as not applied", async () => {
    mockApply.mockResolvedValue({ ...APPLIED, reason: "partial", apply_all: { section: "All", outcome: "partial", applied_ids: ["skills_evidence_gap"] } });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("1 fix could not be applied and still need your input");
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith("1 of 2 fixes applied. The rest need your input.");
    expect(screen.getAllByText(/Fix applied — your resume content has been updated/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Apply fix:/ })).toBeInTheDocument();
  });

  it("shows the reason when the whole batch was refused", async () => {
    mockApply.mockResolvedValue({ success: true, was_applied: false, reason: "not_applied", correction_applied: "Nothing could be applied." });
    renderList({ suggestions: two, bulkSuggestions: [ALL] });
    fireEvent.click(screen.getByRole("button", { name: /Apply all:/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing could be applied.");
  });

  it("offers a section's own apply-all when it has more than one fix", () => {
    const skillsOffer: BuilderScoreBulkSuggestion = { suggestion_id: "skills_apply_all", section: "Skills", fix_ids: ["skills_evidence_gap", "skills_two"], penalty_pts: 9 };
    renderList({ suggestions: two, bulkSuggestions: [skillsOffer] });
    expect(screen.getByRole("button", { name: "Apply all: Apply all Skills fixes" })).toBeInTheDocument();
  });
});

describe("AI improvements — wording", () => {
  it("names a fix by its reason, else as a proposal, else by its id", () => {
    expect(fixTitle(CONTACT_FIX)).toBe("Missing LinkedIn profile - strongly recommended");
    expect(fixTitle(SKILLS_FIX)).toBe("Suggested improvement");
    expect(fixTitle({ suggestion_id: "skills_evidence_gap_2" })).toBe("Skills evidence gap");
    expect(fixTitle({ suggestion_id: "x", messages: ["From the list"] })).toBe("From the list");
    expect(humanizeFixId("")).toBe("Suggested improvement");
  });

  it("explains every way a fix is not applied", () => {
    const said = applyFailureMessage({ success: true, was_applied: false, reason: "not_applied", correction_applied: "Because." });
    expect(said).toBe("Because.");
    expect(applyFailureMessage({ success: true, was_applied: false, reason: "cannot_save" })).toMatch(/cannot be saved yet/);
    expect(applyFailureMessage({ success: true, was_applied: false, reason: "account_email" })).toMatch(/belongs to your account/);
    expect(applyFailureMessage({ success: true, was_applied: false, reason: "no_fix_available" })).toMatch(/only explains your score/);
    expect(applyFailureMessage({ success: true, was_applied: true, reason: "preview_only" })).toMatch(/did not change your resume/);
    expect(applyFailureMessage({ success: true, was_applied: false, reason: "something_new" })).toBe("This fix could not be applied.");
  });

  it("reads the message out of a failed request", () => {
    expect(requestFailureMessage({ response: { data: { detail: { message: "Retry in a moment." } } } })).toBe("Retry in a moment.");
    expect(requestFailureMessage({ response: { data: { detail: "Plain text" } } })).toBe("Plain text");
    expect(requestFailureMessage({ message: "Network Error" })).toBe("Network Error");
    expect(requestFailureMessage({})).toMatch(/Could not apply the fix/);
  });
});
