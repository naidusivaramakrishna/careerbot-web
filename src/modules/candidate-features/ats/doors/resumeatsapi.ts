// @refactor-door AB#3801: delete with the old bridge src/api/resumeatsapi.ts in Stage 5
// Split door of candidate-features/ats (finish b2c/dashboard): only the resumeatsapi client, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/api/resumeatsapi.ts.
export * from '../api/resumeatsapi';
