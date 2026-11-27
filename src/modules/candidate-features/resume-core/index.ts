// Front door of candidate-features/resume-core (Stage 3 batch 7 AB#3367, batch 8 AB#3369). So far the parse-warning helper
// (parseWarnings.ts) and the resume-list date formatter (formatDateResume.ts), both from src/utils/, and the domain skill catalogue
// (domainSkills.ts, from src/config/). AB#3480 moved the remaining used files here (resumeApi, resumeParsingApi, suggestionGenerationApi,
// layoutOptions, resumeMappers, sectionRouter, primaryResume, sectionReference, structureNames, hooks/*, components/templates/*); they are
// reached by leaf paths through the old-path bridges and are NOT published here (the API clients would pull the HTTP client into every
// door importer). Still at its old path: utils/resumeSkillInjector (no importer, Stage 5 candidate).
// AB#3568 moved src/types/api.types.ts (types/api.types.ts) and src/lib/resumeRegion.ts (resumeRegion.ts) here. This door publishes their
// TYPES only (erased, so door importers load no code); the region helpers are reached through the old-path bridge src/lib/resumeRegion.ts.
// The layout options have their own split door (doors/layoutOptions.ts).
// AB#3807 moved src/api/parserApi.ts here (parserApi.ts; not published here either): the module importers in ats, jobmatch and jobs use the
// 12-name split door doors/parserApi.ts, legacy importers the old-path bridge.
// AB#3838 moved src/modules/b2c/jobs/jobsApi.ts here (jobsApi.ts, byte-identical; not published here either): candidate-features may not
// import b2c (W3). It is reached through the whole-leaf split door doors/jobsApi.ts (the b2c/jobs old-path bridge) and the old-path bridges.
export * from './parseWarnings';
export * from './formatDateResume';
export * from './domainSkills';
export type * from './types/api.types';
export type { ResumeRegion } from './resumeRegion';
