// Front door of candidate-features/enhancer (Stage 3 batch 7 AB#3367). So far the applied-fixes counter (appliedFixes.ts) and the scan
// response adapter (aiScanResponse.ts), both from src/utils/. AB#3478 moved api/enhancerApi (enhancerApi.ts) and utils/verifyEnhancedRefresh
// (verifyEnhancedRefresh.ts) here; not published in this door (the enhancer HTTP client would reach every door importer); importers keep the
// old bridge paths until Stage 5. layoutOptions.ts is a layout shim for enhancerApi's unchanged './layoutOptions' import (real file
// resume-core/layoutOptions.ts, reached through resume-core's doors/layoutOptions split door). AB#3568 rewired the files to front doors and
// siblings where that adds no page JS (foundation/tracing, resume-core types, ./aiScanResponse, ./appliedFixes); 3 legacy imports stay
// (enhancerApi -> @/lib/http and @/lib/logger, verifyEnhancedRefresh -> @/api/enhancerApi): their rewires added modules to page/shared chunks.
export * from './appliedFixes';
export * from './aiScanResponse';
