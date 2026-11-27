/**
 * The builder's "Score NN.N%" button must show the same number as the Score tab.
 * It used to round the enhanced score to a whole number first, so 76.5 on the Score tab read "77.0%" on the button.
 */
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

let enhancedAtsScore: unknown = { final_score: 76.5 };

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: {}, enhancedAtsScore }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: 50, canonicalStatus: "ready" }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({ score: 40 }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel", () => ({
  selectPreviewScore: (preview: number, canonical: number | null, status: string, enhanced?: number) =>
    enhanced ?? (status === "ready" || status === "stale" ? (canonical ?? preview) : preview),
}));

import { useBuilderDisplayScore } from "@/modules/candidate-features/resume-builder/creation/_hooks/useBuilderDisplayScore";
import { formatEnhancedScore } from "@/modules/candidate-features/resume-builder/creation/_utils/enhancedScore";

describe("useBuilderDisplayScore", () => {
  it("keeps the enhanced score's decimal instead of rounding to a whole number", () => {
    enhancedAtsScore = { final_score: 76.5 };
    const { result } = renderHook(() => useBuilderDisplayScore(true));
    expect(result.current).toBe(76.5);
    expect(formatEnhancedScore(result.current)).toBe("76.5");
  });

  it("rounds to one decimal, the way the Score tab does", () => {
    enhancedAtsScore = { final_score: 76.46 };
    const { result } = renderHook(() => useBuilderDisplayScore(true));
    expect(result.current).toBe(76.5);
  });

  it("uses the calculated score for a resume that is not enhanced", () => {
    const { result } = renderHook(() => useBuilderDisplayScore(false));
    expect(result.current).toBe(50);
  });
});
