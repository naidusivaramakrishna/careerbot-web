// @refactor-door AB#3869: delete with the old bridge src/api/quotaApi.ts in Stage 5
// Split door of b2c/billing (frozen credit/payment imports, part D): only the quota API leaf (b2c/dashboard DashboardContext). Same shape as
// the old bridge src/api/quotaApi.ts.
export * from '../quotaApi';
