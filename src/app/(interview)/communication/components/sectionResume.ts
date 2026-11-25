export function shouldShowSectionStartModal(): boolean {
  if (typeof window === 'undefined') return true;

  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const isAssessmentReload =
    localStorage.getItem('test_start_date') && navigation?.type === 'reload';

  return !isAssessmentReload;
}
