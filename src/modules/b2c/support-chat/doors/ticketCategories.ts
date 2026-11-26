// @refactor-door AB#3825: delete with the old bridge src/lib/ticketCategories.ts in Stage 5
// Split door of b2c/support-chat (final pass A): only the ticket categories / status leaf, so importers (b2c/dashboard support-history)
// do not load the module index. Same shape as the old bridge src/lib/ticketCategories.ts.
export * from '../ticketCategories';
