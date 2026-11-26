// Split door of foundation/config (AB#3804, same pattern as AB#3494): only internalPath, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/lib/internalPath.ts.
export * from '../internalPath';
