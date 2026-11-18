// Front door of candidate-features/enhancer (Stage 3 batch 7 AB#3367). So far the applied-fixes counter (appliedFixes.ts) and the scan
// response adapter (aiScanResponse.ts), both from src/utils/. Still at their old paths: api/enhancerApi and utils/verifyEnhancedRefresh
// (imports enhancerApi).
export * from './appliedFixes';
export * from './aiScanResponse';
