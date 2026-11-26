// Split door of candidate-features/resume-builder (AB#3851, resume list route finish): only computePreviewScore, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/builder/creation/_lib/computePreviewScore.ts.
export * from '../creation/_lib/computePreviewScore';
