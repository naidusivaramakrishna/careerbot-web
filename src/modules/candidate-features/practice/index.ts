// Front door of candidate-features/practice (Stage 3 batch 9 AB#3376). So far the coding-test API path constants (config/codingTest.ts,
// from src/config/) and the mock-test results PDF page slicer (reportPagination.ts, from src/lib/).
// AB#3473 moved the communication, interview-prep and mock-interview API clients, seenQuestionIds, types/codingTest and the
// app/(interview) screen parts (communication/, mock-interview/, mock-test/, prep/) into this folder; they are reached by leaf path
// (old paths are bridges) and are not published here, so the http client is not pulled into every door importer.
// Still at their old paths: the app/(interview) route files and the coding-test screens (AB#3546 moved api/mockTestApi here; four unused components stay).
export * from '@/modules/assessment-runner/coding/doors/codingTestConfig';
export * from './reportPagination';
// Batch 13 (AB#3395): the mock-test category, section-size and company constants (mockTestConstants.ts, from src/lib/).
export * from './mockTestConstants';
