// Server-only door of foundation/tracing (Stage 3 move, foundation leftovers): the web metrics registry (prom-client),
// the route-handler wrapper, the scrape-auth gate and the client-error limits. NOT re-exported from index.ts on
// purpose: prom-client must never enter a client bundle.
export * from './clientErrorLimits';
export * from './registry';
export * from './scrapeAuth';
export * from './withApiMetrics';
