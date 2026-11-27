/**
 * Dashboard API
 *
 * Endpoints for fetching user dashboard summary and analytics.
 */

import { DashboardSummary } from './dashboard.types';
import httpClient from '@/modules/foundation/http/doors/http';

/**
 * GET /dashboard/summary
 * Returns the full dashboard aggregation for the authenticated user.
 * (httpClient already prepends /api/v1 to all requests)
 */
// In-flight de-duplication: the Header and DashboardProvider both request the
// summary on mount. Callers that arrive while a request is pending share it
// instead of firing a second identical call. Cleared on settle, so later
// refreshes always hit the network and get fresh data.
const inFlight = new Map<string, Promise<DashboardSummary>>();

export function getDashboardSummary(
  options: { skipAuthRedirect?: boolean } = {}
): Promise<DashboardSummary> {
  const key = options.skipAuthRedirect ? 'skip' : 'default';
  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = httpClient
    .get<DashboardSummary>('/dashboard/summary', {
      headers: {
        ...(options.skipAuthRedirect && { 'X-Skip-Login-Redirect': 'true' }),
      },
    })
    .then((response) => response.data)
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}
