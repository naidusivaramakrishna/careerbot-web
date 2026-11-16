/**
 * The writing tones the cover-letter builder offers, in the order of the cards.
 *
 * These must be exactly the tones the AI layer accepts (careerbot-ai src/services/cover_letter/schemas.py
 * ToneLiteral) and the backend lists (cover_letter_service/schemas.py ToneLiteral): the AI layer answers 422 for any
 * other value, and matching is exact and lowercase. Professional stays first because it is the default.
 */
import type { CoverLetterTone } from "@/types/coverLetter";

export interface CoverLetterToneOption {
  id: CoverLetterTone;
  label: string;
  helper: string;
}

export const COVER_LETTER_TONES: ReadonlyArray<CoverLetterToneOption> = [
  { id: "professional", label: "Professional", helper: "Balanced and recruiter-friendly" },
  { id: "concise", label: "Concise", helper: "Shorter, sharper paragraphs" },
  { id: "warm", label: "Warm", helper: "Human but still polished" },
  { id: "confident", label: "Confident", helper: "Direct, ends on a clear next step" },
  { id: "analytical", label: "Analytical", helper: "Measured and evidence-led" },
];
