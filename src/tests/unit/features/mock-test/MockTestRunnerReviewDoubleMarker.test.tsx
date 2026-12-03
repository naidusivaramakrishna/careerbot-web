// Bug report: in review mode, some answers showed BOTH a green check and a
// red cross on the same (selected) option. Root cause: the two markers came
// from two independently-derived signals that can disagree for one option —
// `isWrong` trusts the backend's own per-attempt `is_correct` verdict, while
// the old `isCorrect` instead text-matched `correct_answer` against the
// options array and could find a match at the selected option's index even
// when `is_correct` said otherwise (an inconsistent correct_answer string for
// some math question). The fix makes the selected option's own marker trust
// is_correct the same way isWrong already does, so they can never both fire
// for that option — non-selected options still use the text match, to
// highlight the right answer when the candidate picked the wrong one.
import { describe, it, expect, vi } from 'vitest';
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
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getParentSessionResult: vi.fn(async () => ({
    questions: [{
      // The selected option's text ('2') is identical to correct_answer's text
      // ('2'), so the old text-match-based isCorrect found it at the selected
      // option's own index — while is_correct (the backend's real per-attempt
      // verdict) says this attempt was marked wrong.
      question_id: 'q1', question_text: 'Reconcile is_correct and correct_answer',
      options: ['1', '2', '3', '4'], correct_answer: '2', user_answer: '2',
      is_correct: false, category: 'arithmetic', section_id: 'sec-1',
    }],
  })),
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

describe('mock-test runner: review mode never shows both check and cross on one option', { timeout: 60_000 }, () => {
  it('shows only the cross (trusting is_correct) when correct_answer text-matches the selected option but is_correct says wrong', async () => {
    render(<MockTestPage />);
    await screen.findByText('Reconcile is_correct and correct_answer', {}, { timeout: 20_000 });

    const optionRow = (text: string) =>
      document.querySelector(`label[aria-label="${text}"]`) as HTMLElement;
    await waitFor(() => expect(optionRow('Option B: 2')).not.toBeNull());

    const selectedRow = optionRow('Option B: 2');
    expect(within(selectedRow).getByText('✗')).toBeInTheDocument();
    expect(selectedRow.querySelector('svg')).toBeNull(); // no CheckCircle alongside the cross
  });
});
