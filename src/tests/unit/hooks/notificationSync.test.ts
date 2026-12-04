/**
 * The notifications page list, header dropdown and header badge each keep their
 * own state. A change made through the API must refresh all of them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const server = vi.hoisted(() => ({ read: false, failList: false }));

vi.mock('@/modules/foundation/http/doors/http', () => {
  const change = async () => { server.read = true; return { data: {} }; };
  return {
    httpClient: {
      patch: vi.fn(change),
      post: vi.fn(change),
      delete: vi.fn(change),
      get: vi.fn(async (url: string) => {
        const unread = server.read ? 0 : 1;
        if (url === '/notifications/count') return { data: { unread_count: unread } };
        if (server.failList) throw new Error('offline');
        return {
          data: {
            total: 1,
            read_count: 1 - unread,
            unread_count: unread,
            items: [{ id: 'n1', title: 'T', body: 'B', read: server.read }],
            pagination: { page: 1, limit: 50, total_items: 1, total_pages: 1, has_next: false, has_prev: false },
          },
        };
      }),
    },
  };
});

import { markAllNotificationsAsRead } from '@/modules/b2c/notifications/notificationsApi';
import { useNotificationStream } from '@/modules/b2c/notifications/useNotificationStream';
import { useNotificationsList } from '@/modules/b2c/notifications/useNotificationsList';
import { useUnreadNotificationsCount } from '@/modules/b2c/notifications/useUnreadNotificationsCount';

async function mountLoaded() {
  const view = renderHook(() => ({
    page: useNotificationsList(1, 50),
    dropdown: useNotificationStream({ autoConnect: false }),
    badge: useUnreadNotificationsCount({ autoRefresh: false }),
  }));
  await waitFor(() => {
    expect(view.result.current.page.unreadCount).toBe(1);
    expect(view.result.current.dropdown.unreadCount).toBe(1);
    expect(view.result.current.badge.unreadCount).toBe(1);
  });
  return view;
}

async function expectAllRead(view: Awaited<ReturnType<typeof mountLoaded>>) {
  await waitFor(() => {
    expect(view.result.current.page.notifications[0].read).toBe(true);
    expect(view.result.current.dropdown.notifications[0].read).toBe(true);
    expect(view.result.current.badge.unreadCount).toBe(0);
  });
}

describe('notification views stay in sync', () => {
  beforeEach(() => {
    server.read = false;
    server.failList = false;
  });

  it('mark all read from the page updates the dropdown and badge, with no page loader', async () => {
    const view = await mountLoaded();
    let loadingDuringRefresh: boolean | undefined;
    await act(async () => {
      await markAllNotificationsAsRead();
      loadingDuringRefresh = view.result.current.page.loading;
    });
    await expectAllRead(view);
    expect(loadingDuringRefresh).toBe(false);
    expect(view.result.current.page.loading).toBe(false);
  });

  it('mark all read from the dropdown updates the page and badge', async () => {
    const view = await mountLoaded();
    await act(async () => { await view.result.current.dropdown.markAllAsRead(); });
    await expectAllRead(view);
  });

  it('keeps the current page list when the background refresh fails', async () => {
    const view = await mountLoaded();
    server.failList = true;
    await act(async () => { await markAllNotificationsAsRead(); });
    expect(view.result.current.page.notifications).toHaveLength(1);
    expect(view.result.current.page.error).toBeNull();
    expect(view.result.current.page.loading).toBe(false);
  });
});
