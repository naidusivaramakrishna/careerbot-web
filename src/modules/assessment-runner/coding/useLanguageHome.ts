'use client';

import { useCallback } from 'react';
import { fetchLanguageHome } from './api';
import type { CodingTestLanguage, LanguageHomeResponse, LanguageStats } from './types';
import { usePracticeData } from './usePracticeData';

export function useLanguageHome(language: CodingTestLanguage) {
  const load = useCallback((signal: AbortSignal) => fetchLanguageHome(language, signal), [language]);
  return usePracticeData(load);
}

export function toLanguageStats(data: LanguageHomeResponse): LanguageStats {
  return {
    totalProblems: data.total_problems,
    topicCount: data.total_topics,
    streak: data.streak_days,
    solvedCount: data.problems_solved,
    completionPct: data.completion_pct,
  };
}
