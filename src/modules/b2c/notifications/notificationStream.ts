/**
 * One notifications stream (EventSource) per browser tab, shared by every
 * mounted consumer (AB#4213).
 *
 * Before this, each useNotificationStream() call owned its own EventSource and
 * closed it on unmount. The Header that hosts it is mounted in a different
 * place in the tree depending on state -- the college gate renders it inside
 * GateFrame while memberships load and again inside InstitutionShell once they
 * arrive (src/app/institution/_components/InstitutionGate.tsx) -- so React
 * unmounted one Header and mounted another ~0.2 s later: the stream was closed
 * after 0.2 s and a new one opened at once, with the backoff state starting from
 * zero in the new instance. On staging that showed as "SSE: rapid reconnect ...
 * (0.4s since last connect)" and "SSE stream closed ... duration=0.2s".
 *
 * Rules kept here:
 *  - at most one EventSource per tab, however many consumers subscribe;
 *  - the last unsubscribe closes it only after CLOSE_GRACE_MS, so a remount
 *    reuses the open stream instead of reconnecting;
 *  - after an error: exponential backoff with jitter, 1 s doubling to 60 s;
 *  - before every (re)connect the sign-in is checked (/api/auth/stream-token);
 *    a 401/403 there stops the stream for good (no retry loop on auth failure)
 *    until a consumer subscribes again, the session is refreshed
 *    ('tokenRefreshed' event) or the tab becomes visible again (one check);
 *  - on 'tokenRefreshed' and on return to the tab the signed-in account is
 *    re-resolved; a stream opened for another account is closed and reopened
 *    for the current one, so notifications never cross accounts in a tab;
 *  - a logout ('userLoggedOut' event) closes it and stops retrying;
 *  - a tab hidden for HIDDEN_CLOSE_MS closes it; it reopens when visible.
 */
import { subscribeToNotifications, Notification } from './notificationsApi';

export const RECONNECT_BASE_DELAY_MS = 1_000;
export const RECONNECT_MAX_DELAY_MS = 60_000;
/** A stream that stayed open this long was healthy: the next error starts the
 *  backoff over. Longer than the 30 s server heartbeat on purpose. */
export const STABLE_CONNECTION_MS = 60_000;
/** How long the stream outlives its last subscriber (covers a remount). */
export const CLOSE_GRACE_MS = 5_000;
/** How long a hidden tab keeps the stream open (quick tab switches keep it). */
export const HIDDEN_CLOSE_MS = 60_000;
/** Longest an account re-check may hold the stream's events. */
export const RECHECK_TIMEOUT_MS = 10_000;

export interface NotificationStreamListener {
  onNotification: (notification: Notification) => void;
  onConnectionChange?: (connected: boolean) => void;
}

const listeners = new Set<NotificationStreamListener>();
let source: EventSource | null = null;
let streamUserId: string | null = null; // the account the open stream belongs to
let heldNotifications: Notification[] | null = null; // set while the account is re-checked
let recheckSeq = 0;
let connected = false;
let connecting = false;
let generation = 0; // bumped by every teardown so late async work is dropped
let attempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let hiddenTimer: ReturnType<typeof setTimeout> | null = null;
let authStopped = false;
let globalListenersAttached = false;

function setConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  listeners.forEach((l) => l.onConnectionChange?.(value));
}

function clearTimer(timer: ReturnType<typeof setTimeout> | null) {
  if (timer) clearTimeout(timer);
  return null;
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

/** Close the stream and cancel pending reconnects. Keeps the subscribers. */
function closeStream() {
  generation += 1;
  reconnectTimer = clearTimer(reconnectTimer);
  connecting = false;
  if (source) {
    source.close();
    source = null;
  }
  streamUserId = null;
  recheckSeq += 1; // any in-flight re-check is now stale
  heldNotifications = null;
  setConnected(false);
}

/** Full-jitter backoff: a random delay in [d/2, d], d = 1 s * 2^n capped at 60 s. */
export function reconnectDelayMs(attempt: number): number {
  const ceiling = Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * 2 ** attempt);
  return Math.round(ceiling / 2 + Math.random() * (ceiling / 2));
}

function scheduleReconnect() {
  if (listeners.size === 0 || authStopped || reconnectTimer) return;
  const delay = reconnectDelayMs(attempts);
  attempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void ensureConnected();
  }, delay);
}

async function ensureConnected(): Promise<void> {
  if (source || connecting || reconnectTimer || authStopped) return;
  if (listeners.size === 0 || isHidden()) return;
  connecting = true;
  const myGeneration = generation;

  let userId: string;
  try {
    // Checked on EVERY connect, not cached: EventSource cannot see the status
    // of a failed response, so this is how a signed-out tab learns to stop.
    const res = await fetch('/api/auth/stream-token', { cache: 'no-store' });
    if (myGeneration !== generation) return;
    if (res.status === 401 || res.status === 403) {
      connecting = false;
      authStopped = true; // not signed in: never retry on our own
      return;
    }
    if (!res.ok) throw new Error(`stream-token ${res.status}`);
    const data = (await res.json()) as { user_id?: string };
    if (myGeneration !== generation) return;
    if (!data.user_id) throw new Error('stream-token without user_id');
    userId = data.user_id;
  } catch (err) {
    if (myGeneration !== generation) return;
    connecting = false;
    console.error('[NotificationStream] Failed to resolve stream token:', err);
    scheduleReconnect();
    return;
  }

  if (listeners.size === 0) {
    connecting = false;
    return;
  }

  let openedAt = 0;
  let es: EventSource;
  try {
    es = subscribeToNotifications(
      userId,
      (notification) => {
        // A late event from a stream already replaced (e.g. the previous
        // account's) must not reach the current listeners.
        if (source !== es) return;
        if (heldNotifications) {
          heldNotifications.push(notification);
          return;
        }
        listeners.forEach((l) => l.onNotification(notification));
      },
      () => {
        // Close at once: a native EventSource reconnects on its own after an
        // error, outside the backoff below.
        es.close();
        if (source !== es) return; // a late error from a stream already replaced
        source = null;
        streamUserId = null;
        recheckSeq += 1; // a re-check of this stream is stale; do not hold the next one's events
        heldNotifications = null;
        setConnected(false);
        if (openedAt && Date.now() - openedAt >= STABLE_CONNECTION_MS) attempts = 0;
        scheduleReconnect();
      },
    );
  } catch (err) {
    connecting = false;
    console.error('[NotificationStream] Failed to open notification stream:', err);
    scheduleReconnect();
    return;
  }
  es.addEventListener('open', () => {
    if (source !== es) return;
    openedAt = Date.now();
    setConnected(true);
  });
  source = es;
  streamUserId = userId;
  connecting = false;
}

