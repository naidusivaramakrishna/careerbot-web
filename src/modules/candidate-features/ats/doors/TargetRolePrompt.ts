'use client';
// Split door of candidate-features/ats (AB#3717): only TargetRolePrompt, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/components/common/TargetRolePrompt.tsx.
export { default } from '../_components/TargetRolePrompt';
