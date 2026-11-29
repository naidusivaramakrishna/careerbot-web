// History's "N questions" must count an attempt the same way the Results
// page does. An abandoned/retried child session leaves a ghost section row in
// the parent's section_scores; the result mapper drops it
// (collapseDuplicateSectionScores), but History took careerbot-api's
// aggregate total_marks, which sums every row. When a history record carries
// its section_scores, History now applies the same collapse; when it carries
// only the aggregate (careerbot-api's /mock-test/history today), History caps
// the question total at the largest attempt the app can sit (every
// SECTION_CONFIG category once, 80 today) -- the ghost row is unanswered, so
// only the total is inflated -- and otherwise shows that aggregate unchanged.
// That matches Results for a full four-section attempt; a smaller custom
// attempt is only fully fixed once careerbot-api#897 sends section_scores.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const httpGet = vi.hoisted(() => vi.fn());
vi.mock('@/modules/foundation/http/http', async (orig) => ({
  ...(await orig<typeof import('@/modules/foundation/http/http')>()),
  httpClient: { ...((await orig<typeof import('@/modules/foundation/http/http')>()).httpClient), get: httpGet, post: vi.fn() },
}));

import { getMockTestHistory } from '@/modules/candidate-features/practice/mockTestApi';
import { SECTION_CONFIG } from '@/modules/candidate-features/practice/mockTestConstants';

// The cap the mapper derives: every SECTION_CONFIG category once.
const CAP = Object.values(SECTION_CONFIG).reduce((n, s) => n + s.questions, 0);
// The fixtures below are written for today's sizes (four 20-question sections).
it('fixtures assume four 20-question sections', () => { expect(CAP).toBe(80); });

const row = (section_id: string, section_name: string, correct: number, wrong: number, skipped: number) =>
  ({ section_id, section_name, correct, wrong, skipped, total: correct + wrong + skipped });

const ghostInflated = {
  session_id: 'p1', company_id: 'tcs', company_name: 'TCS NQT',
  // careerbot-api's aggregates, computed over all five rows (ghost included).
  overall_score: 63, overall_marks: 63, total_marks: 100, question_count: 100,
  submitted_at: '2026-11-20T10:00:00Z',
};
const sections = [
  row('arithmetic', 'Arithmetic', 0, 0, 20),
  row('arithmetic', 'Arithmetic', 18, 2, 0),
  row('aptitude', 'Aptitude', 16, 4, 0),
  row('reasoning', 'Reasoning', 15, 5, 0),
  row('technical', 'Technical', 14, 6, 0),
];

