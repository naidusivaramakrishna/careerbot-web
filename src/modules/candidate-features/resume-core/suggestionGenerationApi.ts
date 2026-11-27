import { httpClient } from "@/modules/foundation/http/doors/http";

export type AIContentType = "experience" | "project" | "summary";

interface AISuggestion {
  id: string;
  text: string;
}

interface AIGenerateResponse {
  success?: boolean;
  data?: {
    type?: string;
    suggestions?: AISuggestion[];
    tokens?: Record<string, number>;
  };
  // Legacy flat fields (kept for backwards compat)
  description?: string;
  summary?: string;
  content?: string;
}

export type GenerateAIDescriptionOptions = {
  /**
   * Do not let the shared HTTP layer re-send this request: neither on AI_SERVICE_UNAVAILABLE (up to 3 more tries) nor
   * after the token refresh of a plain-text 500 (one replay); see http.ts. For an optional extra request (the AI Writer
   * top-up): one POST, or two when it answers 401 (refused before the AI runs; still refreshed and replayed once), or
   * one more when that 401 waited for another request's token refresh (see useAISuggestions).
   */
  skipAiRetry?: boolean;
};

export const generateAIDescription = async (
  type: AIContentType,
  prompt: string,
  options: GenerateAIDescriptionOptions = {}
): Promise<string[]> => {
  const request = { type, prompt };
  const response = options.skipAiRetry
    ? await httpClient.post<AIGenerateResponse>("/ai/generate-description", request, { _skipAiRetry: true, _skipCrashReplay: true })
    : await httpClient.post<AIGenerateResponse>("/ai/generate-description", request);

  const body = response.data;

  // New structured format: { success, data: { suggestions: [{id, text}] } }
  const structured = body?.data?.suggestions;
  if (Array.isArray(structured) && structured.length > 0) {
    return structured.map(s => s.text.trim()).filter(Boolean).slice(0, 5);
  }

  // Legacy fallback: single string in summary / description / content
  const flat =
    body?.summary?.trim() ||
    body?.description?.trim() ||
    body?.content?.trim() ||
    "";

  if (!flat) throw new Error("No content returned from AI");

  return flat
    .split(/\n+/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 5);
};
