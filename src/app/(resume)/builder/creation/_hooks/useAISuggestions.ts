import { useEffect, useRef, useState } from "react";
import { generateAIDescription } from "@/api/suggestionGenerationApi";
import type { AIContentType } from "@/api/suggestionGenerationApi";
import logger from "@/lib/logger";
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
 * Request budget of ONE AI Writer click (a request is a POST /ai/generate-description, re-sent only as noted below; its
 * backend cost is not settled yet):
 * - default (profile forms, Professional Summary): exactly 1 request.
 * - `topUp: true` (the builder's 7 bullet sections): 1 request, plus at most 1 more, sent only when the first answer
 *   had fewer than MIN_OPTIONS points and the type is not "summary". Never more than 2. The extra one opts out of the
 *   HTTP layer's re-sends (skipAiRetry), so it is one POST; the first request keeps them (up to 3 more tries while
 *   the AI service answers "unavailable", as for every AI call).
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
