'use client';
// Split door of b2c/dashboard (AB#3806): only the dashboard context (../DashboardContext), so importing it loads one leaf, not the
// module. Same shape as the old bridge src/contexts/DashboardContext.tsx (one context instance: both re-export the same leaf).
export { DashboardProvider, useDashboard } from '../DashboardContext';
