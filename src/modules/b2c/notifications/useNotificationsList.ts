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

export function useNotificationsList(initialPage: number = 1, limit: number = 20) {
  const [data, setData] = useState<NotificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(initialPage);

  const requestedPageRef = useRef(initialPage);
  const latestFetchRef = useRef(0);
  const appliedFetchRef = useRef(0);
  const latestLoudFetchRef = useRef(0);

  // `silent` refreshes the list in place, without the loading screen.
  const fetchNotifications = useCallback(async (page: number, silent = false) => {
    const fetchId = ++latestFetchRef.current;
    requestedPageRef.current = page;
    try {
      if (!silent) {
        latestLoudFetchRef.current = fetchId;
        setLoading(true);
        setError(null);
      }
      const response = await getNotifications(page, limit);
      // A newer response is already on screen
      if (fetchId < appliedFetchRef.current) return;
      appliedFetchRef.current = fetchId;
      setData(response);
      setError(null);
      setCurrentPage(page);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
      // A failed background refresh keeps the list the user already has
      if (silent || fetchId < appliedFetchRef.current) return;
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
