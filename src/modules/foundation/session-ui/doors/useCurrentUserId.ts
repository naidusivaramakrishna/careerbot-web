'use client';
// Split door of foundation/session-ui (owner decision 2026-11-20 night (b), AB#3494): only the useCurrentUserId hook.
// Same shape as the old bridge src/hooks/useCurrentUserId.ts.
export { useCurrentUserId } from '../useCurrentUserId';
export type { UseCurrentUserIdResult } from '../useCurrentUserId';
