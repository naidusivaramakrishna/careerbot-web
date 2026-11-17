type TranscriptMetadata = {
  language?: string;
  detected_language?: string;
  lang?: string;
};

export const EMPTY_TRANSCRIPT_MESSAGE = "No speech detected. Please speak clearly and re-record your answer.";
export const NON_ENGLISH_TRANSCRIPT_MESSAGE = "English speech only, please. Re-record your answer in English.";

// The speech service may return a language field. The script check is a safe
// client-side fallback for scripts that cannot be mistaken for English.
export function isEnglishTranscript(
  transcript: string | undefined,
  metadata?: TranscriptMetadata,
): boolean {
  const detected = metadata?.language ?? metadata?.detected_language ?? metadata?.lang;
  if (detected && !detected.toLowerCase().startsWith("en")) return false;

  if (!transcript?.trim()) return false;

  return !/[\u0590-\u08ff\u0900-\u0dff\u1100-\u11ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff]/u.test(transcript);
}

/**
 * The message to show when a practice answer's transcript must be re-recorded,
 * or null when it can be kept. A blank transcript is "no speech", not a
 * language problem.
 */
export function getTranscriptRejection(
  transcript: string | undefined,
  metadata?: TranscriptMetadata,
): string | null {
  if (!transcript?.trim()) return EMPTY_TRANSCRIPT_MESSAGE;
  return isEnglishTranscript(transcript, metadata) ? null : NON_ENGLISH_TRANSCRIPT_MESSAGE;
}
