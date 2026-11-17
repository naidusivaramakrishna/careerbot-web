// Front door of b2c/jobs (Stage 3 move P2a-11a, AB#3317). Only the Smart Match band
// helper so far. Still at their old paths: the app/(jobs) route files and their
// _components, utils/jobIdHelper.ts (gates the premium/credit action),
// utils/jobApplication.ts (http), utils/jobTracking.ts (localStorage) and api/jobsApi.ts.
export * from './matchBand';
