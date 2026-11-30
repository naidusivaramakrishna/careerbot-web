// Bug report: on a large AI-generated section, some questions come back with
// no question_id at all (acknowledged elsewhere in this file's own comments).
// The old fallback used that question's own array position (idx + 1) as a
// bare number for its id. That is NOT guaranteed unique against a DIFFERENT
// question's real question_id elsewhere in the same array -- and every
// answer-tracking path (submitAnswer's payload, savedPicksRef, feedbackByQ)
// is keyed by this id. A collision meant picking an answer for the id-less
// question could get attributed to the colliding real id instead, leaving
// that OTHER question's own answer never actually saved server-side -- it
// showed as "not attempted" in review despite having been answered.
//
// This question set is built so the OLD code's fallback for question A
// (position 0, no question_id) would be the number 1 -- which collides
// exactly with question B's REAL question_id, the string "1", at position 1.
//
// The id-less question's stand-in id is client-only: it identifies nothing on
// the backend, so it is never sent to submitAnswer (a rejected pick would sit
// in failedPicksRef and fail every manual section submit). Its pick stays on
// screen and the section still submits.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';

const nav = vi.hoisted(() => ({ search: 'categories=arithmetic&difficulty=easy&parentSessionId=parent-1' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), warning: vi.fn(), success: vi.fn() }) }));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null),
  }),
}));

const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null),
  // Mirrors the backend: an id it does not know is rejected.
  submitAnswer: vi.fn(async (_s: string, qId: string): Promise<null> => {
    if (qId !== '1') throw Object.assign(new Error('Request failed with status code 404'), { response: { status: 404 } });
    return null;
  }),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [
    // Position 0: NO question_id -- old code's fallback would be idx + 1 = 1.
    { question_id: undefined, question_text: 'Question with no id', options: ['1', '2', '3', '4'] },
    // Position 1: a REAL question_id that is the string "1" -- collides with
    // the OLD fallback above once both are coerced to String(id) for the
    // submitAnswer call and the tracking maps.
    { question_id: '1', question_text: 'Question with real id one', options: ['1', '2', '3', '4'] },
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

describe('mock-test runner: a question missing question_id never collides with a real one', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('never sends the id-less question under the real id "1", nor under its stand-in id, and the section still submits', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await screen.findByText('Question with no id');
    fireEvent.click(optionInput('Option B: 2'));
    // Kept on screen even though it is not sent, and the candidate is told.
    expect(optionInput('Option B: 2')).toBeChecked();
    expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/cannot be saved/), expect.anything());
    // Never sent, so Clear works locally (no "already saved" refusal)...
    fireEvent.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(optionInput('Option B: 2')).not.toBeChecked();
    expect(toast.info).not.toHaveBeenCalledWith(expect.stringMatching(/already saved/i));
    // ...and it can be picked again.
    fireEvent.click(optionInput('Option B: 2'));
    expect(optionInput('Option B: 2')).toBeChecked();
    fireEvent.click(nextBtn());

    await screen.findByText('Question with real id one');
    fireEvent.click(optionInput('Option C: 3'));
    await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
    await act(() => new Promise(r => setTimeout(r, 50))); // any late send for the id-less pick would land by now

    // Exactly one backend save: the real question's, under its own id.
    expect(api.submitAnswer).toHaveBeenCalledTimes(1);
    expect((api.submitAnswer.mock.calls[0] as unknown[])[1]).toBe('1');
    // The id-less question is never sent, under either id.
    for (const call of api.submitAnswer.mock.calls as unknown[][]) {
      expect(String(call[1])).not.toMatch(/^__no_question_id__/);
    }

    // Manual section submit is not blocked by an unsavable pick.
    fireEvent.click(screen.getAllByRole('button', { name: /submit test/i })[0]);
    expect(await screen.findByRole('button', { name: /submit full test/i })).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalledWith(expect.stringMatching(/could not be saved/));
  });
});
