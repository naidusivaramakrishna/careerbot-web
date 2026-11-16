/**
 * The writing tones the cover-letter builder offers, in the order of the cards.
 *
 * These must be exactly the tones the AI layer accepts (careerbot-ai src/services/cover_letter/schemas.py
 * ToneLiteral) and the backend lists (cover_letter_service/schemas.py ToneLiteral): the AI layer answers 422 for any
 * other value, and matching is exact and lowercase. Professional stays first because it is the default.
 *
 * Confident and Analytical are `gated`: a backend that predates them answers 422, so the cards are offered only when
 * the build sets NEXT_PUBLIC_COVER_LETTER_NEW_TONES=true. Turn it on once the backend that accepts them is deployed.
 * The flag is read when the build is made, so a rollback of the backend alone is not covered by it; the page handles
 * that case by telling the user the tone was refused and going back to Professional (see refusedGatedTone).
 */
import type { CoverLetterTone } from "@/types/coverLetter";

export interface CoverLetterToneOption {
  id: CoverLetterTone;
  label: string;
  helper: string;
  /** Needs a backend release before it can be sent; offered only while the release flag is on. */
  gated?: boolean;
}

export const COVER_LETTER_TONES: ReadonlyArray<CoverLetterToneOption> = [
  { id: "professional", label: "Professional", helper: "Balanced and recruiter-friendly" },
  { id: "concise", label: "Concise", helper: "Shorter, sharper paragraphs" },
  { id: "warm", label: "Warm", helper: "Human but still polished" },
  { id: "confident", label: "Confident", helper: "Direct, ends on a clear next step", gated: true },
  { id: "analytical", label: "Analytical", helper: "Measured and evidence-led", gated: true },
];

/** True only for the exact word "true", so an empty or misspelt value keeps the new tones hidden. */
export const newTonesEnabled = (): boolean => process.env.NEXT_PUBLIC_COVER_LETTER_NEW_TONES === "true";

/** The tones to show as cards right now. */
export const availableCoverLetterTones = (): ReadonlyArray<CoverLetterToneOption> =>
  COVER_LETTER_TONES.filter((option) => !option.gated || newTonesEnabled());

/**
 * The gated tone the backend refused, when the 422 is about the tone field and the chosen tone is one of the gated
 * ones; otherwise undefined. The field is `options.tone` in both error shapes the API client reads, and `tone` is
 * accepted too in case a backend reports it without the prefix. A tone that was always accepted is never blamed,
 * because a refusal then has some other cause.
 */
export function refusedGatedTone(
  chosen: CoverLetterTone,
  validationErrors: ReadonlyArray<{ field: string }> | undefined,
): CoverLetterToneOption | undefined {
  const option = COVER_LETTER_TONES.find((candidate) => candidate.id === chosen);
  if (!option?.gated) return undefined;
  const aboutTone = (validationErrors ?? []).some((error) => error.field === "tone" || error.field.endsWith(".tone"));
  return aboutTone ? option : undefined;
}
