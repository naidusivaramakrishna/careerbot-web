// VIT trial bugs on the student's My progress page.
//
// AB#3192: the info strip said "Completed: 5 of 5" while the readiness card
// said "Based on 2 of 5 activities". The strip counted progress RECORDS (five
// attempts, all completed, across two activities) and printed them over a
// total of records, which reads as five of the five activities. Both now count
// ACTIVITIES out of the same five.
//
// AB#2870: the header greeted the student by the first word of their name
// only ("Hello, Pranav" for "Pranav Hegde"). The full name is shown.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ProgressRecord } from '@/modules/college/institution/types/institution';
import {
  StudentOverview,
  completedActivityCount,
} from '@/modules/college/institution/progress/_components/overview/StudentOverview';

let progressRows: ProgressRecord[] = [];
let fullName = 'Pranav Hegde';
const idle = { data: null, error: null, isLoading: false, refetch: vi.fn() };
vi.mock('@/modules/college/institution/hooks/useInstitutionResource', () => ({
  useMyStudentProfile: () => ({
    ...idle,
    data: { id: 's1', full_name: fullName, department_id: 'mech' },
  }),
  useStudentProgress: () => ({ ...idle, data: progressRows }),
  useStudentReadiness: () => idle,
  useInstitutionContext: () => idle,
  useMyStanding: () => idle,
  useLeaderboard: () => idle,
  useCohortComparison: () => idle,
}));

const row = (over: Partial<ProgressRecord>): ProgressRecord => ({
  id: Math.random().toString(36).slice(2),
  student_id: 's1',
  activity_type: 'mock_test',
  status: 'completed',
  score: 3,
  max_score: 10,
  activity_ref: null,
  ...over,
});

describe('completedActivityCount (AB#3192)', () => {
  it('counts activities, not attempts: five completed attempts at two activities is 2', () => {
    const rows = [
      row({ activity_type: 'mock_test' }),
      row({ activity_type: 'mock_test' }),
      row({ activity_type: 'mock_test' }),
      row({ activity_type: 'mock_interview' }),
      row({ activity_type: 'mock_interview' }),
    ];
    expect(completedActivityCount(rows)).toBe(2);
  });

  it('an in-progress attempt does not complete its activity', () => {
    expect(
      completedActivityCount([row({ activity_type: 'coding_test', status: 'in_progress' })]),
    ).toBe(0);
  });

  it('a withdrawn (voided) result does not complete its activity', () => {
    expect(
      completedActivityCount([row({ activity_type: 'resume_ats', voided_at: '2026-11-01T00:00:00Z' })]),
    ).toBe(0);
  });

  it('status is compared case-insensitively, as the row list already does', () => {
    expect(completedActivityCount([row({ status: 'Completed' })])).toBe(1);
  });

  it('an activity type this page does not know is not counted, so it never reads "6 of 5"', () => {
    const known = ['mock_test', 'coding_test', 'mock_interview', 'english_assessment', 'resume_ats'] as const;
    const rows = [
      ...known.map((t) => row({ activity_type: t })),
      // A newer API may send a sixth activity before this build knows it.
      row({ activity_type: 'portfolio_review' as unknown as ProgressRecord['activity_type'] }),
    ];
    expect(completedActivityCount(rows)).toBe(5);
  });
});

describe('My progress info strip', () => {
  it('shows completed ACTIVITIES out of the five, never attempts out of attempts', () => {
    progressRows = [
      row({ activity_type: 'mock_test' }),
      row({ activity_type: 'mock_test' }),
      row({ activity_type: 'mock_test' }),
      row({ activity_type: 'mock_interview' }),
      row({ activity_type: 'mock_interview' }),
    ];
    render(<StudentOverview />);
    expect(screen.getByText('Activities completed')).toBeInTheDocument();
    const value = screen.getByTestId('activities-completed');
    expect(value.textContent).toBe('2 of 5');
  });

  it('greets the student by their full name (AB#2870)', () => {
    progressRows = [];
    fullName = 'Pranav Hegde';
    render(<StudentOverview />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hello, Pranav Hegde');
  });

  it('a long unbroken name wraps instead of overflowing the header on a phone', () => {
    progressRows = [];
    fullName = 'Venkatanarasimharajuvaripetaramakrishnaswamy';
    render(<StudentOverview />);
    const greeting = screen.getByTestId('student-greeting');
    expect(greeting.textContent).toBe(`Hello, ${fullName}`);
    expect(greeting.className).toContain('[overflow-wrap:anywhere]');
    fullName = 'Pranav Hegde';
  });
});
