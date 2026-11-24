// Split door of foundation/utils (AB#3642, same pattern as AB#3494): only apiErrorCode, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/utils/apiErrorCode.ts.
export * from '../apiErrorCode';
