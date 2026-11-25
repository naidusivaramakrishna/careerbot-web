// Split door of candidate-features/enhancer (AB#3690, AB#3717): only enhanceResume and the BlankSlot type, so importing it pulls in one leaf, not the module.
export { enhanceResume } from '../enhancerApi';
export type { BlankSlot } from '../enhancerApi';
