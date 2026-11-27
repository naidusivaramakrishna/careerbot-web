'use client';
// @refactor-bridge AB#3440: moved to src/modules/b2c/support-chat/components/ChatApp.tsx - delete in Stage 5
export { default, getActionLink, CHAT_SESSIONS_STORAGE_KEY, capSessionsPerOwner, saveSessionToStorage } from '@/modules/b2c/support-chat/components/ChatApp';
export type { Message, ChatSession } from '@/modules/b2c/support-chat/components/ChatApp';
