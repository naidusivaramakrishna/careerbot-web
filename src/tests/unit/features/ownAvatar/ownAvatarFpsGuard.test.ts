/**
 * Own 2D avatar slow-phone check (public/avatar/own2d/lipsync.js createFpsGuard).
 * The player drops from 30 to 20 fps when the slowest 5% of drawn frames take more than 55 ms.
 * Idle frames (15 fps, 66 ms ON PURPOSE) must not count, but frames drawn in the 20 fps mode MUST count,
 * or one short stall would keep the avatar at 20 fps for the rest of the interview.
 */
import { describe, it, expect } from 'vitest';
import path from 'path';
import { createRequire } from 'module';

const DIR = path.resolve(__dirname, '../../../../../public/avatar/own2d');
const { createFpsGuard, createMouthFilter } = createRequire(import.meta.url)(path.join(DIR, 'lipsync.js'));
const FPS30 = 1000 / 30, FPS20 = 1000 / 20, IDLE15 = 1000 / 15;
const feed = (g: { record: (dt: number, frameMs: number) => void }, n: number, dt: number, frameMs: number) => {
  for (let i = 0; i < n; i++) g.record(dt, frameMs);
};

describe('createFpsGuard', () => {
  it('reports 0 until it has enough samples', () => {
    const g = createFpsGuard();
    feed(g, 29, 70, FPS30);
    expect(g.p95()).toBe(0);
    feed(g, 1, 70, FPS30);
    expect(g.p95()).toBe(70);
  });

  it('idle 15 fps frames do not make a fast phone look slow', () => {
    const g = createFpsGuard();
    feed(g, 100, FPS30, FPS30);
    feed(g, 200, IDLE15, IDLE15);
    expect(g.p95()).toBeLessThanOrEqual(55);
    expect(g.count).toBe(100);
  });

  it('a short stall does not keep the avatar at 20 fps for good: 20 fps frames refresh the reading', () => {
    const g = createFpsGuard();
    feed(g, 150, 70, FPS30);              // a slow spell at 30 fps -> slow-phone mode
    expect(g.p95()).toBeGreaterThan(55);
    feed(g, 150, FPS20, FPS20);           // now drawing smoothly at 20 fps
    expect(g.p95()).toBeLessThanOrEqual(55); // -> the player may go back to 30 fps
  });

  it('a phone that is really slow stays slow', () => {
    const g = createFpsGuard();
    feed(g, 150, 70, FPS20);
    expect(g.p95()).toBeGreaterThan(55);
  });

  it('ignores bad numbers', () => {
    const g = createFpsGuard();
    g.record(Number.NaN, FPS30); g.record(Infinity, FPS30); g.record(-5, FPS30); g.record(40, Number.NaN);
    expect(g.count).toBe(0);
  });
});

// the player calls update() about once a second while it is drawing
type Guard = { update: (t: number) => number; record: (dt: number, f: number) => void; p95: () => number; dwellMs: number; slow: boolean };
function runUntil(g: Guard, from: number, to: number): number {
  let last = 30;
  for (let t = from; t <= to; t += 1000) last = g.update(t);
  return last;
}

describe('createFpsGuard.update: 30 or 20 fps with a settling time', () => {
  it('a fast phone stays at 30 fps', () => {
    const g = createFpsGuard();
    feed(g, 150, FPS30, FPS30);
    expect(g.update(0)).toBe(30);
  });

  it('a slow spell drops to 20 fps and stays there for the 60 s dwell, then tries 30 again', () => {
    const g = createFpsGuard();
    feed(g, 150, 70, FPS30);
    expect(g.update(0)).toBe(20);
    feed(g, 150, FPS20, FPS20);                  // smooth at 20 fps: still no flip back inside the dwell
    expect(runUntil(g, 1000, 59000)).toBe(20);
    expect(g.update(60000)).toBe(30);            // dwell over: retry 30 fps with a fresh reading
    expect(g.p95()).toBe(0);
  });

  it('a borderline phone does not flip every few seconds: each relapse doubles the dwell (max 5 min)', () => {
    const g = createFpsGuard();
    let t = 0;
    const dwells: number[] = [];
    for (let i = 0; i < 5; i++) {
      feed(g, 30, 70, FPS30);                    // slow again as soon as it tries 30 fps
      expect(g.update(t)).toBe(20);
      dwells.push(g.dwellMs);
      const end = t + g.dwellMs;
      expect(runUntil(g, t + 1000, end - 1000)).toBe(20);
      expect(g.update(end)).toBe(30);
      t = end + 1000;
    }
    expect(dwells).toEqual([60000, 120000, 240000, 300000, 300000]);
  });

  it('after 5 good minutes at 30 fps the dwell is back to 60 s', () => {
    const g = createFpsGuard();
    feed(g, 30, 70, FPS30);
    expect(g.update(0)).toBe(20);
    expect(runUntil(g, 1000, 60000)).toBe(30);   // back to 30, next dwell would be 120 s
    expect(g.dwellMs).toBe(120000);
    feed(g, 150, FPS30, FPS30);
    expect(runUntil(g, 61000, 360000)).toBe(30);
    expect(g.dwellMs).toBe(60000);
  });

  it('hidden time does not use up the dwell (tab hidden 2 minutes, then back)', () => {
    const g = createFpsGuard();
    feed(g, 150, 70, FPS30);
    expect(g.update(0)).toBe(20);
    expect(runUntil(g, 1000, 10000)).toBe(20);   // 10 s on screen
    expect(g.update(130000)).toBe(20);           // came back after 2 min hidden: counts as 2 s only
    expect(runUntil(g, 131000, 176000)).toBe(20);// 10 + 2 + 46 = 58 s on screen: still settling
    expect(runUntil(g, 177000, 178000)).toBe(30);// 60 s on screen reached
  });

  it('ignores a bad clock value', () => {
    const g = createFpsGuard();
    feed(g, 150, 70, FPS30);
    expect(g.update(Number.NaN)).toBe(30);
    expect(g.slow).toBe(false);
  });
});

