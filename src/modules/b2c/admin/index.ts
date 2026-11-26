// Front door of b2c/admin (Stage 3 moves). Publishes the admin API clients only (api/). The admin
// page components (dashboard-overview/, settings/, system-monitoring/, tickets/, _components/) are
// 'use client' UI and stay off the door: import them by their leaf path.
export * from './api/adminAiSpendApi';
export * from './api/adminAiUsageApi';
export * from './api/adminDashboardOverviewApi';
export * from './api/adminFeatureFlagsApi';
export * from './api/adminMonitoringApi';
export * from './api/adminNotificationsApi';
export * from './api/adminSystemConfigApi';
export * from './api/adminTicketApi';
