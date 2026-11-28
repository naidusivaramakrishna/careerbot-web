'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getChatSession, getChatSessionHistory, type ChatSessionMessage, type ChatSessionSummary } from '@/modules/b2c/support-chat/doors/chatbotApi';
import { BotBubble, UserBubble } from './renderers/Renderers';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-1';
const LINK = `rounded font-semibold text-[#2557a7] underline underline-offset-2 hover:text-[#1f4e98] ${FOCUS}`;

/** "20 Nov" */
export const historyDate = (value?: string | null): string => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

interface Props {
  onBack: () => void;
  onNewChat: () => void;
  /** The dashboard's history page, for searching and deleting. */
  onFullHistory: () => void;
}

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; sessions: ChatSessionSummary[] };

/**
 * The signed-in person's earlier conversations, inside the chat (wireframe S14). Read-only: opening
 * one shows its messages; "New chat" starts afresh. A conversation the person deleted is only closed
 * by the server, so closed ones are left out.
 */
export default function HistoryPanel({ onBack, onNewChat, onFullHistory }: Props) {
  const [list, setList] = useState<State>({ kind: 'loading' });
  const [opened, setOpened] = useState<{ title: string; messages: ChatSessionMessage[] | null; failed?: boolean } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const liveRef = useRef(true);
  /** Counts opens and closes, so a response that arrives late is ignored. */
  const requestRef = useRef(0);

  const load = useCallback(() => {
    setList({ kind: 'loading' });
    Promise.resolve(getChatSessionHistory(0, 20))
      .then((result) => {
        if (liveRef.current) setList({ kind: 'ready', sessions: result.sessions.filter((s) => s.status !== 'closed') });
      })
      .catch(() => {
        if (liveRef.current) setList({ kind: 'error' });
      });
  }, []);

  useEffect(() => {
    liveRef.current = true;
    load();
    return () => {
      liveRef.current = false;
    };
  }, [load]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [opened?.title]);

  const open = (session: ChatSessionSummary) => {
    const title = session.title || 'Conversation';
    const request = ++requestRef.current;
    const current = () => liveRef.current && request === requestRef.current;
    setOpened({ title, messages: null });
    Promise.resolve(getChatSession(session.session_id))
      .then((detail) => {
        if (current()) setOpened({ title, messages: detail.messages });
      })
      .catch(() => {
        if (current()) setOpened({ title, messages: [], failed: true });
      });
  };

  const closeConversation = () => {
    requestRef.current += 1;
    setOpened(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#f7f9fd]">
      <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3 py-2">
        <button
          type="button"
          onClick={opened ? closeConversation : onBack}
          className={`flex items-center gap-0.5 rounded-md py-1 pr-2 text-xs font-semibold text-[#2557a7] hover:text-[#1f4e98] ${FOCUS}`}
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          Back
        </button>
        <h3 ref={headingRef} tabIndex={-1} className="min-w-0 truncate text-sm font-bold text-gray-900 focus:outline-none">
          {opened ? opened.title : 'Your conversations'}
        </h3>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-3">
        {opened ? (
          <>
            {opened.messages === null && <p role="status" className="text-sm text-gray-500">Loading the conversation...</p>}
            {opened.failed && <p role="alert" className="text-sm text-amber-900">We couldn&apos;t open that conversation.</p>}
            {opened.messages?.map((m) =>
              m.role === 'user' ? <UserBubble key={m.message_id} text={m.content} /> : <BotBubble key={m.message_id} text={m.content} />,
            )}
          </>
        ) : (
          <>
            {list.kind === 'loading' && <p role="status" className="text-sm text-gray-500">Loading your conversations...</p>}
            {list.kind === 'error' && (
              <p role="alert" className="text-sm text-amber-900">
                We couldn&apos;t load your conversations.{' '}
                <button type="button" onClick={load} className={LINK}>Try again</button>
              </p>
            )}
            {list.kind === 'ready' && list.sessions.length === 0 && <p className="text-sm text-gray-600">No earlier conversations yet.</p>}
            {list.kind === 'ready' && list.sessions.length > 0 && (
              <ul className="space-y-2">
                {list.sessions.map((session) => (
                  <li key={session.session_id}>
                    <button
                      type="button"
                      onClick={() => open(session)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-gray-900 shadow-sm hover:border-[#2557a7] hover:bg-[#f5f8ff] ${FOCUS}`}
                    >
                      <span className="min-w-0 flex-1 truncate">{session.title || 'Conversation'}</span>
                      <span className="shrink-0 text-xs font-normal text-gray-500">{historyDate(session.updated_at || session.created_at)}</span>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-gray-200 bg-white px-3 py-2.5 text-center">
        <button type="button" onClick={onNewChat} className={`w-full rounded-xl bg-[#2557a7] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1f4e98] ${FOCUS}`}>
          New chat
        </button>
        <button type="button" onClick={onFullHistory} className={`text-[11px] ${LINK}`}>
          Open the full history page
        </button>
      </div>
    </div>
  );
}
