// Bug report: on the literal last question, the Submit button was shown and
// looked fully active even with 0 of N questions answered. Clicking it only
// then revealed, via a toast, that submission was blocked — nothing on
// screen told the candidate that in advance, and the wording elsewhere
// (Review & Submit's "unanswered questions score zero") read as if it
// should have gone through. The button must be disabled, and say how many
// questions are still unanswered, before the candidate ever clicks it.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

const optionInput = (label: string) =>
  screen.getAllByLabelText(label).find(el => el.tagName === 'INPUT') as HTMLInputElement;
const nextBtn = () => screen.getByRole('button', { name: /^next$/i });
// The header also carries an always-rendered Submit button (class-toggled, not
// removed from the DOM, and sharing the same accessible-name pattern once this
// fix labels it with the unanswered count too) — so disambiguate by scoping to
// the bottom-of-question row, found via its sibling "Prev" button, rather than
// querying the whole document for text that both buttons can share.
const bottomRow = () => screen.getByRole('button', { name: /^prev$/i }).parentElement as HTMLElement;
const bottomActionBtn = () => within(bottomRow()).getByRole('button', { name: /unanswered|submit (section|test)/i });

describe('mock-test runner: Submit is disabled and labelled while questions are unanswered', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000; // each Date.now() advances 10s, clearing the per-pick 3s minimum
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('on the last question with nothing answered: Submit is disabled and says how many are unanswered', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await screen.findByText('Question one');
    fireEvent.click(nextBtn()); // skip straight through, answering nothing

    await screen.findByText('Question two'); // the literal last question
    const btn = bottomActionBtn();
    expect(btn).toHaveTextContent('2 unanswered');
    expect(btn).toBeDisabled();

    // Clicking a disabled button fires no handler — the backend validation
    // (and its toast) never even gets a chance to run.
    fireEvent.click(btn);
    expect(api.submitSection).not.toHaveBeenCalled();
  });

  it('answering every question updates the button to the real Submit action, now enabled', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await screen.findByText('Question one');
    fireEvent.click(optionInput('Option A: 1'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
    fireEvent.click(nextBtn());

    await screen.findByText('Question two');
    fireEvent.click(optionInput('Option B: 2'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(2));

    const btn = await within(bottomRow()).findByRole('button', { name: /submit (section|test)/i });
    expect(btn).not.toBeDisabled();
    expect(btn).not.toHaveTextContent('unanswered');
  });
});
