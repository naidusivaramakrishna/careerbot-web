// @refactor-door AB#3807: delete with the old bridge src/api/chatbotApi.ts in Stage 5
// Split door of b2c/support-chat: only the support chat + ticket API client leaf (chatbotApi.ts), so importers (b2c/dashboard support-history)
// do not load the module index. Same shape as the old bridge src/api/chatbotApi.ts.
export * from '../chatbotApi';
export { default } from '../chatbotApi';
