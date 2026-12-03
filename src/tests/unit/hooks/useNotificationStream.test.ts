/**
 * useNotificationStream / notificationStream (AB#4213, earlier ADO 2818).
 *
 * Staging showed the notifications stream closing after ~0.2 s and reopening
 * ~0.4 s later in a loop. The server keeps the stream open; the browser closed
 * it because the Header that owned it was unmounted and a new Header mounted
 * (the college gate renders it in GateFrame, then in InstitutionShell), and
 * every hook instance owned its own EventSource with its own backoff state.
 *
 * The stream is now one per tab, shared, and survives a remount.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

interface FakeSource {
  close: ReturnType<typeof vi.fn>;
  fireError: () => void;
  fireOpen: () => void;
  fireNotification: (n: unknown) => void;
}

const sources = vi.hoisted(() => [] as FakeSource[]);
const sourceUsers = vi.hoisted(() => [] as string[]);
vi.mock('@/modules/b2c/notifications/notificationsApi', () => ({
  subscribeToNotifications: (
    userId: string,
    onNotification: (n: unknown) => void,
    onError?: (e: Event) => void,
  ) => {
    const listeners: Record<string, () => void> = {};
    const source = {
      close: vi.fn(),
      addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; },
      fireError: () => onError?.(new Event('error')),
      fireOpen: () => listeners.open?.(),
      fireNotification: (n: unknown) => onNotification(n),
    };
    sources.push(source);
    sourceUsers.push(userId);
    return source;
  },
  getNotifications: vi.fn().mockResolvedValue({ items: [], unread_count: 0 }),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
  deleteNotification: vi.fn(),
}));

import { useNotificationStream } from '@/modules/b2c/notifications/useNotificationStream';
import { getNotifications } from '@/modules/b2c/notifications/notificationsApi';
import * as streamModule from '@/modules/b2c/notifications/notificationStream';
import { announceAccountChanged } from '@/modules/foundation/session/doors/accountChange';

const okToken = () => ({ ok: true, status: 200, json: async () => ({ user_id: 'u1' }) });
const tokenFor = (userId: string) => ({ ok: true, status: 200, json: async () => ({ user_id: userId }) });
const unauthorized = () => ({ ok: false, status: 401, json: async () => ({ error: 'Not authenticated' }) });

async function flush() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

async function mountConnected() {
  const view = renderHook(() => useNotificationStream());
  await flush();
  expect(sources).toHaveLength(1);
  act(() => sources[0].fireOpen());
  return view;
}

/** Advance fake time and let the token fetch that a reconnect starts resolve. */
async function advance(ms: number) {
  await act(async () => { vi.advanceTimersByTime(ms); });
  await flush();
}

/** First reconnect delay (upper end of the jitter range, see Math.random below). */
const B = streamModule.RECONNECT_BASE_DELAY_MS;
let fetchMock: ReturnType<typeof vi.fn>;
let randomSpy: { mockReturnValue: (v: number) => unknown; mockRestore: () => void };

