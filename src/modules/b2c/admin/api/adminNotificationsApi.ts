/**
 * Admin portal notifications (e.g. "a ticket was assigned to you").
 * The backend scopes every call to the signed-in admin; nothing here takes a user id.
 */

import { httpClient } from '@/modules/foundation/http/doors/http';
import logger from '@/modules/foundation/logger/doors/logger';

export interface AdminNotification {
  id: string;
  type: string;
  category?: string | null;
  title: string;
  body: string;
  /** Relative portal route to open, e.g. /admin/dashboard/tickets?ticket=CB-00001 */
  action_url?: string | null;
  metadata: Record<string, string | number | boolean>;
  timestamp: string;
  read: boolean;
}

export interface AdminNotificationList {
  items: AdminNotification[];
  unread_count: number;
  page: number;
  limit: number;
  total_items: number;
  total_pages: number;
}

const BASE = '/admin/api/v1/notifications';

export const listAdminNotifications = async (
  params: { page?: number; limit?: number; unread_only?: boolean } = {}
): Promise<AdminNotificationList> => {
  try {
    const response = await httpClient.get<AdminNotificationList>(BASE, { params });
    return response.data;
  } catch (error) {
    logger.error('Failed to list admin notifications:', error);
    throw error;
  }
};

export const getAdminUnreadCount = async (): Promise<number> => {
  try {
    const response = await httpClient.get<{ unread_count: number }>(`${BASE}/unread-count`);
    return response.data.unread_count;
  } catch (error) {
    logger.error('Failed to get the unread notification count:', error);
    throw error;
  }
};

/** Returns the new unread count */
export const markAdminNotificationRead = async (id: string): Promise<number> => {
  try {
    const response = await httpClient.patch<{ unread_count: number }>(`${BASE}/${encodeURIComponent(id)}/read`);
    return response.data.unread_count;
  } catch (error) {
    logger.error(`Failed to mark notification ${id} as read:`, error);
    throw error;
  }
};

/** Returns the new unread count */
export const markAllAdminNotificationsRead = async (): Promise<number> => {
  try {
    const response = await httpClient.post<{ unread_count: number }>(`${BASE}/read-all`);
    return response.data.unread_count;
  } catch (error) {
    logger.error('Failed to mark all notifications as read:', error);
    throw error;
  }
};
