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
// b2c/dashboard support-history imports it through the one-leaf door doors/chatbotApi.ts). Status: FINISHED (AB#3846, final rewire pass B):
// AB#3807 rewired the chatbotApi / chatbotAuth / userApi imports, AB#3825 the http, logger, auth and ticketCategories imports, and AB#3846
// ChatApp's accountChange import (foundation/session/doors/accountChange) to leaves and split doors, with their test mocks; the module has
// no legacy import left and is listed in scripts/boundaries/finished-modules.json.
// api/chatbotAuth.ts belongs to foundation/session (architecture/CAREERBOT_FOLDER_STRUCTURE_AND_ROADMAP_2026-11-01.txt:298
// and :1261) and the support pages are route files; they stay at their old paths.
// src/components/chatbot/index.ts has no importer (Stage 5 delete candidate).
export * from './chatbotVisibility';
export * from './resolveTopicTarget';
export * from './ticketCategories';
export * from './components/FeatureIcons';
