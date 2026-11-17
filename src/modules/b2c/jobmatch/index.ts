// Front door of b2c/jobmatch (Stage 3 moves P2a-12a AB#3310, P2a-12b AB#3334, P2a-12c AB#3337).
// The pure score helpers, the fix-mirror helpers (fixMirror.ts), the overview page CSS text
// (wizardOverviewStyles.ts) and the JD highlighter's leaf support files (highlighter/: types,
// TOKEN_ALIASES, escapeRegex/clamp01) so far. Still at their old paths: the highlighter itself
// (app/(jobs)/jobmatch/_components/_lib/utils/highlighter.ts imports the app-side _types folder),
// lib/job-match/bands.ts (path-whitelisted by statusColors.test.ts), utils/jobmatchSession.ts
// (sessionStorage) and the app/(jobs)/jobmatch route files. api/parserApi.ts is shared with ATS,
// cover letter and mock interview; its destination is decided separately.
export * from './metricBlank';
export * from './sectionImpact';
export * from './fixMirror';
export * from './wizardOverviewStyles';
export * from './highlighter/_types';
export * from './highlighter/utils/constants';
export * from './highlighter/utils/helpers';
