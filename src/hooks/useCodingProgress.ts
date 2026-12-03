'use client';

import { fetchDashboard } from '@/modules/assessment-runner/coding/api';
import { usePracticeData } from '@/modules/assessment-runner/coding/usePracticeData';

export function useCodingProgress() {
  return usePracticeData(fetchDashboard);
}
