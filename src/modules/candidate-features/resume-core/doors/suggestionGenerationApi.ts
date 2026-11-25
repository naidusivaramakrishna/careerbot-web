// Split door of candidate-features/resume-core (AB#3717): only the suggestion-generation names resume-builder uses, so importing it pulls in one leaf, not the module.
export { generateAIDescription } from '../suggestionGenerationApi';
export type { AIContentType } from '../suggestionGenerationApi';
