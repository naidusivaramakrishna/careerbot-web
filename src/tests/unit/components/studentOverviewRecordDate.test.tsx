// Bug report: the My Progress page's per-activity record list showed a score
// but never a date, for every activity type (not specific to mock tests -- it
// was simply never implemented). The date shown is the record's created date
// (created_at), not a completion date. This covers the date-formatting
// logic the fix adds, and (below) the rendered row, which labels the date
// "Created date".
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ProgressRecord } from '@/modules/college/institution/types/institution';
import {
  StudentOverview,
  formatRecordDate,
  formatRecordDateLabel,
} from '@/modules/college/institution/progress/_components/overview/StudentOverview';

// Only the data hooks are stubbed; StudentOverview itself renders for real.
let progressRows: ProgressRecord[] = [];
const idle = { data: null, error: null, isLoading: false, refetch: vi.fn() };
vi.mock('@/modules/college/institution/hooks/useInstitutionResource', () => ({
  useMyStudentProfile: () => ({ ...idle, data: { id: 's1', full_name: 'Test Student' } }),
  useStudentProgress: () => ({ ...idle, data: progressRows }),
  useStudentReadiness: () => idle,
  useInstitutionContext: () => idle,
  useMyStanding: () => idle,
  useLeaderboard: () => idle,
  useCohortComparison: () => idle,
}));

describe('formatRecordDate', () => {
  it('formats an ISO created date (created_at) for display', () => {
    expect(formatRecordDate('2026-01-15T10:30:00Z')).toBe('15 Jan 2026');
  });

  it('returns an empty string for a missing date, not "Invalid Date"', () => {
    expect(formatRecordDate(undefined)).toBe('');
  });

  it('returns an empty string for an unparsable date', () => {
    expect(formatRecordDate('not-a-date')).toBe('');
  });
});

// Owner decision (2026-11-12): the date is created_at, so the row labels it
// "Created date"; a bare date read as the completion date (ai-review P2).
const row = (over: Partial<ProgressRecord>): ProgressRecord => ({
  id: 'r1', student_id: 's1', activity_type: 'mock_test', status: 'in_progress',
  score: 3, max_score: 10, activity_ref: null, ...over,
});

describe('My Progress record row: the date is labelled "Created date"', () => {
  it('labels the created_at date "Created date", not a bare (completion-looking) date', () => {
    progressRows = [row({ created_at: '2026-01-15T10:30:00Z' })];
    render(<StudentOverview />);
    expect(screen.getByText('Created date: 15 Jan 2026')).toBeInTheDocument();
  });

  it('control: no usable created_at -> no date and no dangling label', () => {
    progressRows = [row({ created_at: undefined }), row({ id: 'r2', created_at: 'not-a-date' })];
    render(<StudentOverview />);
    expect(screen.queryByText(/Created date/)).toBeNull();
  });

  it('formatRecordDateLabel is empty when there is no usable date', () => {
    expect(formatRecordDateLabel(undefined)).toBe('');
    expect(formatRecordDateLabel('not-a-date')).toBe('');
  });
});
