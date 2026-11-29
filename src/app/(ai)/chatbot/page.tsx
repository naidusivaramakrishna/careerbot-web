import ChatApp from '@/modules/b2c/support-chat/components/ChatApp';
import AssistantPage from '@/modules/b2c/assistant/doors/AssistantPage';
import { ASSISTANT_CORE_ENABLED } from '@/modules/b2c/assistant/doors/flags';

export default function ChatbotPage() {
  // The shared assistant core is behind NEXT_PUBLIC_ASSISTANT_CORE (default off): the existing ChatApp
  // stays the default and is the rollback.
  return ASSISTANT_CORE_ENABLED ? <AssistantPage /> : <ChatApp />;
}
