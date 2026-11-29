/**
 * A suggestion whose rewrite still has a blank ("by n%") asks the user for the real number in a pop-up, then
 * applies it with that number. Cancelling leaves the card pending. Same behaviour as Job Match.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";

const { resumeState } = vi.hoisted(() => ({
  resumeState: {
    enhancedAtsScore: {
      final_score: 70,
      profile: "Professional",
      section_breakdown: { Summary: { percentage: 60, weight: 15, deductions: [] } },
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
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const MESSAGE = "Improved operational efficiency by n% through dealer onboarding";
const needsValue = () =>
  Object.assign(new Error("needs a number"), {
    status: 409,
    __raw: { error: { details: { error: "needs_value", text: [MESSAGE] } } },
  });
const result = { beforeScore: 70, afterScore: 72, scoreConfirmed: true };

const open = () => {
  resumeState.enhancedSuggestions = [{ id: "suggested_summary_0", section: "Summary", message: MESSAGE, fix_type: "auto", status: "pending" }];
  render(<ScoreTab />);
  fireEvent.click(screen.getByRole("button", { name: "Expand Summary ATS recommendations" }));
  fireEvent.click(screen.getByRole("button", { name: `Auto fix: ${MESSAGE}` }));
};

describe("ScoreTab: a suggestion with a blank number", () => {
  beforeEach(() => {
    resumeState.applyAutoFix.mockReset();
  });

  it("asks for the number, then applies the fix with it", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(needsValue()).mockResolvedValueOnce(result);
    open();

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(MESSAGE);
    fireEvent.change(screen.getByLabelText(/needs a real number/), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    await waitFor(() => expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(2));
    expect(resumeState.applyAutoFix).toHaveBeenLastCalledWith("suggested_summary_0", "25");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("refuses a value that is not a number, and keeps asking", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(needsValue());
    open();

    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText(/needs a real number/), { target: { value: "lots" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("plain number");
    expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("does nothing more when the pop-up is cancelled", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(needsValue());
    open();

    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(1);
  });

  it("shows no pop-up for a fix that has no blank", async () => {
    resumeState.applyAutoFix.mockResolvedValueOnce(result);
    open();

    await waitFor(() => expect(resumeState.applyAutoFix).toHaveBeenCalledWith("suggested_summary_0"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("ScoreTab: a suggestion with SEVERAL blank numbers", () => {
  const MANY = "Built the quiz interface with a n% interaction workflow across n+ entries across n+ projects.";
  const SLOTS = [
    { token: "n%", before: "with a" },
    { token: "n+", before: "across" },
    { token: "n+", before: "across" },
  ];
  const severalBlanks = () =>
    Object.assign(new Error("This suggestion has more than one blank for a number. Edit the text in its section instead."), {
      status: 422,
      __raw: { error: { details: { error: "multiple_blanks", text: [MANY], blank_slots: SLOTS } } },
    });
  const openMany = () => {
    resumeState.enhancedSuggestions = [{ id: "suggested_summary_0", section: "Summary", message: MANY, fix_type: "auto", status: "pending" }];
    render(<ScoreTab />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Summary ATS recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: `Auto fix: ${MANY}` }));
  };

  beforeEach(() => {
    resumeState.applyAutoFix.mockReset();
  });

  it("asks for each number, then applies the fix with all of them, in order", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(severalBlanks()).mockResolvedValueOnce(result);
    openMany();

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(MANY);
    const inputs = screen.getAllByRole("textbox");
    expect(inputs).toHaveLength(3);
    fireEvent.change(inputs[0], { target: { value: "40" } });
    fireEvent.change(inputs[1], { target: { value: "500" } });
    fireEvent.change(inputs[2], { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    await waitFor(() => expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(2));
    expect(resumeState.applyAutoFix).toHaveBeenLastCalledWith("suggested_summary_0", ["40", "500", "6"]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not apply while a number is missing, and keeps the pop-up open", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(severalBlanks());
    openMany();

    await screen.findByRole("dialog");
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("leaves the card pending when the pop-up is cancelled", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(severalBlanks());
    openMany();

    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(1);
  });

  it("shows the server message, not a pop-up, when it cannot name the blanks", async () => {
    resumeState.applyAutoFix.mockRejectedValueOnce(Object.assign(new Error("This suggestion has more than one blank for a number. Edit the text in its section instead."), {
      status: 422,
      __raw: { error: { details: { error: "multiple_blanks", text: [MANY] } } },
    }));
    openMany();

    await waitFor(() => expect(resumeState.applyAutoFix).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
