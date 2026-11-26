// @refactor-door AB#3807: delete with the old bridge src/api/chatbotAuth.ts in Stage 5
// Split door of foundation/session: only the chatbot guest/auth gating leaf (chatbotAuth.ts), so importers do not load the session index.
// Same shape as the old bridge src/api/chatbotAuth.ts.
export * from '../chatbotAuth';
export { default } from '../chatbotAuth';
