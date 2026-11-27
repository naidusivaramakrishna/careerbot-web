// Split door of candidate-features/resume-builder (AB#3642, same pattern as AB#3494): only careerLevel, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/templates/_utils/careerLevel.ts.
export * from '../templates/_utils/careerLevel';
