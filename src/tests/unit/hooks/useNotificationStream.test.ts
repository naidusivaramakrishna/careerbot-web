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
import * as streamModule from '@/modules/b2c/notifications/notificationStream';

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

let fetchMock: ReturnType<typeof vi.fn>;
let randomSpy: { mockReturnValue: (v: number) => unknown; mockRestore: () => void };

describe('notification stream (one per tab, AB#4213)', () => {
  beforeEach(() => {
    sources.length = 0;
    sourceUsers.length = 0;
    vi.useFakeTimers();
    // Upper end of the jitter range, so delays are exact: d = 1 s * 2^n.
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(1);
    fetchMock = vi.fn().mockImplementation(async () => okToken());
    vi.stubGlobal('fetch', fetchMock);
    streamModule.__resetNotificationStreamForTests();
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

  it('closes the errored source and reconnects after 1 s, then 2 s, 4 s', async () => {
    await mountConnected();

    act(() => sources[0].fireError());
    expect(sources[0].close).toHaveBeenCalledTimes(1);
    await advance(999);
    expect(sources).toHaveLength(1);
    await advance(1);
    expect(sources).toHaveLength(2);

    act(() => sources[1].fireError());
    await advance(1999);
    expect(sources).toHaveLength(2);
    await advance(1);
    expect(sources).toHaveLength(3);

    act(() => sources[2].fireError());
    await advance(3999);
    expect(sources).toHaveLength(3);
    await advance(1);
    expect(sources).toHaveLength(4);
  });

  it('caps the backoff at 60 s and keeps the delay jittered', async () => {
    expect(streamModule.reconnectDelayMs(20)).toBe(60_000);
    randomSpy.mockReturnValue(0);
    expect(streamModule.reconnectDelayMs(20)).toBe(30_000);
    expect(streamModule.reconnectDelayMs(0)).toBe(500);
  });

  it('stops for good when the sign-in check answers 401 (no retry loop)', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());

    act(() => sources[0].fireError());
    await advance(1000); // reconnect attempt: stream-token -> 401
    await advance(10 * 60_000);
    expect(sources).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2); // initial + the one 401 check, nothing after
  });

  it('resumes after a 401 stop once the session is refreshed', async () => {
    await mountConnected();
    fetchMock.mockImplementation(async () => unauthorized());
    act(() => sources[0].fireError());
    await advance(1000);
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
    await advance(999);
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
    await advance(1000);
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
    await advance(1000);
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
    await advance(1000);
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
});
