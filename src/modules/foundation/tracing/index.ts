// Front door of foundation/tracing (Stage 3 move AB#3291).
// Correlation id (sessionStorage, X-Correlation-ID) and the API trace logger.
// Moved out of foundation/http; foundation/http keeps bridges at its old paths
// and its own front door still re-exports these names.
export * from './correlationId';
export * from './tracing';
