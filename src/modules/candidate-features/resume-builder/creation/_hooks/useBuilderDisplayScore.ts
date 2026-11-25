"use client";
import { useResume } from "../_context/ResumeContext";
import { useScore } from "../_context/ScoreContext";
import { useResumeScorePreview } from "./useResumeScorePreview";
import { selectPreviewScore } from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import { getEnhancedCurrentScore, roundScoreForDisplay } from "../_utils/enhancedScore";

/**
 * The score shown on the builder's "Score NN%" button: the same number the preview toolbar used to
 * show (enhanced ATS score, else the calculated score, else the live preview score).
 */
export function useBuilderDisplayScore(isEnhancedResume: boolean): number {
  const { resumeData, enhancedAtsScore } = useResume();
  const { canonicalScore, canonicalStatus } = useScore();
  // @ts-expect-error TS2345 AB#3665: pre-existing type error, moved as-is
  const previewScore = useResumeScorePreview(resumeData);
  return selectPreviewScore(
    previewScore.score,
    canonicalScore,
    canonicalStatus,
    // One decimal, like the Score tab and the preview toolbar: a whole-number round turned 76.5 into "77.0".
    isEnhancedResume && enhancedAtsScore ? roundScoreForDisplay(getEnhancedCurrentScore(enhancedAtsScore)) : undefined,
  );
}
