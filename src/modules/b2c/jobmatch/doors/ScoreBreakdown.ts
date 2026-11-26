'use client';
// Split door of b2c/jobmatch: only ScoreBreakdown (default export), so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(jobs)/jobmatch/_components/analysis/ScoreBreakdown.tsx.
export { default } from '../analysis/ScoreBreakdown';
