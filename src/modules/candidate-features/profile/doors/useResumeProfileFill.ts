'use client';
// Split door of candidate-features/profile (finish b2c/dashboard): only the useResumeProfileFill hook (and its FillStep/FillResult types),
// so importing it pulls in one leaf, not the profile index. Same shape as the old bridge src/hooks/useResumeProfileFill.ts.
export * from '../useResumeProfileFill';
