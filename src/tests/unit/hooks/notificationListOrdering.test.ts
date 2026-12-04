/**
 * PR #755 notifications page list: only the newest navigation decides the
 * page shown, a failed page change does not move background refreshes, and a
 * notification arriving over the stream refreshes the open list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

type Deferred = { page: number; opts?: { skipAuthRedirect?: boolean }; resolve: (v: unknown) => void; reject: (e: unknown) => void };
const net = vi.hoisted(() => ({
  calls: [] as Deferred[],
  countCalls: [] as Deferred[],
  listener: null as null | { onNotification: (n: unknown) => void; onConnectionChange?: (c: boolean) => void; onAccountChange?: () => void },
  unsubscribe: vi.fn(),
  connected: true,
}));

vi.mock('@/modules/b2c/notifications/notificationsApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getNotifications: vi.fn((page: number, _limit?: number, opts?: { skipAuthRedirect?: boolean }) =>
    new Promise((resolve, reject) => { net.calls.push({ page, opts, resolve, reject }); })),
  getUnreadNotificationCount: vi.fn(() => new Promise((resolve, reject) => { net.countCalls.push({ page: 0, resolve, reject }); })),
}));
vi.mock('@/modules/b2c/notifications/notificationStream', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  subscribeNotificationStream: vi.fn((listener: typeof net.listener) => {
    net.listener = listener;
    return net.unsubscribe;
  }),
  isNotificationStreamConnected: () => net.connected,
}));

import { useNotificationsList } from '@/modules/b2c/notifications/useNotificationsList';
import { useUnreadNotificationsCount } from '@/modules/b2c/notifications/useUnreadNotificationsCount';
import { emitNotificationsChanged } from '@/modules/b2c/notifications/notificationEvents';

const pageOf = (page: number, title = `item-p${page}`) => ({
  total: 60, read_count: 0, unread_count: 60,
  items: [{ id: `${title}`, title, body: 'b', read: false }],
  pagination: { page, limit: 20, total_items: 60, total_pages: 3, has_next: page < 3, has_prev: page > 1 },
});

async function settle(call: Deferred, value: unknown, fail = false) {
  await act(async () => { if (fail) call.reject(value); else call.resolve(value); });
}

async function mountOnPage1() {
  const view = renderHook(() => useNotificationsList(1, 20));
  await waitFor(() => expect(net.calls).toHaveLength(1));
  await settle(net.calls[0], pageOf(1));
  expect(view.result.current.currentPage).toBe(1);
  return view;
}

beforeEach(() => {
  net.calls = [];
  net.countCalls = [];
  net.listener = null;
  net.unsubscribe.mockReset();
  net.connected = true;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('notification page list ordering', () => {
  it('a superseded page response does not override the newest navigation (page 2, then page 3 fails, then page 2 answers)', async () => {
    const view = await mountOnPage1();
    act(() => view.result.current.goToPage(2));
    act(() => view.result.current.goToPage(3));
    expect(net.calls.map((c) => c.page)).toEqual([1, 2, 3]);
    await settle(net.calls[2], new Error('page 3 failed'), true);
    await settle(net.calls[1], pageOf(2));
    expect(view.result.current.currentPage).toBe(1);
    expect(view.result.current.notifications[0].id).toBe('item-p1');
    expect(view.result.current.error).toBe('page 3 failed');
    expect(view.result.current.loading).toBe(false);
    // Next write: a background refresh reloads the page on screen (1), not 3.
    act(() => emitNotificationsChanged());
    expect(net.calls[3].page).toBe(1);
  });

  it('a background refresh still in flight does not undo a newer page change', async () => {
    const view = await mountOnPage1();
    act(() => emitNotificationsChanged());
    act(() => view.result.current.goToPage(2));
    await settle(net.calls[2], pageOf(2));
    await settle(net.calls[1], pageOf(1, 'stale-refresh'));
    expect(view.result.current.currentPage).toBe(2);
    expect(view.result.current.notifications[0].id).toBe('item-p2');
  });

  it('a failed page change does not move later background refreshes', async () => {
    const view = await mountOnPage1();
    act(() => view.result.current.goToPage(3));
    await settle(net.calls[1], new Error('offline'), true);
    expect(view.result.current.currentPage).toBe(1);
    act(() => emitNotificationsChanged());
    expect(net.calls[2].page).toBe(1);
    await settle(net.calls[2], pageOf(1, 'refreshed'));
    expect(view.result.current.currentPage).toBe(1);
    expect(view.result.current.notifications[0].id).toBe('refreshed');
  });

  it('a background refresh answers in order with a newer one (control)', async () => {
    const view = await mountOnPage1();
    act(() => emitNotificationsChanged());
    act(() => emitNotificationsChanged());
    await settle(net.calls[2], pageOf(1, 'newer'));
    await settle(net.calls[1], pageOf(1, 'older'));
    expect(view.result.current.notifications[0].id).toBe('newer');
  });

  it('a notification arriving over the stream refreshes the open list silently', async () => {
    const view = await mountOnPage1();
    expect(net.listener).not.toBeNull();
    act(() => net.listener!.onNotification({ id: 'new', title: 'New', body: 'b', read: false }));
    expect(net.calls).toHaveLength(2);
    expect(net.calls[1].page).toBe(1);
    expect(net.calls[1].opts?.skipAuthRedirect).toBe(true);
    expect(net.calls[0].opts?.skipAuthRedirect).toBe(false);
    expect(view.result.current.loading).toBe(false);
    await settle(net.calls[1], pageOf(1, 'new'));
    expect(view.result.current.notifications[0].id).toBe('new');
    view.unmount();
    expect(net.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('notification page list and the stream connection', () => {
  it('mounted while the stream is down: its first connect refreshes (events are not replayed)', async () => {
    net.connected = false;
    const view = await mountOnPage1();
    act(() => net.listener!.onConnectionChange?.(true));
    expect(net.calls).toHaveLength(2);
    expect(net.calls[1].opts?.skipAuthRedirect).toBe(true);
    await settle(net.calls[1], pageOf(1, 'caught-up'));
    expect(view.result.current.notifications[0].id).toBe('caught-up');
  });

  it('refreshes silently after a reconnect, but not when mounted on an open stream', async () => {
    const view = await mountOnPage1();
    act(() => net.listener!.onConnectionChange?.(true));
    expect(net.calls).toHaveLength(1);
    act(() => net.listener!.onConnectionChange?.(false));
    act(() => net.listener!.onConnectionChange?.(true));
    expect(net.calls).toHaveLength(2);
    expect(view.result.current.loading).toBe(false);
    await settle(net.calls[1], pageOf(1, 'missed-while-offline'));
    expect(view.result.current.notifications[0].id).toBe('missed-while-offline');
  });

  it('reloads the first page for the new account after an account change', async () => {
    const view = await mountOnPage1();
    act(() => view.result.current.goToPage(2));
    await settle(net.calls[1], pageOf(2));
    act(() => net.listener!.onAccountChange?.());
    expect(net.calls[2].page).toBe(1);
    expect(net.calls[2].opts?.skipAuthRedirect).toBe(true);
    expect(view.result.current.loading).toBe(true);
    await settle(net.calls[2], pageOf(1, 'new-account'));
    expect(view.result.current.currentPage).toBe(1);
    expect(view.result.current.notifications[0].id).toBe('new-account');
  });
});

describe('notification page list after an account change', () => {
  it('a failed reload for the new account does not send later refreshes to the old account page', async () => {
    const view = await mountOnPage1();
    act(() => view.result.current.goToPage(3));
    await settle(net.calls[1], pageOf(3));
    act(() => net.listener!.onAccountChange?.());
    await settle(net.calls[2], new Error('offline'), true);
    act(() => emitNotificationsChanged());
    expect(net.calls[3].page).toBe(1);
  });
});

describe('unread count ordering', () => {
  it('an older request failing after a newer one succeeded does not show an error', async () => {
    const view = renderHook(() => useUnreadNotificationsCount({ autoRefresh: false }));
    await waitFor(() => expect(net.countCalls).toHaveLength(1));
    act(() => emitNotificationsChanged());
    expect(net.countCalls).toHaveLength(2);
    await settle(net.countCalls[1], { unread_count: 4 });
    await settle(net.countCalls[0], new Error('slow and failed'), true);
    expect(view.result.current.unreadCount).toBe(4);
    expect(view.result.current.error).toBeNull();
    expect(view.result.current.loading).toBe(false);
  });
});
