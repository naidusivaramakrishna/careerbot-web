type TranscriptMetadata = {
  language?: string;
  detected_language?: string;
  lang?: string;
};

export const EMPTY_TRANSCRIPT_MESSAGE = "No speech detected. Please speak clearly and re-record your answer.";
export const NON_ENGLISH_TRANSCRIPT_MESSAGE = "English speech only, please. Re-record your answer in English.";
export const PRACTICE_ANSWER_REJECTED_MESSAGE = "Your answer was not accepted. Please re-record and try again.";

const NO_SPEECH_REASONS = new Set(["no_speech", "no_speech_detected", "empty_transcript"]);
const NON_ENGLISH_REASONS = new Set(["non_english", "non_english_speech", "unsupported_language"]);
// careerbot-api rejects these recordings before scoring or saving (HTTP 422).
const RERECORD_REASONS = new Set(["audio_rejected", "audio_conversion_failed"]);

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

/**
 * Converts a structured practice-answer rejection into safe user guidance.
 * Supports both a direct 2xx rejection body and common nested 4xx envelopes,
 * including careerbot-api's error envelope
 * `{ error: { error_code, details: { error: "NO_SPEECH_DETECTED" } } }`.
 * Unknown server failures intentionally return null so existing error handling
 * can continue to handle genuine availability failures.
 */
export function getPracticeAnswerRejection(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;

  const body = payload as Record<string, unknown>;
  const asObject = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === "object" ? value as Record<string, unknown> : null;
  const nestedError = asObject(body.error);
  const detail = asObject(body.detail);
  const errorDetails = asObject(nestedError?.details);

  const reasons = [
    body.reason,
    body.rejection_reason,
    body.error_code,
    nestedError?.reason,
    nestedError?.code,
    nestedError?.error_code,
    errorDetails?.error,
    errorDetails?.reason,
    detail?.reason,
    detail?.code,
    detail?.error,
    detail?.error_code,
    body.reason_code,
    body.rejectionCode,
    body.error_reason,
    nestedError?.reason_code,
    nestedError?.rejection_reason,
    nestedError?.rejectionCode,
    errorDetails?.reason_code,
    errorDetails?.error_code,
  ]
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim().toLowerCase());

  if (reasons.some((reason) => NO_SPEECH_REASONS.has(reason))) return EMPTY_TRANSCRIPT_MESSAGE;
  if (reasons.some((reason) => NON_ENGLISH_REASONS.has(reason))) return NON_ENGLISH_TRANSCRIPT_MESSAGE;

  // Prefer the transcript and language of the envelope that rejects; fall
  // back to the body's.
  const isRejection = (source: Record<string, unknown> | null) =>
    !!source && (source.status === "rejected" || source.accepted === false);
  const rejection = [body, nestedError, detail].find(isRejection) ??
    (reasons.some((reason) => RERECORD_REASONS.has(reason)) ? body : null);
  if (!rejection) return null;

  // careerbot-api's /practice/answer rejection body (SpeechValidationRejected)
  // is `{ status, accepted, reason, message, transcript, language }`; the other
  // names are tolerated spellings. A generic `text` is not read as the
  // transcript: it may hold a message and would change the reason shown.
  const pickString = (key: string): string | undefined => {
    const aliases: Record<string, string[]> = {
      transcript: ["transcript", "transcription"],
      language: ["language", "detectedLanguage", "detected_language", "language_code", "languageCode", "lang"],
      detected_language: ["detected_language", "detectedLanguage", "language", "language_code", "languageCode", "lang"],
      lang: ["lang", "language", "detectedLanguage", "detected_language", "language_code", "languageCode"],
    };
    // Every alias in the rejecting envelope first, then the body's.
    const value = [rejection, body]
      .flatMap((source) => (aliases[key] ?? [key]).map((alias) => source[alias]))
      .find((candidate) => typeof candidate === "string");
    return typeof value === "string" ? value : undefined;
  };
  const transcript = pickString("transcript");
  const metadata: TranscriptMetadata = {
    language: pickString("language"),
    detected_language: pickString("detected_language"),
    lang: pickString("lang"),
  };
  if (transcript !== undefined) {
    return getTranscriptRejection(transcript, metadata) ?? PRACTICE_ANSWER_REJECTED_MESSAGE;
  }
  // No transcript: only a reported non-English language says why; otherwise
  // the reason is unknown, so the generic guidance is shown, not "no speech".
  const detected = metadata.language ?? metadata.detected_language ?? metadata.lang;
  if (detected?.trim() && !detected.trim().toLowerCase().startsWith("en")) return NON_ENGLISH_TRANSCRIPT_MESSAGE;
  return PRACTICE_ANSWER_REJECTED_MESSAGE;
}

export function getPracticeAnswerErrorRejection(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const response = (error as { response?: { data?: unknown } }).response;
  return getPracticeAnswerRejection(response?.data);
}
