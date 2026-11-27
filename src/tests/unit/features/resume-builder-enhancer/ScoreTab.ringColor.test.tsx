/**
 * The score ring takes its colour from the score: green when it is good, orange when it is fair, red when it needs work.
 * It was one fixed blue whatever the score. The colour and the label printed inside the ring come from ONE rule, the
 * one the ATS Results page uses (Needs Work under 60 in red, Fair Match 60-79.9 in orange, Good Match 80+ in green), so
 * a "Good Match" is never orange and a "Needs Work" is never green.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";
import MultiColorCircularScore from "@/modules/candidate-features/resume-builder/creation/_components/score/MultiColorCircularScore";
import { getScoreToneBand, getScoreTone, scoreToneColors, scoreToneLabel } from "@/modules/candidate-features/resume-builder/creation/_lib/previewScoreRules";

const GREEN = "#10B981";
const ORANGE = "#F59E0B";
const RED = "#EF4444";

const { resumeState, scoreState, previewState } = vi.hoisted(() => ({
  // What the live preview says: its own score and the word the OLDER four-step scale gave it (weak/fair/good/strong).
  previewState: { score: 30, band: "weak" },
  resumeState: {
    enhancedAtsScore: { final_score: 72.34, profile: "Professional", section_breakdown: {} } as Record<string, unknown> | null,
    enhancedSuggestions: [] as Array<Record<string, unknown>>,
    applyAutoFix: vi.fn(),
    undoFix: vi.fn(),
    scoreUpdating: false,
    resumeData: {},
    resumeId: "enhanced-1",
    resumeSource: "enhanced" as string,
    completionStatus: {},
  },
  scoreState: { canonicalScore: null as number | null, canonicalStatus: "not_calculated" as string },
}));

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: () => resumeState }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({
    canonicalScore: scoreState.canonicalScore, canonicalStatus: scoreState.canonicalStatus, lastCalculatedAt: null,
    setCanonicalScore: vi.fn(), setCanonicalStatus: vi.fn(), markScoreStale: vi.fn(),
  }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: previewState.score, band: previewState.band, breakdown: {}, suggestions: [] }),
}));
// The builder panel asks the server for its score; these tests supply it through the context, so no real request.
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  triggerScoreCalculation: vi.fn(),
  getBuilderScore: vi.fn().mockRejectedValue({ response: { status: 404 } }),
  getBuilderScoreSuggestions: vi.fn().mockRejectedValue({ response: { status: 409 } }),
  applyBuilderScoreFix: vi.fn(),
}));

// The colours the arc is drawn with: the two ends of its gradient.
const arcColors = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("linearGradient stop")).map((stop) => stop.getAttribute("stop-color"));

beforeEach(() => {
  resumeState.enhancedAtsScore = { final_score: 72.34, profile: "Professional", section_breakdown: {} };
  resumeState.resumeSource = "enhanced";
  resumeState.scoreUpdating = false;
  resumeState.enhancedSuggestions = [];
  scoreState.canonicalScore = null;
  scoreState.canonicalStatus = "not_calculated";
  previewState.score = 30;
  previewState.band = "weak";
});
afterEach(cleanup);

describe("the colour of a score", () => {
  it.each([
    [0, "low"], [20, "low"], [40, "low"], [50, "low"], [59.9, "low"],
    [60, "mid"], [66.2, "mid"], [79.9, "mid"],
    [80, "good"], [95, "good"], [100, "good"],
  ] as const)("a score of %s is %s", (score, tone) => {
    expect(getScoreTone(score)).toBe(tone);
  });

  it("agrees with the label inside the ring at every score", () => {
    const wordFor = { low: "Needs Work", mid: "Fair Match", good: "Good Match" } as const;
    for (let score = 0; score <= 100; score += 0.5) {
      expect(scoreToneLabel(score)).toBe(wordFor[getScoreTone(score)]);
    }
  });

  it("does not move a score across a boundary by rounding", () => {
    expect(getScoreTone(59.6)).toBe("low");
    expect(getScoreTone(79.6)).toBe("mid");
    expect(scoreToneLabel(59.6)).toBe("Needs Work");
    expect(scoreToneLabel(79.6)).toBe("Fair Match");
  });

  it("gives the preview pill the short word of the same rule", () => {
    expect([30, 59.9, 60, 79.9, 80].map(getScoreToneBand)).toEqual(["weak", "weak", "fair", "fair", "good"]);
  });

  it("maps green, orange and red to good, fair and weak", () => {
    expect(scoreToneColors(85).arc).toBe(GREEN);
    expect(scoreToneColors(66.2).arc).toBe(ORANGE);
    expect(scoreToneColors(50).arc).toBe(RED);
    expect(scoreToneColors(30).arc).toBe(RED);
  });
});

describe("MultiColorCircularScore: the ring", () => {
  it.each([[85, GREEN], [66.2, ORANGE], [50, RED], [30, RED]])("draws a score of %s in %s", (value, color) => {
    const { container } = render(<MultiColorCircularScore value={value} color={scoreToneColors(value).arc} />);
    expect(new Set(arcColors(container))).toEqual(new Set([color]));
  });

  it("without an explicit colour it settles on the colour of its score (the preview and full-score cards)", async () => {
    const { container } = render(<MultiColorCircularScore value={66} duration={1} />);
    await vi.waitFor(() => expect(arcColors(container)).toContain(ORANGE));
  });

  it("without an explicit colour it never draws a wrong colour on its way up to the score", () => {
    // The first frame is drawn with the animated value still at 0; a ring of 85 used to start red.
    const { container } = render(<MultiColorCircularScore value={85} />);
    const { arc, arcLight } = scoreToneColors(85);
    expect(arc).toBe(GREEN);
    expect(new Set(arcColors(container))).toEqual(new Set([arcLight, arc]));      // both ends of the gradient: green
  });
});

describe("ScoreTab (enhanced resume): the ring and its badge follow the score", () => {
  it.each([
    [30, "Needs Work", RED, "#991B1B"],
    [50, "Needs Work", RED, "#991B1B"],
    [66.2, "Fair Match", ORANGE, "#92400E"],
    [85, "Good Match", GREEN, "#065F46"],
  ] as const)("a score of %s: %s in %s", async (score, label, arc, pill) => {
    resumeState.enhancedAtsScore = { final_score: score, profile: "Professional", section_breakdown: {} };
    const { container } = render(<ScoreTab />);

    const caption = await screen.findByText(label);
    expect(caption).toHaveStyle({ color: arc });                              // the label inside the ring
    expect(new Set(arcColors(container))).toEqual(new Set([arc]));            // the arc itself
    expect(screen.getByText("Professional")).toHaveStyle({ color: pill });    // the profile badge below it
  });

  it("is no longer the fixed blue", async () => {
    resumeState.enhancedAtsScore = { final_score: 30, profile: "Professional", section_breakdown: {} };
    const { container } = render(<ScoreTab />);
    await screen.findByText("Needs Work");

    expect(arcColors(container)).not.toContain("#1d4fa8");
  });

  it("changes colour when a fix lifts the score across a band", async () => {
    resumeState.enhancedAtsScore = { final_score: 58, profile: "Professional", section_breakdown: {} };
    const { container, rerender } = render(<ScoreTab />);
    await screen.findByText("Needs Work");
    expect(new Set(arcColors(container))).toEqual(new Set([RED]));

    resumeState.enhancedAtsScore = { final_score: 61.5, profile: "Professional", section_breakdown: {} };
    rerender(<ScoreTab />);

    expect(await screen.findByText("Fair Match")).toHaveStyle({ color: ORANGE });
    expect(new Set(arcColors(container))).toEqual(new Set([ORANGE]));

    resumeState.enhancedAtsScore = { final_score: 80.4, profile: "Professional", section_breakdown: {} };
    rerender(<ScoreTab />);

    expect(await screen.findByText("Good Match")).toHaveStyle({ color: GREEN });
    expect(new Set(arcColors(container))).toEqual(new Set([GREEN]));
  });
});

describe("the section bars follow the same rule as the ring", () => {
  // the fill of a section's progress bar
  const fill = (name: string) => screen.getByRole("progressbar", { name }).firstElementChild as HTMLElement;

  it("colours each section of an enhanced resume: green from 80, orange 60-79, red below 60", async () => {
    resumeState.enhancedAtsScore = {
      final_score: 70, profile: "Professional",
      section_breakdown: {
        Contact: { percentage: 85, weight: 5, deductions: [] },
        Skills: { percentage: 72, weight: 10, deductions: [] },
        Summary: { percentage: 59, weight: 10, deductions: [] },
        Projects: { percentage: 40, weight: 10, deductions: [] },
      },
    };
    render(<ScoreTab />);
    await screen.findByText("Fair Match");

    expect(fill("Contact section score")).toHaveStyle({ background: GREEN });
    expect(fill("Skills section score")).toHaveStyle({ background: ORANGE });    // 72 was green before
    expect(fill("Summary section score")).toHaveStyle({ background: RED });      // 59 was orange before
    expect(fill("Projects section score")).toHaveStyle({ background: RED });

  });

  it("prints the percentage on a section card in the colour of its bar", async () => {
    resumeState.enhancedAtsScore = {
      final_score: 70, profile: "Professional",
      section_breakdown: {
        Skills: { percentage: 72, weight: 10, deductions: [] },
        Summary: { percentage: 59, weight: 10, deductions: [] },
      },
    };
    resumeState.enhancedSuggestions = [
      { id: "suggested_summary_0", section: "Summary", message: "Add a stronger summary", fix_type: "manual", status: "pending" },
      { id: "skills_add_0", section: "Skills", message: "Add more relevant skills", fix_type: "manual", status: "pending" },
    ];
    render(<ScoreTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Expand Summary ATS recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: "Expand Skills ATS recommendations" }));

    // the card's own percentage is the one with an inline colour (the list above it prints the same number plain)
    const onCard = (text: string) => screen.getAllByText(text).find((el) => el.style.color !== "")!;
    expect(onCard("72%")).toHaveStyle({ color: ORANGE });      // 72 was green before
    expect(onCard("59%")).toHaveStyle({ color: RED });         // 59 was orange before
  });
});

describe("ScoreTab (builder resume): before any server score exists", () => {
  // The preview data still carries the OLDER four-step word (`band`); the pill must say what the ring says instead.
  it.each([
    [30, "weak", "Needs Work", RED, "weak", "#991B1B"],
    [50, "fair", "Needs Work", RED, "weak", "#991B1B"],      // the older scale called 50 "fair"
    [70, "good", "Fair Match", ORANGE, "fair", "#92400E"],   // ... 70 "good", on an orange ring
    [85, "strong", "Good Match", GREEN, "good", "#065F46"],  // ... and 85 "strong"
  ] as const)("a preview score of %s (older word %s): ring says %s, pill says %s", async (score, oldWord, label, arc, pill, pillColor) => {
    resumeState.resumeSource = "builder";
    resumeState.enhancedAtsScore = null;
    scoreState.canonicalScore = null;
    scoreState.canonicalStatus = "not_calculated";
    previewState.score = score;
    previewState.band = oldWord;
    const { container } = render(<ScoreTab />);

    expect(await screen.findByText(label)).toHaveStyle({ color: arc });
    expect(screen.getByText(pill)).toHaveStyle({ color: pillColor });
    if (oldWord !== pill) expect(screen.queryByText(oldWord)).not.toBeInTheDocument();
    expect(new Set(arcColors(container))).toEqual(new Set([arc]));
  });
});

describe("ScoreTab (builder resume): the same rule", () => {
  it.each([
    [30, "Needs Work", RED],
    [50, "Needs Work", RED],
    [70, "Fair Match", ORANGE],
    [85, "Good Match", GREEN],
  ] as const)("a server score of %s: %s in %s", async (score, label, arc) => {
    resumeState.resumeSource = "builder";
    resumeState.enhancedAtsScore = null;
    scoreState.canonicalScore = score;
    scoreState.canonicalStatus = "ready";
    const { container } = render(<ScoreTab />);

    expect(await screen.findByText(label)).toHaveStyle({ color: arc });
    expect(new Set(arcColors(container))).toEqual(new Set([arc]));
  });
});
