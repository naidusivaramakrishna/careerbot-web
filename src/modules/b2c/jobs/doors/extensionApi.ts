// Split door of b2c/jobs (AB#3642, same pattern as AB#3494): only extensionApi, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/api/extensionApi.ts.
export * from '../extensionApi';
