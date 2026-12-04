/**
 * useNotificationsList Hook
 *
 * Manages paginated notifications list
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getNotifications,
  NotificationListResponse,
} from './notificationsApi';
import { NOTIFICATIONS_CHANGED_EVENT } from './notificationEvents';
import { isNotificationStreamConnected, subscribeNotificationStream } from './notificationStream';

export function useNotificationsList(initialPage: number = 1, limit: number = 20) {
  const [data, setData] = useState<NotificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(initialPage);

  const requestedPageRef = useRef(initialPage);
  const shownPageRef = useRef(initialPage);
  const latestFetchRef = useRef(0);
  const appliedFetchRef = useRef(0);
  const latestLoudFetchRef = useRef(0);

  // `silent` refreshes the list in place, without the loading screen.
  // `background` (not the user's action) never redirects to login on a 401.
  const fetchNotifications = useCallback(async (page: number, silent = false, background = silent) => {
    const fetchId = ++latestFetchRef.current;
    if (!silent) requestedPageRef.current = page;
    // Superseded: a newer page change was requested, or a newer response is
    // on screen, or (background refresh) the page it reloads is no longer wanted.
    const stale = () => fetchId < latestLoudFetchRef.current || fetchId < appliedFetchRef.current ||
      (silent && page !== requestedPageRef.current);
    try {
      if (!silent) {
        latestLoudFetchRef.current = fetchId;
        setLoading(true);
        setError(null);
      }
      const response = await getNotifications(page, limit, { skipAuthRedirect: background });
      if (stale()) return;
      appliedFetchRef.current = fetchId;
      shownPageRef.current = page;
      setData(response);
      setError(null);
      setCurrentPage(page);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
      // A failed background refresh keeps the list the user already has
      if (silent || stale()) return;
      // The page change failed: background refreshes keep the page on screen
      requestedPageRef.current = shownPageRef.current;
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch notifications';
      setError(errorMessage);
    } finally {
      if (!silent && fetchId === latestLoudFetchRef.current) setLoading(false);
    }
  }, [limit]);

  // Initial fetch
  useEffect(() => {
    fetchNotifications(initialPage);
  }, [initialPage, fetchNotifications]);

  // Refresh the current page after a change made here or in the header
  useEffect(() => {
    const refresh = () => { void fetchNotifications(requestedPageRef.current, true); };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
  }, [fetchNotifications]);

  // A notification arriving over the shared stream also refreshes the list,
  // and so does a reconnect (events sent while disconnected are not replayed)
  // or an account change (the list on screen belongs to the previous account).
  useEffect(() => {
    // Mounted while the stream is down: its first connect is a catch-up.
    let wasDisconnected = !isNotificationStreamConnected();
    return subscribeNotificationStream({
      onNotification: () => { void fetchNotifications(requestedPageRef.current, true); },
      onConnectionChange: (connected) => {
        if (!connected) { wasDisconnected = true; return; }
        if (wasDisconnected) void fetchNotifications(requestedPageRef.current, true);
        wasDisconnected = false;
      },
      onAccountChange: () => {
        // The previous account's page is no target for the new one, even if this load fails
        shownPageRef.current = initialPage;
        void fetchNotifications(initialPage, false, true);
      },
    });
  }, [fetchNotifications, initialPage]);

  const goToPage = useCallback((page: number) => {
    if (data && page > 0 && page <= data.pagination.total_pages) {
      fetchNotifications(page);
    }
  }, [data, fetchNotifications]);

  const nextPage = useCallback(() => {
    if (data?.pagination.has_next) {
      goToPage(currentPage + 1);
    }
  }, [data, currentPage, goToPage]);

  const prevPage = useCallback(() => {
    if (data?.pagination.has_prev) {
      goToPage(currentPage - 1);
    }
  }, [data, currentPage, goToPage]);

  return {
    notifications: data?.items || [],
    totalCount: data?.total || 0,
    readCount: data?.read_count || 0,
    unreadCount: data?.unread_count || 0,
    pagination: data?.pagination || {
      page: 1,
      limit,
      total_items: 0,
      total_pages: 0,
      has_next: false,
      has_prev: false,
    },
    loading,
    error,
    currentPage,
    goToPage,
    nextPage,
    prevPage,
    refetch: () => fetchNotifications(currentPage),
  };
}
