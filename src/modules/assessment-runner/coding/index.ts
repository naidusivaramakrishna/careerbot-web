// Front door of assessment-runner/coding (Stage 3 AB#3410, AB#3413). So far the coding-test shapes and constants (types.ts, incl. the
// runtime CRITERION_ORDER) and the language/difficulty UI constants + normalizeScore (ui.ts), both from src/app/coding-test/_lib/, and the
// coding-test screen components from src/app/coding-test/_components/ (in _components/, AB#3413). CodeEditor and OutputPanel are NOT
// exported as values: callers load them lazily with next/dynamic by file path (CodeEditor pulls @monaco-editor/react), so the door must
// not invite a static import. CodeEditorProps is exported as a type (erased at build).
// _lib/ holds layout shims only (the moved components keep their '../_lib/*' imports byte-for-byte); they are not part of the door.
// Still at their old path: the coding-test API clients (_lib/api.ts, gradingApi.ts, runApi.ts, sessionApi.ts, streamSse.ts - they send
// session cookies / tenant headers) and the unused _components (GradingResultPanel, SubmissionPanel, TestCasePanel).
export * from './types';
export * from './ui';
export { default as CelebrationModal } from './_components/CelebrationModal';
export { default as JudgePanel } from './_components/JudgePanel';
export type { CodeEditorProps } from './_components/CodeEditor';
