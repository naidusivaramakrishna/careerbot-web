// Front door of candidate-features/resume-core (Stage 3 batch 7 AB#3367, batch 8 AB#3369). So far the parse-warning helper
// (parseWarnings.ts) and the resume-list date formatter (formatDateResume.ts), both from src/utils/, and the domain skill catalogue
// (domainSkills.ts, from src/config/). AB#3480 moved the remaining used files here (resumeApi, resumeParsingApi, suggestionGenerationApi,
// layoutOptions, resumeMappers, sectionRouter, primaryResume, sectionReference, structureNames, hooks/*, components/templates/*); they are
// reached by leaf paths through the old-path bridges and are NOT published here (the API clients would pull the HTTP client into every
// door importer). Still at its old path: utils/resumeSkillInjector (no importer, Stage 5 candidate).
export * from './parseWarnings';
export * from './formatDateResume';
export * from './domainSkills';
