// Split door of candidate-features/resume-builder (AB#3642, same pattern as AB#3494): only scoreSectionRouting, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/builder/creation/_utils/scoreSectionRouting.ts.
export * from '../creation/_utils/scoreSectionRouting';
