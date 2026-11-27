// ai-review Codex cross-check (b0e2e2d8, P1): this PR made the recorder's cleanup() clear the chunks, and
// stop() calls cleanup() once the recording is final, so a second stop() resolves null. When the final
// submit fails and the student presses Retry Submit, finalSubmit used to call stop() again and the
// proctoring video was silently never uploaded. The recorder mock below behaves like the real hook here:
// the first stop() hands the recording over, every later one resolves null.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), warning: vi.fn(), success: vi.fn() }) }));
const recording = vi.hoisted(() => ({ blob: null as Blob | null, stops: 0 }));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: '.webm',
    start: vi.fn(async () => {}), cleanup: vi.fn(),
    stop: vi.fn(async () => (recording.stops++ === 0 ? recording.blob : null)),
  }),
}));
const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null), submitAnswer: vi.fn(async (): Promise<null> => null),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [{ question_id: 'q1', question_text: '1 + 1 = ?', options: ['1', '2', '3', '4'] }]),
  submitSection: vi.fn(async () => {}),
  submitTest: vi.fn(), submitParentSession: vi.fn(async () => {}), uploadSessionVideo: vi.fn(async () => {}),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({ ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api }));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

describe('mock-test runner: Retry Submit still uploads the recording', { timeout: 300_000 }, () => { // full page render
  beforeEach(() => {
    vi.clearAllMocks();
    recording.blob = new Blob([new Uint8Array(32 * 1024)], { type: 'video/webm' }); // above the 16 KB floor
    recording.stops = 0;
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  async function reachFinalSubmit() {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    fireEvent.click((await screen.findAllByLabelText('Option B: 2'))[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /submit test/i })[0]);
    fireEvent.click(await screen.findByRole('button', { name: /submit full test/i }));
  }

  it('a failed submit, then Retry Submit: the recording from the first stop() is uploaded', async () => {
    api.submitParentSession.mockRejectedValueOnce(new Error('Network Error'));
    await reachFinalSubmit();
    fireEvent.click(await screen.findByRole('button', { name: /retry submit/i }));
    await waitFor(() => expect(api.submitParentSession).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.uploadSessionVideo).toHaveBeenCalledTimes(1));
    expect((api.uploadSessionVideo.mock.calls[0] as unknown[])[1]).toBe(recording.blob);
  });

  it('control: a submit that works first time uploads the recording once', async () => {
    await reachFinalSubmit();
    await waitFor(() => expect(api.uploadSessionVideo).toHaveBeenCalledTimes(1));
    expect((api.uploadSessionVideo.mock.calls[0] as unknown[])[1]).toBe(recording.blob);
  });
});
