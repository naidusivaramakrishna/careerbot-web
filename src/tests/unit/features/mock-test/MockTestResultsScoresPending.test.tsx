// Bug report: a result whose sections carry no questions yet was given
// total_questions 100 by the display fallback, so the results page's
// "still processing" banner could never show for it. The mapper now sets
// scores_pending from the raw section counts, before that fallback, and a
// fully scored attempt (including a genuine 0-correct one) stays not pending.
import { describe, it, expect, vi } from 'vitest';

const httpGet = vi.hoisted(() => vi.fn());
vi.mock('@/modules/foundation/http/http', async (orig) => ({
  ...(await orig<typeof import('@/modules/foundation/http/http')>()),
  httpClient: { ...((await orig<typeof import('@/modules/foundation/http/http')>()).httpClient), get: httpGet },
}));

import { getParentSessionResultFromSubmit } from '@/modules/candidate-features/practice/mockTestApi';

describe('results mapper: total_questions reflects whether any question was scored', () => {
  it('returns 0 when no section has any question data yet (banner condition)', async () => {
    httpGet.mockResolvedValue({
      data: {
        section_scores: [{ section_name: 'Aptitude', section_id: 's1', correct: 0, wrong: 0, skipped: 0, total: 0 }],
        questions: [],
      },
    });
    const result = await getParentSessionResultFromSubmit('parent-1');
    expect(result.scores_pending).toBe(true);
  });

  it('keeps the real question count for a fully scored 0/20 attempt', async () => {
    httpGet.mockResolvedValue({
      data: {
        section_scores: [{ section_name: 'Aptitude', section_id: 's1', correct: 0, wrong: 20, skipped: 0, total: 20 }],
        questions: [],
      },
    });
    const result = await getParentSessionResultFromSubmit('parent-1');
    expect(result.scores_pending).toBe(false);
    expect(result.total_questions).toBe(20);
    expect(result.total_score).toBe(0);
  });
});
