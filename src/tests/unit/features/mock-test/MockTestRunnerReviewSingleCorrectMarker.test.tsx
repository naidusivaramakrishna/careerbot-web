// Review finding (PR #423): the double-marker fix made the SELECTED option's
// check trust `is_correct`, while non-selected options still used the
// correct_answer text match. When the two signals disagree the other way —
// is_correct says the pick was right, but correct_answer resolves to a
// different option — both options got a green check. Exactly one option may
// ever carry the "correct" marker.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('reviewParentSession=parent-1'),
}));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null),
  }),
}));

const row = vi.hoisted(() => ({ user_answer: '1', correct_answer: '2', is_correct: true }));

vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getParentSessionResult: vi.fn(async () => ({
    questions: [{
      question_id: 'q1', question_text: 'Single correct marker',
      options: ['1', '2', '3', '4'], ...row, category: 'arithmetic', section_id: 'sec-1',
    }],
  })),
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

const optionRow = (text: string) =>
  document.querySelector(`label[aria-label="${text}"]`) as HTMLElement;
const allRows = () => ['Option A: 1', 'Option B: 2', 'Option C: 3', 'Option D: 4'].map(optionRow);
const checkCount = () => allRows().reduce((n, r) => n + r.querySelectorAll('svg').length, 0);

const renderReview = async () => {
  render(<MockTestPage />);
  await screen.findByText('Single correct marker', {}, { timeout: 20_000 });
  await waitFor(() => expect(optionRow('Option A: 1')).not.toBeNull());
};

describe('mock-test runner: review mode shows at most one correct marker', { timeout: 60_000 }, () => {
  beforeEach(() => { Object.assign(row, { user_answer: '1', correct_answer: '2', is_correct: true }); });

  it('is_correct true but correct_answer points elsewhere: only the selected option is checked', async () => {
    await renderReview();
    expect(checkCount()).toBe(1);
    expect(optionRow('Option A: 1').querySelector('svg')).not.toBeNull();
    expect(optionRow('Option B: 2').querySelector('svg')).toBeNull();
    expect(within(optionRow('Option A: 1')).queryByText('✗')).toBeNull();
  });

  it('a wrong pick still highlights the answer key option (one check, one cross)', async () => {
    Object.assign(row, { is_correct: false });
    await renderReview();
    expect(checkCount()).toBe(1);
    expect(optionRow('Option B: 2').querySelector('svg')).not.toBeNull();
    expect(within(optionRow('Option A: 1')).getByText('✗')).toBeInTheDocument();
  });

  it('a right pick that matches the key shows exactly one check', async () => {
    Object.assign(row, { user_answer: '2', correct_answer: '2', is_correct: true });
    await renderReview();
    expect(checkCount()).toBe(1);
    expect(optionRow('Option B: 2').querySelector('svg')).not.toBeNull();
  });
});
