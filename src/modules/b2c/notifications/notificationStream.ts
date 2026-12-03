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
 *  - after an error: exponential backoff with jitter, 5 s doubling to 60 s, at
 *    most MAX_RECONNECT_ATTEMPTS in a row, then it stops like a 401 below. The
 *    API keeps 3 streams per user and evicts the oldest for a 4th
 *    (sse_manager.py), so with 4+ tabs an unbounded retry evicts in a loop; a
 *    stream closed under 60 s after opening keeps the backoff climbing;
 *  - before every (re)connect the sign-in is checked (/api/auth/stream-token);
 *    a 401/403 there stops the stream (no retry loop on auth failure) until a
 *    consumer subscribes, the account changes in this page, the session is
 *    refreshed ('tokenUpdated', or 'tokenRefreshed') or the user comes back to
 *    the tab (visible / focus), the browser is back online, or another tab
 *    signs in or out (auth storage keys);
 *  - on those same signals the signed-in account is re-resolved; a stream
 *    opened for another account is closed and reopened for the current one, so
 *    notifications never cross accounts in a tab. A sign-in or sign-out in this
 *    page (onAccountChanged, authApi.ts) closes the stream and reconnects at once;
 *    subscribers hear of any account change (onAccountChange) to drop their data;
 *  - a 'userLoggedOut' event (same contract as ClientLayout) closes it and stops;
 *  - a tab hidden for HIDDEN_CLOSE_MS closes it; it reopens when visible.
 */
import { subscribeToNotifications, Notification } from './notificationsApi';
import { onAccountChanged } from '@/modules/foundation/session/doors/accountChange';

/** 5 s as before AB#4213: the shortest jittered delay (2.5 s) stays above the
 *  API's 2 s "rapid reconnect" cooldown. */
export const RECONNECT_BASE_DELAY_MS = 5_000;
export const RECONNECT_MAX_DELAY_MS = 60_000;
/** A stream that stayed open this long was healthy: the next error starts the
 *  backoff over. Longer than the 30 s server heartbeat on purpose. */
export const STABLE_CONNECTION_MS = 60_000;
/** How long the stream outlives its last subscriber (covers a remount). */
export const CLOSE_GRACE_MS = 5_000;
/** How long a hidden tab keeps the stream open (quick tab switches keep it). */
export const HIDDEN_CLOSE_MS = 60_000;
/** Longest a sign-in check (connect or re-check) may take. */
export const RECHECK_TIMEOUT_MS = 10_000;
/** Failed (re)connects in a row before the stream stops until a resume signal. */
export const MAX_RECONNECT_ATTEMPTS = 5;
/** localStorage keys another tab writes when it signs in, refreshes or signs out
 *  (same set as useAccountReset.ts, plus the expiry signIn/signOut write). */
const AUTH_STORAGE_KEYS = new Set(['access_token', 'user_email', 'token_last_refreshed_at', 'token_expires_in_seconds']);

export interface NotificationStreamListener {
  onNotification: (notification: Notification) => void;
  onConnectionChange?: (connected: boolean) => void;
  /** The signed-in account changed: data loaded for the previous one is stale. */
  onAccountChange?: () => void;
}

const listeners = new Set<NotificationStreamListener>();
let source: EventSource | null = null;
let streamUserId: string | null = null; // the account the open stream belongs to
let accountUserId: string | null = null; // the last account resolved: the subscribers' data belongs to it
// Events of the stream being re-checked, held until the newest check answers.
// Kept if that stream errors meanwhile: the answer still decides them.
let held: { stream: EventSource; user: string | null; items: Notification[] } | null = null;
let recheckSeq = 0;
let connected = false;
let connecting = false;
let generation = 0; // bumped by every teardown so late async work is dropped
let attempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let hiddenTimer: ReturnType<typeof setTimeout> | null = null;
let authStopped = false; // signed out (401/403) or MAX_RECONNECT_ATTEMPTS reached
let retriesExhausted = false; // the stop came from MAX_RECONNECT_ATTEMPTS, not a 401
let globalListenersAttached = false;
let stopAccountChanged: (() => void) | null = null;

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
  held = null;
  setConnected(false);
}

/** Tell subscribers their data (e.g. the bell list) belongs to a previous account. */
function accountChanged() {
  accountUserId = null;
  attempts = 0; // whoever is signed in next gets a fresh retry budget
  retriesExhausted = false;
  listeners.forEach((l) => l.onAccountChange?.());
}

function noteAccount(userId: string) {
  if (accountUserId !== null && accountUserId !== userId) accountChanged();
  accountUserId = userId;
}

