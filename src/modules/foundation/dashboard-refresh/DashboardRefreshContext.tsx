'use client';

/**
 * Dashboard refresh signal (AB#3498, owner decision (d) option (b), 2026-11-21).
 *
 * A tiny cross-module contract: feature code (e.g. candidate-features/profile) asks "refresh the signed-in user's
 * dashboard summary" without importing the dashboard module. b2c/dashboard's DashboardProvider provides its own
 * refresh function here; outside any provider the hook returns a no-op (the same as useDashboard().refreshDashboard
 * returned outside a provider). No feature code, no data - only the callback.
 */
import { createContext, useContext } from 'react';

const NOOP = (): void => {};

export const DashboardRefreshContext = createContext<() => void>(NOOP);

/** The nearest DashboardProvider's refresh function, or a no-op outside one. Stable across renders. */
export function useDashboardRefresh(): () => void {
  return useContext(DashboardRefreshContext);
}
