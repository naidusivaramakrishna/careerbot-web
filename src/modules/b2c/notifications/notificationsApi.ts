/**
 * Notifications API
 *
 * Handles real-time notifications via Server-Sent Events (SSE)
 */

import { httpClient } from '@/modules/foundation/http/doors/http';
import { emitNotificationsChanged } from './notificationEvents';

export interface NotificationMetadata {
  [key: string]: string | number | boolean;
}

export interface Notification {
  id: string;
  type: 'job' | 'credit' | 'system' | 'interview' | 'resume' | string;
  category?: string;
  title: string;
  body: string;
  action_url: string;
  metadata: NotificationMetadata;
  timestamp: string;
  read: boolean;
}

export interface NotificationEvent {
  event: 'connected' | 'heartbeat' | 'notification';
  data?: Notification;
  status?: string;
  user_id?: string;
}

/**
 * Connect to the real-time notification stream
 * Returns an EventSource that emits notifications
 */
export function subscribeToNotifications(userId: string, onNotification: (notification: Notification) => void, onError?: (error: Event) => void): EventSource {
  // '/api/v1', not an absolute localhost URL: this matches lib/http.ts, which
  // is what the rest of the app uses. The old fallback pointed at port 8000
  // whatever was actually listening there -- observed live opening an
  // EventSource against an unrelated service and getting 401 on every
  // institution screen. NEXT_PUBLIC_* is inlined at BUILD time, so a wrong
  // fallback cannot be corrected by exporting the variable at runtime.
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || '/api/v1';
  const url = `${baseUrl}/notifications/stream?user_id=${encodeURIComponent(userId)}`;
  const eventSource = new EventSource(url, {
    withCredentials: true,
  });

  eventSource.addEventListener('notification', (event: Event) => {
    try {
      const messageEvent = event as MessageEvent;
      const notification: Notification = JSON.parse(messageEvent.data);
      onNotification(notification);
    } catch (err) {
      console.error('Failed to parse notification:', err);
    }
  });

  eventSource.addEventListener('heartbeat', () => {
    // Keep-alive ping, no action needed
  });

  eventSource.addEventListener('error', (event: Event) => {
    console.error('Notification stream error:', event);
    if (onError) {
      onError(event);
    }
    // EventSource will automatically attempt to reconnect
  });

  return eventSource;
}

/**
 * Mark a notification as read
 */
export async function markNotificationAsRead(notificationId: string): Promise<void> {
  await httpClient.patch(`/notifications/${notificationId}/read`, {});
  emitNotificationsChanged();
}

/**
 * Mark all notifications as read
 */
export async function markAllNotificationsAsRead(): Promise<void> {
  await httpClient.post('/notifications/read-all');
  emitNotificationsChanged();
}

/**
 * Delete a notification
 */
export async function deleteNotification(notificationId: string): Promise<void> {
  await httpClient.delete(`/notifications/${notificationId}`);
  emitNotificationsChanged();
}

/**
 * Delete all notifications
 */
export async function deleteAllNotifications(): Promise<void> {
  await httpClient.delete('/notifications');
  emitNotificationsChanged();
}

/**
 * Get unread notification count
 */
export async function getUnreadNotificationCount(
  options: { skipAuthRedirect?: boolean } = {}
): Promise<{ unread_count: number }> {
  const response = await httpClient.get<{ unread_count: number }>('/notifications/count', {
    headers: {
      ...(options.skipAuthRedirect && { 'X-Skip-Login-Redirect': 'true' }),
    },
  });
  return response.data;
}

/**
 * Notification list response
 */
export interface NotificationListResponse {
  total: number;
  read_count: number;
  unread_count: number;
  items: Notification[];
  pagination: {
    page: number;
    limit: number;
    total_items: number;
    total_pages: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

/**
 * Get paginated list of notifications
 */
export async function getNotifications(
  page: number = 1,
  limit: number = 20,
  options: { skipAuthRedirect?: boolean } = {}
): Promise<NotificationListResponse> {
  const response = await httpClient.get<NotificationListResponse>('/notifications', {
    params: { page, limit },
    headers: {
      ...(options.skipAuthRedirect && { 'X-Skip-Login-Redirect': 'true' }),
    },
  });
  // Normalize: backend may return `_id` (MongoDB) on some notifications instead of `id`
  response.data.items = response.data.items.map((item) => {
    const raw = item as unknown as Record<string, string>;
    return { ...item, id: item.id || raw._id || raw.notification_id };
  });
  return response.data;
}
