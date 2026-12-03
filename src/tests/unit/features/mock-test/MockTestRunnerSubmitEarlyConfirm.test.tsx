// Review finding (PR #423): once every question is answered, the Next slot
// turns into Submit on EVERY question (intended — see the PR body). But Submit
// had no confirmation, so a candidate stepping back through answered questions
// and clicking where Next used to be would submit the section with one click
// and lose the remaining section time. Submitting from any question other than
// the last now asks first; the last question keeps its one-click Submit.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
}));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null),
  }),
}));

const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null),
  submitAnswer: vi.fn(async (): Promise<null> => null),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [
    { question_id: 'q1', question_text: 'Question one', options: ['1', '2', '3', '4'] },
    { question_id: 'q2', question_text: 'Question two', options: ['1', '2', '3', '4'] },
    { question_id: 'q3', question_text: 'Question three', options: ['1', '2', '3', '4'] },
  ]),
  submitSection: vi.fn(async () => {}),
  submitTest: vi.fn(async () => {}),
  submitParentSession: vi.fn(async () => {}),
  uploadSessionVideo: vi.fn(async () => {}),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

// Generous async timeout: the runner is slow to re-render under CI load, and a
// passing wait returns as soon as its condition holds (ai-review, PR #423 —
// the default 1s wait risked flaking under the same load that pushed
// MockTestRunnerFocusLossOverDialogs past its old timeout).
const wait = { timeout: 10_000 };

const optionInput = (label: string) =>
  screen.getAllByLabelText(label).find(el => el.tagName === 'INPUT') as HTMLInputElement;
const nextBtn = () => screen.getByRole('button', { name: /^next$/i });
const bottomRow = () => screen.getByRole('button', { name: /^prev$/i }).parentElement as HTMLElement;
const bottomSubmit = () => within(bottomRow()).findByRole('button', { name: /submit (section|test)/i });
const confirmDialog = () => screen.queryByRole('dialog', { name: /submit this (section|test)\?/i });
// A single-section custom test: a submitted section lands on Review & Submit.
const sectionWasSubmitted = () => screen.queryByRole('button', { name: /submit full test/i });

const answerAllThenReturnToQ2 = async () => {
  render(<MockTestPage />);
  fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
  await screen.findByText('Question one');
  fireEvent.click(optionInput('Option A: 1'));
  await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
  fireEvent.click(nextBtn());
  await screen.findByText('Question two');
  fireEvent.click(nextBtn()); // skip Q2
  await screen.findByText('Question three');
  fireEvent.click(optionInput('Option C: 3'));
  await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getAllByLabelText('Question 2, not answered')[0]);
  await screen.findByText('Question two');
  fireEvent.click(optionInput('Option B: 2'));
  await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(3));
};

describe('mock-test runner: early Submit (not on the last question) asks for confirmation', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000; // each Date.now() advances 10s, clearing the per-pick 3s minimum
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('clicking Submit on question 2 of 3 opens a confirmation instead of submitting', async () => {
    await answerAllThenReturnToQ2();
    fireEvent.click(await bottomSubmit());

    const dialog = await screen.findByRole('dialog', { name: /submit this (section|test)\?/i });
    expect(within(dialog).getByText(/question 2 of 3/i)).toBeInTheDocument();
    expect(sectionWasSubmitted()).not.toBeInTheDocument();
    // Focus starts on the safe choice, so Enter/Space cannot submit by accident.
    expect(within(dialog).getByRole('button', { name: /keep reviewing/i })).toHaveFocus();

    // Backing out keeps the candidate on the same question, section still live.
    fireEvent.click(within(dialog).getByRole('button', { name: /keep reviewing/i }));
    await waitFor(() => expect(confirmDialog()).not.toBeInTheDocument(), wait);
    expect(screen.getByText('Question two')).toBeInTheDocument();
    expect(sectionWasSubmitted()).not.toBeInTheDocument();

    // Confirming submits.
    fireEvent.click(await bottomSubmit());
    const again = await screen.findByRole('dialog', { name: /submit this (section|test)\?/i });
    fireEvent.click(within(again).getByRole('button', { name: /yes, submit/i }));
    expect(await screen.findByRole('button', { name: /submit full test/i })).toBeInTheDocument();
  });

  it('Escape closes the confirmation without submitting', async () => {
    await answerAllThenReturnToQ2();
    fireEvent.click(await bottomSubmit());
    await screen.findByRole('dialog', { name: /submit this (section|test)\?/i });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(confirmDialog()).not.toBeInTheDocument(), wait);
    expect(sectionWasSubmitted()).not.toBeInTheDocument();
  });

  it('the S shortcut goes through the same confirmation, and no shortcut acts behind it', async () => {
    await answerAllThenReturnToQ2();
    await bottomSubmit();
    fireEvent.keyDown(window, { key: 's' });
    await screen.findByRole('dialog', { name: /submit this (section|test)\?/i });
    expect(sectionWasSubmitted()).not.toBeInTheDocument();

    // S again, and N (Next), while the dialog is open: neither submits nor navigates.
    fireEvent.keyDown(window, { key: 's' });
    fireEvent.keyDown(window, { key: 'n' });
    await act(() => new Promise(r => setTimeout(r, 20)));
    expect(sectionWasSubmitted()).not.toBeInTheDocument();
    expect(screen.getByText('Question two')).toBeInTheDocument();
    expect(confirmDialog()).toBeInTheDocument();
  });

  it('on the literal last question Submit stays one click, as before', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    for (const [i, text] of (['Question one', 'Question two', 'Question three'] as const).entries()) {
      await screen.findByText(text);
      fireEvent.click(optionInput('Option A: 1'));
      await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(i + 1));
      if (i < 2) fireEvent.click(nextBtn());
    }
    fireEvent.click(await bottomSubmit());
    expect(confirmDialog()).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /submit full test/i })).toBeInTheDocument();
  });
});
