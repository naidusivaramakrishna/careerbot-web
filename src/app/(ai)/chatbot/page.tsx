import ChatApp from './_components/ChatApp';
import AssistantPage from '@/modules/assistant/AssistantPage';
import { ASSISTANT_CORE_ENABLED } from '@/modules/assistant/flags';

export default function ChatbotPage() {
  // The shared assistant core is behind NEXT_PUBLIC_ASSISTANT_CORE (default off): the existing ChatApp
  // stays the default and is the rollback.
  return ASSISTANT_CORE_ENABLED ? <AssistantPage /> : <ChatApp />;
}
