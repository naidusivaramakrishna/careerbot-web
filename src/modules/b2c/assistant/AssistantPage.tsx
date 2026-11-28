'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isUserAuthenticated } from '@/modules/foundation/session/doors/chatbotAuth';
import ChatShell from './ChatShell';
import { HISTORY_PATH } from './AssistantWidget';
import { buildSignInHref } from './ticketHandoff';
import { useAccountReset } from './useAccountReset';

/** The /chatbot page: the same ChatShell as the floating widget, opened full size. */
export default function AssistantPage() {
  const router = useRouter();
  const pathname = usePathname();
  const [generation, setGeneration] = useState(0);
  useAccountReset(true, () => setGeneration((g) => g + 1));
  // Read after mounting: the server render cannot know who is signed in, and must match the first
  // client render.
  const [signedIn, setSignedIn] = useState<boolean>();
  useEffect(() => {
    setSignedIn(isUserAuthenticated());
  }, [generation]);

  return (
    <main className="mx-auto flex h-[100dvh] max-w-3xl flex-col bg-white sm:border-x sm:border-gray-200">
      <ChatShell
        key={generation}
        page={pathname || undefined}
        onNavigate={(url) => router.push(url === '/login' ? buildSignInHref(window.location.pathname + window.location.search) : url)}
        onOpenHistory={signedIn ? () => router.push(HISTORY_PATH) : undefined}
        signedIn={signedIn}
        autoFocusInput
      />
    </main>
  );
}
