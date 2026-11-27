// @refactor-door AB#3869: delete with the old bridge src/hooks/useCreditsBalance.ts in Stage 5
// Split door of b2c/billing (frozen credit/payment imports, part D): only the credit balance hook leaf, for b2c/app-shell Header (a later
// final pass rewires it here). Same shape as the old bridge src/hooks/useCreditsBalance.ts.
export * from '../useCreditsBalance';