// The player's real pairing: each gap is drawn at the CURRENT target and labelled record(dt, previousTarget, currentTarget).
function playerDraws(g: { record: (dt: number, prev: number, cur: number) => void }, targets: number[], prev0: number) {
  let prev = prev0;
  for (const cur of targets) { g.record(cur, prev, cur); prev = cur; }
  return prev;
}

describe('createFpsGuard with the player pairing (ai-review P2 27 Nov 2026)', () => {
  it('blinks during a quiet spell on a fast phone never trip slow-phone mode', () => {
    const g = createFpsGuard();
    let prev = playerDraws(g, Array(150).fill(FPS30), FPS30);           // she was talking at a smooth 30 fps
    let wall = 0, wentSlow = false;
    for (let blink = 0; blink < 20; blink++) {                         // 20 blinks while the student thinks
      prev = playerDraws(g, [...Array(7).fill(FPS30), ...Array(45).fill(IDLE15)], prev);
      wall += 7 * FPS30 + 45 * IDLE15;
      if (g.update(wall) === 20) wentSlow = true;
    }
    expect(g.p95()).toBeLessThanOrEqual(55);
    expect(wentSlow).toBe(false);
  });

  it('a busy->idle or idle->busy gap is skipped, a 30<->20 fps gap still counts', () => {
    const g = createFpsGuard();
    g.record(IDLE15, FPS30, IDLE15);
    g.record(IDLE15, IDLE15, FPS30);
    expect(g.count).toBe(0);
    g.record(FPS20, FPS30, FPS20);
    g.record(FPS30, FPS20, FPS30);
    expect(g.count).toBe(2);
  });
});

describe('createMouthFilter (lip steadiness)', () => {
  const S = 1 / 12;
  it('a target under half a picture is closed', () => {
    const f = createMouthFilter();
    expect(f.step(0.4 * S, FPS30, false)).toBe(0);
  });
  it('opens at most maxUp pictures per 30 fps frame, scaled by frame time', () => {
    const f = createMouthFilter();
    expect(f.step(1, FPS30, false)).toBeCloseTo(S, 6);
    const g = createMouthFilter();
    expect(g.step(1, FPS20, false)).toBeCloseTo(1.5 * S, 6);           // same speed at 20 fps
    const h = createMouthFilter({ maxUp: 1.25 });
    expect(h.step(1, FPS30, false)).toBeCloseTo(1.25 * S, 6);           // mouthCap 1.25
  });
  it('an m/p/b seal closes faster than a normal close', () => {
    const a = createMouthFilter(), b = createMouthFilter();
    for (let i = 0; i < 6; i++) { a.step(6 * S, FPS30, false); b.step(6 * S, FPS30, false); }
    const normal = a.step(0, FPS30, false), seal = b.step(0, FPS30, true);
    expect(normal).toBeCloseTo(5 * S, 6);
    expect(seal).toBeCloseTo(3 * S, 6);
  });
  it('a tiny turnaround is ignored (no tremble), but a real close always closes', () => {
    const f = createMouthFilter();
    for (let i = 0; i < 4; i++) f.step(4 * S, FPS30, false);
    expect(f.value).toBeCloseTo(4 * S, 6);
    expect(f.step(3.8 * S, FPS30, false)).toBeCloseTo(4 * S, 6);       // 0.2 picture back: dead zone holds
    for (let i = 0; i < 5; i++) f.step(0, FPS30, false);
    expect(f.value).toBeCloseTo(0, 9);
  });
});
