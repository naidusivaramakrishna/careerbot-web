// @refactor-door AB#3871: delete with the old bridge src/api/institutionApi.ts in Stage 5
// Split door of college/institution: only the institution API client. Same shape as the old bridge.
export * from '../api/institutionApi';
export { default } from '../api/institutionApi';
