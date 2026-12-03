// Shared API client for all coding-test surfaces (R1 standalone + R2 mock interview).
// R2's CodingStep imports from here so it has no dependency on route-local _lib paths.
export { fetchProblems, fetchProblem, CodingTestApiError } from '@/modules/assessment-runner/coding/api';
export { mockGrade, fetchProgress, GradingApiError } from '@/modules/assessment-runner/coding/gradingApi';
export { runCode, submitCode, RunApiError } from '@/modules/assessment-runner/coding/runApi';
export {
  fetchDashboard,
  fetchLanguageHome,
  fetchLanguageTopics,
  fetchTopicQuestions,
  fetchDifficultyCount,
  fetchAdvancedPracticeTopics,
  fetchAdvancedPracticeProblems,
  fetchAdvancedPracticeProblem,
} from '@/modules/assessment-runner/coding/api';
