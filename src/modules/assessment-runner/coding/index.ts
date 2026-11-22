// Front door of assessment-runner/coding (Stage 3 AB#3410, AB#3413). So far the coding-test shapes and constants (types.ts, incl. the
// runtime CRITERION_ORDER) and the language/difficulty UI constants + normalizeScore (ui.ts), both from src/app/coding-test/_lib/, and the
// coding-test screen components from src/app/coding-test/_components/ (in _components/, AB#3413). CodeEditor and OutputPanel are NOT
// exported as values: callers load them lazily with next/dynamic by file path (CodeEditor pulls @monaco-editor/react), so the door must
// not invite a static import. CodeEditorProps is exported as a type (erased at build).
// _lib/ holds layout shims only (the moved components keep their '../_lib/*' imports byte-for-byte); they are not part of the door.
// The coding-test API clients (api.ts, gradingApi.ts, runApi.ts, sessionApi.ts, streamSse.ts - they send session cookies / tenant
// headers) moved to this folder's root (AB#3487) but are NOT exported from this door: a door importer must not pull the http client (the clients reach it through foundation/http/doors/http).
// config/codingTest.ts (CODING_TEST_API, AB#3538, from candidate-features/practice) is read by leaf path and not exported here.
// Still at their old path: the unused _components (GradingResultPanel, SubmissionPanel, TestCasePanel; Stage 5 list).
// Split doors (doors/, AB#3542, used by assessment-runner/kit): types and ui.
// No run-client, CodeEditor or OutputPanel door: kit/CodingStep keeps @/app/coding-test/_lib/runApi and its lazy legacy CodeEditor and OutputPanel imports (a door added a re-export module to JS chunks).
export * from './types';
export * from './ui';
export { default as CelebrationModal } from './_components/CelebrationModal';
export { default as JudgePanel } from './_components/JudgePanel';
export type { CodeEditorProps } from './_components/CodeEditor';
