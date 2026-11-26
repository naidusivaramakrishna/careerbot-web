// Split door of candidate-features/resume-builder (AB#3851, resume list route finish): only activeTemplateDomain, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/templates/_utils/activeTemplateDomain.ts.
export * from '../templates/_utils/activeTemplateDomain';
