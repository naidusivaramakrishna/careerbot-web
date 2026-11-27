'use client';
// Split door of foundation/session-ui (owner decision 2026-11-20 night (b), AB#3494): only the tenant context, so importing it
// does not pull the rest of the module into a page bundle. Same shape as the old bridge src/contexts/TenantContext.tsx.
export { TenantProvider, useTenant } from '../TenantContext';
