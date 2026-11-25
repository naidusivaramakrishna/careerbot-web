// Split door of candidate-features/resume-core (AB#3664, same pattern as AB#3494): only resumeParsingApi, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/api/resumeParsingApi.ts.
export * from '../resumeParsingApi';
