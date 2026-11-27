// Bug report: the mock test "inconsistently" opens in fullscreen in Edge —
// it works whenever the first generate attempt succeeds directly from the
// Start click, and silently stays windowed whenever a retry was needed.
// Root cause: requestFullscreen() is called unconditionally at the top of
// handleStartSection, but a retry fires it from a setTimeout callback (the
// AI/bare-500 retry), which has no user gesture behind it, so the browser
// rejects the request with nothing telling the candidate why. This test
// does not fake document.fullscreenElement at all (jsdom's real fullscreen
// behaviour: requestFullscreen resolves but fullscreenElement stays null,
// exactly like a rejected-but-swallowed real browser call) -- a fresh
// (non-retry) start reaching section_testing with no fullscreenElement set
// must show a prompt to re-enter it, not fail silently.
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
  submitAnswer: vi.fn(async (): Promise<null> => null),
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

describe('mock-test runner: fullscreen that failed to engage gets a resume prompt, not silence', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    // jsdom's own requestFullscreen either throws or is absent; stub it to
    // resolve (as a real browser's promise-based rejection-then-swallow
    // ultimately looks like from the caller's side: a settled promise, no
    // fullscreenElement) without ever setting document.fullscreenElement —
    // exactly the "silently didn't take" case this bug is about.
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('shows "Enter Fullscreen" when the section starts without fullscreenElement set', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findByText('Question one');

    // document.fullscreenElement is read-only and stays unset in jsdom even
    // after requestFullscreen "resolves" — the same end state a real browser
    // reaches when it silently rejects a gesture-less fullscreen request.
    expect(document.fullscreenElement).toBeFalsy();
    expect(await screen.findByRole('button', { name: /enter fullscreen/i })).toBeInTheDocument();
  });

  it('clicking "Enter Fullscreen" calls requestFullscreen again and dismisses the prompt', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findByText('Question one');
    const calls = vi.mocked(document.documentElement.requestFullscreen).mock.calls.length;

    fireEvent.click(await screen.findByRole('button', { name: /enter fullscreen/i }));
    await waitFor(() => expect(vi.mocked(document.documentElement.requestFullscreen).mock.calls.length).toBe(calls + 1));
    await waitFor(() => expect(screen.queryByRole('button', { name: /enter fullscreen/i })).not.toBeInTheDocument());
  });
});
