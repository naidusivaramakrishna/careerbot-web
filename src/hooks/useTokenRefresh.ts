import { useEffect } from 'react';
import '@/modules/foundation/session-root';
import { refreshAccessToken } from '@/modules/foundation/auth/doors/authApi';
import { refreshAdminToken } from '@/api/adminAuthApi';
import { logger } from '@/modules/foundation/logger/logger';
import { setBackgroundInterval, setBackgroundTimeout } from '@/lib/backgroundTimer';
import { clearStoredResumeTextBaselines, clearJobMatchSavedResumes } from '@/modules/foundation/session';
import { clearResumeNavMemory } from '@/modules/candidate-features/ats/store/resumeNavMemory';

/**
 * Hook for proactive token refresh with retry logic
 *
 * ✅ PREVENTS USER LOGOUT: Refreshes token 10 minutes before expiry
 * - Uses actual token expiry from backend (dynamically adjusts)
 * - Fallback to 30 minutes if backend value unavailable
 * - Automatically handles token refresh in the background
 * - Refreshes on mount if token is stale (>50% of lifetime)
 * - Refreshes when tab comes back into focus
 * - Retries failed refreshes up to 3 times (1-minute intervals)
 * - Logs user out immediately on 401 (session expired)
 * - Logs user out after all retries fail (network/backend errors)
 * - Stops polling immediately when session expires
 * - Only runs when user is authenticated
 *
 * Usage: Call this hook in a root layout or provider that wraps authenticated pages
 *
 * @param isAuthenticated - Whether user is currently authenticated
 * @param tokenExpiryMs - Token expiry time in milliseconds (default: 30 * 60 * 1000 = 30 mins, overridden by backend)
 * @param pathname - Current pathname to detect admin routes
 */
const LAST_REFRESH_KEY = 'token_last_refreshed_at';
const LAST_ATTEMPT_KEY = 'token_last_refresh_attempt_at';
const TOKEN_EXPIRY_SECONDS_KEY = 'token_expires_in_seconds';
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 60 * 1000; // 1 minute
const DEFAULT_TOKEN_EXPIRY_SECONDS = 30 * 60; // 30 minutes fallback

// Prevent concurrent refresh requests (token rotation vulnerability)
let isRefreshing = false;
let refreshStartTime = 0;
const REFRESH_TIMEOUT_MS = 30 * 1000; // 30 second timeout to prevent hung refreshes
let cancelRetry: (() => void) | null = null;
let sessionExpired = false;
let cancelRefreshInterval: (() => void) | null = null;

const getTokenExpirySeconds = (): number => {
  if (typeof window === 'undefined') return DEFAULT_TOKEN_EXPIRY_SECONDS;
  const stored = localStorage.getItem(TOKEN_EXPIRY_SECONDS_KEY);
  // A stale or hand-edited value parses to NaN, which would poison every
  // interval and threshold derived from it. Fall back rather than propagate.
  const parsed = stored ? parseInt(stored, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TOKEN_EXPIRY_SECONDS;
};

const getLastRefreshedAt = (): number => {
  if (typeof window === 'undefined') return 0;
  return parseInt(localStorage.getItem(LAST_REFRESH_KEY) || '0', 10);
};

const setLastRefreshedAt = () => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LAST_REFRESH_KEY, Date.now().toString());
};

const getLastRefreshAttemptAt = (): number => {
  if (typeof window === 'undefined') return 0;
  return parseInt(localStorage.getItem(LAST_ATTEMPT_KEY) || '0', 10);
};

const setLastRefreshAttemptAt = () => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LAST_ATTEMPT_KEY, Date.now().toString());
};

/**
 * Narrows an unknown thrown value to the { response } shape axios errors carry,
 * without asserting `any`.
 */
function axiosLikeResponse(
  err: unknown,
): { status?: number; data?: { detail?: unknown } } | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const response = (err as { response?: unknown }).response;
  if (!response || typeof response !== 'object') return undefined;
  return response as { status?: number; data?: { detail?: unknown } };
}

