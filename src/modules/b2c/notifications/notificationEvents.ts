/**
 * Same-tab sync between the notification views (page list, header dropdown,
 * header badge). Each keeps its own state, so a successful change announces
 * itself and every view re-reads the server.
 */
export const NOTIFICATIONS_CHANGED_EVENT = 'notifications-changed';

export function emitNotificationsChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}
