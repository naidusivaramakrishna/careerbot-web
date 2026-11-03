// Front door of foundation/config (Stage 3 moves P2a-1b AB#2985, P2a-1c AB#3031,
// P2a-1d AB#3043).
// appConfig.ts is the old src/config/index.ts; it re-exports COMPANY_CONFIG and
// ROUTES from ./company and ./routes (same bindings as the two lines above it).
// Its UI_CONFIG / API_CONFIG / PAYMENT_MESSAGES are payment-specific and move to
// billing in a later stage.
export * from './routes';
export * from './company';
export * from './appConfig';
export * from './internalPath';
