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
 * Supports both a direct 2xx rejection body and common nested 4xx envelopes.
 * Unknown server failures intentionally return null so existing error handling
 * can continue to handle genuine availability failures.
 */
export function getPracticeAnswerRejection(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;

  const body = payload as Record<string, unknown>;
  const nestedError = body.error && typeof body.error === "object"
    ? body.error as Record<string, unknown>
    : null;
  const detail = body.detail && typeof body.detail === "object"
    ? body.detail as Record<string, unknown>
    : null;

  const rawReason =
    body.reason ??
    body.rejection_reason ??
    body.error_code ??
    nestedError?.reason ??
    nestedError?.code ??
    detail?.reason ??
    detail?.code;
  const reason = typeof rawReason === "string" ? rawReason.trim().toLowerCase() : "";

  if (NO_SPEECH_REASONS.has(reason)) return EMPTY_TRANSCRIPT_MESSAGE;
  if (NON_ENGLISH_REASONS.has(reason)) return NON_ENGLISH_TRANSCRIPT_MESSAGE;

  const explicitlyRejected =
    body.status === "rejected" ||
    body.accepted === false ||
    nestedError?.status === "rejected";
  if (!explicitlyRejected) return null;

  const transcript = typeof body.transcript === "string" ? body.transcript : undefined;
  return getTranscriptRejection(transcript, body as TranscriptMetadata) ?? PRACTICE_ANSWER_REJECTED_MESSAGE;
}

export function getPracticeAnswerErrorRejection(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const response = (error as { response?: { data?: unknown } }).response;
  return getPracticeAnswerRejection(response?.data);
}
