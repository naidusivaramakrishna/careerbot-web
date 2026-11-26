// @refactor-door AB#3807: delete with the old bridge src/api/parserApi.ts in Stage 5
// Split door of candidate-features/resume-core (AB#3663 pattern, one line per name): only the parserApi names the module importers use
// (b2c/jobmatch Overview + AnalysisContent, b2c/jobs fixResumeForJob, candidate-features/ats resumeatsapi), so they load one leaf, not the module.
export { downloadResumePdf } from '../parserApi';
export { getMatchAnalytics } from '../parserApi';
export { getResume } from '../parserApi';
export { matchResumeAndJD } from '../parserApi';
export { matcherDeleteSection } from '../parserApi';
export { matcherEnhanceApply } from '../parserApi';
export { matcherEnhanceRemove } from '../parserApi';
export { matcherUpdateSections } from '../parserApi';
export { parseJDFile } from '../parserApi';
export { parseJDText } from '../parserApi';
export { parseJDUrl } from '../parserApi';
export { parseResume } from '../parserApi';
