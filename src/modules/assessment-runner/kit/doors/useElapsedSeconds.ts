// Split door of assessment-runner/kit (AB#3642, same pattern as AB#3494): only useElapsedSeconds, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/hooks/useElapsedSeconds.ts.
export * from '../useElapsedSeconds';
