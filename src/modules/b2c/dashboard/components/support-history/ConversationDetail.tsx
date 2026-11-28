"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bot, Loader2, MessageSquarePlus, RefreshCw, Trash2, User } from "lucide-react";
import { getChatSession, type ChatSessionDetail, type ChatSessionSummary } from "@/modules/b2c/support-chat/doors/chatbotApi";
import { formatDateTime } from "./ticketView";

const describeError = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

/**
 * Chat answers carry a little markdown (**bold**, [text](link)). Shown as plain text with the bold
 * kept and links reduced to their words, so no stray asterisks or raw link syntax appear and no
 * address from a stored message is ever turned into a clickable link here.
 */
const renderMessageText = (text: string): React.ReactNode[] => {
  const withoutLinks = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  return withoutLinks.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={index}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={index}>{part}</React.Fragment>
    )
  );
};

interface ConversationDetailProps {
  session: ChatSessionSummary;
  onBack: () => void;
  onContinue: (sessionId: string) => void;
  onDelete: (session: ChatSessionSummary) => void;
}

/** One previous conversation, read-only, in the order it happened. */
export default function ConversationDetail({ session, onBack, onContinue, onDelete }: ConversationDetailProps) {
  const [detail, setDetail] = useState<ChatSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isCurrent: () => boolean) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getChatSession(session.session_id);
      if (isCurrent()) setDetail(data);
    } catch (err) {
      if (isCurrent()) setError(describeError(err, "Failed to load this conversation."));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [session.session_id]);

  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const retry = () => {
    void load(() => true);
  };

  const messages = detail?.messages ?? [];
  const closed = session.status === "closed";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-black text-gray-600 transition-colors hover:border-[#2557a7]/40 hover:bg-[#f5f8ff] hover:text-[#2557a7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]/40"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Chat History
        </button>
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="truncate text-base font-bold tracking-[-0.02em] text-gray-950" title={session.title}>
            {session.title}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-black ring-1 ${
                closed ? "bg-gray-100 text-gray-500 ring-gray-200" : "bg-[#eef4ff] text-[#2557a7] ring-[#d9e5f8]"
              }`}
            >
              {closed ? "Closed" : "Active"}
            </span>
            <span>Started {formatDateTime(session.created_at)}</span>
            {session.updated_at && <span>· Last activity {formatDateTime(session.updated_at)}</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!closed && (
            <button
              type="button"
              onClick={() => onContinue(session.session_id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#2f68c0] to-[#2557a7] px-3.5 py-2 text-xs font-black text-white shadow-[0_8px_20px_rgba(37,87,167,0.22)] transition duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2557a7]/30 motion-reduce:transform-none"
            >
              <MessageSquarePlus className="h-4 w-4" />
              Continue conversation
            </button>
          )}
          <button
            type="button"
            aria-label="Remove from history"
            title="Remove from history"
            onClick={() => onDelete(session)}
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading && (
        <div role="status" className="flex min-h-[30vh] items-center justify-center">
          <div className="text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#2557a7]" />
            <p className="mt-3 text-sm font-black text-gray-950">Loading conversation</p>
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-4 text-sm font-semibold text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-black text-red-700 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      )}

      {!loading && !error && messages.length === 0 && (
        <p className="px-6 py-12 text-center text-sm text-gray-500">This conversation has no messages.</p>
      )}

      {!loading && !error && messages.length > 0 && (
        <ol aria-label="Conversation messages" className="max-h-[60vh] space-y-4 overflow-y-auto bg-[#f7f9fd] px-4 py-5 sm:px-6">
          {messages.map((message) => {
            const isUser = message.role === "user";
            return (
              <li key={message.message_id} className={`flex items-end gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}>
                <span
                  aria-hidden
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    isUser ? "bg-gray-200 text-gray-600" : "bg-[#2557a7] text-white"
                  }`}
                >
                  {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </span>
                <div className={`flex max-w-[82%] flex-col ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`whitespace-pre-wrap break-words px-4 py-2.5 text-sm leading-6 ${
                      isUser
                        ? "rounded-2xl rounded-br-md bg-[#2557a7] text-white shadow-sm"
                        : "rounded-2xl rounded-bl-md border border-gray-200 bg-white text-gray-900 shadow-sm"
                    }`}
                  >
                    {renderMessageText(message.content)}
                  </div>
                  <span className="mt-1 px-1 text-[11px] text-gray-400">
                    <span className="sr-only">{isUser ? "You, " : "CareerBot, "}</span>
                    {formatDateTime(message.timestamp)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
