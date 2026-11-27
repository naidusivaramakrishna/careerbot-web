'use client';
// Split door of candidate-features/enhancer (AB#3804, same pattern as AB#3494): only PriorFixesDialog, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/components/common/PriorFixesDialog.tsx.
export { default } from '../PriorFixesDialog';
