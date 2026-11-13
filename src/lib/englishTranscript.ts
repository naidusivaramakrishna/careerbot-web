type TranscriptMetadata = {
  language?: string;
  detected_language?: string;
  lang?: string;
};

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
