// Split door of candidate-features/resume-builder (AB#3800, same pattern as AB#3494): only useAISuggestions, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/builder/creation/_hooks/useAISuggestions.ts.
export * from '../creation/_hooks/useAISuggestions';
