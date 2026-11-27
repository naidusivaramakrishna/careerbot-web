'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { isUserAuthenticated } from '@/modules/foundation/session/doors/chatbotAuth';
import { onAccountChanged } from '@/modules/foundation/session/doors/accountChange';
import ChatShell from './ChatShell';
import { hasResume } from './resume';
import { buildSignInHref } from './ticketHandoff';
import { useAccountReset } from './useAccountReset';
import { useBackGesture } from './useBackGesture';
import { useNudge } from './useNudge';

export const HISTORY_PATH = '/dashboard/support-history';

/**
 * Floating launcher + panel around ChatShell: the widget shown on every page the chatbot is allowed
 * on (ClientLayout already gates that). Full screen on small screens, a 380 x 640 panel otherwise.
 * Closing (the X or Escape) only minimizes: the conversation stays until the person starts a new one
 * or the account changes. Focus returns to the launcher.
 */
export default function AssistantWidget() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // The shell is mounted on first open and then kept, hidden, while minimized.
  const [started, setStarted] = useState(false);
  const [generation, setGeneration] = useState(0);
  const openRef = useRef(false);
  openRef.current = open;
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const nudge = useNudge(pathname, started);
  const backRef = useRef<(() => boolean) | null>(null);

  const checkAccount = useAccountReset(started, () => {
    setGeneration((g) => g + 1);
    // minimized: drop it and start fresh the next time it is opened
    setStarted(openRef.current);
  });

  // Someone who signed in to get an answer gets the chat back, whether or not the page reloaded.
  useEffect(() => {
    let timer = 0;
    const reopen = () => {
      window.clearTimeout(timer);
      // sign-in announces first and stamps the session right after
      timer = window.setTimeout(() => {
        if (!hasResume() || !isUserAuthenticated()) return;
        setStarted(true);
        setOpen(true);
      }, 50);
    };
    reopen();
    const stopListening = onAccountChanged(reopen);
    return () => {
      window.clearTimeout(timer);
      stopListening();
    };
  }, []);

  const openChat = () => {
    nudge.dismiss();
    setStarted(true);
    setOpen(true);
    if (started) void checkAccount();
  };

  const closePanel = useCallback(() => {
    returnFocusRef.current = true;
    setOpen(false);
  }, []);
  const leaveBackStep = useBackGesture(open, backRef, closePanel);
  const minimize = useCallback(() => {
    leaveBackStep();
    closePanel();
  }, [leaveBackStep, closePanel]);

  useEffect(() => {
    if (open) {
      panelRef.current?.querySelector('input')?.focus();
    } else if (returnFocusRef.current) {
      returnFocusRef.current = false;
      launcherRef.current?.focus(); // the launcher exists again only after this render
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') minimize();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, minimize]);

  const navigate = (url: string) => {
    setOpen(false);
    // The server asks a guest to sign in with the in-app path /login: use the app's login trigger,
    // returning to this page afterwards.
    if (url === '/login') router.push(buildSignInHref(window.location.pathname + window.location.search));
    else router.push(url);
  };

  return (
    <>
      {!open && nudge.text && (
        <div
          role="status"
          className="fixed bottom-24 right-5 z-[60] flex max-w-[260px] items-start gap-1 rounded-2xl rounded-br-md border border-gray-200 bg-white p-2 shadow-xl"
        >
          <button
            type="button"
            onClick={openChat}
            className="rounded-lg px-2 py-1 text-left text-sm font-semibold text-gray-900 hover:bg-[#f5f8ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]"
          >
            {nudge.text}
          </button>
          <button
            type="button"
            onClick={nudge.dismiss}
            aria-label="Dismiss"
            className="rounded-md p-1 text-gray-500 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {!open && (
        <button
          ref={launcherRef}
          type="button"
          onClick={openChat}
          aria-label="Open CareerBOT assistant"
          aria-haspopup="dialog"
          className="fixed bottom-5 right-5 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-[#2557a7] text-sm font-bold tracking-wide text-white shadow-[0_12px_30px_rgba(37,87,167,0.35)] transition hover:bg-[#1f4e98] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2557a7]/40"
        >
          <span aria-hidden="true">CB</span>
          {nudge.unread && (
            <span data-testid="nudge-unread" aria-hidden="true" className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-white bg-red-500" />
          )}
        </button>
      )}
      {started && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="CareerBOT assistant"
          hidden={!open}
          className={
            open
              ? `fixed inset-x-0 bottom-0 z-[60] flex h-[100dvh] flex-col overflow-hidden bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:max-h-[calc(100dvh-40px)] sm:rounded-2xl sm:border sm:border-gray-200 ${
                  expanded ? 'sm:h-[calc(100dvh-40px)] sm:w-[560px]' : 'sm:h-[640px] sm:w-[380px]'
                }`
              : 'hidden'
          }
        >
          <ChatShell
            key={generation}
            page={pathname || undefined}
            onNavigate={navigate}
            onMinimize={minimize}
            onOpenHistory={isUserAuthenticated() ? () => navigate(HISTORY_PATH) : undefined}
            backRef={backRef}
            signedIn={isUserAuthenticated()}
            expanded={expanded}
            onToggleExpand={() => setExpanded((value) => !value)}
            autoFocusInput
          />
        </div>
      )}
    </>
  );
}