function onVisibilityChange() {
  if (isHidden()) {
    if (!hiddenTimer) {
      hiddenTimer = setTimeout(() => {
        hiddenTimer = null;
        if (isHidden()) closeStream();
      }, HIDDEN_CLOSE_MS);
    }
    return;
  }
  hiddenTimer = clearTimer(hiddenTimer);
  // Back on the tab: the session may have changed in another tab (signed out,
  // or signed in as someone else).
  void recheckSession();
}

/**
 * Resolve who is signed in now and make the stream match (cross-account
 * guard): signed out -> close and stop; another account -> close and reopen
 * for it; same account -> keep the open stream. Runs on 'tokenRefreshed' and
 * when the tab becomes visible.
 */
async function recheckSession(): Promise<void> {
  if (listeners.size === 0) return;
  if (!source) {
    // Nothing open yet. A token fetch already in flight may have been started
    // for the previous account: drop it (closeStream bumps the generation) and
    // resolve the account again. A pending backoff timer re-resolves anyway.
    if (reconnectTimer) return;
    if (connecting) closeStream();
    authStopped = false;
    attempts = 0;
    void ensureConnected();
    return;
  }
  // Until the account is confirmed, the open stream's events are HELD, not
  // delivered: if the session now belongs to someone else they are dropped.
  // One shared queue; only the NEWEST re-check may flush or drop it, so an
  // older "same user" answer cannot release events a newer check must judge.
  const myGeneration = generation;
  const openUser = streamUserId;
  const mySeq = ++recheckSeq;
  if (!heldNotifications) heldNotifications = [];
  const confirmed = (await resolveSessionUser()) === openUser && openUser !== null;
  if (mySeq !== recheckSeq) return; // a newer re-check decides
  const held = heldNotifications ?? [];
  heldNotifications = null;
  if (myGeneration !== generation || !source || streamUserId !== openUser) return;
  if (confirmed) {
    held.forEach((n) => listeners.forEach((l) => l.onNotification(n)));
    return;
  }
  // Signed out, another account, or not verifiable: never keep delivering the
  // previous account's stream. Reconnect resolves the account again (with
  // backoff on failure, and stops on 401/403).
  closeStream();
  authStopped = false;
  attempts = 0;
  void ensureConnected();
}

/** The signed-in user id now, or null when signed out / not verifiable. */
async function resolveSessionUser(): Promise<string | null> {
  // Bounded: events are held while this runs, so it must not hang.
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), RECHECK_TIMEOUT_MS);
  try {
    const res = await fetch('/api/auth/stream-token', { cache: 'no-store', signal: controller?.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { user_id?: string };
    return data.user_id || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function onSessionRefreshed() {
  void recheckSession();
}

function onLoggedOut() {
  authStopped = true;
  attempts = 0;
  closeStream();
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('userLoggedOut', onLoggedOut);
  window.addEventListener('tokenRefreshed', onSessionRefreshed);
}

function detachGlobalListeners() {
  if (!globalListenersAttached) return;
  globalListenersAttached = false;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('userLoggedOut', onLoggedOut);
  window.removeEventListener('tokenRefreshed', onSessionRefreshed);
}

/**
 * Subscribe to the tab's notification stream. Returns the unsubscribe
 * function. Safe to call from effects: a subscribe that follows an unsubscribe
 * within CLOSE_GRACE_MS reuses the open stream.
 */
export function subscribeNotificationStream(listener: NotificationStreamListener): () => void {
  const isNew = !listeners.has(listener);
  listeners.add(listener);
  closeTimer = clearTimer(closeTimer);
  attachGlobalListeners();
  if (isNew && listeners.size === 1 && !source && !connecting && !reconnectTimer) {
    // A fresh subscriber after a stop (sign-in again, new page) may try again.
    authStopped = false;
    attempts = 0;
  }
  if (connected) listener.onConnectionChange?.(true);
  void ensureConnected();

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    listeners.delete(listener);
    if (listeners.size > 0) return;
    closeTimer = clearTimer(closeTimer);
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (listeners.size > 0) return;
      closeStream();
      hiddenTimer = clearTimer(hiddenTimer);
      attempts = 0;
      detachGlobalListeners();
    }, CLOSE_GRACE_MS);
  };
}

/** True while the shared stream is open. */
export function isNotificationStreamConnected(): boolean {
  return connected;
}

/** Test-only: forget all module state. */
export function __resetNotificationStreamForTests() {
  closeStream();
  closeTimer = clearTimer(closeTimer);
  hiddenTimer = clearTimer(hiddenTimer);
  listeners.clear();
  attempts = 0;
  authStopped = false;
  detachGlobalListeners();
}
