// UX request: the proctoring recording upload should run silently. No toast
// for "uploading X MB" while the test is scoring, and no "uploaded" toast on
// the results page -- the student started neither action and has nothing to
// do about either. Only a failed save should say anything, and in plain
// language with no byte counts or technical error text.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';
import { VideoTooLargeError } from '@/modules/candidate-features/practice/mockTestApi';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), warning: vi.fn(), success: vi.fn() }) }));

const bigBlob = () => new Blob([new Uint8Array(32 * 1024)], { type: 'video/mp4' });

const recorderState = vi.hoisted(() => ({ stop: vi.fn(async () => bigBlob()) }));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: '.mp4',
    start: vi.fn(async () => {}), stop: recorderState.stop,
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

const optionInput = (label: string) =>
  screen.getAllByLabelText(label).find(el => el.tagName === 'INPUT') as HTMLInputElement;

describe('mock-test runner: proctoring upload stays quiet unless it fails', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  const finishTheOnlySection = async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findAllByLabelText('Option B: 2');
    fireEvent.click(optionInput('Option B: 2'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getAllByRole('button', { name: /submit (section|test)/i })[0]);
    // One section only: this lands on Review & Submit. finalSubmit (where the
    // proctoring upload actually happens) only runs after this final click.
    fireEvent.click(await screen.findByRole('button', { name: /submit full test/i }));
  };

  it('a successful upload shows no "uploading" or "uploaded" toast', async () => {
    await finishTheOnlySection();
    await waitFor(() => expect(api.submitParentSession).toHaveBeenCalled());
    await act(() => new Promise(r => setTimeout(r, 20)));

    const allMessages = [
      ...vi.mocked(toast).mock.calls, ...vi.mocked(toast.info).mock.calls, ...vi.mocked(toast.success).mock.calls,
    ].map(c => String(c[0]));
    expect(allMessages.some(m => /uploading/i.test(m))).toBe(false);
    expect(allMessages.some(m => /uploaded/i.test(m))).toBe(false);
    expect(allMessages.some(m => /\bMB\b/.test(m))).toBe(false);
  });

  it('a failed upload shows one plain message, no technical error text', async () => {
    api.uploadSessionVideo.mockRejectedValueOnce(new Error('Request failed with status code 500: INTERNAL_SERVER_ERROR'));
    await finishTheOnlySection();
    await waitFor(() => expect(api.submitParentSession).toHaveBeenCalled());
    await act(() => new Promise(r => setTimeout(r, 20)));

    expect(toast.warning).toHaveBeenCalledTimes(1);
    const message = String(vi.mocked(toast.warning).mock.calls[0][0]);
    expect(message).not.toMatch(/500|INTERNAL_SERVER_ERROR|status code/i);
    expect(message).toMatch(/couldn't save the proctoring recording/i);
  });

  it('a too-large rejection keeps the plain message and adds the size the backend measured', async () => {
    api.uploadSessionVideo.mockRejectedValueOnce(new VideoTooLargeError('Video is 103.0 MB — the limit is 50 MB.'));
    await finishTheOnlySection();
    await waitFor(() => expect(api.submitParentSession).toHaveBeenCalled());
    await act(() => new Promise(r => setTimeout(r, 20)));

    expect(toast.warning).toHaveBeenCalledTimes(1);
    const message = String(vi.mocked(toast.warning).mock.calls[0][0]);
    expect(message).toMatch(/couldn't save the proctoring recording/i);
    expect(message).toContain('Video is 103.0 MB — the limit is 50 MB.');
  });
});
