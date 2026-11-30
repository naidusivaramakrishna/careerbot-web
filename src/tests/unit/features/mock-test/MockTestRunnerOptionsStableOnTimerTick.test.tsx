// Bug report: the answer options and radio buttons blinked during the exam
// with nobody touching the screen. The countdown re-renders the page every
// second, and the React that Next.js runs in the browser rewrites a controlled
// radio's `name` and `type` attributes each time it updates it. The options are
// memoised, so a timer tick must not update their inputs at all.
//
// These tests run on React 18, which does not rewrite those attributes, so the
// DOM alone cannot show the difference. What can: the props object React keeps
// on the input node, which it replaces every time it updates that node.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=technical&parentSessionId=parent-1'),
}));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null),
  }),
}));

const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null),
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

const reactProps = (node: Element): unknown => {
  const key = Object.keys(node).find(k => k.startsWith('__reactProps'));
  expect(key).toBeDefined();
  return (node as unknown as Record<string, unknown>)[key as string];
};

describe('mock-test runner: the options stay still while the timer runs', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('a timer tick updates none of the option inputs, before and after a pick', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start technical/i }));
    await screen.findAllByLabelText('Option B: 2');
    const inputs = ['Option A: 1', 'Option B: 2', 'Option C: 3', 'Option D: 4'].map(optionInput);

    // How many option inputs React updated across at least one real timer tick.
    const updatedOverOneTick = async () => {
      const clock = () => screen.getByText(/^\d{2}:\d{2}$/).textContent;
      const time = clock();
      const before = inputs.map(reactProps);
      await act(() => new Promise<void>(resolve => setTimeout(resolve, 1_300)));
      expect(clock()).not.toBe(time); // the page did re-render
      return inputs.filter((input, i) => reactProps(input) !== before[i]).length;
    };

    expect(await updatedOverOneTick()).toBe(0);

    // The memoised options still react to a pick, and are still again once the
    // 3s save window (spinner on) has begun.
    fireEvent.click(optionInput('Option B: 2'));
    await waitFor(() => expect(optionInput('Option B: 2').checked).toBe(true));
    expect(await updatedOverOneTick()).toBe(0);
    fireEvent.click(optionInput('Option C: 3'));
    expect(optionInput('Option C: 3').checked).toBe(true);
    expect(optionInput('Option B: 2').checked).toBe(false);
  });
});
