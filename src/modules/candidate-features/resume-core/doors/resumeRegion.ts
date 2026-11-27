// Split door of candidate-features/resume-core (AB#3663, AB#3717): only the resumeRegion names resume-builder uses, so importing it pulls in one leaf, not the module.
export { DEFAULT_RESUME_REGION } from '../resumeRegion';
export { RESUME_REGIONS } from '../resumeRegion';
export { isResumeRegion } from '../resumeRegion';
export { trackRegionSave } from '../resumeRegion';
export { waitForPendingRegionSave } from '../resumeRegion';
export { withRegionPersonalFields } from '../resumeRegion';
export type { ResumeRegion } from '../resumeRegion';
export { withRegionEducation } from '../resumeRegion';
export { saveResumeRegion, clearSavedResumeRegion, getSavedResumeRegion, hasSavedResumeRegion, regionFromPhone } from '../resumeRegion';
