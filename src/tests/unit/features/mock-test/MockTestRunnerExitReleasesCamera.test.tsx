// Bug report: the camera/mic sometimes stay on after a candidate leaves a
// proctored attempt without submitting (mid-test Exit, or the browser Back
// button, or leaving from a later section's intro screen). All of these
// relied solely on this component unmounting to trigger useAttemptRecorder's
// cleanup effect -- but Next.js's client-side router cache can keep a
// left page mounted for a while, so that unmount is not reliable. The
// camera must now be released explicitly at the point of leaving.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic,reasoning&difficulty=easy&parentSessionId=parent-1'),
}));
const recorderCleanup = vi.hoisted(() => vi.fn());
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null), cleanup: recorderCleanup,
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

describe('mock-test runner: leaving mid-attempt releases the camera explicitly', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('mid-test Exit & Go to Dashboard releases the camera before navigating', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findByText('Question one');

    fireEvent.click(screen.getByRole('button', { name: /^exit test$/i }));
    const dialog = await screen.findByRole('dialog', { name: /exit the test\?/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /exit & go to dashboard/i }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
    expect(recorderCleanup).toHaveBeenCalled();
    // submitTest posts to an endpoint careerbot-api never defines (confirmed
    // against the backend source) and always 404ed; it was removed from this
    // handler rather than left as a no-op call.
    expect(api.submitTest).not.toHaveBeenCalled();
  });

  it('leaving from a later section\'s intro screen releases the still-running camera', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findByText('Question one');
    fireEvent.click(optionInput('Option B: 2'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getAllByRole('button', { name: /submit (section|test)/i })[0]);

    // Section 2's intro screen -- recording has been running since section 1.
    const backBtn = await screen.findByRole('button', { name: /^← back$/i });
    fireEvent.click(backBtn);

    expect(push).toHaveBeenCalledWith('/mock-test');
    expect(recorderCleanup).toHaveBeenCalled();
  });
});