describe('notification stream (one per tab, AB#4213)', () => {
  beforeEach(() => {
    sources.length = 0;
    sourceUsers.length = 0;
    vi.useFakeTimers();
    // Upper end of the jitter range, so delays are exact: d = B * 2^n.
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(1);
    fetchMock = vi.fn().mockImplementation(async () => okToken());
    vi.stubGlobal('fetch', fetchMock);
    streamModule.__resetNotificationStreamForTests();
    vi.mocked(getNotifications).mockReset().mockResolvedValue({ items: [], unread_count: 0 } as never);
  });
  afterEach(() => {
    streamModule.__resetNotificationStreamForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    randomSpy.mockRestore();
  });

  it('opens ONE stream for two mounted consumers (two Headers)', async () => {
    renderHook(() => useNotificationStream());
    renderHook(() => useNotificationStream());
    await flush();
    expect(sources).toHaveLength(1);
  });

  it('a remount (GateFrame Header -> InstitutionShell Header) keeps the open stream', async () => {
    const first = await mountConnected();
    first.unmount();
    await advance(200);
    const second = renderHook(() => useNotificationStream());
    await flush();

    expect(sources).toHaveLength(1);
    expect(sources[0].close).not.toHaveBeenCalled();
    expect(second.result.current.isConnected).toBe(true);
  });

  it('closes the stream after the last consumer has been gone for the grace period', async () => {
    const { unmount } = await mountConnected();
    unmount();
    expect(sources[0].close).not.toHaveBeenCalled();
    await advance(streamModule.CLOSE_GRACE_MS);
    expect(sources[0].close).toHaveBeenCalledTimes(1);
  });

  it('delivers notifications to every consumer', async () => {
    const onA = vi.fn();
    const onB = vi.fn();
    const a = renderHook(() => useNotificationStream({ onNotification: onA }));
    const b = renderHook(() => useNotificationStream({ onNotification: onB }));
    await flush();
    act(() => sources[0].fireNotification({ id: 'n1', title: 't' }));
    expect(onA).toHaveBeenCalledTimes(1);
    expect(onB).toHaveBeenCalledTimes(1);
    expect(a.result.current.unreadCount).toBe(1);
    expect(b.result.current.notifications).toHaveLength(1);
  });

  it('an inline onNotification that changes every render does not reconnect', async () => {
    const { rerender } = renderHook(() => useNotificationStream({ onNotification: () => {} }));
    await flush();
    for (let i = 0; i < 5; i++) rerender();
    await flush();
    expect(sources).toHaveLength(1);
    expect(sources[0].close).not.toHaveBeenCalled();
  });

  it('closes the errored source and reconnects after 5 s, then 10 s, 20 s', async () => {
    await mountConnected();

    act(() => sources[0].fireError());
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    await advance(B - 1);
    expect(sources).toHaveLength(1);
    await advance(1);
    expect(sources).toHaveLength(2);

    act(() => sources[1].fireError());
    await advance(2 * B - 1);
    expect(sources).toHaveLength(2);
    await advance(1);
    expect(sources).toHaveLength(3);

    act(() => sources[2].fireError());
    await advance(4 * B - 1);
    expect(sources).toHaveLength(3);
    await advance(1);
    expect(sources).toHaveLength(4);
  });

  it('caps the backoff at 60 s and keeps the delay jittered', async () => {
    expect(streamModule.reconnectDelayMs(20)).toBe(60_000);
    randomSpy.mockReturnValue(0);
    expect(streamModule.reconnectDelayMs(20)).toBe(30_000);
    expect(streamModule.reconnectDelayMs(0)).toBe(B / 2);
  });

  it('stops for good when the sign-in check answers 401 (no retry loop)', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());

    act(() => sources[0].fireError());
    await advance(B); // reconnect attempt: stream-token -> 401
    await advance(10 * 60_000);
    expect(sources).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2); // initial + the one 401 check, nothing after
  });

  it('resumes after a 401 stop once the session is refreshed', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => sources[0].fireError());
    await advance(B);
    expect(sources).toHaveLength(1);

    fetchMock.mockImplementation(async () => okToken());
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    expect(sources).toHaveLength(2);
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    expect(sources).toHaveLength(2);
  });

  it('retries after the backoff when the sign-in check fails with a 5xx', async () => {
    fetchMock.mockImplementation(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    renderHook(() => useNotificationStream());
    await flush();
    expect(sources).toHaveLength(0);
    fetchMock.mockImplementation(async () => okToken());
    await advance(B - 1);
    expect(sources).toHaveLength(0);
    await advance(1);
    expect(sources).toHaveLength(1);
  });

  it('a token refresh for ANOTHER account closes the old stream and opens one for the new user', async () => {
    await mountConnected();
    expect(sourceUsers).toEqual(['u1']);

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();

    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(2);
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('a switch while the first token fetch is in flight opens only the new account', async () => {
    let resolveFirst!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }));
    renderHook(() => useNotificationStream());
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    await act(async () => { resolveFirst(tokenFor('u1')); });
    await flush();
    expect(sourceUsers).toEqual(['u2']);
  });

  it('holds events from the open stream while the account is re-checked', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    let resolveCheck!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveCheck = r; }));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    act(() => sources[0].fireNotification({ id: 'old', title: 'for u1' }));
    expect(onNotification).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    await act(async () => { resolveCheck(tokenFor('u2')); });
    await flush();
    expect(onNotification).not.toHaveBeenCalled(); // dropped: it was u1's
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('overlapping re-checks: an older "same user" answer does not release events', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    const resolvers: Array<(v: unknown) => void> = [];
    fetchMock.mockImplementation(() => new Promise((r) => { resolvers.push(r); }));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    act(() => sources[0].fireNotification({ id: 'a', title: 'held 1' }));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    act(() => sources[0].fireNotification({ id: 'b', title: 'held 2' }));
    expect(resolvers).toHaveLength(2);

    await act(async () => { resolvers[0](tokenFor('u1')); }); // older check: same user
    await flush();
    expect(onNotification).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    await act(async () => { resolvers[1](tokenFor('u2')); }); // newer check: switched
    await flush();
    expect(onNotification).not.toHaveBeenCalled();
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('a re-check that hangs is abandoned after the timeout: stream reopened, nothing withheld forever', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    fetchMock.mockImplementationOnce((_url: string, init?: { signal?: AbortSignal }) => new Promise((_r, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    act(() => sources[0].fireNotification({ id: 'x', title: 'held' }));
    await advance(streamModule.RECHECK_TIMEOUT_MS);
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    await advance(B); // not verifiable: reopened through the backoff
    expect(sources).toHaveLength(2);
    act(() => sources[1].fireNotification({ id: 'y', title: 'live' }));
    expect(onNotification).toHaveBeenCalledTimes(1);
  });

  it('a stream error during a re-check does not hold the reconnected stream\'s events', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    fetchMock.mockImplementationOnce(() => new Promise(() => {})); // re-check never answers
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    act(() => sources[0].fireError());
    await advance(B);
    expect(sources).toHaveLength(2);
    act(() => sources[1].fireNotification({ id: 'z', title: 'live' }));
    expect(onNotification).toHaveBeenCalledTimes(1);
  });

  it('delivers the held events when the re-check confirms the same account', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    let resolveCheck!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveCheck = r; }));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    act(() => sources[0].fireNotification({ id: 'n1', title: 't' }));
    await act(async () => { resolveCheck(tokenFor('u1')); });
    await flush();
    expect(onNotification).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
  });

  it('a late notification from the replaced stream is not delivered', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    expect(sources).toHaveLength(2);
    act(() => sources[0].fireNotification({ id: 'old', title: 'for u1' }));
    expect(onNotification).not.toHaveBeenCalled();
    act(() => sources[1].fireNotification({ id: 'new', title: 'for u2' }));
    expect(onNotification).toHaveBeenCalledTimes(1);
  });

  it('a token refresh for the SAME account keeps the open stream', async () => {
    await mountConnected();
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    expect(sources).toHaveLength(1);
    expect(sources[0].close).not.toHaveBeenCalled();
  });

  it('a token refresh that answers 401 closes the open stream', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => { window.dispatchEvent(new Event('tokenRefreshed')); });
    await flush();
    await advance(10 * 60_000);
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
  });

  it('returning to the tab after another account signed in elsewhere switches the stream', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await flush();
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('logout as u1 then login as u2 (new Header mount) streams only for u2', async () => {
    const first = await mountConnected();
    act(() => { window.dispatchEvent(new Event('userLoggedOut')); });
    first.unmount();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    renderHook(() => useNotificationStream());
    await flush();
    expect(sources[0].close).toHaveBeenCalled();
    expect(sourceUsers).toEqual(['u1', 'u2']);
    expect(sources[1].close).not.toHaveBeenCalled();
  });

  it('a logout closes the stream and does not reconnect', async () => {
    await mountConnected();
    act(() => { window.dispatchEvent(new Event('userLoggedOut')); });
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    await advance(10 * 60_000);
    expect(sources).toHaveLength(1);
  });

  it('ignores a late error from a source that is no longer current', async () => {
    await mountConnected();
    act(() => sources[0].fireError());
    await advance(B);
    expect(sources).toHaveLength(2);

    act(() => sources[0].fireError());
    await advance(10 * 60_000);
    expect(sources).toHaveLength(2);
    expect(sources[1].close).not.toHaveBeenCalled();
  });

  it('starts the backoff over after a stream that stayed open', async () => {
    await mountConnected();
    for (let i = 0; i < 4; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(60_000);
    }
    expect(sources).toHaveLength(5);

    act(() => sources[4].fireOpen());
    await advance(streamModule.STABLE_CONNECTION_MS);
    act(() => sources[4].fireError());
    await advance(B);
    expect(sources).toHaveLength(6);
  });

  it('closes a stream hidden for a minute and reopens it when visible', async () => {
    await mountConnected();
    const setVisibility = (v: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    act(() => setVisibility('hidden'));
    await advance(streamModule.HIDDEN_CLOSE_MS - 1);
    expect(sources[0].close).not.toHaveBeenCalled();
    await advance(1);
    expect(sources[0].close).toHaveBeenCalledTimes(1);

    act(() => setVisibility('visible'));
    await flush();
    expect(sources).toHaveLength(2);
  });

  // ── Review round (PR #748): the signals production really sends ─────────────
  // announceAccountChanged() is what signIn()/signOut() call (authApi.ts), and
  // 'tokenUpdated' is what useTokenRefresh.ts / http.ts send after a refresh.

  it('an in-page sign-in as another account (announceAccountChanged) switches the open stream', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => announceAccountChanged());
    await flush();
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sourceUsers).toEqual(['u1', 'u2']);
    act(() => sources[0].fireNotification({ id: 'old', title: 'for u1' }));
    act(() => sources[1].fireNotification({ id: 'new', title: 'for u2' }));
    expect(onNotification).toHaveBeenCalledTimes(1);
    expect(onNotification).toHaveBeenCalledWith({ id: 'new', title: 'for u2' });
  });

  it('an in-page sign-out closes the stream and stays closed; the next sign-in opens it again', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => announceAccountChanged());
    await flush();
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    await advance(10 * 60_000);
    expect(sources).toHaveLength(1);

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => announceAccountChanged());
    await flush();
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('sign-out as u1 then sign-in as u2 inside the close grace: the remounted Header streams only for u2', async () => {
    const first = await mountConnected();
    first.unmount();
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => announceAccountChanged());
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => announceAccountChanged());
    renderHook(() => useNotificationStream());
    await flush();
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sourceUsers).toEqual(['u1', 'u2']);
    expect(sources[1].close).not.toHaveBeenCalled();
  });

  it('resumes after a 401 stop on the real refresh event (tokenUpdated)', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => sources[0].fireError());
    await advance(streamModule.RECONNECT_BASE_DELAY_MS);
    expect(sources).toHaveLength(1);

    fetchMock.mockImplementation(async () => okToken());
    act(() => { window.dispatchEvent(new Event('tokenUpdated')); });
    await flush();
    expect(sources).toHaveLength(2);
    act(() => { window.dispatchEvent(new Event('tokenUpdated')); }); // same account: kept
    await flush();
    expect(sources).toHaveLength(2);
    expect(sources[1].close).not.toHaveBeenCalled();
  });

  it('another window signing in as someone else (auth storage key) switches the stream; other keys do not re-check', async () => {
    await mountConnected();
    fetchMock.mockClear();
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'resume_draft' })); });
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'token_last_refreshed_at' })); });
    await flush();
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('focusing this window after another account signed in elsewhere switches the stream', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    expect(sourceUsers).toEqual(['u1', 'u2']);
  });

  it('a second consumer mounting after a 401 stop retries (not only the first one)', async () => {
    const onA = vi.fn();
    const onB = vi.fn();
    fetchMock.mockImplementation(async () => unauthorized());
    renderHook(() => useNotificationStream({ onNotification: onA }));
    await flush();
    expect(sources).toHaveLength(0);

    fetchMock.mockImplementation(async () => okToken());
    renderHook(() => useNotificationStream({ onNotification: onB }));
    await flush();
    expect(sources).toHaveLength(1);
    act(() => sources[0].fireNotification({ id: 'n', title: 't' }));
    expect(onA).toHaveBeenCalledTimes(1);
    expect(onB).toHaveBeenCalledTimes(1);
  });

  it('retries are bounded: streams closed soon after opening (evicted past the API 3-per-user cap) stop after MAX attempts, a refresh resumes', async () => {
    await mountConnected();
    for (let i = 0; i < streamModule.MAX_RECONNECT_ATTEMPTS; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
      act(() => sources[sources.length - 1].fireOpen()); // opened, then evicted again
    }
    expect(sources).toHaveLength(1 + streamModule.MAX_RECONNECT_ATTEMPTS);
    act(() => sources[sources.length - 1].fireError());
    await advance(10 * 60_000);
    expect(sources).toHaveLength(1 + streamModule.MAX_RECONNECT_ATTEMPTS);

    // A signal earns ONE more try, after the longest backoff -- not a fresh
    // start that would evict another tab's stream at once.
    act(() => { window.dispatchEvent(new Event('tokenUpdated')); });
    await flush();
    expect(sources).toHaveLength(1 + streamModule.MAX_RECONNECT_ATTEMPTS);
    await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    expect(sources).toHaveLength(2 + streamModule.MAX_RECONNECT_ATTEMPTS);
    act(() => sources[sources.length - 1].fireError()); // evicted again: stops again
    await advance(10 * 60_000);
    expect(sources).toHaveLength(2 + streamModule.MAX_RECONNECT_ATTEMPTS);
  });

  it('after the retries ran out, a Header remount or a return to the tab does not reconnect at once', async () => {
    const first = await mountConnected();
    for (let i = 0; i <= streamModule.MAX_RECONNECT_ATTEMPTS; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    const stoppedAt = sources.length;
    first.unmount();
    renderHook(() => useNotificationStream());
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    expect(sources).toHaveLength(stoppedAt);
    await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    expect(sources).toHaveLength(stoppedAt + 1); // one coalesced try
  });

  it('a re-check that fails with a 5xx closes the stream and reopens it through the backoff, not at once', async () => {
    await mountConnected();
    act(() => sources[0].fireError());
    await advance(B); // attempt 1 -> stream 2
    expect(sources).toHaveLength(2);
    fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    expect(sources[1].close).toHaveBeenCalledTimes(1); // fail-closed
    await advance(2 * B - 1);
    expect(sources).toHaveLength(2); // attempt 2 waits 2 * B: neither at once nor reset to B
    await advance(1);
    expect(sources).toHaveLength(3);
  });

  it('retries that ran out while offline resume when the browser is back online', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => { throw new TypeError('Failed to fetch'); });
    act(() => sources[0].fireError());
    for (let i = 0; i < 10; i++) await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    expect(sources).toHaveLength(1);
    const calls = fetchMock.mock.calls.length;
    expect(calls).toBe(1 + streamModule.MAX_RECONNECT_ATTEMPTS); // bounded

    fetchMock.mockImplementation(async () => okToken());
    act(() => { window.dispatchEvent(new Event('online')); });
    await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    expect(sources).toHaveLength(2);
  });

  it('hide/show while a reconnect is pending does not reset the retry count', async () => {
    await mountConnected();
    const setVisibility = (v: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    for (let i = 0; i < streamModule.MAX_RECONNECT_ATTEMPTS - 1; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    act(() => sources[sources.length - 1].fireError()); // last allowed attempt is now pending
    act(() => setVisibility('hidden'));
    await advance(streamModule.RECONNECT_MAX_DELAY_MS); // it fires while hidden: no connect
    const before = sources.length;
    act(() => setVisibility('visible'));
    await flush();
    expect(sources).toHaveLength(before + 1);
    act(() => sources[sources.length - 1].fireError());
    await advance(10 * 60_000);
    expect(sources).toHaveLength(before + 1); // limit reached, not started over
  });

  it('a stream that stays up 60 s after the retries ran out clears the slow-resume state', async () => {
    const view = await mountConnected();
    for (let i = 0; i <= streamModule.MAX_RECONNECT_ATTEMPTS; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    act(() => { window.dispatchEvent(new Event('tokenUpdated')); });
    await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    act(() => sources[sources.length - 1].fireOpen());
    await advance(streamModule.STABLE_CONNECTION_MS); // healthy
    view.unmount();
    await advance(streamModule.CLOSE_GRACE_MS); // closed by the grace timer, not an error
    const before = sources.length;
    renderHook(() => useNotificationStream());
    await flush();
    expect(sources).toHaveLength(before + 1); // reconnects at once
  });

  it('reloads the bell list when the stream comes back after a gap (events sent while closed are not replayed)', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockClear();
    const view = await mountConnected();
    await flush();
    const afterMount = getList.mock.calls.length; // on mount (+ first connect, see below)
    act(() => sources[0].fireError());
    await advance(B);
    getList.mockResolvedValueOnce({ items: [{ id: 'missed', title: 'sent while closed' }], unread_count: 1 } as never);
    act(() => sources[1].fireOpen());
    await flush();
    expect(getList).toHaveBeenCalledTimes(afterMount + 1);
    expect(view.result.current.notifications).toEqual([{ id: 'missed', title: 'sent while closed' }]);
    expect(view.result.current.unreadCount).toBe(1);
  });

  it('the first reconnect waits at least the API reconnect cooldown (2 s), even with jitter', async () => {
    randomSpy.mockReturnValue(0);
    expect(streamModule.reconnectDelayMs(0)).toBeGreaterThanOrEqual(2_000);
  });

  it('does not open a stream when unmounted while the token is in flight', async () => {
    let resolveFetch!: (v: unknown) => void;
    fetchMock.mockImplementation(() => new Promise((r) => { resolveFetch = r; }));
    const { unmount } = renderHook(() => useNotificationStream());
    unmount();
    await advance(streamModule.CLOSE_GRACE_MS);
    await act(async () => { resolveFetch(okToken()); });
    await flush();
    expect(sources).toHaveLength(0);
  });

  // ── Round 1b: the bell list follows the account, and live items survive a load ──
  const item = (id: string, read = false) => ({ id, title: id, read }) as never;

  it('control: a live notification after the list loaded is added on top and counted', async () => {
    vi.mocked(getNotifications).mockResolvedValue({ items: [item('a')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    act(() => sources[0].fireNotification(item('n')));
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['n', 'a']);
    expect(view.result.current.unreadCount).toBe(2);
  });

  it('a live notification that arrives while the catch-up list load is pending survives the older list answer', async () => {
    const getList = vi.mocked(getNotifications);
    const view = await mountConnected();
    act(() => sources[0].fireError());
    await advance(B);
    let resolveList!: (v: unknown) => void;
    getList.mockImplementationOnce(() => new Promise((r) => { resolveList = r; }) as never);
    act(() => sources[1].fireOpen()); // back after a gap: the catch-up load starts
    await flush();
    act(() => sources[1].fireNotification(item('live')));
    await act(async () => { resolveList({ items: [item('old')], unread_count: 1 }); });
    await flush();
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['live', 'old']);
    expect(view.result.current.unreadCount).toBe(2);
    act(() => sources[1].fireNotification(item('next'))); // the next write is still right
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['next', 'live', 'old']);
    expect(view.result.current.unreadCount).toBe(3);
  });

  it('a live item already in the catch-up answer is not counted twice; a mark-as-read made during the load is kept', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockResolvedValueOnce({ items: [item('a')], unread_count: 1 } as never);
    const view = await mountConnected();
    act(() => sources[0].fireError());
    await advance(B);
    let resolveList!: (v: unknown) => void;
    getList.mockImplementationOnce(() => new Promise((r) => { resolveList = r; }) as never);
    act(() => sources[1].fireOpen());
    await flush();
    await act(async () => { await view.result.current.markAsRead('a'); });
    act(() => sources[1].fireNotification(item('n')));
    // The server answer was taken before the mark-as-read and already has 'n'.
    await act(async () => { resolveList({ items: [item('n'), item('a')], unread_count: 2 }); });
    await flush();
    expect(view.result.current.notifications).toEqual([item('n'), item('a', true)]);
    expect(view.result.current.unreadCount).toBe(1);
  });

  it('an in-page sign-in clears the previous account\'s list at once; the first connect after it reloads the list', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockClear();
    getList.mockResolvedValueOnce({ items: [item('a1')], unread_count: 1 } as never);
    fetchMock.mockImplementation(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    const view = renderHook(() => useNotificationStream()); // u1's stream never connects
    await flush();
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['a1']);
    expect(sources).toHaveLength(0);

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    getList.mockResolvedValueOnce({ items: [item('b1')], unread_count: 1 } as never);
    getList.mockResolvedValueOnce({ items: [item('b2'), item('b1')], unread_count: 2 } as never);
    act(() => announceAccountChanged());
    expect(view.result.current.notifications).toEqual([]);
    expect(view.result.current.unreadCount).toBe(0);
    await flush();
    expect(sourceUsers).toEqual(['u2']);
    // Loaded at once: the stream may take a while to open (backoff, API cap).
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['b1']);
    act(() => sources[0].fireOpen()); // the FIRST connect of this hook: catch up again
    await flush();
    expect(getList).toHaveBeenCalledTimes(3);
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['b2', 'b1']);
    expect(view.result.current.unreadCount).toBe(2);
  });

  it('the previous account\'s list load that answers after an in-page sign-in is dropped', async () => {
    const getList = vi.mocked(getNotifications);
    let resolveList!: (v: unknown) => void;
    getList.mockImplementationOnce(() => new Promise((r) => { resolveList = r; }) as never);
    const view = renderHook(() => useNotificationStream());
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => announceAccountChanged());
    await flush();
    await act(async () => { resolveList({ items: [item('a1')], unread_count: 1 }); });
    await flush();
    expect(view.result.current.notifications).toEqual([]);
    expect(view.result.current.unreadCount).toBe(0);
  });

  it('an in-page sign-out clears the bell list and nothing reloads it', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockResolvedValue({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    expect(view.result.current.unreadCount).toBe(1);
    const before = getList.mock.calls.length;
    fetchMock.mockImplementation(async () => unauthorized());
    getList.mockRejectedValue(new Error('401')); // signed out: list loads fail
    act(() => announceAccountChanged());
    await flush();
    await advance(10 * 60_000);
    expect(view.result.current.notifications).toEqual([]);
    expect(view.result.current.unreadCount).toBe(0);
    expect(getList).toHaveBeenCalledTimes(before + 1); // the one load right after the change
  });

  it('another tab signing in as someone else (found by a re-check) clears the list at once and reloads it on the new stream', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockResolvedValueOnce({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'access_token' })); });
    await flush();
    expect(sourceUsers).toEqual(['u1', 'u2']);
    expect(view.result.current.notifications).toEqual([]); // before u2's stream is even open
    getList.mockResolvedValueOnce({ items: [item('b1')], unread_count: 1 } as never);
    act(() => sources[1].fireOpen());
    await flush();
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['b1']);
  });

  it('a re-check that finds another account gives it a fresh retry budget (not the previous account\'s spent one)', async () => {
    await mountConnected();
    for (let i = 0; i <= streamModule.MAX_RECONNECT_ATTEMPTS; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    act(() => { window.dispatchEvent(new Event('tokenUpdated')); }); // one slow try for u1
    await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    act(() => sources[sources.length - 1].fireOpen());

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'access_token' })); });
    await flush();
    expect(sourceUsers[sourceUsers.length - 1]).toBe('u2');
    const before = sources.length;
    act(() => sources[sources.length - 1].fireError()); // u2's first transient failure
    await advance(B);
    expect(sources).toHaveLength(before + 1); // retried after the FIRST backoff step
    expect(sourceUsers[sourceUsers.length - 1]).toBe('u2');
  });

  it('a stream error during a re-check keeps the held events; the check confirming the same account delivers them', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    let resolveCheck!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveCheck = r; }));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    act(() => sources[0].fireNotification(item('n1')));
    act(() => sources[0].fireError());
    expect(onNotification).not.toHaveBeenCalled();
    await act(async () => { resolveCheck(tokenFor('u1')); });
    await flush();
    expect(onNotification).toHaveBeenCalledTimes(1);
    expect(onNotification).toHaveBeenCalledWith(item('n1'));
    await advance(B); // the error's reconnect still runs, once
    expect(sources).toHaveLength(2);
    act(() => sources[1].fireNotification(item('n2')));
    expect(onNotification).toHaveBeenCalledTimes(2);
  });

  it('a stream error during a re-check that finds another account drops the held events', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    let resolveCheck!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveCheck = r; }));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    act(() => sources[0].fireNotification(item('n1')));
    act(() => sources[0].fireError());
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    await act(async () => { resolveCheck(tokenFor('u2')); });
    await flush();
    expect(onNotification).not.toHaveBeenCalled();
    expect(sourceUsers).toEqual(['u1', 'u2']); // reopened for u2 at once
  });

  it('back on a tab closed while hidden, now signed in as someone else: the list is cleared at once and reloaded', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockResolvedValueOnce({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    const setVisibility = (v: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    act(() => setVisibility('hidden'));
    await advance(streamModule.HIDDEN_CLOSE_MS);
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => setVisibility('visible'));
    await flush();
    expect(sourceUsers).toEqual(['u1', 'u2']);
    expect(view.result.current.notifications).toEqual([]);
    getList.mockResolvedValueOnce({ items: [item('b1')], unread_count: 1 } as never);
    act(() => sources[1].fireOpen());
    await flush();
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['b1']);
    expect(view.result.current.unreadCount).toBe(1);
  });

  it('events held for a stream that errored move to the same account\'s next stream; the newest check delivers them all once', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    const resolvers: Array<(v: unknown) => void> = [];
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolvers.push(r); }));
    act(() => { window.dispatchEvent(new Event('focus')); }); // check 1 on stream 0
    await flush();
    act(() => sources[0].fireNotification(item('n1')));
    act(() => sources[0].fireError());
    await advance(B); // stream 1, u1 (its own fresh check)
    expect(sources).toHaveLength(2);
    act(() => sources[1].fireNotification(item('n2'))); // not held: its check is newer
    expect(onNotification).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolvers.push(r); }));
    act(() => { window.dispatchEvent(new Event('focus')); }); // check 2 on stream 1
    await flush();
    act(() => sources[1].fireNotification(item('n3')));
    await act(async () => { resolvers[0](tokenFor('u1')); }); // older check: ignored
    await flush();
    expect(onNotification).toHaveBeenCalledTimes(1);
    await act(async () => { resolvers[1](tokenFor('u1')); });
    await flush();
    expect(onNotification.mock.calls.map((c) => (c[0] as { id: string }).id)).toEqual(['n2', 'n1', 'n3']);
    expect(sources).toHaveLength(2);
  });

  // ── Round 1b loop 1: account changes found while waiting, sign-outs, hung checks ──
  it('another tab signs in as someone else while a reconnect waits: list cleared and u2 connected at once; same account keeps waiting', async () => {
    vi.mocked(getNotifications).mockResolvedValue({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    act(() => sources[0].fireError()); // backoff wait of B
    act(() => { window.dispatchEvent(new Event('focus')); }); // same account
    await flush();
    expect(sources).toHaveLength(1); // no early retry
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['a1']);

    fetchMock.mockImplementation(async () => tokenFor('u2'));
    vi.mocked(getNotifications).mockResolvedValue({ items: [], unread_count: 0 } as never); // u2 has none
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'access_token' })); });
    await flush();
    expect(view.result.current.notifications).toEqual([]);
    expect(sourceUsers).toEqual(['u1', 'u2']); // not after the wait
    await advance(B);
    expect(sources).toHaveLength(2); // the old wait was cancelled
  });

  it('after the retries ran out, a switch to another account is found at once, not after the slow try', async () => {
    await mountConnected();
    for (let i = 0; i <= streamModule.MAX_RECONNECT_ATTEMPTS; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    const before = sources.length;
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    expect(sources).toHaveLength(before + 1);
    expect(sourceUsers[sourceUsers.length - 1]).toBe('u2');
  });

  it('another tab signing out (re-check answers 401) clears the list; the stream stays stopped', async () => {
    vi.mocked(getNotifications).mockResolvedValueOnce({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    fetchMock.mockImplementation(async () => unauthorized());
    vi.mocked(getNotifications).mockRejectedValueOnce(new Error('401'));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'access_token' })); });
    await flush();
    expect(view.result.current.notifications).toEqual([]);
    expect(view.result.current.unreadCount).toBe(0);
    await advance(10 * 60_000);
    expect(sources).toHaveLength(1);
  });

  it('signed out while a reconnect waits: the retry meets the 401 and the list is cleared', async () => {
    vi.mocked(getNotifications).mockResolvedValueOnce({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    act(() => sources[0].fireError());
    fetchMock.mockImplementation(async () => unauthorized());
    vi.mocked(getNotifications).mockRejectedValueOnce(new Error('401'));
    await advance(B);
    expect(view.result.current.notifications).toEqual([]);
    expect(sources).toHaveLength(1);
  });

  it('a connect whose sign-in check hangs gives up after the timeout and retries through the backoff', async () => {
    fetchMock.mockImplementationOnce((_url: string, init?: { signal?: AbortSignal }) => new Promise((_r, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    renderHook(() => useNotificationStream());
    await flush();
    expect(sources).toHaveLength(0);
    await advance(streamModule.RECHECK_TIMEOUT_MS);
    expect(sources).toHaveLength(0);
    await advance(B);
    expect(sources).toHaveLength(1);
  });

  // ── Round 1b loop 1 (Codex): the list's account, stale answers, late actions ──
  it('a list loaded before any account was resolved is reloaded on the first connect (A\'s list never stays for B)', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockResolvedValueOnce({ items: [item('a1')], unread_count: 1 } as never); // loaded as A
    let resolveToken!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveToken = r; }));
    const view = renderHook(() => useNotificationStream());
    await flush();
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['a1']);
    getList.mockResolvedValueOnce({ items: [item('b1')], unread_count: 1 } as never);
    await act(async () => { resolveToken(tokenFor('u2')); }); // another tab switched meanwhile
    await flush();
    act(() => sources[0].fireOpen());
    await flush();
    expect(view.result.current.notifications.map((n) => n.id)).toEqual(['b1']);
  });

  it('a remount onto the open stream does not reload the list (account already known)', async () => {
    const getList = vi.mocked(getNotifications);
    const first = await mountConnected();
    await flush();
    first.unmount();
    const before = getList.mock.calls.length;
    renderHook(() => useNotificationStream());
    await flush();
    expect(getList).toHaveBeenCalledTimes(before + 1); // the mount load only
  });

  it('an older "same user" answer does not deliver A\'s held events after B\'s stream opened', async () => {
    const onNotification = vi.fn();
    renderHook(() => useNotificationStream({ onNotification }));
    await flush();
    let resolveCheck!: (v: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolveCheck = r; }));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await flush();
    act(() => sources[0].fireNotification(item('a-held')));
    act(() => sources[0].fireError());
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    await advance(B); // the reconnect resolves u2 and opens its stream
    expect(sourceUsers).toEqual(['u1', 'u2']);
    await act(async () => { resolveCheck(tokenFor('u1')); }); // stale answer
    await flush();
    expect(onNotification).not.toHaveBeenCalled();
    act(() => sources[1].fireNotification(item('b-live')));
    expect(onNotification).toHaveBeenCalledTimes(1);
    expect(onNotification).toHaveBeenCalledWith(item('b-live'));
  });

  it('a mark-all-read started as A that finishes after a switch to B does not change B\'s list', async () => {
    const getList = vi.mocked(getNotifications);
    getList.mockResolvedValue({ items: [item('a1')], unread_count: 1 } as never);
    const view = await mountConnected();
    await flush();
    const { markAllNotificationsAsRead } = await import('@/modules/b2c/notifications/notificationsApi');
    let finish!: () => void;
    vi.mocked(markAllNotificationsAsRead).mockImplementationOnce(() => new Promise<void>((r) => { finish = r; }) as never);
    let pending!: Promise<void>;
    act(() => { pending = view.result.current.markAllAsRead(); });
    getList.mockResolvedValue({ items: [item('b1')], unread_count: 1 } as never);
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => announceAccountChanged());
    await flush();
    expect(view.result.current.unreadCount).toBe(1);
    await act(async () => { finish(); await pending; });
    expect(view.result.current.notifications).toEqual([item('b1')]);
    expect(view.result.current.unreadCount).toBe(1);
  });

  it('B found by a reconnect (not a re-check) gets a fresh retry budget', async () => {
    await mountConnected();
    for (let i = 0; i < streamModule.MAX_RECONNECT_ATTEMPTS - 1; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    act(() => sources[sources.length - 1].fireError());
    await advance(streamModule.RECONNECT_MAX_DELAY_MS); // this reconnect resolves u2
    expect(sourceUsers[sourceUsers.length - 1]).toBe('u2');
    const before = sources.length;
    act(() => sources[sources.length - 1].fireError()); // u2's first failure
    await advance(B);
    expect(sources).toHaveLength(before + 1);
  });

  it('a sign-out found while a reconnect waits resets the retry budget: the next account does not inherit it', async () => {
    await mountConnected();
    for (let i = 0; i < streamModule.MAX_RECONNECT_ATTEMPTS - 1; i++) {
      act(() => sources[sources.length - 1].fireError());
      await advance(streamModule.RECONNECT_MAX_DELAY_MS);
    }
    act(() => sources[sources.length - 1].fireError()); // the last try is now waiting
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => { window.dispatchEvent(new Event('focus')); }); // signed out, seen while waiting
    await flush();
    fetchMock.mockImplementation(async () => tokenFor('u2'));
    await advance(streamModule.RECONNECT_MAX_DELAY_MS); // the waiting try resolves u2
    expect(sourceUsers[sourceUsers.length - 1]).toBe('u2');
    const before = sources.length;
    act(() => sources[sources.length - 1].fireError()); // u2's first failure
    await advance(B);
    expect(sources).toHaveLength(before + 1);
  });
});
