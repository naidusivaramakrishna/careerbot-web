import { useState, useEffect, useCallback, useRef } from 'react';
import {
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  getNotifications,
  Notification,
} from './notificationsApi';
import { NOTIFICATIONS_CHANGED_EVENT } from './notificationEvents';
import { subscribeNotificationStream, notificationStreamAccount, NotificationStreamListener } from './notificationStream';

interface UseNotificationStreamOptions {
  autoConnect?: boolean;
  onNotification?: (notification: Notification) => void;
}

interface BellList { items: Notification[]; unread: number }
type BellOp =
  | { kind: 'add'; notification: Notification }
  | { kind: 'read'; id: string }
  | { kind: 'readAll' }
  | { kind: 'remove'; id: string };
const EMPTY_LIST: BellList = { items: [], unread: 0 };

/** One local change to the bell list. Safe to apply again on a newer server
 *  answer: an item already there is not added twice, an item already read or
 *  gone is not counted twice. */
function applyBellOp(list: BellList, op: BellOp): BellList {
  if (op.kind === 'readAll') return { items: list.items.map((n) => ({ ...n, read: true })), unread: 0 };
  const id = op.kind === 'add' ? op.notification.id : op.id;
  const target = list.items.find((n) => n.id === id);
  if (op.kind === 'add') {
    return target ? list : { items: [op.notification, ...list.items], unread: list.unread + 1 };
  }
  if (!target) return list;
  const unread = target.read ? list.unread : Math.max(list.unread - 1, 0);
  if (op.kind === 'remove') return { items: list.items.filter((n) => n.id !== id), unread };
  return { items: list.items.map((n) => (n.id === id ? { ...n, read: true } : n)), unread };
}

/**
 * Notifications for the bell. The live stream is shared by the whole tab
 * (notificationStream.ts, AB#4213): mounting this hook twice, or unmounting and
 * remounting it, does not open a second EventSource or reconnect.
 */
export function useNotificationStream(options: UseNotificationStreamOptions = {}) {
  const { autoConnect = true, onNotification } = options;

  const [list, setList] = useState<BellList>(EMPTY_LIST);
  const [isConnected, setIsConnected] = useState(false);
  // Latest callback in a ref: callers pass an inline function, and a new one on
  // every render must not resubscribe.
  const onNotificationRef = useRef(onNotification);
  onNotificationRef.current = onNotification;
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(false);

  // The list from the server. Loaded on mount and again whenever the stream
  // comes back after a gap (hidden tab, error, account switch): the stream does
  // not replay what was sent while it was closed. Only the newest load applies,
  // and local changes made while it was in flight are applied again on it.
  const loadSeqRef = useRef(0);
  const pendingOpsRef = useRef<BellOp[] | null>(null); // set while a load is in flight
  const epochRef = useRef(0); // bumped on every account change
  // The account the stream knew when the list last loaded (null: not known yet).
  const loadAccountRef = useRef<string | null>(null);
  /** Apply a local change, unless it was started under a previous account. */
  const commit = useCallback((op: BellOp, epoch = epochRef.current) => {
    if (epoch !== epochRef.current) return;
    pendingOpsRef.current?.push(op);
    setList((prev) => applyBellOp(prev, op));
  }, []);
  const loadRef = useRef(() => {});
  loadRef.current = () => {
    const seq = ++loadSeqRef.current;
    pendingOpsRef.current = [];
    getNotifications(1, 4, { skipAuthRedirect: true })
      .then(({ items, unread_count }) => {
        if (seq !== loadSeqRef.current) return;
        const ops = pendingOpsRef.current ?? [];
        pendingOpsRef.current = null;
        loadAccountRef.current = notificationStreamAccount();
        setList(ops.reduce(applyBellOp, { items, unread: unread_count }));
      })
      .catch(() => {
        if (seq === loadSeqRef.current) pendingOpsRef.current = null; // non-fatal — UI shows empty state
      });
  };
  const reloadOnConnectRef = useRef(false);

  // One listener object per hook instance, stable across renders.
  const listenerRef = useRef<NotificationStreamListener | null>(null);
  if (!listenerRef.current) {
    listenerRef.current = {
      onNotification: (notification: Notification) => {
        if (!mountedRef.current) return;
        commit({ kind: 'add', notification });
        onNotificationRef.current?.(notification);
      },
      onConnectionChange: (connected: boolean) => {
        if (!mountedRef.current) return;
        setIsConnected(connected);
        if (!connected) return;
        // Reconnected, the first connect after an account change, or the list
        // was loaded before this account was known (it may be another's): catch
        // up. A load still in flight is tagged with the account when it answers.
        const listUnverified = pendingOpsRef.current === null && loadAccountRef.current !== notificationStreamAccount();
        if (reloadOnConnectRef.current || listUnverified) loadRef.current();
        reloadOnConnectRef.current = true;
      },
      onAccountChange: () => {
        if (!mountedRef.current) return;
        // The list (and any load in flight) belongs to the previous account:
        // load the current one now (the stream may take a while to open), and
        // again on the next connect for what arrives in between.
        epochRef.current += 1;
        setList(EMPTY_LIST);
        reloadOnConnectRef.current = true;
        loadRef.current();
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
    loadRef.current();
  }, []);

  // Re-read the list when a notification is marked read or deleted anywhere
  // (the notifications page or this bell), so every view agrees.
  useEffect(() => {
    const reload = () => loadRef.current();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, reload);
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
    const epoch = epochRef.current;
    try {
      await markNotificationAsRead(notificationId);
      commit({ kind: 'read', id: notificationId }, epoch);
    } catch {
      // non-fatal
    }
  }, [commit]);

  const markAllAsRead = useCallback(async () => {
    const epoch = epochRef.current;
    try {
      await markAllNotificationsAsRead();
      commit({ kind: 'readAll' }, epoch);
    } catch {
      // non-fatal
    }
  }, [commit]);

  const remove = useCallback(async (notificationId: string) => {
    const epoch = epochRef.current;
    try {
      await deleteNotification(notificationId);
      commit({ kind: 'remove', id: notificationId }, epoch);
    } catch {
      // non-fatal
    }
  }, [commit]);

  return {
    notifications: list.items,
    unreadCount: list.unread,
    isConnected,
    connect,
    disconnect,
    markAsRead,
    markAllAsRead,
    remove,
  };
}
