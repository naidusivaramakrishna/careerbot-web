// Split door of candidate-features/enhancer (AB#3690, AB#3717, AB#3797): only the enhancer API names resume-builder uses, so importing it pulls in one leaf, not the module.
export { enhanceResume } from '../enhancerApi';
export { addSkillToEnhancedResume } from '../enhancerApi';
export { applyFix } from '../enhancerApi';
export { autoSaveEnhancedResume } from '../enhancerApi';
export { deleteFix } from '../enhancerApi';
export { deleteSectionItemFromEnhancedResume } from '../enhancerApi';
export { deleteSkillCategoryFromEnhancedResume } from '../enhancerApi';
export { deleteSkillFromEnhancedResume } from '../enhancerApi';
export { downloadEnhancedResume } from '../enhancerApi';
export { getEnhancedResume } from '../enhancerApi';
export { getEnhancementHistory } from '../enhancerApi';
export { getNeedsValue } from '../enhancerApi';
export { parseResumeForEnhancer } from '../enhancerApi';
export { previewEnhancedResumePDFOnly } from '../enhancerApi';
export { renameSkillCategoryInEnhancedResume } from '../enhancerApi';
export { setEnhancedResumeRegion } from '../enhancerApi';
export { updateEnhancedResume } from '../enhancerApi';
export type { BlankSlot } from '../enhancerApi';
