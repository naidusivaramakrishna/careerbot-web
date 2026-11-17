// Front door of b2c/jobmatch (Stage 3 move P2a-12a, AB#3310). Only the pure score
// helpers so far; bands.ts (path-whitelisted by statusColors.test.ts),
// utils/jobmatchSession.ts (sessionStorage), api/parserApi.ts and the
// app/(jobs)/jobmatch route files follow in later moves.
export * from './metricBlank';
export * from './sectionImpact';
