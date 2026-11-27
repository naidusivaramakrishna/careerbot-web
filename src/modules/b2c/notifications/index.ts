// Front door of b2c/notifications (Stage 3 move, AB#3298): the notifications API +
// SSE client, the three notification hooks and the click-route helper. The route
// pages under src/app/(notification)/ stay where they are (route files); the bell lives in the shared
// app-shell header (src/modules/b2c/app-shell/components/Header.tsx since AB#3806).
export * from './notificationRoute';
export * from './notificationsApi';
export * from './useNotificationStream';
export * from './useNotificationsList';
export * from './useUnreadNotificationsCount';
