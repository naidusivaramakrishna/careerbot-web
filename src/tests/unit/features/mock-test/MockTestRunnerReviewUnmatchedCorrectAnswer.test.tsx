// Bug report: on the Technical round's review screen, sometimes the selected
// (wrong) answer showed in red, but the correct answer was never highlighted
// in green anywhere -- leaving the candidate with no idea what the right
// answer actually was. Root cause: resolveOptionText couldn't match the
// backend's correct_answer text against this question's own options array
// (plausible for longer/differently-formatted Technical answers), so
// correctLetter -- deliberately -- ends up empty rather than a wrong guess.
// That's correct for the highlight itself (no option gets wrongly marked),
// but it also silently left the "MODEL ANSWER" panel's own data empty, when
// that slot exists specifically to show a correct answer as plain text.
// Fixed by filling model_answer with the raw, unmatched correct_answer text
// in exactly this case, so there is still something to read.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ search: 'reviewParentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: false, status: 'idle', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null), cleanup: vi.fn(),
  }),
}));

const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null),
  getParentSessionResult: vi.fn(async () => ({
    questions: [
      // The backend's correct_answer text does not match any option verbatim,
      // by letter, or case-insensitively -- resolveOptionText cannot resolve it.
      {
        question_id: 'q1',
        question_text: 'Which design pattern enforces a single instance?',
        options: ['Factory', 'Observer', 'Builder', 'Adapter'],
        user_answer: 'Factory',
        correct_answer: 'The Singleton pattern',
        is_correct: false,
        category: 'technical',
        section_id: 'sec-1',
      },
    ],
  })),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

describe('mock-test review: an unmatched correct_answer still shows as text, even with no option to highlight', { timeout: 60_000 }, () => {
  it('shows the raw correct answer in the MODEL ANSWER panel when no option matched it', async () => {
    render(<MockTestPage />);

    await screen.findByText('Which design pattern enforces a single instance?', {}, { timeout: 20_000 });
    // The MODEL ANSWER panel sits inside the review-mode "Solution" section,
    // which is collapsed by default -- open it first, as the candidate would.
    fireEvent.click(screen.getByRole('button', { name: 'Solution' }));
    expect(screen.getByText('The Singleton pattern')).toBeInTheDocument();
    expect(screen.getByText('✓ MODEL ANSWER')).toBeInTheDocument();
  });
});
