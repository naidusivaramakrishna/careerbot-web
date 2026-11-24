'use client';
// Split door of foundation/ui (AB#3642, same pattern as AB#3494): only AutoPaginator, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/components/common/AutoPaginator.tsx.
export { default } from '../AutoPaginator';
