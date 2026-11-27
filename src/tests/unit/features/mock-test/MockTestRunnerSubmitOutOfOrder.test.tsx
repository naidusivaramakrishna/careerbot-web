// Bug report: skip a question, answer every other question, then go back and
// answer the skipped one. The Next/Submit slot stayed on "Next" because it
// decided which action to show purely from position (page.tsx's
// isOnLastQuestion: currentQ === questions.length - 1), not from whether
// every question actually had an answer. A candidate who completed the test
// out of order had to click through every remaining question again just to
// reach the Submit button on the literal last question.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams(nav.search),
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
    { question_id: 'q4', question_text: 'Question four', options: ['1', '2', '3', '4'] },
  ]),
  submitSection: vi.fn(async () => {}),
  submitTest: vi.fn(async () => {}),
  submitParentSession: vi.fn(async () => {}),
  uploadSessionVideo: vi.fn(async () => {}),
  getParentSessionResult: vi.fn(async () => ({
    questions: [
      { question_id: 'q1', question_text: 'Question one', options: ['1', '2', '3', '4'], correct_answer: '2', user_answer: '2', is_correct: true, category: 'arithmetic', section_id: 'sec-1' },
      { question_id: 'q2', question_text: 'Question two', options: ['1', '2', '3', '4'], correct_answer: '2', user_answer: '1', is_correct: false, category: 'arithmetic', section_id: 'sec-1' },
    ],
  })),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

const optionInput = (label: string) =>
  screen.getAllByLabelText(label).find(el => el.tagName === 'INPUT') as HTMLInputElement;
// "Next" only ever renders in the bottom-of-question slot, and only in the
// branch that is NOT taking over as Submit/Next-Section — unlike the header's
// own always-present secondary Submit button, its presence/absence is a real
// conditional render, not a CSS class, so it's the reliable signal here.
const nextBtn = () => screen.getByRole('button', { name: /^next$/i });
const queryNextBtn = () => screen.queryByRole('button', { name: /^next$/i });
const goToQuestion = (n: number, state: 'answered' | 'not answered') =>
  fireEvent.click(screen.getAllByLabelText(`Question ${n}, ${state}`)[0]);

describe('mock-test runner: Submit appears as soon as every question is answered', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.search = 'categories=arithmetic&difficulty=easy&parentSessionId=parent-1';
    let now = 1_000_000; // each Date.now() advances 10s, clearing the per-pick 3s minimum
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('shows Submit on a skipped-then-answered question without walking to the literal last question', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    // Q1: answer it, then move on.
    await screen.findByText('Question one');
    fireEvent.click(optionInput('Option B: 2'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
    fireEvent.click(nextBtn());

    // Q2: skip it — leave on "Next", not "Submit".
    await screen.findByText('Question two');
    expect(queryNextBtn()).toBeInTheDocument();
    fireEvent.click(nextBtn());

    // Q3: answer it, then move on.
    await screen.findByText('Question three');
    fireEvent.click(optionInput('Option C: 3'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(2));
    fireEvent.click(nextBtn());

    // Q4 (the literal last question): answer it too. Q2 is still the only
    // gap, so this is the pre-existing "last question" case, not the bug.
    await screen.findByText('Question four');
    fireEvent.click(optionInput('Option D: 4'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(3));

    // Jump back to the skipped Q2 — NOT the last question by position.
    goToQuestion(2, 'not answered');
    await screen.findByText('Question two');
    expect(queryNextBtn()).toBeInTheDocument(); // still unanswered: Next stands

    // Answer it. Every question is now answered, even though we're sitting
    // on question 2 of 4 — Submit must take over the Next slot right here,
    // with no further navigation needed.
    fireEvent.click(optionInput('Option A: 1'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(4));
    await waitFor(() => expect(queryNextBtn()).not.toBeInTheDocument());
    expect(screen.getAllByRole('button', { name: /submit (section|test)/i }).length).toBeGreaterThan(0);
  });

  it('review mode is unaffected: it still gates the next-section action on position, not on answers', async () => {
    nav.search = 'reviewParentSession=parent-1';
    render(<MockTestPage />);
    await screen.findByText('Question one', {}, { timeout: 20_000 });
    // Both reviewed questions already have an answer, but we're on question 1
    // of 2 — the bottom-of-question slot must still read "Next", not have
    // jumped straight to the review-closing action, just because every
    // question in this (completed) attempt already has an answer.
    expect(queryNextBtn()).toBeInTheDocument();
  });
});
