import { describe, it, expect } from 'vitest';
import type { SupportTicket } from '@/modules/b2c/support-chat/chatbotApi';
import {
  buildTimeline,
  isFromRequester,
  pageWindow,
  statusBucket,
  visibleReplies,
  withinLastDays,
} from '@/modules/b2c/dashboard/components/support-history/ticketView';

const ticket = (overrides: Partial<SupportTicket> = {}): SupportTicket => ({
  ticket_id: 'CB-1',
  subject: 's',
  description: 'd',
  affected_feature: 'resume_parser',
  status: 'open',
  priority: 'normal',
  user_email: 'a@example.com',
  created_at: '2026-11-01T12:00:00Z',
  updated_at: '2026-11-02T12:00:00Z',
  ...overrides,
});

describe('statusBucket', () => {
  it('keeps a known status and files an unrecognised one under open (its badge fallback)', () => {
    expect(statusBucket('in_progress')).toBe('in_progress');
    expect(statusBucket('escalated_to_engineering')).toBe('open');
  });
});

describe('withinLastDays', () => {
  const now = new Date('2026-11-10T12:00:00Z').getTime();
  it('is always true with no range', () => {
    expect(withinLastDays('2020-01-01T00:00:00Z', null, now)).toBe(true);
    expect(withinLastDays(undefined, null, now)).toBe(true);
  });
  it('includes dates inside the range and excludes older ones', () => {
    expect(withinLastDays('2026-11-05T12:00:00Z', 7, now)).toBe(true);
    expect(withinLastDays('2026-11-02T12:00:00Z', 7, now)).toBe(false);
  });
  it('excludes a missing or invalid date when a range is chosen', () => {
    expect(withinLastDays(undefined, 7, now)).toBe(false);
    expect(withinLastDays('not a date', 7, now)).toBe(false);
  });
});

describe('pageWindow', () => {
  it('lists every page when there are few', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('collapses the gaps with an ellipsis around the current page', () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, '…', 20]);
    expect(pageWindow(10, 20)).toEqual([1, '…', 9, 10, 11, '…', 20]);
    expect(pageWindow(20, 20)).toEqual([1, '…', 19, 20]);
  });
  it('does not put an ellipsis where nothing is skipped', () => {
    expect(pageWindow(3, 8)).toEqual([1, 2, 3, 4, '…', 8]);
  });
});

describe('buildTimeline', () => {
  const summary = (t: SupportTicket) => buildTimeline(t).map((s) => `${s.key}:${s.state}`);

  it('open: submitted, then the rest upcoming', () => {
    expect(summary(ticket())).toEqual(['submitted:done', 'working:upcoming', 'resolved:upcoming']);
  });
  it('treats an unrecognised status like open', () => {
    expect(summary(ticket({ status: 'whatever' }))).toEqual(['submitted:done', 'working:upcoming', 'resolved:upcoming']);
  });
  it('in progress: working is current and carries the last update time', () => {
    const steps = buildTimeline(ticket({ status: 'in_progress' }));
    expect(steps.map((s) => s.state)).toEqual(['done', 'current', 'upcoming']);
    expect(steps[1].at).toBe('2026-11-02T12:00:00Z');
  });
  it('waiting on the user says so', () => {
    const steps = buildTimeline(ticket({ status: 'waiting_user' }));
    expect(steps[1].label).toBe('Waiting for your response');
    expect(steps[1].state).toBe('current');
  });
  it('resolved: uses resolved_at only, and gives the skipped working step no invented time', () => {
    const steps = buildTimeline(ticket({ status: 'resolved', resolved_at: '2026-11-03T12:00:00Z' }));
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'current']);
    expect(steps[1].at).toBeNull();
    expect(steps[2].at).toBe('2026-11-03T12:00:00Z');
    expect(buildTimeline(ticket({ status: 'resolved' }))[2].at).toBeUndefined();
  });
  it('closed adds a closed step with closed_at', () => {
    const steps = buildTimeline(ticket({ status: 'closed', resolved_at: '2026-11-03T12:00:00Z', closed_at: '2026-11-04T12:00:00Z' }));
    expect(steps.map((s) => s.key)).toEqual(['submitted', 'working', 'resolved', 'closed']);
    expect(steps[3]).toMatchObject({ state: 'current', at: '2026-11-04T12:00:00Z' });
  });
  it('closed without resolved_at (e.g. closed straight from open as a duplicate) does not claim it was worked on or resolved', () => {
    const steps = buildTimeline(ticket({ status: 'closed', closed_at: '2026-11-04T12:00:00Z' }));
    expect(steps.map((s) => `${s.key}:${s.state}`)).toEqual(['submitted:done', 'closed:current']);
    expect(steps[1].at).toBe('2026-11-04T12:00:00Z');
    expect(summary(ticket({ status: 'closed', resolved_at: null }))).toEqual(['submitted:done', 'closed:current']);
  });
  it('cancelled is just submitted and cancelled', () => {
    expect(summary(ticket({ status: 'cancelled' }))).toEqual(['submitted:done', 'cancelled:current']);
  });
  it('labels updated_at as the last update, not as the time the status changed', () => {
    const waiting = buildTimeline(ticket({ status: 'waiting_user' }))[1];
    expect(waiting).toMatchObject({ at: '2026-11-02T12:00:00Z', note: 'Last update' });
    const cancelled = buildTimeline(ticket({ status: 'cancelled' }))[1];
    expect(cancelled).toMatchObject({ at: '2026-11-02T12:00:00Z', note: 'Last update' });
    expect(buildTimeline(ticket({ status: 'in_progress' }))[1].note).toBe('Last update');
  });
});

describe('visibleReplies / isFromRequester', () => {
  it('returns nothing when the ticket has no replies (list endpoint, older tickets)', () => {
    expect(visibleReplies(ticket())).toEqual([]);
  });
  it('drops internal notes and blank messages, and orders oldest first', () => {
    const replies = visibleReplies(
      ticket({
        replies: [
          { message: 'second', author: 'staff@x.com', created_at: '2026-11-03T12:00:00Z' },
          { message: 'secret note', author: 'staff@x.com', created_at: '2026-11-02T12:00:00Z', internal: true },
          { message: '   ', author: 'staff@x.com', created_at: '2026-11-02T13:00:00Z' },
          { message: 'first', author: 'customer', created_at: '2026-11-02T14:00:00Z' },
        ],
      })
    );
    expect(replies.map((r) => r.message)).toEqual(['first', 'second']);
  });
  it('only the literal customer author is the requester', () => {
    expect(isFromRequester({ message: 'm', author: 'customer' })).toBe(true);
    expect(isFromRequester({ message: 'm', author: 'Customer' })).toBe(true);
    expect(isFromRequester({ message: 'm', author: 'staff@x.com' })).toBe(false);
    expect(isFromRequester({ message: 'm' })).toBe(false);
  });
});
