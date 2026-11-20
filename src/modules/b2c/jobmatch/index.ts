// Front door of b2c/jobmatch (Stage 3 moves P2a-12a AB#3310, P2a-12b AB#3334, P2a-12c AB#3337,
// batch 2 AB#3340: the match/skills prop types of the app-side _types folder, types only, under types/;
// batch 3 AB#3347: its highlighter.ts/suggestions.ts prop types too, types only, under types/; the folder's
// index.ts barrel stays in app/(jobs)/jobmatch/_components/_types/ and re-exports all four through the bridges).
// batch 4 AB#3348: analysis/DownloadMenu.tsx, a 'use client' download-format menu (default export + type DownloadFormat).
// batch 6 AB#3352: bands.ts (the shared Job Match score bands, from lib/job-match/) and resume/ResumeHeader.tsx, a 'use client'
// resume header whose RESUME_FONTS list the Job Match resume template uses. Only the component is published here: RESUME_FONTS
// is a plain data array inside a 'use client' module, so a server importer of this front door would get a client reference.
// Its users keep importing it from the leaf (old path bridge or modules/b2c/jobmatch/resume/ResumeHeader).
// The HighlightSpan/TokenAliases published here are the LIVE ones from types/highlighter.ts.
// The pure score helpers, the fix-mirror helpers (fixMirror.ts), the overview page CSS text
// (wizardOverviewStyles.ts) and the JD highlighter's TOKEN_ALIASES and escapeRegex/clamp01
// (highlighter/utils/) so far. highlighter/_types.ts is NOT re-exported here: only its
// TokenAliases is used (by highlighter/utils/constants.ts); its HighlightSpan/SkillMatch/MatchResult
// have no users and differ from the live types in ./types/highlighter.ts (moved from
// app/(jobs)/jobmatch/_components/_types/ in AB#3347; Stage 5 cleanup: one definition). Still at their old paths: the highlighter itself
// (app/(jobs)/jobmatch/_components/_lib/utils/highlighter.ts imports the app-side _types folder)
// and the app/(jobs)/jobmatch route files.
// finish-4 AB#3435: JobMatchShellContext.tsx, analysis/CustomizePanel.tsx, analysis/customization.ts, resume/JobMatchSectionEditor.tsx,
// resume/JobMatchTemplateThree.tsx and resume/resumeKeywordHighlights.tsx moved here; they are reached by their leaf paths, not published here.
// slice 2 AB#3454: JobMatchHomePage.tsx, landing/* (9 sections), wizard/* (5), analysis/applyResumeLayout.ts with the 12 CSS modules they
// import, plus jobmatchSession.ts (from utils/, sessionStorage). Reached by their leaf paths (old-path bridges), not published here.
// AB#3489: api/parserApi.ts (shared with ATS, cover letter and mock interview; roadmap -> b2c/jobmatch) moved here as parserApi.ts
// (old path is a bridge, all its other importers keep it). Published for b2c/jobs fixResumeForJob.ts: the four parser calls it uses
// and writeJobmatchSessionSnapshot (jobmatchSession.ts); the rest stays leaf-only.
export * from './metricBlank';
export * from './sectionImpact';
export * from './fixMirror';
export * from './wizardOverviewStyles';
export * from './highlighter/utils/constants';
export * from './highlighter/utils/helpers';
export * from './types/match';
export * from './types/skills';
export * from './types/highlighter';
export * from './types/suggestions';
export { default as DownloadMenu } from './analysis/DownloadMenu';
export type { DownloadFormat } from './analysis/DownloadMenu';
export * from './bands';
export { default as ResumeHeader } from './resume/ResumeHeader';
export { matchResumeAndJD, getResume, getMatchAnalytics, parseJDText } from './parserApi';
export { writeJobmatchSessionSnapshot } from './jobmatchSession';