/**
 * True when the backend has definitively rejected the session, as opposed to
 * failing transiently (same logic as http.ts interceptor).
 */
function isDefinitiveAuthRejection(err: unknown): boolean {
  const response = axiosLikeResponse(err);
  if (!response || (response.status !== 401 && response.status !== 403)) return false;
  const detail = response.data?.detail;
  if (typeof detail !== 'string') return false;
  return /revoked|already used|suspended|rotation failed|sign in again/i.test(detail);
}

const handleUserSessionExpired = (isAdminRoute?: boolean) => {
  logger.error('[Token Refresh] User session expired - clearing tokens');

  if (typeof window !== 'undefined') {
    // Clear local session state (backend clears httpOnly cookies automatically)
    localStorage.removeItem(LAST_REFRESH_KEY);
    localStorage.removeItem(LAST_ATTEMPT_KEY);
    localStorage.removeItem('token_expires_in_seconds');
    // The resume builder's changed-text baselines are keyed by resume id, not by account: a session that ends while the
    // page is idle (no request goes through the http.ts interceptor) must not leave them for the next person here.
    clearStoredResumeTextBaselines();
    // Job Match's saved-resumes list names this account's files and parser resume ids; the key is not per account.
    clearJobMatchSavedResumes();
    // The sidebar's ATS Scan / Resume restore names this account's report and resume (resumeNavMemory.ts): forget it,
    // as signOut() and the http.ts interceptor (sessionStorage.clear()) do, so the next account does not land on them.
    clearResumeNavMemory();

    // Stop polling immediately
    sessionExpired = true;
    isRefreshing = false;
    cancelRetry?.();
    cancelRetry = null;
    cancelRefreshInterval?.();
    cancelRefreshInterval = null;

    // For user routes: redirect immediately
    // For admin routes: let http.ts interceptor handle the redirect (it's admin-aware)
    if (!isAdminRoute) {
      const params = new URLSearchParams({ showLogin: 'true' });
      const currentPath = window.location.pathname + window.location.search + window.location.hash;
      if (currentPath && currentPath !== '/') {
        params.set('next', currentPath);
      }
      window.location.href = `/?${params.toString()}`;
    }
  }
};

