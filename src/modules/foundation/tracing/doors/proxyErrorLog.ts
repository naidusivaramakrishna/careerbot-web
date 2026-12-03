// Split door of foundation/tracing (AB#3494 pattern): only the rewrite-proxy log redaction (AB#4247),
// used by src/instrumentation.ts at server start. Server-side only by use; no browser or prom-client code.
export * from '../proxyErrorLog';
