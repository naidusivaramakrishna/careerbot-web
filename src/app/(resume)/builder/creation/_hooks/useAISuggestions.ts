import { useState } from "react";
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

export function useAISuggestions({ topUp = false }: UseAISuggestionsOptions = {}) {
  const [loadingIndex, setLoadingIndex] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<Record<number, string[]>>({});
  const [activePopup, setActivePopup] = useState<number | null>(null);

  const generateSuggestions = async (
    index: number,
    prompt: string,
    type: AIContentType = "experience"
  ) => {
    if (!prompt) return;
    setLoadingIndex(index);

    try {
      let options = await generateAIDescription(type, prompt);

      // A bullet section needs several points to choose from, but the AI can answer with one. Ask once more and keep
      // the new, different ones; if that request fails the first answer is still shown. (The summary is a single
      // paragraph the user replaces, so it is left alone.)
      if (topUp && type !== "summary" && options.length < MIN_OPTIONS) {
        try {
          options = mergeOptions(options, await generateAIDescription(type, prompt));
        } catch (err) {
          logger.warn("Could not top up AI suggestions:", err);
        }
      }

      setSuggestions((prev) => ({
        ...prev,
        [index]: options,
      }));
      setActivePopup(index);
    } catch (err) {
      logger.error("Error generating AI suggestions:", err);
      toast.error("Error generating suggestions. Please try again.");
    } finally {
      setLoadingIndex(null);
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
