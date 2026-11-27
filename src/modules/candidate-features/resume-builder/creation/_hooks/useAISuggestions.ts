import { useEffect, useRef, useState } from "react";
import { generateAIDescription } from "@/modules/candidate-features/resume-core/doors/suggestionGenerationApi";
import type { AIContentType } from "@/modules/candidate-features/resume-core/doors/suggestionGenerationApi";
import logger from "@/modules/foundation/logger/doors/logger";
import { toast } from "sonner";
import { MIN_OPTIONS, mergeOptions } from "../_lib/suggestionOptions";

export type UseAISuggestionsOptions = {
  /**
   * Ask the AI a second time when it answers with fewer than MIN_OPTIONS points (never for "summary"). Off unless
   * a caller opts in: the top-up is a second, possibly billed /ai/generate-description call per click, so only the
   * resume builder's bullet sections ask for it, never the profile forms.
   */
  topUp?: boolean;
};

/**
 * Request budget of ONE AI Writer click (a request is one generateAIDescription call; its backend cost is not settled
 * yet). The shared HTTP layer (http.ts) may re-send a request's POST /ai/generate-description, so the POST counts are:
 * - default (profile forms, Professional Summary): 1 request. Its POST is re-sent up to 3 times while the AI service
 *   answers "unavailable", and once after the token refresh that follows a 401 or a plain-text 500 (once per
 *   request): at most 5 POSTs, as for every AI call.
 * - `topUp: true` (the builder's 7 bullet sections): that request, plus at most 1 more, sent only when the first answer
 *   had fewer than MIN_OPTIONS points and the type is not "summary". Never more than 2 requests. The extra one opts out
 *   of the "unavailable" re-sends and of the plain-text-500 replay (skipAiRetry), so it is 1 POST, or 2 when it
 *   answers 401 (refused before the AI runs; replayed once after the token refresh). At most 7 POSTs per click.
 * - one race goes past these counts: a 401 or plain-text 500 that arrives while ANOTHER request's token refresh is
 *   running waits for that refresh and is replayed without using up its own refresh-and-replay (http.ts), so each
 *   such wait can add 1 POST (the top-up's plain-text 500 is still not replayed).
 * - a click on an entry whose request is still running is ignored (a double-click sends nothing extra).
 * - after unmount no top-up is sent and a late answer is dropped (a first request already sent is not aborted).
 */
export function useAISuggestions({ topUp = false }: UseAISuggestionsOptions = {}) {
  const [loadingIndex, setLoadingIndex] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<Record<number, string[]>>({});
  const [activePopup, setActivePopup] = useState<number | null>(null);
  // Entries with a request in flight (a ref, so a second click in the same tick already sees the first).
  const inFlightRef = useRef<Set<number>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const generateSuggestions = async (
    index: number,
    prompt: string,
    type: AIContentType = "experience"
  ) => {
    if (!prompt) return;
    if (inFlightRef.current.has(index)) return;
    inFlightRef.current.add(index);
    setLoadingIndex(index);

    try {
      let options = await generateAIDescription(type, prompt);
      if (!mountedRef.current) return;

      // A bullet section needs several points to choose from, but the AI can answer with one. Ask once more and keep
      // the new, different ones; if that request fails the first answer is still shown. (The summary is a single
      // paragraph the user replaces, so it is left alone.)
      if (topUp && type !== "summary" && options.length < MIN_OPTIONS) {
        try {
          options = mergeOptions(options, await generateAIDescription(type, prompt, { skipAiRetry: true }));
        } catch (err) {
          logger.warn("Could not top up AI suggestions:", err);
        }
        if (!mountedRef.current) return;
      }

      setSuggestions((prev) => ({
        ...prev,
        [index]: options,
      }));
      setActivePopup(index);
    } catch (err) {
      logger.error("Error generating AI suggestions:", err);
      if (mountedRef.current) toast.error("Error generating suggestions. Please try again.");
    } finally {
      inFlightRef.current.delete(index);
      // Another entry's request may still run: keep (or hand the spinner back to) that entry.
      const stillLoading = inFlightRef.current.values().next().value ?? null;
      if (mountedRef.current) setLoadingIndex((current) => (current === index ? stillLoading : current));
    }
  };

  return {
    loadingIndex,
    suggestions,
    activePopup,
    setActivePopup,
    generateSuggestions,
  };
}
