// @refactor-door AB#3655: delete with the old bridge src/api/insightsApi.ts in Stage 5
// Split door of b2c/dashboard (AB#3655, finish b2c/jobs): only the insightsApi leaf. Same shape as the old bridge src/api/insightsApi.ts.
export * from '../insightsApi';
export { default } from '../insightsApi';
