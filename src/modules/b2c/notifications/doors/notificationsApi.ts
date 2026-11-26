// @refactor-door AB#3825: delete with the old bridge src/api/notificationsApi.ts in Stage 5
// Split door of b2c/notifications (final pass A): only the notifications API leaf (the Header uses its Notification type). Same shape as
// the old bridge.
export * from '../notificationsApi';
