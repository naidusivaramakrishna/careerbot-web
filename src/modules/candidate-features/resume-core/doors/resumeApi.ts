// Split door of candidate-features/resume-core (AB#3642, same pattern as AB#3494): only resumeApi, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/api/resumeApi.ts.
export * from '../resumeApi';
