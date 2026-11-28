'use client';

import React, { useState } from 'react';
import { Check, ChevronRight, Copy, ThumbsDown, ThumbsUp } from 'lucide-react';
import type {
  FeatureCard,
  FeedbackReason,
  FeedbackValue,
  TicketConfirmation,
  TicketRequest,
  TurnAction,
  TurnButton,
} from '../types';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-1';

/** The assistant's small round mark. */
export function BotAvatar({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2557a7] text-[10px] font-bold tracking-wide text-white ${className}`}
    >
      CB
    </span>
  );
}

/** The person's own message. */
export function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-line break-words rounded-2xl rounded-br-md bg-[#2557a7] px-3.5 py-2 text-sm leading-relaxed text-white shadow-sm">
        {text}
      </p>
    </div>
  );
}

/** Copies an answer's text. Says "Copied" only once the clipboard has actually taken it. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => setCopied(true))
      .catch(() => undefined);
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Answer copied' : 'Copy answer'}
      className={`flex items-center gap-1 rounded-md px-1 py-0.5 text-[11px] text-gray-500 hover:bg-[#eef4ff] hover:text-[#2557a7] ${FOCUS}`}
    >
      {copied ? <Check aria-hidden="true" className="h-3 w-3" /> : <Copy aria-hidden="true" className="h-3 w-3" />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

/**
 * One of the assistant's messages, with its source line when it came from a reviewed help topic.
 * Plain text: nothing the server sends is ever rendered as HTML.
 */
export function BotBubble({
  text,
  source,
  showAvatar = true,
  copyable = false,
}: {
  text: string;
  source?: string | null;
  showAvatar?: boolean;
  copyable?: boolean;
}) {
  return (
    <div className="flex items-start gap-2">
      {showAvatar ? <BotAvatar /> : <span aria-hidden="true" className="w-7 shrink-0" />}
      <div className="min-w-0 max-w-[85%]">
        <p className="whitespace-pre-line break-words rounded-2xl rounded-tl-md border border-gray-200 bg-white px-3.5 py-2 text-sm leading-relaxed text-gray-900 shadow-sm">
          {text}
        </p>
        {(source || copyable) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 px-1">
            {source && <p className="text-[11px] text-gray-500">Source: {source}</p>}
            {copyable && <CopyButton text={text} />}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * What the server offered in its latest reply, each one a real button: the home screen's main choices
 * as full-width cards, everything else as suggested-reply chips (scrolling sideways on small screens).
 */
export function ButtonRow({
  buttons,
  disabled,
  onPress,
  badges,
}: {
  buttons: TurnButton[];
  disabled: boolean;
  onPress: (b: TurnButton) => void;
  badges?: Record<string, string>;
}) {
  if (buttons.length === 0) return null;
  const cards = buttons.filter((b) => b.style === 'card');
  const primary = buttons.filter((b) => b.style === 'primary');
  const chips = buttons.filter((b) => b.style !== 'card' && b.style !== 'primary');
  // the server's order decides whether the solid button comes before the chips or after them
  const primaryFirst = buttons[0].style === 'primary';
  const primaryRow = primary.length > 0 && (
    <div className="flex flex-wrap gap-2">
      {primary.map((b) => (
        <button
          key={b.id}
          type="button"
          disabled={disabled}
          onClick={() => onPress(b)}
          className={`rounded-xl bg-[#2557a7] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1f4e98] disabled:opacity-50 ${FOCUS}`}
        >
          {b.label}
        </button>
      ))}
    </div>
  );
  return (
    <div role="group" aria-label="Suggested replies" className="space-y-2 pl-9">
      {primaryFirst && primaryRow}
      {cards.length > 0 && (
        <div className="flex flex-col gap-2">
          {cards.map((b) => (
            <button
              key={b.id}
              type="button"
              disabled={disabled}
              onClick={() => onPress(b)}
              className={`group flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-gray-900 shadow-sm transition hover:border-[#2557a7] hover:bg-[#f5f8ff] disabled:opacity-50 ${FOCUS}`}
            >
              <span className="min-w-0 flex-1">{b.label}</span>
              {badges?.[b.id] && (
                <span className="shrink-0 rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#1f4e98]">{badges[b.id]}</span>
              )}
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-[#2557a7] motion-reduce:transform-none" />
            </button>
          ))}
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {chips.map((b) => (
            <button
              key={b.id}
              type="button"
              disabled={disabled}
              onClick={() => onPress(b)}
              className={`shrink-0 rounded-full border border-[#2557a7]/30 bg-white px-3 py-1.5 text-left text-xs font-semibold text-[#2557a7] transition hover:border-[#2557a7] hover:bg-[#eef4ff] disabled:opacity-50 ${FOCUS}`}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
      {!primaryFirst && primaryRow}
    </div>
  );
}

/** The features carousel: swipeable cards, each one line, "Try it" and (for guests) "Sign up free". */
export function FeatureCarousel({
  features,
  disabled,
  onNavigate,
}: {
  features: FeatureCard[];
  disabled: boolean;
  onNavigate: (url: string) => void;
}) {
  return (
    <ul aria-label="CareerBOT features" className="flex snap-x gap-2 overflow-x-auto pb-2 pl-9">
      {features.map((f) => (
        <li key={f.id} className="flex w-56 shrink-0 snap-start flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          <h4 className="text-sm font-bold text-gray-900">{f.title}</h4>
          <p className="text-xs leading-relaxed text-gray-700">{f.text}</p>
          {f.source && <p className="text-[11px] text-gray-500">Source: {f.source}</p>}
          <div className="mt-auto flex flex-wrap gap-2">
            {f.actions.map((a, i) => (
              <button
                key={a.id}
                type="button"
                disabled={disabled}
                aria-label={`${a.label}: ${f.title}`}
                onClick={() => a.url && onNavigate(a.url)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50 ${FOCUS} ${
                  i === 0 ? 'bg-[#2557a7] text-white hover:bg-[#1f4e98]' : 'border border-[#2557a7]/30 text-[#2557a7] hover:bg-[#eef4ff]'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A server ticket action as the form takes it. */
export const ticketRequest = (a: TurnAction): TicketRequest => ({
  category: a.category || 'general',
  prefill: a.prefill || '',
  ...(a.topic ? { topic: a.topic } : {}),
  ...(a.last_answer ? { lastAnswer: a.last_answer } : {}),
});

/** What the answer lets the person do next: go to a page, or open the ticket form. */
export function ActionRow({
  actions,
  disabled,
  onNavigate,
  onOpenTicket,
  onAskElse,
}: {
  actions: TurnAction[];
  disabled: boolean;
  onNavigate: (url: string) => void;
  onOpenTicket: (ticket: TicketRequest) => void;
  /** Offered beside a sign-in action: carry on without signing in. */
  onAskElse?: () => void;
}) {
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pl-9">
      {actions.map((a) => {
        const isTicket = a.type === 'ticket_form';
        const label = a.label || (isTicket ? 'Open the ticket form' : 'Open');
        return (
          <button
            key={a.id}
            type="button"
            disabled={disabled}
            onClick={() => {
              if (isTicket) onOpenTicket(ticketRequest(a));
              else if (a.url) onNavigate(a.url);
            }}
            className={`rounded-xl bg-[#2557a7] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1f4e98] disabled:opacity-50 ${FOCUS}`}
          >
            {label}
          </button>
        );
      })}
      {onAskElse && (
        <button
          type="button"
          onClick={onAskElse}
          className={`rounded-full border border-[#2557a7]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#2557a7] transition hover:border-[#2557a7] hover:bg-[#eef4ff] ${FOCUS}`}
        >
          Ask something else
        </button>
      )}
    </div>
  );
}

const REASONS: Array<{ value: FeedbackReason; label: string }> = [
  { value: 'did_not_answer', label: "Didn't answer my question" },
  { value: 'wrong_info', label: 'Wrong info' },
  { value: 'too_long', label: 'Too long' },
  { value: 'other', label: 'Something else' },
];

/**
 * Thumbs on an answer that came from the help docs; after a thumbs-down, a reason chip and then the
 * way to a person.
 */
export function Feedback({
  onSend,
  onSupport,
}: {
  onSend: (value: FeedbackValue, reason?: FeedbackReason) => void;
  onSupport: () => void;
}) {
  const [stage, setStage] = useState<'ask' | 'reason' | 'up' | 'down'>('ask');

  if (stage === 'up' || stage === 'down') {
    return (
      <div className="flex flex-wrap items-center gap-2 pl-9 text-xs text-gray-500">
        <p>Thanks for the feedback.</p>
        {stage === 'down' && (
          <button type="button" onClick={onSupport} className={`rounded font-semibold text-[#2557a7] underline underline-offset-2 hover:text-[#1f4e98] ${FOCUS}`}>
            Talk to support
          </button>
        )}
      </div>
    );
  }
  if (stage === 'reason') {
    return (
      <div role="group" aria-label="What was wrong?" className="flex flex-wrap items-center gap-2 pl-9">
        <span className="w-full text-xs text-gray-500">Thanks for telling me. What was wrong?</span>
        {REASONS.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => {
              onSend('down', r.value);
              setStage('down');
            }}
            className={`rounded-full border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:border-[#2557a7] hover:text-[#2557a7] ${FOCUS}`}
          >
            {r.label}
          </button>
        ))}
        <button type="button" onClick={onSupport} className={`rounded font-semibold text-[#2557a7] underline underline-offset-2 hover:text-[#1f4e98] ${FOCUS}`}>
          Talk to support
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1 pl-9 text-xs text-gray-500">
      <span>Was this helpful?</span>
      <button
        type="button"
        aria-label="Yes, this was helpful"
        onClick={() => {
          onSend('up');
          setStage('up');
        }}
        className={`rounded-md p-1.5 hover:bg-[#eef4ff] hover:text-[#2557a7] ${FOCUS}`}
      >
        <ThumbsUp aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="No, this was not helpful"
        onClick={() => setStage('reason')}
        className={`rounded-md p-1.5 hover:bg-[#eef4ff] hover:text-[#2557a7] ${FOCUS}`}
      >
        <ThumbsDown aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** "Ticket created", with only what the server confirmed, and where to go next. */
export function TicketCard({
  ticket,
  live,
  disabled,
  onViewTickets,
  onMainMenu,
}: {
  ticket: TicketConfirmation;
  /** Only the latest card offers next steps. */
  live: boolean;
  disabled: boolean;
  onViewTickets: () => void;
  onMainMenu: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <BotAvatar />
        <div className="min-w-0 max-w-[85%] space-y-1 rounded-2xl rounded-tl-md border border-[#2557a7]/30 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm">
          <p className="font-bold">Ticket #{ticket.number} created</p>
          <p className="text-xs text-gray-600">{ticket.topic} · Normal priority</p>
          <p className="text-xs text-gray-600">
            We reply by email.{ticket.responseTime ? ` Expected response: ${ticket.responseTime}.` : ''}
          </p>
          {ticket.attachmentFailed && <p className="text-xs text-amber-800">The screenshot could not be attached.</p>}
        </div>
      </div>
      {live && (
        <div className="flex flex-wrap gap-2 pl-9">
          {ticket.signedIn && (
            <button type="button" onClick={onViewTickets} className={`rounded-xl bg-[#2557a7] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1f4e98] ${FOCUS}`}>
              View my tickets
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={onMainMenu}
            className={`rounded-full border border-[#2557a7]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#2557a7] hover:border-[#2557a7] hover:bg-[#eef4ff] disabled:opacity-50 ${FOCUS}`}
          >
            Main menu
          </button>
        </div>
      )}
    </div>
  );
}

/** A failed turn: what happened in plain words, and what to do about it. Never a raw error. */
export function ErrorState({ message, onRetry, onTicket }: { message: string; onRetry: () => void; onTicket: () => void }) {
  return (
    <div role="alert" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p>{message}</p>
      <div className="flex gap-2">
        <button type="button" onClick={onRetry} className={`rounded-lg bg-[#2557a7] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1f4e98] ${FOCUS}`}>
          Try again
        </button>
        <button
          type="button"
          onClick={onTicket}
          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          Raise a ticket
        </button>
      </div>
    </div>
  );
}

/** Typing indicator while a turn is in flight (announced politely, not per dot). */
export function Typing({ slow = false }: { slow?: boolean }) {
  return (
    <div className="flex items-start gap-2" role="status" aria-label="CareerBOT is typing">
      <BotAvatar />
      <span className="flex gap-1 rounded-2xl rounded-tl-md border border-gray-200 bg-white px-3.5 py-3 shadow-sm" aria-hidden="true">
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 motion-reduce:animate-none" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:120ms] motion-reduce:animate-none" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:240ms] motion-reduce:animate-none" />
      </span>
      {slow && <p className="self-center text-xs text-gray-500">This is taking longer than usual.</p>}
    </div>
  );
}
