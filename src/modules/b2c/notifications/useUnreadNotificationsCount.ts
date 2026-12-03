/**
 * useUnreadNotificationsCount Hook
 *
 * Manages unread notifications count with optional auto-refresh
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { getUnreadNotificationCount } from './notificationsApi';
import { NOTIFICATIONS_CHANGED_EVENT } from './notificationEvents';

interface UseUnreadNotificationsCountOptions {
  autoRefresh?: boolean;
  refreshInterval?: number; // in milliseconds
}

export function useUnreadNotificationsCount(options: UseUnreadNotificationsCountOptions = {}) {
  const { autoRefresh = true, refreshInterval = 30000 } = options;
  const [unreadCount, setUnreadCount] = useState(0);
  // Orders count fetches, so a slow older response cannot undo a newer one.
  const latestFetchRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchUnreadCount = useCallback(async () => {
    const fetchId = ++latestFetchRef.current;
    try {
      setLoading(true);
      setError(null);
      const response = await getUnreadNotificationCount({ skipAuthRedirect: true });
      if (fetchId !== latestFetchRef.current) return;
      setUnreadCount(response.unread_count);
    } catch (err) {
      console.error('Failed to fetch unread count:', err);
      if (fetchId !== latestFetchRef.current) return;
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch unread count';
      setError(errorMessage);
    } finally {
      if (fetchId === latestFetchRef.current) setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchUnreadCount();
  }, [fetchUnreadCount]);

  // Re-read as soon as notifications are marked read or deleted
  useEffect(() => {
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, fetchUnreadCount);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, fetchUnreadCount);
  }, [fetchUnreadCount]);

  // Auto-refresh logic
  useEffect(() => {
    if (!autoRefresh) return;

    intervalRef.current = setInterval(() => {
      fetchUnreadCount();
    }, refreshInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, refreshInterval, fetchUnreadCount]);

  return {
    unreadCount,
    loading,
    error,
    refetch: fetchUnreadCount,
  };
}
