// Bug report: the My Progress page's per-activity record list showed a score
// but never a completion date, for every activity type (not specific to mock
// tests -- it was simply never implemented). This covers the date-formatting
// logic the fix adds; the JSX wiring (<Caption>{formatRecordDate(...)}</Caption>)
// is a one-line call to it, with no logic of its own left to test separately.
import { describe, it, expect } from 'vitest';
import { formatRecordDate } from '@/app/institution/_components/StudentOverview';

describe('formatRecordDate', () => {
  it('formats an ISO completion date for display', () => {
    expect(formatRecordDate('2026-01-15T10:30:00Z')).toBe('15 Jan 2026');
  });

  it('returns an empty string for a missing date, not "Invalid Date"', () => {
    expect(formatRecordDate(undefined)).toBe('');
  });

  it('returns an empty string for an unparsable date', () => {
    expect(formatRecordDate('not-a-date')).toBe('');
  });
});
