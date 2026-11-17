// Front door of b2c/jobmatch (Stage 3 move P2a-12a, AB#3310). Only the pure score
// helpers so far. Still at their old paths: lib/job-match/bands.ts (path-whitelisted
// by statusColors.test.ts), utils/jobmatchSession.ts (sessionStorage) and the
// app/(jobs)/jobmatch route files. api/parserApi.ts is shared with ATS, cover
// letter and mock interview; its destination is decided separately.
export * from './metricBlank';
export * from './sectionImpact';
