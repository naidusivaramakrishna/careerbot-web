'use client';
// Split door of foundation/ui: only Tabs, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/components/common/Tabs.tsx.
export { default } from '../Tabs';
export type { Tab } from '../Tabs';
