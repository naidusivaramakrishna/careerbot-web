// Front door of candidate-features/resume-core (Stage 3 batch 7 AB#3367, batch 8 AB#3369). So far the parse-warning helper
// (parseWarnings.ts) and the resume-list date formatter (formatDateResume.ts), both from src/utils/, and the domain skill catalogue
// (domainSkills.ts, from src/config/). Still at their old paths: api/resumeApi, resumeParsingApi, suggestionGenerationApi, layoutOptions,
// utils/resumeMappers, resumeSkillInjector, sectionRouter, lib/primaryResume, the resume hooks and components/templates.
export * from './parseWarnings';
export * from './formatDateResume';
export * from './domainSkills';