/** A definite "signed out" answer (401/403) after an account was known. */
function signedOutSeen() {
  if (accountUserId !== null) accountChanged();
}

/** Equal-jitter backoff: a random delay in [d/2, d], d = 5 s * 2^n capped at 60 s. */
export function reconnectDelayMs(attempt: number): number {
  const ceiling = Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * 2 ** attempt);
  return Math.round(ceiling / 2 + Math.random() * (ceiling / 2));
}

/**
 * Clear a stop on a subscribe or session/tab signal. After a 401 the next
 * connect starts at once with a fresh backoff. After the retries ran out (e.g.
 * more tabs than the API's 3 streams per user), a signal earns ONE more try
 * after the longest backoff, never an immediate fresh start that would evict
 * another tab's stream again.
 */
function resumeAfterStop() {
  const signInStop = authStopped && !retriesExhausted;
  authStopped = false;
  if (!retriesExhausted) {
    // Fresh backoff after a sign-in stop; otherwise (e.g. a backoff timer that
    // fired while the tab was hidden) keep counting so hide/show cannot undo it.
    if (signInStop) attempts = 0;
    return;
  }
  attempts = MAX_RECONNECT_ATTEMPTS - 1; // cleared by a stable stream, a 401 or an account change
  scheduleReconnect();
}

function scheduleReconnect() {
  if (listeners.size === 0 || authStopped || reconnectTimer) return;
  if (attempts >= MAX_RECONNECT_ATTEMPTS) {
    authStopped = true; // resumes on the same signals as after a 401, see resumeAfterStop
    retriesExhausted = true;
    console.warn('[NotificationStream] Max reconnect attempts reached; waiting for a session or tab signal.');
    return;
  }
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
    const res = await fetchStreamToken();
    if (myGeneration !== generation) return;
    if (res.status === 401 || res.status === 403) {
      connecting = false;
      authStopped = true; // not signed in: never retry on our own
      retriesExhausted = false;
      signedOutSeen();
      return;
    }
    if (!res.ok) throw new Error(`stream-token ${res.status}`);
    if (!res.userId) throw new Error('stream-token without user_id');
    userId = res.userId;
    noteAccount(userId);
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
        if (held?.stream === es) {
          held.items.push(notification);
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
        setConnected(false); // a re-check of this stream still decides its held events
        if (openedAt && Date.now() - openedAt >= STABLE_CONNECTION_MS) {
          attempts = 0;
          retriesExhausted = false;
        }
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
    // Healthy once it stays up: the backoff starts over even if this stream is
    // later closed by the tab (hidden, re-check) rather than by an error.
    setTimeout(() => {
      if (source !== es) return;
      attempts = 0;
      retriesExhausted = false;
    }, STABLE_CONNECTION_MS);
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
    // resolve the account again.
    if (!reconnectTimer) {
      if (connecting) closeStream();
      resumeAfterStop();
      void ensureConnected();
    }
    // A backoff wait (or the one slow try after the retries ran out) is
    // pending: do not retry early, but find out now if the account changed.
    if (reconnectTimer) await recheckWhileWaiting();
    return;
  }
  // Until the account is confirmed, the open stream's events are HELD, not
  // delivered: if the session now belongs to someone else they are dropped.
  // One shared queue; only the NEWEST re-check may flush or drop it, so an
  // older "same user" answer cannot release events a newer check must judge.
  const myGeneration = generation;
  const openStream = source;
  const openUser = streamUserId;
  const mySeq = ++recheckSeq;
  // Events an older check held for a stream that has since died stay held only
  // if this stream is the same account's.
  if (held?.stream !== openStream) {
    held = { stream: openStream, user: openUser, items: held?.user === openUser ? held.items : [] };
  }
  const answer = await resolveSessionUser();
  const confirmed = answer !== null && answer.userId === openUser && openUser !== null;
  if (mySeq !== recheckSeq) return; // a newer re-check decides
  const heldItems = held?.items ?? [];
  held = null;
  if (myGeneration !== generation) return; // torn down (account change, hidden, last unsubscribe)
  if (confirmed) {
    // Delivered even if the stream errored meanwhile: they were this account's,
    // unless a newer sign-in check has since resolved someone else.
    if (accountUserId === openUser) heldItems.forEach((n) => listeners.forEach((l) => l.onNotification(n)));
    return;
  }
  // A stream opened after this check began passed its own, newer check.
  if (source && source !== openStream) return;
  // The stream errored meanwhile and its reconnect is already counted/scheduled.
  if (!source && answer === null) return;
  // Signed out, another account, or not verifiable: never keep delivering the
  // previous account's stream. Reconnect resolves the account again (with
  // backoff on failure, and stops on 401/403).
  closeStream();
  authStopped = false;
  if (answer?.userId) switchedAccount(answer.userId);
  else if (answer) signedOutSeen();
  // Not verifiable (timeout, network, 5xx): reconnect through the backoff and
  // its limit, so a flaky check cannot cycle the stream at full speed.
  if (answer === null) scheduleReconnect();
  else void ensureConnected();
}

