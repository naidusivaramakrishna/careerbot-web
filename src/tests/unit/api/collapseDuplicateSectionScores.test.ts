import { describe, expect, it } from 'vitest';
import { collapseDuplicateSectionScores } from '@/modules/candidate-features/practice/mockTestApi';

// ai-review finding on the dedup fix itself: when a key's rows are ALL
// unanswered (correct + wrong === 0 for every one of them), the previous
// "keep the first one seen" rule could just as easily keep a true ghost (0
// minutes, never opened) over a real row where the candidate timed out
// having answered nothing (real minutes spent) -- same "no answers" signal,
// but very different actual attempts. Picking by the most real
// time_taken_minutes instead means the real row wins regardless of which
// one the backend happened to list first.
describe('collapseDuplicateSectionScores: among all-unanswered rows for one key, the one with real time wins', () => {
  it('keeps the real timed-out row over a 0-minute ghost, ghost listed first', () => {
    const rows = [
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 0 }, // ghost
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 25 }, // real, timed out
      { section_name: 'Aptitude', correct: 10, wrong: 10, skipped: 0, time_taken_minutes: 15 },
    ];
    const kept = collapseDuplicateSectionScores(rows);
    expect(kept).toHaveLength(2);
    const arithmetic = kept.find(r => r.section_name === 'Arithmetic');
    expect(arithmetic?.time_taken_minutes).toBe(25);
  });

  it('keeps the real timed-out row over a 0-minute ghost, real listed first', () => {
    const rows = [
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 25 }, // real, timed out
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 0 }, // ghost
    ];
    const kept = collapseDuplicateSectionScores(rows);
    expect(kept).toHaveLength(1);
    expect(kept[0].time_taken_minutes).toBe(25);
  });

  it('a row with real answers is always kept over any unanswered row, regardless of time', () => {
    const rows = [
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 99 }, // unanswered, lots of time
      { section_name: 'Arithmetic', correct: 15, wrong: 5, skipped: 0, time_taken_minutes: 2 }, // the real attempt
    ];
    const kept = collapseDuplicateSectionScores(rows);
    expect(kept).toHaveLength(1);
    expect(kept[0].correct).toBe(15);
  });

  it('two true ghosts (both 0 minutes, same key) collapse to just one', () => {
    const rows = [
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 0 },
      { section_name: 'Arithmetic', correct: 0, wrong: 0, skipped: 20, time_taken_minutes: 0 },
    ];
    const kept = collapseDuplicateSectionScores(rows);
    expect(kept).toHaveLength(1);
  });
});