describe('getMockTestHistory: the per-attempt count follows the results page section rule', () => {
  beforeEach(() => { httpGet.mockReset(); vi.spyOn(console, 'log').mockImplementation(() => {}); });

  it('counts collapsed section rows when the record carries section_scores (80, not the ghost-inflated 100)', async () => {
    httpGet.mockResolvedValue({ data: { tests: [{ ...ghostInflated, section_scores: sections }] } });
    const [rec] = await getMockTestHistory();
    expect(rec.total).toBe(80);
    expect(rec.score).toBe(63);
    expect(rec.accuracy).toBe(79); // 63/80, not the diluted 63%
    expect(rec.grade).toBe('C');
  });

  it('derives the grade from the collapsed counts, not from a backend grade computed over the ghost row', async () => {
    httpGet.mockResolvedValue({ data: { tests: [{ ...ghostInflated, grade: 'D', section_scores: sections }] } });
    const [rec] = await getMockTestHistory();
    expect(rec.grade).toBe('C');
  });

  it('keeps a backend grade when the record has no section rows and its aggregate is not inflated', async () => {
    httpGet.mockResolvedValue({ data: { tests: [{ ...ghostInflated, overall_score: 78.8, total_marks: 80, question_count: 80, grade: 'D' }] } });
    const [rec] = await getMockTestHistory();
    expect(rec.total).toBe(80);
    expect(rec.grade).toBe('D');
  });

  it('caps a ghost-inflated aggregate at the largest attempt when the record has no section rows (the current /mock-test/history payload)', async () => {
    httpGet.mockResolvedValue({ data: { tests: [ghostInflated, { ...ghostInflated, session_id: 'p2', section_scores: [] }] } });
    const [a, b] = await getMockTestHistory();
    for (const rec of [a, b]) {
      expect(rec.total).toBe(CAP); // what Results shows for this attempt, not the ghost-inflated 100
      expect(rec.score).toBe(63);
      expect(rec.accuracy).toBe(79);
      expect(rec.grade).toBe('C');
    }
  });

  it('ignores a backend grade computed over the ghost-inflated aggregate once the total is capped', async () => {
    httpGet.mockResolvedValue({ data: { tests: [{ ...ghostInflated, grade: 'D' }] } });
    const [rec] = await getMockTestHistory();
    expect(rec.total).toBe(CAP);
    expect(rec.grade).toBe('C');
  });

  it('caps the aggregate when the section rows carry no question counts at all', async () => {
    httpGet.mockResolvedValue({ data: { tests: [{ ...ghostInflated, section_scores: [{ section_id: 'x' }] }] } });
    const [rec] = await getMockTestHistory();
    expect(rec.total).toBe(CAP);
    expect(rec.score).toBe(63);
  });

  it('caps a custom-test aggregate the same way (no company_id)', async () => {
    httpGet.mockResolvedValue({ data: { tests: [{ ...ghostInflated, company_id: null, company_name: null }] } });
    const [rec] = await getMockTestHistory();
    expect(rec.total).toBe(CAP);
    expect(rec.accuracy).toBe(79);
  });

  it('leaves an aggregate at or under the cap unchanged (a smaller custom attempt)', async () => {
    httpGet.mockResolvedValue({ data: { tests: [
      { ...ghostInflated, company_id: null, overall_score: 75, overall_marks: 30, total_marks: 40, question_count: 40 },
      { ...ghostInflated, session_id: 'p2', overall_score: 78.8, total_marks: 80, question_count: 80 },
    ] } });
    const [a, b] = await getMockTestHistory();
    expect([a.total, a.score, a.accuracy, a.grade]).toEqual([40, 30, 75, 'C']);
    expect([b.total, b.score, b.accuracy]).toEqual([80, 63, 79]);
  });

  it('does not cap data that is not the shape a ghost section leaves', async () => {
    httpGet.mockResolvedValue({ data: { tests: [
      // correct count above the cap: the total is never cut below it
      { ...ghostInflated, overall_score: 90, overall_marks: 90, total_marks: 100, question_count: 100 },
      // backend percentage not computed over this total (legacy data)
      { ...ghostInflated, session_id: 'p2', overall_score: 78.8 },
      // only a percentage sent: the 100 is the mapper's placeholder, not a count
      { session_id: 'p3', company_id: 'tcs', overall_score: 63, submitted_at: '2026-11-20T10:00:00Z' },
      // sat before today's section sizes (web #149, 2026-10-02): never re-scaled
      { ...ghostInflated, session_id: 'p4', submitted_at: '2026-09-30T10:00:00Z' },
      // no date at all: cannot tell which section sizes it was sat under
      { ...ghostInflated, session_id: 'p5', submitted_at: undefined },
      // counts but no backend percentage: nothing shows they were summed by careerbot-api
      { ...ghostInflated, session_id: 'p6', overall_score: undefined },
    ] } });
    const [a, b, c, d, e, f] = await getMockTestHistory();
    expect([a.total, a.score, a.accuracy]).toEqual([100, 90, 90]);
    expect([b.total, b.score, b.accuracy]).toEqual([100, 63, 79]);
    expect([c.total, c.score, c.accuracy, c.grade]).toEqual([100, 63, 63, 'D']);
    expect([d.total, d.accuracy]).toEqual([100, 63]);
    expect([e.total, e.accuracy]).toEqual([100, 63]);
    expect([f.total, f.accuracy]).toEqual([100, 63]);
  });

  it('reads a timestamp without a zone as UTC for the section-size cutoff', async () => {
    httpGet.mockResolvedValue({ data: { tests: [
      { ...ghostInflated, submitted_at: '2026-10-01T22:00:00' },
      { ...ghostInflated, session_id: 'p2', submitted_at: '2026-10-02T00:30:00' },
    ] } });
    const [before, after] = await getMockTestHistory();
    expect(before.total).toBe(100);
    expect(after.total).toBe(CAP);
  });

  it('grades from the unrounded accuracy, like the results page (89.5% is a B, not an A)', async () => {
    httpGet.mockResolvedValue({ data: { tests: [
      { ...ghostInflated, section_scores: [row('arithmetic', 'Arithmetic', 90, 10, 0), row('aptitude', 'Aptitude', 89, 11, 0)] },
      { ...ghostInflated, session_id: 'p2', overall_score: 89.5, overall_marks: 71.6, total_marks: 80, question_count: 80 },
    ] } });
    const [a, b] = await getMockTestHistory();
    expect([a.total, a.score, a.accuracy, a.grade]).toEqual([200, 179, 90, 'B']);
    expect([b.accuracy, b.grade]).toEqual([90, 'B']);
  });
});
