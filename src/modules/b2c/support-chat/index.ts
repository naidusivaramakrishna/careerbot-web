// Front door of b2c/support-chat (Stage 3 move P2a-7a, AB#3052; batch 5 AB#3350). Only the leaf
// helpers and the chatbot's feature icon components (components/FeatureIcons.tsx: 13 SVG
// React components, no directive) so far; ChatApp, chatbotApi, TicketAttachmentLink, ChatbotWidget and the
// support pages follow after the http/session work.
export * from './chatbotVisibility';
export * from './resolveTopicTarget';
export * from './ticketCategories';
export * from './components/FeatureIcons';
