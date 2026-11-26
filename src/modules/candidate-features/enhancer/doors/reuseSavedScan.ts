// Split door of candidate-features/enhancer (AB#3804, same pattern as AB#3494): only reuseSavedScan, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/utils/reuseSavedScan.ts.
export * from '../reuseSavedScan';
