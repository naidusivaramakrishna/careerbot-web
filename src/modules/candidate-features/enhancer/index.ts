// Front door of candidate-features/enhancer (Stage 3 batch 7 AB#3367). So far the applied-fixes counter (appliedFixes.ts) and the scan
// response adapter (aiScanResponse.ts), both from src/utils/. AB#3478 moved api/enhancerApi (enhancerApi.ts) and utils/verifyEnhancedRefresh
// (verifyEnhancedRefresh.ts) here; not published in this door (the enhancer HTTP client would reach every door importer); importers keep the
// old bridge paths until Stage 5. layoutOptions.ts is a layout shim for enhancerApi's unchanged './layoutOptions' import (real file src/api/layoutOptions.ts).
export * from './appliedFixes';
export * from './aiScanResponse';
