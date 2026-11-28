'use client';

import React, { useEffect, useRef, useState } from 'react';
import { History, Maximize2, Minimize2, Minus, SendHorizontal, SquarePen, X } from 'lucide-react';
import { isUserAuthenticated } from '@/modules/foundation/session/doors/chatbotAuth';
import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';
import HistoryPanel from './HistoryPanel';
import { AccountStrip, ForYou, PopularQuestions, useOpenTickets } from './HomeExtras';
import MessageList from './MessageList';
import TicketPanel from './TicketPanel';
import { postFeedback } from './api';
import { saveResume, takeResume, type ResumeLine } from './resume';
import { buildTicketHref } from './ticketHandoff';
import { ticketRequest } from './renderers/Renderers';
import { useConversation } from './useConversation';
import type { FeedbackReason, FeedbackValue, TicketRequest } from './types';

export interface ChatShellProps {
  /** Where the chat is (for the server's context only). */
  page?: string;
  onNavigate: (url: string) => void;
  /** Set to handle ticket requests outside the chat; by default the form opens inside it. */
  onOpenTicket?: (ticket: TicketRequest) => void;
  /** Present when the shell lives in a floating panel. Minimizing keeps the conversation. */
  onMinimize?: () => void;
  /** Present for signed-in people: shows the History button; this opens the full history page. */
  onOpenHistory?: () => void;
  /** Filled with "go back one step" (form or history -> chat); false when already at the chat. */
  backRef?: React.MutableRefObject<(() => boolean) | null>;
  /** Decides the home extras only (plan strip or popular questions). The server still decides access. */
  signedIn?: boolean;
  /** Present when the panel can be made larger on a wide screen. */
  onToggleExpand?: () => void;
  expanded?: boolean;
  autoFocusInput?: boolean;
  className?: string;
}

const MAX_INPUT_CHARS = 2000;
/** Sent as an ordinary message: the server's rules decide what each person gets (ticket or sign-in). */
export const SUPPORT_REQUEST = 'Talk to support';

export const TICKETS_PATH = '/dashboard/support-history?tab=tickets';
const SIGN_IN_PATH = '/login';

const HEADER_BUTTON =
  'flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

const firstName = (): Promise<string | null> =>
  Promise.resolve(getProfile({ skipAuthRedirect: true }))
    .then((profile) => profile?.full_name?.trim().split(/\s+/)[0] || null)
    .catch(() => null);

/**
 * The one chat UI for the widget and the /chatbot page. It renders what the server returns and sends
 * back text or the id of an offered button; it holds no business rules (what a guest may ask, what a
 * ticket needs) -- the server enforces those.
 */
