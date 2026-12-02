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
vi.mock('@/modules/b2c/notifications/notificationsApi', () => ({
  subscribeToNotifications: (
    _userId: string,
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
