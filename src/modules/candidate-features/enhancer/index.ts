// Front door of candidate-features/enhancer (Stage 3 batch 7 AB#3367). So far the applied-fixes counter (appliedFixes.ts) and the scan
// response adapter (aiScanResponse.ts), both from src/utils/. AB#3478 moved api/enhancerApi (enhancerApi.ts) and utils/verifyEnhancedRefresh
// (verifyEnhancedRefresh.ts) here; not published in this door (the enhancer HTTP client would reach every door importer); importers keep the
// old bridge paths until Stage 5. layoutOptions.ts is a layout shim for enhancerApi's unchanged './layoutOptions' import (real file
// resume-core/layoutOptions.ts, reached through resume-core's doors/layoutOptions split door). AB#3568 rewired the files to front doors and
// siblings (foundation/tracing, resume-core types, ./aiScanResponse, ./appliedFixes); the finish PR rewired the last 3 legacy imports (enhancerApi ->
// foundation/http door + foundation/logger, verifyEnhancedRefresh -> ./enhancerApi), so the folder has 0 legacy imports. Old bridges stay until Stage 5.
export * from './appliedFixes';
export * from './aiScanResponse';
