// Front door of foundation/http (Stage 3 moves P2a-1b AB#2985, P2a-4 S3 AB#3154).
// The HTTP layer: correlation id, idempotency key, tracing, query-string utils
// and, since S3, the app's http client (http.ts, moved from src/lib/http.ts).
export * from '@/modules/foundation/tracing/doors/correlationId';
export * from './idempotencyKey';
export * from '@/modules/foundation/tracing/doors/tracing';
export * from './utils';
export * from './http';
export { default } from './http';
