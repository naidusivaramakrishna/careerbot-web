// Bug report: after selecting an answer, the options became temporarily
// unresponsive, then became selectable again on their own after a delay.
// Root cause: the option inputs were disabled while answerSubmitting was
// true, and that flag covered the backend's enforced 3-second-minimum
// wait PER QUESTION plus the network round trip -- not just the request
// itself. A candidate who answered quickly got locked out of changing
// their pick for that whole window, for no reason visible to them.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  // Never resolves on its own in this test: the pick is still "saving" (inside
  // the 3s minimum wait, which this test does NOT fast-forward) when the
  // second option is clicked, which is exactly the window the bug lived in.
  submitAnswer: vi.fn(() => new Promise(() => {})),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [
    { question_id: 'q1', question_text: 'Question one', options: ['1', '2', '3', '4'] },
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

describe('mock-test runner: options stay clickable while a pick is saving', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('a different option is still selectable immediately after picking one, before its save completes', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findAllByLabelText('Option B: 2');

    fireEvent.click(optionInput('Option B: 2'));
    // The pick is now in its 3s-minimum-wait + in-flight window (submitAnswer
    // never resolves in this test), which is exactly where the bug blocked input.
    await waitFor(() => expect(optionInput('Option B: 2').checked).toBe(true));

    expect(optionInput('Option C: 3')).not.toBeDisabled();
    fireEvent.click(optionInput('Option C: 3'));
    expect(optionInput('Option C: 3').checked).toBe(true);
    expect(optionInput('Option B: 2').checked).toBe(false);
  });
});