export default function ChatShell({
  page,
  onNavigate,
  onOpenTicket,
  onMinimize,
  onOpenHistory,
  backRef,
  signedIn,
  onToggleExpand,
  expanded = false,
  autoFocusInput,
  className = '',
}: ChatShellProps) {
  const conversation = useConversation(page);
  const { open, retry } = conversation;
  const [input, setInput] = useState('');
  const [ticket, setTicket] = useState<TicketRequest | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [greeted, setGreeted] = useState(false);
  const openedTicketRef = useRef<string | null>(null);
  const openedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (openedRef.current) return; // StrictMode runs effects twice in development
    openedRef.current = true;
    // a question that was waiting for a sign-in is only ever handed to a signed-in person
    const resume = isUserAuthenticated() ? takeResume() : null;
    if (!resume) void open(null);
    else void firstName().then((name) => open(resume, name ? `Thanks, ${name}.` : null));
  }, [open]);

  // Offline: send the saved message again as soon as the connection returns (same request id).
  const offline = conversation.error?.kind === 'offline';
  useEffect(() => {
    if (!offline) return;
    const resend = () => void retry();
    window.addEventListener('online', resend);
    return () => window.removeEventListener('online', resend);
  }, [offline, retry]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || conversation.pending) return;
    setInput('');
    void conversation.sendText(text);
  };

  const sendFeedback = (messageId: string, value: FeedbackValue, reason?: FeedbackReason) => {
    const sessionId = conversation.sessionId();
    if (!sessionId) return;
    // a thumbs-up must never break the chat, whatever happens to the request
    postFeedback({ session_id: sessionId, message_id: messageId, value, ...(reason ? { reason } : {}) }).catch(() => undefined);
  };

  const askForSupport = () => {
    setShowHistory(false);
    if (!conversation.pending) void conversation.sendText(SUPPORT_REQUEST);
  };

  // Home is the reply that offers the main choices.
  const latest = conversation.entries[conversation.entries.length - 1];
  const homeButtons =
    latest?.role === 'bot' && latest.buttons.some((b) => b.style === 'card' && (b.id === 'support' || b.id === 'account'))
      ? latest.buttons
      : null;
  useEffect(() => {
    if (!homeButtons) setGreeted(false);
  }, [homeButtons]);
  const openTickets = useOpenTickets(Boolean(homeButtons && signedIn));
  const badges = openTickets > 0 ? { support: `${openTickets} open ticket${openTickets === 1 ? '' : 's'}` } : undefined;

  /** Keeps what a guest was doing, so the chat can carry on after they sign in. */
  const keepForSignIn = (question: string) => {
    if (isUserAuthenticated()) return;
    const transcript: ResumeLine[] = conversation.entries.flatMap((entry): ResumeLine[] => {
      if (entry.role === 'user') return [{ role: 'user', text: entry.text }];
      if (entry.role === 'bot') return entry.messages.map((m) => ({ role: 'bot', text: m.text }));
      return [];
    });
    saveResume({ question, transcript });
  };

  const navigate = (url: string) => {
    if (url === SIGN_IN_PATH && latest?.role === 'bot' && latest.requiresLogin) {
      const asked = [...conversation.entries].reverse().find((e) => e.role === 'user');
      if (asked?.role === 'user') keepForSignIn(asked.text);
    }
    onNavigate(url);
  };

  const openTicket = (request: TicketRequest) => {
    setShowHistory(false);
    if (onOpenTicket) onOpenTicket(request);
    else setTicket(request);
  };

  // "Talk to support" and "Still broken?" open the form straight away: once, for the newest reply.
  useEffect(() => {
    if (latest?.role !== 'bot' || openedTicketRef.current === latest.key) return;
    const action = latest.actions.find((a) => a.type === 'ticket_form' && a.open);
    if (!action) return;
    openedTicketRef.current = latest.key;
    openTicket(ticketRequest(action));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => {
      if (ticket) setTicket(null);
      else if (showHistory) setShowHistory(false);
      else return false;
      return true;
    };
    return () => {
      backRef.current = null;
    };
  }, [backRef, ticket, showHistory]);

  const startNewChat = () => {
    setShowHistory(false);
    setTicket(null);
    setGreeted(false);
    void conversation.startOver();
  };

  const openAccount = () => {
    const account = homeButtons?.find((b) => b.id === 'account');
    if (account) void conversation.press(account.id, account.label);
    else void conversation.sendText('What is my plan?');
  };

  return (
    <section aria-label="CareerBOT assistant" className={`flex h-full min-h-0 flex-col bg-white ${className}`}>
      <header className="flex shrink-0 items-center justify-between gap-2 bg-[#2557a7] px-3.5 py-2.5 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold tracking-wide text-[#2557a7]">
            CB
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold leading-tight">CareerBOT</h2>
            <p className="truncate text-[11px] text-white/80">Automated assistant</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {onOpenHistory && (
            <button
              type="button"
              onClick={() => {
                setTicket(null);
                setShowHistory(true);
              }}
              className={HEADER_BUTTON}
              aria-label="Your conversations"
              title="Your conversations"
            >
              <History aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={startNewChat}
            className={HEADER_BUTTON}
            aria-label="Start a new conversation"
            title="New chat"
          >
            <SquarePen aria-hidden="true" className="h-4 w-4" />
          </button>
          {onToggleExpand && (
            // wide screens only: on a phone the chat already fills the screen
            <span className="hidden sm:block">
              <button
                type="button"
                onClick={onToggleExpand}
                className={HEADER_BUTTON}
                aria-label={expanded ? 'Shrink chat' : 'Expand chat'}
                title={expanded ? 'Shrink chat' : 'Expand chat'}
              >
                {expanded ? <Minimize2 aria-hidden="true" className="h-4 w-4" /> : <Maximize2 aria-hidden="true" className="h-4 w-4" />}
              </button>
            </span>
          )}
          {onMinimize && (
            <>
              <button type="button" onClick={onMinimize} className={HEADER_BUTTON} aria-label="Minimize chat" title="Minimize">
                <Minus aria-hidden="true" className="h-4 w-4" />
              </button>
              {/* closing also keeps the conversation: only "New chat" throws it away */}
              <button type="button" onClick={onMinimize} className={HEADER_BUTTON} aria-label="Close chat" title="Close (your chat is kept)">
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {ticket && (
        <TicketPanel
          category={ticket.category}
          prefill={ticket.prefill}
          topicHint={ticket.topic}
          lastAnswer={ticket.lastAnswer}
          onBack={() => setTicket(null)}
          onCreated={(confirmation) => {
            conversation.addTicket(confirmation);
            setTicket(null);
          }}
          onSignIn={() => {
            keepForSignIn(SUPPORT_REQUEST);
            onNavigate(SIGN_IN_PATH);
          }}
          onFullPage={(isSignedIn, description) => onNavigate(buildTicketHref(isSignedIn, description))}
        />
      )}

      {showHistory && !ticket && onOpenHistory && (
        <HistoryPanel onBack={() => setShowHistory(false)} onNewChat={startNewChat} onFullHistory={onOpenHistory} />
      )}

      {/* hidden, not removed, while the form or history is open: the conversation keeps its state */}
      <div className={ticket || showHistory ? 'hidden' : 'contents'}>
      <MessageList
        entries={conversation.entries}
        pending={conversation.pending}
        error={conversation.error}
        onPress={(b) => void conversation.press(b.id, b.label)}
        onNavigate={navigate}
        onOpenTicket={openTicket}
        badges={badges}
        onViewTickets={() => onNavigate(TICKETS_PATH)}
        onMainMenu={() => void conversation.sendText('Main menu')}
        onRetry={() => void conversation.retry()}
        onFeedback={sendFeedback}
        onSupport={askForSupport}
        onAskElse={() => inputRef.current?.focus()}
        homeTop={
          homeButtons && signedIn ? (
            <AccountStrip disabled={conversation.pending} onOpen={openAccount} onGreeted={() => setGreeted(true)} />
          ) : null
        }
        hideHomeText={Boolean(homeButtons && signedIn && greeted)}
        homeBottom={
          !homeButtons || signedIn === undefined ? null : signedIn ? (
            <ForYou disabled={conversation.pending} onAsk={(question) => void conversation.sendText(question)} />
          ) : (
            <PopularQuestions disabled={conversation.pending} onAsk={(question) => void conversation.sendText(question)} />
          )
        }
      />

      <form onSubmit={submit} className="shrink-0 border-t border-gray-200 bg-white px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={MAX_INPUT_CHARS}
            placeholder="Ask anything..."
            aria-label="Type your question"
            autoFocus={autoFocusInput}
            // 16px on small screens so phones do not zoom into the field
            className="h-10 min-w-0 flex-1 rounded-full border border-gray-300 bg-white px-4 text-base text-gray-900 placeholder:text-gray-500 focus:border-[#2557a7] focus:outline-none focus:ring-2 focus:ring-[#2557a7]/30 sm:text-sm"
          />
          <button
            type="submit"
            disabled={!input.trim() || conversation.pending}
            aria-label="Send"
            title="Send"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2557a7] text-white transition hover:bg-[#1f4e98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <SendHorizontal aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 text-center text-[11px] text-gray-500">
          <span>Answers come from CareerBOT help docs.</span>
          <button
            type="button"
            onClick={askForSupport}
            disabled={conversation.pending}
            className="rounded font-semibold text-[#2557a7] underline underline-offset-2 hover:text-[#1f4e98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] disabled:opacity-50"
          >
            Get support
          </button>
        </p>
      </form>
      </div>
    </section>
  );
}