/** Another account: a fresh retry budget, and subscribers drop the old data. */
function switchedAccount(userId: string) {
  attempts = 0;
  retriesExhausted = false;
  noteAccount(userId);
}

async function recheckWhileWaiting(): Promise<void> {
  const myGeneration = generation;
  const answer = await resolveSessionUser();
  // Stale, or a connect is resolving the account itself (or already did).
  if (myGeneration !== generation || source || connecting || !answer || accountUserId === null) return;
  if (answer.userId === accountUserId) return; // same account: keep waiting
  if (answer.userId === null) {
    signedOutSeen(); // the pending try meets the 401 and stops
    return;
  }
  closeStream();
  authStopped = false;
  switchedAccount(answer.userId);
  void ensureConnected();
}

/**
 * Who is signed in now: { userId } (null when signed out, 401/403), or null
 * when that could not be verified (timeout, network error, 5xx).
 */
async function resolveSessionUser(): Promise<{ userId: string | null } | null> {
  try {
    const res = await fetchStreamToken();
    if (res.status === 401 || res.status === 403) return { userId: null };
    return res.ok && res.userId ? { userId: res.userId } : null;
  } catch {
    return null;
  }
}

/** GET /api/auth/stream-token, bounded by RECHECK_TIMEOUT_MS: held events and
 *  the 'connecting' state wait on it, so it must not hang. Throws on a network
 *  error or the timeout. */
async function fetchStreamToken(): Promise<{ status: number; ok: boolean; userId?: string }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), RECHECK_TIMEOUT_MS);
  try {
    const res = await fetch('/api/auth/stream-token', { cache: 'no-store', signal: controller?.signal });
    if (!res.ok) return { status: res.status, ok: false };
    const data = (await res.json()) as { user_id?: string };
    return { status: res.status, ok: true, userId: data.user_id };
  } finally {
    clearTimeout(timer);
  }
}

function onSessionRefreshed() {
  void recheckSession();
}

function onAuthStorage(event: StorageEvent) {
  if (event.key === null || AUTH_STORAGE_KEYS.has(event.key)) void recheckSession();
}

/** Sign-in or sign-out in this page: the open stream (and any token check in
 *  flight) belongs to the previous account. */
function onThisPageAccountChanged() {
  closeStream();
  authStopped = false;
  retriesExhausted = false;
  attempts = 0;
  accountChanged();
  void ensureConnected();
}

function onLoggedOut() {
  authStopped = true;
  retriesExhausted = false;
  attempts = 0;
  closeStream();
  accountChanged();
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('userLoggedOut', onLoggedOut);
  window.addEventListener('tokenRefreshed', onSessionRefreshed);
  window.addEventListener('tokenUpdated', onSessionRefreshed);
  window.addEventListener('focus', onSessionRefreshed); // with visibilitychange too: the newest check decides
  window.addEventListener('online', onSessionRefreshed); // retries may have run out offline
  window.addEventListener('storage', onAuthStorage);
  stopAccountChanged = onAccountChanged(onThisPageAccountChanged);
}

function detachGlobalListeners() {
  if (!globalListenersAttached) return;
  globalListenersAttached = false;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('userLoggedOut', onLoggedOut);
  window.removeEventListener('tokenRefreshed', onSessionRefreshed);
  window.removeEventListener('tokenUpdated', onSessionRefreshed);
  window.removeEventListener('focus', onSessionRefreshed);
  window.removeEventListener('online', onSessionRefreshed);
  window.removeEventListener('storage', onAuthStorage);
  stopAccountChanged?.();
  stopAccountChanged = null;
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
  if (isNew && !source && !connecting && !reconnectTimer) {
    // A fresh subscriber after a stop (sign-in again, new page, a second
    // Header) may try again.
    resumeAfterStop();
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
      accountUserId = null; // account signals are not heard from here on
      detachGlobalListeners();
    }, CLOSE_GRACE_MS);
  };
}

/** The account last resolved by a sign-in check, or null when not known. */
export function notificationStreamAccount(): string | null {
  return accountUserId;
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
  retriesExhausted = false;
  accountUserId = null;
  detachGlobalListeners();
}
