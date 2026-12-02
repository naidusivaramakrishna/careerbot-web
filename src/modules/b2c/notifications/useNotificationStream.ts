import { useState, useEffect, useCallback, useRef } from 'react';
import {
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  getNotifications,
  Notification,
} from './notificationsApi';
import { subscribeNotificationStream, NotificationStreamListener } from './notificationStream';

interface UseNotificationStreamOptions {
  autoConnect?: boolean;
  onNotification?: (notification: Notification) => void;
}

/**
 * Notifications for the bell. The live stream is shared by the whole tab
 * (notificationStream.ts, AB#4213): mounting this hook twice, or unmounting and
 * remounting it, does not open a second EventSource or reconnect.
 */
export function useNotificationStream(options: UseNotificationStreamOptions = {}) {
  const { autoConnect = true, onNotification } = options;

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  // Latest callback in a ref: callers pass an inline function, and a new one on
  // every render must not resubscribe.
  const onNotificationRef = useRef(onNotification);
  onNotificationRef.current = onNotification;
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(false);

  // One listener object per hook instance, stable across renders.
  const listenerRef = useRef<NotificationStreamListener | null>(null);
  if (!listenerRef.current) {
    listenerRef.current = {
      onNotification: (notification: Notification) => {
        if (!mountedRef.current) return;
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);
        onNotificationRef.current?.(notification);
      },
      onConnectionChange: (connected: boolean) => {
        if (mountedRef.current) setIsConnected(connected);
      },
    };
  }

  // ── Connect ───────────────────────────────────────────────────────────────
  const connect = useCallback(async () => {
    if (unsubscribeRef.current || !mountedRef.current || !listenerRef.current) return;
    unsubscribeRef.current = subscribeNotificationStream(listenerRef.current);
  }, []);

  // ── Disconnect (public) ───────────────────────────────────────────────────
  const disconnect = useCallback(() => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    setIsConnected(false);
  }, []);

  // ── Fetch existing notifications on mount ─────────────────────────────────
  useEffect(() => {
    getNotifications(1, 4, { skipAuthRedirect: true })
      .then(({ items, unread_count }) => {
        setNotifications(items);
        setUnreadCount(unread_count);
      })
      .catch(() => { /* non-fatal — UI shows empty state */ });
  }, []);

  // ── Auto-connect ──────────────────────────────────────────────────────────
  useEffect(() => {
    mountedRef.current = true;
    if (autoConnect) void connect();
    return () => {
      mountedRef.current = false;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
    };
  }, [autoConnect, connect]);

  // ── Notification actions ──────────────────────────────────────────────────
  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      await markNotificationAsRead(notificationId);
      setNotifications((prev) =>
        prev.map((n) => n.id === notificationId ? { ...n, read: true } : n)
      );
      setUnreadCount((prev) => Math.max(prev - 1, 0));
    } catch {
      // non-fatal
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // non-fatal
    }
  }, []);

  const remove = useCallback(async (notificationId: string) => {
    try {
      await deleteNotification(notificationId);
      setNotifications((prev) => {
        const target = prev.find((n) => n.id === notificationId);
        if (target && !target.read) setUnreadCount((c) => Math.max(c - 1, 0));
        return prev.filter((n) => n.id !== notificationId);
      });
    } catch {
      // non-fatal
    }
  }, []);

  return {
    notifications,
    unreadCount,
    isConnected,
    connect,
    disconnect,
    markAsRead,
    markAllAsRead,
    remove,
  };
}
