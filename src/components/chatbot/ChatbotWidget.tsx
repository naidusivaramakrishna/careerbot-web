'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

import { ASSISTANT_CORE_ENABLED } from '@/modules/assistant/flags';

const ChatApp = dynamic(() => import('@/app/(ai)/chatbot/_components/ChatApp'), {
  ssr: false,
  loading: () => null,
});

// The shared assistant core (server-managed conversation). Off unless the build sets
// NEXT_PUBLIC_ASSISTANT_CORE=true; the existing ChatApp is the default and the rollback.
const AssistantWidget = dynamic(() => import('@/modules/assistant/AssistantWidget'), {
  ssr: false,
  loading: () => null,
});

/**
 * ChatbotWidget - Global floating chatbot available across the entire application
 *
 * Auto-detects:
 * - User authentication state (via isUserAuthenticated in ChatApp)
 * - Query classification (via classifyQuery in ChatApp)
 * - Public vs authenticated capabilities (via backend authorization)
 *
 * ChatApp handles all the logic internally:
 * - Guest users see public/general questions
 * - Authenticated users see full capabilities
 * - Backend enforces authorization on all protected endpoints
 */
export default function ChatbotWidget() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(true);
  }, []);

  if (!isReady) return null;

  return ASSISTANT_CORE_ENABLED ? <AssistantWidget /> : <ChatApp />;
}
