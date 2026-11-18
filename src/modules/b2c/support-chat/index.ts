// Front door of b2c/support-chat (Stage 3 move P2a-7a, AB#3052; batch 5 AB#3350; AB#3354). Only the leaf
// helpers and the chatbot's feature icon components (components/FeatureIcons.tsx: 13 SVG React components,
// no directive) are published here. AB#3354 moved two 'use client' components into components/ -
// TicketAttachmentLink.tsx (one ticket attachment row: a guest's pre-authorized view_url link, or the
// credentialed fetch from @/api/chatbotApi) and ChatbotWidget.tsx (the global floating chatbot; loads ChatApp
// through next/dynamic, ssr:false) - but they are NOT re-exported here: an importer of a leaf helper (e.g.
// ClientLayout's isChatbotAllowedOnPage) must not eagerly load chatbotApi/http/auth or the widget, which
// ClientLayout loads lazily by file path. Their users import the leaf file (old path bridge or
// ./components/<File>). Still at their old paths: ChatApp (with ChatApp.css), api/chatbotApi.ts,
// api/chatbotAuth.ts and the support pages - they follow after the http/session work.
// src/components/chatbot/index.ts has no importer (Stage 5 delete candidate).
export * from './chatbotVisibility';
export * from './resolveTopicTarget';
export * from './ticketCategories';
export * from './components/FeatureIcons';
