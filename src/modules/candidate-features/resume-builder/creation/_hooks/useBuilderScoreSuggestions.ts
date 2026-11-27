import { useEffect, useRef, useState } from "react";
import { getBuilderScoreSuggestions, type BuilderScoreSuggestionsResponse } from "@/modules/candidate-features/resume-core/doors/resumeApi";

// The server answers 503 while it prepares the suggestions for a resume (SCORE_STATE_BUSY): ask again shortly.
const BUSY_RETRY_MS = 5000;
const BUSY_RETRIES = 3;

interface State {
  resumeId: string | null;
  data: BuilderScoreSuggestionsResponse | null;
  loading: boolean;
  error: string | null;
}

export interface BuilderScoreSuggestionsState {
  /** The AI's suggestions for the resume's current score; null until they have been loaded once. */
  data: BuilderScoreSuggestionsResponse | null;
  loading: boolean;
  /** Why they could not be loaded (the last good list, if any, is still in `data`). */
  error: string | null;
}

const failure = (error: unknown) => error as { response?: { status?: number; data?: { detail?: { message?: string } } }; message?: string };

/**
 * The AI's improvements for a builder resume's calculated score (careerbot-ai, through the backend).
 *
 * Loaded when `enabled` (the score is calculated and current) and again whenever `refreshKey` changes (a new score
 * was calculated). When the score goes out of date the last list stays in `data`, so a card the user just applied
 * does not vanish while the score is worked out again. A list loaded for another resume is never returned.
 */
export function useBuilderScoreSuggestions(
  resumeId: string | null | undefined,
  enabled: boolean,
  refreshKey?: string | number | null,
): BuilderScoreSuggestionsState {
  const [state, setState] = useState<State>({ resumeId: null, data: null, loading: false, error: null });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!enabled || !resumeId) {
      // A request that was still running was cancelled by the cleanup of the previous run and will never answer:
      // do not leave "loading" on (or the last resume's error) with nothing in flight.
      setState((previous) => (previous.loading || previous.error ? { ...previous, loading: false, error: null } : previous));
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState((previous) => ({ ...previous, loading: true, error: null }));

    const load = async (attempt: number): Promise<void> => {
      try {
        const data = await getBuilderScoreSuggestions(resumeId);
        if (!cancelled && alive.current) setState({ resumeId, data, loading: false, error: null });
      } catch (error) {
        if (cancelled || !alive.current) return;
        const status = failure(error).response?.status;
        if (status === 503 && attempt < BUSY_RETRIES) {
          timer = setTimeout(() => { void load(attempt + 1); }, BUSY_RETRY_MS);
          return;
        }
        // 404 / 409: no current score to take suggestions from (yet). Not an error worth showing.
        const quiet = status === 404 || status === 409;
        const message = quiet ? null : failure(error).response?.data?.detail?.message ?? failure(error).message ?? "Could not load suggestions.";
        setState((previous) => ({ ...previous, loading: false, error: message }));
      }
    };
    void load(0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [resumeId, enabled, refreshKey]);

  return {
    data: state.resumeId === (resumeId ?? null) ? state.data : null,
    loading: state.loading,
    error: state.error,
  };
}
