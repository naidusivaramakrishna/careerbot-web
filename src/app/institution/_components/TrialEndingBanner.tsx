'use client';

import React from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/modules/foundation/utils/cn';
import { TRIAL_ENDING_URGENT_DAYS, trialEndingBanner } from '@/modules/college/institution/lib/institutionMessages';

/**
 * The trial-ending bar (T13).
 *
 * Shown to the placement officer while the college is still on its free trial
 * and writable, from the morning of the 7-day email. Same shape as the
 * read-only bar (PausedBanner): a persistent, non-blocking strip, not a modal
 * -- nothing has failed yet. Calm amber for most of the week, a stronger red
 * strip from the 1-day email on (TRIAL_ENDING_URGENT_DAYS; see
 * institutionMessages for why the thresholds are one above the email days).
 *
 * Never shown together with the read-only bar: once the trial has ended the
 * read-only bar (TRIAL_ENDED) explains the state instead.
 */
export function TrialEndingBanner({ daysLeft }: { daysLeft: number }) {
  const copy = trialEndingBanner(daysLeft);
  const urgent = daysLeft <= TRIAL_ENDING_URGENT_DAYS;

  return (
    <div
      role="status"
      aria-live="polite"
      data-urgent={urgent ? 'true' : 'false'}
      className={cn(
        'flex items-start gap-2.5 border-b px-4 py-2.5 lg:px-6',
        urgent ? 'border-red-300 bg-red-50' : 'border-amber-200 bg-amber-50',
      )}
    >
      <Clock
        className={cn('mt-px h-4 w-4 shrink-0', urgent ? 'text-red-700' : 'text-amber-700')}
        aria-hidden
      />
      <div className="min-w-0">
        <p
          className={cn(
            'text-[13px] font-semibold leading-5',
            urgent ? 'text-red-900' : 'text-amber-900',
          )}
        >
          {copy.title}
        </p>
        <p className={cn('text-[12px] leading-4', urgent ? 'text-red-800' : 'text-amber-800')}>
          {copy.body}
        </p>
      </div>
    </div>
  );
}