export const useTokenRefresh = (
  isAuthenticated: boolean = true,
  tokenExpiryMs: number = 30 * 60 * 1000, // 30 minutes - default (overridden by backend value)
  pathname?: string // optional pathname to detect admin routes
) => {
  useEffect(() => {
    if (!isAuthenticated) return;

    // Use actual token expiry from backend if available, otherwise use passed param or default
    const actualTokenExpirySeconds = getTokenExpirySeconds();
    const actualTokenExpiryMs = actualTokenExpirySeconds * 1000;
    // Refresh 10 minutes before expiry (more conservative buffer to prevent edge cases)
    // This ensures token is refreshed well before it expires, preventing logout
    // Refresh 10 minutes before expiry -- but never let the threshold go
    // negative. expires_in is clamped to a 5-minute floor when stored, and a
    // lifetime under 10 minutes made this negative, so the "not yet time to
    // refresh" guard below could never be true and every tick refreshed.
    // For short lifetimes, fall back to half the token's life.
    const refreshBeforeExpiryMs = Math.max(
      actualTokenExpiryMs / 2,
      actualTokenExpiryMs - 10 * 60 * 1000,
    );
    const isAdminRoute = pathname?.startsWith('/admin');

    logger.info(`[Token Refresh] Using token expiry: ${actualTokenExpirySeconds}s, will refresh at: ${(actualTokenExpiryMs - refreshBeforeExpiryMs) / 1000 / 60}min mark`);

    const dispatchTokenRefreshed = () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(isAdminRoute ? 'adminTokenUpdated' : 'tokenUpdated'));
      }
    };

    const doRefreshWithRetry = async (attempt: number = 1): Promise<boolean> => {
      try {
        logger.info(`[Token Refresh] Attempt ${attempt}/${MAX_RETRY_ATTEMPTS}: Refreshing user access token...`);
        await refreshAccessToken();
        setLastRefreshedAt();
        logger.info('[Token Refresh] ✅ Token refreshed successfully');
        dispatchTokenRefreshed();
        return true;
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        const errResponse = axiosLikeResponse(error);
        const statusCode = errResponse?.status;
        const detail = errResponse?.data?.detail;
        logger.error(`[Token Refresh] ❌ Attempt ${attempt}/${MAX_RETRY_ATTEMPTS} failed:`, {
          message: errorMsg,
          status: statusCode,
          detail: detail,
          fullError: error
        });

        // Stop polling immediately on definitive 401s (revoked token, suspended account, etc),
        // and on a 403: a forbidden refresh is final and must not be retried.
        const isDefinitive = statusCode === 401 && isDefinitiveAuthRejection(error);
        if (isDefinitive || statusCode === 403) {
          logger.error('[Token Refresh] Received definitive 401 - session expired. Stopping polling.');
          handleUserSessionExpired(isAdminRoute);
          return false;
        }

        // If we haven't exhausted retries, schedule another attempt
        if (attempt < MAX_RETRY_ATTEMPTS) {
          // Update attempt timestamp to signal that we're actively retrying
          // This prevents http.ts interceptor from logging user out during retry window
          setLastRefreshAttemptAt();
          const waitMinutes = RETRY_DELAY_MS / 1000 / 60;
          logger.info(`[Token Refresh] Scheduling retry ${attempt + 1}/${MAX_RETRY_ATTEMPTS} in ${waitMinutes} minute...`);
          cancelRetry = setBackgroundTimeout(() => {
            doRefreshWithRetry(attempt + 1);
          }, RETRY_DELAY_MS);
          return false;
        }

        // All retries failed - session is expired
        logger.error('[Token Refresh] All retry attempts failed after ${MAX_RETRY_ATTEMPTS} attempts. User session has expired.');
        handleUserSessionExpired(isAdminRoute);
        return false;
      }
    };

    // Only apply retry logic to user routes (not admin)
    const doRefresh = async () => {
      // Stop if session is already expired
      if (sessionExpired) {
        logger.debug('[Token Refresh] Session already expired, skipping refresh');
        return;
      }

      // Prevent concurrent refresh requests to avoid token rotation issues
      // Also check if a previous refresh is stuck (timeout)
      if (isRefreshing) {
        const timeSinceRefreshStart = Date.now() - refreshStartTime;
        if (timeSinceRefreshStart < REFRESH_TIMEOUT_MS) {
          logger.debug('[Token Refresh] Already refreshing, skipping concurrent request');
          return;
        }
        // Timeout exceeded - force reset
        logger.warn('[Token Refresh] Previous refresh timed out, resetting state');
        isRefreshing = false;
      }

      // Check if we're actually in the refresh window to avoid unnecessary refreshes
      const timeSinceLastRefresh = Date.now() - getLastRefreshedAt();

      // Only refresh if we're within the buffer window (10 min before expiry)
      if (timeSinceLastRefresh < refreshBeforeExpiryMs) {
        logger.debug(`[Token Refresh] Not yet time to refresh (${Math.round(timeSinceLastRefresh / 1000 / 60)} min since last, need ${Math.round(refreshBeforeExpiryMs / 1000 / 60)} min)`);
        return;
      }

      if (isAdminRoute) {
        // Admin token refresh - no retries, let http.ts interceptor handle 401s
        try {
          logger.info('[Token Refresh] Refreshing admin token...');
          await refreshAdminToken();
          setLastRefreshedAt();
          logger.info('[Token Refresh] Admin token refreshed successfully');
          dispatchTokenRefreshed();
        } catch (error) {
          logger.error('[Token Refresh] Failed to refresh admin token:', error);
          // For admin: let http.ts interceptor handle the redirect
          // Just log the error, don't redirect here
        }
      } else {
        // User token refresh - use retry logic with concurrency protection
        isRefreshing = true;
        refreshStartTime = Date.now();
        try {
          await doRefreshWithRetry(1);
        } finally {
          isRefreshing = false;
          refreshStartTime = 0;
        }
      }
    };

    // On mount: refresh if token is close to expiry (within refresh window) or if it's been a while
    // This proactively prevents logout by ensuring token is always fresh
    const lastRefreshedAt = getLastRefreshedAt();
    if (lastRefreshedAt === 0) {
      // No timestamp found - user just logged in or cleared storage
      // Set current time and skip mount refresh (token is fresh from login)
      setLastRefreshedAt();
      logger.info('[Token Refresh] No refresh timestamp found, initializing (token assumed fresh from login)');
    } else {
      const timeSinceLastRefresh = Date.now() - lastRefreshedAt;
      // Refresh if close to expiry window OR if it's been more than half the token lifetime
      const halfExpiryMs = actualTokenExpiryMs / 2;
      if (timeSinceLastRefresh >= refreshBeforeExpiryMs || timeSinceLastRefresh >= halfExpiryMs) {
        logger.info(`[Token Refresh] Token may be stale (${Math.round(timeSinceLastRefresh / 1000 / 60)} mins since last refresh), refreshing on mount...`);
        doRefresh();
      } else {
        logger.info(`[Token Refresh] Token is fresh (${Math.round(timeSinceLastRefresh / 1000 / 60)} mins since last refresh), skipping mount refresh`);
      }
    }

    // Interval should be LESS than refresh buffer to catch multiple refreshes
    // If token expires in 30min and we refresh at 20min mark, interval should be ~15min
    // so we refresh at 15min, 30min (catch at 20min), etc. before hitting expiry
    const refreshIntervalMs = Math.max(5 * 60 * 1000, refreshBeforeExpiryMs / 2); // 5 min or half the buffer
    const intervalMinutes = Math.round(refreshIntervalMs / 1000 / 60);
    logger.info(`[Token Refresh] Setting up token refresh interval every ${intervalMinutes} minutes (will refresh 10 minutes before expiry)`);

    cancelRefreshInterval = setBackgroundInterval(doRefresh, refreshIntervalMs);

    // Refresh token when tab comes back into focus (handles long idle periods)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        logger.info('[Token Refresh] Tab came into focus, checking if refresh needed...');
        const lastRefreshedAt = getLastRefreshedAt();
        const timeSinceLastRefresh = Date.now() - lastRefreshedAt;
        // Refresh if close to expiry (within 10 minute window) OR if it's been more than half the expiry time
        const halfExpiryMs = actualTokenExpiryMs / 2;
        if (timeSinceLastRefresh >= refreshBeforeExpiryMs || timeSinceLastRefresh >= halfExpiryMs) {
          logger.info('[Token Refresh] Token stale after idle period, refreshing now...');
          doRefresh();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelRefreshInterval?.();
      cancelRefreshInterval = null;
      cancelRetry?.();
      cancelRetry = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      logger.info('[Token Refresh] Cleared token refresh timer and visibility listener');
    };
  }, [isAuthenticated, tokenExpiryMs, pathname]);
};

/**
 * Manual token refresh (for when you need to refresh immediately)
 *
 * @returns Promise that resolves when token is refreshed
 */
export const manualTokenRefresh = async (): Promise<void> => {
  try {
    logger.info('[Manual Token Refresh] Refreshing token...');
    await refreshAccessToken();
    logger.info('[Manual Token Refresh] Token refreshed successfully');

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('tokenRefreshed'));
    }
  } catch (error) {
    logger.error('[Manual Token Refresh] Failed to refresh token:', error);
    throw error;
  }
};