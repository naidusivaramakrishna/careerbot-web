// Bug report: on the Review & Submit screen (all sections completed, final
// test not yet submitted), clicking "Back to Tests" navigated away straight
// to /mock-test with no warning at all, silently abandoning an attempt whose
// full test had never been submitted. It must now confirm first.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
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

describe('mock-test runner: "Back to Tests" on Review & Submit asks before leaving', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  const reachReviewAndSubmit = async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await screen.findAllByLabelText('Option B: 2');
    fireEvent.click(optionInput('Option B: 2'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getAllByRole('button', { name: /submit (section|test)/i })[0]);
    await screen.findByRole('button', { name: /submit full test/i });
  };

  it('shows a confirmation and does not navigate until the leave is confirmed', async () => {
    await reachReviewAndSubmit();
    fireEvent.click(screen.getByRole('button', { name: /back to tests/i }));

    const dialog = await screen.findByRole('dialog', { name: /leave without submitting/i });
    expect(within(dialog).getByText(/not submitted yet/i)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    // Backing out keeps the candidate on Review & Submit.
    fireEvent.click(within(dialog).getByRole('button', { name: /stay on review/i }));
    expect(push).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /submit full test/i })).toBeInTheDocument();
  });

  it('navigates away once the leave is confirmed, releasing the still-active camera first', async () => {
    await reachReviewAndSubmit();
    fireEvent.click(screen.getByRole('button', { name: /back to tests/i }));
    const dialog = await screen.findByRole('dialog', { name: /leave without submitting/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /leave without submitting/i }));
    expect(push).toHaveBeenCalledWith('/mock-test');
    // Recording only stops in finalSubmit (an actual Submit) — leaving here
    // must release the camera explicitly rather than counting on this
    // component unmounting to do it (see bug: Next.js's router cache can
    // keep a left page mounted, so that unmount cleanup is not reliable).
    expect(recorderCleanup).toHaveBeenCalled();
  });
});
