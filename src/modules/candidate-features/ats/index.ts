// Front door of candidate-features/ats (Stage 3 batch 9 AB#3376). So far the "request never got an HTTP answer" helper (networkError.ts,
// from src/utils/) used by the ATS upload flow. Still at their old paths: app/(resume)/ats and atslogin, api/resumeatsapi and app/api/ats-score.
export * from './networkError';
