// Front door of b2c/support-chat (Stage 3 move P2a-7a, AB#3052; batch 5 AB#3350; AB#3354). Only the leaf
// helpers and the chatbot's feature icon components (components/FeatureIcons.tsx: 13 SVG React components,
// no directive) are published here. AB#3354 moved two 'use client' components into components/ -
// TicketAttachmentLink.tsx (one ticket attachment row: a guest's pre-authorized view_url link, or the
// credentialed fetch from ../chatbotApi since AB#3807) and ChatbotWidget.tsx (the global floating chatbot; loads ChatApp
// through next/dynamic, ssr:false) - but they are NOT re-exported here: an importer of a leaf helper (e.g.
// ClientLayout's isChatbotAllowedOnPage) must not eagerly load chatbotApi/http/auth or the widget, which
// ClientLayout loads lazily by file path. Their users import the leaf file (old path bridge or
// ./components/<File>). AB#3440 moved the chatbot UI (components/ChatApp.tsx with its ChatApp.css) and the
// support chat/ticket API client (chatbotApi.ts) here as well; they are NOT re-exported here either, for the
// same reason (legacy importers keep the old-path bridges; since AB#3807 the module's own files import chatbotApi relatively and
// b2c/dashboard support-history imports it through the one-leaf door doors/chatbotApi.ts). Status: moved, not finished (old-path imports inside moved
// files remain, e.g. components/ChatApp.tsx -> @/lib/accountChange, @/lib/ticketCategories; chatbotApi.ts -> @/lib/http, @/api/authApi;
// AB#3807 rewired the chatbotApi / chatbotAuth / userApi imports to the leaf and split doors and repointed their test mocks).
// Follow-up AB#3444 rewrites them and the test mocks, then adds this module to scripts/boundaries/finished-modules.json.
// api/chatbotAuth.ts belongs to foundation/session (architecture/CAREERBOT_FOLDER_STRUCTURE_AND_ROADMAP_2026-11-01.txt:298
// and :1261) and the support pages are route files; they stay at their old paths.
// src/components/chatbot/index.ts has no importer (Stage 5 delete candidate).
export * from './chatbotVisibility';
export * from './resolveTopicTarget';
export * from './ticketCategories';
export * from './components/FeatureIcons';
