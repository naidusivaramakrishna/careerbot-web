// Front door of assessment-runner/coding (Stage 3 AB#3410). So far the coding-test shapes and constants (types.ts, incl. the runtime
// CRITERION_ORDER) and the language/difficulty UI constants + normalizeScore (ui.ts), both from src/app/coding-test/_lib/.
// Still at their old path: the coding-test API clients (_lib/api.ts, gradingApi.ts, runApi.ts, sessionApi.ts, streamSse.ts - they send
// session cookies / tenant headers) and the coding-test screens (_components).
export * from './types';
export * from './ui';
