import { describe, it, expect } from 'vitest';
import {
  lastActivityOf,
  matchesFilter,
  matchesQuery,
  RECENT_DAYS,
  sortSessions,
} from '@/modules/b2c/dashboard/components/support-history/historyFilters';

const NOW = new Date('2026-10-20T15:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const at = (iso: string | undefined, created = '2026-01-01T00:00:00Z') => ({ created_at: created, updated_at: iso });

describe('lastActivityOf', () => {
  it('is the update time, else the created time', () => {
    expect(lastActivityOf(at('2026-10-12T00:00:00Z'))).toBe('2026-10-12T00:00:00Z');
    expect(lastActivityOf(at(undefined, '2026-10-10T00:00:00Z'))).toBe('2026-10-10T00:00:00Z');
  });
});

describe('matchesFilter', () => {
  it('"all" matches everything, even an unreadable date', () => {
    expect(matchesFilter(at('not a date'), 'all', NOW)).toBe(true);
  });

  it('"today" is the same calendar day', () => {
    expect(matchesFilter(at(daysAgo(0.01)), 'today', NOW)).toBe(true);
    expect(matchesFilter(at(daysAgo(2)), 'today', NOW)).toBe(false);
  });

  it(`"recent" is the last ${RECENT_DAYS} days and "older" is everything before`, () => {
    expect(matchesFilter(at(daysAgo(1)), 'recent', NOW)).toBe(true);
    expect(matchesFilter(at(daysAgo(RECENT_DAYS)), 'recent', NOW)).toBe(true);
    expect(matchesFilter(at(daysAgo(RECENT_DAYS + 0.5)), 'recent', NOW)).toBe(false);
    expect(matchesFilter(at(daysAgo(RECENT_DAYS + 0.5)), 'older', NOW)).toBe(true);
    expect(matchesFilter(at(daysAgo(1)), 'older', NOW)).toBe(false);
  });

  it('an unreadable date is in none of Today / Recent / Older', () => {
    for (const filter of ['today', 'recent', 'older'] as const) {
      expect(matchesFilter(at('not a date'), filter, NOW)).toBe(false);
    }
  });
});

describe('sortSessions', () => {
  const list = [
    { id: 'mid', ...at(daysAgo(5)) },
    { id: 'new', ...at(daysAgo(1)) },
    { id: 'old', ...at(daysAgo(20)) },
  ];

  it('newest first and oldest first, without reordering the input', () => {
    expect(sortSessions(list, 'newest').map((s) => s.id)).toEqual(['new', 'mid', 'old']);
    expect(sortSessions(list, 'oldest').map((s) => s.id)).toEqual(['old', 'mid', 'new']);
    expect(list.map((s) => s.id)).toEqual(['mid', 'new', 'old']);
  });

  it('keeps equal times in their original order', () => {
    const same = [{ id: 'a', ...at(daysAgo(1)) }, { id: 'b', ...at(daysAgo(1)) }];
    expect(sortSessions(same, 'newest').map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('puts an unreadable date last in either direction', () => {
    const withBad = [{ id: 'bad', ...at('nope') }, { id: 'ok', ...at(daysAgo(1)) }];
    expect(sortSessions(withBad, 'newest').map((s) => s.id)).toEqual(['ok', 'bad']);
    expect(sortSessions(withBad, 'oldest').map((s) => s.id)).toEqual(['ok', 'bad']);
  });
});

describe('matchesQuery', () => {
  const s = { title: 'Reset my password', preview: 'Use the Forgot password link' };
  it('matches the title or the preview, ignoring case and surrounding spaces', () => {
    expect(matchesQuery(s, '  RESET ')).toBe(true);
    expect(matchesQuery(s, 'forgot')).toBe(true);
    expect(matchesQuery(s, 'invoice')).toBe(false);
  });
  it('an empty query matches everything', () => {
    expect(matchesQuery(s, '')).toBe(true);
    expect(matchesQuery(s, '   ')).toBe(true);
  });
});
