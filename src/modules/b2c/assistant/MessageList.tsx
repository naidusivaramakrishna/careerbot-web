'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ChatEntry, FeedbackReason, FeedbackValue, TicketRequest, TurnAction, TurnButton } from './types';
import {
  ActionRow,
  BotBubble,
  ButtonRow,
  ErrorState,
  FeatureCarousel,
  Feedback,
  TicketCard,
  Typing,
  UserBubble,
} from './renderers/Renderers';

/** A reply faster than this shows no typing indicator (it would only flicker). */
export const TYPING_DELAY_MS = 400;
/** After this long, say that the reply is slow rather than only animating. */
export const SLOW_REPLY_MS = 8000;

interface Props {
  entries: ChatEntry[];
  pending: boolean;
  error: { message: string } | null;
  onPress: (b: TurnButton) => void;
  onNavigate: (url: string) => void;
  onOpenTicket: (ticket: TicketRequest) => void;
  onRetry: () => void;
  onFeedback: (messageId: string, value: FeedbackValue, reason?: FeedbackReason) => void;
  onSupport: () => void;
  /** "Ask something else" under a sign-in prompt: back to the input, conversation kept. */
  onAskElse: () => void;
  /** Extras for the home screen: above its choices and below them. */
  homeTop?: React.ReactNode;
  homeBottom?: React.ReactNode;
  /** Set once the home extras greet the person by name, in place of the server's general greeting. */
  hideHomeText?: boolean;
  /** Short notes shown on a card, by button id ("1 open ticket"). */
  badges?: Record<string, string>;
  onViewTickets: () => void;
  onMainMenu: () => void;
}

/**
 * The transcript. role="log" + aria-live="polite" announces each COMPLETED reply to a screen reader
 * (a reply is added whole, never streamed token by token). Focus is never moved here: it stays in
 * the input the person is typing in. A new reply is never scrolled past its own beginning.
 */
export default function MessageList({
  entries,
  pending,
  error,
  onPress,
  onNavigate,
  onOpenTicket,
  onRetry,
  onFeedback,
  onSupport,
  onAskElse,
  homeTop,
  homeBottom,
  hideHomeText = false,
  badges,
  onViewTickets,
  onMainMenu,
}: Props) {
  const logRef = useRef<HTMLDivElement>(null);
  const latestReplyRef = useRef<HTMLDivElement>(null);
  const [showTyping, setShowTyping] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!pending) {
      setShowTyping(false);
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setShowTyping(true), TYPING_DELAY_MS);
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_REPLY_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(slowTimer);
    };
  }, [pending]);

  const lastIsReply = entries[entries.length - 1]?.role === 'bot';

  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const bottom = Math.max(0, log.scrollHeight - log.clientHeight);
    const reply = latestReplyRef.current;
    // to the end, unless that would hide the start of the reply that just arrived
    log.scrollTop = lastIsReply && !error && reply ? Math.min(bottom, Math.max(0, reply.offsetTop - 8)) : bottom;
  }, [entries.length, showTyping, error, lastIsReply]);

  const lastBotIndex = entries.reduce((last, e, i) => (e.role === 'bot' ? i : last), -1);
  // once a ticket has been raised, the options that led to it are done with
  const lastTicketIndex = entries.reduce((last, e, i) => (e.role === 'ticket' ? i : last), -1);

  return (
    <div
      ref={logRef}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Conversation with CareerBOT"
      className="relative min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#f7f9fd] px-3 py-4"
    >
      {entries.map((entry, index) => {
        if (entry.role === 'user') return <UserBubble key={entry.key} text={entry.text} />;
        if (entry.role === 'ticket') {
          return (
            <TicketCard
              key={entry.key}
              ticket={entry.ticket}
              live={index === entries.length - 1}
              disabled={pending}
              onViewTickets={onViewTickets}
              onMainMenu={onMainMenu}
            />
          );
        }
        const latest = index === lastBotIndex && lastBotIndex > lastTicketIndex;
        const actions: TurnAction[] = latest ? entry.actions : [];
        const needsSignIn = latest && entry.requiresLogin && actions.some((a) => a.url === '/login');
        return (
          <div key={entry.key} ref={latest ? latestReplyRef : undefined} className="space-y-2">
            {(latest && hideHomeText ? [] : entry.messages).map((m, i) => (
              <React.Fragment key={m.id}>
                <BotBubble text={m.text} source={m.source} showAvatar={i === 0} copyable={m.citations.length > 0} />
                {m.citations.length > 0 && latest && (
                  <Feedback onSend={(value, reason) => onFeedback(m.id, value, reason)} onSupport={onSupport} />
                )}
              </React.Fragment>
            ))}
            {latest && homeTop}
            {latest && entry.features && entry.features.length > 0 && (
              <FeatureCarousel features={entry.features} disabled={pending} onNavigate={onNavigate} />
            )}
            {/* only the latest reply's options are live: the server rejects an older one */}
            {latest && (
              <ActionRow
                actions={actions}
                disabled={pending}
                onNavigate={onNavigate}
                onOpenTicket={onOpenTicket}
                onAskElse={needsSignIn ? onAskElse : undefined}
              />
            )}
            {latest && <ButtonRow buttons={entry.buttons} disabled={pending} onPress={onPress} badges={badges} />}
            {latest && homeBottom}
          </div>
        );
      })}
      {showTyping && <Typing slow={slow} />}
      {error && (
        <ErrorState
          message={error.message}
          onRetry={onRetry}
          onTicket={() => {
            const asked = [...entries].reverse().find((e) => e.role === 'user');
            onOpenTicket({ category: 'general', prefill: asked?.role === 'user' ? asked.text : '' });
          }}
        />
      )}
    </div>
  );
}
