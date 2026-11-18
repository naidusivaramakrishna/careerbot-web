// Front door of b2c/support-chat (Stage 3 move P2a-7a, AB#3052; batch 5 AB#3350; AB#3354). The leaf
// helpers, the chatbot's feature icon components (components/FeatureIcons.tsx: 13 SVG React components,
// no directive) and two 'use client' components (AB#3354): components/TicketAttachmentLink.tsx (one ticket
// attachment row: a guest's pre-authorized view_url link, or the credentialed fetch from @/api/chatbotApi)
// and components/ChatbotWidget.tsx (the global floating chatbot; loads ChatApp through next/dynamic, ssr:false).
// Still at their old paths: ChatApp (with ChatApp.css), api/chatbotApi.ts, api/chatbotAuth.ts and the
// support pages - they follow after the http/session work. src/components/chatbot/index.ts has no importer
// (Stage 5 delete candidate).
export * from './chatbotVisibility';
export * from './resolveTopicTarget';
export * from './ticketCategories';
export * from './components/FeatureIcons';
export { default as TicketAttachmentLink } from './components/TicketAttachmentLink';
export type { TicketAttachmentLinkProps } from './components/TicketAttachmentLink';
export { default as ChatbotWidget } from './components/ChatbotWidget';
