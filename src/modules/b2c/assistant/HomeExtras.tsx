'use client';

import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getCreditsBalance, type CreditsBalance } from '@/modules/b2c/billing/creditsApi';
import { getDashboardSummary } from '@/modules/b2c/dashboard/doors/dashboardApi';
import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';
import { httpClient } from '@/modules/foundation/http/doors/http';
import { CANCELLABLE_TICKET_STATUSES } from '@/modules/b2c/support-chat/doors/ticketCategories';
import type { Activity } from '@/modules/b2c/dashboard/dashboard.types';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-1';

/** Common guest questions, sent as ordinary messages. Check each still gets an answer when the server's rules change. */
export const POPULAR_QUESTIONS = ['Is it free?', 'ATS score?', 'How do mock interviews work?'];
export const IMPROVE_ATS_QUESTION = 'How can I improve my ATS score?';

/** The guest home's "Popular" chips (wireframe S2). */
export function PopularQuestions({ disabled, onAsk }: { disabled: boolean; onAsk: (question: string) => void }) {
  return (
    <div role="group" aria-label="Popular questions" className="flex items-center gap-2 overflow-x-auto pb-1 pl-9 sm:flex-wrap sm:overflow-visible sm:pb-0">
      <span aria-hidden="true" className="shrink-0 text-xs text-gray-500">Popular:</span>
      {POPULAR_QUESTIONS.map((question) => (
        <button
          key={question}
          type="button"
          disabled={disabled}
          onClick={() => onAsk(question)}
          className={`shrink-0 rounded-full border border-[#2557a7]/30 bg-white px-3 py-1.5 text-left text-xs font-semibold text-[#2557a7] transition hover:border-[#2557a7] hover:bg-[#eef4ff] disabled:opacity-50 ${FOCUS}`}
        >
          {question}
        </button>
      ))}
    </div>
  );
}

const shortDate = (value?: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/** "Pro plan · 42 credits · valid till 5 Dec" */
export const planSummary = (balance: CreditsBalance): string => {
  const name = /plan/i.test(balance.plan_name) ? balance.plan_name : `${balance.plan_name} plan`;
  const till = shortDate(balance.plan_expires_at);
  return [
    name,
    typeof balance.credits_remaining === 'number' ? `${balance.credits_remaining} credits` : null,
    till ? `valid till ${till}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
};

/**
 * How many of the signed-in person's tickets are still open (the note on "Talk to support"). Looked
 * up only while `active` (the signed-in home is on screen); any failure just shows no note.
 */
export function useOpenTickets(active: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active) return;
    let live = true;
    Promise.resolve(
      httpClient.get<{ tickets: Array<{ status: string }> }>('/tickets/list', {
        params: { page: 1, limit: 20 },
        headers: { 'X-Skip-Auth-Redirect': 'true' },
      }),
    )
      .then((response) => {
        const open = response?.data?.tickets?.filter((t) => CANCELLABLE_TICKET_STATUSES.has(t.status)).length;
        if (live) setCount(open || 0);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [active]);
  return count;
}

/** The score of the most recent resume scan, from the activity feed ("ATS Score: 61"). */
export const lastAtsScore = (activity?: Activity[] | null): number | null => {
  const scored = (activity || [])
    .map((a) => ({ at: Date.parse(a.timestamp) || 0, score: a.result_summary?.match(/ATS Score:\s*(\d+(?:\.\d+)?)/i)?.[1] }))
    .filter((a) => a.score !== undefined)
    .sort((a, b) => b.at - a.at);
  return scored.length ? Math.round(Number(scored[0].score)) : null;
};

/**
 * "For you" on the signed-in home (wireframe S3): the last resume score, when there is one. Loaded
 * after the home is on screen; a failure shows nothing. (There is no source yet for "new job matches".)
 */
export function ForYou({ disabled, onAsk }: { disabled: boolean; onAsk: (question: string) => void }) {
  const [score, setScore] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    Promise.resolve(getDashboardSummary({ skipAuthRedirect: true }))
      .then((summary) => {
        if (live) setScore(lastAtsScore(summary?.recent_activity));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (score === null) return null;

  return (
    <div role="group" aria-label="For you" className="flex flex-wrap items-center gap-2 pl-9">
      <span aria-hidden="true" className="text-xs text-gray-500">For you:</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAsk(IMPROVE_ATS_QUESTION)}
        className={`rounded-full border border-[#2557a7]/30 bg-white px-3 py-1.5 text-left text-xs font-semibold text-[#2557a7] transition hover:border-[#2557a7] hover:bg-[#eef4ff] disabled:opacity-50 ${FOCUS}`}
      >
        Improve my ATS score {score}
      </button>
    </div>
  );
}

/**
 * The signed-in home's greeting and plan strip (wireframe S3). Rendered only for signed-in people,
 * so nothing personal is requested for guests. Both lookups start after the home is on screen and
 * each one fails silently on its own.
 */
export function AccountStrip({
  disabled,
  onOpen,
  onGreeted,
}: {
  disabled: boolean;
  onOpen: () => void;
  /** Called once the person is greeted by name here. */
  onGreeted?: () => void;
}) {
  const [firstName, setFirstName] = useState<string | null>(null);
  const [balance, setBalance] = useState<CreditsBalance | null>(null);

  useEffect(() => {
    let live = true;
    Promise.resolve(getProfile({ skipAuthRedirect: true }))
      .then((profile) => {
        const first = profile?.full_name?.trim().split(/\s+/)[0];
        if (live && first) {
          setFirstName(first);
          onGreeted?.();
        }
      })
      .catch(() => undefined);
    Promise.resolve(getCreditsBalance({ skipAuthRedirect: true }))
      .then((result) => {
        if (live && result?.plan_name) setBalance(result);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // looked up once per time the home is shown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!firstName && !balance) return null;

  return (
    <div className="space-y-2 pl-9">
      {firstName && <p className="text-sm font-semibold text-gray-900">Hi {firstName}.</p>}
      {balance && (
        <button
          type="button"
          disabled={disabled}
          onClick={onOpen}
          className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-[#2557a7]/30 bg-[#eef4ff] px-3.5 py-2.5 text-left text-sm font-semibold text-[#1f4e98] transition hover:border-[#2557a7] disabled:opacity-50 ${FOCUS}`}
        >
          <span>{planSummary(balance)}</span>
          <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </button>
      )}
    </div>
  );
}
