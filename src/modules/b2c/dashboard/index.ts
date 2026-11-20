// Front door of b2c/dashboard (Stage 3 batch 6 AB#3352). Publishes only the dashboard data types (dashboard.types.ts, types only,
// from src/types/). AB#3483 moved dashboardApi.ts, insightsApi.ts, DashboardContext.tsx, components/ (the dashboard ClientLayout,
// FirstTimeDashboard, ProfileFillModal) and components/support-history/ here; they are NOT published in this door (the API clients
// would pull @/lib/http into every door importer, DashboardContext is a client module): importers keep the old bridge paths until
// Stage 5. Still in src/app: the app/(user)/dashboard route files. components/dashboard/CodingPracticeCard.tsx (unused) waits for Stage 5.
export * from './dashboard.types';
